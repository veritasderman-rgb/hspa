import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeUtm, captureUtmSource, buildSource } from '../src/newsletter-signup.js';

function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
  };
}

test('sanitizeUtm: malá písmena, bez diakritiky a nebezpečných znaků, nejvýš 16 znaků', () => {
  assert.equal(sanitizeUtm('Facebook'), 'facebook');
  assert.equal(sanitizeUtm('Seznam Sklik'), 'seznam-sklik');
  assert.equal(sanitizeUtm('<script>'), 'script');
  assert.equal(sanitizeUtm('zdravotnictví'), 'zdravotnictvi');
  assert.equal(sanitizeUtm('a'.repeat(40)).length, 16);
  assert.equal(sanitizeUtm(null), '');
});

test('captureUtmSource: uloží utm_source a vrátí ho i na další stránce bez parametru', () => {
  const storage = memoryStorage();
  assert.equal(captureUtmSource('?utm_source=instagram&utm_medium=paid', storage), 'instagram');
  assert.equal(captureUtmSource('', storage), 'instagram');
  assert.equal(captureUtmSource('?utm_source=google', storage), 'google');
});

test('captureUtmSource: bez úložiště a bez parametru vrací prázdný řetězec', () => {
  assert.equal(captureUtmSource('', null), '');
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(captureUtmSource('?utm_source=facebook', broken), 'facebook');
  assert.equal(captureUtmSource('', broken), '');
});

test('buildSource: formulář, případně s kampaní, nejvýš 32 znaků', () => {
  assert.equal(buildSource('footer', ''), 'footer');
  assert.equal(buildSource('newsletter-page', 'facebook'), 'newsletter-page:facebook');
  assert.ok(buildSource('newsletter-page', 'a'.repeat(16)).length <= 32);
  assert.equal(buildSource('', ''), 'web');
});
