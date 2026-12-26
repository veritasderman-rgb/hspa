import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newsletterBoxHtml, mistoVClanku } from '../src/newsletter-box.js';
import { zapamatujPrihlaseni, poPrihlaseniHtml, KLIC_KURZU, NABIDKA } from '../src/newsletter-signup.js';
import { KLIC_ODEMCENO } from '../src/kurz-engine.js';

const cti = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('přihláška v článku stojí uprostřed textu, u krátkého textu na konci', () => {
  assert.equal(mistoVClanku(2), -1);
  assert.equal(mistoVClanku(3), 2);
  assert.equal(mistoVClanku(6), 2);
  assert.equal(mistoVClanku(10), 4);
});

test('box má souhlas, past na roboty a text pro rubriku; popisky jsou escapované', () => {
  const h = newsletterBoxHtml({ id: 'x', titulek: '<b>' });
  assert.match(h, /type="checkbox"/);
  assert.match(h, /name="web"/);
  assert.doesNotMatch(h, /<b>/);

});

test('přihlášení kdekoli odemkne kurz a vypne další nabídky', () => {
  assert.equal(KLIC_KURZU, KLIC_ODEMCENO);
  const m = new Map();
  zapamatujPrihlaseni({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) });
  assert.equal(m.get(KLIC_ODEMCENO), '1');
  assert.equal(JSON.parse(m.get('zdrave-cesko/nl-popup')).subscribed, true);
  assert.match(poPrihlaseniHtml('Hotovo <x>'), /Hotovo &lt;x&gt;.*kurz\.html/);
});

test('nabídka neslibuje, že se otevření neměří (Brevo je počítá)', () => {
  for (const f of ['src/newsletter-signup.js', 'src/newsletter-popup.js', 'src/page-shared.js', 'src/hra-newsletter.js', 'newsletter.html']) {
    const text = cti(f).replace(/^\s*(\/\/|\*).*$/gm, '');
    assert.doesNotMatch(text, /[Bb]ez sledovacích pixelů|Žádné sledovací pixely/, f);
  }
  assert.ok(NABIDKA.text.length < 200);
});

test('článek o srovnávači neposílá čtenáře na stránky pod heslem', () => {
  assert.doesNotMatch(cti('clanek-srovnavac-pojistoven-zverejnen.html'), /href="pojistovn/);
});
