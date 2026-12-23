import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sestavJednotky, serad, vyberZkousku, zkontroluj, spust } from '../scripts/fakta-audit.mjs';

const cti = f => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const kurz = cti('kurz.json'), kauzy = cti('kauzy.json');
const jednotky = serad(sestavJednotky(kurz, kauzy));
const nalez = (citace, x = {}) => ({ citace, verdikt: 'potvrzeno', zavaznost: 'nizka', duvod: 'd', oprava: null, zdroj_url: 'https://a.cz', zdroj_vyrok: 'v', ...x });
const nastav = x => ({ slozka: fs.mkdtempSync(path.join(os.tmpdir(), 'fa-')), strop: 100, stropJednotky: 1, konec: Date.now() + 60000, soubezne: 3, model: 'm', log() {}, ...x });
const ok = async () => ({ cena: 0.5, vystup: { nalezy: [], rozpory: [] } });

test('jednotky pokryjí všechny lekce, moduly a kauzy, id jsou jedinečná', () => {
  const lekci = kurz.moduly.reduce((s, m) => s + m.lekce.length, 0);
  assert.equal(jednotky.length, lekci + kurz.moduly.length + kauzy.kauzy.length);
  assert.equal(new Set(jednotky.map(j => j.id)).size, jednotky.length);
  assert.equal(vyberZkousku(jednotky).length, 20);
  assert.equal(vyberZkousku(jednotky).filter(j => j.druh === 'kauza').length, 10);
});

test('smyšlená citace a chybějící zdroj dostanou výhradu', () => {
  const j = jednotky[0];
  const r = zkontroluj(j, { rozpory: [], nalezy: [nalez(j.obsah.odstavce[0]), nalez('tohle tam není'), nalez(j.obsah.nadpis, { zdroj_url: null })] });
  assert.deepEqual(r.nalezy.map(n => n.vyhrady?.length || 0), [0, 1, 1]);
});

test('útrata nepřekročí strop ani při souběhu', async () => {
  const r = await spust(jednotky, nastav({ strop: 5, zavolej: async () => ({ ...(await ok()), cena: 1 }) }));
  assert.ok(r.utraceno <= 5, String(r.utraceno));
  assert.equal(r.duvod, 'dosažen strop útraty');
});

test('navázání neplatí hotové části znovu', async () => {
  const n = nastav({ zavolej: ok });
  await spust(jednotky.slice(0, 5), n);
  const r = await spust(jednotky.slice(0, 8), n);
  assert.equal(r.utraceno, 1.5);
  assert.equal(r.hotovo, 8);
});

test('čtyři chyby za sebou běh zastaví, vypršení času také', async () => {
  let volani = 0;
  const r = await spust(jednotky, nastav({ soubezne: 1, zavolej: async () => { volani++; return { cena: 0, vystup: null, chyba: 'x' }; } }));
  assert.equal(volani, 4);
  assert.equal(r.duvod, 'čtyři chyby za sebou');
  const t = await spust(jednotky, nastav({ konec: Date.now() + 30, soubezne: 1, zavolej: async () => { await new Promise(k => setTimeout(k, 10)); return ok(); } }));
  assert.equal(t.duvod, 'vypršel čas');
  assert.ok(t.hotovo < jednotky.length);
});
