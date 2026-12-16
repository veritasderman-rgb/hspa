// Testy NZIP open-data fetcheru (ingest/fetchers/nzip_opendata.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { aggregateCsvStream } from '../ingest/fetchers/nzip_opendata.js';

function fakeFetchCsv(csv) {
  return async () => ({ ok: true, status: 200, body: Readable.from([csv]) });
}

test('aggregateCsvStream: microdata_ratio — podíl řádků s flagem za rok', async () => {
  const csv = [
    'id,rok,flag',
    '1,2023,1', '2,2023,0', '3,2023,1', '4,2023,1',  // 3/4 = 75 %
    '5,2022,1', '6,2022,0',                           // 1/2 = 50 %
  ].join('\n');
  const r = await aggregateCsvStream('x', {
    mode: 'microdata_ratio', year_col: 'rok', flag_col: 'flag', flag_value: '1', decimals: 1,
  }, { fetchImpl: fakeFetchCsv(csv) });
  assert.deepEqual(r.trend, [{ year: 2022, value: 50 }, { year: 2023, value: 75 }]);
  assert.deepEqual(r.cz, { value: 75, year: 2023 });
});

test('aggregateCsvStream: aggregate_ratio — num/denom za rok', async () => {
  const csv = ['rok,vys,pop', '2023,30,100', '2023,20,100', '2022,10,100'].join('\n');
  const r = await aggregateCsvStream('x', {
    mode: 'aggregate_ratio', year_col: 'rok', num_col: 'vys', denom_col: 'pop', decimals: 1,
  }, { fetchImpl: fakeFetchCsv(csv) });
  // 2023: (30+20)/(100+100)=25 %; 2022: 10/100=10 %
  assert.deepEqual(r.cz, { value: 25, year: 2023 });
});

test('aggregateCsvStream: aggregate_sum s filtrem', async () => {
  const csv = ['rok,typ,n', '2023,A,5', '2023,B,7', '2023,A,3'].join('\n');
  const r = await aggregateCsvStream('x', {
    mode: 'aggregate_sum', year_col: 'rok', value_col: 'n', filter_col: 'typ', filter_value: 'A', decimals: 0,
  }, { fetchImpl: fakeFetchCsv(csv) });
  assert.equal(r.cz.value, 8); // 5+3
});

test('aggregateCsvStream: microdata_coverage — 2letý interval s věkovým filtrem', async () => {
  const { aggregateCsvStream } = await import('../ingest/fetchers/nzip_opendata.js');
  const { Readable } = await import('node:stream');
  const fake = (csv) => async () => ({ ok: true, status: 200, body: Readable.from([csv]) });
  // osoba 1 (vek 30): prohlídka 2022 → pokrytá i 2023 (okno 2). osoba 2 (vek 40): jen 2023.
  // osoba 3 (vek 10): dítě, vyfiltrováno min_age 18.
  const csv = [
    'id_pacient,rok,vek,preventivni_prohlidka_PL',
    '1,2022,30,1', '1,2023,31,0',
    '2,2022,40,0', '2,2023,41,1',
    '3,2023,10,1',
  ].join('\n');
  const r = await aggregateCsvStream('x', {
    mode: 'microdata_coverage', year_col: 'rok', id_col: 'id_pacient', age_col: 'vek',
    min_age: 18, coverage_window: 2, flag_col: 'preventivni_prohlidka_PL', flag_value: '1', decimals: 1,
  }, { fetchImpl: fake(csv) });
  // 2023: přítomni 18+ = {1,2}; pokrytí: osoba1 (prohlídka 2022) ✓, osoba2 (2023) ✓ → 100 %
  assert.equal(r.cz.year, 2023);
  assert.equal(r.cz.value, 100);
  // 2022: přítomni {1,2}; pokrytí: osoba1 ✓ (2022), osoba2 ✗ → 50 %
  assert.deepEqual(r.trend.find(t => t.year === 2022), { year: 2022, value: 50 });
});

test('aggregateCsvStream: microdata_ratio respektuje min_age filtr', async () => {
  const { aggregateCsvStream } = await import('../ingest/fetchers/nzip_opendata.js');
  const { Readable } = await import('node:stream');
  const fake = (csv) => async () => ({ ok: true, status: 200, body: Readable.from([csv]) });
  const csv = ['rok,vek,flag', '2023,30,1', '2023,40,0', '2023,10,1'].join('\n'); // dítě vyfiltrováno
  const r = await aggregateCsvStream('x', {
    mode: 'microdata_ratio', year_col: 'rok', age_col: 'vek', min_age: 18, flag_col: 'flag', flag_value: '1', decimals: 1,
  }, { fetchImpl: fake(csv) });
  assert.equal(r.cz.value, 50); // 1 z 2 dospělých
});

test('splitCsvLine: uvozovky s čárkou uvnitř pole a BOM', async () => {
  const { splitCsvLine } = await import('../ingest/fetchers/nzip_opendata.js');
  assert.deepEqual(splitCsvLine('﻿"rok","kraj"', ','), ['rok', 'kraj']);
  assert.deepEqual(
    splitCsvLine('17,Re-hosp,3.a. X,"Počet pacientů, kteří do 30 dní",2021,797,', ','),
    ['17', 'Re-hosp', '3.a. X', 'Počet pacientů, kteří do 30 dní', '2021', '797', ''],
  );
  assert.deepEqual(splitCsvLine('"a ""b""",c', ','), ['a "b"', 'c']);
});

test('aggregateCsvStream: filters (prefix + values) nad kvotovaným CSV s BOM', async () => {
  const csv = [
    '﻿diagnoza,ukazatel,rok,podil',
    '3.a. Schizofrenie (F20),"Procentuální podíl rehospitalizací do 30 dní od ukončení, z celkových",2021,15.60297572',
    '3.a. Schizofrenie (F20),"Procentuální podíl rehospitalizací do 7 dní od ukončení, z celkových",2021,5.1',
    '3.b. Jiné,"Procentuální podíl rehospitalizací do 30 dní od ukončení, z celkových",2021,9.9',
  ].join('\n');
  const r = await aggregateCsvStream('x', {
    mode: 'aggregate_sum', year_col: 'rok', value_col: 'podil', decimals: 1,
    filters: [
      { col: 'diagnoza', prefix: '3.a.' },
      { col: 'ukazatel', prefix: 'Procentuální podíl rehospitalizací do 30 dní' },
    ],
  }, { fetchImpl: fakeFetchCsv(csv) });
  assert.deepEqual(r.cz, { value: 15.6, year: 2021 });

  const r2 = await aggregateCsvStream('x', {
    mode: 'aggregate_sum', year_col: 'rok', value_col: 'n', decimals: 0,
    filters: [{ col: 'typ', values: ['A', 'C'] }],
  }, { fetchImpl: fakeFetchCsv(['rok,typ,n', '2023,A,5', '2023,B,7', '2023,C,3'].join('\n')) });
  assert.equal(r2.cz.value, 8);
});

test('aggregateCsvStream: filtr na neexistující sloupec selže nahlas', async () => {
  await assert.rejects(aggregateCsvStream('x', {
    mode: 'aggregate_sum', year_col: 'rok', value_col: 'n', filter_col: 'neni', filter_value: '1',
  }, { fetchImpl: fakeFetchCsv('rok,n\n2023,1') }), /neni/);
});

test('resolveCsvUrl: csv_url > dist_id+file > discovery', async () => {
  const { resolveCsvUrl } = await import('../ingest/fetchers/nzip_opendata.js');
  assert.equal(await resolveCsvUrl({ csv_url: 'https://x/a.csv', dist_id: 1, file: 'b.csv' }), 'https://x/a.csv');
  assert.equal(await resolveCsvUrl({ dist_id: 65, file: 'f.csv' }), 'https://data.mzcr.cz/data/distribuce/65/f.csv');
  await assert.rejects(resolveCsvUrl({}), /csv_url/);
  const html = '<a href="https://data.mzcr.cz/data/distribuce/64/x.csv">CSV</a>';
  const fetchImpl = async () => ({ ok: true, status: 200, text: async () => html, headers: new Map() });
  assert.equal(await resolveCsvUrl({ nzip_id: 2057 }, { fetchImpl }), 'https://data.mzcr.cz/data/distribuce/64/x.csv');
});

test('applyPopulationDenominator: přepočet na 1000 obyvatel s year_offset', async () => {
  const { applyPopulationDenominator } = await import('../ingest/fetchers/nzip_opendata.js');
  const js = {
    version: '2.0', class: 'dataset', id: ['age', 'time'], size: [2, 2],
    dimension: { age: { category: { index: { Y65: 0, Y_OPEN: 1 } } }, time: { category: { index: { 2024: 0, 2025: 1 } } } },
    value: [100, 150, 900, 850], // 2024: 1000, 2025: 1000
  };
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => js, text: async () => JSON.stringify(js), headers: new Map() });
  const r = await applyPopulationDenominator(
    [{ year: 2023, value: 50 }, { year: 2024, value: 60 }],
    { eurostat_url: 'https://x', year_offset: 1, scale: 1000 }, { fetchImpl });
  // 2023 → jmenovatel 2024 (1000) → 50; 2024 → jmenovatel 2025 (1000) → 60
  assert.deepEqual(r.trend, [{ year: 2023, value: 50 }, { year: 2024, value: 60 }]);
  assert.deepEqual(r.cz, { value: 60, year: 2024 });
});

test('aggregateCsvStream: .csv.gz se rozbalí a aggregate_sum škáluje (scale 0.001 → tisíce)', async () => {
  const { gzipSync } = await import('node:zlib');
  const csv = ['"rok","mesic","pocet_pacientodnu"', '2024,1,600000', '2024,2,450015', '2023,1,1007775'].join('\n');
  const fetchImpl = async () => ({ ok: true, status: 200, body: Readable.from([gzipSync(csv)]) });
  const r = await aggregateCsvStream('https://data.mzcr.cz/data/distribuce/435/x.csv.gz', {
    mode: 'aggregate_sum', year_col: 'rok', value_col: 'pocet_pacientodnu', scale: 0.001, decimals: 1,
  }, { fetchImpl });
  assert.deepEqual(r.trend, [{ year: 2023, value: 1007.8 }, { year: 2024, value: 1050 }]);
  assert.deepEqual(r.cz, { value: 1050, year: 2024 });
});

test('mapping: pacienti_osetreni_zzs a kojeni_pri_propusteni míří na distribuce data.mzcr.cz', async () => {
  const { loadNzipMapping, resolveCsvUrl } = await import('../ingest/fetchers/nzip_opendata.js');
  const m = loadNzipMapping();
  assert.equal(await resolveCsvUrl(m.pacienti_osetreni_zzs),
    'https://data.mzcr.cz/data/distribuce/435/Otevrena-data-NR-04-22-pacienti-zdravotnicka-zachranna-sluzba.csv.gz');
  assert.equal(m.pacienti_osetreni_zzs.scale, 0.001);
  assert.equal(await resolveCsvUrl(m.kojeni_pri_propusteni),
    'https://data.mzcr.cz/data/distribuce/466/Otevrena-data-NR-10-13-novorozenci-cesko.csv.gz');
  assert.equal(m.kojeni_pri_propusteni.mode, 'microdata_ratio');
  assert.equal(m.kojeni_pri_propusteni.flag_col, 'propusteni_vyziva');
});

test('aggregateCsvStream: výpadek stahování .csv.gz uprostřed souboru skončí odchytitelnou chybou', async () => {
  const { gzipSync } = await import('node:zlib');
  const { Readable: R } = await import('node:stream');
  const buf = gzipSync('rok,pocet\n2020,1\n2021,2\n'.repeat(2000));
  const body = new R({ read() {} });
  body.push(buf.subarray(0, 50));
  setTimeout(() => body.destroy(new Error('ECONNRESET')), 10);
  await assert.rejects(
    aggregateCsvStream('https://example.test/x.csv.gz',
      { mode: 'aggregate_sum', year_col: 'rok', value_col: 'pocet' },
      { fetchImpl: async () => ({ ok: true, body }) }),
    /ECONNRESET/,
  );
});
