// Přenese přesměrování a hlavičky samostatného webu pohotovostí do kořenového
// 05_M1_Starter/vercel.json s podmínkou na hostitele pohotovost.app.
//
// Proč: Vercel čte vercel.json z Root Directory projektu (05_M1_Starter), ne
// z výstupního adresáře dist-pohotovosti/. Projekt pohotovost-app proto dostává
// konfiguraci HSPA (mimo jiné Permissions-Policy geolocation=(), která na webu
// pohotovostí vypíná hledání podle polohy). Pravidla distu tedy patří do
// kořenového vercel.json s `has: host`, pravidla HSPA s `missing: host`.
//
// Spuštění: npm run sync:pohotovosti-vercel (po změně okresů/měst nebo hlaviček
// v scripts/build-pohotovosti-site.js). Hlídá tests/pohotovosti-site.test.js.
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build-pohotovosti-site.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const POHOTOVOST_HOST = '(?:pohotovost\\.app|pohotovost-app[a-z0-9-]*\\.vercel\\.app)';
const SECURITY = /Content-Security-Policy|Permissions-Policy|X-Frame-Options/;

export function mergeVercel(root, dist, host = POHOTOVOST_HOST) {
  const cond = [{ type: 'host', value: host }];
  const isOn = (r) => (r.has ?? []).some(c => c.type === 'host' && c.value === host);
  const hspaRedirects = (root.redirects ?? []).filter(r => !isOn(r))
    .map(({ missing, ...r }) => ({ ...r, missing: cond }));
  const hspaHeaders = (root.headers ?? []).filter(h => !isOn(h)).map(({ missing, ...h }) => {
    if (!h.headers.some(x => SECURITY.test(x.key))) return h;
    const { source, headers, ...rest } = h;
    return { source, missing: cond, headers, ...rest };
  });
  return {
    ...root,
    redirects: [
      ...dist.redirects.map(r => ({ source: r.source, has: cond, destination: r.destination, permanent: r.permanent })),
      ...hspaRedirects,
    ],
    headers: [...hspaHeaders, ...dist.headers.map(h => ({ source: h.source, has: cond, headers: h.headers }))],
  };
}

function main() {
  const out = mkdtempSync(join(tmpdir(), 'poh-vercel-'));
  try {
    build({ out, quiet: true });
    const dist = JSON.parse(readFileSync(join(out, 'vercel.json'), 'utf8'));
    const file = resolve(ROOT, 'vercel.json');
    const root = JSON.parse(readFileSync(file, 'utf8'));
    const merged = mergeVercel(root, dist);
    writeFileSync(file, JSON.stringify(merged, null, 2) + '\n');
    console.log(`vercel.json: ${dist.redirects.length} přesměrování a ${dist.headers.length} hlaviček pro pohotovost.app`);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
