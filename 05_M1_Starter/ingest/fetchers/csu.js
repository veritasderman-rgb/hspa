// ČSÚ · DataStat fetcher (M3).
//
// Pro každý dataset z csu_datasets.js:
//   a) položka se `sada` (hlavní cesta): stáhne sadu DataStatu
//      GET https://data.csu.gov.cz/api/dotaz/v1/data/sady/{sada} (JSON-stat 2.0),
//      vybere řadu podle `select`, případně ji vydělí jmenovatelem z jiné sady
//      a uloží roční observace { year, region:'CZ', value } do ingest/cache/csu_<id>.json
//      (+ per-indikátor `source_label` a `trend_years` pro transform);
//   b) starší tvar s `primary`/`fallback` (URL + CSV) zůstává podporován:
//      zkusí primary, při selhání fallback, normalizuje na ploché observace.
//
// Souhrn všech datasetů: ingest/cache/csu_demografie.json
//
// Mezi requesty je throttle podle CONFIG.throttle_ms (rate limiting).

import { CONFIG } from '../config.js';
import { fetchWithRetry } from '../lib/http.js';
import { readCacheIfFresh, writeCache } from '../lib/cache.js';
import { parseCsv } from '../lib/csv.js';
import { isJsonStat, parseJsonStat } from '../lib/jsonstat.js';
import { CSU_DATASETS, DATASTAT_SADY_URL } from './csu_datasets.js';

const SUMMARY_CACHE = 'csu_demografie.json';

/**
 * Z odpovědi DataStat API vytáhne ploché observace.
 * Defenzivně podporuje více tvarů: JSON-stat 2.0, OData-style, plain array.
 * @param {any} raw
 * @returns {Array<{year:number|null, region:string|null, sex:string|null, age:string|null, value:number|null}>}
 */
export function normalizeDataStat(raw) {
  if (raw == null) return [];
  if (isJsonStat(raw)) {
    return parseJsonStat(raw).map(o => ({
      year: o.cas != null ? Number(o.cas) : (o.rok != null ? Number(o.rok) : null),
      region: o.uzemi ?? o.region ?? o.geo ?? null,
      sex: o.pohlavi ?? o.sex ?? null,
      age: o.vek ?? o.age ?? null,
      value: o.value,
    }));
  }

  const items = Array.isArray(raw) ? raw
    : raw.data ?? raw.observations ?? raw.items ?? raw.values ?? [];
  if (!Array.isArray(items)) return [];
  return items.map(extractObservation).filter(o => o.value != null);
}

function extractObservation(item) {
  const year = item?.rok ?? item?.year ?? item?.cas ?? item?.period ?? item?.refyear ?? null;
  const region = item?.uzemi_kod ?? item?.uzemi ?? item?.region ?? item?.geo ?? item?.area ?? null;
  const sex = item?.pohlavi_kod ?? item?.pohlavi ?? item?.sex ?? null;
  const age = item?.vek_kod ?? item?.vek ?? item?.age ?? null;
  const valueRaw = item?.hodnota ?? item?.value ?? item?.observation ?? item?.obsValue ?? null;
  return {
    year: year != null ? Number(year) : null,
    region: region != null ? String(region) : null,
    sex: sex != null ? String(sex) : null,
    age: age != null ? String(age) : null,
    value: valueRaw == null || valueRaw === '' ? null : Number(valueRaw),
  };
}

/**
 * Z CSV podle mapping a filter vytvoří observace.
 */
export function normalizeCsv(text, { mapping, filter } = {}) {
  const rows = parseCsv(text);
  const m = mapping ?? {};
  const observations = rows.map(r => ({
    year: r[m.year ?? 'rok'] != null ? Number(r[m.year ?? 'rok']) : null,
    region: r[m.region ?? 'uzemi_kod'] ?? null,
    sex: r[m.sex ?? 'pohlavi_kod'] ?? null,
    age: r[m.age ?? 'vek_kod'] ?? null,
    value: r[m.value ?? 'hodnota'] != null && r[m.value ?? 'hodnota'] !== ''
      ? Number(r[m.value ?? 'hodnota'])
      : null,
  })).filter(o => o.value != null);

  if (!filter) return observations;
  return observations.filter(o =>
    Object.entries(filter).every(([k, v]) => o[k] == null || o[k] === v)
  );
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/**
 * Z JSON-stat sady DataStatu vybere jednu roční řadu.
 * Všechny dimenze kromě času musí být v `select` určené jedním kódem;
 * nevyjmenovaná dimenze s více položkami je chyba (řada by nebyla jednoznačná).
 * @param {any} raw  JSON-stat 2.0 dataset
 * @param {Record<string,string>} select
 * @param {string} [timeDim]  časová dimenze (default z role.time, jinak 'CasR')
 * @returns {Record<number, number>} rok → hodnota
 */
export function selectSeries(raw, select = {}, timeDim) {
  if (!isJsonStat(raw)) throw new Error('odpověď není JSON-stat');
  const tdim = timeDim ?? raw.role?.time?.[0] ?? 'CasR';
  raw.id.forEach((dim, k) => {
    if (dim === tdim) return;
    if (select[dim] == null && raw.size[k] > 1) {
      throw new Error(`dimenze ${dim} má ${raw.size[k]} položek, chybí v select`);
    }
  });
  const out = {};
  for (const o of parseJsonStat(raw)) {
    if (!Object.entries(select).every(([d, v]) => String(o[d]) === String(v))) continue;
    const year = Number(o[tdim]);
    if (!Number.isFinite(year) || !Number.isFinite(o.value)) continue;
    out[year] = o.value;
  }
  return out;
}

function roundTo(n, decimals) {
  if (decimals == null) return n;
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/**
 * Z čitatele (a volitelně jmenovatele) sestaví roční observace.
 * Jmenovatel se páruje podle roku; roky bez obou hodnot vypadnou.
 */
export function buildSadaObservations(ds, numRaw, denRaw = null) {
  const num = selectSeries(numRaw, ds.select);
  const den = ds.denominator ? selectSeries(denRaw, ds.denominator.select) : null;
  const scale = ds.scale ?? 1;
  const obs = [];
  for (const [y, v] of Object.entries(num)) {
    let value = v;
    if (den) {
      const d = den[y];
      if (d == null || d === 0) continue;
      value = (v / d) * scale;
    } else {
      value = v * scale;
    }
    obs.push({ year: Number(y), region: 'CZ', sex: null, age: null, value: roundTo(value, ds.decimals) });
  }
  return obs.sort((a, b) => a.year - b.year);
}

/**
 * Stáhne položku registru se `sada`. Sady se v rámci jednoho běhu stahují
 * jen jednou (`sadaMemo`), protože jedna sada slouží více indikátorům.
 */
async function fetchSadaDataset(ds, { fetchImpl, sleepImpl, sadaMemo = new Map() } = {}) {
  const get = async (sada) => {
    if (!sadaMemo.has(sada)) {
      const url = `${DATASTAT_SADY_URL}/${encodeURIComponent(sada)}`;
      console.log(`  [csu] ${ds.id}: GET ${url}`);
      sadaMemo.set(sada, fetchWithRetry(url, {
        fetchImpl, sleepImpl, timeoutMs: 120_000,
        headers: { 'User-Agent': CONFIG.csu.user_agent },
      }));
    }
    return sadaMemo.get(sada);
  };
  const numRaw = await get(ds.sada);
  const denRaw = ds.denominator ? await get(ds.denominator.sada) : null;
  const observations = buildSadaObservations(ds, numRaw, denRaw);
  if (observations.length === 0) throw new Error('sada nevrátila žádnou hodnotu pro select');
  const url = `${DATASTAT_SADY_URL}/${ds.sada}`;
  writeCache(`csu_${ds.id}.json`, {
    id: ds.id,
    source: 'datastat',
    url,
    sada: ds.sada,
    select: ds.select,
    denominator: ds.denominator ?? null,
    denominator_url: ds.denominator ? `${DATASTAT_SADY_URL}/${ds.denominator.sada}` : null,
    scale: ds.scale ?? 1,
    trend_years: ds.trend_years ?? null,
    source_label: ds.source ?? null,
    updated: { [ds.sada]: numRaw?.updated ?? null, ...(ds.denominator ? { [ds.denominator.sada]: denRaw?.updated ?? null } : {}) },
    fetched_at: new Date().toISOString(),
    observations,
  });
  return { source: 'datastat', observations };
}

/**
 * Stáhne jeden dataset: zkusí primary, pak fallback.
 * @returns {Promise<{ source:'datastat'|'csv'|'cache', observations: any[] }>}
 */
export async function fetchDataset(ds, { force = false, fetchImpl, sleepImpl, sadaMemo } = {}) {
  const cacheName = `csu_${ds.id}.json`;

  if (!force) {
    const cached = readCacheIfFresh(cacheName);
    if (cached) {
      console.log(`  [csu] ${ds.id}: cache hit`);
      return { source: 'cache', observations: cached.observations ?? [] };
    }
  }

  if (ds.sada) return fetchSadaDataset(ds, { fetchImpl, sleepImpl, sadaMemo });

  // Primary: DataStat JSON
  try {
    const url = buildUrl(ds.primary);
    console.log(`  [csu] ${ds.id}: primary ${url}`);
    const raw = await fetchWithRetry(url, { fetchImpl, sleepImpl });
    const observations = normalizeDataStat(raw);
    if (observations.length === 0) throw new Error('primary returned 0 observations');
    writeCache(cacheName, { id: ds.id, source: 'datastat', url, fetched_at: new Date().toISOString(), observations });
    return { source: 'datastat', observations };
  } catch (err) {
    console.warn(`  [csu] ${ds.id}: primary failed (${err.message}), trying fallback`);
  }

  // Fallback: CSV
  if (!ds.fallback) throw new Error(`${ds.id}: primary failed and no fallback configured`);
  const fbUrl = ds.fallback.url;
  console.log(`  [csu] ${ds.id}: fallback ${fbUrl}`);
  const text = await fetchWithRetry(fbUrl, { fetchImpl, sleepImpl, parse: 'text' });
  const observations = normalizeCsv(text, ds.fallback);
  if (observations.length === 0) throw new Error(`${ds.id}: fallback returned 0 observations`);
  writeCache(cacheName, { id: ds.id, source: 'csv', url: fbUrl, fetched_at: new Date().toISOString(), observations });
  return { source: 'csv', observations };
}

function buildUrl({ url, query }) {
  if (!query || Object.keys(query).length === 0) return url;
  const qs = new URLSearchParams(query).toString();
  return url.includes('?') ? `${url}&${qs}` : `${url}?${qs}`;
}

/**
 * Hlavní vstupní bod: stáhne všechny ČSÚ datasety, sestaví souhrn.
 * @param {{ force?: boolean, fetchImpl?: typeof fetch, datasets?: typeof CSU_DATASETS }} [opts]
 */
export async function fetchCsu(opts = {}) {
  const { force = false, fetchImpl, sleepImpl, datasets = CSU_DATASETS } = opts;
  const sleepFn = sleepImpl ?? sleep;
  const summary = {
    generated_at: new Date().toISOString(),
    datasets: {},
    failures: [],
  };

  const sadaMemo = new Map();
  for (const [i, ds] of datasets.entries()) {
    try {
      const result = await fetchDataset(ds, { force, fetchImpl, sleepImpl, sadaMemo });
      summary.datasets[ds.id] = {
        name: ds.name,
        source: result.source,
        count: result.observations.length,
        latest: pickLatest(result.observations),
      };
    } catch (err) {
      console.error(`  [csu] ${ds.id}: FAIL ${err.message}`);
      summary.failures.push({ id: ds.id, error: err.message });
    }
    if (i < datasets.length - 1) await sleepFn(CONFIG.throttle_ms);
  }

  writeCache(SUMMARY_CACHE, summary);
  console.log(`  [csu] done: ${Object.keys(summary.datasets).length}/${datasets.length} ok`);
  return summary;
}

function pickLatest(observations) {
  if (!observations.length) return null;
  return observations.reduce((best, o) => (best == null || (o.year ?? -Infinity) > (best.year ?? -Infinity)) ? o : best, null);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  fetchCsu().catch(err => {
    console.error('[csu] FAIL:', err.message);
    process.exit(1);
  });
}
