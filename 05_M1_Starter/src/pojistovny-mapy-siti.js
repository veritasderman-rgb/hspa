// Srovnávač pojišťoven — stránka Mapy sítě (pojistovny-mapy-siti.html).
//
// Kreslí mapy ORP, okresů a krajů nad zprávami o síti (data/pojistovny-zpravy-siti.json) a odpověďmi
// na žádosti podle zák. 106/1999 Sb. (data/pojistovny-mapy-siti.json). Hranice: data/cz-mapa-uzemi.json
// (scripts/build-cz-mapa-uzemi.mjs). Výpočty jsou v src/zpravy-siti-mapy-engine.js, styly v src/pojistovny-mapy-siti.css.
//
// Sekce (kontejner #zpm…; označené „obor“ se překreslí při změně oboru):
//   Verdikt, Pravidla, Lide (obor), Sedm (obor), Nahoda, Rika, Potreba (obor), Vek (obor), Nuly, Kmen, Zmeny (obor), Odpovedi
//
// Každá mapa má pod sebou tabulku se stejnými čísly; barva nikdy není jediný nosič údaje.
// Čísla v textech se počítají z dat, nepíšou se ručně.

import { escapeHtml, formatNumberCz } from './page-shared.js';
import { rankedBars, statTiles } from './zp-viz.js';
import { ZP_BY_KOD } from './zp-palette.js';
import { initZpInteract } from './zp-interact.js';
import { loadJson } from './pojistovny-shared.js';
import * as E from './zpravy-siti-mapy-engine.js';

const esc = escapeHtml;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const f = (v, dec = 0) => (isNum(v) ? formatNumberCz(v, { minDecimals: dec, maxDecimals: dec }) : '—');
const znam = (v, dec = 0) => (isNum(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${f(Math.abs(v), dec)}` : '—');
const mil = (v) => `${f(v / 1e6, 1)} milionu`;
const zk = (k) => ZP_BY_KOD[String(k)]?.zkratka || String(k);
const den = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '')); return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : ''; };
const UZ = { orp: ['ORP', 'obvod obce s rozšířenou působností'], okres: ['Okres', 'okres'], kraj: ['Kraj', 'kraj'] };
const SRC = 'zprávy o síti sedmi pojišťoven podle § 52a zákona č. 48/1997 Sb., stav k 1. 10. 2026; vlastní výpočet';
export const DATA = { d: 'data/pojistovny-zpravy-siti.json', mapy: 'data/pojistovny-mapy-siti.json', geo: 'data/cz-mapa-uzemi.json' };
export const VYCHOZI_OBOR = '001';

// ------------------------------------------------------------------ mapa

/** Stupeň podle horních mezí: hodnota ≤ meze[i] → i, jinak meze.length. */
export const stupen = (v, meze) => { const i = meze.findIndex((m) => v <= m); return i < 0 ? meze.length : i; };

/**
 * Choropleth. `hodnoty` = Map(území → { l: třída výplně, tip }), území bez záznamu je „bez údaje“.
 * Třídy výplně: s0–s5 (sekvenční), d-3…d3 (rozbíhavá), na.
 */
export function mapaSvg(geo, uroven, hodnoty, { popis, mini = false, popisky = [] } = {}) {
  const plochy = Object.entries(geo[uroven]).map(([u, [cesta]]) => {
    const h = hodnoty.get(u);
    return `<path class="zpm-u zpm-${h?.l ?? 'na'}" d="${cesta}"${mini ? '' : ` data-tip="${esc(h?.tip || `${u}: bez údaje`)}"`}/>`;
  }).join('');
  const kraje = uroven === 'kraj' ? '' : `<g class="zpm-kraje">${Object.values(geo.kraj).map(([c]) => `<path d="${c}"/>`).join('')}</g>`;
  const txt = popisky.map((u) => geo[uroven][u] && `<text x="${geo[uroven][u][1]}" y="${geo[uroven][u][2]}">${esc(u)}</text>`).filter(Boolean).join('');
  return `<svg class="zpm-mapa${mini ? ' zpm-mapa--mini' : ''} zpm-mapa--${uroven}" viewBox="${geo.viewBox}" role="img" aria-label="${esc(popis)}">${plochy}${kraje}${txt ? `<g class="zpm-popisky" aria-hidden="true">${txt}</g>` : ''}</svg>`;
}

const legenda = (polozky) => `<ul class="zpm-leg">${polozky.map(([l, t]) => `<li><i class="zpm-${l}"></i>${esc(t)}</li>`).join('')}</ul>`;
const figura = ({ titul, sub, svg, leg, zdroj = SRC, pata = '' }) => `<figure class="zpm-fig"><figcaption><b>${esc(titul)}</b>${sub ? `<span>${sub}</span>` : ''}</figcaption>${leg || ''}${svg}<p class="zpm-src">Zdroj: ${esc(zdroj)}. Hranice: ČÚZK.</p>${pata}</figure>`;
const tabulka = (popis, hlava, radky) => `<details class="zpc-acc"><summary>${esc(popis)}</summary><div class="zpc-acc-body"><div class="zpc-tbl" tabindex="0" role="region" aria-label="${esc(popis)}"><table><thead><tr>${hlava.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${radky.map((r) => `<tr>${r.map((b, i) => (i ? `<td>${b}</td>` : `<th scope="row">${b}</th>`)).join('')}</tr>`).join('')}</tbody></table></div></div></details>`;
const sestupne = (p) => [...p].filter((x) => isNum(x.v)).sort((a, b) => b.v - a.v || a.u.localeCompare(b.u, 'cs'));
/** Procenta v žebříčku: 99,7 % se nesmí ukázat jako 100 %, když jedna pojišťovna nehledá. */
const pctZ = (v) => `${f(v, v > 99 && v < 100 ? 1 : 0)} %`;
const vycet = (p) => (p.length > 1 ? `${p.slice(0, -1).join(', ')} a ${p[p.length - 1]}` : p[0] || '');
const zebricek = (titul, radky) => `<div class="zpm-top"><h4>${esc(titul)}</h4><ol>${radky.map(([u, v, p]) => `<li><span>${esc(u)}${p ? `<small>${esc(p)}</small>` : ''}</span><b>${esc(v)}</b></li>`).join('')}</ol></div>`;

// ------------------------------------------------------------------ jdou ta data číst?

export function verdiktHtml(d, mapy) {
  const p = E.podilHledajicich(d, '001');
  const dvojic = d.zp_s_daty.length * d.obory.length;
  const ma = d.obory.reduce((s, o) => s + o.zajem_zp.length, 0);
  const ov = mapy.overeni.reduce((s, x) => ({ shoda: s.shoda + x.shoda, celkem: s.celkem + x.celkem }), { shoda: 0, celkem: 0 });
  const tiles = statTiles([
    { value: ma, unit: `z ${dvojic}`, label: 'dvojic pojišťovna × obor má u každého území jasné ano, nebo ne', meta: 'před odpověďmi na žádosti chybělo u ZP MV ČR a RBP šestnáct' },
    { value: Math.round(p.cr), unit: '%', label: 'lidí má pojišťovnu, která v místě jejich bydliště hledá praktika', meta: `${mil(p.lidi)} lidí; mapa níže` },
    { value: 0, label: 'společných pravidel pro slovo „zájem“', meta: 'ministerstvo metodiku nevydalo a teď ji nepřipravuje' },
    { value: ov.shoda, unit: `z ${f(ov.celkem)}`, label: 'řádků sedí na tabulky, které poslaly VoZP a ZP MV ČR', meta: 'naše čtení PDF a Power BI proti jejich XLSX' },
  ], { title: 'Co se změnilo po odpovědích na žádosti' });
  const sl = (t, trida, body) => `<div class="zpm-v zpm-v--${trida}"><h4>${t}</h4><ul>${body.map((b) => `<li>${b}</li>`).join('')}</ul></div>`;
  return tiles + '<div class="zpm-verdikt">'
    + sl('Ano, jde porovnat', 'ano', [
      '<b>Kde kdo hledá.</b> Všechny pojišťovny teď mají u všech území ano, nebo ne. RBP a ZP MV ČR potvrdily, že prázdné pole znamená „zájem nemáme“.',
      '<b>Kolik lidí se to týká.</b> Každý má jednu pojišťovnu, takže pojištěnce sečíst jde.',
      '<b>Kde nemá smlouvu nikdo.</b> Nula je nula, ať se počítají firmy, nebo ordinace.'])
    + sl('Jen s výhradou', 'cast', [
      '<b>Počty pracovišť.</b> Uvádějí je VZP, VoZP, ČPZP, OZP a ZP MV ČR. ZPŠ a RBP počítají větší celky, proto mají čísla nižší.',
      '<b>Úvazky.</b> VZP počítá jen hlavní nositele výkonu, většinou lékaře, a u OZP bereme sloupec lékařů. Ostatní uvádějí všechny nositele výkonu.',
      '<b>Změny za rok.</b> Spočítat jdou u VZP, OZP a RBP. ČPZP uvádí jen nové a ukončené smlouvy.'])
    + sl('Ne', 'ne', [
      '<b>Kdo má „větší zájem“.</b> Každá pojišťovna si hranici určuje sama.',
      '<b>Součet ordinací nebo úvazků.</b> Tentýž lékař je ve zprávě každé pojišťovny, se kterou má smlouvu.',
      '<b>Jak dlouho se čeká.</b> Zprávy popisují smlouvy, ne volná místa u lékaře.'])
    + '</div>';
}

// ------------------------------------------------------------------ organigram: kdo určil pravidla

export function pravidlaHtml(d, mapy) {
  const pl = E.plosnost(d);
  const karty = d.zp_s_daty.map((k) => {
    const o = mapy.odpovedi[k]; const s = pl[k];
    return `<li data-zp="${esc(k)}"><h4>${esc(zk(k))}</h4><p class="zpm-org-pr">${esc(o.zajem_kratce)}</p>`
      + `<dl><div><dt>Podíl území se zájmem</dt><dd>${f(d.souhrn[k].podil_zajem)} %</dd></div><div><dt>Obory, kde území rozlišuje</dt><dd>${s.rozlisuje} z ${s.celkem}</dd></div></dl></li>`;
  }).join('');
  return '<div class="zpm-org"><div class="zpm-org-top"><b>Zákon č. 48/1997 Sb., § 52a</b><span>zveřejni území, kde máš zájem o smlouvu; co je zájem, neříká</span></div>'
    + '<div class="zpm-org-ln" aria-hidden="true"></div>'
    + '<div class="zpm-org-mz"><b>Ministerstvo zdravotnictví</b><span>metodiku nevydalo, s pojišťovnami o zprávách předem nejednalo, termín nemá</span></div>'
    + '<div class="zpm-org-ln zpm-org-ln--ne" aria-hidden="true"></div>'
    + `<ul class="zpm-org-zp">${karty}</ul></div>`
    + `<p class="zpc-cap">Pravidla podle odpovědí pojišťoven ze 14. až 21. 12. 2026, ministerstva z ${den(mapy.ministerstvo.datum)}. „Rozlišuje“ znamená, že pojišťovna v oboru některá území označila a jiná ne.</p>`;
}

// ------------------------------------------------------------------ kolik lidí má pojišťovnu, která hledá

const MEZE_LIDI = [0, 20, 40, 60, 80];
export function lideHtml(d, geo, oborId, poj) {
  const p = E.podilHledajicich(d, oborId, poj); const { obor: o } = p;
  const s = sestupne(p.uzemi);
  const h = new Map(p.uzemi.map((x) => [x.u, { l: `s${stupen(x.v, MEZE_LIDI)}`, tip: `${x.u}: ${pctZ(x.v)} lidí. Hledá: ${x.kdo.length ? x.kdo.map(zk).join(', ') : 'nikdo'}` }]));
  const pres = p.uzemi.filter((x) => x.v > 50).length;
  const nikdo = p.uzemi.filter((x) => !x.kdo.length).length;
  return `<p class="zpc-note"><b>${esc(o.nazev)}:</b> pojišťovnu, která v místě hledá nového poskytovatele, má ${f(p.cr)} % lidí v zemi (${mil(p.lidi)}). V ${pres} z ${p.uzemi.length} území je to víc než polovina místních${nikdo ? `, v ${nikdo} nehledá nikdo` : ''}.${p.neuvadi.length ? ` ${esc(vycet(p.neuvadi.map(zk)))} obor uvádí dohromady s jiným, její pojištěnci se do hledajících nepočítají.` : ''}</p>`
    + '<div class="zpm-dvoj">' + figura({
      titul: `${o.nazev}: kolik místních má pojišťovnu, která tu hledá`,
      sub: `Podíl na všech pojištěncích s bydlištěm v území. Členění podle nařízení vlády: ${esc(UZ[o.uroven][1])}.`,
      leg: legenda([['s0', 'nikdo'], ['s1', 'do 20 %'], ['s2', '20–40 %'], ['s3', '40–60 %'], ['s4', '60–80 %'], ['s5', 'přes 80 %']]),
      svg: mapaSvg(geo, o.uroven, h, { popis: `Mapa: ${o.nazev}, podíl lidí, jejichž pojišťovna hledá nového poskytovatele. Nejvíc ${s.slice(0, 3).map((x) => `${x.u} ${f(x.v)} %`).join(', ')}. Všechna čísla jsou v tabulce pod mapou.`, popisky: o.uroven === 'kraj' ? [] : s.slice(0, 4).map((x) => x.u) }),
    }) + zebricek('Nejvíc lidí', s.slice(0, 8).map((x) => [x.u, pctZ(x.v), `${x.kdo.length} ze 7 pojišťoven`])) + '</div>'
    + tabulka(`${o.nazev}: všechna území · ${s.length}`, [UZ[o.uroven][0], 'Podíl lidí', 'Lidí', 'Hledá'], s.map((x) => [esc(x.u), pctZ(x.v), f(x.lidi), x.kdo.map((k) => esc(zk(k))).join(', ') || '—']));
}

// ------------------------------------------------------------------ sedm map vedle sebe

export function sedmHtml(d, geo, oborId) {
  const o = E.oborById(d, oborId);
  const karty = d.zp_s_daty.map((k) => {
    const ma = o.zajem_zp.includes(k);
    const n = o.uzemi.filter((r) => r[k]?.[3] === 1).length;
    const h = new Map(o.uzemi.map((r) => [r.u, { l: !ma || r[k]?.[3] == null ? 'na' : r[k][3] ? 'ano' : 'ne' }]));
    const veta = !ma ? `uvádí dohromady s oborem ${E.oborById(d, o.cr[k]?.viz).nazev.toLowerCase()}` : n === 0 ? 'nehledá nikde' : n === o.uzemi.length ? 'hledá všude' : `hledá v ${n} z ${o.uzemi.length}`;
    return `<li data-zp="${esc(k)}"><b>${esc(zk(k))}</b><span>${esc(veta)}</span>${mapaSvg(geo, o.uroven, h, { mini: true, popis: `${zk(k)}, ${o.nazev}: ${veta} území` })}</li>`;
  }).join('');
  const plosne = d.zp_s_daty.filter((k) => o.zajem_zp.includes(k) && o.uzemi.every((r) => r[k]?.[3] === 1));
  return `<h4 class="zpm-h4">${esc(o.nazev)}</h4>${legenda([['ano', 'hledá'], ['ne', 'nehledá'], ['na', 'samostatně neuvádí']])}<ul class="zpm-sedm">${karty}</ul>`
    + (plosne.length ? `<p class="zpc-note"><b>${esc(vycet(plosne.map(zk)))}</b> tu označuje úplně všechna území. Taková mapa říká, že pojišťovna obor shání obecně, ne kde konkrétně chybí.</p>` : '');
}

// ------------------------------------------------------------------ shoda proti náhodě

const dStupen = (v) => { const a = Math.abs(v); const s = a < 5 ? 0 : a < 12 ? 1 : a < 20 ? 2 : 3; return `d${v < 0 && s ? '-' : ''}${s}`; };
export function nahodaHtml(d, geo) {
  const n = E.shodaProtiNahode(d);
  const max = Math.max(...n.skutecne, ...n.ocekavano);
  const sl = n.skutecne.map((x, i) => `<li><span class="zpm-hist-s"><i class="zpm-hist-a" style="--h:${(x / max) * 100}%"></i><i class="zpm-hist-b" style="--h:${(n.ocekavano[i] / max) * 100}%"></i></span><b>${i}</b><small>${f(x)}<br>${f(n.ocekavano[i])}</small></li>`).join('');
  const p = E.prebytekHlasu(d, 'okres'); const s = sestupne(p.uzemi);
  const h = new Map(p.uzemi.map((x) => [x.u, { l: dStupen(x.v), tip: `${x.u}: ${x.hlasu} hlasů, ${znam(x.v, 1)} proti obvyklému počtu` }]));
  const vysoko = n.skutecne[6] + n.skutecne[7]; const vysokoN = n.ocekavano[6] + n.ocekavano[7];
  return `<p class="zpc-note">Když tentýž obor v tomtéž území označí tři pojišťovny ze sedmi, zní to jako shoda. Není: tří hlasů je ${f(n.skutecne[3])}, a kdyby pojišťovny stejný počet značek rozházely po mapě náhodně, vyšlo by jich ${f(n.ocekavano[3])}. Skutečná shoda začíná u šesti hlasů. Těch je ${f(vysoko)} místo ${f(vysokoN)}.</p>`
    + `<figure class="zpm-fig"><figcaption><b>Kolik pojišťoven se sešlo na jednom oboru a území</b><span>${f(n.skutecne.reduce((a, x) => a + x, 0))} dvojic obor × území podle počtu hlasů, skutečnost proti náhodnému rozmístění.</span></figcaption>${legenda([['h-a', 'skutečnost (horní číslo)'], ['h-b', 'náhoda (dolní číslo)']])}<ol class="zpm-hist" start="0">${sl}</ol><p class="zpm-src">Zdroj: ${esc(SRC)}.</p></figure>`
    + '<div class="zpm-dvoj">' + figura({
      titul: 'Okresy, o které je větší a menší zájem, než je obvyklé',
      sub: `Součet hlasů za ${p.oboru} oborů sledovaných po okresech minus počet, který by okres dostal při obvyklém chování pojišťoven. Kdo označí všude všechno, výsledek neovlivní.`,
      leg: legenda([['d-3', 'o 20 a víc méně'], ['d-2', '12–20'], ['d-1', '5–12'], ['d0', 'obvyklé'], ['d1', '5–12'], ['d2', '12–20'], ['d3', 'o 20 a víc více']]),
      svg: mapaSvg(geo, 'okres', h, { popis: `Mapa okresů podle přebytku hlasů pojišťoven. Nejvíc ${s.slice(0, 3).map((x) => x.u).join(', ')}, nejméně ${s.slice(-3).map((x) => x.u).join(', ')}.`, popisky: s.slice(0, 5).map((x) => x.u) }),
    }) + `<div>${zebricek('Zájem nad obvyklým', s.slice(0, 6).map((x) => [x.u, znam(x.v), `${x.hlasu} hlasů`]))}${zebricek('Zájem pod obvyklým', s.slice(-5).reverse().map((x) => [x.u, znam(x.v), `${x.hlasu} hlasů`]))}</div></div>`
    + `<p class="zpc-note">Nahoře jsou hlavně pohraniční a horské okresy, dole velká města s fakultní nemocnicí: ${esc(vycet(s.slice(-5).reverse().map((x) => x.u)))}.</p>`
    + tabulka(`Všechny okresy · ${s.length}`, ['Okres', 'Proti obvyklému', 'Hlasů'], s.map((x) => [esc(x.u), znam(x.v, 1), f(x.hlasu)]));
}

// ------------------------------------------------------------------ co říkají a co je v datech

export function rikaHtml(d, mapy) {
  const s = E.souvislostSeSiti(d); const by = Object.fromEntries(s.map((x) => [x.kod, x]));
  const slovo = (v) => (v == null ? 'málo oborů k porovnání' : v >= 0.3 ? 'ano' : v >= 0.15 ? 'slabě' : 'skoro ne');
  const radky = d.zp_s_daty.map((k) => `<tr data-zp="${esc(k)}"><th scope="row">${esc(zk(k))}</th><td class="zpc-txt">${esc(mapy.odpovedi[k].zajem.shrnuti)}</td>`
    + ['vlastni', 'obyvatele'].map((c) => `<td><b>${esc(slovo(by[k][c]))}</b><small>${by[k][c] == null ? '' : f(by[k][c], 2)}</small></td>`).join('') + `<td>${by[k].oboru}</td></tr>`).join('');
  return `<div class="zpc-tbl" tabindex="0" role="region" aria-label="Co pojišťovny uvedly a co je v datech"><table class="zpm-rika"><thead><tr><th scope="col">Pojišťovna</th><th scope="col" class="zpc-txt">Podle čeho území označuje (odpověď)</th><th scope="col">Hledá víc tam, kde má méně pracovišť na své pojištěnce?</th><th scope="col">A na všechny obyvatele?</th><th scope="col">Oborů</th></tr></thead><tbody>${radky}</tbody></table></div>`
    + '<p class="zpc-cap">Medián pořadových korelací přes obory sledované po ORP a okresech, u kterých pojišťovna území rozlišuje (0 = žádná souvislost, čím vyšší číslo, tím těsnější; protože zájem je jen ano, nebo ne, i dokonalá souvislost vyjde pod 1). Jen území s aspoň stem jejích pojištěnců. Porovnáváme území uvnitř jedné pojišťovny, ne pojišťovny mezi sebou.</p>'
    + `<p class="zpc-note"><b>ČPZP</b> napsala, že porovnává počet pracovišť s počtem svých pojištěnců. Její značky ale s tímto poměrem souvisejí jen slabě (${f(by['205'].vlastni, 2)}), mnohem víc s počtem pracovišť na všechny obyvatele (${f(by['205'].obyvatele, 2)}). Zmínila i individuální posouzení; referenční hodnotu, podle které by šlo výsledek zopakovat, neuvedla.</p>`
    + `<p class="zpc-note">U <b>VZP</b> obojí odpovídá tomu, co o své metodice píše: hledá spíš tam, kde je síť řidší. U <b>OZP</b> a <b>RBP</b> z velikosti sítě poznat nejde, proč hledají právě tam. Neznamená to, že důvod nemají, jen ho ze zveřejněných čísel nikdo neověří.</p>`;
}

// ------------------------------------------------------------------ kolik úvazků chybí VZP

export function potrebaHtml(d, geo, oborId) {
  const p = E.potrebaVzp(d, oborId); const o = p.obor; const s = sestupne(p.uzemi).filter((x) => x.v > 0);
  const vse = E.potrebaVzpCelkem(d); const celkem = vse.reduce((a, x) => a + x.v, 0);
  const h = new Map(p.uzemi.map((x) => [x.u, { l: `s${x.v ? Math.min(5, x.v + 1) : 0}`, tip: `${x.u}: ${x.v ? `${x.aspon ? 'aspoň ' : ''}${f(x.v)} úv.` : 'nic nechybí'}` }]));
  const bars = rankedBars(vse.slice(0, 10).map((x) => ({ key: x.id, label: x.nazev, value: x.v, tip: `${x.nazev}: aspoň ${f(x.v)} úvazků` })), { title: 'Kolik úvazků VZP hledá', sub: `Deset oborů s největší potřebou. Za všechny obory aspoň ${f(celkem)} úvazků; „a více“ ve zprávě počítáme jako nejnižší číslo.`, unit: '', dec: 0, sort: 'none', sortNote: false, labw: 17, source: 'Zpráva o síti VZP ČR, stav k 1. 10. 2026' });
  const mapa = s.length ? '<div class="zpm-dvoj">' + figura({
    titul: `${o.nazev}: kolik úvazků podle VZP chybí`, sub: `Celkem aspoň ${f(p.celkem)} úvazků v ${s.length} územích z ${p.uzemi.length}.`,
    leg: legenda([['s0', 'nechybí'], ['s2', '1'], ['s3', '2'], ['s4', '3'], ['s5', '4 a více']]),
    svg: mapaSvg(geo, o.uroven, h, { popis: `Mapa: ${o.nazev}, úvazky chybějící podle VZP. Nejvíc ${s.slice(0, 3).map((x) => `${x.u} ${f(x.v)}`).join(', ')}.` }), zdroj: 'Zpráva o síti VZP ČR, stav k 1. 10. 2026',
  }) + zebricek('Nejvíc chybí', s.slice(0, 8).map((x) => [x.u, `${x.aspon ? 'aspoň ' : ''}${f(x.v)}`])) + '</div>' : `<p class="zpc-note">V oboru ${esc(o.nazev.toLowerCase())} VZP žádný chybějící úvazek neuvádí.</p>`;
  return '<p class="zpc-note">VZP jako jediná k zájmu připisuje, kolik úvazků hledá. Ostatní napsaly jen ano, nebo ne.</p>' + mapa + bars
    + (s.length ? tabulka(`${o.nazev}: území, kde VZP úvazky hledá · ${s.length}`, [UZ[o.uroven][0], 'Kraj', 'Úvazků'], s.map((x) => [esc(x.u), esc(x.k), `${x.aspon ? 'aspoň ' : ''}${f(x.v)}`])) : '');
}

// ------------------------------------------------------------------ věk

export function vekHtml(d, mapy, geo, oborId) {
  const v = E.vek(d, mapy, oborId);
  if (!v) return '<p class="zpc-note">Pro tento obor věk ve zprávě ZP MV ČR není.</p>';
  const s = sestupne(v.uzemi); const o = v.obor;
  const pomery = d.obory.map((x) => (x.cr['211']?.pracoviste / x.cr['111']?.pracoviste) * 100).filter(isNum).sort((a, b) => a - b);
  const sirka = pomery[Math.floor(pomery.length / 2)];
  const h = new Map(v.uzemi.filter((x) => x.v != null).map((x) => { const r = x.v - v.cr; return [x.u, { l: `d${r >= 6 ? 3 : r >= 3 ? 2 : r >= 1 ? 1 : r > -1 ? 0 : r > -3 ? '-1' : r > -6 ? '-2' : '-3'}`, tip: `${x.u}: průměr ${f(x.v, 1)} let (${x.osob} lidí), hledá ${x.z} pojišťoven` }]; }));
  const souv = v.ctvrtiny ? (v.rho >= 0.15
    ? `Ve čtvrtině území s nejstaršími hledá v průměru ${f(v.ctvrtiny.nejstarsi, 1)} pojišťovny, ve čtvrtině s nejmladšími ${f(v.ctvrtiny.nejmladsi, 1)}.`
    : `Věk tu s počtem hledajících pojišťoven nesouvisí: ve čtvrtině území s nejstaršími jich hledá v průměru ${f(v.ctvrtiny.nejstarsi, 1)}, ve čtvrtině s nejmladšími ${f(v.ctvrtiny.nejmladsi, 1)}.`) : '';
  return `<p class="zpc-note">Věk zdravotníků zveřejnila jen ZP MV ČR. V typickém oboru má ale ${f(sirka)} % počtu pracovišť VZP a tentýž lékař mívá smlouvu s oběma, takže u ostatních bude obraz podobný. <b>${esc(o.nazev)}:</b> průměr je ${f(v.cr, 1)} let. ${souv}</p>`
    + '<div class="zpm-dvoj">' + figura({
      titul: `${o.nazev}: kde jsou starší a mladší než průměr`, sub: `Průměrný věk nositelů výkonu proti průměru ${f(v.cr, 1)} let.`,
      leg: legenda([['d-3', 'o 6 a víc let mladší'], ['d-2', '3–6'], ['d-1', '1–3'], ['d0', 'průměr'], ['d1', '1–3'], ['d2', '3–6'], ['d3', 'o 6 a víc let starší'], ['na', 'méně než 5 lidí']]),
      svg: mapaSvg(geo, o.uroven, h, { popis: `Mapa: ${o.nazev}, průměrný věk. Nejstarší ${s.slice(0, 3).map((x) => `${x.u} ${f(x.v, 1)}`).join(', ')}.`, popisky: o.uroven === 'kraj' ? [] : s.slice(0, 4).map((x) => x.u) }),
      zdroj: 'Zpráva o síti ZP MV ČR, stav k 1. 10. 2026; vlastní výpočet',
    }) + `<div>${zebricek('Nejstarší', s.slice(0, 6).map((x) => [x.u, f(x.v, 1), `hledá ${x.z} ze 7`]))}${zebricek('Nejmladší', s.slice(-4).reverse().map((x) => [x.u, f(x.v, 1), `hledá ${x.z} ze 7`]))}</div></div>`
    + `<p class="zpc-cap">Území, kde průměr tvoří méně než ${mapy.vek.min_osob} lidí (${v.potlaceno}), neukazujeme: šlo by z nich poznat konkrétního člověka.${v.pozn ? ` ${esc(v.pozn)}` : ''}</p>`
    + tabulka(`${o.nazev}: věk po územích · ${s.length}`, [UZ[o.uroven][0], 'Průměrný věk', 'Lidí', 'Pojišťoven hledá'], s.map((x) => [esc(x.u), f(x.v, 1), f(x.osob), f(x.z)]));
}

// ------------------------------------------------------------------ nuly

export function nulyHtml(d, geo, zp = '209') {
  const n = E.nuly(d);
  const sk = new Map(); for (const x of n.nikdo) sk.set(x.obor, [...(sk.get(x.obor) || []), x]);
  const mista = [...sk].sort((a, b) => b[1].length - a[1].length).map(([o, p]) => `<li><b>${esc(o)}</b> ${esc(p.map((x) => `${x.u}${x.z ? ` (hledá ${x.z})` : ''}`).join(', '))}</li>`).join('');
  const bezZajmu = n.nikdo.filter((x) => !x.z).length;
  const m = n.zp[zp]; const okresu = d.obory.find((o) => o.uroven === 'okres').uzemi;
  const h = new Map(okresu.map((r) => { const c = m.get(r.u)?.length || 0; return [r.u, { l: `s${c === 0 ? 0 : stupen(c, [1, 3, 6, 10]) + 1}`, tip: `${r.u}: ${c ? `chybí ${c} z ${d.okresni_obory} oborů` : 'má smlouvu ve všech oborech'}` }]; }));
  const volby = d.zp_s_daty.map((k) => `<option value="${esc(k)}"${k === zp ? ' selected' : ''}>${esc(zk(k))}</option>`).join('');
  const s = [...m].map(([u, o]) => ({ u, v: o.length, o })).sort((a, b) => b.v - a.v || a.u.localeCompare(b.u, 'cs'));
  return `<p class="zpc-note">Ve ${n.nikdo.length} případech nemá v oboru a území smlouvu žádná pojišťovna. Nemusí to být chyba: kardiochirurgie není v každém kraji schválně a na dialýzu se jezdí do sousedního okresu. U ${n.nikdo.length - bezZajmu} z nich ale aspoň jedna pojišťovna poskytovatele hledá.</p>`
    + `<ul class="zpm-nikdo">${mista}</ul>`
    + `<label class="zpc-sit-lbl">Kde chybí smlouva jedné pojišťovně, i když jiná ji tam má: <select class="zpc-sit-select" data-zpm-nuly>${volby}</select></label>`
    + '<div class="zpm-dvoj">' + figura({
      titul: `${zk(zp)}: v kolika oborech nemá v okrese nikoho`, sub: `Z ${d.okresni_obory} oborů sledovaných po okresech, jen ty, kde smlouvu má aspoň jedna jiná pojišťovna.`,
      leg: legenda([['s0', 'žádný'], ['s1', '1'], ['s2', '2–3'], ['s3', '4–6'], ['s4', '7–10'], ['s5', '11 a více']]),
      svg: mapaSvg(geo, 'okres', h, { popis: `Mapa okresů: ${zk(zp)}, počet oborů bez smlouvy. ${s.length ? `Nejvíc ${s.slice(0, 3).map((x) => `${x.u} ${x.v}`).join(', ')}.` : 'Všude má smlouvu.'}` }),
    }) + (s.length ? zebricek('Nejvíc oborů bez smlouvy', s.slice(0, 8).map((x) => [x.u, f(x.v)])) : '<div></div>') + '</div>'
    + '<p class="zpc-cap">VZP a VoZP počítají jen pracoviště, která mají v okrese hlavní místo, takže nula u nich může znamenat i ordinaci vedenou jinde. ZPŠ a RBP mají mimo své regiony málo pojištěnců.</p>'
    + (s.length ? tabulka(`${zk(zp)}: okresy a obory bez smlouvy · ${s.length}`, ['Okres', 'Oborů', 'Které'], s.map((x) => [esc(x.u), f(x.v), esc(x.o.join(', '))])) : '');
}

// ------------------------------------------------------------------ kdo tu pojišťuje

export function kmenHtml(d, geo, zp = '', poj) {
  const volby = [['', 'nejsilnější pojišťovna v území'], ...d.zp_s_daty.map((k) => [k, zk(k)])].map(([v, t]) => `<option value="${esc(v)}"${v === zp ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const nej = E.kmen(d, 'orp', null, poj); const pocty = d.zp_s_daty.map((k) => [k, nej.filter((x) => x.zp === k).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const x = zp ? E.kmen(d, 'orp', zp, poj) : nej; const s = sestupne(x);
  const h = new Map(x.map((r) => [r.u, { l: zp ? `s${stupen(r.v, [2, 10, 20, 35, 50])}` : `zp${r.zp}`, tip: `${r.u}: ${zk(r.zp)} ${f(r.v)} % z ${f(r.celkem)} lidí` }]));
  const vseho = [...poj.orp.values()].reduce((a, p) => a + p.celkem, 0);
  return `<p class="zpc-note">Zprávy ukazují pojištěnce i po obvodech obcí s rozšířenou působností, tedy jemněji než po okresech. Dohromady ${mil(vseho).replace('milionu', 'milionu lidí')}. Nejsilnější je ${esc(vycet(pocty.map(([k, n]) => `${zk(k)} v ${n}`)))} obvodech.</p>`
    + `<label class="zpc-sit-lbl">Ukázat: <select class="zpc-sit-select" data-zpm-kmen>${volby}</select></label>`
    + '<div class="zpm-dvoj">' + figura({
      titul: zp ? `${zk(zp)}: podíl na pojištěncích` : 'Kdo má v obvodu nejvíc pojištěnců', sub: 'Pojištěnci s evidovaným bydlištěm v území.',
      leg: legenda(zp ? [['s0', 'do 2 %'], ['s1', '2–10 %'], ['s2', '10–20 %'], ['s3', '20–35 %'], ['s4', '35–50 %'], ['s5', 'přes 50 %']] : pocty.map(([k]) => [`zp${k}`, zk(k)])),
      svg: mapaSvg(geo, 'orp', h, { popis: zp ? `Mapa podílu ${zk(zp)}. Nejvíc ${s.slice(0, 3).map((r) => `${r.u} ${f(r.v)} %`).join(', ')}.` : `Mapa nejsilnější pojišťovny: ${pocty.map(([k, n]) => `${zk(k)} ${n} obvodů`).join(', ')}.` }),
    }) + (zp ? zebricek('Nejvyšší podíl', s.slice(0, 8).map((r) => [r.u, `${f(r.v)} %`])) : zebricek('Kde nevede VZP', s.filter((r) => r.zp !== '111').slice(0, 10).map((r) => [r.u, `${f(r.v)} %`, zk(r.zp)]))) + '</div>'
    + tabulka(`Všechny obvody · ${s.length}`, ['ORP', 'Pojišťovna', 'Podíl', 'Lidí celkem'], s.map((r) => [esc(r.u), esc(zk(r.zp)), `${f(r.v, 1)} %`, f(r.celkem)]));
}

// ------------------------------------------------------------------ změny za rok

export function zmenyHtml(d, mapy, geo, oborId, zp = '111') {
  const kody = ['111', '207', '213']; const z = Object.fromEntries(kody.map((k) => [k, E.zmena(d, mapy, oborId, k)]).filter(([, v]) => v));
  const k = z[zp] ? zp : Object.keys(z)[0];
  if (!k) return '<p class="zpc-note">Pro tento obor loňský stav nemáme.</p>';
  const v = z[k]; const o = v.obor; const s = sestupne(v.uzemi);
  const h = new Map(v.uzemi.filter((x) => x.v != null).map((x) => { const a = Math.abs(x.v); const st = a < 0.5 ? 0 : a < 1.5 ? 1 : a < 3 ? 2 : 3; return [x.u, { l: `d${x.v < 0 && st ? '-' : ''}${st}`, tip: `${x.u}: ${f(x.predtim, 1)} → ${f(x.nyni, 1)} úv. (${znam(x.v, 1)})` }]; }));
  return `<p class="zpc-note"><b>${esc(o.nazev)}:</b> za tentýž rok vykázala ${esc(vycet(Object.entries(z).map(([q, x]) => `${zk(q)} ${znam(x.celkem, 1)}`)))} úvazku. Sítě přitom mají z velké části stejné. Část rozdílu můžou dělat nové smlouvy, část to, odkud pojišťovna úvazky bere. Ze zpráv se to rozlišit nedá.</p>`
    + `<label class="zpc-sit-lbl">Pojišťovna: <select class="zpc-sit-select" data-zpm-zmeny>${Object.keys(z).map((q) => `<option value="${q}"${q === k ? ' selected' : ''}>${esc(zk(q))}</option>`).join('')}</select></label>`
    + '<div class="zpm-dvoj">' + figura({
      titul: `${zk(k)}, ${o.nazev.toLowerCase()}: kde úvazků přibylo a ubylo`, sub: `Rozdíl mezi podzimem 2025 a 1. 10. 2026. Celá země ${znam(v.celkem, 1)}.`,
      leg: legenda([['d-3', 'úbytek 3 a víc'], ['d-2', '1,5–3'], ['d-1', '0,5–1,5'], ['d0', 'beze změny'], ['d1', '0,5–1,5'], ['d2', '1,5–3'], ['d3', 'přírůstek 3 a víc']]),
      svg: mapaSvg(geo, o.uroven, h, { popis: `Mapa změny úvazků ${zk(k)}, ${o.nazev}. Přibylo nejvíc ${s.slice(0, 3).map((x) => `${x.u} ${znam(x.v, 1)}`).join(', ')}, ubylo ${s.slice(-3).map((x) => `${x.u} ${znam(x.v, 1)}`).join(', ')}.` }),
      zdroj: `Zpráva o síti ${zk(k)}, stav k 1. 10. 2026`,
    }) + `<div>${zebricek('Přibylo', s.slice(0, 5).filter((x) => x.v > 0).map((x) => [x.u, znam(x.v, 1)]))}${zebricek('Ubylo', s.slice(-5).reverse().filter((x) => x.v < 0).map((x) => [x.u, znam(x.v, 1)]))}</div></div>`
    + tabulka(`${zk(k)}, ${o.nazev}: všechna území · ${s.length}`, [UZ[o.uroven][0], 'Loni', 'Letos', 'Rozdíl'], s.map((x) => [esc(x.u), f(x.predtim, 1), f(x.nyni, 1), znam(x.v, 1)]));
}

// ------------------------------------------------------------------ odpovědi

export function odpovediHtml(d, mapy) {
  const cit = (x) => (x.citace ? ` <q>${esc(x.citace)}</q>` : '');
  const mz = mapy.ministerstvo.body.map((b) => `<div><dt>${esc(b.otazka)}</dt><dd>${esc(b.odpoved)}${cit(b)}</dd></div>`).join('');
  const zp = d.zp_s_daty.map((k) => {
    const o = mapy.odpovedi[k];
    const radek = (t, x) => (x ? `<div><dt>${t}</dt><dd>${esc(x.shrnuti)}${cit(x)}</dd></div>` : '');
    return `<details class="zpc-acc" data-zp="${esc(k)}"><summary>${esc(zk(k))} · ${den(o.datum)} · ${esc(o.vysledek)}</summary><div class="zpc-acc-body"><dl class="zpm-odp">${radek('Co počítá', o.jednotka)}${radek('Čí úvazky', o.uvazky)}${radek('Podle čeho hledá', o.zajem)}${radek('Metodika', o.metodika)}${radek('Data', o.data)}${radek('Zvláštní otázka', o.zvlast)}</dl><p class="zpc-cap">Č. j. ${esc(o.cj)}</p></div></details>`;
  }).join('');
  return `<p class="zpc-note">Žádosti odešly ${den(mapy.zadost.podano)} sedmi pojišťovnám a ministerstvu. Odpovědělo všech osm. ZPŠ a RBP část informací odmítly rozhodnutím.</p>`
    + `<div class="zpm-mz"><h4>Ministerstvo zdravotnictví · ${den(mapy.ministerstvo.datum)}</h4><dl class="zpm-odp">${mz}</dl><p class="zpc-cap">Č. j. ${esc(mapy.ministerstvo.cj)}</p></div><div class="zpc-accs">${zp}</div>`;
}

// ------------------------------------------------------------------ skládání a DOM

export function renderVse(d, mapy, geo, stav = {}) {
  const o = stav.obor || VYCHOZI_OBOR; const poj = E.pojistenci(d);
  return {
    zpmVerdikt: () => verdiktHtml(d, mapy), zpmPravidla: () => pravidlaHtml(d, mapy), zpmLide: () => lideHtml(d, geo, o, poj), zpmSedm: () => sedmHtml(d, geo, o),
    zpmNahoda: () => nahodaHtml(d, geo), zpmRika: () => rikaHtml(d, mapy), zpmPotreba: () => potrebaHtml(d, geo, o), zpmVek: () => vekHtml(d, mapy, geo, o),
    zpmNuly: () => nulyHtml(d, geo, stav.nuly), zpmKmen: () => kmenHtml(d, geo, stav.kmen || '', poj), zpmZmeny: () => zmenyHtml(d, mapy, geo, o, stav.zmeny), zpmOdpovedi: () => odpovediHtml(d, mapy),
  };
}
export const PODLE_OBORU = ['zpmLide', 'zpmSedm', 'zpmPotreba', 'zpmVek', 'zpmZmeny'];

export function volbaOboruHtml(d, obor = VYCHOZI_OBOR) {
  const sk = [['orp', 'Po obvodech ORP'], ['okres', 'Po okresech'], ['kraj', 'Po krajích']].map(([u, t]) => `<optgroup label="${t}">${d.obory.filter((o) => o.uroven === u).map((o) => `<option value="${esc(o.id)}"${o.id === obor ? ' selected' : ''}>${esc(o.nazev)}</option>`).join('')}</optgroup>`).join('');
  return `<label for="zpmObor">Obor pro mapy</label><select id="zpmObor" class="zpc-sit-select">${sk}</select>`;
}

export function bootMapySiti(doc = globalThis.document) {
  const root = doc?.getElementById('modul-mapy-siti');
  if (!root || root.dataset.zpmInit === '1') return;
  root.dataset.zpmInit = '1';
  Promise.all([loadJson(DATA.d), loadJson(DATA.mapy), loadJson(DATA.geo)]).then(([d, mapy, geo]) => {
    if (!d || !mapy || !geo) { doc.getElementById('zpmVerdikt').innerHTML = '<p class="zpc-note">Data map se nepodařilo načíst.</p>'; return; }
    const zAdresy = new URLSearchParams(globalThis.location?.search || '').get('obor');
    const stav = { obor: d.obory.some((o) => o.id === zAdresy) ? zAdresy : VYCHOZI_OBOR };
    const kresli = (ids) => {
      const r = renderVse(d, mapy, geo, stav);
      for (const id of ids || Object.keys(r)) { const el = doc.getElementById(id); if (el) el.innerHTML = r[id](); }
      try { initZpInteract(doc); } catch (_) { /* tooltipy a animace jsou vylepšení, čísla jsou v tabulkách */ }
    };
    doc.getElementById('zpmVolba').innerHTML = volbaOboruHtml(d, stav.obor);
    kresli();
    root.addEventListener('change', (e) => {
      const t = e.target;
      const zpet = (sel) => root.querySelector(sel)?.focus();
      if (t.id === 'zpmObor') {
        stav.obor = t.value; kresli(PODLE_OBORU);
        try { const u = new URL(globalThis.location.href); u.searchParams.set('obor', t.value); globalThis.history.replaceState(null, '', u); } catch (_) { /* adresa je jen pohodlí */ }
      } else if (t.matches?.('[data-zpm-nuly]')) { stav.nuly = t.value; kresli(['zpmNuly']); zpet('[data-zpm-nuly]'); }
      else if (t.matches?.('[data-zpm-kmen]')) { stav.kmen = t.value; kresli(['zpmKmen']); zpet('[data-zpm-kmen]'); }
      else if (t.matches?.('[data-zpm-zmeny]')) { stav.zmeny = t.value; kresli(['zpmZmeny']); zpet('[data-zpm-zmeny]'); }
    });
  });
}

if (typeof document !== 'undefined' && document.getElementById('modul-mapy-siti')) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => bootMapySiti(document), { once: true });
  else bootMapySiti(document);
}
