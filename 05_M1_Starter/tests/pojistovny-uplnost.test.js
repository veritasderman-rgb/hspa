// Audit úplnosti dat srovnávače po pojišťovnách (scripts/pojistovny-uplnost.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KODY, listy, skupinyZp, uplnost, nacti } from '../scripts/pojistovny-uplnost.js';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');

test('listy: prázdné hodnoty, obálka {hodnota}, pole záznamů podle roku', () => {
  assert.deepEqual(listy({ a: 1, b: null, c: { hodnota: null }, d: { hodnota: 5, zdroj: 'x' }, pozn: 'text', roky: [{ rok: 2024, x: 1 }, { rok: 2025, x: '' }] }),
    { a: true, b: false, c: false, d: true, 'roky[2024].rok': true, 'roky[2024].x': true, 'roky[2025].rok': true, 'roky[2025].x': false });
});

test('skupinyZp: objekt s kódy i pole záznamů s `kod`; méně než čtyři ZP skupina není', () => {
  const obj = Object.fromEntries(KODY.map((k) => [k, { a: 1 }]));
  assert.deepEqual(skupinyZp({ matice: obj }).map((s) => s.cesta), ['matice']);
  assert.equal(skupinyZp({ pojistovny: KODY.map((kod) => ({ kod })) })[0].cesta, 'pojistovny');
  assert.deepEqual(skupinyZp({ x: { 111: 1, 201: 2 } }), []);
});

test('uplnost: mezera = údaj, který má aspoň polovina pojišťoven; zvláštnost jedné ZP se nepočítá', () => {
  const pojistovny = KODY.map((kod, i) => ({ kod, kmen: 100, limit: i < 5 ? 3 : null, jen_vzp: i === 0 ? 1 : null }));
  const u = uplnost({ 'pojistovny-test.json': { pojistovny } });
  const d = u.datasety[0];
  assert.equal(d.ocekavano, 2, 'kmen a limit; jen_vzp má jediná ZP');
  assert.deepEqual(d.zp['111'], { ma: 2, chybi: [] });
  assert.deepEqual(d.zp['213'], { ma: 1, chybi: ['limit'] });
  assert.equal(u.celkem['211'].ma, 1);
});

test('uplnost nad skutečnými daty: VoZP a ZPŠ nemají zprávu o síti, řady z MZ jsou úplné', () => {
  const u = uplnost(nacti(DATA));
  const d = (n) => u.datasety.find((x) => x.soubor === n);
  const zs = d('pojistovny-zpravy-siti.json');
  for (const k of ['201', '209']) assert.ok(zs.zp[k].ma / zs.ocekavano < 0.01, `${k} má jen inventář, žádná data sítě`);
  assert.ok(zs.zp['111'].ma / zs.ocekavano > 0.99);
  for (const k of KODY) assert.equal(d('pojistovny-prerozdeleni.json').zp[k].chybi.length, 0, k);
  for (const k of KODY) assert.ok(u.celkem[k].ocekavano > 1000);
});
