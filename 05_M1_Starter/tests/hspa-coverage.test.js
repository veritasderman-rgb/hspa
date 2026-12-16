import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OECD_DOMAIN_TARGETS, OECD_FRAMEWORK_TOTAL, computeGapCoverage } from '../src/hspa-coverage.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { indicators } = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/indicators.json'), 'utf8'));

test('cíle domén dávají dohromady deklarovaný celek rámce', () => {
  assert.equal(OECD_DOMAIN_TARGETS.reduce((s, d) => s + d.target, 0), OECD_FRAMEWORK_TOTAL);
});

test('každá doména hspa indikátoru z indicators.json je namapována na doménu rámce', () => {
  const { unmapped } = computeGapCoverage(indicators);
  assert.deepEqual(unmapped, [], 'Nenamapované domény: ' + unmapped.join(', '));
});

test('žádná doména není namapována dvakrát', () => {
  const seen = new Map();
  for (const t of OECD_DOMAIN_TARGETS) for (const d of t.ourDomains) {
    assert.ok(!seen.has(d), `${d} je v „${seen.get(d)}“ i „${t.name}“`);
    seen.set(d, t.name);
  }
});

test('pokrytí domény je omezeno cílem, přebytek je zvlášť', () => {
  const targets = [{ name: 'A', target: 2, ourDomains: ['a'] }, { name: 'B', target: 3, ourDomains: ['b'] }];
  const inds = [
    ...Array(5).fill({ framework: 'hspa', domain: 'a' }),
    { framework: 'hspa', domain: 'b' },
    { framework: 'monitoring', domain: 'b' },
  ];
  const c = computeGapCoverage(inds, targets, 5);
  assert.deepEqual(c.rows.map(r => r.covered), [2, 1]);
  assert.equal(c.covered, 3);
  assert.equal(c.surplus, 3);
  assert.equal(c.missing, 2);
  assert.equal(c.monitoringCount, 1);
  assert.equal(c.rows[0].pct, 100);
});

test('na reálných datech nepřekročí pokrytí ani jednu doménu ani celek', () => {
  const c = computeGapCoverage(indicators);
  for (const r of c.rows) assert.ok(r.covered <= r.target);
  assert.ok(c.covered <= OECD_FRAMEWORK_TOTAL);
  assert.equal(c.covered + c.missing, OECD_FRAMEWORK_TOTAL);
});
