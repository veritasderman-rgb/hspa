// Zprávy o síti: „Moje území“ a vysvětlení, na co se čtenář dívá.
//
// Čtenář zadá obec. Stránka najde její ORP, okres a kraj a pro každý ze 48 oborů ukáže území,
// na kterém se obor podle nařízení vlády sleduje: kolik pojišťoven tam hlásí zájem o novou smlouvu,
// jakou síť vykazují a kolik míst poskytování v oboru vede registr ÚZIS (NRPZS). Na vyžádání
// dotáhne seznam těch míst z data/pojistovny-zpravy-siti-mista-<okres>.json (plochý název, viz tests/data-flat-pojistovny.test.js).
//
// Čisté funkce (testované): hledejObce, uzemiObce, radkyUzemi, mojeUzemiHtml, anatomieHtml, mistaHtml.
// Stránka je jen složí; bez registru (soubor chybí) se část o registru vynechá.

import { escapeHtml, formatNumberCz } from './page-shared.js';
import { ZP, ZP_BY_KOD } from './zp-palette.js';

export const REGISTR_URL = 'data/pojistovny-zpravy-siti-registr.json';
export const OBCE_URL = 'data/obce-uzemi.json';
export const MISTA_PREFIX = 'data/pojistovny-zpravy-siti-mista-';

const esc = escapeHtml;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const n0 = (v) => (isNum(v) ? formatNumberCz(v, { minDecimals: 0, maxDecimals: 0 }) : '—');
const n1 = (v) => (isNum(v) ? formatNumberCz(v, { minDecimals: 1, maxDecimals: 1 }) : '—');
const zk = (kod) => ZP_BY_KOD[String(kod)]?.zkratka || String(kod);
const bezDia = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const UROVEN = { orp: 'ORP', okres: 'okres', kraj: 'kraj' };
const UROVEN_DLOUHE = { orp: 'správní obvod obce s rozšířenou působností', okres: 'okres', kraj: 'kraj' };
const poradiZp = (kody) => { const p = ZP.map((z) => z.kod).filter((k) => kody.includes(k)); return [...p, ...kody.filter((k) => !p.includes(k))]; };

/** Obce, jejichž název začíná dotazem (bez diakritiky), pak ty, které ho obsahují. Nejvýš `limit`. */
export function hledejObce(obce, dotaz, limit = 8) {
  const q = bezDia(dotaz);
  if (!obce || q.length < 2) return [];
  const zac = []; const obs = [];
  for (let i = 0; i < obce.obce.length; i += 1) {
    const n = bezDia(obce.obce[i][0]);
    if (n === q) zac.unshift(i);
    else if (n.startsWith(q)) zac.push(i);
    else if (obs.length < limit && n.includes(q)) obs.push(i);
  }
  return [...zac, ...obs].slice(0, limit).map((i) => ({ i, nazev: obce.obce[i][0], okres: obce.okres[obce.obce[i][1]], orp: obce.orp[obce.obce[i][2]] }));
}

/** Území obce: ORP, okres a kraj (kraj z řádků okresního oboru ve zprávách). */
export function uzemiObce(d, obce, index) {
  const o = obce?.obce?.[index];
  if (!o) return null;
  const okres = obce.okres[o[1]];
  const okresni = d.obory.find((x) => x.uroven === 'okres');
  const kraj = okresni?.uzemi.find((r) => r.u === okres)?.k || null;
  return { obec: o[0], orp: obce.orp[o[2]], okres, kraj };
}

/**
 * Jeden řádek na obor: území podle úrovně oboru, kdo hlásí zájem, síť po pojišťovnách, počet v registru.
 * @returns {{id,nazev,uroven,uzemi,dojezd,zajem:string[],bezZajmu:string[],neuvadi:string[],sit:object,registr:number|null,potreba:string|null}[]}
 */
export function radkyUzemi(d, registr, uz) {
  return d.obory.map((o) => {
    const nazevUzemi = uz[o.uroven];
    const r = o.uzemi.find((x) => x.u === nazevUzemi);
    const kody = poradiZp(d.zp_s_daty || []);
    const zajem = []; const bezZajmu = []; const neuvadi = []; const sit = {};
    for (const k of kody) {
      const v = r?.[k];
      if (!v) { neuvadi.push(k); continue; }
      sit[k] = { p: v[0], u: v[1], poj: v[2] };
      if (v[3] === 1) zajem.push(k); else if (v[3] === 0) bezZajmu.push(k); else neuvadi.push(k);
    }
    const reg = registr?.obory?.[o.id];
    return {
      id: o.id, nazev: o.nazev, uroven: o.uroven, uzemi: nazevUzemi, dojezd: o.dojezd_min,
      zajem, bezZajmu, neuvadi, sit,
      potreba: r?.['111']?.[4] || null,
      registr: reg ? (reg.uzemi[nazevUzemi] || 0) : null,
    };
  });
}

const zpChip = (k, trida = '') => `<span class="zpsu-zp ${trida}">${esc(zk(k))}</span>`;

function radekHtml(x, hledajicich) {
  const hodnoty = Object.values(x.sit).map((s) => s.p).filter(isNum);
  const rozpeti = hodnoty.length ? (Math.min(...hodnoty) === Math.max(...hodnoty) ? n0(hodnoty[0]) : `${n0(Math.min(...hodnoty))}–${n0(Math.max(...hodnoty))}`) : '—';
  const kdo = x.zajem.length ? x.zajem.map((k) => zpChip(k, 'zpsu-zp--ano')).join(' ') : '<span class="zpc-na">nikdo</span>';
  const reg = x.registr == null ? '<span class="zpc-na" title="registr tento obor samostatně nevede">—</span>'
    : `${n0(x.registr)}${x.registr ? ` <button type="button" class="zpsu-btn" data-zpsu-mista="${esc(x.id)}" aria-expanded="false">kdo to je</button>` : ''}`;
  return `<tr data-zpsu-radek="${esc(x.id)}"><th scope="row">${esc(x.nazev)}<small>${esc(UROVEN[x.uroven])} ${esc(x.uzemi)} · do ${x.dojezd} min</small></th>`
    + `<td class="zpsu-meter"><b>${x.zajem.length}</b> z ${hledajicich(x)}${x.potreba ? `<small>VZP: chybí ${esc(String(x.potreba))} úv.</small>` : ''}</td>`
    + `<td class="zpc-txt">${kdo}</td><td>${rozpeti}</td><td>${reg}</td></tr>`;
}

/** Výsledek pro zadanou obec: dlaždice, tabulka oborů se zájmem, sbalená tabulka oborů bez zájmu. */
export function mojeUzemiHtml(d, registr, uz) {
  if (!uz) return '';
  const radky = radkyUzemi(d, registr, uz);
  const uvadi = (x) => x.zajem.length + x.bezZajmu.length;
  const hledane = radky.filter((x) => x.zajem.length).sort((a, b) => b.zajem.length / (uvadi(b) || 1) - a.zajem.length / (uvadi(a) || 1) || b.zajem.length - a.zajem.length);
  const klid = radky.filter((x) => !x.zajem.length && uvadi(x) > 0);
  const nevime = radky.filter((x) => uvadi(x) === 0);
  const vetsina = hledane.filter((x) => x.zajem.length > uvadi(x) / 2);
  const head = '<th scope="col">Obor a území</th><th scope="col">Zájem hlásí</th><th scope="col" class="zpc-txt">Které pojišťovny</th><th scope="col">Smluvních pracovišť<br>(rozpětí pojišťoven)</th><th scope="col">Míst v registru ÚZIS</th>';
  const tab = (pole, label) => `<div class="zpc-tbl zpsu-tbl" tabindex="0" role="region" aria-label="${esc(label)}"><table><thead><tr>${head}</tr></thead><tbody>${pole.map((x) => radekHtml(x, uvadi)).join('')}</tbody></table></div>`;
  const dl = [['Obec', uz.obec], ['ORP', uz.orp], ['Okres', uz.okres], ['Kraj', uz.kraj]].map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b || '—')}</dd></div>`).join('');
  return `<dl class="zpsu-kde">${dl}</dl>`
    + '<div class="zpsu-tiles">'
    + `<div class="zpsu-tile zpsu-tile--hl"><b>${hledane.length}</b><span>z ${radky.length} oborů: aspoň jedna pojišťovna tu hledá nového poskytovatele</span></div>`
    + `<div class="zpsu-tile"><b>${vetsina.length}</b><span>oborů, kde zájem hlásí většina pojišťoven, které ho po území uvádějí</span></div>`
    + `<div class="zpsu-tile"><b>${klid.length}</b><span>oborů, kde tu nového poskytovatele nehledá žádná pojišťovna</span></div>`
    + '</div>'
    + (hledane.length ? `<h4 class="zpsu-h4">Koho tu pojišťovny hledají</h4>${tab(hledane, 'Obory, kde pojišťovny hlásí zájem o novou smlouvu')}` : '<p class="zpc-note">V tomto území žádná pojišťovna zájem o novou smlouvu nehlásí.</p>')
    + (klid.length ? `<details class="zpc-acc zpc-acc--tbl"><summary>Obory, kde tu žádná pojišťovna nikoho nehledá · ${klid.length}</summary><div class="zpc-acc-body">${tab(klid, 'Obory bez hlášeného zájmu')}</div></details>` : '')
    + (nevime.length ? `<p class="zpc-cap">Bez údaje o zájmu v tomto území: ${esc(nevime.map((x) => x.nazev).join(', '))}.</p>` : '')
    + '<p class="zpc-cap">„Zájem“ znamená, že pojišťovna ve zprávě uvedla území jako místo, kde chce uzavřít novou smlouvu. Neznamená to automaticky, že tam péče chybí, a „nikoho nehledá“ neznamená, že je jí dost: každá pojišťovna si hranici určuje sama. '
    + `Počet pracovišť se mezi pojišťovnami nesčítá, tentýž lékař má zpravidla smlouvu s několika z nich. ${registr ? `Registr ÚZIS: ${esc(registr.jednotka)}, stav k ${esc(registr.stav_k)}.` : ''}</p>`;
}

/** Okresní soubory, které je třeba načíst pro seznam míst: ORP může ležet ve více okresech. */
export function okresyProMista(d, registr, uroven, uz) {
  if (uroven === 'kraj') return d.obory.find((o) => o.uroven === 'okres').uzemi.filter((r) => r.k === uz.kraj).map((r) => r.u);
  if (uroven === 'orp') return [...new Set([uz.okres, ...(registr?.orp_okresy?.[uz.orp] || [])])];
  return [uz.okres];
}

/** Seznam míst z registru pro obor v území. `mista` = spojená pole z okresních souborů. */
export function mistaHtml(mista, obor, uroven, uzemi, limit = 200) {
  const pole = mista.filter((m) => m[4].includes(obor) && (uroven !== 'orp' || m[3] === uzemi));
  if (!pole.length) return '<p class="zpc-note">Registr tu v oboru žádné místo poskytování nevede.</p>';
  const li = pole.slice(0, limit).map((m) => `<li><b>${esc(m[0])}</b><span>${esc([m[1], m[2]].filter(Boolean).join(', '))}</span>`
    + `<span class="zpsu-sml">${m[5].length ? `smlouva zařízení k 31. 12. 2024: ${poradiZp(m[5]).map((k) => esc(zk(k))).join(', ')}` : 'v číselníku smluvních zařízení k 31. 12. 2024 není'}</span></li>`).join('');
  return `<p class="zpc-note"><b>${n0(pole.length)}</b> míst poskytování s oprávněním v oboru${pole.length > limit ? `, zobrazeno prvních ${limit}` : ''}.</p><ul class="zpsu-mista">${li}</ul>`
    + '<p class="zpc-cap">Zdroj: ÚZIS, Národní registr poskytovatelů zdravotních služeb. Smlouva je z číselníku zařízení podle údajů pojišťoven a týká se zařízení jako celku, ne jednotlivé odbornosti; novější stav veřejně není.</p>';
}

/**
 * „Co znamená číslo“: jeden skutečný řádek zprávy rozebraný po údajích.
 * Bere praktické lékaře v zadaném ORP (výchozí první ORP se zájmem aspoň dvou pojišťoven).
 */
export function anatomieHtml(d, uzemi = null) {
  const o = d.obory.find((x) => x.id === '001') || d.obory[0];
  const r = (uzemi && o.uzemi.find((x) => x.u === uzemi)) || o.uzemi.find((x) => x.z >= 2 && x['111']?.[3] === 1 && x['111']?.[4]) || o.uzemi[0];
  const v = r['111'] || Object.values(r).find(Array.isArray);
  const dalsi = poradiZp(d.zp_s_daty || []).filter((k) => k !== '111' && r[k]).map((k) => `${zk(k)} ${n0(r[k][0])}`).join(' · ');
  const polozky = [
    [n0(v[0]), 'pracovišť', 'Ordinace, se kterými má pojišťovna v území smlouvu. Některé pojišťovny místo pracovišť počítají poskytovatele: jedna firma se třemi ordinacemi je pak jednou.'],
    [n1(v[1]), 'úvazku', 'Součet úvazků lékařů a dalších zdravotníků sjednaných ve smlouvách. Říká víc než počet ordinací: ordinace otevřená dva dny v týdnu je pracoviště, ale jen 0,4 úvazku.'],
    [n0(v[2]), 'pojištěnců', 'Kolik lidí s bydlištěm v území je u této pojišťovny. Bez tohoto čísla nejde poznat, jestli je síť velká, nebo malá.'],
    [v[3] === 1 ? '● zájem' : v[3] === 0 ? '○ bez zájmu' : '— neuvádí', v[4] ? `chybí ${v[4]} úv.` : '', 'Pojišťovna říká, že tu chce uzavřít novou smlouvu. Jen VZP uvádí, kolik úvazků jí chybí; ostatní píší ano, nebo ne.'],
  ];
  return `<p class="zpc-note">Příklad: <b>${esc(o.nazev)}</b>, ${esc(UROVEN_DLOUHE[o.uroven])} <b>${esc(r.u)}</b>, řádek ze zprávy VZP.</p>`
    + `<div class="zpsu-anat">${polozky.map(([cislo, jedn, text]) => `<div class="zpsu-anat-b"><b>${esc(cislo)}</b><i>${esc(jedn)}</i><p>${esc(text)}</p></div>`).join('')}</div>`
    + (dalsi ? `<p class="zpc-cap">Totéž území u ostatních pojišťoven (pracoviště): ${esc(dalsi)}. Čísla se nesčítají: tentýž lékař má zpravidla smlouvu s několika pojišťovnami a je v každém z nich.</p>` : '');
}

/** Schéma: odkud zpráva je a kudy data tečou. Čisté SVG, text v češtině, barvy z tokenů. */
export function schemaSvg() {
  const box = (x, y, w, h, t1, t2, hl = false) => `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" class="${hl ? 'zpsu-s-hl' : 'zpsu-s-box'}"/>`
    + `<text x="${x + w / 2}" y="${y + (t2 ? h / 2 - 4 : h / 2 + 5)}" text-anchor="middle" class="zpsu-s-t1">${esc(t1)}</text>`
    + (t2 ? `<text x="${x + w / 2}" y="${y + h / 2 + 15}" text-anchor="middle" class="zpsu-s-t2">${esc(t2)}</text>` : '') + '</g>';
  const sipka = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="zpsu-s-ln" marker-end="url(#zpsuSipka)"/>`;
  return '<svg class="zpsu-schema" viewBox="0 0 880 330" role="img" aria-labelledby="zpsuSchemaT zpsuSchemaD">'
    + '<title id="zpsuSchemaT">Jak vzniká zpráva o síti</title>'
    + '<desc id="zpsuSchemaD">Zákon ukládá sedmi pojišťovnám zveřejnit zprávu o síti. Každá do ní píše smluvní síť, pojištěnce a území se zájmem o smlouvu. Jednotný tvar zákon neurčuje, proto zprávy převádíme do jednoho tvaru a doplňujeme registr poskytovatelů.</desc>'
    + '<defs><marker id="zpsuSipka" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="zpsu-s-ar"/></marker></defs>'
    + box(20, 20, 250, 62, 'Zákon o veřejném zdravotním pojištění', '§ 52a, poprvé za rok 2026')
    + box(20, 110, 250, 62, 'Nařízení vlády o místní dostupnosti', '48 oborů a dojezdová doba')
    + box(330, 60, 220, 72, '7 zdravotních pojišťoven', 'stav k 1. 10., zveřejnit do 30. 11.', true)
    + sipka(270, 51, 328, 85) + sipka(270, 141, 328, 108)
    + box(620, 12, 240, 46, 'Smluvní síť', 'poskytovatelé a úvazky po území')
    + box(620, 68, 240, 46, 'Pojištěnci', 'kolik jich v území bydlí')
    + box(620, 124, 240, 46, 'Zájem o smlouvu', 'kde pojišťovna hledá nové')
    + sipka(550, 85, 618, 37) + sipka(550, 96, 618, 91) + sipka(550, 108, 618, 145)
    + '<text x="440" y="158" text-anchor="middle" class="zpsu-s-t2">tvar ani jednotky zákon neurčuje:</text>'
    + '<text x="440" y="175" text-anchor="middle" class="zpsu-s-t2">PDF, XLSX, Power BI</text>'
    + box(330, 220, 220, 72, 'Tato stránka', 'vše převedeno do jednoho tvaru', true)
    + sipka(740, 170, 552, 240)
    + box(20, 226, 250, 60, 'Registr poskytovatelů ÚZIS', 'kdo v území ordinuje')
    + sipka(270, 256, 328, 256)
    + box(620, 226, 240, 60, 'Moje území', 'co to znamená pro vaši obec')
    + sipka(550, 256, 618, 256)
    + '</svg>';
}

/** Statická část vysvětlení (schéma + tři věci, které je dobré vědět). */
export function vysvetleniHtml(d) {
  return `<div class="zpsu-schema-wrap" tabindex="0" role="region" aria-label="Schéma: jak vzniká zpráva o síti">${schemaSvg()}</div>`
    + '<h4 class="zpsu-h4">Co znamená jedno číslo</h4>'
    + `<div data-zpsu-anat>${anatomieHtml(d)}</div>`
    + '<h4 class="zpsu-h4">Proč čísla pojišťoven nejdou jednoduše srovnat</h4>'
    + '<ol class="zpsu-proc">'
    + '<li><b>Každá počítá něco jiného.</b> Pět pojišťoven uvádí pracoviště, ZPŠ poskytovatele a RBP zařízení. Úvazky jsou někde jen lékařů, jinde všech zdravotníků.</li>'
    + '<li><b>„Zájem“ nemá společnou definici.</b> VZP k němu uvádí, kolik úvazků jí v území chybí. Ostatní uvádějí jen seznam území a každá ho sestavila podle něčeho jiného.</li>'
    + '<li><b>Nikdo to neřídí.</b> Zákon říká, co ve zprávě má být, ale ne v jakém tvaru a jednotkách. Ministerstvo 22. 12. 2026 potvrdilo, že metodiku nevydalo a teď ji nepřipravuje.</li>'
    + '</ol>';
}

// ------------------------------------------------------------------ zapojení do stránky

const ovladaniHtml = () => '<div class="zpsu-form"><label for="zpsuObec">Vaše obec</label>'
  + '<input id="zpsuObec" type="search" autocomplete="off" inputmode="search" placeholder="například Trutnov" aria-controls="zpsuNavrhy" aria-describedby="zpsuPopis">'
  + '<ul id="zpsuNavrhy" class="zpsu-navrhy" hidden></ul>'
  + '<p id="zpsuPopis" class="zpc-cap">Stačí obec, ulice není potřeba: zprávy pojišťoven jdou nejpodrobněji na úroveň obce s rozšířenou působností. Nic se nikam neodesílá, hledá se ve vašem prohlížeči.</p></div>'
  + '<div id="zpsuVysledek" aria-live="polite"></div>';

/**
 * Oživí sekci „Moje území“. `nacti(url)` vrací Promise s JSON nebo null.
 */
export function bootMojeUzemi(doc, d, nacti) {
  const box = doc.getElementById('zpsMojeUzemi');
  const vysv = doc.getElementById('zpsVysvetleni');
  if (vysv) vysv.innerHTML = vysvetleniHtml(d);
  if (!box) return;
  box.innerHTML = ovladaniHtml();
  const input = box.querySelector('#zpsuObec');
  const navrhy = box.querySelector('#zpsuNavrhy');
  const vysledek = box.querySelector('#zpsuVysledek');
  let obce = null; let registr = null; let uz = null; let nabidka = [];
  const cacheMist = new Map();
  const data = Promise.all([nacti(OBCE_URL), nacti(REGISTR_URL)]).then(([o, r]) => { obce = o; registr = r; if (!o) vysledek.innerHTML = '<p class="zpc-note">Seznam obcí se nepodařilo načíst.</p>'; });

  const zavri = () => { navrhy.hidden = true; navrhy.innerHTML = ''; };
  const vyber = (i) => {
    uz = uzemiObce(d, obce, i);
    if (!uz) return;
    input.value = uz.obec;
    zavri();
    vysledek.innerHTML = mojeUzemiHtml(d, registr, uz);
    const anat = vysv?.querySelector('[data-zpsu-anat]');
    if (anat) anat.innerHTML = anatomieHtml(d, uz.orp);
    try { globalThis.history?.replaceState(null, '', `#obec=${encodeURIComponent(`${uz.obec}|${uz.okres}`)}`); } catch (_) { /* adresa je jen pohodlí */ }
  };
  input.addEventListener('input', () => {
    data.then(() => {
      nabidka = hledejObce(obce, input.value);
      if (!nabidka.length) { zavri(); return; }
      navrhy.innerHTML = nabidka.map((n) => `<li><button type="button" data-zpsu-obec="${n.i}">${esc(n.nazev)}<small>okres ${esc(n.okres)}${n.orp !== n.nazev ? ` · ORP ${esc(n.orp)}` : ''}</small></button></li>`).join('');
      navrhy.hidden = false;
    });
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && nabidka.length) { e.preventDefault(); vyber(nabidka[0].i); }
    if (e.key === 'Escape') zavri();
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-zpsu-obec]');
    if (b) { vyber(Number(b.dataset.zpsuObec)); return; }
    const m = e.target.closest?.('[data-zpsu-mista]');
    if (!m || !uz || !registr) return;
    const tr = m.closest('tr');
    const otevreny = tr.nextElementSibling?.matches?.('.zpsu-mista-tr') ? tr.nextElementSibling : null;
    if (otevreny) { otevreny.remove(); m.setAttribute('aria-expanded', 'false'); return; }
    const obor = d.obory.find((o) => o.id === m.dataset.zpsuMista);
    if (!obor) return;
    const okresy = okresyProMista(d, registr, obor.uroven, uz);
    const radek = doc.createElement('tr');
    radek.className = 'zpsu-mista-tr';
    radek.innerHTML = '<td colspan="5"><p class="zpc-note" role="status">Načítám registr…</p></td>';
    tr.after(radek);
    m.setAttribute('aria-expanded', 'true');
    Promise.all(okresy.map((ok) => {
      const soubor = registr.okresy?.[ok]?.soubor;
      if (!soubor) return Promise.resolve([]);
      if (!cacheMist.has(soubor)) cacheMist.set(soubor, nacti(MISTA_PREFIX + soubor).then((x) => x?.mista || []));
      return cacheMist.get(soubor);
    })).then((casti) => { radek.firstElementChild.innerHTML = mistaHtml(casti.flat(), obor.id, obor.uroven, uz[obor.uroven]); });
  });
  // odkaz s obcí v adrese (#obec=Název|okres)
  const h = /^#obec=(.+)$/.exec(globalThis.location?.hash || '');
  if (h) {
    data.then(() => {
      const [nazev, okres] = decodeURIComponent(h[1]).split('|');
      const i = obce?.obce.findIndex((o) => o[0] === nazev && (!okres || obce.okres[o[1]] === okres));
      if (i >= 0) vyber(i);
    });
  }
}
