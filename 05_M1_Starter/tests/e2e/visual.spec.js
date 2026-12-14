// Vizuální kontrola — každá hlavní stránka × 3 viewporty, dvě vrstvy:
//   layout: <stránka>  BLOKUJE. Rozvržení rozbité bez ohledu na obsah: stránka
//                      přetéká do šířky, chybí <h1>,
//                      navigace nebo patička, chyba JavaScriptu, soubor 404.
//   visual: <stránka>  NEBLOKUJE. Porovnání se vzorovým snímkem; rozdíl nad
//                      1 % pixelů je varování v běhu Actions.
// Vzorové snímky obnoví Actions → „Visual + a11y regression“ → Run workflow
// → update_baseline (jen když chcete, aby varování zase něco říkala).

import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const fixture = (f) => readFileSync(fileURLToPath(new URL(`./fixtures/${f}`, import.meta.url)), 'utf8');

// Homepage ukazuje článek dne, další texty a cizí titulky — obsah, který se
// mění každý den. Snímek proto běží nad zmrazeným výřezem dat a se zastaveným
// datem; hlídá rozvržení titulní strany, ne dnešní obsah. Bez toho by spadl
// s každým nově vydaným článkem (13. 12. 2026, PR #1547).
const HOME_DEN = '2026-12-10T12:00:00';
async function zmrazHomepage(page) {
  await page.clock.setFixedTime(new Date(HOME_DEN));
  await page.route('**/data/articles.json', r => r.fulfill({ contentType: 'application/json', body: fixture('home-articles.json') }));
  await page.route('**/data/hlasy-debaty.json', r => r.fulfill({ contentType: 'application/json', body: fixture('home-debaty.json') }));
}

const PAGES = [
  { path: '/',                            name: 'home' },
  { path: '/stav.html',                   name: 'stav' },
  { path: '/clanky.html',                 name: 'articles-hub' },
  { path: '/hspa-prehled.html',           name: 'hspa-overview' },
  { path: '/tematicke-linie.html',        name: 'themes' },
  { path: '/kraje.html',                  name: 'regions' },
  { path: '/pojistenci.html',             name: 'insurees' },
  { path: '/prevence.html',               name: 'prevention' },
  { path: '/strategie.html',              name: 'strategies' },
  { path: '/glosar.html',                 name: 'glossary' },
  { path: '/jak-funguje.html',            name: 'how-it-works' },
  { path: '/pojistovny.html',             name: 'insurers' },
  // Podstránky srovnávače (P1.6, PLAN-SROVNAVAC-POJISTOVEN.md § 2.8)
  { path: '/pojistovny-kmen.html',        name: 'insurers-kmen' },
  { path: '/pojistovny-penize.html',      name: 'insurers-penize' },
  { path: '/pojistovny-prevence.html',    name: 'insurers-prevence' },
  { path: '/pojistovny-aplikace.html',    name: 'insurers-aplikace' },
  { path: '/pojistovny-gramotnost.html',  name: 'insurers-gramotnost' },
  { path: '/pojistovny-metodika.html',    name: 'insurers-metodika' },
  { path: '/pojistovny-indikatory.html',  name: 'insurers-indikatory' },
  { path: '/pojistovny-instituce.html',   name: 'insurers-instituce' },
  { path: '/pojistovny-prispevky.html',   name: 'insurers-prispevky' },
  { path: '/pojistovna.html?zp=111',      name: 'insurers-profil' },
  // Pozn.: dlouhé články (clanek-*.html) se z vizuálních snapshotů vynechávají —
  // Article Visuals používají JS count-up animace (requestAnimationFrame), které
  // CSS `animation:none` nezastaví, takže snapshot padá na nedeterministický
  // frame. Přístupnost článků pokrývá a11y.spec.js; layout dashboardových
  // stránek (stabilní) pokrývají snapshoty výše.
  //
  // o-projektu.html (about) je rovněž vyřazena z VISUAL snapshotu: její
  // fullPage výška kolísá o ±1px mezi běhy (sub-pixel zaokrouhlení dlouhé
  // textové stránky + async [data-stat] skóre), což působí nedeterministický
  // size mismatch. Přístupnost about pokrývá a11y.spec.js.
];

// Tmavý režim: web nesleduje prefers-color-scheme, motiv se přepíná ručně
// (src/page-shared.js initThemeEarly, localStorage 'hspa-theme' → data-theme).
// Snapshot dark varianty drží tokenový přepínač stránek, které mají vlastní
// barevné plochy (srovnávač pojišťoven: .zpc-lvl-*, karty, matice).
const DARK_PAGES = [
  { path: '/pojistovny.html', name: 'insurers' },
  // z podstránek jen kmen (nejvíc barevných ploch); ostatní sdílejí tytéž tokeny, baseline nebobtná
  { path: '/pojistovny-kmen.html', name: 'insurers-kmen' },
];

test.beforeEach(async ({ page }) => {
  // Awareness popup (Týden zdraví) se od PR #898 zobrazuje takřka okamžitě
  // (300 ms) jako centrovaný modal s podkladem přes celou stránku — během
  // kampaně by překryl KAŽDÝ snapshot (~85 % pixelů diff) a mimo kampaň by
  // zmizel, takže baseline by nebyla stabilní. Totéž platí pro sezonní popup
  // „průvodce vedry" (vedra-popup.js, okno 1. 6. – 31. 8.), který od
  // 10. 8. 2026 přebíral přednost, jakmile je awareness vypnutý, a překryl
  // každý snapshot. Pro vizuální regresi všechny tři popupy deterministicky
  // vypneme přes idempotentní guard flagy modulů (awareness-popup.js /
  // newsletter-popup.js / vedra-popup.js kontrolují window.__*PopupInit
  // a s nastaveným flagem se vůbec neinicializují).
  await page.addInitScript(() => {
    window.__awPopupInit = true;
    window.__nlPopupInit = true;
    window.__vdPopupInit = true;
  });
});

async function settle(page) {
  // Vypni animace + počkej na async fetch dokončení a načtení fontů
  await page.addStyleTag({ content: '* { animation: none !important; transition: none !important; }' });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  // Počkej, až se naplní [data-stat] placeholdery (skóre/počty se dopočítají
  // async z dat) — dokud drží „—", mění se výška stránky o ±1px mezi běhy
  // a fullPage snapshot je nedeterministický (size mismatch).
  await page.waitForFunction(() => {
    const els = Array.from(document.querySelectorAll('[data-stat]'));
    return els.length === 0 || els.every(el => el.textContent.trim() !== '—');
  }, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(600);
}

// Snímek výřezu (ne fullPage) je jen UPOZORNĚNÍ, test kvůli němu nespadne.
// Dřív byl rozdíl nad 1 % pixelů chyba: stačil nový článek na titulní straně,
// nová strategie nebo čerstvá krajská data a `e2e` zčervenalo na každém PR,
// dokud někdo ručně neobnovil vzorové snímky (10.–14. 12. 2026 padalo 50 běhů
// z 55, vždy jen kvůli obsahu). Rozbité rozvržení teď chytá test `layout:`
// níž, který na obsahu nezávisí. Rozdíl ve snímku se vypíše jako varování
// v běhu Actions a snímky jsou v artefaktu playwright-report.
// <canvas> grafy renderují nedeterministicky a .masthead-date se mění každý
// den — obojí maskujeme.
async function shot(page, file) {
  const varuj = (co) => {
    const popis = `${test.info().project.name} · ${file}: ${co}`;
    test.info().annotations.push({ type: 'vizuální rozdíl', description: popis });
    console.log(`::warning title=Vizuální rozdíl (neblokuje)::${popis}`);
  };
  // Chybějící vzor by Playwright zapsal a test shodil; nová stránka má projít.
  // Při ruční obnově (--update-snapshots) se ale musí k porovnání dostat,
  // jinak by nová stránka vzor nikdy nedostala.
  const obnova = ['all', 'changed'].includes(test.info().config.updateSnapshots);
  if (!obnova && !existsSync(test.info().snapshotPath(file))) { varuj('vzorový snímek zatím není'); return; }
  try {
    await expect(page).toHaveScreenshot(file, {
      fullPage: false,
      mask: [page.locator('canvas'), page.locator('.masthead-date')],
    });
  } catch (e) {
    const prvni = String(e?.message ?? e).split('\n').map(r => r.trim()).filter(Boolean)
      .find(r => /pixels|doesn't exist|different/.test(r)) ?? 'snímek se liší od vzoru';
    varuj(prvni);
  }
}

// Co blokuje: rozvržení, které je rozbité bez ohledu na to, jaký obsah na
// stránce zrovna je.
async function overRozvrzeni(page, name) {
  const stav = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const main = document.querySelector('main');
    const h1 = document.querySelector('h1');
    const r = (el) => el?.getBoundingClientRect();
    return {
      presah: document.documentElement.scrollWidth - vw,
      mainVyska: Math.round(r(main)?.height ?? 0),
      h1: h1 ? { text: h1.textContent.trim().length, sirka: Math.round(r(h1).width), vyska: Math.round(r(h1).height) } : null,
      nav: !!document.querySelector('#moduleNav')?.children.length,
      paticka: Math.round(r(document.querySelector('footer'))?.height ?? 0),
      rozbiteObrazky: Array.from(document.images).filter(i => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map(i => i.getAttribute('src')).slice(0, 3),
    };
  });
  expect(stav.presah, `${name}: stránka přetéká do šířky o ${stav.presah} px`).toBeLessThanOrEqual(1);
  expect(stav.mainVyska, `${name}: <main> je prázdný`).toBeGreaterThan(200);
  expect(stav.h1, `${name}: chybí <h1>`).not.toBeNull();
  expect(stav.h1.text, `${name}: <h1> je bez textu`).toBeGreaterThan(0);
  expect(stav.h1.sirka * stav.h1.vyska, `${name}: <h1> není vidět`).toBeGreaterThan(0);
  expect(stav.nav, `${name}: navigace se nevykreslila`).toBe(true);
  expect(stav.paticka, `${name}: patička se nevykreslila`).toBeGreaterThan(0);
  expect(stav.rozbiteObrazky, `${name}: obrázky, které se nenačetly`).toEqual([]);
}

// Navigace se na desktopu musí vejít na jeden řádek. Když se nevejde (nová
// položka, další šipka podmenu), přepínač motivu spadne na druhý řádek
// a posune obsah všech stránek o 50 px — snímky pak padají na stránkách, kde
// to o subpixel nevyjde, a z diffu není poznat proč (3. 12. 2026, PR #1462).
// Tenhle test řekne příčinu rovnou.
test('desktopová navigace je na jednom řádku', async ({ page }) => {
  // Platí pro desktopovou šířku; na tabletu se navigace láme záměrně a na
  // mobilu ji nahrazuje hamburger.
  if (page.viewportSize().width < 1280) return;
  for (const path of ['/', '/glosar.html', '/kraje.html', '/hlasy.html']) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts && document.fonts.ready);
    const rows = () => page.evaluate(() => {
      const el = document.querySelector('.module-nav');
      const mids = Array.from(el.children)
        .map(c => c.getBoundingClientRect())
        .filter(r => r.width > 0)
        .map(r => Math.round(r.top + r.height / 2));
      return new Set(mids).size;
    });
    expect(await rows(), `${path}: položky navigace na více řádcích`).toBe(1);
    // Rezerva: poslední položku rozšíříme o 3 px a řádek se pořád nesmí zalomit.
    await page.addStyleTag({ content: '.module-nav > :last-child { margin-right: 3px !important; }' });
    expect(await rows(), `${path}: navigace je na doraz, o 3 px širší se zalomí`).toBe(1);
  }
});

for (const { path, name } of PAGES) {
  test(`layout: ${name}`, async ({ page }) => {
    const chyby = [];
    const nenacteno = [];
    page.on('pageerror', e => chyby.push(e.message));
    page.on('response', r => {
      const u = new URL(r.url());
      if (r.status() >= 400 && u.origin === new URL(page.url() || 'http://localhost').origin) nenacteno.push(`${r.status()} ${u.pathname}`);
    });
    if (path === '/') await zmrazHomepage(page);
    await page.goto(path, { waitUntil: 'networkidle' });
    await settle(page);
    await overRozvrzeni(page, name);
    expect(chyby, `${name}: chyby JavaScriptu`).toEqual([]);
    expect(nenacteno, `${name}: soubory, které se nenačetly`).toEqual([]);
  });

  test(`visual: ${name}`, async ({ page }) => {
    if (path === '/') await zmrazHomepage(page);
    await page.goto(path, { waitUntil: 'networkidle' });
    await settle(page);
    await shot(page, `${name}.png`);
  });
}

for (const { path, name } of DARK_PAGES) {
  test(`visual: ${name} (dark)`, async ({ page }) => {
    // Motiv nastavíme už před načtením stránky (render JS čte currentTheme),
    // a po načtení ho pro jistotu vynutíme i na <html>.
    await page.addInitScript(() => {
      try { localStorage.setItem('hspa-theme', 'dark'); } catch (_) { /* bez storage */ }
    });
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await settle(page);
    await shot(page, `${name}-dark.png`);
  });
}
