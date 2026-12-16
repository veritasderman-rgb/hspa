// Matcher middleware.js '/data/pojistovny-:path*' kryje jen ploché soubory. Soubor v podsložce
// data/pojistovny-*/ ve Vercelu končí 502 ROUTER_CANNOT_MATCH, takže žádná taková složka nesmí existovat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');

test('data/pojistovny-* jsou jen ploché soubory (žádné podsložky)', () => {
  const slozky = fs.readdirSync(DATA, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name.startsWith('pojistovny'))
    .map((e) => e.name);
  assert.deepEqual(slozky, [], `Podsložky data/pojistovny*: ${slozky.join(', ')}. Použij ploché názvy data/pojistovny-<dataset>-<klíč>.json.`);
});
