#!/usr/bin/env node
// Grafy a mapy v článcích série „Kde pojišťovny hledají lékaře“ (clanek-sit-pojistoven-*.html).
//
// Články jsou veřejné, srovnávač a data/pojistovny-*.json jsou pod heslem, proto se obrázky do HTML zapékají.
// Skript přepíše obsah mezi značkami <!-- graf:id --> a <!-- /graf:id -->; text článků nechává být.
// Po změně dat zpráv o síti:  node scripts/build-grafy-zpravy-siti.mjs   (--check jen porovná, spouští ho test)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as E from '../src/zpravy-siti-mapy-engine.js';
import { ZP_BY_KOD } from '../src/zp-palette.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cti = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const d = cti('pojistovny-zpravy-siti.json'); const mapy = cti('pojistovny-mapy-siti.json'); const geo = cti('cz-mapa-uzemi.json');
const vozp = cti('pojistovny-vozp-analyza-pobocek.json');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const f = (v, dec = 0) => v.toFixed(dec).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, (m, _g, i, s) => (s.indexOf(',') >= 0 && i > s.indexOf(',') ? m : ' '));
const znam = (v, dec = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${f(Math.abs(v), dec)}`;
const pct = (v) => `${f(v, v > 99 && v < 99.95 ? 1 : 0)} %`;
const zk = (k) => ZP_BY_KOD[k].zkratka;
const stupen = (v, meze) => { const i = meze.findIndex((m) => v <= m); return i < 0 ? meze.length : i; };
const ZDROJ = 'zprávy o síti sedmi zdravotních pojišťoven podle § 52a zákona č. 48/1997 Sb., stav k 1. 10. 2026; výpočet HSPA Monitor';

// ---------------------------------------------------------------- mapy
/** Cesta v relativních souřadnicích na poloviční síti; společné hranice zůstanou společné, zaokrouhlují se absolutní body. */
export function pulka(cesta) {
  const c = cesta.match(/[Mlz]|-?\d+/g); let x = 0; let y = 0; let px = 0; let py = 0; let rez = ''; let out = '';
  for (let i = 0; i < c.length;) {
    if (/[Mlz]/.test(c[i])) { rez = c[i]; i += 1; if (rez === 'z') out += 'z'; continue; }
    const [a, b] = [Number(c[i]), Number(c[i + 1])]; i += 2;
    if (rez === 'M') { x = a; y = b; px = Math.round(x / 2); py = Math.round(y / 2); out += `M${px} ${py}l`; continue; }
    x += a; y += b; const nx = Math.round(x / 2); const ny = Math.round(y / 2);
    if (nx === px && ny === py) continue;
    out += `${/[l]$/.test(out) || nx < px ? '' : ' '}${nx - px}${ny < py ? '' : ' '}${ny - py}`; px = nx; py = ny;
  }
  return out;
}
const PISMENO = { orp: 'o', okres: 'k', kraj: 'r' };
const poradi = Object.fromEntries(Object.keys(PISMENO).map((u) => [u, new Map(Object.keys(geo[u]).map((n, i) => [n, i]))]));
const idU = (uroven, u) => `u${PISMENO[uroven]}${poradi[uroven].get(u)}`;
const hranice = (...urovne) => `<svg class="zpm-hranice" aria-hidden="true" focusable="false"><defs>${[...new Set([...urovne, 'kraj'])].flatMap((ur) => Object.entries(geo[ur]).map(([u, [c]]) => `<path id="${idU(ur, u)}" d="${pulka(c)}"/>`)).join('')}</defs></svg>`;
function mapa(uroven, hodnoty, { popis, mini = false, popisky = [] }) {
  const pl = Object.keys(geo[uroven]).map((u) => { const h = hodnoty.get(u); return `<use href="#${idU(uroven, u)}" class="zpm-u zpm-${h?.l ?? 'na'}"${mini ? '/>' : `><title>${esc(h?.tip || `${u}: bez údaje`)}</title></use>`}`; }).join('');
  const kr = uroven === 'kraj' ? '' : `<g class="zpm-kraje">${Object.keys(geo.kraj).map((u) => `<use href="#${idU('kraj', u)}"/>`).join('')}</g>`;
  const txt = popisky.map((u) => `<text x="${Math.round(geo[uroven][u][1] / 2)}" y="${Math.round(geo[uroven][u][2] / 2)}">${esc(u)}</text>`).join('');
  return `<svg class="zpm-mapa zpm-mapa--cl${mini ? ' zpm-mapa--mini' : ''}" viewBox="0 0 800 460" role="img" aria-label="${esc(popis)}">${pl}${kr}${txt ? `<g class="zpm-popisky" aria-hidden="true">${txt}</g>` : ''}</svg>`;
}
const legenda = (p) => `<ul class="zpm-leg">${p.map(([l, t]) => `<li><i class="zpm-${l}"></i>${esc(t)}</li>`).join('')}</ul>`;
let cislo = 0;
const fig = (titul, telo, pozn, { barvy = true } = {}) => { cislo += 1; const id = `avSit${cislo}`; return `<figure class="av-figure${barvy ? ' zpc-mod--mapy' : ''}" aria-labelledby="${id}">\n<figcaption class="av-figure-h" id="${id}">${esc(titul)}</figcaption>\n${telo}\n<p class="av-figure-note"><strong>Zdroj:</strong> ${pozn}</p>\n</figure>`; };
const bary = (radky, { max, unit = '' } = {}) => `<ol class="av-bar-compare av-bar-compare-list"${max ? ` data-max="${max}"` : ''}>${radky.map(([label, v, display, note, hl]) => `<li class="av-bar-row${hl ? ' av-bar-row-highlight' : ''}" data-value="${v}" data-label="${esc(label)}" data-display="${esc(display ?? f(v) + unit)}"${note ? ` data-note="${esc(note)}"` : ''}></li>`).join('')}</ol>`;
const KRATCE = { '001': 'Praktik', '002': 'Dětský lékař', '014': 'Zubař', 101: 'Interna', 209: 'Neurologie', 306: 'Dětská psychiatrie', 603: 'Gynekologie', 809: 'Radiologie' }; // popisek baru se musí vejít
const nazevO = (id) => KRATCE[id] || E.oborById(d, id).nazev;
const tabulka = (hlava, radky) => `<div class="av-data-table-wrap"><table class="av-data-table"><thead><tr>${hlava.map(([h, num]) => `<th scope="col"${num ? ' class="av-num"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${radky.map((r) => `<tr>${r.map((b, i) => (i ? `<td${hlava[i][1] ? ' class="av-num"' : ''}>${esc(b)}</td>` : `<th scope="row">${esc(b)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
const sest = (p) => p.filter((x) => x.v != null).sort((a, b) => b.v - a.v || a.u.localeCompare(b.u, 'cs'));

// ---------------------------------------------------------------- jednotlivé obrázky
const poj = E.pojistenci(d); const ob = (id) => E.oborById(d, id);
const lide = E.podilHledajicich(d, '001', poj); const vek = E.vek(d, mapy, '001'); const nah = E.shodaProtiNahode(d); const preb = E.prebytekHlasu(d); const nuly = E.nuly(d);
const hleda = (id, k) => ob(id).uzemi.filter((r) => r[k]?.[3] === 1).length;
const MEZE = [0, 20, 40, 60, 80];

const G = {
  // 1. pravidla
  organigram: () => fig('Kdo určil, co je „zájem“ o nového lékaře', '<div class="zpm-org"><div class="zpm-org-top"><b>Zákon č. 48/1997 Sb., § 52a</b><span>pojišťovna zveřejní území, kde má zájem o smlouvu; co je zájem, zákon neříká</span></div><div class="zpm-org-ln" aria-hidden="true"></div><div class="zpm-org-mz"><b>Ministerstvo zdravotnictví</b><span>metodiku nevydalo, s pojišťovnami předem nejednalo, termín nemá</span></div><div class="zpm-org-ln zpm-org-ln--ne" aria-hidden="true"></div>'
    + `<ul class="zpm-org-zp">${d.zp_s_daty.map((k) => `<li><h4>${esc(zk(k))}</h4><p class="zpm-org-pr">${esc(mapy.odpovedi[k].zajem_kratce)}</p><dl><div><dt>Zájem hlásí</dt><dd>${f(d.souhrn[k].podil_zajem)} % území</dd></div></dl></li>`).join('')}</ul></div>`,
  'odpovědi pojišťoven ze 14. až 21. 12. 2026 a ministerstva z 22. 12. 2026 na žádosti podle zákona č. 106/1999 Sb.; podíly ze zpráv o síti, výpočet HSPA Monitor.'),
  podily: () => fig('V jaké části země pojišťovna hledá nové poskytovatele', bary([...d.zp_s_daty].sort((a, b) => d.souhrn[b].podil_zajem - d.souhrn[a].podil_zajem).map((k) => [zk(k), d.souhrn[k].podil_zajem, `${f(d.souhrn[k].podil_zajem)} %`]), { max: 100 }), `${ZDROJ}. Podíl z dvojic obor × území, které pojišťovna vykazuje samostatně (nejvýš 48 ambulantních oborů po obvodech, okresech a krajích). Číslo neměří, komu péče chybí víc: každá pojišťovna používá vlastní pravidlo.`, { barvy: false }),
  jde: () => fig('Co se ze zpráv dá a nedá vyčíst', tabulka([['Otázka'], ['Odpověď']], [
    ['Kde pojišťovna hledá', 'Ano. Po odpovědích má každá u svých oborů jasné ano, nebo ne.'],
    ['Kolika lidí se to týká', 'Ano. Každý má jednu pojišťovnu, pojištěnci se dají sečíst.'],
    ['Kde nemá smlouvu nikdo', 'Ano. Nula znamená totéž, ať se počítají firmy, nebo ordinace; ordinace s hlavním místem jinde se neukáže.'],
    ['Kolik je v okrese lékařů', 'Ne. Tentýž lékař je ve zprávě každé pojišťovny, se kterou má smlouvu.'],
    ['Která pojišťovna má horší síť', 'Ne. Podíl území se zájmem závisí na pravidle, které si zvolila.'],
    ['Jak dlouho se čeká', 'Ne. Zprávy popisují smlouvy, ne volné termíny.'],
  ]), 'zprávy o síti a odpovědi na žádosti; zhodnocení HSPA Monitor.', { barvy: false }),

  // 2. praktici
  'hranice-orp': () => hranice('orp'), 'hranice-okres': () => hranice('okres'),
  praktici: () => { const s = sest([...lide.uzemi]); return fig('Kolik místních má pojišťovnu, která tu hledá praktika', legenda([['s1', 'do 20 %'], ['s2', '20–40 %'], ['s3', '40–60 %'], ['s4', '60–80 %'], ['s5', 'přes 80 %']])
    + mapa('orp', new Map(lide.uzemi.map((x) => [x.u, { l: `s${stupen(x.v, MEZE)}`, tip: `${x.u}: ${pct(x.v)}; hledá ${x.kdo.map(zk).join(', ')}` }])), { popis: `Mapa 206 obvodů obcí s rozšířenou působností. Nejvyšší podíl mají ${s.slice(0, 5).map((x) => x.u).join(', ')}, nejnižší ${s.slice(-3).map((x) => x.u).join(', ')}.`, popisky: ['Karviná', 'Třinec', 'Praha', 'Kraslice', 'Žďár nad Sázavou', 'Chomutov'] }),
  `${ZDROJ}. Hranice ČÚZK. Po najetí na obvod se ukáže, kdo v něm hledá. Všeobecné praktické lékařství, dospělí.`); },
  praktici7: () => fig('Tentýž obor očima sedmi pojišťoven', legenda([['ano', 'hledá praktika'], ['ne', 'nehledá']]) + `<ul class="zpm-sedm">${d.zp_s_daty.map((k) => { const n = hleda('001', k); const t = n === 206 ? 'hledá ve všech 206 obvodech' : `hledá v ${n} obvodech z 206`; return `<li><b>${esc(zk(k))}</b><span>${t}</span>${mapa('orp', new Map(ob('001').uzemi.map((r) => [r.u, { l: r[k][3] === 1 ? 'ano' : 'ne' }])), { mini: true, popis: `${zk(k)}: ${t}` })}</li>`; }).join('')}</ul>`, `${ZDROJ}. Hranice ČÚZK.`),
  obory: () => fig('Podíl lidí, jejichž pojišťovna hledá v místě bydliště nového poskytovatele', bary([['306', 'po krajích'], ['106', 'po krajích'], ['002', 'po obvodech'], ['014', 'po obvodech'], ['001', 'po obvodech'], ['305', 'po okresech'], ['209', 'po okresech'], ['107', 'po okresech'], ['501', 'po okresech'], ['603', 'po obvodech']].map(([id, n]) => { const p = E.podilHledajicich(d, id, poj); return [nazevO(id), Math.round(p.cr * 10) / 10, `${f(p.cr)} %`, n, id === '001']; }).sort((a, b) => b[1] - a[1]), { max: 100 }), `${ZDROJ}. Podíl na všech pojištěncích bez ohledu na věk. U dětské psychiatrie je číslo dolní mez, ČPZP ji uvádí dohromady s psychiatrií pro dospělé. Nařízení vlády sleduje každý obor na jiné úrovni, obory po krajích proto vycházejí výš.`, { barvy: false }),

  // 3. věk
  vek: () => { const s = sest([...vek.uzemi]); return fig('Kde jsou praktici starší a mladší než průměr země', legenda([['d-3', 'o 6 a víc let mladší'], ['d-2', '3–6'], ['d-1', '1–3'], ['d0', `kolem ${f(vek.cr)} let`], ['d1', '1–3'], ['d2', '3–6'], ['d3', 'o 6 a víc let starší'], ['na', 'méně než 5 lidí']])
    + mapa('orp', new Map(vek.uzemi.filter((x) => x.v != null).map((x) => { const r = x.v - vek.cr; return [x.u, { l: `d${r >= 6 ? 3 : r >= 3 ? 2 : r >= 1 ? 1 : r > -1 ? 0 : r > -3 ? '-1' : r > -6 ? '-2' : '-3'}`, tip: `${x.u}: ${f(x.v, 1)} let, ${x.osob} lidí, hledá ${x.z} ze 7 pojišťoven` }]; })), { popis: `Mapa průměrného věku praktiků po obvodech. Nejstarší ${s.slice(0, 5).map((x) => `${x.u} ${f(x.v, 1)}`).join(', ')}.`, popisky: ['Kraslice', 'Nepomuk', 'Varnsdorf', 'Lanškroun', 'Vizovice'] }),
  'zpráva o síti ZP MV ČR, stav k 1. 10. 2026; výpočet HSPA Monitor. Hranice ČÚZK. Průměrný věk nositelů výkonu ve všeobecném praktickém lékařství.'); },
  nejstarsi: () => fig('Obvody, kde je praktikům v průměru šedesát a víc', tabulka([['Obvod'], ['Průměrný věk', 1], ['Praktiků', 1], ['Hledá pojišťoven', 1], ['Hledá VZP']], sest([...vek.uzemi]).filter((x) => x.v >= 60).map((x) => [x.u, f(x.v, 1), f(x.osob), `${x.z} ze 7`, ob('001').uzemi.find((r) => r.u === x.u)['111'][3] === 1 ? 'ano' : 'ne'])), 'zpráva o síti ZP MV ČR (věk a počet nositelů výkonu); zprávy o síti všech sedmi pojišťoven (zájem), stav k 1. 10. 2026.', { barvy: false }),
  ctvrtiny: () => fig('Kolik pojišťoven hledá praktika v obvodech s nejstaršími a nejmladšími praktiky', bary([[`${vek.ctvrtiny.n} nejstarších`, vek.ctvrtiny.nejstarsi, f(vek.ctvrtiny.nejstarsi, 1), '', true], [`${vek.ctvrtiny.n} nejmladších`, vek.ctvrtiny.nejmladsi, f(vek.ctvrtiny.nejmladsi, 1)]], { max: 7 }), 'zprávy o síti, stav k 1. 10. 2026; výpočet HSPA Monitor. Průměrný počet pojišťoven ze sedmi.', { barvy: false }),
  'vek-obory': () => fig('Průměrný věk v dalších oborech', bary(['101', '501', '002', '603', '305', '001', '014', '902'].map((id) => [nazevO(id), mapy.vek.obory[id].cr, `${f(mapy.vek.obory[id].cr, 1)} let`, '', id === '001']).sort((a, b) => b[1] - a[1]), { max: 70 }), 'zpráva o síti ZP MV ČR, stav k 1. 10. 2026. Smluvní nositelé výkonu v ambulantní péči; údaj u gynekologie zahrnuje i dětskou gynekologii.', { barvy: false }),

  // 4. shoda
  postup: () => fig('Jak poznat shodu od náhody', '<ol class="av-flow"><li class="av-flow-step"><span class="av-flow-num"></span><h4 class="av-flow-title">Spočítat značky</h4><p class="av-flow-desc">U každého oboru víme, v kolika územích která pojišťovna hledá.</p></li><li class="av-flow-step"><span class="av-flow-num"></span><h4 class="av-flow-title">Rozházet je náhodně</h4><p class="av-flow-desc">Každá dostane stejný počet značek, ale na náhodná místa. Výsledek jde spočítat přesně.</p></li><li class="av-flow-step"><span class="av-flow-num"></span><h4 class="av-flow-title">Porovnat</h4><p class="av-flow-desc">Kde je skutečnost výš než náhoda, tam mají pojišťovny společný důvod.</p></li></ol>', 'postup HSPA Monitor.', { barvy: false }),
  histogram: () => { const max = Math.max(...nah.skutecne, ...nah.ocekavano); return fig('Kolik pojišťoven se sešlo na jednom oboru a území', legenda([['h-a', 'skutečnost (horní číslo)'], ['h-b', 'náhoda (dolní číslo)']]) + `<ol class="zpm-hist" start="0">${nah.skutecne.map((x, i) => `<li><span class="zpm-hist-s" aria-hidden="true"><i class="zpm-hist-a" style="--h:${f((x / max) * 100, 1).replace(',', '.')}%"></i><i class="zpm-hist-b" style="--h:${f((nah.ocekavano[i] / max) * 100, 1).replace(',', '.')}%"></i></span><b>${i}</b><small>${f(x)}<br>${f(nah.ocekavano[i])}</small></li>`).join('')}</ol>`, `${ZDROJ}. Celkem ${f(nah.skutecne.reduce((a, x) => a + x, 0))} dvojic obor × území.`); },
  prebytek: () => { const s = sest([...preb.uzemi]); const st = (v) => { const a = Math.abs(v); const q = a < 5 ? 0 : a < 12 ? 1 : a < 20 ? 2 : 3; return `d${v < 0 && q ? '-' : ''}${q}`; }; return fig('Okresy, o které je větší a menší zájem, než je obvyklé', legenda([['d-3', 'o 20 a víc hlasů méně'], ['d-2', '12–20'], ['d-1', '5–12'], ['d0', 'obvyklé'], ['d1', '5–12'], ['d2', '12–20'], ['d3', 'o 20 a víc hlasů více']])
    + mapa('okres', new Map(preb.uzemi.map((x) => [x.u, { l: st(x.v), tip: `${x.u}: ${x.hlasu} hlasů, ${znam(x.v)} proti obvyklému počtu` }])), { popis: `Mapa okresů. Nejvíc nad obvyklým počtem jsou ${s.slice(0, 5).map((x) => x.u).join(', ')}, nejvíc pod ním ${s.slice(-5).map((x) => x.u).join(', ')}.`, popisky: ['Jeseník', 'Liberec', 'Prachatice', 'Trutnov', 'Olomouc', 'Brno-město', 'Plzeň-město', 'Praha'] })
    + tabulka([['Okres'], ['Hlasů', 1], ['Proti obvyklému', 1]], [...s.slice(0, 7), ...s.slice(-5)].map((x) => [x.u, f(x.hlasu), znam(x.v)])), `${ZDROJ}. Hranice ČÚZK. Hlas = jedna pojišťovna hledá v jednom z ${preb.oboru} oborů sledovaných po okresech. Kdo označí všude všechno, výsledek neovlivní.`); },

  // 5. prázdná místa a úvazky
  uvazky: () => { const v = E.potrebaVzpCelkem(d).slice(0, 10); return fig('Kolik úvazků VZP hledá', bary(v.map((x, i) => [nazevO(x.id), x.v, `aspoň ${f(x.v)}`, '', i === 0])), 'zpráva o síti VZP ČR, stav k 1. 10. 2026; součet HSPA Monitor. „A více“ ve zprávě počítáme jako nejnižší číslo.', { barvy: false }); },
  zubari: () => { const p = E.potrebaVzp(d, '014'); const s = sest([...p.uzemi]).filter((x) => x.v); return fig('Kde VZP hledá zubaře', legenda([['s0', 'nehledá'], ['s2', '1 úvazek'], ['s3', '2'], ['s5', '3 a víc']]) + mapa('orp', new Map(p.uzemi.map((x) => [x.u, { l: ['s0', 's2', 's3', 's5'][Math.min(3, x.v)], tip: `${x.u}: ${x.v ? `${x.aspon ? 'aspoň ' : ''}${f(x.v)} úv.` : 'nehledá'}` }])), { popis: `Mapa obvodů, kde VZP hledá zubaře: ${s.length} z 206.`, popisky: ['Kutná Hora', 'Rakovník', 'Prachatice'] }), 'zpráva o síti VZP ČR, stav k 1. 10. 2026. Hranice ČÚZK.'); },
  nikdo: () => { const m = new Map(); for (const x of nuly.nikdo) m.set(x.obor, [...(m.get(x.obor) || []), x]); return fig('Kde nemá v oboru smlouvu žádná pojišťovna', tabulka([['Obor'], ['Území a kolik pojišťoven tam hledá']], [...m].map(([o, p]) => [o, p.sort((a, b) => b.z - a.z).map((x) => `${x.u} (${x.z})`).join(', ')])), `${ZDROJ}. Ambulantní síť v územích, na kterých nařízení vlády obor sleduje. Číslo v závorce je počet pojišťoven, které tam poskytovatele hledají.`, { barvy: false }); },

  // 6. VoZP a ČPZP
  osa: () => fig('Od vnitřní analýzy k odpovědi na žádost', `<ol class="av-timeline">${[['3. 11. 2026', 'Vnitřní analýza VoZP', 'Srovnává návrhy sedmi poboček. Závěr: nejsou metodicky jednotné, nejdřív sjednotit kritéria.'], ['30. 11. 2026', 'Lhůta pro zveřejnění zprávy o síti', 'VoZP zveřejňuje území, kde má zájem o smlouvu.'], ['3. 12. 2026', 'Žádost podle zákona č. 106/1999 Sb.', 'Podle jakého pravidla území označujete?'], ['14. 12. 2026', 'Odpověď VoZP', 'Preference regionálních poboček, žádný předpis ani metodika. Přiložené XLSX obsahuje i listy s analýzou.']].map(([t, h, p]) => `<li class="av-timeline-item"><span class="av-timeline-date">${t}</span><h4 class="av-timeline-title">${h}</h4><p class="av-timeline-desc">${p}</p></li>`).join('')}</ol>`, 'soubor Preferované lokality a odpověď VoZP č. j. 2499268-2026; § 52a zákona č. 48/1997 Sb.', { barvy: false }),
  pobocky: () => fig('Jakou část svých obvodů pobočky VoZP označily', tabulka([['Pobočka'], ['Obvodů', 1], ['Praktik', 1], ['Dětský lékař', 1], ['Gynekolog', 1], ['Zubař', 1]], vozp.pobocky.map((p) => [`č. ${p.kod}`, f(p.orp), ...['001', '002', '603', '014'].map((o) => (p[o] == null ? '—' : typeof p[o] === 'string' ? p[o].replace(' %', '\u00a0%') : `${f(p[o], p[o] % 1 ? 1 : 0)} %`))])), 'vnitřní analýza VoZP z 3. 11. 2026. Analýza uvádí u některých oborů jen rozpětí za víc poboček dohromady, tabulka ho přebírá.', { barvy: false }),
  'pred-po': () => fig('V kolika obvodech VoZP hledá: podklad poboček a zveřejněný seznam', tabulka([['Obor'], ['Podklad poboček', 1], ['Zveřejněno', 1], ['Rozdíl', 1]], vozp.srovnani.filter((x) => x.uroven === 'orp').map((x) => [x.nazev, `${x.podklad} z 206`, `${x.zverejneno} z 206`, x.zverejneno - x.podklad ? znam(x.zverejneno - x.podklad) : '0'])), 'vnitřní analýza VoZP z 3. 11. 2026 a zveřejněný seznam; srovnání HSPA Monitor.', { barvy: false }),
  cpzp: () => { const c = E.souvislostSeSiti(d).find((x) => x.kod === '205'); return fig('ČPZP: hledá víc tam, kde má méně pracovišť na…', bary([['Vlastní pojištěnci', c.vlastni, f(c.vlastni, 2)], ['Všichni obyvatelé', c.obyvatele, f(c.obyvatele, 2), '', true]], { max: 1 }), `zpráva o síti ČPZP, stav k 1. 10. 2026; výpočet HSPA Monitor. Medián pořadových korelací za ${c.oboru} oborů, u kterých ČPZP území rozlišuje. 0 = žádná souvislost, vyšší číslo = těsnější.`, { barvy: false }); },
};

const CLANKY = ['pravidla', 'praktici', 'vek', 'shoda', 'prazdna-mista', 'vozp'].map((x) => `clanek-sit-pojistoven-${x}.html`);

/** Vrátí článek s čerstvými obrázky. */
export function doplnGrafy(html) {
  cislo = 0;
  return html.replace(/<!-- graf:([\w-]+) -->[\s\S]*?<!-- \/graf:\1 -->/g, (_, id) => {
    if (!G[id]) throw new Error(`Neznámý graf ${id}`);
    return `<!-- graf:${id} -->\n${G[id]()}\n<!-- /graf:${id} -->`;
  });
}
export { CLANKY };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let stare = 0;
  for (const c of CLANKY) {
    const p = path.join(ROOT, c); const pred = fs.readFileSync(p, 'utf8'); const po = doplnGrafy(pred);
    if (pred === po) continue;
    stare += 1;
    if (process.argv.includes('--check')) console.error(`${c}: grafy neodpovídají datům`); else { fs.writeFileSync(p, po); console.log(`${c}: grafy přegenerovány`); }
  }
  if (process.argv.includes('--check') && stare) process.exit(1);
}
