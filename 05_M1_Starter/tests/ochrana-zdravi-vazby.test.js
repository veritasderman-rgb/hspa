import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { validujVazby, dosadCisla, clankySekce, kamDalHtml, mestoHygieny } from '../src/ochrana-zdravi-vazby.js';

const json = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const vazby = json('data/ochrana-zdravi-vazby.json');
const indikatory = Object.fromEntries(json('data/indicators.json').indicators.map(i => [i.id, i]));
const moduly = json('data/kurz.json').moduly;
const kurzMesto = json('data/kurz-mesto.json');
const html = readFileSync(new URL('../ochrana-zdravi.html', import.meta.url), 'utf8');
const sekceNaStrance = new Set([...html.matchAll(/<section[^>]*\bid="([^"]+)"/g)].map(m => m[1]));

test('vazby hygieny míří na existující sekce, lekce, indikátory a stránky', () => {
  assert.deepEqual(validujVazby(vazby, {
    indikatory, moduly, kurzMesto, sekceNaStrance,
    existujeStranka: h => existsSync(new URL(`../${h.split(/[?#]/)[0]}`, import.meta.url)),
  }), []);
});

test('validace pozná chybnou lekci, sekci i číslo napsané do textu', () => {
  const zle = { sekce: { nic: { lekce: [['verejne-zdravi', 99]] } }, mesto: { budovy: { park: { sekce: 'voda', popis: 'Bylo jich 28.' } } } };
  assert.equal(validujVazby(zle, { indikatory, moduly, kurzMesto, sekceNaStrance, existujeStranka: () => true }).length, 3);
});

test('město ukazuje čísla z kontraktu a vede na sekce stránky', () => {
  const m = mestoHygieny(kurzMesto, vazby, indikatory, { voda: 'Voda' });
  assert.equal(m.budovy.length, kurzMesto.budovy.length);
  for (const b of m.budovy) {
    assert.doesNotMatch(b.popis, /[{}]/);
    assert.ok(sekceNaStrance.has(b.cil.href.slice(1)));
  }
  assert.equal(dosadCisla('{neexistuje}', indikatory), null);
});

test('do pruhu jdou jen vydané články se společným indikátorem', () => {
  const clanky = [
    { slug: 'a.html', title: 'A', date: '2026-01-01', linked_indicators: ['spalnicky'] },
    { slug: 'b.html', title: 'B', date: '2026-02-01', linked_indicators: ['spalnicky'], published: false },
    { slug: 'c.html', title: 'C', date: '2026-02-01', linked_indicators: ['jiny'] },
  ];
  assert.deepEqual(clankySekce(['spalnicky'], clanky, new Date('2026-12-01')).map(a => a.slug), ['a.html']);
  assert.match(kamDalHtml(vazby.sekce.infekce, { indikatory, clanky, moduly, now: new Date('2026-12-01') }), /k=l2/);
});
