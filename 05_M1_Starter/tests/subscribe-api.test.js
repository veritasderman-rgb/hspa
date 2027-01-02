// Přihlášení k newsletteru: api/subscribe.js (Brevo) a sdílený rate limit api/_rate-limit.js.
// Bez sítě a bez databáze: fetch je náhražka, DATABASE_URL se úmyslně nenastavuje.

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import subscribe, { __resetForTests, RATE_MAX, maSouhlas } from '../api/subscribe.js';
import { konfigurace, podepis } from '../api/_kurz.js';
import { createRateLimiter, clientIp } from '../api/_rate-limit.js';
import { HONEYPOT_HTML, readHoneypot } from '../src/newsletter-signup.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function fakeRes() {
  return { statusCode: 200, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; }, end() { return this; } };
}
const fakeHtml = () => { const r = fakeRes(); r.send = function (b) { this.body = b; return this; }; return r; };
let ip = 0;
const req = (body = {}, over = {}) => ({ method: 'POST', headers: { 'x-forwarded-for': `203.0.113.${++ip % 250}` }, body, ...over });
const OK_BODY = { email: 'Ctenar@Example.cz', source: 'footer', consent: true, web: '' };

let saved; let origFetch; let calls;
beforeEach(() => {
  saved = { ...process.env };
  process.env.BREVO_API_KEY = 'xkeysib-test';
  delete process.env.BREVO_DOI_TEMPLATE_ID;
  delete process.env.DATABASE_URL;
  delete globalThis.__hspaSqlForTests;
  __resetForTests();
  origFetch = globalThis.fetch;
  calls = [];
  globalThis.fetch = async (url, opt) => { calls.push({ url, body: JSON.parse(opt.body) }); return { ok: true, status: 201, json: async () => ({}) }; };
});
afterEach(() => {
  globalThis.fetch = origFetch;
  for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
  Object.assign(process.env, saved);
});

test('subscribe: platná přihláška pošle potvrzovací e-mail, kontakt vznikne až po potvrzení', async () => {
  const res = fakeRes();
  await subscribe(req(OK_BODY), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, doi: true });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/smtp\/email$/);
  assert.equal(calls[0].body.to[0].email, 'ctenar@example.cz');
  assert.equal(res.headers['Cache-Control'], 'no-store');
  const token = decodeURIComponent(/potvrdit=([^\s"]+)/.exec(calls[0].body.textContent)[1]);

  // Otevření odkazu (i robotem poštovního serveru) nic nezapíše.
  const stranka = fakeHtml();
  await subscribe({ method: 'GET', headers: {}, query: { potvrdit: token } }, stranka);
  assert.equal(stranka.statusCode, 200);
  assert.match(stranka.body, /<form method="post"/);
  assert.equal(calls.length, 1);

  const hotovo = fakeHtml();
  await subscribe({ method: 'POST', headers: {}, query: { potvrdit: token } }, hotovo);
  assert.equal(hotovo.statusCode, 200);
  assert.equal(calls[1].url, 'https://api.brevo.com/v3/contacts');
  assert.equal(calls[1].body.email, 'ctenar@example.cz');
  assert.equal(calls[1].body.attributes.NEWSLETTER_SOURCE, 'footer');
});

test('subscribe: pozměněný, cizí ani prošlý odkaz odběr nepotvrdí', async () => {
  const { secret } = konfigurace();
  const spatne = [
    'nesmysl',
    podepis({ a: 'newsletter', e: 'a@example.cz', s: 'x', x: Date.now() + 1e6 }, 'jine-tajemstvi-12345'),
    podepis({ a: 'stop', e: 'a@example.cz', x: Date.now() + 1e6 }, secret),
    podepis({ a: 'newsletter', e: 'a@example.cz', s: 'x', x: Date.now() - 1 }, secret),
  ];
  for (const potvrdit of spatne) {
    const res = fakeHtml();
    await subscribe({ method: 'POST', headers: {}, query: { potvrdit } }, res);
    assert.equal(res.statusCode, 400);
  }
  assert.equal(calls.length, 0);
});

test('subscribe: tělo jako JSON řetězec se přečte stejně', async () => {
  const res = fakeRes();
  await subscribe(req(JSON.stringify(OK_BODY)), res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.length, 1);
});

test('subscribe: bez souhlasu 400 chybi-souhlas a Brevo se nevolá', async () => {
  for (const consent of [undefined, false, 'false', '', 0, 'ne']) {
    const res = fakeRes();
    await subscribe(req({ ...OK_BODY, consent }), res);
    assert.equal(res.statusCode, 400, `consent=${String(consent)}`);
    assert.equal(res.body.error, 'chybi-souhlas');
    assert.match(res.body.message, /souhlas/);
  }
  assert.equal(calls.length, 0);
});

test('subscribe: maSouhlas bere true a běžné zápisy zaškrtnutého checkboxu', () => {
  for (const v of [true, 'true', 'on', '1', 1, ' TRUE ']) assert.equal(maSouhlas(v), true, String(v));
  for (const v of [false, undefined, null, '', 'false', 0, 'yes please']) assert.equal(maSouhlas(v), false, String(v));
});

test('subscribe: vyplněná past na roboty vrátí úspěch, ale Brevo se nevolá', async () => {
  const res = fakeRes();
  await subscribe(req({ ...OK_BODY, web: 'https://spam.example' }), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, doi: true });
  assert.equal(calls.length, 0);
});

test('subscribe: falešný úspěch pasti napodobí i režim double opt-in', async () => {
  process.env.BREVO_DOI_TEMPLATE_ID = '7';
  const res = fakeRes();
  await subscribe(req({ web: 'x', email: 'nesmysl' }), res);
  assert.deepEqual(res.body, { ok: true, doi: true });
  assert.equal(calls.length, 0);
});

test('subscribe: double opt-in zůstává volitelný a beze změny', async () => {
  process.env.BREVO_DOI_TEMPLATE_ID = '7';
  const res = fakeRes();
  await subscribe(req(OK_BODY), res);
  assert.deepEqual(res.body, { ok: true, doi: true });
  assert.equal(calls[0].url, 'https://api.brevo.com/v3/contacts/doubleOptinConfirmation');
  assert.equal(calls[0].body.templateId, 7);
});

test('subscribe: neplatný e-mail 400, Brevo se nevolá', async () => {
  const res = fakeRes();
  await subscribe(req({ ...OK_BODY, email: 'nesmysl' }), res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error, 'neplatny-email');
  assert.equal(calls.length, 0);
});

test('subscribe: rate limit na IP, 429 s Retry-After, jiná IP projde', async () => {
  const headers = { 'x-forwarded-for': '198.51.100.7, 10.0.0.1' };
  for (let i = 0; i < RATE_MAX; i++) {
    const res = fakeRes();
    await subscribe(req(OK_BODY, { headers }), res);
    assert.equal(res.statusCode, 200);
  }
  const res = fakeRes();
  await subscribe(req(OK_BODY, { headers }), res);
  assert.equal(res.statusCode, 429);
  assert.equal(res.body.error, 'prilis-mnoho-pozadavku');
  assert.ok(Number(res.headers['Retry-After']) > 0);
  assert.equal(calls.length, RATE_MAX);

  const jina = fakeRes();
  await subscribe(req(OK_BODY), jina);
  assert.equal(jina.statusCode, 200);
});

test('subscribe: past na roboty se do limitu počítá', async () => {
  const headers = { 'x-forwarded-for': '198.51.100.9' };
  for (let i = 0; i < RATE_MAX; i++) await subscribe(req({ web: 'bot' }, { headers }), fakeRes());
  const res = fakeRes();
  await subscribe(req(OK_BODY, { headers }), res);
  assert.equal(res.statusCode, 429);
});

test('subscribe: bez BREVO_API_KEY 503, jiná metoda 405', async () => {
  delete process.env.BREVO_API_KEY;
  const res = fakeRes();
  await subscribe(req(OK_BODY), res);
  assert.equal(res.statusCode, 503);
  const get = fakeRes();
  await subscribe(req({}, { method: 'GET' }), get);
  assert.equal(get.statusCode, 405);
  assert.equal(calls.length, 0);
});

test('rate limit: posuvné okno vyprší a klíčem je jen otisk IP', () => {
  const l = createRateLimiter({ max: 2, windowMs: 1000 });
  const r = { headers: { 'x-real-ip': '192.0.2.1' } };
  assert.equal(l.check(r, 0).ok, true);
  assert.equal(l.check(r, 10).ok, true);
  const blok = l.check(r, 20);
  assert.equal(blok.ok, false);
  assert.equal(blok.retryAfterSec, 1);
  assert.equal(l.check(r, 1500).ok, true);
  assert.equal(clientIp({ headers: { 'x-forwarded-for': ' 192.0.2.5 , 10.0.0.1' } }), '192.0.2.5');
  assert.equal(clientIp({}), 'unknown');
});

test('formuláře: past na roboty je v patičce, popupu i na newsletter.html', () => {
  assert.match(HONEYPOT_HTML, /name="web"/);
  assert.match(HONEYPOT_HTML, /tabindex="-1"/);
  assert.match(HONEYPOT_HTML, /aria-hidden="true"/);
  assert.match(HONEYPOT_HTML, /autocomplete="off"/);
  assert.match(read('src/page-shared.js'), /\$\{HONEYPOT_HTML\}\s*<\/form>/);
  assert.match(read('src/newsletter-popup.js'), /\$\{HONEYPOT_HTML\}\s*<\/form>/);
  const html = read('newsletter.html');
  const form = html.slice(html.indexOf('id="nlpForm"'), html.indexOf('</form>', html.indexOf('id="nlpForm"')));
  assert.match(form, /name="web" tabindex="-1" autocomplete="off"/);
  for (const f of ['src/page-shared.js', 'src/newsletter-popup.js', 'src/newsletter-page.js']) {
    assert.match(read(f), /submitNewsletterSignup\([^)]*\{ consent: [^}]*web: readHoneypot\(form\) \}\)/, f);
  }
});

test('readHoneypot: hodnota skrytého pole, bez pole prázdný řetězec', () => {
  const form = { querySelector: (sel) => (sel === '[name="web"]' ? { value: 'spam' } : null) };
  assert.equal(readHoneypot(form), 'spam');
  assert.equal(readHoneypot({ querySelector: () => null }), '');
  assert.equal(readHoneypot(null), '');
});
