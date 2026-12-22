// Samostatné prostředí kurzu „Linky“ (kurz.html, src/kurz-linky.css, src/kurz.js).
// Mapu linek na úvodu hlídá tests/kurz-linky-mapa.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { posledniMisto, krokyModulu } from '../src/kurz-engine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cti = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = cti('kurz.html');
const js = cti('src/kurz.js');
const css = cti('src/kurz-linky.css').replace(/\/\*[\s\S]*?\*\//g, '');
const moduly = JSON.parse(cti('data/kurz.json')).moduly;

test('prostředí Linky má jen kurz.html, ostatní stránky kurzu se nemění', () => {
  assert.match(html, /<body class="kur-linky">/);
  assert.ok(html.indexOf('src/kurz.css') < html.indexOf('src/kurz-linky.css'), 'styl prostředí se načítá po kurz.css');
  for (const f of ['kurz-laborator.html', 'kurz-trasovani.html']) assert.doesNotMatch(cti(f), /kur-linky|kurz-linky/, f);
  // Každé pravidlo kromě @font-face, @media a tříd, které vznikly s prostředím, stojí pod .kur-linky.
  assert.doesNotMatch(css, /^(body|html|p|a|h\d|\.topbar|\.brand)\s*[{,]/m);
});

test('hlavička kurzu: bez menu webu, se značkou, mapou kurzu a skip-linkem', () => {
  assert.doesNotMatch(html, /id="moduleNav"|masthead-strip/);
  assert.match(html, /class="skip-link" href="#content"/);
  assert.match(html, /<header class="topbar kur-hlava">\s*<div class="brand">\s*<a href="index\.html" class="brand-link">/, 'renderBrandMark vkládá kompas do .topbar .brand');
  assert.match(html, /<a class="kur-hlava-mapa" href="kurz\.html">Mapa kurzu<\/a>/);
  // renderModuleNav dál řídí popupy, značku a JSON-LD; přepínač motivu a hledání si kurz zapojí sám.
  for (const f of ['renderModuleNav(', 'initSiteSearch(', 'wireThemeToggle(', 'injectScrollToTop(', "import './analytics.js'"]) assert.ok(js.includes(f), f);
});

test('zmenšená patička nese povinné údaje a soukromí', () => {
  const paticka = js.slice(js.indexOf('function patickaHtml'), js.indexOf('let DATA = null;'));
  for (const t of ['Vydavatel Josef Pavlovic', 'CC-BY 4.0', 'Není oficiálním portálem', 'sledovací cookies', '#kurSoukromi', 'newsletter.html#osobni-udaje', 'o-projektu.html']) assert.ok(paticka.includes(t), t);
});

test('písmo Overpass je z vlastního serveru a soubory existují', () => {
  const zdroje = [...css.matchAll(/url\('([^']+)'\)/g)].map(m => m[1]);
  assert.equal(zdroje.length, 2);
  for (const u of zdroje) assert.ok(fs.existsSync(path.join(ROOT, 'src', u)), u);
  assert.doesNotMatch(html + css, /fonts\.(googleapis|gstatic)/);
});

test('červená jen „tady jste“ a chybná odpověď, žádné přechody barev ani verzálky', () => {
  const pravidla = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => [m[1].trim(), m[2]]);
  for (const [sel, telo] of pravidla) {
    if (/(background|color|border-color|border|stroke|fill)\s*:[^;]*var\(--(tady|tady-inkoust|bad)\)/.test(telo)) {
      assert.match(sel, /tady|aria-current|chyba|--ne/, `červená mimo povolené místo: ${sel}`);
    }
  }
  assert.doesNotMatch(css, /linear-gradient|radial-gradient|text-transform:\s*uppercase/);
});

test('kvíz: jeden formulář, vyhodnocuje se celý najednou a odpovědi se ukládají stejně', () => {
  assert.equal((js.match(/<form id="kurKviz"/g) || []).length, 1);
  assert.match(js, /vyhodnotKviz\(m\.kviz, odpovedi\)/);
  assert.match(js, /const zmena = \{ kviz: vysledek\.spravne, datum: new Date\(\)\.toISOString\(\)\.slice\(0, 10\) \};\s*if \(hotovoNyni\) zmena\.odpovedi = odpovedi;/);
  for (const t of ['✓ Správně', '✓ Správná odpověď', '✕ Vaše volba']) assert.ok(js.includes(t), `stav volby slovem: ${t}`);
});

test('posledniMisto: naposledy začatý nedokončený modul, jinak další nehotový, jinak null', () => {
  const [a, b, c] = moduly;
  const hotovo = { kviz: 5, datum: '2026-12-22' };
  assert.equal(posledniMisto(moduly, {}, {}, true), null);
  assert.equal(posledniMisto(moduly, { [a.id]: { krok: 'prehled', videne: ['prehled'] } }, {}, true), null, 'jen otevřený přehled není rozdělaná lekce');
  const kroky = { [a.id]: { krok: 'l2', videne: ['l1', 'l2'] }, [b.id]: { krok: 'l3', videne: ['l3'] } };
  assert.deepEqual(posledniMisto(moduly, kroky, {}, true), { modul: b.id, krok: 'l3', nazev: b.lekce[2].nadpis });
  assert.equal(posledniMisto(moduly, kroky, {}, false).modul, a.id, 'zamčený modul se nenabízí');
  assert.equal(posledniMisto(moduly, kroky, { [b.id]: hotovo }, true).modul, a.id, 'hotový modul se přeskočí');
  assert.deepEqual(posledniMisto(moduly, kroky, { [a.id]: hotovo, [b.id]: hotovo }, true), { modul: c.id, krok: 'l1', nazev: c.lekce[0].nadpis });
  assert.equal(posledniMisto(moduly, { [a.id]: { krok: 'l99', videne: [] } }, {}, true), null, 'neplatný krok');
  assert.equal(posledniMisto(moduly, kroky, Object.fromEntries(moduly.map(m => [m.id, hotovo])), true), null);
});

test('kroky lekcí nesou čas videa a čtení pro dvě tlačítka', () => {
  const videa = JSON.parse(cti('data/kurz-videa.json'));
  for (const m of moduly) for (const k of krokyModulu(m, videa).filter(x => x.typ === 'lekce')) {
    assert.ok(k.cas.cteni > 0, `${m.id} ${k.id}`);
    assert.equal(k.cas.video > 0, k.videa.length > 0, `${m.id} ${k.id}`);
  }
});
