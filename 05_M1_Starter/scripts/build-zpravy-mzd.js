// Stránky přepisů Týdenního monitoringu zdravotních hrozeb MZd.
//
// Vstup: data/zpravy-mzd/<slug>.json (staví ingest/fetchers/mzd_monitoring.js).
// Výstup:
//   zprava-mzd-<slug>.html   statický přepis jednoho čísla (obsah je v HTML,
//                            ne až v JS, takže ho vidí vyhledávač i čtečka)
//   data/zpravy-mzd.json     rejstřík čísel bez textu přepisu; z něj kreslí
//                            okénko „Co se děje“ na ochrana-zdravi.html
//
// Stránky se přepisují jen tehdy, když se jejich obsah změnil. Nejsou součástí
// build:generated: jsou to obsahové stránky jako clanek-*.html, jen je píše skript.
//
// Spuštění: node scripts/build-zpravy-mzd.js

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://www.skorezdravotnictvi.cz';
const IN_DIR = path.join(ROOT, 'data', 'zpravy-mzd');
export const KATEGORIE_URL = 'https://mzd.gov.cz/category/ochrana-verejneho-zdravi/monitoring-hrozeb-pro-verejne-zdravi/';

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ldJson = (o) => JSON.stringify(o, null, 2).replace(/</g, '\\u003c');

export const fmtDatum = (iso) => {
  const [y, m, d] = String(iso ?? '').split('-').map(Number);
  return Number.isFinite(d) ? `${d}. ${m}. ${y}` : String(iso ?? '');
};
export const tydnyLabel = (z) => (z.tyden_od === z.tyden_do ? `${z.tyden_od}. týden` : `${z.tyden_od}.–${z.tyden_do}. týden`) + ` ${z.rok}`;
export const souborStranky = (slug) => `zprava-mzd-${slug}.html`;

/** Zkrátí text na celé věty do zhruba `max` znaků. */
export function zkratit(text, max = 360) {
  const t = String(text ?? '').trim();
  if (t.length <= max) return t;
  const vety = t.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [t];
  let out = '';
  for (const v of vety) {
    if ((out + v).length > max) break;
    out += v;
  }
  return (out || t.slice(0, max).replace(/\s+\S*$/, '') + '…').trim();
}

/** Z druhé strany („Tento týden stručně“) vytáhne odstavec hlavního tématu. */
export function strucne(z) {
  const bloky = z.prepis?.[1]?.bloky ?? [];
  const iH = bloky.findIndex(b => /^HLAVNÍ TÉMA/i.test(b.x ?? ''));
  const hlavni = iH >= 0 ? bloky.slice(iH + 1).find(b => b.t === 'p' && b.x.length > 80 && !/^Výběr událostí/.test(b.x))?.x : null;
  // Krátkou zprávu za ČR z druhé strany automaticky netaháme: sloupce se v PDF
  // prolínají a hrozilo by, že se k ČR přilepí text z vedlejšího sloupce.
  return { hlavni: hlavni ? zkratit(hlavni) : null };
}

/** Naše články, které na číslo odkazují (PDF nebo článek na mzd.gov.cz). */
export function najdiRozbory(cisla, articles, readHtml) {
  const map = Object.fromEntries(cisla.map(z => [z.slug, []]));
  for (const a of articles) {
    if (a.published === false || !a.slug) continue;
    const html = readHtml(a.slug);
    if (!html) continue;
    for (const z of cisla) {
      const pdf = path.basename(new URL(z.zdroj.pdf_url).pathname);
      if (html.includes(pdf) || html.includes(z.zdroj.clanek_url)) {
        map[z.slug].push({ url: a.slug, nazev: a.title });
      }
    }
  }
  return map;
}

export function citace(z) {
  return `Ministerstvo zdravotnictví ČR, Operační centrum pro mimořádné události ve veřejném zdraví. ${z.nazev}. Praha: MZd, ${fmtDatum(z.vydano)}. Dostupné z: ${z.zdroj.pdf_url}`;
}

const cs = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
/** „12 366“, „1*“, „4,5 %“ → číslo, nebo null. */
export function naCislo(t) {
  const m = String(t ?? '').trim().match(/^(\d[\d\s .]*)(?:,(\d+))?\s*[%*]?$/);
  if (!m) return null;
  const n = Number(m[1].replace(/[\s .]/g, '') + (m[2] ? '.' + m[2] : ''));
  return Number.isFinite(n) ? n : null;
}

/** Text bloku s odkazy z PDF: text odkazu se v odstavci prolinkuje, co nejde najít, připojí se za něj. */
function sOdkazy(b) {
  let html = esc(b.x);
  const zbyle = [];
  for (const o of b.odkazy ?? []) {
    if (!/^https?:\/\//.test(o.url)) continue;
    const t = esc(o.text);
    const a = (txt) => `<a href="${esc(o.url)}" target="_blank" rel="noopener">${txt}</a>`;
    if (t.length > 3 && html.includes(t) && !html.includes(`>${t}</a>`)) html = html.replace(t, a(t));
    else zbyle.push(a(esc(o.text.length > 3 ? o.text : new URL(o.url).hostname.replace(/^www\./, ''))));
  }
  return html + (zbyle.length ? ` <span class="oz-zp-odkazy">[${zbyle.join(' · ')}]</span>` : '');
}

function kpiHtml(b, rada) {
  if (!b.polozky) return `      <p>${esc(b.x)}</p>`;
  const dl = b.polozky.map(k => {
    const n = naCislo(k.cislo);
    const attr = n != null && Number.isInteger(n) && n >= 10 ? ` data-count="${n}"` : '';
    return `<div class="oz-zp-kpi-item"><dt>${esc(k.popis)}</dt><dd${attr}>${esc(k.cislo)}</dd></div>`;
  }).join('');
  return `      <dl class="oz-zp-kpi">${dl}</dl>${rada ? '\n' + vyvojHtml(rada) : ''}`;
}

/** Sloupec tabulky, který jde vykreslit jako pruhy: aspoň tři řádky a samá čísla (řádek „Celkem“ se nepočítá). */
export function sloupecCisel(b) {
  const radky = b.radky.filter(r => !/^celkem/i.test(r[0] ?? ''));
  if (radky.length < 3) return -1;
  for (let k = 1; k < b.hlavicka.length; k++) {
    if (radky.every(r => naCislo(r[k]) != null) && radky.some(r => naCislo(r[k]) > 0)) return k;
  }
  return -1;
}

function tabulkaHtml(b) {
  const k = sloupecCisel(b);
  let graf = '';
  if (k > 0) {
    const radky = b.radky.filter(r => !/^celkem/i.test(r[0] ?? '')).map(r => ({ n: r[0], v: naCislo(r[k]), t: r[k] })).sort((a, c) => c.v - a.v);
    const max = Math.max(...radky.map(r => r.v));
    // Když jedna hodnota přebije ostatní o dva řády, pruhy by nic neukázaly: druhá odmocnina je nechá vidět.
    const sq = max / Math.max(1, [...radky].sort((a, c) => a.v - c.v)[Math.floor(radky.length / 2)].v) > 50;
    const w = (v) => Math.max(1.5, 100 * (sq ? Math.sqrt(v / max) : v / max)).toFixed(1);
    graf = `
      <figure class="oz-zp-graf" aria-label="${esc(b.hlavicka[k])} podle sloupce ${esc(b.hlavicka[0])}">
        <figcaption>${esc(b.hlavicka[k])}${sq ? ' <span class="oz-zp-graf-pozn">(délka pruhu roste s odmocninou, aby byly vidět i malé hodnoty)</span>' : ''}</figcaption>
        <ul class="oz-zp-bars">${radky.map(r => `<li><span class="oz-zp-bar-n">${esc(r.n)}</span><span class="oz-zp-bar-track"><span class="oz-zp-bar" style="--w:${w(r.v)}%"></span></span><span class="oz-zp-bar-v">${esc(r.t)}</span></li>`).join('')}</ul>
      </figure>`;
  }
  return `${graf}
      <div class="oz-zp-table-wrap"><table class="oz-zp-table">
        <thead><tr>${b.hlavicka.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${b.radky.map(r => `<tr${/^celkem/i.test(r[0] ?? '') ? ' class="oz-zp-total"' : ''}>${r.map((c, i) => (i === 0 ? `<th scope="row">${esc(c)}</th>` : `<td data-label="${esc(b.hlavicka[i] ?? '')}"${naCislo(c) != null ? ' class="num"' : ''}>${esc(c)}</td>`)).join('')}</tr>`).join('')}</tbody>
      </table></div>`;
}

// Řada se smí spojit jen přes čísla o téže nemoci a témž území. První slovo nadpisu
// nestačí („Horečka dengue“ × „Horečka chikungunya“), proto se v nadpisu hledají
// známé kmeny; nadpis bez známé nemoci křivku nedostane.
const NEMOCI = ['ebol', 'dengue', 'chikungun', 'západonil', 'spalničk', 'choler', 'mers', 'lassa', 'hepatitid', 'obrn', 'polio', 'malári', 'mor ', 'mpox', 'chřipk', 'černý kaš', 'pertus', 'shamond', 'marburg'];
const UZEMI = ['evrop', 'eu/eea', 'amerik', 'usa', 'svět', 'česk', 'kongo', 'konžsk', 'kdr', 'banglad', 'nigér', 'německ', 'sýri'];
const JEDNA_EPIDEMIE = ['ebol', 'shamond', 'marburg'];
/** Klíč řady: nemoc + území z nadpisu strany + popisek čísla; null, když nadpis nemoc nejmenuje. */
export function klicRady(h2, popis) {
  const t = ` ${String(h2 ?? '').toLowerCase()} `.replace(/konžsk\S* demokratick\S* republi\S*/g, 'kdr');
  const nemoc = NEMOCI.filter(n => t.includes(n));
  if (nemoc.length !== 1) return null;
  // U nemocí, které bulletin sleduje jako jednu epidemii, území v nadpisu kolísá („Ebola – epidemie v roce 2026“).
  const uzemi = JEDNA_EPIDEMIE.includes(nemoc[0]) ? '' : UZEMI.filter(u => t.includes(u)).join('+');
  return `${nemoc[0].trim()}|${uzemi}|${String(popis).toLowerCase()}`;
}

/** Projde všechna čísla a z opakovaných čísel s popiskem složí řady „jak se údaj měnil bulletin od bulletinu“. */
export function sestavRady(cisla) {
  const rady = new Map();
  for (const z of cisla) {
    for (const p of z.prepis) {
      const h2 = p.bloky.find(b => b.t === 'h2')?.x;
      const kpi = p.bloky.find(b => b.t === 'kpi' && b.polozky);
      const prvni = kpi?.polozky[0];
      const v = naCislo(prvni?.cislo);
      if (!h2 || v == null) continue;
      const k = klicRady(h2, prvni.popis);
      if (!k) continue;
      if (!rady.has(k)) rady.set(k, []);
      if (!rady.get(k).some(b => b.slug === z.slug)) rady.get(k).push({ slug: z.slug, tydny: z.tyden_od === z.tyden_do ? `${z.tyden_od}.` : `${z.tyden_od}.–${z.tyden_do}.`, v, popis: prvni.popis });
    }
  }
  return rady;
}

function vyvojHtml(rada) {
  const W = 640; const H = 190; const L = 8; const R = 8; const T = 26; const B = 30;
  const max = Math.max(...rada.body.map(b => b.v));
  const min = Math.min(...rada.body.map(b => b.v));
  const lo = min > max * 0.5 ? Math.floor(min * 0.9) : 0;
  const x = (i) => L + (W - L - R) * (rada.body.length === 1 ? 0.5 : i / (rada.body.length - 1));
  const y = (v) => T + (H - T - B) * (1 - (v - lo) / Math.max(1, max - lo));
  const pts = rada.body.map((b, i) => `${x(i).toFixed(1)},${y(b.v).toFixed(1)}`).join(' ');
  return `      <figure class="oz-zp-vyvoj">
        <figcaption>Jak se údaj „${esc(rada.body[0].popis)}“ měnil od bulletinu k bulletinu (čísla MZd, týdny ${esc(rada.body[0].tydny)} až ${esc(rada.body[rada.body.length - 1].tydny)})${lo ? '. Svislá osa nezačíná v nule.' : ''}</figcaption>
        <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(rada.body.map(b => `${b.tydny} týden: ${cs(b.v)}`).join(', '))}">
          <line class="oz-zp-osa" x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}"/>
          <polyline class="oz-zp-cara" pathLength="1" points="${pts}"/>
${rada.body.map((b, i) => `          <a href="${souborStranky(b.slug)}"><circle class="oz-zp-bod${b.slug === rada.slug ? ' je-ted' : ''}" cx="${x(i).toFixed(1)}" cy="${y(b.v).toFixed(1)}" r="${b.slug === rada.slug ? 5 : 3.5}"><title>${esc(b.tydny)} týden: ${cs(b.v)}</title></circle></a>
          <text class="oz-zp-hodnota" x="${x(i).toFixed(1)}" y="${(y(b.v) - 9).toFixed(1)}" text-anchor="${i === 0 ? 'start' : i === rada.body.length - 1 ? 'end' : 'middle'}">${cs(b.v)}</text>
          <text class="oz-zp-tyden" x="${x(i).toFixed(1)}" y="${H - 10}" text-anchor="${i === 0 ? 'start' : i === rada.body.length - 1 ? 'end' : 'middle'}">${esc(b.tydny)} t.</text>`).join('\n')}
        </svg>
      </figure>`;
}

function blokHtml(b, ctx) {
  switch (b.t) {
    case 'h2': return `      <h2 class="oz-zp-h2">${esc(b.x)}</h2>`;
    case 'h3': return `      <h3 class="oz-zp-h3">${esc(b.x)}</h3>`;
    case 'h4': return `      <h4 class="oz-zp-h4">${esc(b.x)}</h4>`;
    case 'kicker': return `      <p class="oz-zp-kicker">${esc(b.x)}</p>`;
    case 'kpi': return kpiHtml(b, ctx.rada(b));
    case 'table': return tabulkaHtml(b);
    default: return `      <p${/^Zdroj/i.test(b.x) ? ' class="oz-zp-zdroje-mzd"' : ''}>${sOdkazy(b)}</p>`;
  }
}

function prepisHtml(z, rady) {
  // Titulní strana (název, období, témata) je shrnutá v hlavičce stránky.
  return z.prepis.filter(p => p.strana > 1).map(p => {
    const h2 = p.bloky.find(b => b.t === 'h2')?.x;
    const ctx = {
      rada: (b) => {
        const klic = klicRady(h2, b.polozky?.[0]?.popis ?? '');
        const body = klic ? rady?.get(klic) : null;
        const i = body?.findIndex(x => x.slug === z.slug) ?? -1;
        return body && i >= 2 ? { slug: z.slug, body: body.slice(0, i + 1) } : null;
      },
    };
    const odkaz = `<a href="${esc(z.zdroj.pdf_url)}#page=${p.strana}" target="_blank" rel="noopener">Strana ${p.strana} originálu</a>`;
    if (!p.bloky.length) {
      return `
    <section class="oz-zp-strana oz-zp-strana-obr" id="strana-${p.strana}" aria-label="Strana ${p.strana} originálu">
      <p class="oz-zp-strana-znacka">${odkaz} · na této straně je jen graf, mapa nebo tabulka jako obrázek, podívejte se do originálu</p>
    </section>`;
    }
    return `
    <section class="oz-zp-strana" id="strana-${p.strana}" aria-label="Strana ${p.strana} originálu">
      <p class="oz-zp-strana-znacka">${odkaz}</p>
${p.bloky.map(b => blokHtml(b, ctx)).join('\n')}
    </section>`;
  }).join('\n');
}

/** Ručně vybrané zdroje k tématům čísla (data/zpravy-mzd-zdroje.json). */
export function zdrojeCisla(z, zdroje) {
  const texty = [...z.temata, ...z.prepis.flatMap(p => p.bloky.filter(b => /^h[234]$/.test(b.t)).map(b => b.x))].join(' \n ');
  return (zdroje?.temata ?? []).filter(t => new RegExp(t.vzor, 'i').test(texty));
}

function zdrojeHtml(temata) {
  if (!temata.length) return '';
  const JAZ = { en: 'anglicky', fr: 'francouzsky', de: 'německy', da: 'dánsky', ru: 'rusky', cs: 'česky' };
  return `
  <section class="oz-zp-zdroje" aria-labelledby="zpZdrojeH">
    <h2 class="oz-h3" id="zpZdrojeH">Kde si to přečíst z první ruky</h2>
    <p class="oz-caption">K tématům čísla jsme dohledali původní hlášení úřadů a zpravodajství ze zemí, kde se věc děje. Výběr je náš, ne ministerstva; odkazy vedou ven a otevírají se v nové záložce.</p>
${temata.map(t => `    <h3 class="oz-zp-zdroje-h">${esc(t.nazev)}</h3>
    <ul class="oz-zp-zdroje-list">
${t.zdroje.map(s => `      <li><span class="oz-zp-typ oz-zp-typ-${s.typ === 'zpravodajství' ? 'z' : 'o'}">${esc(s.typ)}</span> <a href="${esc(s.url)}" target="_blank" rel="noopener" hreflang="${esc(s.jazyk)}">${esc(s.nazev)}</a> <span class="oz-zp-kdo">${esc(s.kdo)}${s.zeme ? `, ${esc(s.zeme)}` : ''} · ${JAZ[s.jazyk] ?? esc(s.jazyk)}</span>${s.pozn ? `<span class="oz-zp-pozn">${esc(s.pozn)}</span>` : ''}</li>`).join('\n')}
    </ul>`).join('\n')}
  </section>
`;
}

export function renderStranka(z, { predchozi, dalsi, rozbory = [], rady, zdroje }) {
  const label = tydnyLabel(z);
  const title = `Týdenní monitoring zdravotních hrozeb MZd, ${label}: přepis`;
  const desc = `Přepis bulletinu Ministerstva zdravotnictví za ${label}${z.obdobi ? ` (${z.obdobi})` : ''}: ${z.temata.slice(0, 3).join('; ')}. S odkazem na originál.`;
  const url = `${SITE}/zprava-mzd-${z.slug}`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Report',
    name: z.nazev,
    datePublished: z.vydano,
    inLanguage: 'cs',
    author: { '@type': 'GovernmentOrganization', name: 'Ministerstvo zdravotnictví ČR', url: 'https://mzd.gov.cz/' },
    publisher: { '@type': 'GovernmentOrganization', name: 'Ministerstvo zdravotnictví ČR' },
    url: z.zdroj.clanek_url,
    encoding: { '@type': 'MediaObject', contentUrl: z.zdroj.pdf_url, encodingFormat: 'application/pdf' },
    about: z.temata,
  };
  return `<!DOCTYPE html>
<html lang="cs">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)} · HSPA Monitor</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="cs_CZ">
<link rel="canonical" href="${url}">
<link rel="stylesheet" href="src/styles.min.css">
<link rel="stylesheet" href="src/ochrana-zdravi.css">
<script type="application/ld+json">
${ldJson(ld)}
</script>
</head>
<body>
<a class="skip-link" href="#content">Přeskočit na hlavní obsah</a>

<header class="topbar">
  <div class="brand">
    <a href="index.html" class="brand-link"><p class="brand-title"><abbr class="hspa-abbr" title="Health System Performance Assessment — hodnocení výkonnosti zdravotního systému (WHO 2000, OECD 2023)">HSPA</abbr> <em>monitor</em>
      <small>skorezdravotnictvi.cz · Ochrana veřejného zdraví</small>
    </p></a>
  </div>
  <nav class="module-nav" id="moduleNav" aria-label="Moduly dashboardu"></nav>
</header>

<aside class="masthead-strip" aria-label="Aktuální datum vydání">
  <span class="masthead-date" id="mastheadDate"></span>
</aside>

<main id="content">
  <section class="ed-hero ed-hero-slim" aria-labelledby="zpH">
    <div class="ed-hero-content">
      <div class="ed-kicker"><a href="ochrana-zdravi.html#co-se-deje">Ochrana veřejného zdraví</a> · Přepis bulletinu MZd</div>
      <h1 class="ed-hero-headline" id="zpH">Týdenní monitoring zdravotních hrozeb, ${esc(label)}</h1>
      <p class="ed-hero-lead">
        Bulletin Operačního centra pro mimořádné události ve veřejném zdraví Ministerstva zdravotnictví,
        vydaný ${esc(fmtDatum(z.vydano))}${z.obdobi ? `, za období ${esc(z.obdobi)}` : ''}.
        Originál má ${z.stran} stran v PDF.
      </p>
    </div>
  </section>

  <aside class="oz-zp-zdroj" aria-label="Zdroj a poděkování">
    <p class="oz-zp-zdroj-odkazy">
      <a class="oz-zp-btn" href="${esc(z.zdroj.pdf_url)}" target="_blank" rel="noopener">Originál v PDF (${z.stran} stran)</a>
      <a class="oz-zp-btn oz-zp-btn-2" href="${esc(z.zdroj.clanek_url)}" target="_blank" rel="noopener">Číslo na webu MZd</a>
      <a class="oz-zp-btn oz-zp-btn-2" href="${KATEGORIE_URL}" target="_blank" rel="noopener">Všechna čísla na mzd.gov.cz</a>
    </p>
    <p><strong>Díky, ministerstvo.</strong> Tenhle přehled připravuje každý týden Operační centrum pro mimořádné události
      ve veřejném zdraví Ministerstva zdravotnictví. Na jednom místě shrnuje, co se děje s infekcemi v Česku, v Evropě a ve světě,
      a říká, co to znamená pro nás. Je to přesně ten druh informací, který má stát zveřejňovat pravidelně, a MZd to dělá.
      Autorem textu je ministerstvo, my jsme ho jen převedli z PDF do čitelné a dohledatelné podoby.</p>
    <p class="oz-caption">Přepis je strojový. Grafy a mapy ministerstva najdete jen v originálu; pruhy a křivky na této stránce jsme nakreslili my z čísel, která bulletin uvádí. Při jakémkoli rozdílu platí originál.
      Bulletin je úřední dílo (§ 3 písm. a) zákona č. 121/2000 Sb.). Citace: ${esc(citace(z))}</p>
  </aside>

  <section class="oz-zp-temata" aria-labelledby="zpTemataH">
    <h2 class="oz-h3" id="zpTemataH">Témata tohoto čísla</h2>
    <ol class="oz-list">${z.temata.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
${rozbory.length ? `    <p><strong>Náš rozbor:</strong> ${rozbory.map(r => `<a href="${esc(r.url)}">${esc(r.nazev)}</a>`).join(' · ')}</p>\n` : ''}  </section>

${zdrojeHtml(zdrojeCisla(z, zdroje))}
  <article class="oz-zp-prepis" aria-label="Přepis bulletinu">
${prepisHtml(z, rady)}
  </article>

  <nav class="oz-zp-nav" aria-label="Další čísla bulletinu">
    ${predchozi ? `<a href="${souborStranky(predchozi.slug)}">← ${esc(tydnyLabel(predchozi))}</a>` : '<span></span>'}
    <a href="ochrana-zdravi.html#co-se-deje">Všechna čísla</a>
    ${dalsi ? `<a href="${souborStranky(dalsi.slug)}">${esc(tydnyLabel(dalsi))} →</a>` : '<span></span>'}
  </nav>
</main>

<footer class="bottom" id="siteFooter"></footer>

<script type="module" src="src/zprava-mzd.js"></script>
</body>
</html>
`;
}

export function nactiCisla(dir = IN_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.json'))
    .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
    .sort((a, b) => a.rok - b.rok || a.tyden_od - b.tyden_od);
}

export function build({ root = ROOT } = {}) {
  const cisla = nactiCisla(path.join(root, 'data', 'zpravy-mzd'));
  const articles = JSON.parse(fs.readFileSync(path.join(root, 'data', 'articles.json'), 'utf8')).articles ?? [];
  const rozbory = najdiRozbory(cisla, articles, (slug) => {
    const f = path.join(root, slug);
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
  });
  const zdrojeFile = path.join(root, 'data', 'zpravy-mzd-zdroje.json');
  const zdroje = fs.existsSync(zdrojeFile) ? JSON.parse(fs.readFileSync(zdrojeFile, 'utf8')) : null;
  const rady = sestavRady(cisla);
  let zapsano = 0;
  cisla.forEach((z, i) => {
    const html = renderStranka(z, { predchozi: cisla[i - 1], dalsi: cisla[i + 1], rozbory: rozbory[z.slug], rady, zdroje });
    const f = path.join(root, souborStranky(z.slug));
    if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== html) { fs.writeFileSync(f, html); zapsano++; }
  });
  const index = {
    zdroj: { nazev: 'Týdenní monitoring zdravotních hrozeb', vydavatel: 'Ministerstvo zdravotnictví ČR, Operační centrum pro mimořádné události ve veřejném zdraví', url: KATEGORIE_URL },
    cisla: [...cisla].reverse().map(z => ({
      slug: z.slug,
      nazev: z.nazev,
      tydny: tydnyLabel(z),
      obdobi: z.obdobi,
      vydano: z.vydano,
      stran: z.stran,
      temata: z.temata,
      ...strucne(z),
      prepis: souborStranky(z.slug),
      pdf_url: z.zdroj.pdf_url,
      clanek_url: z.zdroj.clanek_url,
      rozbory: rozbory[z.slug],
    })),
  };
  const out = JSON.stringify(index, null, 1) + '\n';
  const idxFile = path.join(root, 'data', 'zpravy-mzd.json');
  if (!fs.existsSync(idxFile) || fs.readFileSync(idxFile, 'utf8') !== out) fs.writeFileSync(idxFile, out);
  return { cisla: cisla.length, zapsano };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const r = build();
  console.log(`Zprávy MZd: ${r.cisla} čísel, přepsáno ${r.zapsano} stránek`);
}
