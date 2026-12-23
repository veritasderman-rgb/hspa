// Testy pro src/analytics.js — custom eventy a delegated event handling.
//
// Pure helper functions tested standalone (extractIndicatorId, isLocalEnv).
// Plus simulated DOM events for delegated handlers.

import { test } from 'node:test';
import assert from 'node:assert/strict';

// Setup minimal DOM mocks BEFORE import
const ORIGINAL_GLOBAL = { window: globalThis.window, document: globalThis.document };

function setupMockDom({ hostname = 'example.com', protocol = 'https:' } = {}) {
  const listeners = new Map();
  const dataLayer = [];
  const gtagCalls = [];

  const documentMock = {
    body: { dataset: {} },
    readyState: 'complete',
    addEventListener(type, cb, opts) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push({ cb, opts });
    },
    createElement: () => ({ setAttribute() {}, src: '', defer: false, async: false }),
    head: { appendChild() {} },
  };

  globalThis.window = {
    location: { hostname, protocol, host: hostname, origin: `${protocol}//${hostname}`, pathname: '/test.html' },
    dataLayer,
    gtag(...args) { gtagCalls.push(args); dataLayer.push(args); },
    addEventListener() {},
    innerHeight: 800,
    scrollY: 0,
  };
  // requestAnimationFrame mock — sync
  globalThis.requestAnimationFrame = (cb) => { cb(0); return 0; };
  globalThis.setTimeout = (cb, ms) => { /* no-op for tests, prevent dwell timer */ return 0; };
  globalThis.IntersectionObserver = class {
    constructor() {}
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  documentMock.documentElement = { scrollHeight: 2000 };
  documentMock.querySelectorAll = () => [];
  documentMock.querySelector = () => null;
  globalThis.document = documentMock;

  return { listeners, gtagCalls, dataLayer };
}

function restoreDom() {
  globalThis.window = ORIGINAL_GLOBAL.window;
  globalThis.document = ORIGINAL_GLOBAL.document;
}

// =====================================================================

test('extractIndicatorId — z data-indicator-id atributu', async () => {
  setupMockDom();
  const mod = await import('../src/analytics.js?t=' + Date.now());
  const { extractIndicatorId } = mod.__test__;
  const fakeEl = { dataset: { indicatorId: 'mortalita_inhosp_ami' }, getAttribute: () => null };
  assert.equal(extractIndicatorId(fakeEl), 'mortalita_inhosp_ami');
  restoreDom();
});

test('extractIndicatorId — ze statické stránky indikator-{id}.html', async () => {
  setupMockDom();
  const mod = await import('../src/analytics.js?t=' + Date.now());
  const { extractIndicatorId } = mod.__test__;
  const fakeEl = { dataset: {}, getAttribute: (k) => k === 'href' ? 'indikator-nadeje_doziti_total.html' : null };
  assert.equal(extractIndicatorId(fakeEl), 'nadeje_doziti_total');
  restoreDom();
});

test('extractIndicatorId — z href ?id=… (relative URL, fallback)', async () => {
  setupMockDom();
  const mod = await import('../src/analytics.js?t=' + Date.now());
  const { extractIndicatorId } = mod.__test__;
  const fakeEl = { dataset: {}, getAttribute: (k) => k === 'href' ? 'indicator.html?id=nadeje_doziti_total' : null };
  assert.equal(extractIndicatorId(fakeEl), 'nadeje_doziti_total');
  restoreDom();
});

test('extractIndicatorId — vrací null pro element bez ID', async () => {
  setupMockDom();
  const mod = await import('../src/analytics.js?t=' + Date.now());
  const { extractIndicatorId } = mod.__test__;
  assert.equal(extractIndicatorId(null), null);
  assert.equal(extractIndicatorId({ dataset: {}, getAttribute: () => null }), null);
  assert.equal(extractIndicatorId({ dataset: {}, getAttribute: () => 'somewhere.html' }), null);
  restoreDom();
});

test('isLocalEnv — detekuje localhost', async () => {
  setupMockDom({ hostname: 'localhost' });
  const mod = await import('../src/analytics.js?t=' + Date.now());
  assert.equal(mod.__test__.isLocalEnv(), true);
  restoreDom();
});

test('isLocalEnv — detekuje 127.0.0.1', async () => {
  setupMockDom({ hostname: '127.0.0.1' });
  const mod = await import('../src/analytics.js?t=' + Date.now());
  assert.equal(mod.__test__.isLocalEnv(), true);
  restoreDom();
});

test('isLocalEnv — detekuje file:// protokol', async () => {
  setupMockDom({ hostname: '', protocol: 'file:' });
  const mod = await import('../src/analytics.js?t=' + Date.now());
  assert.equal(mod.__test__.isLocalEnv(), true);
  restoreDom();
});

test('isLocalEnv — produkce (hspa-cesko.cz) → false', async () => {
  setupMockDom({ hostname: 'hspa-cesko.cz' });
  const mod = await import('../src/analytics.js?t=' + Date.now());
  assert.equal(mod.__test__.isLocalEnv(), false);
  restoreDom();
});

test('TRACKED_EXTERNAL_SOURCES — obsahuje klíčové primární zdroje', async () => {
  setupMockDom();
  const mod = await import('../src/analytics.js?t=' + Date.now());
  const sources = mod.__test__.TRACKED_EXTERNAL_SOURCES;
  const sourceKeys = sources.map(s => s.source);
  assert.ok(sourceKeys.includes('puk'));
  assert.ok(sourceKeys.includes('uzis'));
  assert.ok(sourceKeys.includes('oecd'));
  assert.ok(sourceKeys.includes('indiko'));
  assert.ok(sourceKeys.includes('sukl'));
  assert.ok(sourceKeys.includes('eurostat'));
  restoreDom();
});

test('trackEvent — no-op kdyz gtag chybí', async () => {
  setupMockDom();
  // Odebereme gtag
  delete globalThis.window.gtag;
  const mod = await import('../src/analytics.js?t=' + Date.now());
  // Should not throw
  assert.doesNotThrow(() => mod.trackEvent('test_event', { foo: 'bar' }));
  restoreDom();
});

test('trackEvent — volá window.gtag s eventem', async () => {
  const ctx = setupMockDom();
  const mod = await import('../src/analytics.js?t=' + Date.now());
  mod.trackEvent('indicator_click', { indicator_id: 'foo', source_page: '/test' });
  // Najdeme volání event (může jich být víc kvůli GA init)
  const eventCalls = ctx.gtagCalls.filter(c => c[0] === 'event');
  assert.equal(eventCalls.length, 1);
  assert.equal(eventCalls[0][1], 'indicator_click');
  assert.equal(eventCalls[0][2].indicator_id, 'foo');
  restoreDom();
});

test('Úroveň 2: SCROLL_THRESHOLDS jsou 25/50/75/100', async () => {
  setupMockDom();
  const mod = await import('../src/analytics.js?t=' + Date.now());
  assert.deepEqual(mod.__test__.SCROLL_THRESHOLDS, [25, 50, 75, 100]);
  restoreDom();
});

test('Úroveň 2: ARTICLE_READ_THRESHOLD je 80 %', async () => {
  setupMockDom();
  const mod = await import('../src/analytics.js?t=' + Date.now());
  assert.equal(mod.__test__.ARTICLE_READ_THRESHOLD, 80);
  restoreDom();
});

test('Úroveň 2: ARTICLE_DWELL_MS je 30 s (30000)', async () => {
  setupMockDom();
  const mod = await import('../src/analytics.js?t=' + Date.now());
  assert.equal(mod.__test__.ARTICLE_DWELL_MS, 30_000);
  restoreDom();
});

test('trackEvent — filtruje null/undefined/prázdné parametry', async () => {
  const ctx = setupMockDom();
  const mod = await import('../src/analytics.js?t=' + Date.now());
  mod.trackEvent('test', { good: 'value', empty: '', nullish: null, undef: undefined });
  const eventCalls = ctx.gtagCalls.filter(c => c[0] === 'event');
  const params = eventCalls[eventCalls.length - 1][2];
  assert.equal(params.good, 'value');
  assert.equal('empty' in params, false);
  assert.equal('nullish' in params, false);
  assert.equal('undef' in params, false);
  restoreDom();
});

test('articleSlug — čistá adresa živého webu i lokální .html', async () => {
  setupMockDom();
  const { articleSlug } = (await import('../src/analytics.js?t=slug')).__test__;
  assert.equal(articleSlug('/clanek-cerny-kasel-2024-epidemie'), 'cerny-kasel-2024-epidemie');
  assert.equal(articleSlug('/clanek-cerny-kasel-2024-epidemie.html'), 'cerny-kasel-2024-epidemie');
  assert.equal(articleSlug('/clanky'), null);
  assert.equal(articleSlug('/'), null);
  restoreDom();
});

test('article_read — na čisté adrese se dočtení opravdu odešle', async () => {
  const ctx = setupMockDom();
  globalThis.window.location.pathname = '/clanek-test';
  globalThis.location = globalThis.window.location;
  const scroll = [];
  globalThis.window.addEventListener = (t, cb) => { if (t === 'scroll') scroll.push(cb); };
  globalThis.window.scrollY = 1200; // stránka 2000, okno 800 → 100 %
  const casovace = [];
  globalThis.setTimeout = (cb, ms) => { casovace.push([cb, ms]); return 0; };
  await import('../src/analytics.js?t=read');
  scroll.forEach(cb => cb());
  const read = () => ctx.gtagCalls.filter(c => c[1] === 'article_read');
  assert.equal(read().length, 0, 'bez 30 s na stránce to není dočtení');
  casovace.filter(([, ms]) => ms === 30_000).forEach(([cb]) => cb());
  assert.equal(read().length, 1);
  assert.equal(read()[0][2].article_slug, 'test');
  delete globalThis.location;
  restoreDom();
});

test('dalsiKlik — místo a cíl; kotva, cizí web a stejná stránka se nepočítají', async () => {
  setupMockDom();
  const { dalsiKlik } = (await import('../src/analytics.js?t=klik')).__test__;
  const loc = { href: 'https://www.w.cz/clanek-a', host: 'www.w.cz', pathname: '/clanek-a' };
  const link = (href, sel) => ({ href, closest: (s) => (s === sel ? {} : null) });
  assert.deepEqual(dalsiKlik(link('https://www.w.cz/clanek-b.html', '.article-suggest-section'), loc),
    { misto: 'souvisejici', cil: '/clanek-b', z: '/clanek-a' });
  assert.equal(dalsiKlik(link('https://www.w.cz/kurz', null), loc).misto, 'jine');
  assert.equal(dalsiKlik(link('https://www.w.cz/clanek-a#zdroje', null), loc), null);
  assert.equal(dalsiKlik(link('https://oecd.org/', null), loc), null);
  restoreDom();
});

test('Do Not Track a Global Privacy Control: nenačte se žádný měřicí skript', async () => {
  const puvodni = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const nacti = async (nav, znacka) => {
    setupMockDom({ hostname: 'www.skorezdravotnictvi.cz' });
    const skripty = [];
    globalThis.document.head.appendChild = (el) => skripty.push(el.src);
    Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
    await import(`../src/analytics.js?dnt=${znacka}${Date.now()}`);
    return { skripty, va: globalThis.window.va };
  };
  try {
    for (const [znacka, nav] of [['a', { doNotTrack: '1' }], ['b', { globalPrivacyControl: true }]]) {
      const { skripty, va } = await nacti(nav, znacka);
      assert.deepEqual(skripty, []);
      assert.equal(va, undefined);
    }
    const { skripty } = await nacti({ doNotTrack: null }, 'c');
    assert.equal(skripty.length, 2, 'bez odmítnutí se načte Vercel i GA4');
  } finally {
    if (puvodni) Object.defineProperty(globalThis, 'navigator', puvodni); else delete globalThis.navigator;
    restoreDom();
  }
});
