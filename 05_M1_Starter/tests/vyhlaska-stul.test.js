// Vyjednávací stůl (src/vyhlaska-stul.js): druhý pohled na tytéž posuvníky hry Úhradová vyhláška.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROZESAZENI, VEDLE, KRATCE, ZNACKA, NALADA, stavStolu, souhrnStolu, sloupce, mistaKolem, stulHtml } from '../src/vyhlaska-stul.js';
import { vyhlaskaParams, verdict, totalCost, MOOD_ORDER } from '../src/vyhlaska-engine.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const cti = (s) => fs.readFileSync(path.join(ROOT, s), 'utf8');
const doc = JSON.parse(cti('data/vyhlaska-hra.json'));
const S = doc.segments;
const P = vyhlaskaParams(doc);
const soucet = (a) => a.reduce((x, y) => x + y, 0);

test('u stolu sedí právě vyjednávací segmenty, ostatní leží na vedlejším stolku', () => {
  assert.deepEqual([...ROZESAZENI].sort(), S.filter(s => s.dr_segment !== false).map(s => s.id).sort());
  assert.deepEqual([...VEDLE].sort(), S.filter(s => s.dr_segment === false).map(s => s.id).sort());
  for (const s of S) assert.ok(KRATCE[s.id], `chybí krátký název: ${s.id}`);
  for (const m of [...MOOD_ORDER, 'none']) assert.ok(m in ZNACKA && NALADA[m], m);
});

test('stůl ukazuje stejný verdikt jako výpočet hry, pro každý scénář', () => {
  for (const p of doc.presets) {
    const st = stavStolu(S, p.alloc, P);
    const v = verdict(S, p.alloc, P.envelopeMld, P.scale, P.reserveMld);
    const moods = new Map(v.moods.map(m => [m.id, m.mood]));
    for (const m of st.mista) if (moods.has(m.id)) assert.equal(m.nalada, moods.get(m.id), `${p.id}: ${m.id}`);
    assert.match(souhrnStolu(st), new RegExp(`Podepsalo ${v.deals} z ${v.segmentsTotal}`));
  }
});

test('mince na stole dávají dohromady cenu vyhlášky a zbytek obálky', () => {
  const alloc = doc.presets[0].alloc;
  const st = stavStolu(S, alloc, P);
  assert.ok(Math.abs(soucet(st.mista.map(m => m.mld)) - totalCost(S, alloc, P.scale)) < 1e-6);
  assert.ok(Math.abs(soucet(st.mista.map(m => m.mld)) + st.zbyva - P.envelopeMld) < 1e-6);
});

test('nad rezervu leží na stole jen to, co pojišťovny zaplatí', () => {
  const st = stavStolu(S, Object.fromEntries(S.map(s => [s.id, 15])), P);
  assert.ok(st.kryti < 1 && st.zbyva === 0 && st.rezerva === 0 && st.deficit > 0);
  assert.ok(Math.abs(soucet(st.mista.map(m => m.mld)) - P.envelopeMld - P.reserveMld) < 1e-6);
  assert.match(souhrnStolu(st), /chybí/);
});

test('prázdný stůl: nikdo se ještě netváří, obrys je celý požadavek', () => {
  const st = stavStolu(S, {}, P);
  assert.ok(!st.zacato && st.mista.every(m => m.nalada === 'none' && m.mld === 0 && m.chybi > 0));
  assert.match(souhrnStolu(st), /čekají na nabídku/);
});

test('sloupce po deseti miliardách a rozestupy míst', () => {
  assert.deepEqual(sloupce(23.5), [10, 10, 3.5]);
  assert.deepEqual(sloupce(0), []);
  for (const [rx, rz] of [[5.3, 3.55], [3.75, 4.7]]) {
    const m = mistaKolem(15, rx, rz);
    assert.equal(m.length, 15);
    assert.ok(m[0][0] < 0 && m[14][0] > 0, 'první sedí po levé ruce ministra');
    assert.ok(Math.abs(m[7][0]) < 0.1 && m[7][1] < 0, 'nemocnice sedí naproti');
    for (let i = 1; i < 15; i++) assert.ok(Math.hypot(m[i][0] - m[i - 1][0], m[i][1] - m[i - 1][1]) > 0.95);
  }
});

test('hra jde dohrát bez WebGL: každý segment má tlačítko; three.js se načítá líně', () => {
  const html = stulHtml(S);
  for (const s of S) assert.ok(html.includes(`data-kdo="${s.id}"`), s.id);
  for (const f of ['src/vyhlaska.js', 'src/vyhlaska-stul.js']) {
    assert.doesNotMatch(cti(f), /^import .*(three|stul-scena)/m, f);
  }
  assert.match(cti('vyhlaska.html'), /id="vhStul"/);
});
