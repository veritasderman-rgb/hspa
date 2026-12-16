// Eurostat · JSON-stat 2.0 fetcher (M4).
//
// Pro každý indikátor v ingest/mapping/eurostat_codes.json stáhne dataset
// a vytvoří benchmark pro ČR a EU agregát.
//
// Endpoint: https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/{dataset}?{params}
// Parametry: filter_extra z mappingu + geo (CZ + EU agregát).
// Vrací JSON-stat 2.0.
//
// Souhrn: ingest/cache/eurostat.json

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../config.js';
import { fetchWithRetry } from '../lib/http.js';
import { readCacheIfFresh, writeCache } from '../lib/cache.js';
import { parseJsonStat } from '../lib/jsonstat.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const SUMMARY_CACHE = 'eurostat.json';

export function loadEurostatMapping() {
  const file = path.join(ROOT, 'ingest', 'mapping', 'eurostat_codes.json');
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  return raw.indicators ?? {};
}

function buildUrl(mapping) {
  const params = new URLSearchParams();
  // ČR a EU agregát stáhneme jedním requestem (vícenásobné geo parametry)
  params.append(mapping.country_dim ?? 'geo', mapping.cz_code ?? 'CZ');
  if (mapping.eu_code) params.append(mapping.country_dim ?? 'geo', mapping.eu_code);
  const derive = mapping.derive;
  for (const [k, v] of Object.entries(mapping.filter_extra ?? {})) {
    // Dimenze odvozeného ukazatele (diff/ratio) se stahuje po více kategoriích níže.
    if (derive && k === derive.dim) continue;
    params.append(k, v);
  }
  if (derive) {
    for (const code of deriveCategories(derive)) params.append(derive.dim, code);
  }
  params.append('format', 'JSON');
  return `${CONFIG.eurostat.base}/${mapping.dataset}?${params.toString()}`;
}

function toList(v) {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}

/** Všechny kategorie dimenze, které odvozený ukazatel potřebuje stáhnout. */
export function deriveCategories(derive) {
  const first = derive.type === 'ratio' ? derive.numerator : derive.minuend;
  const second = derive.type === 'ratio' ? derive.denominator : derive.subtrahend;
  return [...new Set([...toList(first), ...toList(second)])];
}

/**
 * Odvozený ukazatel z více kategorií jedné dimenze (např. rozdíl příjmových
 * kvintilů QU1 − QU5, nebo podíl věkových skupin 55+ na celku). Mapping:
 *   derive: { type: 'diff',  dim, minuend: [..], subtrahend: [..], round }
 *   derive: { type: 'ratio', dim, numerator: [..], denominator: [..], scale: 100, round }
 * Hodnota = součet kategorií (minuend − subtrahend, resp. čitatel / jmenovatel × scale)
 * pro každý pár (země, rok). Pár, kterému chybí kterákoli z kategorií, se zahodí —
 * částečný součet by dával nesmysl.
 */
export function applyDerive(observations, countryDim, derive) {
  const first = toList(derive.type === 'ratio' ? derive.numerator : derive.minuend);
  const second = toList(derive.type === 'ratio' ? derive.denominator : derive.subtrahend);
  const groups = new Map(); // `${country}|${time}` -> { country, time, byCode: Map }
  for (const o of observations) {
    const key = `${o[countryDim]}|${o.time}`;
    if (!groups.has(key)) groups.set(key, { country: o[countryDim], time: o.time, byCode: new Map() });
    groups.get(key).byCode.set(o[derive.dim], o.value);
  }
  const f = 10 ** (derive.round ?? 2);
  const out = [];
  for (const g of groups.values()) {
    const all = [...first, ...second];
    if (!all.every(c => g.byCode.has(c) && g.byCode.get(c) != null)) continue;
    const sum = (codes) => codes.reduce((a, c) => a + g.byCode.get(c), 0);
    let value;
    if (derive.type === 'ratio') {
      const den = sum(second);
      if (!den) continue;
      value = (sum(first) / den) * (derive.scale ?? 100);
    } else if (derive.type === 'diff') {
      value = sum(first) - sum(second);
    } else {
      throw new Error(`Neznámý typ derive: ${derive.type}`);
    }
    out.push({ [countryDim]: g.country, time: g.time, value: Math.round(value * f) / f });
  }
  return out;
}

function pickLatestForCountry(observations, countryDim, code) {
  const series = observations.filter(o => o[countryDim] === code && o.value != null);
  if (!series.length) return null;
  series.sort((a, b) => Number(b.time) - Number(a.time));
  return series[0];
}

function buildTrend(observations, countryDim, code, years = 5) {
  return observations
    .filter(o => o[countryDim] === code && o.value != null)
    .map(o => ({ year: Number(o.time), value: o.value }))
    .filter(o => Number.isFinite(o.year))
    .sort((a, b) => a.year - b.year)
    .slice(-years);
}

/**
 * Agreguje sub-roční pozorování (např. měsíční p-skóre demo_mexrt) na roční
 * hodnoty jako prostý průměr period v daném roce. Vrací jen roky s alespoň
 * `minPeriods` periodami (default 12 = kompletní rok), aby se nezapočítal
 * rozběhnutý neúplný rok. Používá se, když mapping obsahuje
 * `aggregate: 'annual_mean'`. Ostatní indikátory tímto krokem neprocházejí.
 */
export function aggregateAnnualMean(observations, countryDim, { minPeriods = 12, round = 1 } = {}) {
  const groups = new Map(); // `${country}|${year}` -> { [countryDim], time, values[] }
  for (const o of observations) {
    if (o.value == null) continue;
    const period = String(o.time ?? o.TIME_PERIOD ?? o.year ?? '');
    const year = period.slice(0, 4);
    if (!/^\d{4}$/.test(year)) continue;
    const country = o[countryDim];
    const key = `${country}|${year}`;
    if (!groups.has(key)) groups.set(key, { [countryDim]: country, time: year, values: [] });
    groups.get(key).values.push(o.value);
  }
  const factor = 10 ** round;
  const out = [];
  for (const g of groups.values()) {
    if (g.values.length < minPeriods) continue; // jen kompletní roky
    const mean = g.values.reduce((a, b) => a + b, 0) / g.values.length;
    out.push({ [countryDim]: g[countryDim], time: g.time, value: Math.round(mean * factor) / factor });
  }
  return out;
}

export async function fetchEurostatIndicator(indicatorId, mapping, opts = {}) {
  const { force = false, fetchImpl, sleepImpl } = opts;
  const cacheName = `eurostat_${indicatorId}.json`;

  if (!force) {
    const cached = readCacheIfFresh(cacheName);
    if (cached) return { source: 'cache', ...cached };
  }

  const url = buildUrl(mapping);
  console.log(`  [eurostat] ${indicatorId}: ${url}`);
  const raw = await fetchWithRetry(url, { fetchImpl, sleepImpl });
  const countryDim = mapping.country_dim ?? 'geo';
  let observations = parseJsonStat(raw);
  if (mapping.derive) {
    observations = applyDerive(observations, countryDim, mapping.derive);
  }
  if (mapping.aggregate === 'annual_mean') {
    observations = aggregateAnnualMean(observations, countryDim, { minPeriods: mapping.min_periods ?? 12 });
  }

  // Volitelný strop roku: drží poslední srovnatelný rok, když novější má zlom řady
  // (příznak b) nebo jinou metodiku. Je to vědomé zmrazení — v _doc mappingu uveď důvod.
  if (mapping.max_year != null) {
    observations = observations.filter(o => Number(o.time ?? o.TIME_PERIOD ?? o.year) <= mapping.max_year);
  }

  const cz = pickLatestForCountry(observations, countryDim, mapping.cz_code);
  const eu = mapping.eu_code ? pickLatestForCountry(observations, countryDim, mapping.eu_code) : null;
  // Délka trendu: default 5 let; `trend_years` v mappingu ji prodlouží u ukazatelů s delší řadou.
  const trend = buildTrend(observations, countryDim, mapping.cz_code, mapping.trend_years ?? 5);

  // Volitelný přepočet jednotky. Např. demo_frate vrací plodnost jako „počet
  // na ženu" (0,00563) — scale:1000 dá „na 1000 žen" (5,63). Když `scale`
  // chybí nebo == 1, hodnoty projdou beze změny (žádný dopad na dosud napojené
  // indikátory). Zaokrouhlení na `round` desetinných míst (default 2).
  const scale = mapping.scale ?? 1;
  const applyScale = (v) => {
    if (v == null || (scale === 1 && mapping.round == null)) return v;
    const f = 10 ** (mapping.round ?? 2);
    return Math.round(v * scale * f) / f;
  };

  const result = {
    indicator_id: indicatorId,
    fetched_at: new Date().toISOString(),
    url,
    cz: cz ? { year: Number(cz.time ?? cz.TIME_PERIOD ?? cz.year), value: applyScale(cz.value) } : null,
    eu: eu ? { year: Number(eu.time ?? eu.TIME_PERIOD ?? eu.year), value: applyScale(eu.value) } : null,
    trend: trend.map(t => ({ year: t.year, value: applyScale(t.value) })),
    n_observations: observations.length,
  };
  writeCache(cacheName, result);
  return { source: 'eurostat', ...result };
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

export async function fetchEurostat(opts = {}) {
  const { fetchImpl, sleepImpl, force = false, mapping = loadEurostatMapping() } = opts;
  const sleepFn = sleepImpl ?? sleep;
  const summary = {
    generated_at: new Date().toISOString(),
    benchmarks: {},
    failures: [],
  };

  const entries = Object.entries(mapping);
  for (const [i, [id, m]] of entries.entries()) {
    try {
      const r = await fetchEurostatIndicator(id, m, { fetchImpl, sleepImpl, force });
      summary.benchmarks[id] = { cz: r.cz, eu: r.eu, trend: r.trend, source: r.source };
    } catch (err) {
      console.error(`  [eurostat] ${id}: FAIL ${err.message}`);
      summary.failures.push({ id, error: err.message });
    }
    if (i < entries.length - 1) await sleepFn(CONFIG.throttle_ms);
  }

  writeCache(SUMMARY_CACHE, summary);
  console.log(`  [eurostat] done: ${Object.keys(summary.benchmarks).length}/${entries.length} ok`);
  return summary;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  fetchEurostat().catch(err => {
    console.error('[eurostat] FAIL:', err.message);
    process.exit(1);
  });
}
