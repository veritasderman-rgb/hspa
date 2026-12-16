// NZIP / ÚZIS open-data fetcher (data.mzcr.cz, distribuované přes katalog NZIP).
//
// Kontext (viz docs/traps.md): národní katalog data.gov.cz CKAN API je mrtvé,
// ale NZIP „Datové zpravodajství" (nzip.cz/modul/datove-zpravodajstvi) je živý
// rozcestník — každá detailní stránka /data/{id}-{slug} odkazuje na stabilní
// CSV distribuci na data.mzcr.cz:
//   https://data.mzcr.cz/data/distribuce/{distId}/{soubor}.csv
//   + schéma:  https://data.mzcr.cz/data/schemata/{distId}/{soubor}.csv-metadata.json
//
// Distribuční ID nelze odvodit z kódu sady. Přednostně proto mapping nese pevnou
// URL (`csv_url`, nebo `dist_id` + `file` na data.mzcr.cz — adresář
// https://data.mzcr.cz/data/distribuce/ je veřejně listovatelný); teprve když
// chybí, discoverCsvUrl() ho dohledá scrapingem detailní stránky NZIP
// (analogicky discoverLekarnyUrl v sukl.js). www.nzip.cz bývá z některých
// prostředí nedosažitelný, pevná URL proto funguje lokálně i v CI.
//
// Filtry řádků: `filter_col`/`filter_value` nebo `filters: [{col, value|values|prefix}]`.
// Přepočet na obyvatele: `population: { eurostat_url, year_offset, scale }`
// (jmenovatel z Eurostat JSON-stat, např. demo_pjan; viz applyPopulationDenominator).
//
// Agregační režimy (mapping ingest/mapping/nzip_opendata_codes.json):
//   - "microdata_ratio": mikrodata 1 řádek = 1 osoba/případ; podíl řádků,
//        kde flag_col === flag_value, group by rok → procento. (Stream parser,
//        soubory bývají 100–300 MB.)
//   - "aggregate_ratio": agregát s čitatelem a jmenovatelem ve sloupcích;
//        suma num_col / suma denom_col za rok → procento.
//   - "aggregate_sum": agregát; suma value_col za rok (+ volitelný filtr).
//
// Pro velké soubory NEukládáme celé CSV do cache (jako jiné fetchery), jen
// vypočtený výsledek { trend:[{year,value}], cz:{value,year}, source }.

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Readable, pipeline } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { fetchWithRetry } from '../lib/http.js';
import { writeCache } from '../lib/cache.js';
import { parseJsonStat, extractYear } from '../lib/jsonstat.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const NZIP_DETAIL = 'https://www.nzip.cz/data';

export function loadNzipMapping() {
  const file = path.join(ROOT, 'ingest', 'mapping', 'nzip_opendata_codes.json');
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, 'utf8')).indicators ?? {};
}

/**
 * Z detailní stránky NZIP /data/{id}-{slug} vytáhne první CSV distribuci
 * na data.mzcr.cz. Vrací { csvUrl, metaUrl } nebo vyhodí chybu.
 * @param {number|string} nzipId  — číselné ID datové sady v NZIP katalogu
 * @param {string} [slug]         — slug (volitelný; URL funguje i bez něj přes redirect)
 */
export async function discoverCsvUrl(nzipId, slug = '', opts = {}) {
  const { fetchImpl } = opts;
  const url = `${NZIP_DETAIL}/${nzipId}${slug ? '-' + slug : ''}`;
  const html = await fetchWithRetry(url, { fetchImpl, parse: 'text' });
  // ÚZIS distribuuje otevřená data na DVOU hostech:
  //   - data.mzcr.cz/data/distribuce/{distId}/{soubor}.csv (+ /schemata/ pro metadata)
  //   - datanzis.uzis.gov.cz/data/{registr}/{kod}/{soubor}.csv (+ .csv-metadata.json vedle)
  // Zkusíme oba; metadata URL se liší podle hostu.
  const mz = html.match(/https:\/\/data\.mzcr\.cz\/data\/distribuce\/(\d+)\/([^"'\s]+\.csv)/i);
  if (mz) {
    return {
      csvUrl: mz[0],
      metaUrl: `https://data.mzcr.cz/data/schemata/${mz[1]}/${mz[2]}-metadata.json`,
      distId: Number(mz[1]),
    };
  }
  const nz = html.match(/https:\/\/datanzis\.uzis\.gov\.cz\/data\/[^"'\s]+\.csv/i);
  if (nz) {
    return { csvUrl: nz[0], metaUrl: `${nz[0]}-metadata.json`, distId: null };
  }
  throw new Error(`NZIP ${nzipId}: CSV distribuce nenalezena na ${url}`);
}

/** Najde index sloupce v hlavičce CSV (case-insensitive, trim). */
function colIndex(header, name) {
  const target = String(name).trim().toLowerCase();
  return header.findIndex(h => h.trim().toLowerCase() === target);
}

/**
 * Streamovaně agreguje CSV podle režimu mappingu.
 * @returns {{ trend:{year:number,value:number}[], cz:{value:number,year:number} }}
 */
export async function aggregateCsvStream(csvUrl, mapping, opts = {}) {
  const { fetchImpl = globalThis.fetch } = opts;
  const res = await fetchImpl(csvUrl, { headers: { 'User-Agent': 'ZdraveCesko-HSPA/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${csvUrl}`);

  // res.body je WHATWG ReadableStream (undici fetch) → převedeme na Node Readable.
  // V testech přichází rovnou Node Readable (má .on) → použijeme přímo.
  const rawStream = typeof res.body?.on === 'function' ? res.body : Readable.fromWeb(res.body);
  // Distribuce .csv.gz (např. NR-04-22, NR-10-13) se rozbalují za běhu;
  // `gzip: true|false` v mappingu přebije odhad podle přípony.
  const gz = mapping.gzip ?? /\.gz($|\?)/i.test(csvUrl);
  // pipeline() (ne .pipe()): výpadek stahování uprostřed souboru se propíše do
  // rozbalovaného proudu a skončí v catch volajícího místo neodchycené chyby.
  const nodeStream = gz ? pipeline(rawStream, createGunzip(), () => {}) : rawStream;
  const rl = readline.createInterface({ input: nodeStream, crlfDelay: Infinity });
  const delim = mapping.delimiter ?? ',';
  let header = null;
  let idx = {};
  let rowFilters = [];
  // rok -> { num, denom }
  const byYear = {};
  // coverage režim (2letý interval per osoba): rok -> Set(id osob s prohlídkou),
  // rok -> Set(id přítomných osob). Po dočtení složíme okno.
  const had = {};
  const present = {};
  const yearCol = mapping.year_col ?? 'rok';
  const mode = mapping.mode;
  const minAge = mapping.min_age != null ? Number(mapping.min_age) : null;
  const window = mapping.coverage_window ?? 2;

  for await (const line of rl) {
    if (!line) continue;
    const parts = splitCsvLine(line, delim);
    if (!header) {
      header = parts;
      idx = {
        year: colIndex(header, yearCol),
        flag: mapping.flag_col ? colIndex(header, mapping.flag_col) : -1,
        num: mapping.num_col ? colIndex(header, mapping.num_col) : -1,
        denom: mapping.denom_col ? colIndex(header, mapping.denom_col) : -1,
        value: mapping.value_col ? colIndex(header, mapping.value_col) : -1,
        id: mapping.id_col ? colIndex(header, mapping.id_col) : -1,
        age: mapping.age_col ? colIndex(header, mapping.age_col) : -1,
      };
      rowFilters = buildRowFilters(header, mapping);
      continue;
    }
    const y = parseInt(parts[idx.year], 10);
    if (!Number.isFinite(y) || y < 1990 || y > 2100) continue;
    if (rowFilters.length && !rowFilters.every(f => f(parts))) continue;
    if (minAge != null && idx.age >= 0) {
      const age = parseInt(parts[idx.age], 10);
      if (!Number.isFinite(age) || age < minAge) continue;
    }
    if (mode === 'microdata_coverage') {
      const pid = parts[idx.id];
      (present[y] ??= new Set()).add(pid);
      if (String(parts[idx.flag]).trim() === String(mapping.flag_value).trim()) {
        (had[y] ??= new Set()).add(pid);
      }
      continue;
    }
    const b = byYear[y] ??= { num: 0, denom: 0 };
    if (mode === 'microdata_ratio') {
      b.denom += 1;
      if (String(parts[idx.flag]).trim() === String(mapping.flag_value).trim()) b.num += 1;
    } else if (mode === 'aggregate_ratio') {
      b.num += toNum(parts[idx.num]);
      b.denom += toNum(parts[idx.denom]);
    } else if (mode === 'aggregate_sum') {
      b.num += toNum(parts[idx.value]);
      b.denom = 1;
    }
  }

  // microdata_coverage: pokrytí roku Y = osoba měla prohlídku v Y..Y-(window-1).
  if (mode === 'microdata_coverage') {
    const ys = Object.keys(present).map(Number).sort((a, b) => a - b);
    if (!ys.length) throw new Error('NZIP coverage: žádná data');
    const trendYears = mapping.trend_years ?? 6;
    const trend = [];
    for (const y of ys) {
      const denom = present[y];
      if (!denom?.size) continue;
      let covered = 0;
      for (const pid of denom) {
        let ok = false;
        for (let w = 0; w < window; w++) { if (had[y - w]?.has(pid)) { ok = true; break; } }
        if (ok) covered++;
      }
      trend.push({ year: y, value: round((covered / denom.size) * 100, mapping.decimals ?? 1) });
    }
    const slice = trend.slice(-trendYears);
    return { trend: slice, cz: { value: slice[slice.length - 1].value, year: slice[slice.length - 1].year } };
  }

  const years = Object.keys(byYear).map(Number).sort((a, b) => a - b);
  if (!years.length) throw new Error('NZIP agregace: žádná data');
  const scale = mapping.scale ?? (mode === 'aggregate_sum' ? 1 : 100);
  const compute = (b) => {
    // scale u aggregate_sum = násobek součtu (např. 0.001 → tisíce); default 1.
    if (mode === 'aggregate_sum') return round(b.num * scale, mapping.decimals ?? 0);
    return b.denom > 0 ? round((b.num / b.denom) * scale, mapping.decimals ?? 1) : null;
  };
  const trendYears = mapping.trend_years ?? 6;
  const trend = years.slice(-trendYears)
    .map(y => ({ year: y, value: compute(byYear[y]) }))
    .filter(p => p.value != null);
  const latest = trend[trend.length - 1];
  return { trend, cz: { value: latest.value, year: latest.year } };
}

function toNum(s) {
  const n = Number(String(s ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
function round(n, d) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}
// CSV splitter pro data.mzcr.cz: respektuje uvozovky (některé sady kvotují
// hlavičku i textová pole, např. "rok","CZ010", a textová pole obsahují
// oddělovač — psychiatrické indikátory MERRPS mají v `ukazatel` čárku:
// "Počet pacientů, kteří do 30 dní…"). "" uvnitř pole = escapovaná uvozovka.
// Hodnoty se ořezávají; BOM na začátku souboru se odstraní.
export function splitCsvLine(line, delim) {
  if (line.charCodeAt(0) === 0xFEFF) line = line.slice(1);
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else inQ = false;
      } else cur += ch;
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === delim) {
      out.push(cur.trim()); cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/**
 * Řádkové filtry mappingu. Kromě historického `filter_col`/`filter_value`
 * podporuje pole `filters: [{ col, value | values | prefix }]` (AND napříč
 * položkami). Porovnává se po trim(); `prefix` = hodnota začíná řetězcem.
 */
function buildRowFilters(header, mapping) {
  const specs = [];
  if (mapping.filter_col) specs.push({ col: mapping.filter_col, value: mapping.filter_value });
  for (const f of mapping.filters ?? []) specs.push(f);
  return specs.map(f => {
    const i = colIndex(header, f.col);
    if (i < 0) throw new Error(`NZIP filtr: sloupec ${f.col} v CSV není`);
    const values = f.values ? f.values.map(v => String(v).trim()) : null;
    return (parts) => {
      const v = String(parts[i] ?? '').trim();
      if (values) return values.includes(v);
      if (f.prefix != null) return v.startsWith(String(f.prefix));
      return v === String(f.value).trim();
    };
  });
}

/**
 * Přepočet součtu na obyvatele: čitatel = trend (aggregate_sum), jmenovatel
 * = populace z Eurostat JSON-stat (např. demo_pjan, součet přes vybrané věky).
 * `population`: { eurostat_url, year_offset = 0, scale = 1000, decimals = 1 }.
 * year_offset 1 = stav k 1. 1. následujícího roku (≈ konec sledovaného roku).
 * Roky bez jmenovatele se vypustí.
 */
export async function applyPopulationDenominator(trend, population, opts = {}) {
  const { fetchImpl } = opts;
  const json = await fetchWithRetry(population.eurostat_url, { fetchImpl, parse: 'json' });
  const obs = parseJsonStat(json);
  const popByYear = {};
  for (const o of obs) {
    const y = extractYear(o);
    if (Number.isFinite(y)) popByYear[y] = (popByYear[y] ?? 0) + o.value;
  }
  const off = population.year_offset ?? 0;
  const scale = population.scale ?? 1000;
  const out = trend
    .map(p => {
      const pop = popByYear[p.year + off];
      return pop > 0 ? { year: p.year, value: round((p.value / pop) * scale, population.decimals ?? 1) } : null;
    })
    .filter(Boolean);
  if (!out.length) throw new Error('NZIP population: žádný rok s jmenovatelem');
  const last = out[out.length - 1];
  return { trend: out, cz: { value: last.value, year: last.year } };
}

const MZCR_DIST = 'https://data.mzcr.cz/data/distribuce';

/**
 * URL CSV distribuce pro záznam mappingu. Pořadí:
 *   1. `csv_url` — pevná URL (přednostní cesta; funguje i tam, kde katalog
 *      www.nzip.cz není dosažitelný, a nezávisí na scrapingu SPA katalogu),
 *   2. `dist_id` + `file` — distribuce na data.mzcr.cz
 *      (https://data.mzcr.cz/data/distribuce/{dist_id}/{file}; adresář je
 *      veřejně listovatelný, ID se tak dá dohledat bez katalogu),
 *   3. fallback: discoverCsvUrl() ze stránky NZIP podle `nzip_id`.
 */
export async function resolveCsvUrl(mapping, opts = {}) {
  if (mapping.csv_url) return mapping.csv_url;
  if (mapping.dist_id != null && mapping.file) {
    return `${MZCR_DIST}/${mapping.dist_id}/${mapping.file}`;
  }
  if (mapping.nzip_id == null) {
    throw new Error('NZIP mapping: chybí csv_url, dist_id+file i nzip_id');
  }
  const { csvUrl } = await discoverCsvUrl(mapping.nzip_id, mapping.slug ?? '', opts);
  return csvUrl;
}

export async function fetchNzipIndicator(indicatorId, mapping, opts = {}) {
  const csvUrl = await resolveCsvUrl(mapping, opts);
  let { trend, cz } = await aggregateCsvStream(csvUrl, mapping, opts);
  if (mapping.population) {
    ({ trend, cz } = await applyPopulationDenominator(trend, mapping.population, opts));
  }
  const out = {
    cz, trend,
    source: {
      name: mapping.source_name ?? 'ÚZIS · NZIS (otevřená data NZIP)',
      url: mapping.source_url ?? (mapping.nzip_id != null ? `https://www.nzip.cz/data/${mapping.nzip_id}` : csvUrl),
      csv_url: csvUrl,
    },
    fetched_at: new Date().toISOString(),
  };
  writeCache(`nzip_${indicatorId}.json`, out);
  return out;
}

export async function fetchNzipOpendata(opts = {}) {
  const mapping = loadNzipMapping();
  const summary = { ok: [], failed: [], skipped: [] };
  // opts.only: pole id (cílený běh); opts.skipMicrodata: vynechá mikrodatové
  // režimy (stovky MB) — pro kvartální ingest, kde stačí malé agregáty.
  for (const [id, m] of Object.entries(mapping)) {
    if (opts.only?.length && !opts.only.includes(id)) continue;
    if (opts.skipMicrodata && String(m.mode).startsWith('microdata_')) {
      summary.skipped.push(id);
      continue;
    }
    try {
      const r = await fetchNzipIndicator(id, m, opts);
      summary.ok.push({ id, value: r.cz.value, year: r.cz.year });
      console.log(`  ✓ NZIP ${id}: ${r.cz.value} (${r.cz.year})`);
    } catch (err) {
      summary.failed.push({ id, error: err.message });
      console.error(`  FAIL NZIP ${id}: ${err.message}`);
    }
  }
  return summary;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // node ingest/fetchers/nzip_opendata.js [--only id1,id2] [--skip-microdata]
  const argv = process.argv.slice(2);
  const onlyArg = argv.find(a => a.startsWith('--only'));
  const only = onlyArg
    ? (onlyArg.includes('=') ? onlyArg.split('=')[1] : argv[argv.indexOf(onlyArg) + 1] ?? '').split(',').filter(Boolean)
    : null;
  fetchNzipOpendata({ only, skipMicrodata: argv.includes('--skip-microdata') }).then(s => {
    console.log(`NZIP open data: ${s.ok.length} ok, ${s.failed.length} failed`);
    if (s.failed.length) process.exitCode = 1;
  });
}
