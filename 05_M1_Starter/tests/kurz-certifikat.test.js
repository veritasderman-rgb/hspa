// Certifikáty, e-maily o postupu a připomínky kurzu (api/_kurz.js, api/_kurz-certifikat.js,
// api/kurz-postup.js, api/kurz-certifikat.js, api/kurz-pripominky.js).
// Bez sítě: Brevo nahrazuje podstrčený fetchFn s pamětí kontaktů.

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

import {
  konfigurace, podepis, overToken, cisloCertifikatu, ocistiJmeno, ocistiEmail, platneOdpovedi,
  vyhodnotNaServeru, nactiModuly, slucModuly, stavKurzu, rozeberModuly, modulu, zbyvaModulu,
  cislovkyModulu, MODULU_PRVNIHO_VYDANI, zpravaPoModulu, zpravaDokonceno, zpravaPripominka, vyberPripominky, tokenCertifikatu,
  certifikatZTokenu, tokenStop, dnesPraha, dniMezi, datumCesky, __resetPripravuForTests, ATRIBUTY,
} from '../api/_kurz.js';
import { certifikatPdf, velikostNaSirku, jmenoJdeVysazet, rozvrzeniModulu } from '../api/_kurz-certifikat.js';
import { emailuDnes, MAX_EMAILU_DEN } from '../api/_kurz.js';
import postup, { __resetForTests as resetPostup, RATE_MAX } from '../api/kurz-postup.js';
import certifikat, { slugJmena } from '../api/kurz-certifikat.js';
import pripominky, { STROP } from '../api/kurz-pripominky.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SECRET = 'testovaci-tajemstvi-123456';
const moduly = nactiModuly();
const ids = moduly.map(m => m.id);
const n = ids.length;
const spravne = id => moduly.find(m => m.id === id).spravne;
const spatne = id => spravne(id).map(s => (s + 1) % 4);

/* ---------- Pomocníci ---------- */

function fakeRes() {
  return {
    statusCode: 200, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    send(b) { this.body = b; return this; },
    end() { return this; },
  };
}
let ipN = 0;
const req = (over = {}) => ({ method: 'POST', headers: { 'x-forwarded-for': `198.51.100.${++ipN % 250}` }, query: {}, body: {}, ...over });

/** Náhražka Brevo API: kontakty v paměti, odeslané e-maily v poli. */
function fakeBrevo({ kontakty = {}, listId = 7, selhatEmail = false, selhatNacteni = false } = {}) {
  const stav = { kontakty, emaily: [], volani: [] };
  stav.fetchFn = async (url, opt = {}) => {
    const u = new URL(url);
    const cesta = u.pathname.replace(/^\/v3/, '');
    const metoda = opt.method || 'GET';
    const telo = opt.body ? JSON.parse(opt.body) : undefined;
    stav.volani.push(`${metoda} ${cesta}`);
    const odpoved = (status, data) => ({ ok: status < 300, status, json: async () => data });
    let m;
    if (metoda === 'POST' && cesta.startsWith('/contacts/attributes/normal/')) return odpoved(201, {});
    if (metoda === 'GET' && cesta === '/contacts/lists') return odpoved(200, { lists: [{ id: listId, name: 'Kurz – účastníci' }] });
    if (metoda === 'GET' && (m = /^\/contacts\/lists\/(\d+)\/contacts$/.exec(cesta))) {
      const offset = Number(u.searchParams.get('offset') || 0);
      const vse = Object.entries(stav.kontakty).map(([email, k]) => ({ email, ...k }));
      return odpoved(200, { contacts: vse.slice(offset, offset + 500), count: vse.length });
    }
    if (metoda === 'GET' && (m = /^\/contacts\/(.+)$/.exec(cesta))) {
      if (selhatNacteni) return odpoved(500, { code: 'internal' });
      const k = stav.kontakty[decodeURIComponent(m[1])];
      return k ? odpoved(200, { email: decodeURIComponent(m[1]), ...k }) : odpoved(404, { code: 'document_not_found' });
    }
    if (metoda === 'POST' && cesta === '/contacts') {
      const k = stav.kontakty[telo.email] ||= { attributes: {}, listIds: [] };
      Object.assign(k.attributes, telo.attributes);
      k.listIds = [...new Set([...(k.listIds || []), ...(telo.listIds || [])])];
      return odpoved(201, { id: 1 });
    }
    if (metoda === 'PUT' && (m = /^\/contacts\/(.+)$/.exec(cesta))) {
      const k = stav.kontakty[decodeURIComponent(m[1])];
      if (!k) return odpoved(404, {});
      Object.assign(k.attributes, telo.attributes);
      return odpoved(204, null);
    }
    if (metoda === 'POST' && cesta === '/smtp/email') {
      if (selhatEmail) return odpoved(500, { code: 'x' });
      stav.emaily.push(telo);
      return odpoved(201, { messageId: 'x' });
    }
    return odpoved(404, {});
  };
  return stav;
}

let saved;
beforeEach(() => {
  saved = { ...process.env };
  process.env.BREVO_API_KEY = 'xkeysib-test';
  process.env.KURZ_SECRET = SECRET;
  delete process.env.KURZ_BREVO_LIST_ID;
  delete process.env.CRON_SECRET;
  delete process.env.KURZ_PRIPOMINKY;
  resetPostup();
  __resetPripravuForTests();
});
afterEach(() => {
  for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
  Object.assign(process.env, saved);
});

/* ---------- Tokeny ---------- */

test('token: podpis projde, pozměněný payload ani podpis ne, expirace není', () => {
  const t = podepis({ e: 'a@b.cz', j: 'Jana', m: ['penize'], d: '2020-01-01', k: 'modul', x: 'penize' }, SECRET);
  assert.match(t, /^[A-Za-z0-9_-]+\.[0-9a-f]{32}$/);
  assert.equal(overToken(t, SECRET).j, 'Jana');
  const [data, podpis] = t.split('.');
  const jiny = Buffer.from(JSON.stringify({ e: 'a@b.cz', j: 'Eva', m: ['penize'], d: '2020-01-01', k: 'modul', x: 'penize' })).toString('base64url');
  assert.equal(overToken(`${jiny}.${podpis}`, SECRET), null, 'jiné jméno se starým podpisem');
  assert.equal(overToken(`${data}.${'0'.repeat(32)}`, SECRET), null);
  assert.equal(overToken(t, 'jine-tajemstvi-0000000'), null);
  assert.equal(overToken('nesmysl', SECRET), null);
  assert.equal(overToken('', SECRET), null);
  assert.equal(overToken(t, ''), null);
  assert.equal(cisloCertifikatu(t), `${podpis.slice(0, 5).toUpperCase()}-${podpis.slice(5, 10).toUpperCase()}`);
});

test('konfigurace: bez KURZ_SECRET se tajemství odvodí z klíče Breva', () => {
  const a = konfigurace({ BREVO_API_KEY: 'xkeysib-abc' });
  const b = konfigurace({ BREVO_API_KEY: 'xkeysib-abc' });
  assert.equal(a.secret, b.secret);
  assert.equal(a.secret.length, 64);
  assert.notEqual(konfigurace({ BREVO_API_KEY: 'xkeysib-jiny' }).secret, a.secret);
  assert.equal(konfigurace({ BREVO_API_KEY: 'xkeysib-abc', KURZ_SECRET: 'kratke' }).secret, a.secret, 'krátké KURZ_SECRET se nepoužije');
  assert.equal(konfigurace({ BREVO_API_KEY: 'xkeysib-abc', KURZ_SECRET: 'dlouhe-tajemstvi-xyz' }).secret, 'dlouhe-tajemstvi-xyz');
  assert.equal(konfigurace({}).secret, '');
  assert.equal(konfigurace({}).fromEmail, 'josef@josefpavlovic.cz');
  assert.equal(konfigurace({ KURZ_BREVO_LIST_ID: '12' }).listId, 12);
});

test('certifikát z tokenu: kontrola tvaru a druhu', () => {
  const zaklad = { email: 'jana@example.cz', jmeno: 'Jana Nováková', datum: '2026-12-21' };
  const fin = certifikatZTokenu(tokenCertifikatu({ ...zaklad, moduly: ids, druh: 'kurz' }, SECRET), SECRET, moduly);
  assert.equal(fin.druh, 'kurz');
  assert.match(fin.cislo, /^[0-9A-F]{5}-[0-9A-F]{5}$/);
  assert.equal(certifikatZTokenu(tokenCertifikatu({ ...zaklad, moduly: ids.slice(0, MODULU_PRVNIHO_VYDANI - 1), druh: 'kurz' }, SECRET), SECRET, moduly), null, 'finální jen s celým kurzem');
  const mod = certifikatZTokenu(tokenCertifikatu({ ...zaklad, moduly: ids.slice(0, 2), druh: 'modul', modul: ids[1] }, SECRET), SECRET, moduly);
  assert.equal(mod.modul, ids[1]);
  assert.equal(certifikatZTokenu(tokenCertifikatu({ ...zaklad, moduly: ids.slice(0, 2), druh: 'modul', modul: ids[5] }, SECRET), SECRET, moduly), null, 'modul musí být mezi hotovými');
  assert.equal(certifikatZTokenu(tokenStop('jana@example.cz', SECRET), SECRET, moduly), null, 'token vypnutí není certifikát');
  assert.equal(certifikatZTokenu(podepis({ e: 'x', j: 'Jana', m: ids, d: '2026-12-21', k: 'kurz' }, SECRET), SECRET, moduly), null);
});

test('certifikát z tokenu: po přidání modulů dřív vydaný finální certifikát platí dál', () => {
  const zaklad = { email: 'jana@example.cz', jmeno: 'Jana Nováková', datum: '2026-12-21', druh: 'kurz' };
  const prvni = moduly.slice(0, MODULU_PRVNIHO_VYDANI);
  const delsi = [...prvni, { id: 'novy-9' }, { id: 'novy-10' }];
  const over = hotove => certifikatZTokenu(tokenCertifikatu({ ...zaklad, moduly: hotove }, SECRET), SECRET, delsi);
  assert.deepEqual(over(prvni.map(m => m.id)).moduly, prvni.map(m => m.id));
  assert.equal(over(delsi.map(m => m.id)).moduly.length, delsi.length);
  assert.equal(over([...prvni.slice(1).map(m => m.id), 'novy-9']), null, 'děravý výběr není absolvovaný kurz');
});

/* ---------- Vstupy, kvíz, postup ---------- */

test('jméno a e-mail: validace', () => {
  assert.equal(ocistiJmeno('  Jana   Nováková '), 'Jana Nováková');
  assert.equal(ocistiJmeno('J'), null);
  assert.equal(ocistiJmeno('x'.repeat(81)), null);
  assert.equal(ocistiJmeno('<b>Jana</b>'), null);
  assert.equal(ocistiJmeno('Jana\u0000'), null);
  assert.equal(ocistiJmeno('12345'), null);
  assert.equal(ocistiJmeno(42), null);
  assert.equal(ocistiEmail(' Jana@Example.CZ '), 'jana@example.cz');
  assert.equal(ocistiEmail('jana@'), null);
  assert.ok(platneOdpovedi([0, 1, 2, 3, 0]));
  assert.ok(!platneOdpovedi([0, 1, 2, 3]));
  assert.ok(!platneOdpovedi([0, 1, 2, 3, 4]));
  assert.ok(!platneOdpovedi([0, 1, 2, 3, '0']));
});

test('kvíz vyhodnotí server: 4 z 5 stačí, 3 ne', () => {
  const m = moduly[0];
  assert.deepEqual(vyhodnotNaServeru(m, m.spravne), { spravne: 5, celkem: 5, hotovo: true });
  const ctyri = [...m.spravne]; ctyri[0] = (ctyri[0] + 1) % 4;
  assert.equal(vyhodnotNaServeru(m, ctyri).hotovo, true);
  const tri = [...ctyri]; tri[1] = (tri[1] + 1) % 4;
  assert.deepEqual(vyhodnotNaServeru(m, tri), { spravne: 3, celkem: 5, hotovo: false });
});

test('slučování modulů jen přidává a drží pořadí kurzu', () => {
  assert.deepEqual(slucModuly('uhrady,penize', ['penize'], moduly), ['penize', 'uhrady']);
  assert.deepEqual(slucModuly('jak-vznika-zmena', ['penize', 'neexistuje'], moduly), ['penize', 'jak-vznika-zmena']);
  assert.deepEqual(slucModuly(ids, [], moduly), ids);
  assert.deepEqual(rozeberModuly('', moduly), []);
  const s = stavKurzu(['penize', 'leky-technologie'], moduly);
  assert.equal(s.pocet, 2);
  assert.equal(s.zbyva, n - 2);
  assert.equal(s.dalsi.id, 'uhrady');
  assert.equal(stavKurzu(ids, moduly).dokonceno, true);
});

test('skloňování a data', () => {
  assert.deepEqual([0, 1, 2, 4, 5, 7].map(modulu), ['0 modulů', '1 modul', '2 moduly', '4 moduly', '5 modulů', '7 modulů']);
  assert.equal(zbyvaModulu(1), 'zbývá 1 modul');
  assert.equal(zbyvaModulu(2), 'zbývají 2 moduly');
  assert.equal(zbyvaModulu(5), 'zbývá 5 modulů');
  assert.equal(datumCesky('2026-12-01'), '1. 12. 2026');
  assert.equal(dniMezi('2026-12-01', '2026-12-08'), 7);
  assert.equal(dnesPraha(new Date('2026-12-21T23:30:00Z')), '2026-12-22', 'den podle Prahy, ne UTC');
});

/* ---------- E-maily ---------- */

test('e-mail po modulu: počty, zbývající moduly, odkazy a hlavičky odhlášení', () => {
  const stav = stavKurzu(ids.slice(0, 3), moduly);
  const z = zpravaPoModulu({ modul: moduly[2], stav, certUrl: 'https://skorezdravotnictvi.cz/api/kurz-certifikat?t=X', stopUrl: 'https://skorezdravotnictvi.cz/api/kurz-pripominky?stop=Y' });
  assert.equal(z.subject, `Modul 3 hotov: máte 3 z ${n}`);
  assert.ok(z.text.includes(zbyvaModulu(n - 3)));
  assert.match(z.text, /4\. Kdo opravdu rozhoduje/);
  assert.match(z.text, /kurz\?m=kdo-rozhoduje/);
  assert.ok(z.text.includes(`kvíz ${cislovkyModulu(n).kviz}`));
  assert.match(z.html, /kurz-certifikat\?t=X/);
  assert.equal(z.headers['List-Unsubscribe'], '<https://skorezdravotnictvi.cz/api/kurz-pripominky?stop=Y>');
  assert.equal(z.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.doesNotMatch(z.text + z.subject, /!/, 'bez vykřičníků');
  const predposledni = zpravaPoModulu({ modul: moduly[n - 2], stav: stavKurzu(ids.slice(0, n - 1), moduly), certUrl: 'u', stopUrl: 's' });
  assert.match(predposledni.text, /zbývá 1 modul:/);
  const dvaZbyvaji = zpravaPoModulu({ modul: moduly[n - 3], stav: stavKurzu(ids.slice(0, n - 2), moduly), certUrl: 'u', stopUrl: 's' });
  assert.match(dvaZbyvaji.text, /zbývají 2 moduly/);
});

test('e-mail po dokončení a připomínka', () => {
  const d = zpravaDokonceno({ certUrl: 'https://x/c', datum: '2026-12-21' });
  assert.equal(d.subject, 'Kurz dokončen: váš certifikát');
  assert.ok(d.text.includes(`kvízy ${cislovkyModulu(n).vsech} kurzu`));
  assert.ok(d.html.includes(`kvízy ${cislovkyModulu(n).vsech} kurzu`));
  assert.match(d.text, /A4 na šířku/);
  assert.match(d.text, /21\. 12\. 2026/);
  const p = zpravaPripominka({ stav: stavKurzu(ids.slice(0, 1), moduly), stopUrl: 'https://x/s' });
  assert.equal(p.subject, `Do certifikátu vám zbývá ${n - 1} z ${n} modulů`);
  assert.match(p.text, /kurz\?m=uhrady/);
  assert.match(p.text, /Vypnout připomínky: https:\/\/x\/s/);
  assert.doesNotMatch(p.text + d.text, /!/);
});

test('HTML e-mailu escapuje vstupy', () => {
  const z = zpravaPoModulu({ modul: { cislo: 1, nazev: '<script>x</script>' }, stav: stavKurzu(['penize'], moduly), certUrl: 'https://x/"><img>', stopUrl: 's' });
  assert.doesNotMatch(z.html, /<script>|"><img>/);
});

/* ---------- Výběr příjemců připomínek ---------- */

test('připomínky: hranice 7/14/28 dní, STOP, dokončení, strop tří', () => {
  const k = (attrs, extra = {}) => ({ email: 'a@b.cz', emailBlacklisted: false, attributes: { KURZ_HOTOVO: 1, KURZ_MODULY: 'penize', KURZ_AKTIVITA: '2026-12-01', ...attrs }, ...extra });
  const dnes = d => vyberPripominky([k({})], d, moduly).length;
  assert.equal(dnes('2026-12-07'), 0, '6 dní: ještě ne');
  assert.equal(dnes('2026-12-08'), 1, '7 dní: první připomínka');
  const druha = att => vyberPripominky([k({ KURZ_PRIPOMINEK: 1, KURZ_PRIPOMINKA: '2026-12-08', ...att })], '2026-12-21', moduly).length;
  assert.equal(druha({}), 0, '13 dní po první: ještě ne');
  assert.equal(vyberPripominky([k({ KURZ_PRIPOMINEK: 1, KURZ_PRIPOMINKA: '2026-12-08' })], '2026-12-22', moduly)[0].poradi, 2);
  assert.equal(vyberPripominky([k({ KURZ_PRIPOMINEK: 2, KURZ_PRIPOMINKA: '2026-12-01' })], '2026-12-28', moduly).length, 0, '27 dní: třetí ještě ne');
  assert.equal(vyberPripominky([k({ KURZ_PRIPOMINEK: 2, KURZ_PRIPOMINKA: '2026-12-01' })], '2026-12-29', moduly)[0].poradi, 3);
  assert.equal(vyberPripominky([k({ KURZ_PRIPOMINEK: 3, KURZ_PRIPOMINKA: '2026-01-01' })], '2026-12-29', moduly).length, 0, 'po třetí už nic');
  assert.equal(vyberPripominky([k({ KURZ_STOP: true })], '2026-12-29', moduly).length, 0);
  assert.equal(vyberPripominky([k({}, { emailBlacklisted: true })], '2026-12-29', moduly).length, 0);
  assert.equal(vyberPripominky([k({ KURZ_HOTOVO: n, KURZ_MODULY: ids.join(','), KURZ_DOKONCEN: '2026-12-02' })], '2026-12-29', moduly).length, 0);
  // Absolvent dřívějšího, kratšího vydání připomínky po přidání modulů nedostává.
  assert.equal(vyberPripominky([k({ KURZ_HOTOVO: 8, KURZ_MODULY: ids.slice(0, 8).join(','), KURZ_DOKONCEN: '2026-12-02' })], '2026-12-29', [...moduly, { id: 'novy' }]).length, 0);
  assert.equal(vyberPripominky([k({ KURZ_HOTOVO: 0, KURZ_MODULY: '' })], '2026-12-29', moduly).length, 0);
  // Novější aktivita posouvá odpočet.
  assert.equal(vyberPripominky([k({ KURZ_PRIPOMINEK: 1, KURZ_PRIPOMINKA: '2026-12-08', KURZ_AKTIVITA: '2026-12-20' })], '2026-12-30', moduly).length, 0);
  const v = vyberPripominky([k({ KURZ_MODULY: 'penize,uhrady' })], '2026-12-29', moduly)[0];
  assert.equal(v.stav.zbyva, n - 2);
});

/* ---------- PDF ---------- */

async function overPdf(bajty) {
  assert.equal(Buffer.from(bajty.slice(0, 5)).toString('latin1'), '%PDF-');
  const doc = await PDFDocument.load(bajty);
  assert.equal(doc.getPageCount(), 1);
  const { width, height } = doc.getPage(0).getSize();
  assert.ok(Math.abs(width - 841.89) < 0.5 && Math.abs(height - 595.28) < 0.5, 'A4 na šířku');
  return doc;
}

test('PDF: finální i průběžný certifikát jsou platné A4 na šířku, diakritika nevadí', async () => {
  const fin = await certifikatPdf({ jmeno: 'Žofie Šťastná-Příhodová Němečková', email: 'zofie@example.cz', moduly: ids, datum: '2026-12-21', druh: 'kurz', cislo: 'AAAAA-BBBBB' });
  const doc = await overPdf(fin);
  assert.match(doc.getTitle(), /Žofie/);
  const prub = await certifikatPdf({ jmeno: 'Jana Nováková', email: 'jana@example.cz', moduly: ids.slice(0, 5), datum: '2026-12-18', druh: 'modul', modul: ids[4], cislo: 'CCCCC-DDDDD' });
  await overPdf(prub);
  const znovu = await certifikatPdf({ jmeno: 'Jana Nováková', email: 'jana@example.cz', moduly: ids.slice(0, 5), datum: '2026-12-18', druh: 'modul', modul: ids[4], cislo: 'CCCCC-DDDDD' });
  assert.deepEqual(Buffer.from(znovu), Buffer.from(prub), 'stejný vstup = stejné PDF');
  assert.ok(fin.length < 150000, `PDF má rozumnou velikost (${fin.length} B)`);
});

/** Deset modulů bez ohledu na to, kolik jich je právě v datech. */
const desetModulu = () => [
  ...moduly.slice(0, 8),
  { id: 'verejne-zdravi', cislo: 9, nazev: 'Veřejné zdraví a prostředí' },
  { id: 'stret-zajmu', cislo: 10, nazev: 'Střet zájmů a nezávislost odborníků' },
];

test('rozvržení certifikátu: políčka se nepřekrývají, vejdou se na stránku a názvy se neořezávají', async () => {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fs.readFileSync(path.join(ROOT, 'api/_fonts/Inter-Regular.ttf')));
  const dlouhe = [...desetModulu(), ...[11, 12].map(c => ({ id: `m${c}`, cislo: c, nazev: 'Vzdělávání zdravotníků a plánování personálu' }))];
  for (const pocet of [8, 9, 10, 12]) {
    const seznam = dlouhe.slice(0, pocet);
    const r = rozvrzeniModulu(seznam, font);
    assert.equal(r.pole.length, pocet);
    assert.ok(r.rady <= 2);
    r.pole.forEach((p, i) => {
      assert.ok(p.x >= 40 && p.x + p.w <= 841.89 - 40, `${pocet}: políčko ${i + 1} mimo stránku`);
      assert.equal(p.radky.join(' '), `${seznam[i].cislo}. ${seznam[i].nazev}`, `${pocet}: název ${i + 1} je celý`);
      assert.ok(p.radky.length <= 3);
      for (const radek of p.radky) assert.ok(font.widthOfTextAtSize(radek, r.pismo) <= p.w, `${pocet}: „${radek}“ přetéká`);
      const dalsi = r.pole[i + 1];
      if (dalsi && dalsi.rada === p.rada) assert.ok(dalsi.x >= p.x + p.w, `${pocet}: překryv u ${i + 1}`);
    });
  }
  assert.equal(rozvrzeniModulu(dlouhe.slice(0, 8), font).rady, 1);
  assert.equal(rozvrzeniModulu(dlouhe, font).rady, 2);
});

test('PDF: certifikáty pro deset modulů mají jednu stranu; finální pro osm dál jde vystavit', async () => {
  const seznam = desetModulu();
  const vse = seznam.map(m => m.id);
  const zaklad = { jmeno: 'Jana Nováková', email: 'jana@example.cz', datum: '2026-12-21', cislo: 'AAAAA-BBBBB', seznam };
  for (const vstup of [
    { moduly: vse.slice(0, 1), druh: 'modul', modul: vse[0] },
    { moduly: vse.slice(0, 9), druh: 'modul', modul: vse[8] },
    { moduly: vse, druh: 'kurz' },
    { moduly: vse.slice(0, 8), druh: 'kurz' },
  ]) await overPdf(await certifikatPdf({ ...zaklad, ...vstup }));
});

test('PDF: dlouhé jméno se zmenší, znaky mimo písmo se odmítnou', () => {
  const font = { widthOfTextAtSize: (t, s) => t.length * s * 0.5 };
  assert.equal(velikostNaSirku('Jana', font, 42, 600), 42);
  const v = velikostNaSirku('x'.repeat(80), font, 42, 600);
  assert.ok(v < 42 && 80 * v * 0.5 <= 600);
  assert.ok(jmenoJdeVysazet('Žofie Šťastná-Příhodová Němečková'));
  assert.ok(jmenoJdeVysazet('Олена Коваленко'), 'cyrilice v Source Serif 4 je');
  assert.ok(!jmenoJdeVysazet('王小明'));
  assert.equal(slugJmena('Žofie Šťastná'), 'zofie-stastna');
  assert.equal(slugJmena('<>'), 'ucastnik');
});

/* ---------- Handler: /api/kurz-postup ---------- */

const teloPozadavku = (over = {}) => ({ email: 'Jana@Example.cz', jmeno: 'Jana Nováková', modul: 'penize', odpovedi: spravne('penize'), souhlas: true, web: '', ...over });
const TED = new Date('2026-12-21T10:00:00Z');

test('postup: první modul založí kontakt, pošle e-mail a vrátí odkaz na průběžný certifikát', async () => {
  const b = fakeBrevo();
  const res = fakeRes();
  await postup(req({ body: teloPozadavku() }), res, { fetchFn: b.fetchFn, ted: TED });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.hotovo, true);
  assert.equal(res.body.pocet, 1);
  assert.equal(res.body.zbyva, n - 1);
  assert.match(res.body.certifikat, /^https:\/\/www\.skorezdravotnictvi\.cz\/api\/kurz-certifikat\?t=/);
  assert.equal(res.body.certifikat_kurz, undefined);
  const k = b.kontakty['jana@example.cz'];
  assert.equal(k.attributes.KURZ_MODULY, 'penize');
  assert.equal(k.attributes.KURZ_HOTOVO, 1);
  assert.equal(k.attributes.KURZ_ZAHAJEN, '2026-12-21');
  assert.equal(k.attributes.KURZ_AKTIVITA, '2026-12-21');
  assert.equal(k.attributes.KURZ_JMENO, 'Jana Nováková');
  assert.equal(k.attributes.KURZ_DOKONCEN, undefined);
  assert.deepEqual(k.listIds, [7], 'jen seznam kurzu, ne newsletter');
  assert.equal(b.emaily.length, 1);
  assert.equal(b.emaily[0].subject, `Modul 1 hotov: máte 1 z ${n}`);
  assert.equal(b.emaily[0].to[0].email, 'jana@example.cz');
  assert.equal(b.emaily[0].sender.email, 'josef@josefpavlovic.cz');
  assert.ok(b.emaily[0].headers['List-Unsubscribe']);
  assert.ok(Object.keys(ATRIBUTY).every(a => b.volani.includes(`POST /contacts/attributes/normal/${a}`)), 'atributy se založí');
  // Odkaz z odpovědi vede na platný certifikát.
  const t = new URL(res.body.certifikat).searchParams.get('t');
  const r2 = fakeRes();
  await certifikat({ method: 'GET', query: { t } }, r2);
  assert.equal(r2.statusCode, 200);
  assert.equal(r2.headers['content-type'], 'application/pdf');
  assert.match(r2.headers['content-disposition'], /^inline; filename="certifikat-modul-1-jana-novakova\.pdf"$/);
  assert.equal(r2.headers['cache-control'], 'private, max-age=3600');
  assert.equal(r2.headers['x-robots-tag'], 'noindex');
  await overPdf(new Uint8Array(r2.body));
});

test('postup: opakovaný modul e-mail znovu nepošle, nový ano; postup se nikdy neubírá', async () => {
  const b = fakeBrevo({ kontakty: { 'jana@example.cz': { attributes: { KURZ_MODULY: 'penize,uhrady', KURZ_HOTOVO: 2, KURZ_ZAHAJEN: '2026-12-01', KURZ_AKTIVITA: '2026-12-02', KURZ_PRIPOMINEK: 1 }, listIds: [7] } } });
  const r1 = fakeRes();
  await postup(req({ body: teloPozadavku() }), r1, { fetchFn: b.fetchFn, ted: TED });
  assert.equal(b.emaily.length, 0, 'modul už hotový byl');
  assert.equal(b.kontakty['jana@example.cz'].attributes.KURZ_MODULY, 'penize,uhrady');
  assert.equal(b.kontakty['jana@example.cz'].attributes.KURZ_AKTIVITA, '2026-12-02');
  assert.equal(r1.body.pocet, 1, 'odpověď vychází jen z toho, co doložil požadavek');
  const r2 = fakeRes();
  await postup(req({ body: teloPozadavku({ modul: 'kdo-rozhoduje', odpovedi: spravne('kdo-rozhoduje') }) }), r2, { fetchFn: b.fetchFn, ted: TED });
  const a = b.kontakty['jana@example.cz'].attributes;
  assert.equal(a.KURZ_MODULY, 'penize,uhrady,kdo-rozhoduje');
  assert.equal(a.KURZ_HOTOVO, 3);
  assert.equal(a.KURZ_ZAHAJEN, '2026-12-01');
  assert.equal(a.KURZ_AKTIVITA, '2026-12-21');
  assert.equal(b.emaily.length, 1);
  assert.equal(b.emaily[0].subject, `Modul 4 hotov: máte 3 z ${n}`);
});

test('postup: poslední modul pošle e-mail s finálním certifikátem; dřívější odpovědi jdou v `dalsi`', async () => {
  const b = fakeBrevo();
  const dalsi = ids.slice(0, -1).map(id => ({ modul: id, odpovedi: spravne(id) }));
  dalsi.push({ modul: 'penize', odpovedi: spatne('penize') }, { modul: 'neexistuje', odpovedi: [0, 0, 0, 0, 0] });
  const res = fakeRes();
  await postup(req({ body: teloPozadavku({ modul: ids.at(-1), odpovedi: spravne(ids.at(-1)), dalsi }) }), res, { fetchFn: b.fetchFn, ted: TED });
  assert.equal(res.body.pocet, n);
  assert.equal(Object.keys(res.body.certifikaty).length, n);
  assert.match(res.body.certifikat_kurz, /kurz-certifikat\?t=/);
  const a = b.kontakty['jana@example.cz'].attributes;
  assert.equal(a.KURZ_HOTOVO, n);
  assert.equal(a.KURZ_DOKONCEN, '2026-12-21');
  assert.equal(b.emaily.length, 1);
  assert.equal(b.emaily[0].subject, 'Kurz dokončen: váš certifikát');
  assert.equal(b.emaily[0].headers, undefined, 'po dokončení už žádné odhlášení připomínek');
  const t = new URL(res.body.certifikat_kurz).searchParams.get('t');
  const r2 = fakeRes();
  await certifikat({ method: 'GET', query: { t } }, r2);
  assert.equal(r2.statusCode, 200);
  assert.match(r2.headers['content-disposition'], /certifikat-kurz-jana-novakova\.pdf/);
});

test('postup: absolvent po přidání modulů dostane po dokončení nový certifikát s novým datem', async () => {
  // Stav jako po dokončení kratšího kurzu: chybí jen poslední modul, KURZ_DOKONCEN už je vyplněný.
  const b = fakeBrevo({ kontakty: { 'jana@example.cz': { attributes: { KURZ_MODULY: ids.slice(0, -1).join(','), KURZ_HOTOVO: n - 1, KURZ_DOKONCEN: '2026-12-02' }, listIds: [7] } } });
  const res = fakeRes();
  const dalsi = ids.slice(0, -1).map(id => ({ modul: id, odpovedi: spravne(id) }));
  await postup(req({ body: teloPozadavku({ modul: ids.at(-1), odpovedi: spravne(ids.at(-1)), dalsi }) }), res, { fetchFn: b.fetchFn, ted: TED });
  assert.equal(b.emaily.length, 1);
  assert.equal(b.emaily[0].subject, 'Kurz dokončen: váš certifikát');
  assert.equal(b.kontakty['jana@example.cz'].attributes.KURZ_DOKONCEN, '2026-12-21');
  const t = new URL(res.body.certifikat_kurz).searchParams.get('t');
  assert.equal(certifikatZTokenu(t, SECRET, moduly).datum, '2026-12-21');
});

test('postup: špatný kvíz nic neukládá ani neposílá', async () => {
  const b = fakeBrevo();
  const res = fakeRes();
  await postup(req({ body: teloPozadavku({ odpovedi: spatne('penize') }) }), res, { fetchFn: b.fetchFn, ted: TED });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, hotovo: false, spravne: 0, celkem: 5 });
  assert.equal(b.volani.length, 0);
});

test('postup: validace, souhlas, past na roboty, metoda, konfigurace a rate limit', async () => {
  const b = fakeBrevo();
  const zkus = async (body, over = {}) => { const r = fakeRes(); await postup(req({ body, ...over }), r, { fetchFn: b.fetchFn, ted: TED }); return r; };
  assert.equal((await zkus(teloPozadavku({ email: 'x' }))).body.error, 'neplatny-email');
  assert.equal((await zkus(teloPozadavku({ jmeno: 'J' }))).body.error, 'neplatne-jmeno');
  assert.equal((await zkus(teloPozadavku({ jmeno: 'Jana <b>' }))).body.error, 'neplatne-jmeno');
  assert.equal((await zkus(teloPozadavku({ jmeno: '王小明' }))).body.error, 'neplatne-jmeno');
  assert.equal((await zkus(teloPozadavku({ modul: 'nic' }))).body.error, 'neplatny-modul');
  assert.equal((await zkus(teloPozadavku({ odpovedi: [0, 1] }))).body.error, 'neplatne-odpovedi');
  assert.equal((await zkus(teloPozadavku({ souhlas: false }))).body.error, 'chybi-souhlas');
  const robot = await zkus(teloPozadavku({ web: 'http://spam' }));
  assert.equal(robot.statusCode, 200);
  assert.equal(robot.body.ok, true);
  assert.equal(b.volani.length, 0, 'nic nešlo do Breva');
  assert.equal((await zkus(teloPozadavku(), { method: 'GET' })).statusCode, 405);
  delete process.env.BREVO_API_KEY;
  const bez = await zkus(teloPozadavku());
  assert.equal(bez.statusCode, 503);
  assert.match(bez.body.message, /konfigurace/);
  process.env.BREVO_API_KEY = 'xkeysib-test';
  resetPostup();
  const ip = { headers: { 'x-forwarded-for': '192.0.2.77' } };
  for (let i = 0; i < RATE_MAX; i++) assert.notEqual((await zkus(teloPozadavku({ odpovedi: spatne('penize') }), ip)).statusCode, 429);
  assert.equal((await zkus(teloPozadavku(), ip)).statusCode, 429);
});

test('postup: výpadek Breva ani e-mailu nesmí shodit odpověď', async () => {
  const b = fakeBrevo({ selhatEmail: true });
  const r = fakeRes();
  await postup(req({ body: teloPozadavku() }), r, { fetchFn: b.fetchFn, ted: TED });
  assert.equal(r.statusCode, 200);
  assert.ok(r.body.certifikat);
  const c = fakeBrevo({ selhatNacteni: true });
  const r2 = fakeRes();
  await postup(req({ body: teloPozadavku() }), r2, { fetchFn: c.fetchFn, ted: TED });
  assert.equal(r2.statusCode, 200);
  assert.ok(r2.body.certifikat);
  assert.equal(c.emaily.length, 0, 'bez znalosti stavu se e-mail neposílá');
  const r3 = fakeRes();
  await postup(req({ body: teloPozadavku() }), r3, { fetchFn: async () => { throw new Error('síť'); }, ted: TED });
  assert.equal(r3.statusCode, 200);
  assert.ok(r3.body.certifikat);
});

/* ---------- Handler: /api/kurz-certifikat ---------- */

test('certifikát: neplatný token = HTML 400, jiná metoda 405', async () => {
  const r = fakeRes();
  await certifikat({ method: 'GET', query: { t: 'abc.def' } }, r);
  assert.equal(r.statusCode, 400);
  assert.match(r.headers['content-type'], /text\/html/);
  assert.match(r.body, /Odkaz na certifikát neplatí/);
  const r2 = fakeRes();
  await certifikat({ method: 'POST', query: {} }, r2);
  assert.equal(r2.statusCode, 405);
});

/* ---------- Handler: /api/kurz-pripominky ---------- */

test('vypnutí připomínek: GET ukáže tlačítko, POST nastaví KURZ_STOP', async () => {
  const b = fakeBrevo({ kontakty: { 'jana@example.cz': { attributes: { KURZ_MODULY: 'penize' } } } });
  const t = tokenStop('jana@example.cz', SECRET);
  const g = fakeRes();
  await pripominky({ method: 'GET', headers: {}, query: { stop: t } }, g, { fetchFn: b.fetchFn });
  assert.equal(g.statusCode, 200);
  assert.match(g.body, /<form method="post"/);
  assert.equal(b.kontakty['jana@example.cz'].attributes.KURZ_STOP, undefined, 'GET nic nemění');
  const p = fakeRes();
  await pripominky({ method: 'POST', headers: {}, query: { stop: t } }, p, { fetchFn: b.fetchFn });
  assert.equal(p.statusCode, 200);
  assert.equal(b.kontakty['jana@example.cz'].attributes.KURZ_STOP, true);
  const spatny = fakeRes();
  await pripominky({ method: 'POST', headers: {}, query: { stop: tokenCertifikatu({ email: 'jana@example.cz', jmeno: 'Jana', moduly: ['penize'], datum: '2026-12-21', druh: 'modul', modul: 'penize' }, SECRET) } }, spatny, { fetchFn: b.fetchFn });
  assert.equal(spatny.statusCode, 400, 'token certifikátu připomínky nevypne');
});

const CRON = 'cron-tajemstvi-1234567';
const SCRON = { authorization: `Bearer ${CRON}` };

test('postup: nad denním stropem e-mail neodejde, postup se zapíše; certifikát za celý kurz strop nemá', async () => {
  const b = fakeBrevo({ kontakty: { 'jana@example.cz': { attributes: { KURZ_MODULY: 'uhrady', KURZ_EMAILU_DEN: `2026-12-21:${MAX_EMAILU_DEN}` }, listIds: [7] } } });
  const r = fakeRes();
  await postup(req({ body: teloPozadavku() }), r, { fetchFn: b.fetchFn, ted: TED });
  assert.equal(r.statusCode, 200);
  assert.equal(b.emaily.length, 0);
  assert.equal(r.body.email, false);
  assert.match(b.kontakty['jana@example.cz'].attributes.KURZ_MODULY, /penize/);
  assert.equal(emailuDnes(`2026-12-20:${MAX_EMAILU_DEN}`, '2026-12-21'), 0, 'druhý den se počítá znovu');
  const c = fakeBrevo();
  await postup(req({ body: teloPozadavku() }), fakeRes(), { fetchFn: c.fetchFn, ted: TED });
  assert.equal(c.kontakty['jana@example.cz'].attributes.KURZ_EMAILU_DEN, '2026-12-21:1');
});

test('denní běh: pošle připomínku jednou, zapíše počet, druhý běh nic nepošle; odpověď bez adres', async () => {
  process.env.CRON_SECRET = CRON;
  const kontakty = {
    'a@example.cz': { emailBlacklisted: false, attributes: { KURZ_MODULY: 'penize', KURZ_HOTOVO: 1, KURZ_AKTIVITA: '2026-12-10' } },
    'b@example.cz': { emailBlacklisted: false, attributes: { KURZ_MODULY: 'penize', KURZ_HOTOVO: 1, KURZ_AKTIVITA: '2026-12-10', KURZ_STOP: true } },
    'c@example.cz': { emailBlacklisted: false, attributes: { KURZ_MODULY: 'penize', KURZ_HOTOVO: 1, KURZ_AKTIVITA: '2026-12-19' } },
  };
  const b = fakeBrevo({ kontakty });
  const ted = new Date('2026-12-21T07:41:00Z');
  const nanecisto = fakeRes();
  await pripominky({ method: 'GET', headers: SCRON, query: { nanecisto: '1' } }, nanecisto, { fetchFn: b.fetchFn, ted });
  assert.equal(nanecisto.body.kandidatu, 1);
  assert.equal(b.emaily.length, 0);
  const r = fakeRes();
  await pripominky({ method: 'GET', headers: SCRON, query: {} }, r, { fetchFn: b.fetchFn, ted });
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.kontaktu, 3);
  assert.equal(r.body.odeslano, 1);
  assert.equal(r.body.preskoceno, 2);
  assert.doesNotMatch(JSON.stringify(r.body), /@/);
  assert.equal(b.emaily[0].subject, `Do certifikátu vám zbývá ${n - 1} z ${n} modulů`);
  assert.equal(b.emaily[0].to[0].email, 'a@example.cz');
  assert.equal(kontakty['a@example.cz'].attributes.KURZ_PRIPOMINEK, 1);
  assert.equal(kontakty['a@example.cz'].attributes.KURZ_PRIPOMINKA, '2026-12-21');
  const znovu = fakeRes();
  await pripominky({ method: 'GET', headers: SCRON, query: {} }, znovu, { fetchFn: b.fetchFn, ted });
  assert.equal(znovu.body.odeslano, 0, 'idempotentní');
  assert.equal(b.emaily.length, 1);
});

test('denní běh: CRON_SECRET, strop a konfigurace', async () => {
  process.env.CRON_SECRET = CRON;
  const b = fakeBrevo();
  const bez = fakeRes();
  await pripominky({ method: 'GET', headers: {}, query: {} }, bez, { fetchFn: b.fetchFn });
  assert.equal(bez.statusCode, 401);
  const s = fakeRes();
  await pripominky({ method: 'GET', headers: { authorization: 'Bearer cron-tajemstvi-1234567' }, query: {} }, s, { fetchFn: b.fetchFn });
  assert.equal(s.statusCode, 200);
  for (const hodnota of ['', 'kratke']) {
    process.env.CRON_SECRET = hodnota;
    const r401 = fakeRes();
    await pripominky({ method: 'GET', headers: { authorization: `Bearer ${hodnota}` }, query: {} }, r401, { fetchFn: b.fetchFn });
    assert.equal(r401.statusCode, 401, 'bez pořádného tajemství se nic neprovede');
  }
  process.env.CRON_SECRET = CRON;
  const mnoho = {};
  for (let i = 0; i < STROP + 5; i++) mnoho[`u${i}@example.cz`] = { emailBlacklisted: false, attributes: { KURZ_MODULY: 'penize', KURZ_AKTIVITA: '2026-11-01' } };
  const c = fakeBrevo({ kontakty: mnoho });
  const r = fakeRes();
  await pripominky({ method: 'GET', headers: SCRON, query: {} }, r, { fetchFn: c.fetchFn, ted: TED });
  assert.equal(r.body.odeslano, STROP);
  assert.equal(r.body.odlozeno, 5);
  process.env.KURZ_PRIPOMINKY = 'vypnuto';
  const vyp = fakeRes();
  await pripominky({ method: 'GET', headers: SCRON, query: {} }, vyp, { fetchFn: c.fetchFn, ted: TED });
  assert.equal(vyp.body.vypnuto, true);
  delete process.env.KURZ_PRIPOMINKY;
  delete process.env.BREVO_API_KEY;
  const n = fakeRes();
  await pripominky({ method: 'GET', headers: SCRON, query: {} }, n, { fetchFn: c.fetchFn });
  assert.equal(n.statusCode, 503);
});

test('vercel.json: cron připomínek a přibalená data a písma', () => {
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  assert.ok(v.crons.some(c => c.path === '/api/kurz-pripominky'));
  for (const f of ['api/kurz-postup.js', 'api/kurz-certifikat.js']) assert.match(v.functions[f].includeFiles, /api\/_fonts/);
  for (const f of ['SourceSerif4-Regular.ttf', 'SourceSerif4-Semibold.ttf', 'SourceSerif4-Italic.ttf', 'Inter-Regular.ttf', 'Inter-Semibold.ttf', 'OFL-Inter.txt', 'OFL-SourceSerif4.txt']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'api', '_fonts', f)), f);
  }
});

test('kurz-postup: když e-mail selže, postup se nezapíše a další pokus e-mail zopakuje', async () => {
  const { default: handler, __resetForTests } = await import('../api/kurz-postup.js');
  __resetForTests?.();
  const kurz = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/kurz.json', import.meta.url), 'utf8'));
  const m = kurz.moduly[0];
  const stary = process.env.BREVO_API_KEY; process.env.BREVO_API_KEY = 'xkeysib-test-klic-pro-testy-0000';
  const volani = []; let mailOk = false;
  const fetchFn = async (url, init = {}) => {
    const u = String(url); volani.push(`${init.method || 'GET'} ${u.replace('https://api.brevo.com/v3', '')}`);
    const j = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
    if (u.includes('/smtp/email')) return mailOk ? j(201, { messageId: 'x' }) : j(500, {});
    if (u.includes('/contacts/lists')) return j(200, { lists: [{ id: 77, name: 'Kurz – účastníci' }], count: 1 });
    if (/\/contacts\/[^/]+$/.test(u) && (init.method || 'GET') === 'GET') return j(404, {});
    return j(201, {});
  };
  const zavolej = async () => {
    const res = { hlavicky: {}, setHeader(k, v) { this.hlavicky[k] = v; }, status(c) { this.kod = c; return this; }, json(o) { this.telo = o; return this; } };
    await handler({ method: 'POST', headers: { 'x-forwarded-for': '10.9.8.7' }, body: { email: 'a@example.cz', jmeno: 'Jana Nováková', modul: m.id, odpovedi: m.kviz.map(q => q.spravne), souhlas: true, web: '' } }, res, { fetchFn });
    return res;
  };
  try {
    const r1 = await zavolej();
    assert.equal(r1.kod, 200); assert.equal(r1.telo.hotovo, true); assert.equal(r1.telo.email, false);
    assert.ok(r1.telo.certifikat, 'certifikát jde stáhnout i bez e-mailu');
    assert.ok(!volani.some(v => v.startsWith('POST /contacts') && !v.includes('attributes') && !v.includes('lists')), 'postup se při neodeslaném e-mailu nezapsal');
    mailOk = true; volani.length = 0;
    const r2 = await zavolej();
    assert.equal(r2.telo.email, true);
    assert.ok(volani.some(v => v.includes('/smtp/email')), 'druhý pokus e-mail poslal');
  } finally { if (stary === undefined) delete process.env.BREVO_API_KEY; else process.env.BREVO_API_KEY = stary; }
});
