// Testy src/udalosti.js — odesílání do GA4 a Vercelu a ochrana soukromí.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { trackEvent, trackHledani, trackNastroj, ocistiDotaz, odmitaMereni } from '../src/udalosti.js';
import { submitNewsletterSignup } from '../src/newsletter-signup.js';

const puvodniFetch = globalThis.fetch;
afterEach(() => { delete globalThis.window; globalThis.fetch = puvodniFetch; });

function okno() {
  const ga = [];
  const va = [];
  globalThis.window = { gtag: (...a) => ga.push(a), va: (...a) => va.push(a) };
  return { ga, va };
}

test('událost jde do GA4 i do Vercelu ve tvaru, který Vercel čeká', () => {
  const { ga, va } = okno();
  trackEvent('nasli_jste', { odpoved: 'ano', prazdne: '', nic: null });
  assert.deepEqual(ga, [['event', 'nasli_jste', { odpoved: 'ano' }]]);
  assert.deepEqual(va, [['event', { name: 'nasli_jste', data: { odpoved: 'ano' } }]]);
});

test('časté technické události jdou jen do GA4', () => {
  const { ga, va } = okno();
  for (const n of ['scroll_depth', 'section_visible', 'nav_dropdown_open']) trackEvent(n);
  assert.equal(ga.length, 3);
  assert.equal(va.length, 0);
});

test('bez měření, nebo s rozbitým měřením, stránka běží dál', () => {
  assert.doesNotThrow(() => trackEvent('x'));
  const { va } = okno();
  globalThis.window.gtag = () => { throw new Error('blokováno'); };
  assert.doesNotThrow(() => trackEvent('x'));
  assert.equal(va.length, 1);
});

test('Do Not Track a Global Privacy Control', () => {
  assert.equal(odmitaMereni({ doNotTrack: '1' }), true);
  assert.equal(odmitaMereni({ globalPrivacyControl: true }), true);
  assert.equal(odmitaMereni({ doNotTrack: null }), false);
  assert.equal(odmitaMereni(undefined), false);
});

test('ocistiDotaz: bez čísel a e-mailů, nejvýš 40 znaků', () => {
  assert.equal(ocistiDotaz('  Černý KAŠEL  '), 'černý kašel');
  assert.equal(ocistiDotaz('lékař jan@seznam.cz 800101/1234 +420777123456'), 'lékař');
  assert.ok(ocistiDotaz('slovo '.repeat(30)).length <= 40);
  assert.equal(ocistiDotaz(null), '');
});

test('hledání: text dotazu odejde jen bez výsledku', () => {
  const { va } = okno();
  trackHledani({ misto: 'hledani', dotaz: 'moje diagnóza', vysledku: 7, vybrano: 'clanek-a.html' });
  trackHledani({ misto: 'hledani', dotaz: 'moje diagnóza', vysledku: 7, vybrano: 'nic' });
  trackHledani({ misto: 'clanky', dotaz: 'xyzq 123', vysledku: 0 });
  trackHledani({ misto: 'clanky', dotaz: '  ', vysledku: 0 });
  assert.deepEqual(va.map(([, e]) => e), [
    { name: 'hledani', data: { misto: 'hledani', vysledku: 7, vybrano: 'clanek-a.html' } },
    { name: 'hledani', data: { misto: 'hledani', vysledku: 7, vybrano: 'nic' } },
    { name: 'hledani_nic', data: { misto: 'clanky', dotaz: 'xyzq' } },
  ]);
});

test('nástroj: každý krok jen jednou za načtení stránky', () => {
  const { va } = okno();
  trackNastroj('test', 'start');
  trackNastroj('test', 'start');
  trackNastroj('test', 'vysledek');
  assert.equal(va.length, 2);
});

test('newsletter: úspěšné přihlášení se změří bez e-mailu, neúspěšné ne', async () => {
  const { va } = okno();
  globalThis.fetch = async () => ({ ok: true, json: async () => ({}) });
  await submitNewsletterSignup('nekdo@example.com', 'footer', { consent: true });
  assert.equal(va.length, 1);
  assert.equal(va[0][1].name, 'newsletter_signup');
  assert.ok(!JSON.stringify(va).includes('nekdo'));
  globalThis.fetch = async () => ({ ok: false, status: 500 });
  await submitNewsletterSignup('nekdo@example.com', 'footer', { consent: true });
  assert.equal(va.length, 1);
});

// Blokátor reklam vrátil na analytics-event.js prázdnou odpověď a titulní strana zůstala
// bez článků (28. 12. 2026). Sdílené moduly proto nesmí mít v názvu slova z filtrů.
test('modul událostí má název, který blokátory nezachytí', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const src = new URL('../src/', import.meta.url);
  for (const f of readdirSync(src).filter(n => n.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(new URL(f, src), 'utf8'), /from\s+['"][^'"]*analytics-event/, f);
  }
});
