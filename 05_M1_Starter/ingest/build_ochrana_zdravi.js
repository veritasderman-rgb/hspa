// Ochrana veřejného zdraví — výpočet indikátorů, krajských datasetů a souvislostí.
//
// Vstup:  ingest/cache/ochrana_zdravi_raw.json (ingest/fetchers/ochrana_zdravi.js)
// Výstup: data/ochrana-zdravi-extrakty.json  — extrakty indikátorů pro transform.js
//                                              (v data/, aby ho commitoval i refresh.yml)
//         data/indicators.json               — upsert živých hodnot (jen ID z INDICATORS)
//         data/regions.json                  — upsert krajských datasetů
//         data/ochrana-zdravi.json           — data stránky ochrana-zdravi.html
//
// Princip: žádná hodnota se nepřepíše prázdnou. Když zdroj selže, převezme se
// jeho blok z předchozího data/ochrana-zdravi.json i s původním časem stažení
// (pole aktualizace) a extrakty se jen doplňují, nikdy nemažou.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KRAJE, ISIN_DIAG, SOURCES } from './fetchers/ochrana_zdravi.js';
import { getPopulation } from './lib/population.js';
import { buildIndicator } from './transform.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW = path.join(ROOT, 'ingest', 'cache', 'ochrana_zdravi_raw.json');
const EXTRACT = path.join(ROOT, 'data', 'ochrana-zdravi-extrakty.json');
const IND_FILE = path.join(ROOT, 'data', 'indicators.json');
const REG_FILE = path.join(ROOT, 'data', 'regions.json');
const PAGE_FILE = path.join(ROOT, 'data', 'ochrana-zdravi.json');

const KODY = Object.keys(KRAJE);
const r1 = v => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);
const r2 = v => (v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);

const SRC = {
  isin: { name: 'ÚZIS ČR — ISIN, otevřená data Infekční nemoci v ČR (NR-27-01)', url: SOURCES.isin_page },
  koupaci: { name: 'MZd ČR — Koupací vody (geoportál MZd, hodnocení KHS)', url: 'https://www.koupaci-vody.cz/' },
  ari: { name: 'MZd ČR — nemocnost ARI a ILI (geoportál MZd, hlášení KHS)', url: `${SOURCES.geoportal}/VerejneAplikace/ARI_View/MapServer` },
  hluk: { name: 'MZd ČR — Strategické hlukové mapy 2022', url: `${SOURCES.geoportal}/SHM2022/Obce_Pocty_zasazenych_osob_zarizeni/MapServer` },
  kapr: { name: 'ÚZIS ČR — Registr kategorizace prací (KAPR), datový souhrn NR-32-01', url: SOURCES.kapr_page },
  nrnp: { name: 'ÚZIS ČR — Národní registr nemocí z povolání, datový souhrn NR-20-01', url: SOURCES.nrnp_page },
  vodovody: { name: 'ČSÚ — Vodovody, kanalizace a vodní toky (otevřená data ZPR10)', url: 'https://csu.gov.cz/produkty/vodovody-kanalizace-a-vodni-toky-2025' },
  kanalizace: { name: 'ČSÚ — Vodovody, kanalizace a vodní toky (otevřená data ZPR14)', url: 'https://csu.gov.cz/produkty/vodovody-kanalizace-a-vodni-toky-2025' },
};

// ---------- pomocné výpočty (čisté funkce, testované) ----------

/** Populace území v roce: ČSÚ střední stav z ZPR10, nejbližší rok, jinak statická tabulka. */
export function makePop(stredniStav = {}) {
  return (code, year) => {
    const s = stredniStav[code];
    if (s) {
      if (s[year] != null) return s[year];
      const ys = Object.keys(s).map(Number).sort((a, b) => Math.abs(a - year) - Math.abs(b - year));
      if (ys.length) return s[ys[0]];
    }
    return getPopulation(code);
  };
}

export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** Pořadí s průměrováním shod (pro Spearmana). */
export function ranks(xs) {
  const idx = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(xs.length);
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}

export function pearson(a, b) {
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0; let da = 0; let db = 0;
  for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

export const spearman = (a, b) => pearson(ranks(a), ranks(b));

/** Deterministický generátor (mulberry32) — permutační test je pak opakovatelný. */
function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6D2B79F5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Oboustranná p-hodnota Spearmanova rho permutačním testem. */
export function permutationP(a, b, iters = 4000, seed = 42) {
  const obs = Math.abs(spearman(a, b));
  const rand = rng(seed);
  const ra = ranks(a);
  const rb = ranks(b);
  let hits = 0;
  const p = rb.slice();
  for (let it = 0; it < iters; it++) {
    for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    if (Math.abs(pearson(ra, p)) >= obs - 1e-12) hits++;
  }
  return (hits + 1) / (iters + 1);
}

/** Benjamini–Hochberg q-hodnoty (stejné pořadí jako vstup). */
export function bhQ(ps) {
  const m = ps.length;
  const order = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
  const q = new Array(m);
  let prev = 1;
  for (let k = m - 1; k >= 0; k--) {
    const [p, i] = order[k];
    prev = Math.min(prev, (p * m) / (k + 1));
    q[i] = prev;
  }
  return q;
}

/** Index týdne v sezóně: sezóna začíná 36. týdnem (tak data MZd startují). */
export const tydenVSezone = t => (t >= 36 ? t - 36 : t + 17);

// ---------- dílčí výpočty ----------

function isinBlok(raw, pop) {
  const isin = raw.isin;
  if (!isin) return null;
  const years = Object.keys(isin.celkem).map(Number).sort();
  const lastYear = years.at(-1);
  const diag = {};
  for (const d of Object.keys(ISIN_DIAG)) {
    const byKraj = isin.kraje[d] ?? {};
    const cz = {};
    for (const k of Object.keys(byKraj)) for (const [y, n] of Object.entries(byKraj[k])) cz[y] = (cz[y] ?? 0) + n;
    // ews = kolik z hlášení roku přišlo automatizovaným kanálem EWS (jen když zdroj sloupec má a je nenulový)
    const trend = years.map(y => {
      const e = isin.ews?.[d]?.[y];
      return { year: y, pocet: cz[y] ?? 0, na100k: r2(((cz[y] ?? 0) / pop('CZ', y)) * 1e5), ...(e ? { ews: e } : {}) };
    });
    const kraje = Object.fromEntries(KODY.map(k => {
      const n = byKraj[k]?.[lastYear] ?? 0;
      return [k, { pocet: n, na100k: r2((n / pop(k, lastYear)) * 1e5) }];
    }));
    const vekLast = isin.vek[d]?.[lastYear] ?? {};
    diag[d] = {
      nazev: ISIN_DIAG[d],
      mkn_nazev: isin.diag_nazvy[d] ?? null,
      trend,
      mesice: Object.entries(isin.mesice[d] ?? {}).sort().map(([m, n]) => ({ mesic: m, pocet: n })),
      kraje,
      vek: Object.entries(vekLast).map(([v, n]) => ({ vek: v, pocet: n })),
    };
  }
  return { posledni_rok: lastYear, roky: years, hlaseni_celkem: years.map(y => ({ year: y, pocet: isin.celkem[y] })), diag };
}

function koupaciBlok(raw) {
  const k = raw.koupaci;
  if (!k) return null;
  const krajById = Object.fromEntries(k.lokality.map(l => [l.id, l.kraj]));
  const nazevById = Object.fromEntries(k.lokality.map(l => [l.id, l]));
  const sezony = {};
  for (const h of k.hodnoceni) {
    const y = Number(h.datum?.slice(0, 4));
    if (!y || !(h.vysledek >= 1 && h.vysledek <= 5)) continue;
    const s = (sezony[y] ??= { rok: y, n: 0, vysledky: [0, 0, 0, 0, 0], zakaz: new Set(), nevhodna: new Set(), lokality: new Set(), kraje: {} });
    s.lokality.add(h.id);
    s.n++;
    s.vysledky[h.vysledek - 1]++;
    if (h.vysledek === 5) s.zakaz.add(h.id);
    if (h.vysledek >= 4) s.nevhodna.add(h.id);
    const kr = krajById[h.id];
    if (kr) {
      const kk = (s.kraje[kr] ??= { n: 0, spatne: 0 });
      kk.n++; if (h.vysledek >= 4) kk.spatne++;
    }
  }
  const roky = Object.keys(sezony).map(Number).filter(y => sezony[y].n >= 200).sort();
  const serie = roky.map(y => {
    const s = sezony[y];
    return {
      rok: y, hodnoceni: s.n, vysledky: s.vysledky,
      podil_nevhodna: r1(((s.vysledky[3] + s.vysledky[4]) / s.n) * 100),
      lokality_zakaz: s.zakaz.size, lokality_nevhodna: s.nevhodna.size,
      // Kolik lokalit mělo v sezóně aspoň jedno hodnocení. V datech geoportálu jich
      // přibývá (2006: 144, 2026: 301), starší sezóny proto nejsou plně srovnatelné.
      lokality_hodnocene: s.lokality.size,
    };
  });
  // Kraje: poslední tři sezóny dohromady (v jednom kraji bývá jen 5–40 lokalit).
  const okno = roky.slice(-3);
  const kraje = {};
  for (const kr of KODY) {
    let n = 0; let sp = 0;
    for (const y of okno) { n += sezony[y].kraje[kr]?.n ?? 0; sp += sezony[y].kraje[kr]?.spatne ?? 0; }
    kraje[kr] = { hodnoceni: n, podil_nevhodna: n ? r1((sp / n) * 100) : null, lokality: k.lokality.filter(l => l.kraj === kr).length };
  }
  // Lokality s nejvíc zákazy za celou historii.
  const zakazy = {};
  for (const h of k.hodnoceni) if (h.vysledek === 5) { const y = h.datum?.slice(0, 4); (zakazy[h.id] ??= new Set()).add(y); }
  const problemove = Object.entries(zakazy)
    .map(([id, set]) => ({ id: Number(id), sezony_se_zakazem: set.size, posledni: [...set].sort().at(-1), lokalita: nazevById[id]?.nazev ?? null, kraj: nazevById[id]?.kraj ?? null, typ: nazevById[id]?.typ ?? null }))
    .filter(x => x.lokalita)
    .sort((a, b) => b.sezony_se_zakazem - a.sezony_se_zakazem || String(b.posledni).localeCompare(String(a.posledni)))
    .slice(0, 20);
  const typy = {};
  for (const l of k.lokality) typy[l.typ] = (typy[l.typ] ?? 0) + 1;
  return { serie, kraje, okno_kraje: okno, problemove, lokality_celkem: k.lokality.length, typy, bez_vazby: null };
}

function respBlok(raw, druh) {
  const rows = raw.resp?.[druh];
  if (!rows?.length) return null;
  const cz = rows.filter(r => r.kraj === 'CZ' && r.na100k != null);
  const bySeason = {};
  for (const r of cz) (bySeason[r.sezona] ??= []).push(r);
  const seasons = Object.keys(bySeason).map(Number).sort();
  const current = seasons.at(-1);
  const sezony = seasons.map(s => {
    const arr = bySeason[s].sort((a, b) => a.od.localeCompare(b.od));
    const peak = arr.reduce((m, r) => (r.na100k > m.na100k ? r : m), arr[0]);
    const nul = arr.filter(r => r.na100k === 0).length / arr.length;
    return { sezona: s, tydnu: arr.length, nul, vrchol: peak.na100k, vrchol_tyden: peak.tyden, vrchol_od: peak.od, body: arr.map(r => [tydenVSezone(r.tyden), r.na100k]) };
  });
  // Sezóna s víc než pětinou nulových týdnů = údaj se nesbíral (ILI 2001/02–2003/04), ne „nulová nemocnost“.
  const complete = sezony.filter(s => s.sezona < current && s.tydnu >= 30 && s.nul <= 0.2);
  // Pásmo „obvyklé sezóny" ze všech ukončených sezón kromě 2020/21 (covidová opatření).
  const ref = complete.filter(s => s.sezona !== 2020);
  const refSezony = new Set(ref.map(s => s.sezona));
  const pasmo = [];
  for (let i = 0; i < 53; i++) {
    const vals = ref.map(s => s.body.find(b => b[0] === i)?.[1]).filter(v => v != null).sort((a, b) => a - b);
    if (vals.length >= 5) pasmo.push({ i, p10: quantile(vals, 0.1), p50: quantile(vals, 0.5), p90: quantile(vals, 0.9), max: vals.at(-1), n: vals.length });
  }
  const cur = sezony.find(s => s.sezona === current);
  const lastRow = bySeason[current].sort((a, b) => a.od.localeCompare(b.od)).at(-1);
  const band = pasmo.find(p => p.i === tydenVSezone(lastRow.tyden));
  const kraje = {};
  const posledni = {};
  for (const r of rows) if (r.kraj !== 'CZ' && r.od === lastRow.od) posledni[r.kraj] = r;
  for (const kr of KODY) {
    const vals = rows.filter(r => r.kraj === kr && r.tyden === lastRow.tyden && refSezony.has(r.sezona)).map(r => r.na100k).sort((a, b) => a - b);
    const lastSeasonKr = rows.filter(r => r.kraj === kr && r.sezona === complete.at(-1)?.sezona);
    kraje[kr] = {
      aktualne: posledni[kr]?.na100k ?? null,
      median_tydne: r1(quantile(vals, 0.5)),
      pomer_k_medianu: posledni[kr] && vals.length ? r2(posledni[kr].na100k / quantile(vals, 0.5)) : null,
      vrchol_posledni_sezony: lastSeasonKr.length ? Math.max(...lastSeasonKr.map(r => r.na100k)) : null,
    };
  }
  const vekoveSkupiny = ['0–5 let', '6–14 let', '15–24 let', '25–59 let', '60+ let'];
  return {
    aktualni_sezona: current,
    posledni_tyden: { tyden: lastRow.tyden, od: lastRow.od, do: lastRow.do, na100k: lastRow.na100k, vek: lastRow.vek, vekove_skupiny: vekoveSkupiny },
    vuci_obvyklemu: band ? { p10: r1(band.p10), median: r1(band.p50), p90: r1(band.p90), pomer: r2(lastRow.na100k / band.p50), percentil_pasmo: lastRow.na100k > band.p90 ? 'nad_p90' : lastRow.na100k < band.p10 ? 'pod_p10' : 'v_pasmu' } : null,
    pasmo: pasmo.map(p => ({ i: p.i, p10: r1(p.p10), p50: r1(p.p50), p90: r1(p.p90), max: p.max })),
    aktualni: cur?.body ?? [],
    predchozi: complete.at(-1) ? { sezona: complete.at(-1).sezona, body: complete.at(-1).body } : null,
    vrcholy: complete.map(s => ({ sezona: s.sezona, vrchol: s.vrchol, tyden: s.vrchol_tyden, od: s.vrchol_od })),
    kraje,
    ...(druh === 'ili' ? { kraje_poznamka: 'Krajská vrstva ILI má jiný jmenovatel než celostátní řada (vážený průměr krajů vychází zhruba 7× výš než ČR); srovnatelný je jen poměr kraje k jeho vlastnímu obvyklému týdnu.' } : {}),
  };
}

function hlukBlok(raw, pop) {
  const h = raw.hluk;
  if (!h) return null;
  const sum = (rows, prefix, bands) => {
    const acc = {};
    for (const r of rows) {
      if (!r.kraj) continue;
      const v = bands.reduce((s, b) => s + (Number(r[`${prefix}_${b}`]) || 0), 0);
      acc[r.kraj] = (acc[r.kraj] ?? 0) + v;
    }
    return acc;
  };
  const LN55 = ['55_59', '60_64', '65_69', 'nad70'];
  const LN50 = ['50_54', ...LN55];
  const LD55 = ['55_59', '60_64', '65_69', '70_74', 'nad75'];
  const zdroje = { aglomerace: 'aglomerace', silnice: 'silnice', zeleznice: 'zeleznice' };
  const kraje = {};
  const cz = { ln55: 0, ln50: 0, ldvn55: 0, skoly: 0, zz: 0, byty: 0, podle_zdroje: {} };
  for (const kr of KODY) kraje[kr] = { ln55: 0, ln50: 0, ldvn55: 0, skoly: 0, zz: 0 };
  for (const z of Object.keys(zdroje)) {
    const ln = h[`ln_${z}`] ?? [];
    const ld = h[`ldvn_${z}`] ?? [];
    const a55 = sum(ln, 'POn', LN55); const a50 = sum(ln, 'POn', LN50); const d55 = sum(ld, 'POd', LD55);
    const sk = sum(ln, 'SZn', LN55); const zz = sum(ln, 'ZZn', LN55); const by = sum(ln, 'StBn', LN55);
    cz.podle_zdroje[z] = Object.values(a55).reduce((s, v) => s + v, 0);
    for (const kr of KODY) {
      kraje[kr].ln55 += a55[kr] ?? 0; kraje[kr].ln50 += a50[kr] ?? 0; kraje[kr].ldvn55 += d55[kr] ?? 0;
      kraje[kr].skoly += sk[kr] ?? 0; kraje[kr].zz += zz[kr] ?? 0;
      cz.byty += by[kr] ?? 0;
    }
  }
  for (const kr of KODY) {
    const p = pop(kr, 2022);
    Object.assign(kraje[kr], { podil_ln55: r2((kraje[kr].ln55 / p) * 100), podil_ldvn55: r2((kraje[kr].ldvn55 / p) * 100) });
    cz.ln55 += kraje[kr].ln55; cz.ln50 += kraje[kr].ln50; cz.ldvn55 += kraje[kr].ldvn55; cz.skoly += kraje[kr].skoly; cz.zz += kraje[kr].zz;
  }
  const pcz = pop('CZ', 2022);
  return { kolo: 2022, kraje, cz: { ...cz, podil_ln55: r2((cz.ln55 / pcz) * 100), podil_ln50: r2((cz.ln50 / pcz) * 100), podil_ldvn55: r2((cz.ldvn55 / pcz) * 100) } };
}

function kaprBlok(raw) {
  const k = raw.kapr;
  if (!k) return null;
  const faktory = Object.entries(k.vyvoj)
    .filter(([f]) => !f.startsWith('Celkový počet'))
    .map(([f, v]) => ({ faktor: f, celkem: v.celkem.map(p => ({ year: p.year, value: Math.round(p.value) })), kat4: (v['4'] ?? []).map(p => ({ year: p.year, value: Math.round(p.value) })) }))
    .sort((a, b) => (b.celkem.at(-1)?.value ?? 0) - (a.celkem.at(-1)?.value ?? 0));
  const osoby = (k.vyvoj['Celkový počet osob']?.celkem ?? []).map(p => ({ year: p.year, value: Math.round(p.value) }));
  const muzi = k.vyvoj['Celkový počet osob - muži']?.celkem?.at(-1)?.value ?? null;
  const zeny = k.vyvoj['Celkový počet osob - ženy']?.celkem?.at(-1)?.value ?? null;
  const nace = Object.entries(k.nace).map(([kod, v]) => ({ kod, nazev: v.nazev, ...v.faktory }));
  return { osoby, muzi: muzi && Math.round(muzi), zeny: zeny && Math.round(zeny), faktory, nace };
}

function nrnpBlok(raw) {
  const n = raw.nrnp;
  if (!n) return null;
  const last = n.per100k.celkem.at(-1)?.year;
  const kraje = {};
  for (const kr of KODY) {
    const t = n.per100k[`kraj:${kr}`]?.find(p => p.year === last)?.value;
    const v = n.per100k[`krajV:${kr}`]?.find(p => p.year === last)?.value;
    kraje[kr] = { celkem: r1(t), infekcni: r1(v), neinfekcni: t != null && v != null ? r1(t - v) : null, pocet: n.abs[`kraj:${kr}`]?.find(p => p.year === last)?.value ?? null };
  }
  const kapitoly = ['I', 'II', 'III', 'IV', 'V', 'VI'].map(c => ({ kapitola: c, abs: n.abs[`kap:${c}`] ?? [] }));
  const neinfekcniCz = n.per100k.celkem.map(p => {
    const v = n.per100k['kap:V']?.find(x => x.year === p.year)?.value;
    return v == null ? null : { year: p.year, value: r1(p.value - v) };
  }).filter(Boolean);
  return { posledni_rok: last, kraje, kapitoly, neinfekcni_cz: neinfekcniCz };
}

function vodaBlok(raw) {
  const v = raw.voda;
  if (!v) return null;
  const pod = v.vodovody['Podíl obyvatel zásobovaných vodou z vodovodů (%)'] ?? {};
  const cov = v.kanalizace['Počet obyvatel napojených na kanalizaci s ČOV'] ?? {};
  const kan = v.kanalizace['Podíl obyvatel napojených na kanalizaci (%)'] ?? {};
  const ss = v.kanalizace['Střední stav obyvatel'] ?? v.vodovody['Střední stav obyvatel'] ?? {};
  const covPodil = {};
  for (const [code, byY] of Object.entries(cov)) {
    covPodil[code] = Object.fromEntries(Object.entries(byY).map(([y, n]) => [y, ss[code]?.[y] ? r2((n / ss[code][y]) * 100) : null]));
  }
  const years = Object.keys(pod.CZ ?? {}).sort();
  return { roky: years, vodovod: pod, kanalizace: kan, cov: covPodil };
}

// ---------- indikátory ----------

const trendFrom = (arr, key = 'value') => arr.filter(p => p[key] != null).map(p => ({ year: p.year, value: p[key] }));

function buildExtracts(b, fetchedAt) {
  const out = {};
  const put = (id, trend, src, extra = {}) => {
    const t = trend.filter(p => p.value != null);
    if (!t.length) return;
    out[id] = { value: t.at(-1).value, year: t.at(-1).year, trend: t, source: src, fetched_at: fetchedAt, ...extra };
  };
  if (b.isin) {
    const tr = d => b.isin.diag[d].trend.map(p => ({ year: p.year, value: r1(p.na100k) }));
    // Otevřená data ISIN začínají rokem 2018; roky 2015–2017 drží řada z tabulky SZÚ
    // (A84.1, Tabulka nemocnosti 2015–2024, aktualizace 2. 5. 2025), se kterou se
    // ISIN v letech 2018–2024 shoduje na 0,1.
    put('klistova_encefalitida', [{ year: 2015, value: 3.4 }, { year: 2016, value: 5.3 }, { year: 2017, value: 6.5 }, ...tr('A84')], SRC.isin);
    put('spalnicky', b.isin.diag.B05.trend.map(p => ({ year: p.year, value: r2(p.na100k) })), SRC.isin);
    put('hepatitida_a_incidence', tr('B15'), SRC.isin);
    put('salmoneloza_incidence', tr('A02'), SRC.isin);
    put('strevni_infekce_bakterialni_incidence', tr('A04'), SRC.isin);
    put('lymeska_borelioza_incidence', tr('A69'), SRC.isin);
  }
  if (b.koupaci) {
    put('koupaci_vody_nevhodna_podil', b.koupaci.serie.map(s => ({ year: s.rok, value: s.podil_nevhodna })), SRC.koupaci);
    put('koupaci_vody_zakazy', b.koupaci.serie.map(s => ({ year: s.rok, value: s.lokality_zakaz })), SRC.koupaci);
  }
  // Sezóna 2024 = podzim 2024 až léto 2025; jako rok indikátoru bereme rok začátku sezóny.
  if (b.ari) put('ari_sezonni_vrchol', b.ari.vrcholy.map(v => ({ year: v.sezona, value: v.vrchol })), SRC.ari);
  if (b.ili) put('chripka_ili_sezonni_vrchol', b.ili.vrcholy.map(v => ({ year: v.sezona, value: v.vrchol })), SRC.ari);
  if (b.hluk) {
    put('hluk_noc_55db_podil', [{ year: 2022, value: b.hluk.cz.podil_ln55 }], SRC.hluk);
    put('hluk_noc_skoly_zz', [{ year: 2022, value: b.hluk.cz.skoly + b.hluk.cz.zz }], SRC.hluk);
  }
  if (b.kapr) put('rizikova_prace_osoby', b.kapr.osoby, SRC.kapr);
  if (b.voda) {
    put('vodovod_podil_obyvatel', b.voda.roky.map(y => ({ year: Number(y), value: r1(b.voda.vodovod.CZ?.[y]) })), SRC.vodovody);
    put('cov_podil_obyvatel', b.voda.roky.map(y => ({ year: Number(y), value: r1(b.voda.cov.CZ?.[y]) })), SRC.kanalizace);
  }
  return out;
}

// Krajské datasety: [id datasetu, indicator_id, název, jednotka, rok, směr, mapa kraj → hodnota]
function buildRegional(b) {
  const ds = [];
  const add = (id, indicatorId, name, unit, year, direction, values, extra = {}) => {
    const vals = KODY.map(k => values[k]).filter(v => v != null);
    if (vals.length < 10) return;
    ds.push({
      id, indicator_id: indicatorId, name, unit, year,
      country_avg: extra.country_avg ?? r1(vals.reduce((s, v) => s + v, 0) / vals.length),
      direction,
      regions: KODY.map(k => ({ code: k, name: KRAJE[k], value: values[k] ?? null })),
      ...(extra.note ? { note: extra.note } : {}),
      source: extra.source,
    });
  };
  const map = f => Object.fromEntries(KODY.map(k => [k, f(k)]));
  if (b.isin) {
    const y = b.isin.posledni_rok;
    const cz = d => b.isin.diag[d].trend.find(p => p.year === y)?.na100k;
    const isinDs = [
      ['klistova_encefalitida_kraje', 'klistova_encefalitida', 'A84'],
      ['hepatitida_a_incidence_kraje', 'hepatitida_a_incidence', 'B15'],
      ['salmoneloza_incidence_kraje', 'salmoneloza_incidence', 'A02'],
      ['strevni_infekce_bakterialni_incidence_kraje', 'strevni_infekce_bakterialni_incidence', 'A04'],
      ['lymeska_borelioza_incidence_kraje', 'lymeska_borelioza_incidence', 'A69'],
    ];
    for (const [id, ind, d] of isinDs) {
      add(id, ind, `${ISIN_DIAG[d]} na 100 tis. obyvatel (kraj bydliště)`, 'na 100 tis. obyvatel', y, 'lower_is_better',
        map(k => r1(b.isin.diag[d].kraje[k].na100k)), { country_avg: r1(cz(d)), source: SRC.isin.name });
    }
  }
  if (b.koupaci) {
    const okno = b.koupaci.okno_kraje;
    add('koupaci_vody_nevhodna_podil_kraje', 'koupaci_vody_nevhodna_podil', `Hodnocení koupacích vod „nevhodná / zákaz“ (sezóny ${okno[0]}–${okno.at(-1)})`, '% hodnocení', okno.at(-1), 'lower_is_better',
      map(k => b.koupaci.kraje[k].podil_nevhodna), { note: 'Tři poslední sezóny dohromady — v jednom kraji bývá jen 5–40 sledovaných lokalit.', source: SRC.koupaci.name });
  }
  if (b.ari) {
    add('ari_sezonni_vrchol_kraje', 'ari_sezonni_vrchol', `Vrchol nemocnosti ARI v sezóně ${b.ari.predchozi?.sezona}/${String((b.ari.predchozi?.sezona ?? 0) + 1).slice(2)}`, 'na 100 tis. obyvatel', b.ari.predchozi?.sezona, 'context_dependent',
      map(k => b.ari.kraje[k].vrchol_posledni_sezony), { country_avg: b.ari.vrcholy.at(-1)?.vrchol, source: SRC.ari.name });
  }
  if (b.hluk) {
    add('hluk_noc_55db_podil_kraje', 'hluk_noc_55db_podil', 'Obyvatelé v nočním hluku 55 dB a víc (SHM 2022)', '% obyvatel', 2022, 'lower_is_better',
      map(k => b.hluk.kraje[k].podil_ln55), { country_avg: b.hluk.cz.podil_ln55, note: 'Jen hlavní silnice a železnice a aglomerace Praha, Brno, Ostrava, Plzeň, Olomouc, Liberec, Ústí n. L.; mimo ně mapy hluk nepočítají.', source: SRC.hluk.name });
  }
  if (b.voda) {
    const y = b.voda.roky.at(-1);
    add('vodovod_podil_obyvatel_kraje', 'vodovod_podil_obyvatel', 'Obyvatelé zásobovaní pitnou vodou z vodovodů', '% obyvatel', Number(y), 'higher_is_better',
      map(k => r1(b.voda.vodovod[k]?.[y])), { country_avg: r1(b.voda.vodovod.CZ?.[y]), source: SRC.vodovody.name });
    add('cov_podil_obyvatel_kraje', 'cov_podil_obyvatel', 'Obyvatelé napojení na kanalizaci s čistírnou odpadních vod', '% obyvatel', Number(y), 'higher_is_better',
      map(k => r1(b.voda.cov[k]?.[y])), { country_avg: r1(b.voda.cov.CZ?.[y]), source: SRC.kanalizace.name });
  }
  if (b.nrnp) {
    add('nemoci_z_povolani_neinfekcni_kraje', 'nemoci_z_povolani_neinfekcni', 'Neinfekční nemoci z povolání na 100 tis. pojištěnců (kraj vzniku)', 'případů / 100 tis. pojištěnců', b.nrnp.posledni_rok, 'context_dependent',
      map(k => b.nrnp.kraje[k].neinfekcni), { country_avg: b.nrnp.neinfekcni_cz.at(-1)?.value, note: 'Rozdíl celkové incidence a kapitoly V (přenosné nemoci) z datového souhrnu NZIP; kraj = místo vzniku nemoci, ne bydliště.', source: SRC.nrnp.name });
  }
  return ds;
}

// Datasety z regions.json, se kterými hledáme souvislosti (už v repu jsou).
// Jen sady s dohledatelným zdrojem. Kouření a obezita za kraje zdroj nemají. PM2,5 už zdroj má, ale je to pětiletý průměr; přidat jen s novým během a opravou článků.
const KONTEXT_DS = [
  'vakcinace_mmr_deti_kraje', 'vakcinace_chripka_65_kraje', 'prijem_disponibilni_kraje',
  'ohrozeni_chudobou_kraje', 'nadeje_doziti_muzi', 'predcasna_umrtnost_75_kraje', 'lekari_per_1000',
  'hospitalizace_acsc_kraje', 'kojenecka_umrtnost_kraje',
];

export function buildSouvislosti(nove, existujici) {
  const vec = d => KODY.map(k => d.regions.find(r => r.code === k)?.value ?? null);
  const kontext = existujici.filter(d => KONTEXT_DS.includes(d.id));
  const all = [...nove.map(d => ({ d, nove: true })), ...kontext.map(d => ({ d, nove: false }))];
  const pary = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      if (!all[i].nove && !all[j].nove) continue; // páry jen se zapojením nového ukazatele
      const a = vec(all[i].d); const b2 = vec(all[j].d);
      const idx = KODY.map((_, k) => k).filter(k => a[k] != null && b2[k] != null);
      if (idx.length < 12) continue;
      const xa = idx.map(k => a[k]); const xb = idx.map(k => b2[k]);
      const rho = spearman(xa, xb);
      pary.push({ a: all[i].d.id, a_nazev: all[i].d.name, b: all[j].d.id, b_nazev: all[j].d.name, n: idx.length, rho: r2(rho), p: permutationP(xa, xb) });
    }
  }
  const q = bhQ(pary.map(p => p.p));
  pary.forEach((p, i) => { p.p = Math.round(p.p * 1e4) / 1e4; p.q = Math.round(q[i] * 1e4) / 1e4; });
  pary.sort((x, y) => Math.abs(y.rho) - Math.abs(x.rho));
  return { metoda: 'Spearmanovo rho přes 14 krajů; p-hodnota permutačním testem (4 000 permutací), q-hodnota po korekci Benjamini–Hochberg na všechny testované páry.', testovano: pary.length, pary };
}

/** Matice kraj × ukazatel: hodnota, pořadí (1 = nejlepší) a „horší třetina". */
export function buildMatice(datasets) {
  const sl = datasets.filter(d => d.direction !== 'context_dependent');
  const kraje = Object.fromEntries(KODY.map(k => [k, { nazev: KRAJE[k], hodnoty: {}, horsi_tretina: 0, ukazatelu: 0 }]));
  for (const d of sl) {
    const vals = d.regions.filter(r => r.value != null);
    const sorted = [...vals].sort((a, b) => (d.direction === 'lower_is_better' ? a.value - b.value : b.value - a.value));
    sorted.forEach((r, i) => {
      kraje[r.code].hodnoty[d.id] = { hodnota: r.value, poradi: i + 1, z: vals.length };
      kraje[r.code].ukazatelu++;
      if (i >= Math.ceil((vals.length * 2) / 3)) kraje[r.code].horsi_tretina++;
    });
  }
  return { ukazatele: sl.map(d => ({ id: d.id, nazev: d.name, jednotka: d.unit, smer: d.direction, rok: d.year, prumer: d.country_avg })), kraje };
}

const CHYBI = [
  { co: 'Kvalita pitné vody po zásobovaných oblastech (IS PiVo)', kdo: 'MZd ČR (provozovatel), SZÚ (zpracovatel)', stav: 'Do IS PiVo jdou ze zákona všechny rozbory pitné vody (za rok 2024 přes 1,47 mil. hodnot), veřejně vychází jen roční souhrnná zpráva SZÚ v PDF. SZÚ žádost o data v roce 2025 odmítl s odkazem na práva pořizovatele databáze a odkázal na MZd.' },
  { co: 'Výkon státního zdravotního dozoru po krajských hygienických stanicích', kdo: 'KHS → MZd (statistický výkaz H (MZ) 2-01)', stav: 'Každá KHS ročně vykazuje počty rozhodnutí a stanovisek, vybraných výkonů státního zdravotního dozoru a zaměstnanců. Výkaz se sbírá, ale ve srovnatelné podobě po stanicích jsme ho zveřejněný nenašli; každá KHS píše vlastní výroční zprávu jinak.' },
  { co: 'Výsledky kontrol letních táborů', kdo: 'KHS (geoportál MZd, vrstva LetniTabory_View)', stav: 'Seznam táborů s výsledkem poslední kontroly je na mapě MZd jen v sezóně; mimo ni je vrstva prázdná a starší sezóny na geoportálu nejsou.' },
  { co: 'Legionely v teplé vodě nemocnic, domovů a bazénů', kdo: 'KHS (dozor), provozovatelé (vlastní kontroly)', stav: 'Výsledky kontrol vody jsou jen v protokolech KHS. Počty nemocných legionelózou zveřejňuje SZÚ v ročních tabulkách (A48.1), otevřená data ISIN mají jen souhrnný kód A48. Kde se legionely ve vodě našly, z žádného z těch zdrojů nezjistíte.' },
  { co: 'Kategorizace prací po krajích', kdo: 'ÚZIS (KAPR)', stav: 'Datový souhrn NZIP má jen celou ČR a odvětví; registr přitom zná kraj i zaměstnavatele.' },
];

// Blok výpočtu → cesta v data/ochrana-zdravi.json (pro převzetí při výpadku zdroje).
const BLOK_V_PAGE = {
  isin: ['infekce'], koupaci: ['koupaci_vody'], ari: ['respirace', 'ari'], ili: ['respirace', 'ili'],
  hluk: ['hluk'], kapr: ['prace', 'kapr'], nrnp: ['prace', 'nrnp'], voda: ['voda'],
};
const getPath = (o, p) => p.reduce((x, k) => (x == null ? x : x[k]), o);

/**
 * Doplní bloky, které se v tomto běhu nespočítaly (zdroj selhal), z předchozího
 * snímku stránky. Vrací i čas stažení každého bloku.
 */
export function mergeLastGood(b, prevPage, fetchedAt) {
  const out = { ...b };
  const aktualizace = {};
  for (const [k, p] of Object.entries(BLOK_V_PAGE)) {
    if (out[k] != null) { aktualizace[k] = fetchedAt; continue; }
    const prev = getPath(prevPage, p);
    if (prev != null) { out[k] = prev; aktualizace[k] = prevPage?.aktualizace?.[k] ?? prevPage?.generated_at ?? null; }
  }
  return { b: out, aktualizace };
}

const readJson = (f, fb) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } };

export function build({ raw = JSON.parse(fs.readFileSync(RAW, 'utf8')), write = true, prevPage = readJson(PAGE_FILE, null), prevExtracts = readJson(EXTRACT, null) } = {}) {
  const pop = makePop(raw.voda?.vodovody?.['Střední stav obyvatel']);
  const fresh = {
    isin: isinBlok(raw, pop),
    koupaci: koupaciBlok(raw),
    ari: respBlok(raw, 'ari'),
    ili: respBlok(raw, 'ili'),
    hluk: hlukBlok(raw, pop),
    kapr: kaprBlok(raw),
    nrnp: nrnpBlok(raw),
    voda: vodaBlok(raw),
  };
  const { b, aktualizace } = mergeLastGood(fresh, prevPage, raw.fetched_at);
  // Extrakty: nové přepíší staré, ale indikátor, který se tentokrát nespočítal, zůstane.
  const extracts = { ...(prevExtracts?.indicators ?? {}), ...buildExtracts(fresh, raw.fetched_at) };
  const regional = buildRegional(b);

  const regions = JSON.parse(fs.readFileSync(REG_FILE, 'utf8'));
  const souvislosti = buildSouvislosti(regional, regions.datasets);
  const matice = buildMatice(regional);

  const page = {
    generated_at: raw.fetched_at,
    aktualizace,
    zdroje: SRC,
    chyby_zdroju: raw.errors ?? [],
    respirace: { ari: b.ari, ili: b.ili },
    infekce: b.isin,
    koupaci_vody: b.koupaci,
    hluk: b.hluk,
    prace: { kapr: b.kapr, nrnp: b.nrnp },
    voda: b.voda,
    matice,
    souvislosti: { ...souvislosti, pary: souvislosti.pary.slice(0, 40) },
    chybi: CHYBI,
  };

  if (write) {
    fs.writeFileSync(EXTRACT, JSON.stringify({ fetched_at: raw.fetched_at, indicators: extracts }, null, 2) + '\n');
    fs.writeFileSync(PAGE_FILE, JSON.stringify(page) + '\n');
    for (const d of regional) {
      const i = regions.datasets.findIndex(x => x.id === d.id);
      if (i >= 0) regions.datasets[i] = d; else regions.datasets.push(d);
    }
    regions.generated_at = new Date().toISOString();
    fs.writeFileSync(REG_FILE, JSON.stringify(regions, null, 2) + '\n');
    applyToIndicators(extracts);
  }
  return { b, extracts, regional, souvislosti, matice, page };
}

/**
 * Zapíše extrakty do data/indicators.json. Existující indikátor dostane živou
 * hodnotu; chybějící se založí z metodické karty stejnou cestou jako v transformu
 * (buildIndicator → extractFromOchranaZdravi), takže čtvrtletní transform ho
 * pak udržuje sám. Indikátor bez karty se nezaloží.
 */
export function applyToIndicators(extracts, file = IND_FILE, cardsDir = path.join(ROOT, 'indicators')) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  let upd = 0;
  let added = 0;
  for (const ind of data.indicators) {
    const e = extracts[ind.id];
    if (!e) continue;
    Object.assign(ind, { value: e.value, year: e.year, trend: e.trend });
    ind.source = { name: e.source.name, url: e.source.url, fetched_at: e.fetched_at, origin: 'live' };
    upd++;
  }
  const have = new Set(data.indicators.map(i => i.id));
  for (const id of Object.keys(extracts)) {
    if (have.has(id)) continue;
    const cardFile = path.join(cardsDir, `${id}.json`);
    if (!fs.existsSync(cardFile)) continue;
    const card = { ...JSON.parse(fs.readFileSync(cardFile, 'utf8')), _method_card_path: `indicators/${id}.json` };
    const entry = buildIndicator(card, {});
    if (entry.value == null) continue;
    data.indicators.push(entry);
    added++;
  }
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  console.log(`[ochrana-zdravi] indicators.json: aktualizováno ${upd}, nově založeno ${added}`);
  return { upd, added };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { extracts, regional, souvislosti } = build();
  console.log(`[ochrana-zdravi] extrakty: ${Object.keys(extracts).length}, krajské datasety: ${regional.length}, testované páry: ${souvislosti.testovano}`);
}
