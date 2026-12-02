// Zprávy o síti zdravotních pojišťoven (§ 52a zákona č. 48/1997 Sb.) — stažení a převod PDF na text.
//
// PROČ: od roku 2026 musí každá pojišťovna do 30. listopadu zveřejnit zprávu o síti smluvních
// poskytovatelů (počty pracovišť, úvazky, pojištěnci, území se zájmem o novou smlouvu). Každá to dělá
// jinak: VZP 48 PDF po oborech, VoZP 51 PDF, ČPZP 47 PDF po odbornostech, OZP 4 souhrnná PDF, RBP tři XLSX
// a webový filtr území zájmu, ZPŠ šest XLSX, ZP MV ČR report v Power BI (viz pojistovny_zpravy_siti_zpmv.js).
// VoZP a ZPŠ zprávu zveřejnily až během 30. 11. 2026 (dopoledne adresa /zprava-o-siti vracela 404) (stav drží ingest/mapping/pojistovny_zpravy_siti.json).
//
// CO DĚLÁ: projde rozcestníky pojišťoven, u RBP převede XLSX na CSV, u ostatních stáhne všechna PDF, převede je `pdftotext` (poppler-utils)
// na text a uloží do ingest/manual/pojistovny/zpravy-o-siti-<rok>/<zp>/*.txt + manifest.json
// (URL, sha256 PDF, počet stran, datum stažení). Samotná PDF se necommitují (ČPZP má 83 MB map),
// text ano — parser (ingest/lib/zpravy-siti-parse.js) i testy pak běží offline.
//
// Režim pdftotext je u každé pojišťovny jiný a parser s ním počítá:
//   vzp, vozp  -layout  (tabulka po řádcích, sloupce zarovnané mezerami)
//   cpzp  -raw     (třísloupcová sazba; v pořadí čtení je každý záznam na vlastním řádku)
//   ozp   -raw u tří tabulek, -layout u seznamu oblastí zájmu (prázdné buňky jdou poznat jen z pozic)
//
// Spuštění: node ingest/fetchers/pojistovny_zpravy_siti.js [--rok 2026] [--jen vzp,vozp,cpzp,ozp,rbp,zps]
// Slušnost: ~100 požadavků, User-Agent projektu, nejvýš 4 souběžně, TLS se nevypíná.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UA = 'ZdraveCesko-HSPA/1.0';

export const ZDROJE = {
  vzp: {
    kod: '111',
    rezim: '-layout',
    stranky: ['https://www.vzp.cz/poskytovatele/smluvni-vztahy/zprava-o-siti'],
    vzor: /href="(https:\/\/media\.vzpstatic\.cz\/media\/Default\/dokumenty\/zprava-o-siti\/[^"]+\.pdf)"/g,
    nazev: (url) => path.basename(url, '.pdf'),
  },
  cpzp: {
    kod: '205',
    rezim: '-raw',
    stranky: ['https://www.cpzp.cz/zprava-o-siti', 'https://www.cpzp.cz/zprava-o-siti-odbornosti'],
    // odkaz + jeho popisek („103_IČP_OKRES_2026“, „Podrobnější informace ke změnám…“)
    vzor: /href="(?:\.\.\/)*(cdn\/file\/[A-Za-z0-9]+\.pdf)"[^>]*>([^<]*)</g,
    base: 'https://www.cpzp.cz/',
    nazev: (url, popis) => {
      const p = (popis || '').trim();
      if (/změnám/i.test(p)) return 'zmeny_site';
      if (/počtu pojištěnců/i.test(p)) return 'pojistenci';
      return p.replace(/IČP/g, 'ICP').replace(/[^A-Za-z0-9_]/g, '_') || path.basename(url, '.pdf');
    },
  },
  vozp: {
    kod: '201',
    // přehledy -layout; preferované lokality -tsv (křížky se přiřazují sloupcům podle souřadnic slov)
    rezim: (nazev) => (nazev.startsWith('preferovane') ? '-tsv' : '-layout'),
    stranky: ['https://www.vozp.cz/zprava-o-siti'],
    vzor: /href="(\/assets\/_oz_soubory\/zprava-o-siti\/[^"]+\.pdf)"/g,
    base: 'https://www.vozp.cz/',
    nazev: (url) => path.basename(url, '.pdf'),
  },
  ozp: {
    kod: '207',
    // tabulky -raw (v -layout se slévají sloupce a zalomené názvy), seznam oblastí -layout (sloupce podle pozic)
    rezim: (nazev) => (nazev === 'oblasti_zajmu' ? '-layout' : '-raw'),
    stranky: ['https://www.ozp.cz/pro-lekare/smluvni-vztah-s-ozp'],
    vzor: /href="(web\/files-c\/181\/(?:kraj|okres|ORP|oblasti_zajmu)\.pdf)[^"]*"/g,
    base: 'https://www.ozp.cz/',
    nazev: (url) => path.basename(url, '.pdf'),
  },
};

async function stahni(url, binarne = false) {
  for (let pokus = 1; ; pokus++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return binarne ? Buffer.from(await r.arrayBuffer()) : await r.text();
    } catch (e) {
      if (pokus >= 4) throw new Error(`${url}: ${e.message}`);
      await new Promise((ok) => setTimeout(ok, 1500 * pokus));
    }
  }
}

/** Z HTML rozcestníku vytáhne seznam PDF {url, nazev}; čistá funkce (testovatelná). */
export function odkazyZeStranky(html, zdroj) {
  const out = [];
  const seen = new Set();
  for (const m of html.matchAll(zdroj.vzor)) {
    const url = zdroj.base ? new URL(m[1], zdroj.base).href : m[1];
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({ url, nazev: zdroj.nazev(url, m[2]) });
  }
  return out;
}

function pdfNaText(pdf, rezim) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zpravy-siti-'));
  const f = path.join(tmp, 'x.pdf');
  fs.writeFileSync(f, pdf);
  try {
    const text = execFileSync('pdftotext', [rezim, f, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const info = execFileSync('pdfinfo', [f], { encoding: 'utf8' });
    return { text, stran: Number((info.match(/^Pages:\s+(\d+)/m) || [])[1]) || null };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------------------------
// RBP (213): zpráva je v XLSX na stránce Smluvní vztahy, území zájmu ve webovém filtru po oborech
// ---------------------------------------------------------------------------------------------
const RBP_STRANKA = 'https://www.rbp213.cz/poskytovatele/obecne/smluvni-vztahy/a-2/';
const RBP_ZAJEM = 'https://www.rbp213.cz/poskytovatele/doplnujici-informace/dostupnost-zdravotni-pece/a-6072/';
const bezZnacek = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const csv = (radky) => `${radky.map((r) => r.map((b) => (b == null ? '' : String(b).replace(/;/g, ','))).join(';')).join('\n')}\n`;

/** Z HTML jedné stránky filtru: kód odbornosti (z názvu mapy „po-103-…“) a řádky kraj / okres / ORP. */
export function rbpZajemZeStranky(html) {
  const kod = (html.match(/\dpo-(\d{3})-[^"']*\.(?:png|webp)/) || [])[1] || null;
  const blok = html.slice(html.indexOf('class="poskytovatele_list"'));
  const tabulka = (blok.match(/<tbody>([\s\S]*?)<\/tbody>/) || [])[1] || '';
  const radky = [...tabulka.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((b) => bezZnacek(b[1])));
  const pocet = Number((html.match(/id="snippet--result_number">(\d+)/) || [])[1]);
  return { kod, radky, pocet: Number.isFinite(pocet) ? pocet : null };
}

async function stahniRbp(dir) {
  const XLSX = (await import('xlsx')).default;
  const html = await stahni(RBP_STRANKA);
  const odkazy = [...html.matchAll(/href='(\/systemfiles\/file\/[^']+\.xlsx)'[^>]*title="Stáhnout soubor - ([^"]+)"/g)].map((m) => ({ url: new URL(m[1], RBP_STRANKA).href, titul: m[2] }));
  const najdi = (re) => { const o = odkazy.find((x) => re.test(x.titul)); if (!o) throw new Error(`rbp: na stránce chybí soubor ${re}`); return o; };
  const cile = [['orp', najdi(/^Dojezdová doba menší než 45/)], ['okres', najdi(/^Dojezdová doba 45 až 60/)], ['kraj', najdi(/^Dojezdová doba delší než 60/)], ['pojistenci', najdi(/pojištěnců/)]];
  const soubory = [];
  for (const [nazev, o] of cile) {
    const buf = await stahni(o.url, true);
    const wb = XLSX.read(buf);
    const radky = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null, raw: true });
    fs.writeFileSync(path.join(dir, `${nazev}.csv`), csv(radky));
    soubory.push({ soubor: `${nazev}.csv`, url: o.url, titul: o.titul, sha256: crypto.createHash('sha256').update(buf).digest('hex'), bajtu: buf.length, radku: radky.length });
  }
  // území zájmu: jedna stránka filtru na obor (adresa …/sekce/<obor>/)
  const filtr = await stahni(RBP_ZAJEM);
  const sekce = [...filtr.matchAll(/name="sekce\[\]" value="([^"]+)"[^>]*>\s*([^<]+?)\s*</g)].map((m) => ({ slug: m[1], nazev: bezZnacek(m[2]) }));
  if (sekce.length < 30) throw new Error(`rbp: filtr oborů má jen ${sekce.length} položek (změnila se stránka?)`);
  const zajem = [['slug', 'obor', 'kod', 'kraj', 'okres', 'orp']];
  for (const s of sekce) {
    const z = rbpZajemZeStranky(await stahni(`${RBP_ZAJEM}sekce/${s.slug}/`));
    if (z.pocet != null && z.pocet !== z.radky.length) throw new Error(`rbp zájem ${s.slug}: stránka hlásí ${z.pocet} výsledků, v tabulce ${z.radky.length} (stránkování?)`);
    if (!z.radky.length) zajem.push([s.slug, s.nazev, z.kod, '', '', '']); // obor ve filtru je, území žádné
    for (const r of z.radky) zajem.push([s.slug, s.nazev, z.kod, r[0] || '', r[1] || '', r[2] || '']);
    await new Promise((ok) => setTimeout(ok, 300));
  }
  fs.writeFileSync(path.join(dir, 'zajem.csv'), csv(zajem));
  soubory.push({ soubor: 'zajem.csv', url: RBP_ZAJEM, titul: `Preferovaná území a odbornosti (${sekce.length} oborů filtru)`, radku: zajem.length });
  return soubory;
}

// ---------------------------------------------------------------------------------------------
// ZPŠ (209): šest XLSX na stránce Zpráva o síti (čtyři obory po ORP, okresy, kraje)
// ---------------------------------------------------------------------------------------------
const ZPS_STRANKA = 'https://www.zpskoda.cz/zprava-o-siti';

/** Z HTML stránky ZPŠ vytáhne odkazy na XLSX a pojmenuje je: orp-<kód>, okres, kraj. */
export function zpsOdkazy(html) {
  const out = [];
  for (const m of html.matchAll(/href="(https:\/\/www\.zpskoda\.cz\/sites\/default\/files\/docs\/[^"]+\.xlsx)"/g)) {
    const soubor = path.basename(m[1], '.xlsx');
    const o = soubor.match(/^odbornost-(\d{3})/);
    const nazev = o ? `orp-${o[1]}` : /okres/.test(soubor) ? 'okres' : /kraj/.test(soubor) ? 'kraj' : null;
    if (nazev && !out.some((x) => x.nazev === nazev)) out.push({ url: m[1], nazev });
  }
  return out;
}

async function stahniZps(dir) {
  const XLSX = (await import('xlsx')).default;
  const odkazy = zpsOdkazy(await stahni(ZPS_STRANKA));
  if (odkazy.length < 6) throw new Error(`zps: na stránce je jen ${odkazy.length} ze 6 souborů XLSX (změnila se stránka?)`);
  const soubory = [];
  for (const { url, nazev } of odkazy) {
    const buf = await stahni(url, true);
    const wb = XLSX.read(buf);
    // list s daty je ten nejdelší (jeden soubor má navíc prázdný list „Sablona“)
    const listy = wb.SheetNames.map((n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: null, raw: true })).sort((a, b) => b.length - a.length);
    fs.writeFileSync(path.join(dir, `${nazev}.csv`), csv(listy[0]));
    soubory.push({ soubor: `${nazev}.csv`, url, sha256: crypto.createHash('sha256').update(buf).digest('hex'), bajtu: buf.length, radku: listy[0].length });
  }
  return soubory;
}

async function poDavkach(polozky, n, fn) {
  const out = [];
  for (let i = 0; i < polozky.length; i += n) out.push(...(await Promise.all(polozky.slice(i, i + n).map(fn))));
  return out;
}

async function main() {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const rok = arg('--rok', String(new Date().getFullYear()));
  const jen = arg('--jen', [...Object.keys(ZDROJE), 'rbp', 'zps'].join(',')).split(',');
  const outDir = path.resolve(__dirname, '..', 'manual', 'pojistovny', `zpravy-o-siti-${rok}`);
  const manifestFile = path.join(outDir, 'manifest.json');
  const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : { rok: Number(rok), zdroje: {} };
  for (const id of jen) {
    if (id === 'rbp') {
      const dir = path.join(outDir, 'rbp');
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      const soubory = await stahniRbp(dir);
      manifest.zdroje.rbp = { kod: '213', stranky: [RBP_STRANKA, RBP_ZAJEM], stazeno: new Date().toISOString().slice(0, 10), soubory };
      console.log(`rbp: ${soubory.length} souborů → ${path.relative(process.cwd(), dir)}`);
      continue;
    }
    if (id === 'zps') {
      const dir = path.join(outDir, 'zps');
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      const soubory = await stahniZps(dir);
      manifest.zdroje.zps = { kod: '209', stranky: [ZPS_STRANKA], stazeno: new Date().toISOString().slice(0, 10), soubory };
      console.log(`zps: ${soubory.length} souborů → ${path.relative(process.cwd(), dir)}`);
      continue;
    }
    const zdroj = ZDROJE[id];
    if (!zdroj) throw new Error(`Neznámý zdroj ${id}`);
    const odkazy = [];
    for (const s of zdroj.stranky) odkazy.push(...odkazyZeStranky(await stahni(s), zdroj));
    if (!odkazy.length) throw new Error(`${id}: na rozcestníku není žádné PDF (změnila se stránka?)`);
    const dir = path.join(outDir, id);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const soubory = await poDavkach(odkazy, 4, async ({ url, nazev }) => {
      const pdf = await stahni(url, true);
      const rezim = typeof zdroj.rezim === 'function' ? zdroj.rezim(nazev) : zdroj.rezim;
      const { text, stran } = pdfNaText(pdf, rezim);
      fs.writeFileSync(path.join(dir, `${nazev}.txt`), text);
      return { soubor: `${nazev}.txt`, pdftotext: rezim, url, sha256: crypto.createHash('sha256').update(pdf).digest('hex'), bajtu: pdf.length, stran, znaku: text.length };
    });
    soubory.sort((a, b) => a.soubor.localeCompare(b.soubor));
    manifest.zdroje[id] = { kod: zdroj.kod, stranky: zdroj.stranky, stazeno: new Date().toISOString().slice(0, 10), soubory };
    console.log(`${id}: ${soubory.length} PDF, ${soubory.reduce((s, x) => s + (x.stran || 0), 0)} stran → ${path.relative(process.cwd(), dir)}`);
  }
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 1)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
