// Původ čísel: každý soubor v data/ má záznam, nové výpočty mají skript, sady jsou úplné.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { auditSouboru, auditIndikatoru, auditKraju, DLUHY } from '../scripts/audit-vypocty.mjs';
import { radekCsv, wilson, jeResekce, DIAGNOZY } from '../ingest/vypocty/prooperovanost/kontrola.mjs';

const dluhy = JSON.parse(fs.readFileSync(new URL(`../${DLUHY}`, import.meta.url), 'utf8'));
const cti = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('každý soubor v data/ má záznam v ingest/vypocty/registr.json', () => {
  const a = auditSouboru();
  assert.deepEqual(a.chybiVRegistru, [], 'doplň typ a skript do registru');
  assert.deepEqual(a.navic, []);
  assert.deepEqual(a.chybiSkript, []);
  assert.deepEqual(a.neuplneSady, []);
});

test('nový indikátor s výpočtem uvádí v kartě skript; seznam dluhů neroste', () => {
  assert.deepEqual(auditIndikatoru().bezSkriptu.filter(x => !dluhy.indikatory_bez_skriptu.includes(x)), [], 'ulož výpočet do ingest/vypocty/ a odkaž na něj v kartě');
  assert.deepEqual(auditKraju().bezZdroje.filter(x => !dluhy.kraje_bez_zdroje.includes(x)), [], 'nová krajská sada musí mít source');
});

test('prooperovanost: CSV ke stažení nese tatáž čísla jako JSON a protokol je čistý', () => {
  const d = JSON.parse(cti('data/prooperovanost.json')).diagnozy;
  const csv = cti('data/prooperovanost.csv').replace(/^\uFEFF/, '').trim().split('\n').map(r => r.split(';'));
  const najdi = (dg, rok) => csv.find(r => r[0] === dg && r[1] === 'resekce' && r[2] === String(rok) && r[3] === 'všechna');
  for (const [id, x] of Object.entries(d)) for (const r of x.roky) {
    const c = najdi(id.toUpperCase(), r.rok);
    assert.deepEqual([Number(c[6]), Number(c[7]), Number(c[8].replace(',', '.'))], [r.vsichni.nemocnych, r.vsichni.pocet, r.vsichni.podil]);
  }
  assert.match(cti('ingest/vypocty/prooperovanost/protokol.md'), /všechny tvrdé kontroly prošly/);
});

test('indikátory prooperovanosti sedí se sadou', () => {
  const d = JSON.parse(cti('data/prooperovanost.json')).diagnozy;
  const ind = JSON.parse(cti('data/indicators.json')).indicators;
  const kr = JSON.parse(cti('data/regions.json')).datasets;
  for (const [id, dg] of [['prooperovanost_slinivka', 'c25'], ['prooperovanost_plice', 'c34']]) {
    const i = ind.find(x => x.id === id); const roky = d[dg].roky;
    assert.equal(i.value, roky.at(-1).vsichni.podil);
    assert.deepEqual(i.trend, roky.map(r => ({ year: r.rok, value: r.vsichni.podil })));
    assert.deepEqual(kr.find(x => x.id === `${id}_kraje`).regions.map(r => r.value), d[dg].kraje_resekce.map(r => r.standardizovany));
  }
});

test('pomocné funkce druhého přepočtu', () => {
  assert.deepEqual(radekCsv('"a;b";2;"c""d"', ';'), ['a;b', '2', 'c"d']);
  assert.deepEqual(wilson(464, 2694), [15.8, 18.7]);
  assert.equal(jeResekce({ pl_kod_lecby_3: '51323' }, DIAGNOZY.c25), true);
  assert.equal(jeResekce({ pl_kod_lecby_1: '15990' }, DIAGNOZY.c25), false);
  assert.equal(jeResekce({ pl_kod_lecby_1: '91950', pl_hp_drg_prvni: '04-I02-01' }, DIAGNOZY.c34), true);
});

test('odvozená čísla v článcích: druhý přepočet sedí a výsledek stojí v textu článku', async () => {
  const { kontroly } = await import('../ingest/vypocty/clanky/kontrola.mjs');
  const chyby = kontroly().filter(v => !v.ok);
  assert.deepEqual(chyby, [], 'spusťte python3 ingest/vypocty/clanky/vypocet.py a opravte vstup nebo článek');
});
