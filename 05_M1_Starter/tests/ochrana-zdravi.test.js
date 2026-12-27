// Testy modulu Ochrana veřejného zdraví:
//   ingest/fetchers/ochrana_zdravi.js  (parsery, ArcGIS stránkování, agregace ISIN)
//   ingest/build_ochrana_zdravi.js     (statistika, matice, souvislosti)
//   ingest/transform.js                (extractFromOchranaZdravi)
//
// Bez sítě, bez zápisu do data/ a do ingest/cache: HTTP je mockované, cache
// (audit.log) míří do HSPA_CACHE_DIR, extrakt pro transform běží v podprocesu
// s vlastním dočasným adresářem.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Izolace cache dřív, než se naimportují moduly čtoucí CONFIG (audit log z fetchWithRetry).
if (!process.env.HSPA_CACHE_DIR) {
  process.env.HSPA_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hspa-oz-test-'));
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const F = await import('../ingest/fetchers/ochrana_zdravi.js');
const B = await import('../ingest/build_ochrana_zdravi.js');
const { getPopulation } = await import('../ingest/lib/population.js');

const {
  krajKod, parseDatum, splitCsvLine, arcgisQueryAll, aggregateIsin,
  parseKaprVyvoj, parseKaprNace, parseNrnp, parseCsuZpr, KRAJE, SOURCES,
} = F;
const {
  ranks, spearman, pearson, permutationP, bhQ, quantile, tydenVSezone,
  makePop, buildMatice, buildSouvislosti,
} = B;

const KODY = Object.keys(KRAJE);
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

// ============================================================
// fetchers/ochrana_zdravi.js
// ============================================================

test('krajKod: různé tvary názvu kraje', () => {
  assert.equal(krajKod('Hlavní město Praha'), 'CZ010');
  assert.equal(krajKod('Praha'), 'CZ010');
  assert.equal(krajKod('Kraj Vysočina'), 'CZ063');
  assert.equal(krajKod('Vysočina'), 'CZ063');
  assert.equal(krajKod('Olomoucký kraj'), 'CZ071');
  assert.equal(krajKod('Olomoucký'), 'CZ071');
  assert.equal(krajKod('  olomoucký KRAJ '), 'CZ071');
  assert.equal(krajKod('Moravskoslezský kraj'), 'CZ080');
  assert.equal(krajKod('CZ080'), 'CZ080');
});

test('krajKod: každý kraj z KRAJE se pozná podle krátkého i dlouhého názvu', () => {
  for (const [code, label] of Object.entries(KRAJE)) {
    assert.equal(krajKod(label), code, label);
    assert.equal(krajKod(`${label} kraj`), code, `${label} kraj`);
  }
});

test('krajKod: nesmysl a prázdné vstupy → null', () => {
  assert.equal(krajKod('Atlantida'), null);
  assert.equal(krajKod('kraj'), null);
  assert.equal(krajKod(''), null);
  assert.equal(krajKod(null), null);
  assert.equal(krajKod(undefined), null);
  assert.equal(krajKod('CZ999x'), null);
});

test('parseDatum: český zápis, epoch ms, prázdné', () => {
  assert.equal(parseDatum('9. 7. 2023'), '2023-07-09');
  assert.equal(parseDatum('19.12.2024'), '2024-12-19');
  assert.equal(parseDatum('1. 1. 2020 0:00:00'), '2020-01-01');
  assert.equal(parseDatum(Date.UTC(2023, 6, 9)), '2023-07-09');
  assert.equal(parseDatum(0), '1970-01-01');
  assert.equal(parseDatum(''), null);
  assert.equal(parseDatum(null), null);
  assert.equal(parseDatum(undefined), null);
  assert.equal(parseDatum('nějaký text'), null);
});

test('splitCsvLine: prosté pole, čárka v uvozovkách, zdvojené uvozovky, prázdná pole', () => {
  assert.deepEqual(splitCsvLine('a,b,c'), ['a', 'b', 'c']);
  assert.deepEqual(splitCsvLine('"a","b","c"'), ['a', 'b', 'c']);
  assert.deepEqual(splitCsvLine('"Praha, hl. m.",2023,5'), ['Praha, hl. m.', '2023', '5']);
  assert.deepEqual(splitCsvLine('"řekl ""ahoj""",x'), ['řekl "ahoj"', 'x']);
  assert.deepEqual(splitCsvLine('a,,c,'), ['a', '', 'c', '']);
  assert.deepEqual(splitCsvLine(''), ['']);
  assert.deepEqual(splitCsvLine('""'), ['']);
});

// ---------- arcgisQueryAll ----------

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => Buffer.from(JSON.stringify(body)) };
}

test('arcgisQueryAll: dvě stránky s exceededTransferLimit + poslední → offsety a spojení řádků', async () => {
  const urls = [];
  const pages = [
    { features: [{ attributes: { OBJECTID: 1, a: 'x' } }, { attributes: { OBJECTID: 2, a: 'y' } }], exceededTransferLimit: true },
    { features: [{ attributes: { OBJECTID: 3, a: 'z' } }, { attributes: { OBJECTID: 4, a: 'w' } }], exceededTransferLimit: true },
    { features: [{ attributes: { OBJECTID: 5, a: 'v' } }] },
  ];
  let i = 0;
  const fetchImpl = async (url) => { urls.push(String(url)); return jsonResponse(pages[i++]); };
  const rows = await arcgisQueryAll('Slozka/Vrstva/MapServer/3', { fetchImpl, pageSize: 2 });

  assert.deepEqual(rows.map(r => r.OBJECTID), [1, 2, 3, 4, 5]);
  assert.equal(urls.length, 3);
  const offsets = urls.map(u => new URL(u).searchParams.get('resultOffset'));
  assert.deepEqual(offsets, ['0', '2', '4']);
  for (const u of urls) {
    assert.ok(u.startsWith(`${SOURCES.geoportal}/Slozka/Vrstva/MapServer/3/query?`), u);
    const p = new URL(u).searchParams;
    assert.equal(p.get('resultRecordCount'), '2');
    assert.equal(p.get('f'), 'json');
    assert.equal(p.get('returnGeometry'), 'false');
    assert.equal(p.get('orderByFields'), 'OBJECTID');
  }
});

test('arcgisQueryAll: jedna stránka bez příznaku → jediné volání; prázdná vrstva → []', async () => {
  let calls = 0;
  const one = await arcgisQueryAll('L/MapServer/0', {
    fetchImpl: async () => { calls++; return jsonResponse({ features: [{ attributes: { OBJECTID: 1 } }] }); },
  });
  assert.equal(one.length, 1);
  assert.equal(calls, 1);
  const none = await arcgisQueryAll('L/MapServer/0', { fetchImpl: async () => jsonResponse({ features: [] }) });
  assert.deepEqual(none, []);
  // exceededTransferLimit s prázdnou stránkou nesmí zacyklit
  let n = 0;
  const loop = await arcgisQueryAll('L/MapServer/0', { fetchImpl: async () => { n++; return jsonResponse({ features: [], exceededTransferLimit: true }); } });
  assert.deepEqual(loop, []);
  assert.equal(n, 1);
});

test('arcgisQueryAll: geometrie → x/y + outSR; absolutní URL se nepředřazuje geoportálem', async () => {
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(String(url));
    return jsonResponse({ features: [{ attributes: { id: 7 }, geometry: { x: 15.1, y: 49.9 } }, { attributes: { id: 8 } }] });
  };
  const rows = await arcgisQueryAll('https://example.test/arc/MapServer/0', { fetchImpl, withGeometry: true });
  assert.deepEqual(rows, [{ id: 7, x: 15.1, y: 49.9 }, { id: 8 }]);
  assert.ok(urls[0].startsWith('https://example.test/arc/MapServer/0/query?'));
  const p = new URL(urls[0]).searchParams;
  assert.equal(p.get('returnGeometry'), 'true');
  assert.equal(p.get('outSR'), '4326');
});

test('arcgisQueryAll: chyba v těle odpovědi (error) → výjimka s hláškou serveru', async () => {
  const fetchImpl = async () => jsonResponse({ error: { code: 400, message: 'Neplatný dotaz' } });
  await assert.rejects(() => arcgisQueryAll('L/MapServer/0', { fetchImpl }), /Neplatný dotaz/);
});

test('arcgisQueryAll: překročení maxPages → výjimka', async () => {
  const fetchImpl = async () => jsonResponse({ features: [{ attributes: { OBJECTID: 1 } }], exceededTransferLimit: true });
  await assert.rejects(() => arcgisQueryAll('L/MapServer/0', { fetchImpl, maxPages: 3 }), /limit 3 stránek/);
});

test('arcgisQueryAll: HTTP 404 se neopakuje a skončí chybou', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return jsonResponse({}, { ok: false, status: 404 }); };
  await assert.rejects(() => arcgisQueryAll('L/MapServer/0', { fetchImpl }), /HTTP 404/);
  assert.equal(calls, 1);
});

// ---------- aggregateIsin ----------

const ISIN_HEADER = '"rok","mesic","kraj_kod","kraj_nazev","diagnoza","diagnoza_nazev","vek_kod","vek_nazev","pohlavi","EWS","pocet_pripadu"';
async function* gen(arr) { for (const x of arr) yield x; }

test('aggregateIsin: kraje, měsíce, věk, celkem; nesledovaná diagnóza jde jen do celkem', async () => {
  const lines = [
    ISIN_HEADER,
    '"2023","7","CZ010","Praha","B05","Spalničky","1","0-4","M","","3"',
    '"2023","07","CZ010","Praha","B05","Spalničky","2","5-14","Z","","2"',
    '"2023","8","CZ020","Středočeský","B05","Spalničky","1","0-4","M","","5"',
    '"2024","1","CZ010","Praha","B05","Spalničky","1","0-4","M","","4"',
    '"2023","7","CZ010","Praha","A02","Salmonelóza","1","0-4","M","","10"',
    '"2023","7","CZ010","Praha","Z99","Nesledovaná, s čárkou","1","0-4","M","","100"',
    '',
  ];
  const agg = await aggregateIsin(gen(lines));

  assert.equal(agg.rows, 6);
  assert.deepEqual(agg.celkem, { 2023: 3 + 2 + 5 + 10 + 100, 2024: 4 });
  assert.deepEqual(agg.kraje.B05, { CZ010: { 2023: 5, 2024: 4 }, CZ020: { 2023: 5 } });
  assert.deepEqual(agg.kraje.A02, { CZ010: { 2023: 10 } });
  assert.deepEqual(agg.mesice.B05, { '2023-07': 5, '2023-08': 5, '2024-01': 4 });
  assert.deepEqual(agg.vek.B05['2023'], { '0-4': 8, '5-14': 2 });
  assert.deepEqual(agg.vek.B05['2024'], { '0-4': 4 });
  assert.equal(agg.diag_nazvy.B05, 'Spalničky');
  assert.equal(agg.diag_nazvy.A02, 'Salmonelóza');
  // nesledovaná diagnóza: žádný záznam mimo celkem
  assert.equal(agg.kraje.Z99, undefined);
  assert.equal(agg.mesice.Z99, undefined);
  assert.equal(agg.vek.Z99, undefined);
  assert.equal(agg.diag_nazvy.Z99, undefined);
});

test('aggregateIsin: BOM v hlavičce, vlastní množina diagnóz, nečíselný počet = 0', async () => {
  const lines = [
    `﻿${ISIN_HEADER}`,
    '"2022","12","CZ063","Vysočina","X1","Něco","1","0-4","M","","abc"',
    '"2022","12","CZ063","Vysočina","X1","Něco","1","0-4","M","","7"',
  ];
  const agg = await aggregateIsin(gen(lines), new Set(['X1']));
  assert.equal(agg.celkem[2022], 7);
  assert.equal(agg.kraje.X1.CZ063[2022], 7);
  assert.equal(agg.mesice.X1['2022-12'], 7);
});

test('aggregateIsin: prázdný vstup → prázdné agregáty', async () => {
  const agg = await aggregateIsin(gen([]));
  assert.deepEqual(agg, { kraje: {}, mesice: {}, vek: {}, celkem: {}, ews: {}, diag_nazvy: {}, rows: 0 });
});

// ---------- KAPR ----------

test('parseKaprVyvoj: faktory × kategorie 2R/3/4/celkem (syntetický list)', () => {
  const rows = [
    ['Datový souhrn KAPR', null, null, null, null],
    ['Rok', null, 2021, 2022, 2023],
    ['Prach', null, 1000, 1100, 1200],
    ['2R', null, 500, 520, 540],
    ['3', null, 400, 450, 500],
    ['4', null, 100, 130, 160],
    ['Hluk', null, 2000, 2100, null],
    ['3', null, 50, 60, null],
    ['Celkový počet osob', null, 9000, 9100, 9200],
    [null, null, 1, 2, 3],
  ];
  const out = parseKaprVyvoj(rows);
  assert.deepEqual(Object.keys(out), ['Prach', 'Hluk', 'Celkový počet osob']);
  assert.deepEqual(out.Prach.celkem, [{ year: 2021, value: 1000 }, { year: 2022, value: 1100 }, { year: 2023, value: 1200 }]);
  assert.deepEqual(out.Prach['2R'].map(p => p.value), [500, 520, 540]);
  assert.deepEqual(out.Prach['3'].map(p => p.value), [400, 450, 500]);
  assert.deepEqual(out.Prach['4'].map(p => p.value), [100, 130, 160]);
  // chybějící hodnota (null) v posledním roce se vynechá
  assert.deepEqual(out.Hluk.celkem, [{ year: 2021, value: 2000 }, { year: 2022, value: 2100 }]);
  assert.deepEqual(out.Hluk['3'], [{ year: 2021, value: 50 }, { year: 2022, value: 60 }]);
  assert.equal(out.Hluk['2R'], undefined);
  assert.equal(out['Celkový počet osob'].celkem.at(-1).value, 9200);
});

test('parseKaprVyvoj: bez řádku s roky → výjimka', () => {
  assert.throws(() => parseKaprVyvoj([['a', 'b'], ['c', 1]]), /nenalezen řádek s roky/);
});

test('parseKaprNace: sekce NACE × faktor (jen sloupce „celkem")', () => {
  const rows = [
    ['Osoby podle NACE', null, null, null, null, null, null],
    ['NACE', 'Název', 'Prach', null, 'Hluk', null, null],
    [null, null, 'celkem', 'kat. 3', 'celkem', 'kat. 3', 'kat. 4'],
    ['A', 'Zemědělství', 100, 40, 200, 80, 5],
    ['C', 'Zpracovatelský průmysl', 5000, 2000, 7000, 3000, 20],
    ['01', 'Pododdělení (přeskočit)', 1, 1, 1, 1, 1],
    ['Celkem', 'Souhrn', 9999, 1, 9999, 1, 1],
    ['AB', 'Dvě písmena', 1, 1, 1, 1, 1],
  ];
  const out = parseKaprNace(rows);
  assert.deepEqual(Object.keys(out), ['A', 'C']);
  assert.equal(out.A.nazev, 'Zemědělství');
  assert.deepEqual(out.A.faktory, { Prach: 100, Hluk: 200 });
  assert.deepEqual(out.C.faktory, { Prach: 5000, Hluk: 7000 });
});

test('parseKaprNace: bez hlavičky faktorů → výjimka', () => {
  assert.throws(() => parseKaprNace([['x'], ['y']]), /nenalezena hlavička/);
});

// ---------- NRNP ----------

test('parseNrnp: tři bloky let, kapitoly, kraje; podpoložka „V.1 – …“ nepřepíše kapitolu V', () => {
  // sloupce: 0,1 = popisky; 2–4 absolutně; 5–7 %; 8–10 na 100 tis.
  const yearRow = [null, null, 2021, 2022, 2023, 2021, 2022, 2023, 2021, 2022, 2023];
  const row = (a, b, abs, pct, per) => [a, b, ...abs, ...pct, ...per];
  const rows = [
    ['Přehled NzP', ...new Array(10).fill(null)],
    yearRow,
    row('Počet případů NzP celkem', null, [100, 110, 120], [100, 100, 100], [5.0, 5.5, 6.0]),
    row('Počet případů NzP dle položek seznamu NzP', 'I. NzP z fyzikálních faktorů', [10, 11, 12], [10, 10, 10], [0.5, 0.55, 0.6]),
    row(null, 'II. NzP z chemických látek', [20, 21, 22], [20, 19, 18], [1.0, 1.05, 1.1]),
    row(null, 'V. NzP přenosné a parazitární', [30, 31, 32], [30, 28, 27], [1.5, 1.55, 1.6]),
    row(null, 'V.1 – Virové hepatitidy', [999, 999, 999], [9, 9, 9], [9.9, 9.9, 9.9]),
    row(null, 'VI. NzP z biologických faktorů', [5, 6, 7], [5, 5, 5], [0.2, 0.25, 0.3]),
    row('Kraj vzniku NzP', 'Hlavní město Praha', [40, 41, 42], [40, 37, 35], [3.0, 3.1, 3.2]),
    row(null, 'Olomoucký kraj', [8, 9, 10], [8, 8, 8], [1.1, 1.2, 1.3]),
    row(null, 'Neznámé území', [1, 1, 1], [1, 1, 1], [0.1, 0.1, 0.1]),
    row('Kraj vzniku NzP - V. NzP přenosné a parazitární', 'Hlavní město Praha', [12, 13, 14], [12, 12, 12], [0.8, 0.9, 1.0]),
    row(null, 'Olomoucký kraj', [2, 3, 4], [2, 2, 2], [0.2, 0.3, 0.4]),
    row('Kraj vzniku NzP - IV. NzP z přetěžování', 'Hlavní město Praha', [77, 77, 77], [7, 7, 7], [7.7, 7.7, 7.7]),
  ];
  const out = parseNrnp(rows);

  assert.deepEqual(out.abs.celkem, [{ year: 2021, value: 100 }, { year: 2022, value: 110 }, { year: 2023, value: 120 }]);
  assert.deepEqual(out.per100k.celkem.map(p => p.value), [5.0, 5.5, 6.0]);

  assert.deepEqual(Object.keys(out.abs).filter(k => k.startsWith('kap:')), ['kap:I', 'kap:II', 'kap:V', 'kap:VI']);
  assert.deepEqual(out.abs['kap:V'].map(p => p.value), [30, 31, 32], 'podpoložka V.1 nesmí přepsat kapitolu V');
  assert.deepEqual(out.per100k['kap:V'].map(p => p.value), [1.5, 1.55, 1.6]);
  assert.equal(out.abs['kap:V.1'], undefined);

  assert.deepEqual(out.abs['kraj:CZ010'].map(p => p.value), [40, 41, 42]);
  assert.deepEqual(out.per100k['kraj:CZ071'].map(p => p.value), [1.1, 1.2, 1.3]);
  assert.equal(Object.keys(out.abs).some(k => k.endsWith(':null')), false);

  assert.deepEqual(out.abs['krajV:CZ010'].map(p => p.value), [12, 13, 14]);
  assert.deepEqual(out.per100k['krajV:CZ071'].map(p => p.value), [0.2, 0.3, 0.4]);
  // jiné kapitoly kraje („Kraj vzniku NzP - IV.") se do klíčů nedostanou
  assert.equal(Object.keys(out.abs).some(k => k.startsWith('krajX')), false);
  assert.deepEqual(out.abs['kraj:CZ010'].map(p => p.value), [40, 41, 42]);
});

test('parseNrnp: roky jako řetězce s hvězdičkou; méně než 3 bloky → výjimka', () => {
  const yearRow = [null, null, '2021', '2022*', '2023', '2021', '2022', '2023', '2021', '2022', '2023'];
  const out = parseNrnp([[], yearRow, ['Počet případů NzP celkem', null, 1, 2, 3, 1, 1, 1, 0.1, 0.2, 0.3]]);
  assert.deepEqual(out.abs.celkem.map(p => p.year), [2021, 2022, 2023]);
  assert.deepEqual(out.per100k.celkem.map(p => p.value), [0.1, 0.2, 0.3]);
  assert.throws(() => parseNrnp([[], [null, null, 2021, 2022, 2023, 2021, 2022, 2023]]), /3 bloky let/);
});

// ---------- ČSÚ ZPR ----------

test('parseCsuZpr: ukazatel → území → rok → hodnota; BOM, CZ i kraje, neznámé území se přeskočí', () => {
  const csv = [
    '﻿Ukazatel,Uz02,Území,Roky,Hodnota',
    'Podíl obyvatel zásobovaných vodou z vodovodů (%),CZ,Česká republika,2022,95.1',
    'Podíl obyvatel zásobovaných vodou z vodovodů (%),CZ,Česká republika,2023,95.3',
    'Podíl obyvatel zásobovaných vodou z vodovodů (%),CZ071,Olomoucký kraj,2023,97.2',
    'Podíl obyvatel zásobovaných vodou z vodovodů (%),CZ010,Hlavní město Praha,2023,99.9',
    'Podíl obyvatel zásobovaných vodou z vodovodů (%),XX,Neznámé území,2023,50',
    ',CZ,Česká republika,2023,1',
    'Střední stav obyvatel,CZ,Česká republika,2023,10900000',
  ].join('\n');
  const out = parseCsuZpr(csv);
  const u = 'Podíl obyvatel zásobovaných vodou z vodovodů (%)';
  assert.deepEqual(out[u].CZ, { 2022: 95.1, 2023: 95.3 });
  assert.deepEqual(out[u].CZ071, { 2023: 97.2 });
  assert.deepEqual(out[u].CZ010, { 2023: 99.9 });
  assert.equal(Object.keys(out[u]).length, 3);
  assert.equal(out['Střední stav obyvatel'].CZ[2023], 10900000);
});

test('parseCsuZpr: sloupec CasR jako záložní rok', () => {
  const csv = 'Ukazatel,Uz02,Území,CasR,Hodnota\nA,CZ,Česká republika,2021,5\n';
  assert.deepEqual(parseCsuZpr(csv), { A: { CZ: { 2021: 5 } } });
});

// ============================================================
// build_ochrana_zdravi.js
// ============================================================

test('ranks: pořadí a průměrování shod', () => {
  assert.deepEqual(ranks([10, 30, 20]), [1, 3, 2]);
  assert.deepEqual(ranks([10, 20, 20, 30]), [1, 2.5, 2.5, 4]);
  assert.deepEqual(ranks([5, 5, 5, 5]), [2.5, 2.5, 2.5, 2.5]);
  assert.deepEqual(ranks([3, 1, 3, 1, 2]), [4.5, 1.5, 4.5, 1.5, 3]);
  assert.deepEqual(ranks([]), []);
});

test('pearson / spearman: známé hodnoty', () => {
  close(pearson([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]), 1);
  close(pearson([1, 2, 3], [3, 2, 1]), -1);
  assert.equal(pearson([1, 1, 1], [1, 2, 3]), 0, 'konstantní řada → 0, ne NaN');

  close(spearman([1, 2, 3, 4, 5], [10, 20, 30, 40, 50]), 1);
  close(spearman([1, 2, 3, 4, 5], [50, 40, 30, 20, 10]), -1);
  close(spearman([1, 2, 3, 4], [1, 4, 9, 100]), 1, 1e-9); // monotónní, nelineární
  close(spearman([1, 2, 3, 4, 5], [2, 1, 4, 3, 5]), 0.8); // 1 − 6·4/(5·24) = 0.8
  close(spearman([1, 2, 3, 4, 5], [5, 3, 4, 1, 2]), -0.8); // Σd² = 36
});

test('permutationP: deterministický (stejný seed → stejný výsledek)', () => {
  const a = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const b = [3, 1, 4, 2, 9, 5, 8, 6, 14, 7, 12, 10, 13, 11];
  const p1 = permutationP(a, b);
  const p2 = permutationP(a, b);
  assert.equal(p1, p2);
  assert.notEqual(permutationP(a, b, 4000, 7), undefined);
  assert.ok(p1 > 0 && p1 <= 1);
});

test('permutationP: dokonalá korelace n=14 → malé p, nulová korelace → velké p', () => {
  const a = Array.from({ length: 14 }, (_, i) => i + 1);
  assert.ok(permutationP(a, a.map(v => v * 3)) < 0.01);
  assert.ok(permutationP(a, a.map(v => -v)) < 0.01, 'oboustranný test: záporná dokonalá korelace taky');
  // téměř nulové rho: střídavě vysoké a nízké hodnoty
  const b = [7, 1, 8, 2, 9, 3, 10, 4, 11, 5, 12, 6, 13, 14];
  assert.ok(Math.abs(spearman(a, b)) < 0.7);
  const weak = [8, 14, 1, 9, 6, 13, 2, 11, 4, 12, 3, 10, 5, 7];
  assert.ok(Math.abs(spearman(a, weak)) < 0.2, `rho=${spearman(a, weak)}`);
  assert.ok(permutationP(a, weak) > 0.3);
});

test('bhQ: známý příklad Benjamini–Hochberg', () => {
  const q = bhQ([0.01, 0.04, 0.03, 0.005]);
  [0.02, 0.04, 0.04, 0.02].forEach((v, i) => close(q[i], v));
  // horní mez 1 a zachování pořadí vstupu
  const q2 = bhQ([0.9, 0.95]);
  close(q2[0], 0.95); close(q2[1], 0.95);
  assert.deepEqual(bhQ([0.03]), [0.03]);
  assert.deepEqual(bhQ([]), []);
  // q ≥ p vždy a q ≤ 1
  const ps = [0.0001, 0.2, 0.03, 0.5, 0.8, 0.049, 0.049, 1];
  const qs = bhQ(ps);
  qs.forEach((v, i) => { assert.ok(v >= ps[i] - 1e-12); assert.ok(v <= 1); });
  // monotónnost: menší p nemá větší q
  const order = ps.map((p, i) => i).sort((x, y) => ps[x] - ps[y]);
  for (let k = 1; k < order.length; k++) assert.ok(qs[order[k]] >= qs[order[k - 1]] - 1e-12);
});

test('quantile: lineární interpolace', () => {
  assert.equal(quantile([1, 2, 3, 4, 5], 0), 1);
  assert.equal(quantile([1, 2, 3, 4, 5], 0.5), 3);
  assert.equal(quantile([1, 2, 3, 4, 5], 1), 5);
  assert.equal(quantile([1, 2, 3, 4, 5], 0.25), 2);
  assert.equal(quantile([1, 2], 0.5), 1.5);
  assert.equal(quantile([10], 0.9), 10);
  assert.equal(quantile([], 0.5), null);
});

test('tydenVSezone: sezóna začíná 36. týdnem', () => {
  assert.equal(tydenVSezone(36), 0);
  assert.equal(tydenVSezone(52), 16);
  assert.equal(tydenVSezone(1), 18);
  assert.equal(tydenVSezone(35), 52);
  assert.equal(tydenVSezone(53), 17);
});

test('makePop: přesný rok, nejbližší rok, fallback na statickou tabulku', () => {
  const pop = makePop({ CZ010: { 2020: 100, 2022: 300, 2024: 500 } });
  assert.equal(pop('CZ010', 2022), 300);
  assert.equal(pop('CZ010', 2023), 300); // remíza 2022/2024 → první z vzestupně seřazených klíčů
  assert.equal(pop('CZ010', 2030), 500);
  assert.equal(pop('CZ010', 2000), 100);
  assert.equal(pop('CZ010', 2021), 100); // remíza 2020/2022 → 2020 (vzestupné klíče, stabilní řazení)
  // kraj bez údaje ve středním stavu → statická tabulka
  assert.equal(pop('CZ020', 2022), getPopulation('CZ020'));
  assert.equal(makePop()('CZ', 2022), getPopulation('CZ'));
  assert.ok(getPopulation('CZ') > 1e7);
  assert.equal(makePop({})('CZ999', 2022), null);
});

// ---------- buildMatice / buildSouvislosti ----------

function mkDs(id, direction, vals, extra = {}) {
  return {
    id, name: `Ukazatel ${id}`, unit: 'jednotka', year: 2024, country_avg: 7.5, direction,
    regions: KODY.map((code, i) => ({ code, name: KRAJE[code], value: vals[i] ?? null })),
    ...extra,
  };
}
const seq = (n = 14) => Array.from({ length: n }, (_, i) => i + 1);

test('buildMatice: pořadí podle směru, horší třetina, context_dependent se vynechá', () => {
  const ds = [
    mkDs('nizsi_je_lepsi', 'lower_is_better', seq()),
    mkDs('vyssi_je_lepsi', 'higher_is_better', seq()),
    mkDs('kontext', 'context_dependent', seq()),
  ];
  const m = buildMatice(ds);
  assert.deepEqual(m.ukazatele.map(u => u.id), ['nizsi_je_lepsi', 'vyssi_je_lepsi']);
  assert.deepEqual(Object.keys(m.kraje), KODY);
  assert.deepEqual(m.ukazatele[0], { id: 'nizsi_je_lepsi', nazev: 'Ukazatel nizsi_je_lepsi', jednotka: 'jednotka', smer: 'lower_is_better', rok: 2024, prumer: 7.5 });

  const prvni = KODY[0]; const posledni = KODY[13];
  assert.deepEqual(m.kraje[prvni].hodnoty.nizsi_je_lepsi, { hodnota: 1, poradi: 1, z: 14 });
  assert.deepEqual(m.kraje[posledni].hodnoty.nizsi_je_lepsi, { hodnota: 14, poradi: 14, z: 14 });
  assert.deepEqual(m.kraje[prvni].hodnoty.vyssi_je_lepsi, { hodnota: 1, poradi: 14, z: 14 });
  assert.deepEqual(m.kraje[posledni].hodnoty.vyssi_je_lepsi, { hodnota: 14, poradi: 1, z: 14 });
  for (const k of KODY) {
    assert.equal(m.kraje[k].ukazatelu, 2);
    assert.equal(m.kraje[k].hodnoty.kontext, undefined);
    assert.equal(m.kraje[k].nazev, KRAJE[k]);
  }
  // horší třetina = pořadí 11–14 (index ≥ ceil(14·2/3) = 10)
  KODY.forEach((k, i) => {
    const horsiA = i >= 10 ? 1 : 0; // lower_is_better: pořadí = i+1
    const horsiB = i <= 3 ? 1 : 0; // higher_is_better: pořadí = 14−i
    assert.equal(m.kraje[k].horsi_tretina, horsiA + horsiB, k);
  });
});

test('buildMatice: chybějící hodnota kraje → z = 13 a kraj ukazatel nemá', () => {
  const vals = seq(); vals[0] = null;
  const m = buildMatice([mkDs('d', 'lower_is_better', vals)]);
  assert.equal(m.kraje[KODY[0]].hodnoty.d, undefined);
  assert.equal(m.kraje[KODY[0]].ukazatelu, 0);
  assert.deepEqual(m.kraje[KODY[1]].hodnoty.d, { hodnota: 2, poradi: 1, z: 13 });
  assert.equal(m.kraje[KODY[13]].hodnoty.d.poradi, 13);
  // ceil(13·2/3) = 9 → horší třetina jsou pořadí 10–13 (4 kraje)
  const horsi = KODY.filter(k => m.kraje[k].horsi_tretina === 1);
  assert.equal(horsi.length, 4);
  assert.deepEqual(horsi, KODY.slice(10));
});

test('buildSouvislosti: dva nové + kontextové datasety; kontext×kontext se netestuje, q ≥ p', () => {
  const rnd = [5, 12, 3, 9, 14, 1, 8, 11, 2, 13, 6, 10, 4, 7];
  const nove = [
    mkDs('novy_a', 'lower_is_better', seq()),
    mkDs('novy_b', 'lower_is_better', seq().map(v => 2 * v + 1)), // dokonalá shoda s novy_a
  ];
  const existujici = [
    mkDs('vakcinace_mmr_deti_kraje', 'lower_is_better', rnd),
    mkDs('hospitalizace_acsc_kraje', 'lower_is_better', seq().reverse()),
    mkDs('neco_mimo_seznam', 'lower_is_better', seq()), // není v KONTEXT_DS → ignoruje se
  ];
  const s = buildSouvislosti(nove, existujici);

  // N×N (1) + N×kontext (2×2) = 5; kontext×kontext (MMR × ACSC) se netestuje
  assert.equal(s.testovano, 5);
  assert.equal(s.pary.length, 5);
  const ids = s.pary.map(p => [p.a, p.b].sort().join('|'));
  assert.equal(new Set(ids).size, 5);
  assert.equal(ids.includes(['hospitalizace_acsc_kraje', 'vakcinace_mmr_deti_kraje'].sort().join('|')), false);
  assert.equal(s.pary.some(p => p.a === 'neco_mimo_seznam' || p.b === 'neco_mimo_seznam'), false);
  assert.ok(s.pary.every(p => p.a.startsWith('novy_') || p.b.startsWith('novy_')));
  assert.ok(s.pary.every(p => p.n === 14));

  for (const p of s.pary) {
    assert.ok(p.q >= p.p, `q (${p.q}) < p (${p.p}) u ${p.a} × ${p.b}`);
    assert.ok(p.p > 0 && p.p <= 1 && p.q <= 1);
  }
  // seřazeno podle |rho| sestupně
  for (let i = 1; i < s.pary.length; i++) assert.ok(Math.abs(s.pary[i - 1].rho) >= Math.abs(s.pary[i].rho));

  const ab = s.pary.find(p => p.a === 'novy_a' && p.b === 'novy_b');
  assert.equal(ab.rho, 1);
  assert.ok(ab.p < 0.01);
  const aobez = s.pary.find(p => (p.a === 'novy_a' && p.b === 'hospitalizace_acsc_kraje') || (p.b === 'novy_a' && p.a === 'hospitalizace_acsc_kraje'));
  assert.equal(aobez.rho, -1);
  assert.equal(s.pary[0].rho === 1 || s.pary[0].rho === -1, true);
  assert.match(s.metoda, /Spearman/);

  // deterministické
  assert.deepEqual(buildSouvislosti(nove, existujici), s);
});

test('buildSouvislosti: pár s méně než 12 společnými kraji se přeskočí', () => {
  const kratky = mkDs('novy_kratky', 'lower_is_better', seq(11));
  const s = buildSouvislosti([kratky, mkDs('novy_plny', 'lower_is_better', seq())], [mkDs('vakcinace_mmr_deti_kraje', 'lower_is_better', seq())]);
  // novy_kratky má 11 hodnot → žádný pár s ním; zbývá novy_plny × MMR
  assert.equal(s.testovano, 1);
  assert.deepEqual([s.pary[0].a, s.pary[0].b].sort(), ['novy_plny', 'vakcinace_mmr_deti_kraje']);
});

// ============================================================
// transform.js — extractFromOchranaZdravi (v podprocesu s vlastní cache)
// ============================================================

test('extractFromOchranaZdravi: value/year/trend/source z ochrana-zdravi-extrakty.json, null pro neznámé id', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hspa-oz-extract-'));
  try {
    const fixture = {
      indicators: {
        klistova_encefalitida: {
          value: 6.4, year: 2024, fetched_at: '2026-01-01T00:00:00Z',
          trend: [{ year: 2023, value: 5.1 }, { year: 2024, value: 6.4 }],
          source: { name: 'ÚZIS ČR — ISIN', url: 'https://example.test/isin' },
        },
        bez_trendu_a_zdroje: { value: 0, year: 2022 },
        prazdna_hodnota: { value: null, year: 2024, trend: [] },
      },
    };
    fs.writeFileSync(path.join(tmp, 'ochrana-zdravi-extrakty.json'), JSON.stringify(fixture));

    const script = `
      const t = await import(${JSON.stringify(pathToFileURL(path.join(ROOT, 'ingest', 'transform.js')).href)});
      const ids = ['klistova_encefalitida', 'bez_trendu_a_zdroje', 'prazdna_hodnota', 'neexistuje'];
      console.log(JSON.stringify(Object.fromEntries(ids.map(id => [id, t.extractFromOchranaZdravi(id)]))));
    `;
    const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: ROOT, env: { ...process.env, HSPA_CACHE_DIR: tmp, HSPA_OZ_EXTRAKTY: path.join(tmp, 'ochrana-zdravi-extrakty.json') }, encoding: 'utf8',
    });
    const out = JSON.parse(stdout.trim().split('\n').at(-1));

    assert.deepEqual(out.klistova_encefalitida, {
      value: 6.4, year: 2024,
      trend: [{ year: 2023, value: 5.1 }, { year: 2024, value: 6.4 }],
      source: { name: 'ÚZIS ČR — ISIN', url: 'https://example.test/isin' },
    });
    // value 0 je platná hodnota (jen null/undefined znamená „není")
    assert.deepEqual(out.bez_trendu_a_zdroje, { value: 0, year: 2022, trend: [], source: null });
    assert.equal(out.prazdna_hodnota, null);
    assert.equal(out.neexistuje, null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('extractFromOchranaZdravi: chybějící soubor cache → null', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hspa-oz-empty-'));
  try {
    const script = `
      const t = await import(${JSON.stringify(pathToFileURL(path.join(ROOT, 'ingest', 'transform.js')).href)});
      console.log(JSON.stringify(t.extractFromOchranaZdravi('cokoliv')));
    `;
    const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: ROOT, env: { ...process.env, HSPA_CACHE_DIR: tmp, HSPA_OZ_EXTRAKTY: path.join(tmp, 'ochrana-zdravi-extrakty.json') }, encoding: 'utf8',
    });
    assert.equal(JSON.parse(stdout.trim().split('\n').at(-1)), null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('parseKaprVyvoj: bloky muži/ženy nepřepíší faktory z bloku celkem (regrese 2026-12-10)', () => {
  const rows = [
    ['Vývoj', 2023, 2024, 2025],
    ['Rizikový faktor - kategorie rizika', 'Průměrný počet exponovaných osob - celkem'],
    ['Prach', 100, 100, 90], ['2R', 10, 10, 9], [3, 80, 80, 72], [4, 10, 10, 9],
    ['Celkový počet osob', 1000, 1000, 950],
    ['Rizikový faktor - kategorie rizika', 'Průměrný počet exponovaných osob - muži'],
    ['Prach', 70, 70, 60], ['2R', 7, 7, 6], [3, 56, 56, 48], [4, 7, 7, 6],
    ['Celkový počet osob - muži', 700, 700, 650],
    ['Rizikový faktor - kategorie rizika', 'Průměrný počet exponovaných osob - ženy'],
    ['Prach', 30, 30, 30], ['2R', 3, 3, 3], [3, 24, 24, 24], [4, 3, 3, 3],
    ['Celkový počet osob - ženy', 300, 300, 300],
  ];
  const out = parseKaprVyvoj(rows);
  assert.deepEqual(out.Prach.celkem.map(p => p.value), [100, 100, 90]);
  assert.deepEqual(out.Prach['3'].map(p => p.value), [80, 80, 72]);
  assert.deepEqual(out['Celkový počet osob'].celkem.map(p => p.value), [1000, 1000, 950]);
  assert.deepEqual(out['Celkový počet osob - muži'].celkem.map(p => p.value), [700, 700, 650]);
  assert.deepEqual(out['Celkový počet osob - ženy'].celkem.map(p => p.value), [300, 300, 300]);
});

test('mergeLastGood: blok, který se nespočítal, se převezme z předchozího snímku i s časem (Codex #1516)', () => {
  const prevPage = {
    generated_at: '2026-01-01T00:00:00Z',
    aktualizace: { isin: '2025-12-01T00:00:00Z' },
    infekce: { posledni_rok: 2024 },
    prace: { kapr: { osoby: [] }, nrnp: { posledni_rok: 2024 } },
    hluk: { kolo: 2022 },
  };
  const fresh = { isin: null, koupaci: { serie: [] }, ari: null, ili: null, hluk: null, kapr: { osoby: [1] }, nrnp: null, voda: null };
  const { b, aktualizace } = B.mergeLastGood(fresh, prevPage, '2027-01-01T00:00:00Z');
  assert.deepEqual(b.isin, { posledni_rok: 2024 });
  assert.equal(aktualizace.isin, '2025-12-01T00:00:00Z');
  assert.deepEqual(b.nrnp, { posledni_rok: 2024 });
  assert.equal(aktualizace.nrnp, '2026-01-01T00:00:00Z'); // bez vlastního času → generated_at
  assert.deepEqual(b.kapr, { osoby: [1] });              // čerstvý blok má přednost
  assert.equal(aktualizace.kapr, '2027-01-01T00:00:00Z');
  assert.equal(b.ari, null);                             // nebyl ani v předchozím snímku
  assert.equal(aktualizace.ari, undefined);
});

// ── Regrese z ověření dat 10. 12. 2026 ──────────────────────────────────

test('krajKod: „Hl. město Praha“ z hlukových map', () => {
  assert.equal(krajKod('Hl. město Praha'), 'CZ010');
  assert.equal(krajKod('Středočeský'), 'CZ020');
});

test('hluk: středočeské obce pražské aglomerace patří do Středočeského kraje, ne do Prahy', () => {
  const d = JSON.parse(fs.readFileSync(new URL('../data/ochrana-zdravi.json', import.meta.url), 'utf8'));
  // Praha má v SHM 2022 jako obec 265 619 lidí v nočním hluku 55 dB a víc; dřív se k ní
  // přičítalo i 40 okolních obcí aglomerace (sloupec Misto = „Praha“).
  assert.equal(d.hluk.kraje.CZ010.ln55, 265619);
  assert.ok(d.hluk.kraje.CZ020.ln55 > 45000);
  const sum = Object.values(d.hluk.kraje).reduce((s, k) => s + k.ln55, 0);
  assert.equal(sum, d.hluk.cz.ln55);
});

test('aggregateIsin: sloupec EWS se sčítá po diagnózách a letech', async () => {
  const lines = (async function* gen() {
    yield '"rok","mesic","kraj_kod","kraj_nazev","diagnoza","diagnoza_nazev","vek_kod","vek_nazev","pohlavi","EWS","pocet_pripadu"';
    yield '2025,7,"CZ010","Praha","A69","Jiné spirochetové infekce","x","30–34 let","M",3,5';
    yield '2025,8,"CZ020","Středočeský kraj","A69","Jiné spirochetové infekce","x","30–34 let","Z",2,2';
    yield '2024,8,"CZ020","Středočeský kraj","A69","Jiné spirochetové infekce","x","30–34 let","Z",0,4';
  }());
  const agg = await aggregateIsin(lines);
  assert.equal(agg.ews.A69['2025'], 5);
  assert.equal(agg.ews.A69['2024'], 0);
  assert.equal(agg.kraje.A69.CZ010['2025'], 5);
});

test('data stránky: borelióza 2025 nese počet hlášení z EWS, koupací vody počet hodnocených lokalit', () => {
  const d = JSON.parse(fs.readFileSync(new URL('../data/ochrana-zdravi.json', import.meta.url), 'utf8'));
  const t = d.infekce.diag.A69.trend.find(x => x.year === 2025);
  assert.ok(t.ews > 0 && t.ews < t.pocet);
  assert.ok(d.infekce.diag.A69.trend.filter(x => x.year < 2025).every(x => !x.ews));
  assert.ok(d.koupaci_vody.serie.every(s => s.lokality_hodnocene >= s.lokality_zakaz));
});

test('ewsNote: o nárůstu mluví jen tam, kde počet opravdu vzrostl', async () => {
  const { ewsNote } = await import('../src/ochrana-zdravi.js');
  const up = ewsNote({ trend: [{ year: 2024, pocet: 4029 }, { year: 2025, pocet: 11384, ews: 6744 }] });
  assert.match(up, /Nárůst proti předchozímu roku/);
  const down = ewsNote({ trend: [{ year: 2024, pocet: 38435 }, { year: 2025, pocet: 34724, ews: 8196 }] });
  assert.ok(!/Nárůst/.test(down) && /zkreslené/.test(down));
  assert.equal(ewsNote({ trend: [{ year: 2025, pocet: 100, ews: 5 }] }), '');
});
