// Čtené okruhy datové stránky a výběry pro návrh nové homepage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { benchOf, okruhVerdikt, sparkPath, clankyProOkruh } from '../src/stav-okruhy.js';
import { seradClanky, vyberTelegraf, cisloDne, leadVizHtml, datumCz, pocetVedle } from '../src/home.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const json = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
const okruhy = json('data/okruhy.json').okruhy;
const indicators = json('data/indicators.json').indicators;
const byId = new Map(indicators.map(i => [i.id, i]));

test('okruhy: každý má otázku, úvod bez čísel a čtyři existující ověřené indikátory', () => {
  assert.ok(okruhy.length >= 5);
  const ids = new Set();
  for (const o of okruhy) {
    assert.match(o.id, /^[a-z0-9-]+$/);
    assert.ok(!ids.has(o.id), `duplicitní okruh ${o.id}`); ids.add(o.id);
    assert.ok(o.otazka.endsWith('?'), `${o.id}: otázka má končit otazníkem`);
    // Čísla se dopočítávají z kontraktu; číslo v úvodu by zastaralo.
    assert.ok(!/\d/.test(o.uvod), `${o.id}: úvod nesmí obsahovat číslo`);
    assert.equal(o.indicator_ids.length, 4, `${o.id}: čtyři indikátory`);
    for (const id of o.indicator_ids) {
      const ind = byId.get(id);
      assert.ok(ind, `${o.id}: indikátor ${id} není v kontraktu`);
      assert.equal(ind.verification_status, 'verified', `${o.id}: ${id} není ověřený`);
    }
    for (const d of o.dal ?? []) assert.ok(existsSync(resolve(ROOT, d.href)), `${o.id}: odkaz ${d.href} neexistuje`);
  }
});

test('okruhVerdikt počítá signály a skloňuje větu', () => {
  const v = okruhVerdikt([{ signal: 'bad' }, { signal: 'bad' }, { signal: 'warn' }, { signal: 'neutral' }]);
  assert.deepEqual([v.bad, v.warn, v.good, v.hodnocenych], [2, 1, 0, 3]);
  assert.equal(v.veta, 'Proti průměru EU nebo OECD: 2 čísla horší, jedno číslo kolem průměru.');
  assert.equal(okruhVerdikt([{ signal: 'neutral' }]).veta, '');
});

test('benchOf dává přednost OECD, sparkPath potřebuje aspoň dva body', () => {
  assert.deepEqual(benchOf({ benchmark: { eu: 1, oecd: 2 } }), { label: 'OECD', value: 2 });
  assert.deepEqual(benchOf({ benchmark: { eu: 1 } }), { label: 'EU', value: 1 });
  assert.equal(benchOf({ benchmark: {} }), null);
  assert.equal(sparkPath([{ year: 1, value: 1 }]), '');
  assert.equal(sparkPath([{ value: 0 }, { value: 10 }], 100, 30), '0.0,28.0 100.0,2.0');
});

const NOW = new Date(2026, 11, 10, 12);
const ARTS = [
  { slug: 'a.html', date: '2026-12-09', number: 3, linked_indicators: ['x'] },
  { slug: 'b.html', date: '2026-12-10', number: 5, linked_indicators: [] },
  { slug: 'c.html', date: '2026-12-09', number: 4, linked_indicators: ['y'] },
  { slug: 'd.html', date: '2026-12-11', number: 6, linked_indicators: ['x'] },
  { slug: 'e.html', date: '2026-12-01', published: false, linked_indicators: ['x'] },
  { slug: 'm.html', date: '2026-12-10', number: 9, kind: 'manifest' },
];

test('seradClanky: jen viditelné, nejnovější první, při shodě vyšší číslo', () => {
  assert.deepEqual(seradClanky(ARTS, NOW).map(a => a.slug), ['b.html', 'c.html', 'a.html']);
});

test('clankyProOkruh bere jen viditelné články s indikátorem okruhu', () => {
  assert.deepEqual(clankyProOkruh({ indicator_ids: ['x'] }, ARTS, { now: NOW }).map(a => a.slug), ['a.html']);
});

test('vyberTelegraf: okno dní, váha, jeden zdroj jen jednou', () => {
  const p = [
    { kdy: '2026-12-10', zdroj: 'a', vaha: 2, url: '1', titulek: '' },
    { kdy: '2026-12-09', zdroj: 'a', vaha: 5, url: '2', titulek: '' },
    { kdy: '2026-12-09', zdroj: 'b', vaha: 3, url: '3', titulek: '' },
    { kdy: '2026-12-01', zdroj: 'c', vaha: 9, url: '4', titulek: '' },
    { kdy: '2026-12-10', zdroj: 'd', vaha: 0, url: '5', titulek: '' },
    { kdy: '2026-12-11', zdroj: 'e', vaha: 9, url: '6', titulek: '' },
  ];
  assert.deepEqual(vyberTelegraf(p, { today: '2026-12-10' }).map(x => x.url), ['2', '3']);
});

test('cisloDne: deterministické, jen ověřené ukazatele se srovnáním a jasným signálem', () => {
  const a = cisloDne(indicators, '2026-12-10');
  assert.ok(a);
  assert.equal(a.id, cisloDne(indicators, '2026-12-10').id);
  assert.notEqual(a.id, cisloDne(indicators, '2026-12-11').id);
  assert.equal(a.verification_status, 'verified');
  assert.ok(['good', 'bad'].includes(a.signal) && benchOf(a));
  assert.equal(cisloDne([], '2026-12-10'), null);
});

test('leadVizHtml: sloupce a velké číslo, jinak nic; text se escapuje', () => {
  const h = leadVizHtml({ type: 'bar-compare', title: 'T <b>', rows: [{ label: 'A', value: 5, highlight: true }, { label: 'B', value: 10 }] });
  assert.ok(h.includes('T &lt;b&gt;') && h.includes('width:50.0%') && h.includes('is-hl'));
  assert.ok(leadVizHtml({ type: 'big-number', number: '6,57 mil.', unit: 'balení' }).includes('6,57 mil.'));
  assert.equal(leadVizHtml({ type: 'timeline' }), '');
  assert.equal(leadVizHtml(null), '');
  assert.equal(datumCz('2026-12-09'), '9. prosince 2026');
});

test('homepage a datová stránka: správné moduly, indexovatelné, bez zbytků návrhu', () => {
  const home = readFileSync(resolve(ROOT, 'index.html'), 'utf8');
  const stav = readFileSync(resolve(ROOT, 'stav.html'), 'utf8');
  assert.match(home, /<script type="module" src="src\/home\.js">/);
  assert.match(home, /<h1 [^>]*id="hnLeadH"/, 'h1 homepage je článek dne');
  assert.match(home, /href="stav\.html"/, 'homepage odkazuje na datovou stránku');
  assert.match(stav, /src="src\/app\.js"/);
  assert.match(stav, /src="src\/stav-okruhy\.js"/);
  for (const [f, html] of [['index.html', home], ['stav.html', stav]]) {
    assert.match(html, /<meta name="robots" content="index, follow">/, `${f} má být indexovatelná`);
    assert.match(html, /href="src\/home\.css"/, `${f} načítá home.css`);
    // Hlídá odkazy na soubory návrhu (styly, skripty, stránky), ne text: článek dne „protinávrh“ a sloveso
    // „navrhujeme“ v perexu test 14. 12. 2026 shodily na každém PR.
    assert.ok(!/(?:src|href)="(?!clanek-)[^"]*navrh/.test(html), `${f} nesmí odkazovat na návrh`);
  }
  for (const id of ['indicatorsSection', 'okruhy', 'edHeroStats']) {
    assert.ok(stav.includes(`id="${id}"`), `stav.html má #${id}`);
  }
});

test('homepage · počet článků vedle hlavního se řídí jeho výškou (4–8)', () => {
  assert.equal(pocetVedle(900, 500, 5), 8);   // 100 px na položku, vešlo by se 9 → strop 8
  assert.equal(pocetVedle(620, 500, 5), 6);
  assert.equal(pocetVedle(660, 500, 5), 7);   // 6,6 → raději o položku víc než díra
  assert.equal(pocetVedle(300, 500, 5), 4);   // krátký hlavní článek → aspoň 4
  assert.equal(pocetVedle(0, 0, 0), 4);       // bez rozměrů (prerender) výchozí minimum
  assert.equal(pocetVedle(NaN, 500, 5), 5);
});
