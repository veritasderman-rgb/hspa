// Odběr tagu e-mailem: api/_hlasy-odber.js, api/hlasy-odber.js, api/hlasy-odber-rozeslat.js.
// Bez sítě a bez databáze: sql i fetch jsou náhražky.

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { token, idZTokenu, konfigurace, zpravaNovinky, zpravaPotvrzeni, odesli, otisk, MAX_POLOZEK } from '../api/_hlasy-odber.js';
import odber, { __resetForTests, RATE_MAX } from '../api/hlasy-odber.js';
import rozeslat from '../api/hlasy-odber-rozeslat.js';
import { renderOdberForm, odesliOdber } from '../src/hlasy.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ID = '0b0e7a52-1c7e-4a39-9f3e-5a2d1c9b7e11';
const ENV = { HLASY_ODBER_SECRET: 'tajemstvi-pro-testy-1234', RESEND_API_KEY: 're_test', HLASY_ODBER_FROM: 'Zdravotnictví dnes <noviny@example.cz>', CRON_SECRET: 'cron-tajemstvi-123456' };

function fakeSql(handlers = []) {
  const calls = [];
  const sql = (strings, ...values) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim();
    calls.push({ text, values });
    for (const [re, rows] of handlers) if (re.test(text)) return Promise.resolve(typeof rows === 'function' ? rows(values, text) : rows);
    return Promise.resolve([]);
  };
  sql.calls = calls;
  return sql;
}
function fakeRes() {
  return { statusCode: 200, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; }, send(b) { this.body = b; return this; } };
}
function fakeFetch(ok = true) {
  const calls = [];
  const f = async (url, opt) => { calls.push({ url, body: JSON.parse(opt.body), headers: opt.headers }); return { ok, status: ok ? 200 : 500 }; };
  f.calls = calls;
  return f;
}
let ip = 0;
const req = (over = {}) => ({ method: 'POST', headers: { 'x-forwarded-for': `198.51.100.${++ip % 250}` }, body: {}, query: {}, ...over });

let saved;
beforeEach(() => { saved = { ...process.env }; Object.assign(process.env, ENV); __resetForTests(); });
afterEach(() => { for (const k of Object.keys(ENV)) delete process.env[k]; Object.assign(process.env, saved); delete globalThis.__hspaSqlForTests; });

test('odběr: token je podpis id a padělaný neprojde', () => {
  const t = token(ID, ENV.HLASY_ODBER_SECRET);
  assert.equal(idZTokenu(t, ENV.HLASY_ODBER_SECRET), ID);
  assert.equal(idZTokenu(t, 'jine-tajemstvi-0000000'), null);
  assert.equal(idZTokenu(`${ID}.${'0'.repeat(32)}`, ENV.HLASY_ODBER_SECRET), null);
  assert.equal(idZTokenu('nesmysl', ENV.HLASY_ODBER_SECRET), null);
  assert.equal(idZTokenu(undefined, ENV.HLASY_ODBER_SECRET), null);
});

test('odběr: bez konfigurace je vypnutý (503) a nic neukládá ani neposílá', async () => {
  delete process.env.HLASY_ODBER_FROM;
  assert.deepEqual(konfigurace().chybi, ['HLASY_ODBER_FROM']);
  const sql = fakeSql(); globalThis.__hspaSqlForTests = sql;
  const f = fakeFetch(); const res = fakeRes();
  await odber(req({ body: { email: 'a@b.cz', tag: 'hiv' } }), res, { fetchFn: f });
  assert.equal(res.statusCode, 503);
  assert.equal(sql.calls.length + f.calls.length, 0);
});

test('odběr: žádost uloží adresu a tag a pošle potvrzovací e-mail; odpověď neprozradí, zda adresa odběr má', async () => {
  const sql = fakeSql([[/count\(\*\)/, [{ n: 0 }]], [/insert into hlasy_odber/, [{ id: ID }]]]);
  globalThis.__hspaSqlForTests = sql;
  const f = fakeFetch(); const res = fakeRes();
  await odber(req({ body: { email: ' Ctenar@Example.CZ ', tag: 'hiv' } }), res, { fetchFn: f });
  assert.equal(res.statusCode, 200);
  const ins = sql.calls.find(c => /insert into hlasy_odber/.test(c.text));
  assert.deepEqual(ins.values.slice(0, 2), ['ctenar@example.cz', 'hiv']);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, 'https://api.resend.com/emails');
  assert.deepEqual(f.calls[0].body.to, ['ctenar@example.cz']);
  assert.equal(f.calls[0].body.from, ENV.HLASY_ODBER_FROM);
  assert.match(f.calls[0].body.text, new RegExp(`potvrdit=${ID}\\.[0-9a-f]{32}`));

  // Adresa, která už odběr má (insert nic nevrátí): stejná odpověď, žádný e-mail.
  const sql2 = fakeSql([[/count\(\*\)/, [{ n: 1 }]]]); globalThis.__hspaSqlForTests = sql2;
  const f2 = fakeFetch(); const res2 = fakeRes();
  await odber(req({ body: { email: 'ctenar@example.cz', tag: 'hiv' } }), res2, { fetchFn: f2 });
  assert.deepEqual(res2.body, res.body);
  assert.equal(f2.calls.length, 0);
});

test('odběr: odmítne špatnou adresu, neznámý tag a úřední rutinu; past na roboty nic neuloží', async () => {
  const sql = fakeSql(); globalThis.__hspaSqlForTests = sql;
  const tagy = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy-tagy.json'), 'utf8')).tagy;
  const rutina = tagy.find(t => t.druh === 'rutina').id;
  for (const [body, status] of [[{ email: 'bez-zavinace', tag: 'hiv' }, 400], [{ email: 'a@b.cz', tag: 'neexistuje' }, 404], [{ email: 'a@b.cz', tag: rutina }, 404], [{ email: 'a@b.cz', tag: 'hiv', web: 'http://spam' }, 200]]) {
    const res = fakeRes();
    await odber(req({ body }), res, { fetchFn: fakeFetch() });
    assert.equal(res.statusCode, status, JSON.stringify(body));
  }
  assert.equal(sql.calls.length, 0);
});

test('odběr: potvrzení a odhlášení se dělá POSTem, GET jen ukáže tlačítko', async () => {
  const t = token(ID, ENV.HLASY_ODBER_SECRET);
  const sql = fakeSql([[/update hlasy_odber/, [{ tag: 'hiv' }]]]); globalThis.__hspaSqlForTests = sql;
  let res = fakeRes();
  await odber(req({ method: 'GET', query: { odhlasit: t } }), res);
  assert.equal(res.statusCode, 200);
  assert.match(res.body, /<form method="post"/);
  assert.equal(sql.calls.length, 0, 'GET nic nemění (poštovní servery odkazy předem otevírají)');
  res = fakeRes();
  await odber(req({ query: { potvrdit: t } }), res);
  assert.match(res.body, /Odběr potvrzen/);
  assert.match(sql.calls[0].text, /update hlasy_odber set potvrzeno_at/);
  res = fakeRes();
  await odber(req({ query: { odhlasit: t } }), res);
  assert.match(res.body, /Odhlášeno/);
  assert.match(sql.calls.at(-1).text, /delete from hlasy_odber where id/);
  res = fakeRes();
  await odber(req({ query: { odhlasit: `${ID}.${'f'.repeat(32)}` } }), res);
  assert.equal(res.statusCode, 400);
});

test('odběr: rate limit na žádosti', async () => {
  globalThis.__hspaSqlForTests = fakeSql([[/count\(\*\)/, [{ n: 0 }]]]);
  const r = () => ({ method: 'POST', headers: { 'x-forwarded-for': '192.0.2.7' }, body: { email: 'a@b.cz', tag: 'hiv' }, query: {} });
  let res;
  for (let i = 0; i <= RATE_MAX; i++) { res = fakeRes(); await odber(r(), res, { fetchFn: fakeFetch() }); }
  assert.equal(res.statusCode, 429);
});

test('odběr: e-mail s novinkami nese jen titulky, odkazy a odhlášení', () => {
  const polozky = Array.from({ length: MAX_POLOZEK + 3 }, (_, i) => ({ kdy: '2026-12-03', guid: `https://example.cz/${i}`, url: `https://example.cz/${i}`, titulek: `Titulek <${i}>`, zdroj: 'Zdroj' }));
  const z = zpravaNovinky({ tagId: 'hiv', nazev: 'HIV', polozky, t: token(ID, ENV.HLASY_ODBER_SECRET) });
  assert.equal(z.subject, `HIV: ${MAX_POLOZEK + 3} nových položek`);
  assert.match(z.headers['List-Unsubscribe'], /odhlasit=/);
  assert.equal(z.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.match(z.html, /Titulek &lt;0&gt;/);
  assert.ok(!z.html.includes('<0>'));
  assert.match(z.text, /A dalších 3:/);
  assert.match(z.text, /sestavil automat/);
  assert.match(zpravaPotvrzeni({ nazev: 'HIV', t: 'x.y' }).text, /Pokud jste to nebyli vy/);
});

test('odběr: odesli volí jednu zprávu nebo dávku', async () => {
  const f = fakeFetch();
  await odesli([{ to: 'a@b.cz', subject: 's', text: 't', html: 'h' }], { resend: 'k', from: 'f@x.cz' }, f);
  await odesli([{ to: 'a@b.cz', subject: 's', text: 't', html: 'h' }, { to: 'c@d.cz', subject: 's', text: 't', html: 'h' }], { resend: 'k', from: 'f@x.cz' }, f);
  assert.deepEqual(f.calls.map(c => c.url), ['https://api.resend.com/emails', 'https://api.resend.com/emails/batch']);
  assert.equal(f.calls[1].body.length, 2);
  assert.equal(f.calls[0].headers.authorization, 'Bearer k');
});

const POLOZKY = new Map([['hiv', { nazev: 'HIV', polozky: [
  { kdy: '2026-12-02', guid: 'https://example.cz/stare', url: 'https://example.cz/stare', titulek: 'Staré', zdroj: 'Z' },
  { kdy: '2026-12-03', guid: 'https://example.cz/nove', url: 'https://example.cz/nove', titulek: 'Nové', zdroj: 'Z' },
] }]]);
const cron = (over = {}) => ({ method: 'GET', headers: { authorization: `Bearer ${ENV.CRON_SECRET}` }, query: {}, ...over });
const dnes = () => new Date().toISOString().slice(0, 10);
const vcera = () => new Date(Date.now() - 864e5).toISOString().slice(0, 10);

test('rozesílka: bez hlavičky cronu 401', async () => {
  const res = fakeRes();
  await rozeslat({ method: 'GET', headers: {}, query: {} }, res);
  assert.equal(res.statusCode, 401);
});

test('rozesílka: pošle jen to, co bylo poprvé viděno po poslední rozesílce odběru, a posune den', async () => {
  const sql = fakeSql([
    [/select id, email, tag/, [{ id: ID, email: 'a@b.cz', tag: 'hiv', posledni_den: vcera() }]],
    [/count\(\*\)::int as n from hlasy_odber_videno/, [{ n: 10 }]],
    [/select otisk, prvne/, [{ otisk: otisk('https://example.cz/stare'), prvne: vcera() }, { otisk: otisk('https://example.cz/nove'), prvne: dnes() }]],
  ]);
  globalThis.__hspaSqlForTests = sql;
  const f = fakeFetch(); const res = fakeRes();
  await rozeslat(cron(), res, { fetchFn: f, nacti: () => POLOZKY });
  assert.deepEqual(res.body, { ok: true, odberu: 1, odeslano: 1, selhalo: 0 });
  assert.equal(f.calls.length, 1);
  assert.match(f.calls[0].body.text, /Nové/);
  assert.ok(!f.calls[0].body.text.includes('Staré'));
  assert.ok(sql.calls.some(c => /delete from hlasy_odber where potvrzeno_at is null/.test(c.text)), 'nepotvrzené žádosti se mažou');
  assert.ok(sql.calls.some(c => /insert into hlasy_odber_videno/.test(c.text)));
  const upd = sql.calls.find(c => /update hlasy_odber set posledni_den/.test(c.text));
  assert.deepEqual(upd.values, [dnes(), [ID]]);
});

test('rozesílka: úplně první běh nic nepošle; selhání odeslání den neposune; nanečisto nic nezapíše', async () => {
  const zaklad = [
    [/select id, email, tag/, [{ id: ID, email: 'a@b.cz', tag: 'hiv', posledni_den: vcera() }]],
    [/select otisk, prvne/, [{ otisk: otisk('https://example.cz/nove'), prvne: dnes() }]],
  ];
  let sql = fakeSql([...zaklad, [/count\(\*\)::int as n from hlasy_odber_videno/, [{ n: 0 }]]]);
  globalThis.__hspaSqlForTests = sql;
  let f = fakeFetch(); let res = fakeRes();
  await rozeslat(cron(), res, { fetchFn: f, nacti: () => POLOZKY });
  assert.equal(f.calls.length, 0);
  assert.equal(res.body.odeslano, 0);

  sql = fakeSql([...zaklad, [/count\(\*\)::int as n from hlasy_odber_videno/, [{ n: 5 }]]]);
  globalThis.__hspaSqlForTests = sql;
  f = fakeFetch(false); res = fakeRes();
  await rozeslat(cron(), res, { fetchFn: f, nacti: () => POLOZKY });
  assert.deepEqual(res.body, { ok: false, odberu: 1, odeslano: 0, selhalo: 1 });
  assert.ok(!sql.calls.some(c => /update hlasy_odber set posledni_den/.test(c.text)));

  sql = fakeSql([...zaklad, [/count\(\*\)::int as n from hlasy_odber_videno/, [{ n: 5 }]]]);
  globalThis.__hspaSqlForTests = sql;
  f = fakeFetch(); res = fakeRes();
  await rozeslat(cron({ query: { nanecisto: '1' } }), res, { fetchFn: f, nacti: () => POLOZKY });
  assert.equal(res.body.zprav, 1);
  assert.equal(f.calls.length, 0);
  assert.ok(!sql.calls.some(c => /^(insert|update|delete)/.test(c.text)));
});

test('odběr: formulář na stránce tagu říká, co se ukládá, a odeslání vrací hlášku serveru', async () => {
  const html = renderOdberForm({ id: 'hiv', nazev: 'HIV' });
  assert.match(html, /data-tag="hiv"/);
  assert.match(html, /Uložíme vaši adresu a tento tag, nic dalšího/);
  assert.match(html, /name="web"/);
  let poslano;
  const r = await odesliOdber({ email: 'a@b.cz', tag: 'hiv' }, async (url, opt) => { poslano = { url, body: JSON.parse(opt.body) }; return { ok: true, json: async () => ({ ok: true, message: 'Potvrďte.' }) }; });
  assert.deepEqual(r, { ok: true, message: 'Potvrďte.' });
  assert.deepEqual(poslano, { url: '/api/hlasy-odber', body: { email: 'a@b.cz', tag: 'hiv', web: '' } });
  const chyba = await odesliOdber({ email: 'a@b.cz', tag: 'hiv' }, async () => { throw new Error('síť'); });
  assert.equal(chyba.ok, false);
});

test('odběr: migrace, cron a text o soukromí jsou na místě', () => {
  const sqlText = fs.readFileSync(path.join(ROOT, 'api', 'migrations', '0003_hlasy_odber.sql'), 'utf8');
  const sloupce = [...sqlText.split('create table if not exists hlasy_odber (')[1].split(');')[0].matchAll(/^\s{2}(\w+)\s/gm)].map(m => m[1]);
  assert.deepEqual(sloupce, ['id', 'email', 'tag', 'vytvoreno_at', 'potvrzeno_at', 'posledni_den', 'unique'], 'tabulka nese jen e-mail, tag a data');
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  assert.deepEqual(vercel.crons.map(c => c.path), ['/api/hlasy-odber-rozeslat']);
  assert.match(fs.readFileSync(path.join(ROOT, 'o-projektu.html'), 'utf8'), /Odběr tagu e-mailem ve Zdravotnictví dnes/);
});
