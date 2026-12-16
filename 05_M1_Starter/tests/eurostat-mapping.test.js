// Tests for ingest/mapping/eurostat_codes.json — validates that filter dimensions
// match Eurostat schema. Prevents regression of the May 2026 bug where:
//   - hlth_hlye used age=Y65, indic_he=F (both invalid → HTTP 400)
//   - hlth_silc_08 used quant_inc=TOTAL (wrong dim name) and reason=TOOEXP_FAR_WAIT/TOOEFW
//     (neither exists in the live 'reason' code list; correct summary code is TXP_TFAR_WLIST)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { aggregateAnnualMean, applyDerive, deriveCategories, fetchEurostatIndicator } from '../ingest/fetchers/eurostat.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAPPING = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'ingest', 'mapping', 'eurostat_codes.json'), 'utf8')
);

test('hlth_hlye: hlth_hle uses HLY_Y* / LE_Y* codes + unit=YR (Eurostat 2026 schéma)', () => {
  const m = MAPPING.indicators.nadeje_doziti_zdravi_65;
  assert.equal(m.dataset, 'hlth_hlye');
  // Eurostat restrukturalizoval hlth_hlye 2026: dimenze indic_he→hlth_hle,
  // kód HLY_65→HLY_Y65; roky vyžadují unit=YR (jinak vrací % nebo HTTP 400).
  assert.equal(m.filter_extra.indic_he, undefined, 'dimenze indic_he byla nahrazena hlth_hle');
  const indic = m.filter_extra.hlth_hle;
  assert.match(indic, /^(HLY_Y|LE_Y|HLY_LE_Y)(0|50|65)(_PC)?$/, `hlth_hle=${indic} not in valid set`);
  assert.equal(m.filter_extra.unit, 'YR', 'hlth_hlye vyžaduje unit=YR pro počet let');
});

test('hlth_hlye: no separate age dimension (age is encoded in indic_he)', () => {
  const m = MAPPING.indicators.nadeje_doziti_zdravi_65;
  assert.equal(m.filter_extra.age, undefined,
    'hlth_hlye does not have an "age" dimension; setting it causes HTTP 400');
});

test('hlth_silc_08: income dimension is quant_inc (not quantile)', () => {
  const m = MAPPING.indicators.unmet_need_medical;
  assert.equal(m.dataset, 'hlth_silc_08');
  // Ověřeno živě 2026-12-16: dimenze je quant_inc, quantile=TOTAL vrací HTTP 400.
  assert.equal(m.filter_extra.quantile, undefined,
    'Eurostat hlth_silc_08 dimension is named "quant_inc"; "quantile" returns HTTP 400');
  assert.equal(m.filter_extra.quant_inc, 'TOTAL');
});

test('hlth_silc_08: reason uses valid code (TXP_TFAR_WLIST)', () => {
  const m = MAPPING.indicators.unmet_need_medical;
  // Skutečné kódy dimenze 'reason' v živém datasetu hlth_silc_08 (ověřeno 2026-06-01):
  // TXP, TFAR, TXP_TFAR_WLIST, NTIME, NUMT_ND, NOKNOW, WAITING, FEAR, HOPING, OTH.
  // Souhrnný kód „too expensive / too far / waiting list" je TXP_TFAR_WLIST.
  const valid = ['TXP', 'TFAR', 'TXP_TFAR_WLIST', 'NTIME', 'NUMT_ND', 'NOKNOW', 'WAITING', 'FEAR', 'HOPING', 'OTH'];
  assert.ok(valid.includes(m.filter_extra.reason),
    `reason=${m.filter_extra.reason} not in Eurostat schema (${valid.join('|')})`);
});

test('all mappings have dataset, country_dim, cz_code', () => {
  for (const [id, m] of Object.entries(MAPPING.indicators)) {
    assert.ok(m.dataset, `${id}: missing dataset`);
    assert.ok(m.country_dim, `${id}: missing country_dim`);
    assert.ok(m.cz_code, `${id}: missing cz_code`);
  }
});

// --- Dávka G (2026-07-06): treatable/preventable mortalita, zubní péče, potraty ---

test('mortalita_lecitelna: hlth_cd_apr, mortalit=TRT, icd10=TOTAL', () => {
  const m = MAPPING.indicators.mortalita_lecitelna;
  assert.equal(m.dataset, 'hlth_cd_apr');
  assert.equal(m.filter_extra.mortalit, 'TRT');
  assert.equal(m.filter_extra.icd10, 'TOTAL');
  assert.equal(m.filter_extra.unit, 'RT');
  assert.equal(m.eu_code, 'EU27_2020');
});

test('mortalita_preventabilni: hlth_cd_apr, mortalit=PRVT (ne TRT)', () => {
  const m = MAPPING.indicators.mortalita_preventabilni;
  assert.equal(m.dataset, 'hlth_cd_apr');
  assert.equal(m.filter_extra.mortalit, 'PRVT');
  assert.equal(m.filter_extra.icd10, 'TOTAL');
  assert.equal(m.filter_extra.unit, 'RT');
});

test('nesplnena_potreba_zubni_pece: hlth_silc_09, souhrnný reason TXP_TFAR_WLIST', () => {
  const m = MAPPING.indicators.nesplnena_potreba_zubni_pece;
  assert.equal(m.dataset, 'hlth_silc_09');
  assert.equal(m.filter_extra.reason, 'TXP_TFAR_WLIST');
  assert.equal(m.filter_extra.age, 'Y_GE16');
  // POZOR: na rozdíl od hlth_silc_08 (medical) používá hlth_silc_09 (dental)
  // příjmovou dimenzi "quant_inc", NE "quantile" — quantile=TOTAL vracelo HTTP 400
  // (ověřeno živě proti API 2026-07-23). Sourozenecké datasety mají různá jména dimenze.
  assert.equal(m.filter_extra.quantile, undefined,
    'hlth_silc_09 dimension is "quant_inc", not "quantile"');
  assert.equal(m.filter_extra.quant_inc, 'TOTAL');
  assert.equal(m.filter_extra.unit, 'PC');
});

test('plodnost_mladistvych_15_19: demo_frate, scale 1000 (na ženu → na 1000 žen)', () => {
  const m = MAPPING.indicators.plodnost_mladistvych_15_19;
  assert.equal(m.dataset, 'demo_frate');
  assert.equal(m.filter_extra.age, 'Y15-19');
  assert.equal(m.filter_extra.unit, 'NR');
  // demo_frate vrací plodnost jako „počet na ženu" (0,00563) — scale ×1000 dá
  // konvenční „na 1000 žen" (5,6). round:1 sjednocuje s článkem/claimy.
  assert.equal(m.scale, 1000);
  assert.equal(m.round, 1);
});

test('umela_preruseni_tehotenstvi: demo_fabortind, ABORTRT, bez eu_code (context_dependent)', () => {
  const m = MAPPING.indicators.umela_preruseni_tehotenstvi;
  assert.equal(m.dataset, 'demo_fabortind');
  assert.equal(m.filter_extra.indic_de, 'ABORTRT');
  assert.equal(m.filter_extra.unit, 'RT');
  // Kontextový indikátor → žádný EU agregát (jinak by fetcher zbytečně tahal EU řadu).
  assert.equal(m.eu_code, undefined);
});

test('nadumrtnost: demo_mexrt, aggregate=annual_mean (měsíční → roční)', () => {
  const m = MAPPING.indicators.nadumrtnost;
  assert.equal(m.dataset, 'demo_mexrt');
  assert.equal(m.aggregate, 'annual_mean');
  assert.equal(m.min_periods, 12);
  assert.equal(m.filter_extra.unit, 'PC');
});

test('aggregateAnnualMean: průměruje měsíce, vynechá neúplné roky', () => {
  // 2024 = 12 měsíců (kompletní), 2025 = jen 2 měsíce (neúplný → vynechán)
  const obs = [];
  for (let mo = 1; mo <= 12; mo++) obs.push({ geo: 'CZ', time: `2024-${String(mo).padStart(2, '0')}`, value: mo <= 6 ? 2 : 4 });
  obs.push({ geo: 'CZ', time: '2025-01', value: 10 });
  obs.push({ geo: 'CZ', time: '2025-02', value: 12 });
  const out = aggregateAnnualMean(obs, 'geo', { minPeriods: 12 });
  assert.equal(out.length, 1, 'jen kompletní rok 2024');
  assert.equal(out[0].time, '2024');
  assert.equal(out[0].value, 3); // průměr (2×6 + 4×6)/12 = 3
});

// --- Dávka seed → live (2026-12-16): odvozené ukazatele a strop roku ---

test('applyDerive diff: rozdíl QU1 − QU5 po (země, rok), neúplné páry zahodí', () => {
  const obs = [
    { geo: 'CZ', time: '2025', quant_inc: 'QU1', value: 26.6 },
    { geo: 'CZ', time: '2025', quant_inc: 'QU5', value: 11.2 },
    { geo: 'CZ', time: '2024', quant_inc: 'QU1', value: 23.7 }, // chybí QU5 → pryč
    { geo: 'EU27_2020', time: '2025', quant_inc: 'QU1', value: 24.6 },
    { geo: 'EU27_2020', time: '2025', quant_inc: 'QU5', value: 11.1 },
  ];
  const out = applyDerive(obs, 'geo', { type: 'diff', dim: 'quant_inc', minuend: ['QU1'], subtrahend: ['QU5'], round: 1 });
  assert.equal(out.length, 2);
  assert.deepEqual(out.find(o => o.geo === 'CZ'), { geo: 'CZ', time: '2025', value: 15.4 });
  assert.equal(out.find(o => o.geo === 'EU27_2020').value, 13.5);
});

test('applyDerive ratio: podíl součtu věkových skupin na celku (×100)', () => {
  const mk = (age, value) => ({ geo: 'CZ', time: '2024', age, value });
  const obs = [mk('TOTAL', 87159), mk('Y55-64', 18300), mk('Y65-74', 5254), mk('Y_GE75', 718), mk('Y25-34', 9522)];
  const out = applyDerive(obs, 'geo', {
    type: 'ratio', dim: 'age', numerator: ['Y55-64', 'Y65-74', 'Y_GE75'], denominator: ['TOTAL'], scale: 100, round: 1,
  });
  assert.deepEqual(out, [{ geo: 'CZ', time: '2024', value: 27.8 }]);
});

test('applyDerive: neznámý typ vyhodí chybu, chybějící kategorie pár zahodí', () => {
  const obs = [{ geo: 'CZ', time: '2024', age: 'TOTAL', value: 1 }];
  assert.deepEqual(applyDerive(obs, 'geo', { type: 'ratio', dim: 'age', numerator: ['X'], denominator: ['TOTAL'] }), []);
  assert.throws(() => applyDerive([{ geo: 'CZ', time: '2024', age: 'TOTAL', value: 1 }], 'geo',
    { type: 'nic', dim: 'age', minuend: ['TOTAL'], subtrahend: [] }), /Neznámý typ derive/);
});

test('deriveCategories: sjednocení kategorií bez duplicit', () => {
  assert.deepEqual(deriveCategories({ type: 'diff', dim: 'q', minuend: ['QU1'], subtrahend: ['QU5'] }), ['QU1', 'QU5']);
  assert.deepEqual(deriveCategories({ type: 'ratio', dim: 'a', numerator: ['A', 'B'], denominator: ['A'] }), ['A', 'B']);
});

test('derive mappingy: dimenze odvození není zároveň pevný filtr', () => {
  for (const [id, m] of Object.entries(MAPPING.indicators)) {
    if (!m.derive) continue;
    assert.ok(['diff', 'ratio'].includes(m.derive.type), `${id}: derive.type`);
    assert.equal(m.filter_extra?.[m.derive.dim], undefined, `${id}: ${m.derive.dim} se nesmí zadávat ve filter_extra`);
  }
});

test('fetchEurostatIndicator: derive diff + URL nese obě kategorie, max_year ořízne novější rok', async () => {
  const fixture = {
    id: ['quant_inc', 'geo', 'time'],
    size: [2, 1, 2],
    dimension: {
      quant_inc: { category: { index: { QU1: 0, QU5: 1 } } },
      geo: { category: { index: { CZ: 0 } } },
      time: { category: { index: { '2024': 0, '2025': 1 } } },
    },
    value: [23.7, 26.6, 12.4, 11.2],
  };
  const mapping = {
    dataset: 'hlth_silc_12', country_dim: 'geo', cz_code: 'CZ',
    filter_extra: { sex: 'T' },
    derive: { type: 'diff', dim: 'quant_inc', minuend: ['QU1'], subtrahend: ['QU5'], round: 1 },
  };
  let seenUrl = '';
  const fetchImpl = async (url) => { seenUrl = url; return { ok: true, status: 200, async json() { return fixture; }, async text() { return JSON.stringify(fixture); } }; };
  const r = await fetchEurostatIndicator('derive_test', mapping, { fetchImpl, sleepImpl: async () => {}, force: true });
  assert.ok(seenUrl.includes('quant_inc=QU1') && seenUrl.includes('quant_inc=QU5'));
  assert.deepEqual(r.cz, { year: 2025, value: 15.4 });
  const r2 = await fetchEurostatIndicator('derive_test2', { ...mapping, max_year: 2024 }, { fetchImpl, sleepImpl: async () => {}, force: true });
  assert.deepEqual(r2.cz, { year: 2024, value: 11.3 });
});

test('nově napojené Eurostat ukazatele mají očekávané datasety a filtry', () => {
  const I = MAPPING.indicators;
  assert.equal(I.mamografy_per_100k.filter_extra.facility, 'MAMMO');
  assert.equal(I.mri_vysetreni_per_1000.scale, 0.01);
  assert.equal(I.fyzioterapeuti_per_100k.filter_extra.med_spec, 'PHYSIO');
  assert.equal(I.porodni_asistentky_per_100k.filter_extra.med_spec, 'MWS');
  assert.equal(I.porodni_asistentky_per_100k.eu_code, undefined, 'Eurostat nepublikuje EU27 pro MWS');
  assert.equal(I.predcasna_umrti_pm25.filter_extra.airpol, 'PM2_5');
  assert.equal(I.zdravotni_info_online.max_year, 2024, 'CZ 2025 má příznak zlomu řady');
  assert.equal(I.mortalita_karcinom_delozniho_hrdla.filter_extra.icd10, 'C53');
  assert.equal(I.mortalita_karcinom_delozniho_hrdla.filter_extra.sex, 'F');
  assert.equal(I.pci_koronarni_intervence_100k.dataset, 'hlth_co_proc3');
  assert.equal(I.jednodenni_chirurgie_triselna_kyla.derive.numerator[0], 'DAY');
});
