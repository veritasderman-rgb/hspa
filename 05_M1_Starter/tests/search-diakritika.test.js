// Hledání bez diakritiky, zvýrazňování bez rozbití entit a bezpečné dekódování hashe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, searchIndex, highlight } from '../src/search.js';
import { normText, safeDecode, safeHashId } from '../src/text-utils.js';

const index = buildIndex({
  articles: [{ slug: 'clanek-a.html', title: 'Duševní zdraví dětí', perex: 'Lékaři varují', tag: 'psychiatrie' }],
  indicators: [{ id: 'x', name: 'Počet lékařů', domain: 'Struktury' }],
  glossary: [{ key: 'Lék', anchor: 'lek', short_def: 'léčivý přípravek' }],
});

test('dotaz bez diakritiky najde položky s diakritikou', () => {
  assert.equal(searchIndex('dusevni', index).length, 1);
  assert.equal(searchIndex('lekari', index).length >= 1, true);
  assert.equal(searchIndex('duševní', index).length, 1);
  assert.equal(searchIndex('DUSEVNI zdravi', index)[0].id, 'clanek-a.html');
});

test('fulltext (normalizovaný normText) se hledá bez diakritiky', () => {
  const ft = new Map([['clanek-a.html', normText('tělo článku o šestinedělí')]]);
  assert.equal(searchIndex('sestinedeli', index, ft).length, 1);
});

test('přesná shoda s diakritikou má mírně vyšší skóre', () => {
  const a = searchIndex('duševní', index)[0]._score;
  const b = searchIndex('dusevni', index)[0]._score;
  assert.ok(a > b);
});

test('highlight: dotaz "amp" nezvýrazní vnitřek entity &amp;', () => {
  const out = highlight('Tom & Jerry', 'amp');
  assert.equal(out, 'Tom &amp; Jerry');
  assert.ok(!out.includes('<mark>'));
});

test('highlight: dotaz bez diakritiky zvýrazní slovo s diakritikou', () => {
  assert.equal(highlight('Duševní zdraví', 'dusevni'), '<mark>Duševní</mark> zdraví');
});

test('highlight: escapuje HTML v původním textu i uvnitř zvýraznění', () => {
  assert.equal(highlight('a <b>tom</b> & co', 'tom'), 'a &lt;b&gt;<mark>tom</mark>&lt;/b&gt; &amp; co');
  assert.equal(highlight('x<y', 'x<'), '<mark>x&lt;</mark>y');
});

test('highlight: překrývající se shody se sloučí', () => {
  assert.equal(highlight('lekari', 'lek eka'), '<mark>leka</mark>ri');
});

test('safeDecode / safeHashId nevyhodí na špatném escapu', () => {
  assert.equal(safeDecode('%'), '%');
  assert.equal(safeHashId('#%'), '%');
  assert.equal(safeHashId('#%E0%A4%A'), '%E0%A4%A');
  assert.equal(safeHashId('#kau%C5%BEa'), 'kauža');
  assert.equal(safeHashId(''), '');
});
