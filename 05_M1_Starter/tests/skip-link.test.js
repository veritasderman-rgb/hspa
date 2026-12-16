// Každá kořenová HTML stránka s <main> musí mít skip-link (WCAG 2.4.1):
// <a class="skip-link" href="#X"> jako první potomek <body>, a id X musí
// existovat ve stránce (jinak odkaz nikam nevede). Generátory (viz
// docs/workflows.md) skip-link zapisují, aby ho regenerace neodstranila.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bezKomentaru = (h) => h.replace(/<!--[\s\S]*?-->/g, '');

// Stránky bez <body> (neúplný HTML dokument) — skip-link nemá kam vložit.
// Známé dluhy; test hlídá, že výjimka platí jen dokud je stránka opravdu bez <body>.
const BEZ_BODY = new Set([
  'clanek-plicni-screening-ucast.html',
  'clanek-preziti-karcinom-plic.html',
]);

const htmlSoubory = readdirSync(ROOT).filter((f) => f.endsWith('.html')).sort();

const stranky = htmlSoubory
  .map((f) => ({ f, h: bezKomentaru(readFileSync(resolve(ROOT, f), 'utf8')) }))
  .filter(({ h }) => /<main\b/i.test(h));

test('skip-link: korpus obsahuje stránky s <main>', () => {
  assert.ok(stranky.length > 800, `nalezeno jen ${stranky.length} stránek s <main>`);
});

test('skip-link: každá stránka s <main> má skip-link přímo za <body>', () => {
  const chybi = [];
  for (const { f, h } of stranky) {
    if (BEZ_BODY.has(f)) continue;
    const m = /<body\b[^>]*>\s*<a class="skip-link" href="#([^"]+)">[^<]+<\/a>/i.exec(h);
    if (!m) chybi.push(f);
  }
  assert.deepEqual(chybi, [], `stránky bez skip-linku za <body>: ${chybi.join(', ')}`);
});

test('skip-link: cíl odkazu existuje jako id na stránce', () => {
  const rozbite = [];
  for (const { f, h } of stranky) {
    if (BEZ_BODY.has(f)) continue;
    const m = /<a class="skip-link" href="#([^"]+)">/i.exec(h);
    if (!m) continue;
    const cil = m[1];
    const existuje = new RegExp(`\\sid=["']${cil.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`).test(h);
    if (!existuje) rozbite.push(`${f} → #${cil}`);
  }
  assert.deepEqual(rozbite, [], `skip-link na neexistující id: ${rozbite.join(', ')}`);
});

test('skip-link: výjimky z BEZ_BODY jsou stále bez <body> a s <main>', () => {
  for (const f of BEZ_BODY) {
    const h = bezKomentaru(readFileSync(resolve(ROOT, f), 'utf8'));
    assert.ok(/<main\b/i.test(h), `${f} už nemá <main> — vyřaď ho z BEZ_BODY`);
    assert.ok(!/<body\b/i.test(h), `${f} už má <body> — přidej skip-link a vyřaď ho z BEZ_BODY`);
  }
});
