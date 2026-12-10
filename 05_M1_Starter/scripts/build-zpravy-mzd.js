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
const SITE = 'https://skorezdravotnictvi.cz';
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
  const iH = bloky.findIndex(b => /^HLAVNÍ TÉMA/i.test(b.x));
  const hlavni = iH >= 0 ? bloky.slice(iH + 1).find(b => b.t === 'p' && b.x.length > 80)?.x : null;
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

function prepisHtml(z) {
  // Titulní strana (název, období, témata) je shrnutá v hlavičce stránky.
  return z.prepis.filter(p => p.strana > 1).map(p => `
    <section class="oz-zp-strana" id="strana-${p.strana}" aria-label="Strana ${p.strana} originálu">
      <p class="oz-zp-strana-znacka"><a href="${esc(z.zdroj.pdf_url)}#page=${p.strana}" target="_blank" rel="noopener">Strana ${p.strana} originálu</a></p>
${p.bloky.map(b => (b.t === 'h2' ? `      <h2 class="oz-zp-h2">${esc(b.x)}</h2>`
    : b.t === 'h3' ? `      <h3 class="oz-zp-h3">${esc(b.x)}</h3>`
      : `      <p>${esc(b.x)}</p>`)).join('\n')}
    </section>`).join('\n');
}

export function renderStranka(z, { predchozi, dalsi, rozbory }) {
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
    <p class="oz-caption">Přepis je strojový. Grafy, mapy a rozvržení tabulek najdete jen v originálu a při jakémkoli rozdílu platí originál.
      Bulletin je úřední dílo (§ 3 písm. a) zákona č. 121/2000 Sb.). Citace: ${esc(citace(z))}</p>
  </aside>

  <section class="oz-zp-temata" aria-labelledby="zpTemataH">
    <h2 class="oz-h3" id="zpTemataH">Témata tohoto čísla</h2>
    <ol class="oz-list">${z.temata.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
${rozbory.length ? `    <p><strong>Náš rozbor:</strong> ${rozbory.map(r => `<a href="${esc(r.url)}">${esc(r.nazev)}</a>`).join(' · ')}</p>\n` : ''}  </section>

  <article class="oz-zp-prepis" aria-label="Přepis bulletinu">
${prepisHtml(z)}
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
  let zapsano = 0;
  cisla.forEach((z, i) => {
    const html = renderStranka(z, { predchozi: cisla[i - 1], dalsi: cisla[i + 1], rozbory: rozbory[z.slug] });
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
