// Ověří, že odkazy v data/zpravy-mzd-zdroje.json pořád vedou na živou stránku.
// Weby, které roboty odmítají (403/406/429), se hlásí jako „neověřeno“, ne jako chyba:
// rozbitý odkaz je 404/410 nebo nedostupný server.
//
// Spuštění: npm run verify:zpravy-mzd-zdroje
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'Mozilla/5.0 (compatible; ZdraveCesko-HSPA/1.0)';

export function stav(status) {
  if (status >= 200 && status < 400) return 'ok';
  if ([401, 403, 406, 429].includes(status)) return 'neovereno';
  return 'chyba';
}

async function main() {
  const { temata } = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'zpravy-mzd-zdroje.json'), 'utf8'));
  let chyb = 0;
  for (const t of temata) {
    for (const z of t.zdroje) {
      let s = 0;
      try {
        const res = await fetch(z.url, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
        s = res.status;
      } catch { s = 0; }
      const v = stav(s);
      if (v !== 'ok') console.log(`${v === 'chyba' ? '!' : '?'} ${s || 'bez odpovědi'} ${t.id}: ${z.url}`);
      if (v === 'chyba') chyb++;
    }
  }
  console.log(chyb ? `Rozbitých odkazů: ${chyb}` : 'Odkazy v pořádku.');
  process.exit(chyb ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
