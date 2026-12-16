// OECD · SDMX-JSON 2.0 fetcher (nový Data Explorer endpoint).
//
// Legacy OECD.Stat endpoint (stats.oecd.org/SDMX-JSON) byl OECD zrušen (HTTP 404).
// Tento fetcher používá nový veřejný SDMX 2.1 REST endpoint:
//   https://sdmx.oecd.org/public/rest/data/{agency},{dataflow},{version}/all
//     ?startPeriod=YYYY&format=jsondata&dimensionAtObservation=AllDimensions
//
// Formát odpovědi = SDMX-JSON 2.0 (data-message):
//   data.structures[0].dimensions.observation  → seznam dimenzí + jejich values
//   data.dataSets[0].observations              → klíč ":"-separovaných indexů → [hodnota,...]
//
// Pro každý indikátor v ingest/mapping/oecd_sdmx2_codes.json:
//   1. stáhne dataflow
//   2. vyfiltruje ČR (REF_AREA=CZE) podle zadaných dims → časová řada
//   3. spočítá OECD průměr za poslední rok ČR (země mimo agregáty) jako benchmark
//   4. uloží cache ingest/cache/oecd_sdmx2_{id}.json
//        { cz:{value,year}, trend:[{year,value}], benchmark:{oecd}, source:{...}, fetched_at }

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchWithRetry, fetchHttp2 } from '../lib/http.js';
import { writeCache } from '../lib/cache.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const SDMX_BASE = 'https://sdmx.oecd.org/public/rest/data';

// REF_AREA kódy, které nejsou jednotlivé země (agregáty) — vyloučit z OECD průměru.
const AGGREGATE_REF_AREAS = new Set([
  'OECD', 'OECD37', 'OECD38', 'OECD_AVG', 'OAVG', 'WXOECD', 'EU', 'EU27_2020', 'EU28', 'G7', 'G20',
]);

// 38 členských zemí OECD (stav 2026). Některé dataflows obsahují i partnerské
// a kandidátské země (BGR, ROU, HRV, PER, BRA…) — ty do „OECD průměru" nepatří.
const OECD_MEMBERS = new Set([
  'AUS', 'AUT', 'BEL', 'CAN', 'CHL', 'COL', 'CRI', 'CZE', 'DNK', 'EST',
  'FIN', 'FRA', 'DEU', 'GRC', 'HUN', 'ISL', 'IRL', 'ISR', 'ITA', 'JPN',
  'KOR', 'LVA', 'LTU', 'LUX', 'MEX', 'NLD', 'NZL', 'NOR', 'POL', 'PRT',
  'SVK', 'SVN', 'ESP', 'SWE', 'CHE', 'TUR', 'GBR', 'USA',
]);

function roundMean(v) {
  const f = Math.abs(v) < 10 ? 100 : 10;
  return Math.round(v * f) / f;
}

export function loadOecdSdmx2Mapping() {
  const file = path.join(ROOT, 'ingest', 'mapping', 'oecd_sdmx2_codes.json');
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, 'utf8')).indicators ?? {};
}

export function buildOecdSdmx2Url(mapping, { startPeriod = 2015 } = {}) {
  const agency = mapping.agency ?? 'OECD.ELS.HD';
  const version = mapping.version ?? '1.0';
  // mapping.key = SDMX key-path filtr (tečkami oddělené pozice dimenzí, prázdná
  // pozice = všechny členy). Nutné pro obří dataflows (DSD_SHA), kde /all
  // vrací stovky MB — key zúží odpověď na server side.
  const key = mapping.key ?? 'all';
  return `${SDMX_BASE}/${agency},${mapping.dataflow},${version}/${key}`
    + `?startPeriod=${startPeriod}&format=jsondata&dimensionAtObservation=AllDimensions`;
}

/**
 * Naparsuje SDMX-JSON 2.0 a vytáhne řadu pro jednu zemi + OECD průměr.
 * @param {object} json    SDMX-JSON 2.0 data-message
 * @param {object} opts    { dims, refArea='CZE', trendYears=6, scale, requireAll, yearFrom }
 *   dims = { DIM_ID: 'CODE' | ['CODE1','CODE2'], ... } pevné členy ostatních
 *   dimenzí (kromě REF_AREA, TIME_PERIOD). Pole = SOUČET přes uvedené členy
 *   (např. MODE_PROVISION: ['DAY','HBOUT'] → ambulantní podíl = day + outpatient).
 *   scale      = násobitel hodnot (např. 0,1: „na 1 000 živě narozených“ → % porodů;
 *                100: „na 1 000 obyvatel“ → „na 100 000“). Platí pro ČR, trend i průměr OECD.
 *   requireAll = u součtu přes pole členů vezme jen země a roky, kde jsou VŠECHNY členy
 *                (jinak by nekompletní země podhodnotila součet i průměr OECD).
 *   yearFrom   = 'interval_end': TIME_PERIOD ve tvaru „2023-01-01/P2Y“ (PaRIS) → rok konce
 *                intervalu (2024), ne začátku.
 * @returns {{ cz:{value,year}, trend:[{year,value}], benchmark:{oecd:number|undefined} }|null}
 */
/** TIME_PERIOD → rok. „2023“ → 2023; s yearFrom='interval_end' „2023-01-01/P2Y“ → 2024. */
export function parsePeriodYear(t, yearFrom) {
  if (yearFrom === 'interval_end') {
    const m = /^(\d{4})(?:-\d{2}-\d{2})?\/P(\d+)Y$/.exec(String(t));
    if (m) return Number(m[1]) + Number(m[2]) - 1;
  }
  return Number(t);
}

export function parseOecdSdmx2(json, { dims = {}, refArea = 'CZE', trendYears = 6, scale = 1, requireAll = false, yearFrom, round } = {}) {
  const data = json?.data;
  const struct = data?.structures?.[0] ?? data?.structure;
  const obsDims = struct?.dimensions?.observation;
  const observations = data?.dataSets?.[0]?.observations;
  if (!obsDims || !observations) return null;

  const ids = obsDims.map(d => d.id);
  const codes = {};
  for (const d of obsDims) codes[d.id] = d.values.map(v => v.id);
  const tIdx = ids.indexOf('TIME_PERIOD');
  const raIdx = ids.indexOf('REF_AREA');
  if (tIdx < 0 || raIdx < 0) return null;

  const matchesDims = (cur) => Object.entries(dims).every(([k, v]) =>
    Array.isArray(v) ? v.includes(cur[k]) : cur[k] === v);
  // Když některá dimenze vyjmenovává více členů (pole), hodnoty přes ně SČÍTÁME
  // (jeden ukazatel rozpadlý do více módů — např. day + outpatient).
  const sumMode = Object.values(dims).some(v => Array.isArray(v));
  // Kolik pozorování (kombinací členů) tvoří jeden úplný součet.
  const expected = Object.values(dims).reduce((n, v) => n * (Array.isArray(v) ? v.length : 1), 1);
  const counts = {};   // `${ra}|${year}` → počet nasčítaných pozorování
  const seenKeys = {}; // `${ra}|${year}` → počet pozorování bez součtu (detekce nejednoznačných filtrů)

  const czSeries = {};
  // mean za rok: rok → { refArea → value } (jen jednotlivé země)
  const byYearCountry = {};
  for (const [key, arr] of Object.entries(observations)) {
    const parts = key.split(':');
    const cur = {};
    for (let i = 0; i < ids.length; i++) cur[ids[i]] = codes[ids[i]][Number(parts[i])];
    if (!matchesDims(cur)) continue;
    const value = Array.isArray(arr) ? arr[0] : arr;
    if (value == null || !Number.isFinite(Number(value))) continue;
    const year = parsePeriodYear(cur.TIME_PERIOD, yearFrom);
    if (!Number.isFinite(year)) continue;
    const ra = cur.REF_AREA;
    const ck = `${ra}|${year}`;
    counts[ck] = (counts[ck] ?? 0) + 1;
    if (ra === refArea) czSeries[year] = sumMode ? (czSeries[year] ?? 0) + Number(value) : Number(value);
    if (!AGGREGATE_REF_AREAS.has(ra) && OECD_MEMBERS.has(ra)) {
      const byCountry = (byYearCountry[year] ??= {});
      byCountry[ra] = sumMode ? (byCountry[ra] ?? 0) + Number(value) : Number(value);
    }
  }

  // Nejednoznačný filtr: bez součtu smí na (země, rok) padnout jen jedno pozorování. Když ne,
  // dims nepinují všechny dimenze a „poslední přepsané“ číslo by bylo náhodné.
  if (!sumMode) {
    for (const [ck, n] of Object.entries(counts)) {
      if (n <= 1) continue;
      const [ra, y] = ck.split('|');
      if (ra === refArea) {
        throw new Error(`OECD SDMX2: filtr dims je nejednoznačný — ${n} pozorování pro ${ra} ${y}; zpřesni dims`);
      }
      delete byYearCountry[y]?.[ra];
    }
  }
  // Úplnost součtu: země/rok s neúplnou sadou členů vyřadit (ČR i průměr OECD).
  if (sumMode && requireAll) {
    for (const [ck, n] of Object.entries(counts)) {
      if (n === expected) continue;
      const [ra, y] = ck.split('|');
      if (ra === refArea) delete czSeries[y];
      delete byYearCountry[y]?.[ra];
    }
  }

  if (sumMode) {
    // Sečtené floaty zaokrouhlit (zabránit 98.69999… šumu v trendu).
    for (const y of Object.keys(czSeries)) czSeries[y] = Math.round(czSeries[y] * 100) / 100;
    for (const m of Object.values(byYearCountry)) {
      for (const ra of Object.keys(m)) m[ra] = Math.round(m[ra] * 100) / 100;
    }
  }

  if (scale !== 1) {
    // Měřítko (násobitel) — zaokrouhlit, aby 0,76 × 100 nedalo 76.00000000000001.
    const sc = v => Math.round(v * scale * 1e6) / 1e6;
    for (const y of Object.keys(czSeries)) czSeries[y] = sc(czSeries[y]);
    for (const m of Object.values(byYearCountry)) {
      for (const ra of Object.keys(m)) m[ra] = sc(m[ra]);
    }
  }

  if (Number.isInteger(round)) {
    // Volitelné zaokrouhlení české řady na `round` desetinných míst — drží přesnost,
    // ve které ukazatel publikujeme (např. 26,3 %, ne 26,25 %).
    const f = 10 ** round;
    for (const y of Object.keys(czSeries)) czSeries[y] = Math.round(czSeries[y] * f) / f;
  }

  const czYears = Object.keys(czSeries).map(Number).sort((a, b) => a - b);
  if (!czYears.length) return null;
  const latestYear = czYears[czYears.length - 1];

  const trend = czYears.slice(-trendYears).map(y => ({ year: y, value: czSeries[y] }));

  // OECD průměr za poslední rok ČR (přes všechny jednotlivé země, které ten rok reportují)
  let oecd;
  const yearVals = byYearCountry[latestYear];
  if (yearVals) {
    const vals = Object.values(yearVals);
    // pod 10 na dvě desetinná místa — 0,76 zaokrouhlené na 0,8 by obrátilo srovnání s ČR (0,76)
    if (vals.length >= 5) oecd = roundMean(vals.reduce((a, b) => a + b, 0) / vals.length);
  }

  return {
    cz: { value: czSeries[latestYear], year: latestYear },
    trend,
    benchmark: oecd != null ? { oecd } : {},
  };
}

export async function fetchOecdSdmx2Indicator(indicatorId, mapping, opts = {}) {
  const { fetchImpl } = opts;
  const url = buildOecdSdmx2Url(mapping, { startPeriod: mapping.start_period ?? 2015 });
  // OECD SDMX endpoint vrací 500 na Accept: application/json (content negotiation
  // koliduje s format=jsondata) — vynutíme Accept: */* a parsujeme JSON ručně.
  // Accept-Language je POVINNÁ: bez ní server odpoví HTTP 500 s tělem
  // "languageTag1" (interní chyba parsování jazykového tagu), a to deterministicky
  // pro všech 12 mapovaných dataflow. Právě tohle stálo za opakovanými pády
  // OECD fetche a tichým propadem indikátorů na origin: seed (issues #873, #889).
  // Větší datasety navíc přes HTTP/1.1 (undici) končí 500, přes HTTP/2 fungují
  // → na 5xx zkusíme HTTP/2 transport.
  const OECD_HEADERS = { Accept: '*/*', 'Accept-Language': 'en' };
  let res;
  try {
    res = await fetchWithRetry(url, { fetchImpl, headers: OECD_HEADERS });
  } catch (err) {
    if (!fetchImpl && err?.status >= 500) {
      res = await fetchHttp2(url, { timeoutMs: 180_000, headers: OECD_HEADERS });
    } else {
      throw err;
    }
  }
  const json = typeof res === 'string' ? JSON.parse(res) : res;
  const parsed = parseOecdSdmx2(json, {
    dims: mapping.dims ?? {},
    refArea: mapping.ref_area ?? 'CZE',
    trendYears: mapping.trend_years ?? 6,
    scale: mapping.scale ?? 1,
    round: mapping.round,
    requireAll: mapping.require_all === true,
    yearFrom: mapping.year_from,
  });
  if (!parsed) throw new Error(`OECD SDMX2: žádná data pro ${indicatorId} (${mapping.dataflow})`);

  const out = {
    cz: parsed.cz,
    trend: parsed.trend,
    // mapping.benchmark === false: benchmark se z OECD nepřebírá (ručně doložený průměr v seedu zůstane).
    benchmark: mapping.benchmark === false ? {} : parsed.benchmark,
    source: {
      name: mapping.source_name ?? 'OECD Health Statistics',
      url: mapping.source_url ?? 'https://data-explorer.oecd.org/',
      dataflow: mapping.dataflow,
    },
    fetched_at: new Date().toISOString(),
  };
  writeCache(`oecd_sdmx2_${indicatorId}.json`, out);
  return out;
}

export async function fetchOecdSdmx2(opts = {}) {
  const mapping = loadOecdSdmx2Mapping();
  const summary = { ok: [], failed: [] };
  for (const [id, m] of Object.entries(mapping)) {
    try {
      const r = await fetchOecdSdmx2Indicator(id, m, opts);
      summary.ok.push({ id, value: r.cz.value, year: r.cz.year, oecd: r.benchmark.oecd });
      console.log(`  ✓ OECD SDMX2 ${id}: ${r.cz.value} (${r.cz.year}, OECD ⌀ ${r.benchmark.oecd ?? 'n/a'})`);
    } catch (err) {
      summary.failed.push({ id, error: err.message });
      console.error(`  FAIL OECD SDMX2 ${id}: ${err.message}`);
    }
  }
  return summary;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  fetchOecdSdmx2({}).then(s => {
    console.log(`OECD SDMX2: ${s.ok.length} ok, ${s.failed.length} failed`);
    if (s.failed.length) process.exit(1);
  });
}
