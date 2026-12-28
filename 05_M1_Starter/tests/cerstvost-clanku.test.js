import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Bez no-cache ukazoval telefon na titulní straně den starý seznam článků (28. 12. 2026).
test('titulní strana, články a rubriky se vždy ptají na čerstvý seznam článků', () => {
  for (const f of ['home', 'clanky', 'rubrika']) {
    const src = readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8');
    const volani = src.match(/\('data\/articles\.json'[^)]*\)/g) ?? [];
    assert.ok(volani.length, f);
    for (const v of volani) assert.match(v, /cache: 'no-(cache|store)'/, `${f}: ${v}`);
  }
});
