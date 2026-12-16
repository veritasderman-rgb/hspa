// ES moduly v /src nemají otisk v názvu souboru. Kdyby je prohlížeč držel v cache
// (dřív max-age=3600), po nasazení smíchá staré moduly s novými: nový modul importuje
// export, který stará kopie z cache nemá, celý graf importů spadne a stránka zůstane
// bez dat i bez navigace (incident 16. 12. 2026, iPad Safari). Proto se /src vždy
// revaliduje přes ETag (304 je levná).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('vercel.json: /src/* se revaliduje při každém načtení', () => {
  const cfg = JSON.parse(readFileSync(resolve(ROOT, 'vercel.json'), 'utf8'));
  const src = cfg.headers.filter((h) => h.source === '/src/(.*)');
  assert.ok(src.length > 0, 'chybí pravidlo hlaviček pro /src/(.*)');
  for (const h of src) {
    const cc = h.headers.find((x) => x.key.toLowerCase() === 'cache-control')?.value || '';
    assert.match(cc, /max-age=0/, `/src má mít max-age=0, je: ${cc}`);
    assert.match(cc, /must-revalidate|no-cache/, `/src má vynutit revalidaci, je: ${cc}`);
  }
});

test('build-pohotovosti-site: /src/* se revaliduje i na pohotovost.app', () => {
  const s = readFileSync(resolve(ROOT, 'scripts/build-pohotovosti-site.js'), 'utf8');
  const m = s.match(/source: '\/src\/\(\.\*\)'[^\n]*value: '([^']+)'/);
  assert.ok(m, 'chybí pravidlo /src v build-pohotovosti-site.js');
  assert.match(m[1], /max-age=0/);
});
