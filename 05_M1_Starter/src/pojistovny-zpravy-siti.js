// Srovnávač pojišťoven — stránka Zprávy o síti (pojistovny-zpravy-siti.html).
//
// Čte data/pojistovny-zpravy-siti.json (ingest/transform_pojistovny_zpravy_siti.js): zprávy o síti
// smluvních poskytovatelů, které pojišťovny zveřejňují podle § 52a zákona č. 48/1997 Sb., převedené
// do jednoho tvaru obor × pojišťovna × území. Všechna čísla i součty počítá transform; modul jen kreslí.
//
// Sekce (každá má vlastní kontejner, chybí-li, přeskočí se):
//   #zpsZverejneni   kdo zprávu zveřejnil, kde a v jaké podobě (7 ZP)
//   #zpsNalezitosti  co ze zákonných náležitostí § 52a jsme ve zprávě našli (inventář, ne právní posudek)
//   #zpsZajem        v kolika územích pojišťovna hlásí zájem o novou smlouvu (bary + obor × ZP)
//   #zpsShoda        okresy, na kterých se pojišťovny shodují
//   #zpsSit          šíře sítě: pracoviště nebo úvazky po oborech
//   #zpsObor         území po území pro vybraný obor
//   #zpsZmeny        meziroční změna sítě
//
// Co se NEsrovnává: kapacita „na pojištěnce“. Tentýž lékař má smlouvu s více pojišťovnami, úvazek
// se mezi ně nedělí; poměr úvazků a pojištěnců jedné pojišťovny o dostupnosti nic neříká.
//
// Čisté funkce (testované bez DOM): zpKody, zverejneniHtml, nalezitostiHtml, zajemUroven, zajemHtml,
// shodaHtml, sitHtml, oborHtml, zmenyHtml, renderZpravySiti. DOM část: bootZpravySiti.

import { escapeHtml, formatNumberCz } from './page-shared.js';
import { rankedBars, heatmap, coverageMatrix, isNum } from './zp-viz.js';
import { ZP, ZP_BY_KOD } from './zp-palette.js';
import { initZpInteract } from './zp-interact.js';
import { loadJson } from './pojistovny-shared.js';

const esc = escapeHtml;
export const DATA_URL = 'data/pojistovny-zpravy-siti.json';
export const SRC = 'Zprávy o síti pojišťoven podle § 52a zákona č. 48/1997 Sb., stav k 1. 10. 2026';
const UROVEN = { orp: 'ORP', okres: 'okresy', kraj: 'kraje' };
const FORMA = { pdf: 'PDF', xlsx: 'XLSX a webový filtr', powerbi: 'report Power BI', web: 'web' };
const STAV_ZPRAVY = { zverejnena: 'zveřejněna', castecne: 'částečně', nenalezena: 'nenalezena' };

const n0 = (v) => (isNum(v) ? formatNumberCz(v, { minDecimals: 0, maxDecimals: 0 }) : '—');
const n1 = (v) => (isNum(v) ? formatNumberCz(v, { minDecimals: 1, maxDecimals: 1 }) : '—');
const zk = (kod) => ZP_BY_KOD[String(kod)]?.zkratka || String(kod);
const datumCz = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '')); return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : ''; };
const znam = (v, dec = 0) => (isNum(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatNumberCz(Math.abs(v), { minDecimals: dec, maxDecimals: dec })}` : '—');
const tbl = (head, body, label) => `<div class="zpc-tbl" tabindex="0" role="region" aria-label="${esc(label)}"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;

/** Pojišťovny v pořadí palety: `vsechny` = všech sedm ze `zpravy`, jinak jen ty se zpracovanou zprávou. */
export function zpKody(d, vsechny = false) {
  const maji = vsechny ? Object.keys(d?.zpravy || {}) : (d?.zp_s_daty || []);
  const poradi = ZP.map((z) => z.kod).filter((k) => maji.includes(k));
  return [...poradi, ...maji.filter((k) => !poradi.includes(k))];
}

// ------------------------------------------------------------------ kdo zprávu zveřejnil

export function zverejneniHtml(d) {
  const radky = zpKody(d, true).map((kod) => {
    const z = d.zpravy[kod];
    const odkaz = z.url ? `<a href="${esc(z.url)}" rel="noopener">${esc(new URL(z.url).hostname.replace(/^www\./, ''))}</a>` : '<span class="zpc-na">—</span>';
    const zdroj = d.zdroje?.[kod];
    const rozsah = zdroj ? [zdroj.souboru && `${zdroj.souboru} souborů`, zdroj.stran && `${n0(zdroj.stran)} stran`, zdroj.tabulek && `${zdroj.tabulek} tabulek`].filter(Boolean).join(', ') : '';
    return `<tr data-zp="${esc(kod)}"><th scope="row">${esc(zk(kod))}</th><td class="zpc-txt">${esc(STAV_ZPRAVY[z.stav] || z.stav)}</td>`
      + `<td class="zpc-txt">${esc(FORMA[z.forma] || '—')}${rozsah ? `<small>${esc(rozsah)}</small>` : ''}</td><td class="zpc-txt">${odkaz}</td><td class="zpc-txt">${esc(z.popis || '')}</td></tr>`;
  }).join('');
  const nalezeno = zpKody(d, true).filter((k) => d.zpravy[k].stav !== 'nenalezena').length;
  return `<p class="zpc-note"><b>${nalezeno} ze 7 pojišťoven</b> mělo zprávu ${esc(datumCz(d.lhuta))}, v poslední den zákonné lhůty, na webu. Každá v jiné podobě a pod jiným názvem.</p>`
    + tbl('<th scope="col">Pojišťovna</th><th scope="col" class="zpc-txt">Zpráva</th><th scope="col" class="zpc-txt">Podoba</th><th scope="col" class="zpc-txt">Kde</th><th scope="col" class="zpc-txt">Co jsme našli</th>', radky, 'Kdo zprávu o síti zveřejnil');
}

// ------------------------------------------------------------------ náležitosti § 52a

export function nalezitostiHtml(d) {
  const N = d.nalezitosti;
  if (!N) return '';
  const rows = zpKody(d, true).map((kod) => ({ kod, label: zk(kod) }));
  const cols = N.pozadavky.map((p) => ({ key: p.id, label: p.kratce || p.text }));
  const fig = coverageMatrix(rows, cols, (r, c) => {
    const v = N.zp[r.kod]?.[c.key];
    if (!v || v.stav === 'nelze') return null;
    return { stav: v.stav, tip: v.pozn };
  }, {
    title: 'Co ze zákonných náležitostí jsme ve zprávě našli',
    sub: 'Řádek = pojišťovna, sloupec = požadavek § 52a. Prázdné pole znamená, že jsme zprávu na webu pojišťovny nenašli.',
    labels: { ano: 'nalezeno', castecne: 'částečně', ne: 'nenalezeno' },
    rowHeader: 'Pojišťovna', tone: 'neutral', source: SRC,
  });
  const popis = N.pozadavky.map((p) => `<li><b>${esc(p.kratce)}</b> (${esc(p.odstavec)}): ${esc(p.text)}.</li>`).join('');
  const detail = rows.map((r) => {
    const polozky = N.pozadavky.map((p) => {
      const v = N.zp[r.kod][p.id];
      if (v.stav === 'ano' && !v.spocteno && v.auto) return '';
      const stav = { ano: 'nalezeno', castecne: 'částečně', ne: 'nenalezeno', nelze: 'zpráva nenalezena' }[v.stav];
      const odkaz = v.url ? ` <a href="${esc(v.url)}" rel="noopener">odkaz</a>` : '';
      return `<li><b>${esc(p.kratce)}: ${esc(stav)}.</b> ${esc(v.pozn)}${v.spocteno ? ` ${esc(v.spocteno)}` : ''}${odkaz}</li>`;
    }).filter(Boolean);
    const jenNenalezena = N.pozadavky.every((p) => N.zp[r.kod][p.id].stav === 'nelze' || p.id === 'pravidla');
    const telo = jenNenalezena
      ? `<p>${esc(d.zpravy[r.kod].popis)}</p><ul>${polozky.filter((x) => x.includes('Pravidla smluv')).join('')}</ul>`
      : `<ul>${polozky.join('')}</ul>`;
    return `<details class="zpc-acc" data-zp="${esc(r.kod)}"><summary>${esc(r.label)}: poznámky k jednotlivým požadavkům</summary><div class="zpc-acc-body">${telo}</div></details>`;
  }).join('');
  return fig
    + '<p class="zpc-cap">Inventář obsahu, ne právní posudek. „Nenalezeno“ znamená, že jsme údaj ve zveřejněné zprávě nenašli; pojišťovna ho může mít jinde nebo v podobě, kterou jsme nerozpoznali. Požadavky „všechny obory“, „domácí péče“, „úvazky“ a „členění území“ vyhodnocuje skript nad daty zprávy, ostatní jsou ruční čtení.</p>'
    + `<details class="zpc-acc"><summary>Co přesně zákon žádá · ${N.pozadavky.length} požadavků</summary><div class="zpc-acc-body"><ul>${popis}</ul></div></details>`
    + `<div class="zpc-accs">${detail}</div>`;
}

// ------------------------------------------------------------------ zájem o novou smlouvu

/** Stupeň buňky podle podílu území se zájmem: 0 žádné, 1 do 15 %, 2 do 40 %, 3 nad 40 %. */
export function zajemUroven(zajem, uzemi) {
  if (!isNum(zajem) || !isNum(uzemi) || uzemi <= 0) return null;
  const p = zajem / uzemi;
  return p === 0 ? 0 : p <= 0.15 ? 1 : p <= 0.4 ? 2 : 3;
}

export function zajemHtml(d) {
  const kody = zpKody(d);
  const bars = rankedBars(kody.map((kod) => {
    const s = d.souhrn[kod];
    return { kod, label: zk(kod), value: s.podil_zajem, tip: `${zk(kod)}: zájem v ${n0(s.uzemi_zajem)} z ${n0(s.uzemi)} území (${s.oboru_s_uzemim} oborů)` };
  }), {
    title: 'V kolika územích pojišťovna hlásí zájem o novou smlouvu',
    sub: 'Podíl dvojic obor × území (ORP, okres nebo kraj podle oboru), kde zpráva uvádí zájem. Jen obory, u kterých pojišťovna zájem po území uvádí.',
    unit: ' %', dec: 0, sort: 'none', sortNote: false, source: SRC,
  });
  const rows = d.obory.map((o) => ({ key: o.id, label: o.nazev, sub: `${UROVEN[o.uroven]} · ${o.dojezd_min} min` }));
  const byId = Object.fromEntries(d.obory.map((o) => [o.id, o]));
  const heat = heatmap(rows, kody.map((kod) => ({ key: kod, label: zk(kod) })), (r, c) => {
    const x = byId[r.key].cr[c.key];
    if (!x || x.viz || !isNum(x.uzemi_zajem)) return null;
    return { level: zajemUroven(x.uzemi_zajem, x.uzemi), text: `${x.uzemi_zajem}/${x.uzemi}`, tipText: `zájem v ${x.uzemi_zajem} z ${x.uzemi} území` };
  }, {
    title: 'Zájem o novou smlouvu po oborech',
    sub: 'Počet území se zájmem z počtu území, ve kterých obor pojišťovna sleduje. Pomlčka: pojišťovna zájem u oboru neuvádí, uvádí ho v jiném členění, nebo obor slučuje s jiným.',
    levels: ['žádné území', 'do 15 % území', '15–40 % území', 'přes 40 % území'], sortable: false, rowHeader: 'Obor', source: SRC,
  });
  return bars
    + '<p class="zpc-note"><b>Jak to číst.</b> Rozdíl mezi pojišťovnami je hlavně v tom, co slovem „zájem“ myslí. ČPZP ho uvádí u většiny území a výslovně dodává, že to není závazek smlouvu uzavřít. VZP ho váže na vlastní analýzu dostupnosti a připisuje potřebný počet úvazků. Čísla proto neříkají, kde péče chybí nejvíc, ale jak široce pojišťovna zájem vymezila.</p>'
    + heat;
}

// ------------------------------------------------------------------ shoda pojišťoven

export function shodaHtml(d, limit = 20) {
  const kody = zpKody(d);
  const top = (d.zebricek_okresu || []).filter((r) => r.oboru_shoda3 > 0 || r.oboru_shoda2 > 0).slice(0, limit);
  const head = `<th scope="col">Okres</th><th scope="col" class="zpc-txt">Kraj</th><th scope="col">Oborů, kde se shodnou aspoň 3 pojišťovny</th><th scope="col">Aspoň 2</th>${kody.map((k) => `<th scope="col">${esc(zk(k))}</th>`).join('')}`;
  const body = top.map((r) => `<tr><th scope="row">${esc(r.u)}</th><td class="zpc-txt">${esc(r.k)}</td><td>${n0(r.oboru_shoda3)}</td><td>${n0(r.oboru_shoda2)}</td>${kody.map((k) => `<td>${n0(r[k])}</td>`).join('')}</tr>`).join('');
  return `<p class="zpc-note">Okresy seřazené podle počtu oborů (z ${d.okresni_obory} sledovaných po okresech), ve kterých zájem o novou smlouvu hlásí aspoň tři pojišťovny najednou. Sloupce pojišťoven říkají, v kolika oborech okres označila každá z nich.</p>`
    + tbl(head, body, 'Okresy, na kterých se pojišťovny shodují')
    + '<p class="zpc-cap">Jen obory s dojezdovou dobou 45–60 minut a domácí péče, které zákon sleduje po okresech. ZP MV ČR, OZP a RBP uvádějí u části oborů zájem jemněji nebo hruběji; počítá se, když je označená aspoň část okresu. Shoda pojišťoven je silnější signál než označení jednou z nich, důkaz nedostupnosti to ale není.</p>';
}

// ------------------------------------------------------------------ šíře sítě

export function sitHtml(d, metrika = 'pracoviste') {
  const kody = zpKody(d);
  const dec = metrika === 'uvazky' ? 1 : 0;
  const f = dec ? n1 : n0;
  const head = `<th scope="col">Obor</th><th scope="col" class="zpc-txt">Území</th>${kody.map((k) => `<th scope="col">${esc(zk(k))}</th>`).join('')}`;
  const body = d.obory.map((o) => {
    const bunky = kody.map((k) => {
      const x = o.cr[k];
      if (!x) return '<td><span class="zpc-na">—</span></td>';
      if (x.viz) return `<td><span class="zpc-na" title="Pojišťovna obor uvádí dohromady s jiným">viz ${esc(d.obory.find((q) => q.id === x.viz)?.nazev.toLowerCase() || x.viz)}</span></td>`;
      const pozn = x.pozn?.length ? ` title="${esc(x.pozn.join(' '))}"` : '';
      return `<td${pozn}>${f(x[metrika])}${x.pozn?.length ? '<sup>*</sup>' : ''}</td>`;
    }).join('');
    return `<tr><th scope="row">${esc(o.nazev)}</th><td class="zpc-txt">${esc(UROVEN[o.uroven])}</td>${bunky}</tr>`;
  }).join('');
  const volby = [['pracoviste', 'Pracoviště / poskytovatelé'], ['uvazky', 'Úvazky nositelů výkonu']].map(([v, l]) => `<option value="${v}"${v === metrika ? ' selected' : ''}>${l}</option>`).join('');
  const jednotky = kody.map((k) => `<li><b>${esc(zk(k))}</b>: ${esc(d.zpravy[k].jednotka_pracoviste || '—')}; ${esc(d.zpravy[k].jednotka_uvazky || '—')}.</li>`).join('');
  return `<label class="zpc-sit-lbl">Ukázat <select class="zpc-sit-select" data-zps-metrika>${volby}</select></label>`
    + tbl(head, body, 'Síť pojišťoven po oborech')
    + '<p class="zpc-cap">Celá ČR, stav k 1. 10. 2026. Hvězdička: pojišťovna obor uvádí jinak (sloučeně, bez úvazků), podrobnost je v popisku buňky. Čísla jednotlivých pojišťoven nejsou navzájem přesně srovnatelná, každá počítá jinou jednotku:</p>'
    + `<ul class="zpc-cap">${jednotky}</ul>`;
}

// ------------------------------------------------------------------ území po území

export function oborHtml(d, oborId, jenZajem = false) {
  const o = d.obory.find((x) => x.id === oborId) || d.obory[0];
  const kody = zpKody(d).filter((k) => o.uzemi_zp.includes(k));
  const radky = jenZajem ? o.uzemi.filter((r) => r.z > 0) : o.uzemi;
  const head = `<th scope="col">${esc(o.uroven === 'orp' ? 'ORP' : o.uroven === 'okres' ? 'Okres' : 'Kraj')}</th>${o.uroven === 'kraj' ? '' : '<th scope="col" class="zpc-txt">Kraj</th>'}`
    + `<th scope="col">Zájem hlásí</th>${kody.map((k) => `<th scope="col">${esc(zk(k))}</th>`).join('')}`;
  const body = radky.map((r) => {
    const bunky = kody.map((k) => {
      const v = r[k];
      if (!v) return '<td><span class="zpc-na">—</span></td>';
      const sit = v[0] == null ? '' : `${n0(v[0])} · ${n1(v[1])} úv.`;
      const z = v[3] === 1 ? `<b>zájem${v[4] ? ` (${esc(v[4])} úv.)` : ''}</b>` : v[3] === 0 ? '' : '';
      return `<td>${sit || '<span class="zpc-na">—</span>'}${z ? `<small>${z}</small>` : ''}</td>`;
    }).join('');
    return `<tr><th scope="row">${esc(r.u)}</th>${o.uroven === 'kraj' ? '' : `<td class="zpc-txt">${esc(r.k || '')}</td>`}<td>${r.z ? `${r.z} z ${o.zajem_zp.length}` : '<span class="zpc-na">—</span>'}</td>${bunky}</tr>`;
  }).join('');
  const chybi = zpKody(d).filter((k) => !kody.includes(k)).map(zk);
  const pozn = zpKody(d).flatMap((k) => (o.cr[k]?.pozn || []).map((p) => `${zk(k)}: ${p}`));
  return tbl(head, body || `<tr><td colspan="${kody.length + 3}">Žádné území se zájmem.</td></tr>`, `${o.nazev}: území`)
    + `<p class="zpc-cap">${esc(o.nazev)}, dojezdová doba ${o.dojezd_min} minut, členění: ${esc(UROVEN[o.uroven])}. V buňce počet pracovišť (u RBP poskytovatelů) a úvazky; tučně území, kde pojišťovna hlásí zájem o novou smlouvu.`
    + `${chybi.length ? ` Bez územních dat v tomto členění: ${esc(chybi.join(', '))}.` : ''}${pozn.length ? ` ${esc(pozn.join(' '))}` : ''}</p>`;
}

function oborSekceHtml(d, oborId, jenZajem) {
  const skupiny = ['orp', 'okres', 'kraj'].map((u) => `<optgroup label="Členění: ${esc(UROVEN[u])}">${d.obory.filter((o) => o.uroven === u).map((o) => `<option value="${esc(o.id)}"${o.id === oborId ? ' selected' : ''}>${esc(o.nazev)}</option>`).join('')}</optgroup>`).join('');
  return `<label class="zpc-sit-lbl">Obor <select class="zpc-sit-select" data-zps-obor>${skupiny}</select></label> `
    + `<label class="zpc-sit-lbl"><input type="checkbox" data-zps-jen-zajem${jenZajem ? ' checked' : ''}> jen území, kde aspoň jedna pojišťovna hlásí zájem</label>`
    + `<div data-zps-obor-tbl>${oborHtml(d, oborId, jenZajem)}</div>`;
}

// ------------------------------------------------------------------ meziroční změny

export function zmenyHtml(d) {
  const sMezirocne = zpKody(d).filter((k) => d.obory.some((o) => isNum(o.cr[k]?.pracoviste_predtim)));
  const head = `<th scope="col">Obor</th>${sMezirocne.map((k) => `<th scope="col">${esc(zk(k))}: pracoviště</th><th scope="col">úvazky</th>`).join('')}<th scope="col">${esc(zk('205'))}: nové smlouvy</th><th scope="col">ukončené</th>`;
  const body = d.obory.map((o) => {
    const bunky = sMezirocne.map((k) => {
      const x = o.cr[k];
      if (!x || !isNum(x.pracoviste_predtim)) return '<td><span class="zpc-na">—</span></td><td><span class="zpc-na">—</span></td>';
      return `<td>${znam(x.pracoviste - x.pracoviste_predtim)}</td><td>${znam(x.uvazky - x.uvazky_predtim, 1)}</td>`;
    }).join('');
    const c = d.zmeny_cpzp?.obory?.[o.id];
    return `<tr><th scope="row">${esc(o.nazev)}</th>${bunky}<td>${c ? n0(c.nove) : '<span class="zpc-na">—</span>'}</td><td>${c ? n0(c.ukoncene) : '<span class="zpc-na">—</span>'}</td></tr>`;
  }).join('');
  return tbl(head, body, 'Meziroční změna sítě po oborech')
    + `<p class="zpc-cap">Změna mezi 1. 10. 2025 (OZP 30. 9. 2025) a 1. 10. 2026 za celou ČR. ČPZP neuvádí stav před rokem, ale počet nových a ukončených smluv za ${esc(d.zmeny_cpzp?.obdobi || '')}: celkem ${n0(d.zmeny_cpzp?.nove)} nových a ${n0(d.zmeny_cpzp?.ukoncene)} ukončených. U RBP jde o poskytovatele, ne pracoviště. ZP MV ČR změny v reportu neuvádí.</p>`;
}

// ------------------------------------------------------------------ skládání a DOM

const SEKCE = {
  zpsZverejneni: (d) => zverejneniHtml(d),
  zpsNalezitosti: (d) => nalezitostiHtml(d),
  zpsZajem: (d) => zajemHtml(d),
  zpsShoda: (d) => shodaHtml(d),
  zpsSit: (d) => `<div data-zps-sit>${sitHtml(d)}</div>`,
  zpsObor: (d) => oborSekceHtml(d, d.obory[0].id, false),
  zpsZmeny: (d) => zmenyHtml(d),
};

/** { idKontejneru: html } pro všechny sekce; bez dat vrátí u každé hlášku. */
export function renderZpravySiti(d) {
  const ok = d && Array.isArray(d.obory) && d.obory.length && d.zpravy && d.souhrn;
  return Object.fromEntries(Object.entries(SEKCE).map(([id, f]) => [id, ok ? f(d) : '<p class="zpc-note">Data zpráv o síti se nepodařilo načíst.</p>']));
}

export function bootZpravySiti(doc = globalThis.document) {
  const root = doc && doc.getElementById('modul-zpravy-siti');
  if (!root || root.dataset.zpsInit === '1') return;
  root.dataset.zpsInit = '1';
  loadJson(DATA_URL).then((d) => {
    const html = renderZpravySiti(d);
    for (const [id, h] of Object.entries(html)) { const el = doc.getElementById(id); if (el) el.innerHTML = h; }
    try { initZpInteract(doc); } catch (_) { /* interakce jsou vylepšení */ }
    if (!d) return;
    root.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches?.('[data-zps-metrika]')) { const box = root.querySelector('[data-zps-sit]'); if (box) box.innerHTML = sitHtml(d, t.value); }
      if (t.matches?.('[data-zps-obor], [data-zps-jen-zajem]')) {
        const box = root.querySelector('[data-zps-obor-tbl]');
        const obor = root.querySelector('[data-zps-obor]')?.value;
        const jen = Boolean(root.querySelector('[data-zps-jen-zajem]')?.checked);
        if (box) box.innerHTML = oborHtml(d, obor, jen);
      }
    });
  });
}

if (typeof document !== 'undefined' && document.getElementById('modul-zpravy-siti')) {
  const boot = () => bootZpravySiti(document);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
}
