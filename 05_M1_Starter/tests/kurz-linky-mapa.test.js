// Mapa kurzu jako plán linek (src/kurz-linky-mapa.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAPA_KURZU } from '../src/kurz-engine.js';
import { BARVY_LINEK, PLAN, POLOHY, SPOJKY, TRASY, linkyHtml, videneLekce } from '../src/kurz-linky-mapa.js';

const { moduly } = JSON.parse(fs.readFileSync(new URL('../data/kurz.json', import.meta.url), 'utf8'));

test('linky: každý modul má právě jednu stanici a leží uvnitř plánu', () => {
  const stanice = TRASY.flatMap(t => t.stanice);
  assert.deepEqual([...stanice].sort(), moduly.map(m => m.id).sort());
  assert.deepEqual(Object.keys(POLOHY).sort(), [...stanice].sort());
  for (const [x, y] of Object.values(POLOHY)) assert.ok(x > 0 && x < PLAN.sirka && y > 0 && y < PLAN.vyska);
  assert.equal(new Set(Object.values(POLOHY).map(String)).size, stanice.length, 'dvě stanice na jednom místě');
});

test('linky: linky odpovídají skupinám MAPA_KURZU a spojky jejím návaznostem', () => {
  assert.equal(TRASY.length, MAPA_KURZU.radky.length);
  assert.equal(BARVY_LINEK.length, TRASY.length);
  TRASY.forEach((t, i) => assert.deepEqual([...t.stanice].sort(), [...MAPA_KURZU.radky[i].uzly].sort()));
  const vazby = [...MAPA_KURZU.hrany, ...MAPA_KURZU.souvisi].map(([a, b]) => [a, b].sort().join());
  for (const s of SPOJKY) assert.ok(vazby.includes([...s].sort().join()), `spojka bez opory: ${s}`);
});

test('linky: bez postupu se začíná první lekcí, stanice vedou do nové záložky', () => {
  const html = linkyHtml({ moduly });
  assert.match(html, /Tady se začíná: Kudy tečou peníze/);
  assert.match(html, /class="kur-linky-jet" href="kurz\.html\?m=penize&amp;k=l1">Začít první lekcí/);
  assert.equal((html.match(/data-stanice="/g) || []).length, moduly.length);
  assert.equal((html.match(/target="_blank" rel="noopener" data-stanice/g) || []).length, moduly.length);
  assert.equal((html.match(/odemkne se e-mailem/g) || []).length, moduly.length - 1);
  assert.doesNotMatch(linkyHtml({ moduly, odemceno: true }), /odemkne se e-mailem/);
});

test('linky: rozdělaný modul ukáže otevřené lekce, místo i tlačítko Pokračovat', () => {
  const kroky = { uhrady: { krok: 'l3', videne: ['prehled', 'l1', 'l2', 'l3'] } };
  const html = linkyHtml({ moduly, kroky, odemceno: true, pokracovat: { modul: 'uhrady', krok: 'l3', nazev: 'x' } });
  assert.match(html, /Tady jste skončili: Jak se platí za péči/);
  assert.match(html, /href="kurz\.html\?m=uhrady&amp;k=l3">Pokračovat</);
  assert.equal((html.match(/zastavka--hotovo/g) || []).length, 2);
  assert.equal((html.match(/aria-current="step"/g) || []).length, 1);
  assert.match(html, /Jste tady\. Otevřené 3 z 5 lekcí/);
  assert.deepEqual(videneLekce(moduly[0], undefined), []);
  assert.match(linkyHtml({ moduly, pokracovat: { modul: 'neexistuje', krok: 'l1' } }), /Tady se začíná/);
});
