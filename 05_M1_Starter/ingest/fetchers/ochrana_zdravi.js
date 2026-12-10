// Ochrana veřejného zdraví — fetcher dat hygienické služby a navazujících registrů.
//
// Zdroje (všechny veřejné, bez klíčů):
//   1. Geoportál MZd (ArcGIS REST, https://geoportal.mzcr.cz/server/rest/services)
//      — data za veřejnými mapami MZd, která jinak nikde jako soubor nejsou:
//        • KoupaciVody_View: 311 koupacích míst + historie hodnocení jakosti od 2004
//        • ARI_View / ILI_View: týdenní nemocnost akutními respiračními infekcemi
//          a chřipce podobnými onemocněními po krajích od 2001 (5 věkových skupin)
//        • SHM2022/Obce_Pocty_zasazenych_osob_zarizeni: strategické hlukové mapy
//          2022 — počty obyvatel, školských a zdravotnických zařízení v pásmech hluku
//   2. ÚZIS ISIN otevřená data (NR-27-01): hlášené infekční nemoci po krajích,
//      měsících, diagnózách MKN-10, věku a pohlaví od 2018 (~30 MB CSV, streamujeme)
//   3. NZIP datové souhrny (XLSX): Registr kategorizace prací (NR-32-01)
//      a Národní registr nemocí z povolání (NR-20-01)
//   4. ČSÚ otevřená data ZPR10 / ZPR14: obyvatelé zásobovaní z vodovodů,
//      napojení na kanalizaci a ČOV po krajích
//
// Výstup: ingest/cache/ochrana_zdravi_raw.json (agregáty, ne surová data).
// Výpočet indikátorů dělá ingest/build_ochrana_zdravi.js.
//
// Spuštění: npm run data:ochrana-zdravi   (fetch + build)
//           node ingest/fetchers/ochrana_zdravi.js   (jen fetch)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { fetchWithRetry } from '../lib/http.js';
import { writeCache } from '../lib/cache.js';
import { parseCsv } from '../lib/csv.js';
import { readSheet } from '../lib/xlsx.js';
import { CONFIG } from '../config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const SOURCES = {
  geoportal: 'https://geoportal.mzcr.cz/server/rest/services',
  koupaci_lokality: 'VerejneAplikace/KoupaciVody_View/MapServer/0',
  koupaci_hodnoceni: 'VerejneAplikace/KoupaciVody_View/MapServer/1',
  ari_kraje: 'VerejneAplikace/ARI_View/MapServer/1',
  ari_cr: 'VerejneAplikace/ARI_View/MapServer/2',
  ili_kraje: 'VerejneAplikace/ILI_View/MapServer/1',
  ili_cr: 'VerejneAplikace/ILI_View/MapServer/2',
  // SHM 2022, ukazatel Ln (noc 22–6 h): 10 = aglomerace (všechny zdroje),
  // 16 = hlavní železnice mimo aglomerace, 17 = hlavní silnice mimo aglomerace.
  // Ukazatel Ldvn (celodenní): 1, 7, 8 obdobně.
  hluk: {
    ln_aglomerace: 'SHM2022/Obce_Pocty_zasazenych_osob_zarizeni/MapServer/10',
    ln_zeleznice: 'SHM2022/Obce_Pocty_zasazenych_osob_zarizeni/MapServer/16',
    ln_silnice: 'SHM2022/Obce_Pocty_zasazenych_osob_zarizeni/MapServer/17',
    ldvn_aglomerace: 'SHM2022/Obce_Pocty_zasazenych_osob_zarizeni/MapServer/1',
    ldvn_zeleznice: 'SHM2022/Obce_Pocty_zasazenych_osob_zarizeni/MapServer/7',
    ldvn_silnice: 'SHM2022/Obce_Pocty_zasazenych_osob_zarizeni/MapServer/8',
  },
  isin_csv: 'https://datanzis.uzis.gov.cz/data/NR-27-ISIN/NR-27-01/Otevrena-data-NR-27-01-infekcni-nemoci.csv',
  isin_page: 'https://www.nzip.cz/data/2621-infekcni-nemoci-otevrena-data',
  kapr_page: 'https://www.nzip.cz/data/2666-kategorizace-praci-datovy-souhrn',
  nrnp_page: 'https://www.nzip.cz/data/2110-nemoci-povolani-datovy-souhrn',
  csu_vodovody: 'https://data.csu.gov.cz/opendata/sady/ZPR10/distribuce/csv',
  csu_kanalizace: 'https://data.csu.gov.cz/opendata/sady/ZPR14/distribuce/csv',
};

// Diagnózy z ISIN, které sledujeme (MKN-10, třímístné kódy, jak je ISIN publikuje).
export const ISIN_DIAG = {
  A37: 'Dávivý kašel',
  B05: 'Spalničky',
  B15: 'Akutní hepatitida A',
  A02: 'Salmonelóza',
  A04: 'Kampylobakterióza a jiné bakteriální střevní infekce',
  A32: 'Listerióza',
  A39: 'Meningokokové infekce',
  A48: 'Jiné bakteriální nemoci vč. legionelózy',
  A84: 'Klíšťová encefalitida',
  A69: 'Lymeská borelióza a jiné spirochetové infekce',
  B01: 'Plané neštovice',
  J10: 'Chřipka (laboratorně potvrzená)',
  A56: 'Chlamydiové infekce přenášené pohlavním stykem',
  B26: 'Příušnice',
};

export const KRAJE = {
  CZ010: 'Praha', CZ020: 'Středočeský', CZ031: 'Jihočeský', CZ032: 'Plzeňský',
  CZ041: 'Karlovarský', CZ042: 'Ústecký', CZ051: 'Liberecký', CZ052: 'Královéhradecký',
  CZ053: 'Pardubický', CZ063: 'Vysočina', CZ064: 'Jihomoravský', CZ071: 'Olomoucký',
  CZ072: 'Zlínský', CZ080: 'Moravskoslezský',
};

/**
 * Převede název kraje v libovolném tvaru („Olomoucký kraj", „Hlavní město Praha",
 * „Kraj Vysočina", „Olomoucký") na kód NUTS3. Vrací null, když nepozná.
 */
export function krajKod(name) {
  if (!name) return null;
  const s = String(name).trim();
  if (/^CZ0\d\d$/.test(s)) return s;
  const n = s.toLowerCase().replace(/\s+kraj$/, '').replace(/^kraj\s+/, '').replace(/^hl\.\s*(m\.|město)\s*|^hlavní město\s+/, '').trim();
  for (const [code, label] of Object.entries(KRAJE)) {
    if (label.toLowerCase() === n) return code;
  }
  return null;
}

/** Datum „9. 7. 2023" → „2023-07-09"; ArcGIS epoch ms → ISO datum. */
export function parseDatum(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return new Date(v).toISOString().slice(0, 10);
  const m = String(v).match(/^\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/**
 * Stáhne všechny záznamy vrstvy ArcGIS MapServer po stránkách.
 * Servery vrací max. maxRecordCount (zde 1000) a příznak exceededTransferLimit.
 * @returns {Promise<Array<object>>} pole atributů (+ x/y, když withGeometry)
 */
export async function arcgisQueryAll(layerPath, { fetchImpl, pageSize = 1000, withGeometry = false, outFields = '*', maxPages = 500 } = {}) {
  const base = layerPath.startsWith('http') ? layerPath : `${SOURCES.geoportal}/${layerPath}`;
  const out = [];
  let offset = 0;
  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({
      where: '1=1', outFields, f: 'json',
      resultOffset: String(offset), resultRecordCount: String(pageSize),
      orderByFields: 'OBJECTID',
      returnGeometry: withGeometry ? 'true' : 'false',
      ...(withGeometry ? { outSR: '4326' } : {}),
    });
    const data = await fetchWithRetry(`${base}/query?${params}`, { fetchImpl, timeoutMs: 90_000 });
    if (data?.error) throw new Error(`ArcGIS ${layerPath}: ${data.error.message ?? JSON.stringify(data.error)}`);
    const feats = data?.features ?? [];
    for (const f of feats) {
      const row = { ...f.attributes };
      if (withGeometry && f.geometry) { row.x = f.geometry.x; row.y = f.geometry.y; }
      out.push(row);
    }
    if (!feats.length || !data.exceededTransferLimit) return out;
    offset += feats.length;
  }
  throw new Error(`ArcGIS ${layerPath}: překročen limit ${maxPages} stránek`);
}

/** Rozdělí řádek CSV s uvozovkami (RFC 4180 bez víceřádkových polí). */
export function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/**
 * Agreguje řádky ISIN (async iterable řádků textu) do:
 *   kraje[diag][kraj][rok] = počet
 *   mesice[diag]['rrrr-mm'] = počet (ČR)
 *   vek[diag][rok][vek_nazev] = počet (ČR)
 *   celkem[rok] = počet všech hlášení
 *   ews[diag][rok] = z toho počet hlášení z automatizovaného kanálu EWS (sloupec EWS;
 *                    podmnožina pocet_pripadu, v datech nenulová od roku 2025)
 */
export async function aggregateIsin(lines, diagSet = new Set(Object.keys(ISIN_DIAG))) {
  let header = null;
  const agg = { kraje: {}, mesice: {}, vek: {}, celkem: {}, ews: {}, diag_nazvy: {}, rows: 0 };
  for await (const raw of lines) {
    const line = raw.replace(/^﻿/, '');
    if (!line.trim()) continue;
    const cells = splitCsvLine(line);
    if (!header) { header = Object.fromEntries(cells.map((c, i) => [c.trim(), i])); continue; }
    const rok = cells[header.rok];
    const n = Number(cells[header.pocet_pripadu]) || 0;
    agg.rows++;
    agg.celkem[rok] = (agg.celkem[rok] ?? 0) + n;
    const d = cells[header.diagnoza];
    if (!diagSet.has(d)) continue;
    agg.diag_nazvy[d] ??= cells[header.diagnoza_nazev];
    const kraj = cells[header.kraj_kod];
    const mes = String(cells[header.mesic]).padStart(2, '0');
    const vek = cells[header.vek_nazev];
    ((agg.kraje[d] ??= {})[kraj] ??= {})[rok] = (agg.kraje[d][kraj][rok] ?? 0) + n;
    (agg.mesice[d] ??= {})[`${rok}-${mes}`] = (agg.mesice[d][`${rok}-${mes}`] ?? 0) + n;
    ((agg.vek[d] ??= {})[rok] ??= {})[vek] = (agg.vek[d][rok][vek] ?? 0) + n;
    if (header.EWS != null) (agg.ews[d] ??= {})[rok] = (agg.ews[d][rok] ?? 0) + (Number(cells[header.EWS]) || 0);
  }
  return agg;
}

async function fetchIsin({ fetchImpl = globalThis.fetch } = {}) {
  const res = await fetchImpl(SOURCES.isin_csv, { headers: { 'User-Agent': CONFIG.uzis.user_agent } });
  if (!res.ok) throw new Error(`ISIN HTTP ${res.status}`);
  const rl = readline.createInterface({ input: Readable.fromWeb(res.body), crlfDelay: Infinity });
  return aggregateIsin(rl);
}

async function downloadToTmp(url, { fetchImpl } = {}) {
  const buf = await fetchWithRetry(url, { fetchImpl, parse: 'buffer', timeoutMs: 120_000 });
  const file = path.join(os.tmpdir(), `hspa-oz-${path.basename(new URL(url).pathname)}`);
  fs.writeFileSync(file, Buffer.from(buf));
  return file;
}

/** Najde na detailní stránce NZIP odkaz na XLSX datového souhrnu (jméno se mění s verzí). */
export async function discoverXlsx(pageUrl, { fetchImpl } = {}) {
  const html = await fetchWithRetry(pageUrl, { fetchImpl, parse: 'text' });
  const m = html.match(/https:\/\/www\.nzip\.cz\/data\/[^"'\s<>]+\.xlsx/i)
    ?? html.match(/\/data\/[a-z0-9-]+\/datove-souhrny\/[^"'\s<>]+\.xlsx/i);
  if (!m) throw new Error(`XLSX nenalezeno na ${pageUrl}`);
  return m[0].startsWith('http') ? m[0] : `https://www.nzip.cz${m[0]}`;
}

/**
 * KAPR, list „Vývoj": faktor → kategorie (2R/3/4/celkem) → [{year,value}].
 * Řádek s názvem faktoru nese celkový průměrný počet exponovaných osob.
 */
export function parseKaprVyvoj(rows) {
  const hi = rows.findIndex(r => r.filter(c => typeof c === 'number' && c > 2000 && c < 2100).length >= 3);
  if (hi < 0) throw new Error('KAPR: nenalezen řádek s roky');
  const years = rows[hi].map(c => (typeof c === 'number' && c > 2000 && c < 2100 ? c : null));
  // List má tři bloky pod sebou (celkem, muži, ženy), každý uvozený řádkem
  // „Rizikový faktor - kategorie rizika | Průměrný počet exponovaných osob - <blok>“.
  // Faktory bereme jen z bloku „celkem“; souhrnné řádky „Celkový počet osob - muži/ženy“
  // mají jedinečný název, ty se berou z každého bloku.
  const out = {};
  let factor = null;
  let blok = 'celkem';
  for (const r of rows.slice(hi + 1)) {
    const label = r[0];
    if (label == null) continue;
    const hdr = String(r[1] ?? '').match(/exponovaných osob\s*-\s*(celkem|muži|ženy)/i);
    if (hdr) { blok = hdr[1].toLowerCase(); factor = null; continue; }
    if (blok !== 'celkem' && !String(label).startsWith('Celkový počet osob')) continue;
    const vals = years.map((y, i) => (y && typeof r[i] === 'number' ? { year: y, value: r[i] } : null)).filter(Boolean);
    const key = String(label).trim();
    if (['2R', '3', '4'].includes(key)) {
      if (factor && vals.length) out[factor][key] = vals;
    } else if (vals.length) {
      factor = key;
      out[factor] = { celkem: vals };
    }
  }
  return out;
}

/** KAPR, list „NACE_2025": sekce NACE (písmeno) → faktor → celkem osob. */
export function parseKaprNace(rows) {
  const fi = rows.findIndex(r => r.includes('Prach'));
  const si = fi + 1;
  if (fi < 0) throw new Error('KAPR NACE: nenalezena hlavička faktorů');
  const factorAt = {};
  let cur = null;
  rows[fi].forEach((c, i) => { if (i >= 2 && c) cur = String(c).trim(); if (i >= 2 && String(rows[si][i]).trim() === 'celkem') factorAt[i] = cur; });
  const out = {};
  for (const r of rows.slice(si + 1)) {
    const code = r[0] == null ? '' : String(r[0]).trim();
    if (!/^[A-U]$/.test(code)) continue;
    out[code] = { nazev: String(r[1]).trim(), faktory: {} };
    for (const [i, f] of Object.entries(factorAt)) if (typeof r[i] === 'number') out[code].faktory[f] = r[i];
  }
  return out;
}

/**
 * NRNP, list „Přehled NzP": tři bloky let (absolutně, % zastoupení, na 100 tis.
 * pojištěnců). Vrací {abs:{label:[{year,value}]}, per100k:{...}} pro řádky
 * celkem, kapitoly I–VI a kraje vzniku (celkem i kapitola V).
 */
export function parseNrnp(rows) {
  const yr = rows[1].map(c => { const m = String(c ?? '').match(/^(\d{4})/); return m ? Number(m[1]) : null; });
  const blocks = [];
  let curBlock = null;
  yr.forEach((y, i) => {
    if (y == null) return;
    if (!curBlock || y <= curBlock.lastYear) { curBlock = { cols: [] }; blocks.push(curBlock); }
    curBlock.cols.push([i, y]);
    curBlock.lastYear = y;
  });
  if (blocks.length < 3) throw new Error(`NRNP: čekány 3 bloky let, nalezeno ${blocks.length}`);
  const [absB, , perB] = blocks;
  const series = (r, b) => b.cols.map(([i, y]) => (typeof r[i] === 'number' ? { year: y, value: r[i] } : null)).filter(Boolean);
  const out = { abs: {}, per100k: {} };
  let section = '';
  for (const r of rows.slice(2)) {
    const a = r[0] == null ? null : String(r[0]).trim();
    const b = r[1] == null ? null : String(r[1]).trim();
    if (a && !b) { section = a; }
    let key = null;
    if (a === 'Počet případů NzP celkem') key = 'celkem';
    else if (a && b && /^Počet případů NzP dle položek/.test(a)) { section = 'kapitoly'; key = `kap:${b.split('.')[0]}`; }
    // Kapitola = „V. NzP …"; podpoložka „V.1 – …" (číslo hned za tečkou) se přeskočí.
    else if (!a && b && section === 'kapitoly' && /^[IVX]+\.\s/.test(b)) key = `kap:${b.split('.')[0]}`;
    else if (a && b && /^Kraj vzniku NzP$/.test(a)) { section = 'kraj'; key = `kraj:${krajKod(b)}`; }
    else if (a && b && /^Kraj vzniku NzP - V\./.test(a)) { section = 'krajV'; key = `krajV:${krajKod(b)}`; }
    else if (a && b && /^Kraj vzniku NzP - /.test(a)) { section = 'krajX'; }
    else if (!a && b && section === 'kraj') key = `kraj:${krajKod(b)}`;
    else if (!a && b && section === 'krajV') key = `krajV:${krajKod(b)}`;
    else if (a && a !== 'Pohlaví' && !b && section !== 'kapitoly') section = a;
    if (a && /^Počet případů NzP dle kapitol/.test(a)) section = 'pohlaviKap';
    if (!key || key.endsWith(':null')) continue;
    out.abs[key] = series(r, absB);
    out.per100k[key] = series(r, perB);
  }
  return out;
}

/** ČSÚ ZPR10/ZPR14 CSV → {ukazatel: {kodUzemi: {rok: hodnota}}} */
export function parseCsuZpr(text) {
  const rows = parseCsv(text.replace(/^﻿/, ''));
  const out = {};
  for (const r of rows) {
    const u = r.Ukazatel;
    const code = r.Uz02 === 'CZ' ? 'CZ' : krajKod(r['Území']);
    if (!u || !code) continue;
    ((out[u] ??= {})[code] ??= {})[r.Roky ?? r.CasR] = Number(r.Hodnota);
  }
  return out;
}

async function step(name, fn, errors) {
  try {
    const t = Date.now();
    const v = await fn();
    console.log(`[ochrana-zdravi] OK   ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
    return v;
  } catch (err) {
    console.warn(`[ochrana-zdravi] FAIL ${name}: ${err.message}`);
    errors.push({ step: name, error: err.message });
    return null;
  }
}

export async function fetchOchranaZdravi(opts = {}) {
  const { fetchImpl } = opts;
  const errors = [];
  const q = (p, o = {}) => arcgisQueryAll(p, { fetchImpl, ...o });

  const koupaci = await step('Geoportál MZd: koupací vody', async () => {
    const lokality = await q(SOURCES.koupaci_lokality, { withGeometry: true });
    const hodnoceni = (await q(SOURCES.koupaci_hodnoceni))
      .filter(r => r.bathingPlaceId != null && r.date)
      .map(r => ({ id: r.bathingPlaceId, datum: parseDatum(r.date), vysledek: r.result }));
    return {
      lokality: lokality.map(l => ({
        id: l.id, nazev: l.title, typ: l.type, kraj: krajKod(l.province) ?? l.province, okres: l.district,
        provozovatel: l.operatorTitle || null, x: l.x, y: l.y,
        posledni_datum: parseDatum(l.lastEvaluationDate), posledni_vysledek: l.lastEvaluationResult,
      })),
      hodnoceni,
    };
  }, errors);

  const resp = await step('Geoportál MZd: ARI a ILI', async () => {
    const pick = r => ({
      kraj: r.KODNUTS ?? 'CZ', od: parseDatum(r.DateFrom), do: parseDatum(r.DateTo),
      tyden: r.WeekNumber, sezona: r.Season, na100k: r.RELATIVE_INFECTION_RATE,
      vek: [0, 1, 2, 3, 4].map(i => r[`AGE_GROUP_${i}`] ?? null),
    });
    const [ariK, ariC, iliK, iliC] = await Promise.all([
      q(SOURCES.ari_kraje), q(SOURCES.ari_cr), q(SOURCES.ili_kraje), q(SOURCES.ili_cr),
    ]);
    return { ari: [...ariC, ...ariK].map(pick), ili: [...iliC, ...iliK].map(pick) };
  }, errors);

  const hluk = await step('Geoportál MZd: hlukové mapy 2022', async () => {
    const out = {};
    for (const [k, p] of Object.entries(SOURCES.hluk)) {
      out[k] = (await q(p)).map(r => {
        // Kraj obce je ve sloupci Kraj. Sloupec Misto je u aglomerací název aglomerace
        // („Praha“ i pro 40 středočeských obcí kolem ní), u silnic kód kraje, u železnic
        // číslo trati; použije se jen jako záloha.
        const kraj = krajKod(r.Kraj) ?? krajKod(r.Misto);
        const pick = Object.fromEntries(Object.entries(r).filter(([key]) => /^(PO|SZ|ZZ|StB)[nd]_/.test(key)));
        return { obec: r.Nazev, kod: r.Kod, kraj, obyvatel_obce: r.Pocet_obyvatel_obce, ...pick };
      });
    }
    return out;
  }, errors);

  const isin = await step('ÚZIS ISIN otevřená data', () => fetchIsin({ fetchImpl }), errors);

  const kapr = await step('NZIP: kategorizace prací (KAPR)', async () => {
    const url = await discoverXlsx(SOURCES.kapr_page, { fetchImpl });
    const file = await downloadToTmp(url, { fetchImpl });
    return { url, vyvoj: parseKaprVyvoj(readSheet(file, 'Vývoj')), nace: parseKaprNace(readSheet(file, 'NACE_2025')) };
  }, errors);

  const nrnp = await step('NZIP: nemoci z povolání (NRNP)', async () => {
    const url = await discoverXlsx(SOURCES.nrnp_page, { fetchImpl });
    const file = await downloadToTmp(url, { fetchImpl });
    return { url, ...parseNrnp(readSheet(file, 'Přehled NzP')) };
  }, errors);

  const voda = await step('ČSÚ: vodovody a kanalizace', async () => {
    const [v, k] = await Promise.all([
      fetchWithRetry(SOURCES.csu_vodovody, { fetchImpl, parse: 'text', timeoutMs: 60_000 }),
      fetchWithRetry(SOURCES.csu_kanalizace, { fetchImpl, parse: 'text', timeoutMs: 60_000 }),
    ]);
    return { vodovody: parseCsuZpr(v), kanalizace: parseCsuZpr(k) };
  }, errors);

  const result = {
    fetched_at: new Date().toISOString(),
    sources: SOURCES,
    errors,
    koupaci, resp, hluk, isin, kapr, nrnp, voda,
  };
  writeCache('ochrana_zdravi_raw.json', result);
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  fetchOchranaZdravi().then(r => {
    console.log(`[ochrana-zdravi] hotovo, chyb: ${r.errors.length}`);
    if (r.errors.length === 7) process.exit(1);
  }).catch(err => { console.error(err); process.exit(1); });
}
