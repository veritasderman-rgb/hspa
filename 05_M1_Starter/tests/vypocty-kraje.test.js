// Sady kraje-csu a kraje-uzis: druhý přepočet běží v testech celý, vstup je v repozitáři.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { kontroly as dalsi } from '../ingest/vypocty/ukazatele-dalsi/kontrola.mjs';
import { kontroly as opsane } from '../ingest/vypocty/ukazatele-opsane/kontrola.mjs';
import { kontroly as ruzne } from '../ingest/vypocty/ukazatele-ruzne/kontrola.mjs';
import { kontroly as leky } from '../ingest/vypocty/ukazatele-leky-organy/kontrola.mjs';
import { kontroly as ukazatele } from '../ingest/vypocty/ukazatele-uzis/kontrola.mjs';
import { kontroly as csu } from '../ingest/vypocty/kraje-csu/kontrola.mjs';
import { kontroly as uzis } from '../ingest/vypocty/kraje-uzis/kontrola.mjs';
import { kontroly as ovzdusi } from '../ingest/vypocty/kraje-ovzdusi-opioidy/kontrola.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cti = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

for (const [sada, kontroly] of [['kraje-csu', csu], ['kraje-uzis', uzis], ['kraje-ovzdusi-opioidy', ovzdusi]]) {
  const V = `ingest/vypocty/${sada}`;

  test(`${sada}: vstup má otisky z vstup.json`, () => {
    for (const z of JSON.parse(cti(`${V}/vstup.json`)).vyber) {
      assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, V, z.soubor))).digest('hex'), z.sha256, z.soubor);
    }
  });

  test(`${sada}: druhý přepočet a kontroly proti cizím číslům projdou`, () => {
    const chyby = kontroly().filter(k => !k.ok);
    assert.deepEqual(chyby, []);
  });

  test(`${sada}: data/regions.json nese přesně spočtená čísla a zdroj`, () => {
    const reg = new Map(JSON.parse(cti('data/regions.json')).datasets.map(d => [d.id, d]));
    for (const [id, x] of Object.entries(JSON.parse(cti(`data/${sada}.json`)).ukazatele)) {
      const d = reg.get(id);
      assert.ok(d?.source?.url, `${id}: chybí sada nebo zdroj`);
      assert.equal(d.country_avg, x.cr, id);
      assert.deepEqual(Object.fromEntries(d.regions.map(r => [r.code, r.value])), x.kraje, id);
    }
  });
}

test('kraje-csu: stránka krajů nepřipisuje krajským číslům zdroj celostátního ukazatele', () => {
  assert.doesNotMatch(cti('src/kraje.js'), /ind\.source/);
});

test('kraje-uzis: mapa ani celostátní ukazatel dojezdu neberou rok 2025 se zlínskou chybou hlášení', () => {
  const d = JSON.parse(cti('data/regions.json')).datasets.find(x => x.id === 'dojezd_zzs_kraje');
  assert.ok(d.regions.every(r => r.value > 80));
  const i = JSON.parse(cti('data/indicators.json')).indicators.find(x => x.id === 'dojezd_zzs');
  assert.notEqual(i.value, 90.23);
  assert.ok(!i.trend.some(t => t.value === 90.23));
});

for (const [sada, kontroly] of [['ukazatele-uzis', ukazatele], ['ukazatele-leky-organy', leky], ['ukazatele-ruzne', ruzne], ['ukazatele-dalsi', dalsi], ['ukazatele-opsane', opsane]]) {
  test(`${sada}: otisky vstupu sedí, druhý přepočet projde a web ukazuje spočtené řady`, () => {
    const V = `ingest/vypocty/${sada}`;
    for (const z of JSON.parse(cti(`${V}/vstup.json`)).vyber) {
      assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, V, z.soubor))).digest('hex'), z.sha256, z.soubor);
    }
    assert.deepEqual(kontroly().filter(k => !k.ok), []);
  });
}
