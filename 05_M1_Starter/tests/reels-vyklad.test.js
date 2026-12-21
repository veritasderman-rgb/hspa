// Videa ke kurzu (styl vyklad): scénáře v social/reels/kurz/ musí projít validací
// stylu. Hlasové stopy v repu nejsou, proto se tu validuje bez pole `voice`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, compile, frameSvg, sentences } from '../social/reels/lib/vyklad-scene.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'social', 'reels', 'kurz');
const scripts = fs.readdirSync(DIR).filter(f => /^kurz-.*\.json$/.test(f)).sort();
const bezHlasu = s => ({ ...s, beats: s.beats.map(({ voice, ...b }) => b) });

test('vyklad: věty se nedělí za zkratkou ani za řadovou číslovkou', () => {
  assert.deepEqual(sentences('Zaplatily 504,6 mld. Kč. K 31. březnu 1998 jich bylo deset. Platí § 21c zákona č. 592/1992 Sb. Konec.'),
    ['Zaplatily 504,6 mld. Kč.', 'K 31. březnu 1998 jich bylo deset.', 'Platí § 21c zákona č. 592/1992 Sb.', 'Konec.']);
});

test('vyklad: číslo mimo citace validátor odmítne', () => {
  const s = { slug: 'x', style: 'vyklad', format: 'landscape', source_line: 'Zdroj', facts: [{ quote: JSON.parse(fs.readFileSync(path.join(DIR, 'kurz-penize-l1-a.json'), 'utf8')).facts.find(x => x.quote.includes('13,5')).quote }],
    beats: [{ type: 'cislo', dur: 5, title: 'Sazba', value: '14,5 %', line: 'Sazba je vyšší.' }, { type: 'outro', dur: 4, punch: 'Konec.' }] };
  assert.ok(validate(s).errors.some(e => e.includes('14,5')));
  s.beats[0].value = '13,5 %';
  assert.deepEqual(validate(s).errors, []);
});

for (const f of scripts) {
  test(`vyklad: ${f} projde validací a vykreslí se`, () => {
    const s = bezHlasu(JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));
    const { errors } = validate(s);
    assert.deepEqual(errors, []);
    assert.equal(s.slug, f.replace(/\.json$/, ''));
    assert.ok(s.module && s.lesson && s.video, 'chybí module / lesson / video');
    const tl = compile(s);
    for (const b of tl.beats) assert.ok(frameSvg(tl, (b.t0 + b.t1) / 2).startsWith('<svg'));
  });
}

test('vyklad: hodnota, která řídí délku sloupce, musí odpovídat popisku', () => {
  const s = bezHlasu(JSON.parse(fs.readFileSync(path.join(DIR, 'kurz-penize-l3-a.json'), 'utf8')));
  const b = s.beats.find(x => x.type === 'sloupce');
  b.bars[0].value = 9999;
  assert.ok(validate(s).errors.some(e => e.includes('9999')));
});
