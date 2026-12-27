// Sada kraje-csu: druhý přepočet běží v testech celý, vstup je v repozitáři.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { kontroly } from '../ingest/vypocty/kraje-csu/kontrola.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cti = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const V = 'ingest/vypocty/kraje-csu';

test('kraje-csu: vstup má otisky z vstup.json', () => {
  for (const z of JSON.parse(cti(`${V}/vstup.json`)).vyber) {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, V, z.soubor))).digest('hex'), z.sha256, z.soubor);
  }
});

test('kraje-csu: druhý přepočet a kontroly proti Eurostatu a OECD projdou', () => {
  const chyby = kontroly().filter(k => !k.ok);
  assert.deepEqual(chyby, []);
});

test('kraje-csu: data/regions.json nese přesně spočtená čísla a zdroj', () => {
  const reg = new Map(JSON.parse(cti('data/regions.json')).datasets.map(d => [d.id, d]));
  for (const [id, x] of Object.entries(JSON.parse(cti('data/kraje-csu.json')).ukazatele)) {
    const d = reg.get(id);
    assert.ok(d?.source?.url, `${id}: chybí sada nebo zdroj`);
    assert.equal(d.country_avg, x.cr, id);
    assert.deepEqual(Object.fromEntries(d.regions.map(r => [r.code, r.value])), x.kraje, id);
  }
});

test('kraje-csu: stránka krajů nepřipisuje krajským číslům zdroj celostátního ukazatele', () => {
  assert.doesNotMatch(cti('src/kraje.js'), /ind\.source/);
});
