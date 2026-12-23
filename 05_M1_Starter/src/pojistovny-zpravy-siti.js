// Srovnávač pojišťoven — stránka Zprávy o síti (pojistovny-zpravy-siti.html).
//
// Čte data/pojistovny-zpravy-siti.json (ingest/transform_pojistovny_zpravy_siti.js): zprávy o síti
// smluvních poskytovatelů, které pojišťovny zveřejňují podle § 52a zákona č. 48/1997 Sb., převedené
// do jednoho tvaru obor × pojišťovna × území. Všechna čísla i součty počítá transform; modul jen kreslí.
//
// Sekce (každá má vlastní kontejner, chybí-li, přeskočí se):
//   #zpsSouhrn       čtyři čísla a tři věty: co z porovnání plyne (počítá se z dat)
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
// Zásada čitelnosti: nahoře závěr, pod ním graf, celá tabulka až na rozkliknutí. Dlouhé tabulky jsou
// ve výchozím stavu zúžené na řádky, kvůli kterým je čtenář otevřel (území se shodou, největší změny).
//
// Čisté funkce (testované bez DOM): zpKody, nalezeno, souhrnHtml, zverejneniHtml, nalezitostiHtml, zajemUroven, zajemHtml,
// shodaHtml, sitHtml, oborHtml, zmenyHtml, renderZpravySiti. DOM část: bootZpravySiti.

import { escapeHtml, formatNumberCz } from './page-shared.js';
import { rankedBars, heatmap, coverageMatrix, statTiles, isNum } from './zp-viz.js';
import { ZP, ZP_BY_KOD } from './zp-palette.js';
import { initZpInteract } from './zp-interact.js';
import { loadJson } from './pojistovny-shared.js';
import { bootMojeUzemi } from './zpravy-siti-uzemi.js';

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
const pct0 = (v) => (isNum(v) ? `${formatNumberCz(v, { minDecimals: 0, maxDecimals: 0 })} %` : '—');
const rozbal = (popis, html) => `<details class="zpc-acc"><summary>${esc(popis)}</summary><div class="zpc-acc-body">${html}</div></details>`;
const tbl = (head, body, label) => `<div class="zpc-tbl" tabindex="0" role="region" aria-label="${esc(label)}"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;

/** Pojišťovny v pořadí palety: `vsechny` = všech sedm ze `zpravy`, jinak jen ty se zpracovanou zprávou. */
export function zpKody(d, vsechny = false) {
  const maji = vsechny ? Object.keys(d?.zpravy || {}) : (d?.zp_s_daty || []);
  const poradi = ZP.map((z) => z.kod).filter((k) => maji.includes(k));
  return [...poradi, ...maji.filter((k) => !poradi.includes(k))];
}

// ------------------------------------------------------------------ co z toho plyne

/** Kolik z požadavků § 52a má pojišťovna „nalezeno“ bez výhrad; null, když zprávu nemá. */
export function nalezeno(d, kod) {
  const N = d?.nalezitosti;
  if (!N || !(d.zp_s_daty || []).includes(kod)) return null;
  return N.pozadavky.filter((p) => N.zp[kod]?.[p.id]?.stav === 'ano').length;
}

export function souhrnHtml(d) {
  const vsech = zpKody(d, true);
  const sData = zpKody(d);
  const chybi = vsech.filter((k) => d.zpravy[k].stav === 'nenalezena');
  const zverejnilo = vsech.length - chybi.length;
  const pozadavku = d.nalezitosti.pozadavky.length;
  const uplne = sData.filter((k) => nalezeno(d, k) === pozadavku);
  const podily = sData.map((k) => ({ k, p: d.souhrn[k].podil_zajem })).filter((x) => isNum(x.p)).sort((a, b) => a.p - b.p);
  const [min, max] = [podily[0], podily[podily.length - 1]];
  const shoda = (d.zebricek_okresu || []).filter((r) => r.oboru_vetsina >= 5);
  const okresu = (d.zebricek_okresu || []).length;
  const nej = sData.map((k) => ({ k, n: nalezeno(d, k) })).sort((a, b) => b.n - a.n);
  const tiles = statTiles([
    { value: zverejnilo, unit: `ze ${vsech.length}`, label: 'pojišťoven má zprávu o síti na webu', meta: chybi.length ? `chybí ${chybi.map(zk).join(' a ')}` : 'dvě ji zveřejnily až během posledního dne lhůty' },
    { value: uplne.length, unit: `z ${sData.length}`, label: `zpráv obsahuje všech ${pozadavku} náležitostí bez výhrad`, meta: `nejblíž ${zk(nej[0].k)}: ${nej[0].n} z ${pozadavku}` },
    { value: max.p, unit: '%', label: `území se zájmem o novou smlouvu u ${zk(max.k)}`, meta: `${zk(min.k)} jen ${pct0(min.p)}: každá pojišťovna „zájem“ chápe jinak` },
    { value: shoda.length, unit: `ze ${okresu}`, label: 'okresů, kde většina pojišťoven hlásí zájem aspoň v pěti oborech', meta: shoda.length ? `nejvíc oborů: ${shoda.slice(0, 3).map((r) => r.u).join(', ')}` : '' },
  ], { title: 'Zprávy o síti: co z porovnání plyne' });
  return tiles;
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
  return `<p class="zpc-note"><b>${nalezeno} ze 7 pojišťoven</b> má zprávu o síti na webu. Zákonná lhůta byla ${esc(datumCz(d.lhuta))}. Každá ji má v jiné podobě a pod jiným názvem.</p>`
    + tbl('<th scope="col">Pojišťovna</th><th scope="col" class="zpc-txt">Zpráva</th><th scope="col" class="zpc-txt">Podoba</th><th scope="col" class="zpc-txt">Kde</th><th scope="col" class="zpc-txt">Co jsme našli</th>', radky, 'Kdo zprávu o síti zveřejnil');
}

// ------------------------------------------------------------------ náležitosti § 52a

export function nalezitostiHtml(d) {
  const N = d.nalezitosti;
  if (!N) return '';
  const rows = zpKody(d, true).map((kod) => { const n = nalezeno(d, kod); return { kod, label: zk(kod), sub: n == null ? 'zpráva nenalezena' : `nalezeno ${n} z ${N.pozadavky.length}` }; });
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

export function shodaHtml(d, limit = 15) {
  const kody = zpKody(d);
  const vse = (d.zebricek_okresu || []).filter((r) => r.oboru_shoda2 > 0);
  const top = vse.filter((r) => r.oboru_vetsina > 0).slice(0, limit);
  const bars = rankedBars(top.map((r) => ({ key: r.u, label: r.u, value: r.oboru_vetsina, tip: `${r.u} (${r.k}): většina pojišťoven se shodne v ${r.oboru_vetsina} oborech, aspoň tři v ${r.oboru_shoda3}, aspoň dvě v ${r.oboru_shoda2}` })), {
    title: 'V kolika oborech se na okresu shodne většina pojišťoven',
    sub: `Z ${d.okresni_obory} oborů, které zákon sleduje po okresech (dojezdová doba 45–60 minut a domácí péče). Většina = víc než polovina pojišťoven, které u oboru zájem po území uvádějí (zpravidla aspoň čtyři ze sedmi). Prvních ${top.length} okresů.`,
    unit: ' oborů', dec: 0, sort: 'none', sortNote: false, maxv: d.okresni_obory, labw: 11, source: SRC,
  });
  const head = `<th scope="col">Okres</th><th scope="col" class="zpc-txt">Kraj</th><th scope="col">Shoda většiny</th><th scope="col">Aspoň 3</th><th scope="col">Aspoň 2</th>${kody.map((k) => `<th scope="col">${esc(zk(k))}</th>`).join('')}`;
  const body = vse.map((r) => `<tr><th scope="row">${esc(r.u)}</th><td class="zpc-txt">${esc(r.k)}</td><td>${n0(r.oboru_vetsina)}</td><td>${n0(r.oboru_shoda3)}</td><td>${n0(r.oboru_shoda2)}</td>${kody.map((k) => `<td>${n0(r[k])}</td>`).join('')}</tr>`).join('');
  return bars
    + '<p class="zpc-note"><b>Jak to číst.</b> Jedna pojišťovna může zájem vymezit široce. Když tentýž okres a obor označí většina z nich nezávisle na sobě, je to silnější signál, že tam síť nestačí. Důkaz nedostupnosti to není: zpráva popisuje smlouvy, ne čekací doby.</p>'
    + rozbal(`Všechny okresy a počty po pojišťovnách · ${vse.length}`, tbl(head, body, 'Okresy, na kterých se pojišťovny shodují')
      + '<p class="zpc-cap">Sloupce pojišťoven: v kolika oborech okres označila každá z nich. ZP MV ČR, OZP a RBP uvádějí u části oborů zájem jemněji nebo hruběji; počítá se, když je označená aspoň část okresu.</p>');
}

// ------------------------------------------------------------------ šíře sítě

export function sitHtml(d, metrika = 'podil') {
  const kody = zpKody(d);
  const podil = metrika === 'podil';
  const f = metrika === 'uvazky' ? n1 : n0;
  const ref = kody[0]; // VZP: největší síť, k ní se ostatní vztahují
  const head = `<th scope="col">Obor</th>${kody.map((k) => `<th scope="col">${esc(zk(k))}${podil && k !== ref ? ` (% sítě ${esc(zk(ref))})` : podil ? ' (pracoviště)' : ''}</th>`).join('')}`;
  const body = d.obory.map((o) => {
    const zaklad = o.cr[ref]?.pracoviste;
    const bunky = kody.map((k) => {
      const x = o.cr[k];
      if (!x) return '<td><span class="zpc-na">—</span></td>';
      if (x.viz) return `<td><span class="zpc-na" title="Pojišťovna obor uvádí dohromady s jiným">viz ${esc(d.obory.find((q) => q.id === x.viz)?.nazev.toLowerCase() || x.viz)}</span></td>`;
      const pozn = x.pozn?.length ? ` title="${esc(x.pozn.join(' '))}"` : '';
      const hv = x.pozn?.length ? '<sup>*</sup>' : '';
      if (podil && k !== ref) {
        const p = isNum(zaklad) && zaklad > 0 && isNum(x.pracoviste) ? (x.pracoviste / zaklad) * 100 : null;
        return `<td class="zpc-barcell"${pozn}>${pct0(p)}${hv}${isNum(p) ? `<span class="zpc-ibar" aria-hidden="true"><i style="--w:${Math.min(100, Math.round(p))}%"></i></span>` : ''}</td>`;
      }
      return `<td${pozn}>${f(x[podil ? 'pracoviste' : metrika])}${hv}</td>`;
    }).join('');
    return `<tr><th scope="row">${esc(o.nazev)}</th>${bunky}</tr>`;
  }).join('');
  const volby = [['podil', `Kolik procent sítě ${zk(ref)} pojišťovna má`], ['pracoviste', 'Počet pracovišť / poskytovatelů'], ['uvazky', 'Úvazky nositelů výkonu']].map(([v, l]) => `<option value="${v}"${v === metrika ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const jednotky = kody.map((k) => `<li><b>${esc(zk(k))}</b>: ${esc(d.zpravy[k].jednotka_pracoviste || '—')}; ${esc(d.zpravy[k].jednotka_uvazky || '—')}.</li>`).join('');
  // medián podílu přes obory: jedno číslo na pojišťovnu místo 48
  const med = kody.filter((k) => k !== ref).map((k) => {
    const v = d.obory.map((o) => (o.cr[k] && !o.cr[k].viz && isNum(o.cr[k].pracoviste) && o.cr[ref]?.pracoviste > 0 ? (o.cr[k].pracoviste / o.cr[ref].pracoviste) * 100 : null)).filter(isNum).sort((x, y) => x - y);
    return { kod: k, label: zk(k), value: v.length ? v[Math.floor(v.length / 2)] : null, tip: `${zk(k)}: v polovině oborů má aspoň tolik procent pracovišť sítě ${zk(ref)}; pojištěnců má ${pct0((d.souhrn[k].pojistenci / d.souhrn[ref].pojistenci) * 100)} počtu ${zk(ref)}` };
  });
  const bars = rankedBars(med, {
    title: `Jak velkou síť má pojišťovna proti ${zk(ref)}`,
    sub: `Typický obor (medián přes obory): počet pracovišť pojišťovny jako procento pracovišť ${zk(ref)}. ${zk(ref)} má ${n1(d.souhrn[ref].pojistenci / 1e6)} mil. pojištěnců, ostatní ${kody.filter((k) => k !== ref).map((k) => `${zk(k)} ${n1(d.souhrn[k].pojistenci / 1e6)}`).join(', ')} mil.`,
    unit: ' %', dec: 0, sort: 'none', sortNote: false, maxv: 110, source: SRC,
  });
  return bars
    + `<label class="zpc-sit-lbl">Tabulka po oborech: <select class="zpc-sit-select" data-zps-metrika>${volby}</select></label>`
    + tbl(head, body, 'Síť pojišťoven po oborech')
    + '<p class="zpc-cap">Celá ČR, stav k 1. 10. 2026. Hvězdička: pojišťovna obor uvádí jinak (sloučeně, bez úvazků), podrobnost je v popisku buňky.</p>'
    + rozbal('Proč čísla nejsou přesně srovnatelná: každá pojišťovna počítá jinou jednotku', `<ul>${jednotky}</ul>`);
}

// ------------------------------------------------------------------ území po území

export const FILTRY_UZEMI = { vetsina: 'kde zájem hlásí většina pojišťoven', shoda3: 'kde zájem hlásí aspoň tři pojišťovny', shoda: 'kde zájem hlásí aspoň dvě pojišťovny', zajem: 'kde zájem hlásí aspoň jedna', vse: 'všechna území' };

/**
 * Tabulka území pro obor. `filtr` shoda|zajem|vse zužuje řádky; `cisla` přidá k značce zájmu počty
 * pracovišť a úvazky. Výchozí pohled je matice značek: ● zájem, ○ bez zájmu, — pojišťovna neuvádí.
 */
export function oborHtml(d, oborId, filtr = 'vetsina', cisla = false) {
  const o = d.obory.find((x) => x.id === oborId) || d.obory[0];
  const kody = zpKody(d).filter((k) => o.uzemi_zp.includes(k));
  const prah = { vetsina: Math.floor(o.zajem_zp.length / 2) + 1, shoda3: 3, shoda: 2, zajem: 1 }[filtr] || 0;
  const radky = o.uzemi.filter((r) => r.z >= prah).sort((x, y) => (prah ? y.z - x.z : 0));
  const head = `<th scope="col">${esc(o.uroven === 'orp' ? 'ORP' : o.uroven === 'okres' ? 'Okres' : 'Kraj')}</th>${o.uroven === 'kraj' ? '' : '<th scope="col" class="zpc-txt">Kraj</th>'}`
    + `<th scope="col">Zájem hlásí</th>${kody.map((k) => `<th scope="col">${esc(zk(k))}</th>`).join('')}`;
  const body = radky.map((r) => {
    const bunky = kody.map((k) => {
      const v = r[k];
      if (!v) return '<td><span class="zpc-na">—</span></td>';
      const znacka = v[3] === 1 ? `<b title="zájem o novou smlouvu">● zájem${v[4] ? ` (${esc(v[4])} úv.)` : ''}</b>` : v[3] === 0 ? '<span class="zpc-na" title="bez zájmu">○</span>' : '<span class="zpc-na" title="pojišťovna zájem po území neuvádí">—</span>';
      const sit = cisla && v[0] != null ? `<small>${n0(v[0])} pracovišť · ${n1(v[1])} úv.</small>` : '';
      return `<td>${znacka}${sit}</td>`;
    }).join('');
    return `<tr><th scope="row">${esc(r.u)}</th>${o.uroven === 'kraj' ? '' : `<td class="zpc-txt">${esc(r.k || '')}</td>`}<td>${r.z ? `${r.z} z ${o.zajem_zp.length}` : '<span class="zpc-na">0</span>'}</td>${bunky}</tr>`;
  }).join('');
  const chybi = zpKody(d).filter((k) => !kody.includes(k)).map(zk);
  const pozn = zpKody(d).flatMap((k) => (o.cr[k]?.pozn || []).map((p) => `${zk(k)}: ${p}`));
  const prazdne = `<tr><td colspan="${kody.length + 3}">V tomto oboru není území, ${esc(FILTRY_UZEMI[filtr])}.</td></tr>`;
  return `<p class="zpc-note"><b>${radky.length} z ${o.uzemi.length}</b> území (${esc(UROVEN[o.uroven])}), ${esc(FILTRY_UZEMI[filtr])}.</p>`
    + tbl(head, body || prazdne, `${o.nazev}: území`)
    + `<p class="zpc-cap">${esc(o.nazev)}, dojezdová doba ${o.dojezd_min} minut. ● pojišťovna hlásí zájem o novou smlouvu (u VZP s potřebným počtem úvazků), ○ nehlásí, — zájem po území neuvádí.${cisla ? ' U ZPŠ jde o poskytovatele a u RBP o zařízení, ne pracoviště.' : ''}`
    + `${chybi.length ? ` Bez územních dat v tomto členění: ${esc(chybi.join(', '))}.` : ''}${pozn.length ? ` ${esc(pozn.join(' '))}` : ''}</p>`;
}

function oborSekceHtml(d, oborId) {
  const skupiny = ['orp', 'okres', 'kraj'].map((u) => `<optgroup label="Členění: ${esc(UROVEN[u])}">${d.obory.filter((o) => o.uroven === u).map((o) => `<option value="${esc(o.id)}"${o.id === oborId ? ' selected' : ''}>${esc(o.nazev)}</option>`).join('')}</optgroup>`).join('');
  const filtry = Object.entries(FILTRY_UZEMI).map(([v, l]) => `<option value="${v}"${v === 'vetsina' ? ' selected' : ''}>${esc(l)}</option>`).join('');
  return `<label class="zpc-sit-lbl">Obor <select class="zpc-sit-select" data-zps-obor>${skupiny}</select></label> `
    + `<label class="zpc-sit-lbl">Ukázat území, <select class="zpc-sit-select" data-zps-filtr>${filtry}</select></label> `
    + '<label class="zpc-sit-lbl"><input type="checkbox" data-zps-cisla style="width:24px;height:24px;margin:0"> i počty pracovišť a úvazky</label>'
    + `<div data-zps-obor-tbl>${oborHtml(d, oborId)}</div>`;
}

// ------------------------------------------------------------------ meziroční změny

/** Pojišťovny, jejichž zpráva dovoluje spočítat meziroční rozdíl. */
export const zpSMezirocne = (d) => zpKody(d).filter((k) => d.obory.some((o) => isNum(o.cr[k]?.pracoviste_predtim)));

/** Graf pro jednu pojišťovnu: obory s největším přírůstkem a úbytkem úvazků (nahoře růst, dole pokles). */
export function zmenyGrafHtml(d, kod, limit = 8) {
  const vse = d.obory.map((o) => ({ o, x: o.cr[kod] })).filter(({ x }) => x && isNum(x.uvazky_predtim) && isNum(x.uvazky))
    .map(({ o, x }) => ({ key: o.id, label: o.nazev, value: Math.round((x.uvazky - x.uvazky_predtim) * 10) / 10, tip: `${o.nazev}: úvazky ${n1(x.uvazky_predtim)} → ${n1(x.uvazky)}, ${x.jednotka || 'pracoviště'} ${n0(x.pracoviste_predtim)} → ${n0(x.pracoviste)}` }))
    .sort((a, b) => b.value - a.value);
  const rust = vse.filter((x) => x.value > 0).slice(0, limit);
  const pokles = vse.filter((x) => x.value < 0).slice(-limit);
  const celkem = vse.reduce((s, x) => s + x.value, 0);
  return rankedBars([...rust, ...pokles], {
    title: `${zk(kod)}: kde úvazků nejvíc přibylo a ubylo`,
    sub: `Rozdíl úvazků nositelů výkonu mezi podzimem 2025 a 1. 10. 2026, ${rust.length} oborů s největším přírůstkem a ${pokles.length} s největším úbytkem. Součet za všech ${vse.length} oborů: ${znam(celkem, 1)} úvazku.`,
    unit: ' úv.', dec: 1, sort: 'none', sortNote: false, allowNegative: true, signed: true, labw: 17, source: SRC,
  });
}

export function zmenyHtml(d, kod) {
  const sM = zpSMezirocne(d);
  const vybrana = sM.includes(kod) ? kod : sM[0];
  const bez = zpKody(d).filter((k) => !sM.includes(k) && k !== '205');
  const volby = sM.map((k) => `<option value="${esc(k)}"${k === vybrana ? ' selected' : ''}>${esc(zk(k))}</option>`).join('');
  const head = `<th scope="col">Obor</th>${sM.map((k) => `<th scope="col">${esc(zk(k))}: pracoviště</th><th scope="col">úvazky</th>`).join('')}<th scope="col">${esc(zk('205'))}: nové smlouvy</th><th scope="col">ukončené</th>`;
  const body = d.obory.map((o) => {
    const bunky = sM.map((k) => {
      const x = o.cr[k];
      if (!x || !isNum(x.pracoviste_predtim)) return '<td><span class="zpc-na">—</span></td><td><span class="zpc-na">—</span></td>';
      return `<td>${znam(x.pracoviste - x.pracoviste_predtim)}</td><td>${znam(x.uvazky - x.uvazky_predtim, 1)}</td>`;
    }).join('');
    const c = d.zmeny_cpzp?.obory?.[o.id];
    return `<tr><th scope="row">${esc(o.nazev)}</th>${bunky}<td>${c ? n0(c.nove) : '<span class="zpc-na">—</span>'}</td><td>${c ? n0(c.ukoncene) : '<span class="zpc-na">—</span>'}</td></tr>`;
  }).join('');
  return `<p class="zpc-note">Meziroční rozdíl jde spočítat u ${sM.length} pojišťoven (${esc(sM.map(zk).join(', '))}). ČPZP uvádí jen počet nových a ukončených smluv za ${esc(d.zmeny_cpzp?.obdobi || '')}: <b>${n0(d.zmeny_cpzp?.nove)} nových a ${n0(d.zmeny_cpzp?.ukoncene)} ukončených</b>. ${bez.length ? `${esc(bez.map(zk).join(', '))} změny ve zprávě neuvádějí.` : ''}</p>`
    + `<label class="zpc-sit-lbl">Pojišťovna <select class="zpc-sit-select" data-zps-zmeny>${volby}</select></label>`
    + `<div data-zps-zmeny-graf>${zmenyGrafHtml(d, vybrana)}</div>`
    + rozbal(`Všechny obory a pojišťovny v jedné tabulce · ${d.obory.length}`, tbl(head, body, 'Meziroční změna sítě po oborech')
      + '<p class="zpc-cap">Změna mezi 1. 10. 2025 (OZP 30. 9. 2025) a 1. 10. 2026 za celou ČR. U RBP jde o zařízení (IČZ), ne pracoviště.</p>');
}

// ------------------------------------------------------------------ skládání a DOM

const SEKCE = {
  zpsSouhrn: (d) => souhrnHtml(d),
  zpsZverejneni: (d) => zverejneniHtml(d),
  zpsNalezitosti: (d) => nalezitostiHtml(d),
  zpsZajem: (d) => zajemHtml(d),
  zpsShoda: (d) => shodaHtml(d),
  zpsSit: (d) => `<div data-zps-sit>${sitHtml(d)}</div>`,
  zpsObor: (d) => oborSekceHtml(d, d.obory[0].id),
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
    try { bootMojeUzemi(doc, d, loadJson); } catch (_) { /* sekce Moje území je doplněk */ }
    root.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches?.('[data-zps-metrika]')) { const box = root.querySelector('[data-zps-sit]'); if (box) { box.innerHTML = sitHtml(d, t.value); try { initZpInteract(doc); } catch (_) { /* vylepšení */ } } }
      if (t.matches?.('[data-zps-obor], [data-zps-filtr], [data-zps-cisla]')) {
        const box = root.querySelector('[data-zps-obor-tbl]');
        const q = (sel) => root.querySelector(sel);
        if (box) box.innerHTML = oborHtml(d, q('[data-zps-obor]')?.value, q('[data-zps-filtr]')?.value || 'vetsina', Boolean(q('[data-zps-cisla]')?.checked));
      }
      if (t.matches?.('[data-zps-zmeny]')) {
        const box = root.querySelector('[data-zps-zmeny-graf]');
        if (box) { box.innerHTML = zmenyGrafHtml(d, t.value); try { initZpInteract(doc); } catch (_) { /* vylepšení */ } }
      }
    });
  });
}

if (typeof document !== 'undefined' && document.getElementById('modul-zpravy-siti')) {
  const boot = () => bootZpravySiti(document);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
}
