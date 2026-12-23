// Testy Hlasů ze zdravotnictví: dataset data/hlasy.json, validátor
// ingest/validate-hlasy.js, sběrač ingest/fetchers/hlasy.js a čistá logika src/hlasy.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateHlasy, validateDebaty, VALID_KATEGORIE, VALID_TEMA, MAX_CITACE } from '../ingest/validate-hlasy.js';
import {
  parseRobots, robotsAllows, parseFeed, matchOsoby, selectKandidati, jeZdravotnicke, toMarkdown, fetchHlasy,
  tema, vaha, toDebaty, mergeDebaty, TEMATA,
} from '../ingest/fetchers/hlasy.js';
import {
  sortZaznamy, visibleArticles, computeHlasyStats, renderZaznam, KATEGORIE_LABELS,
  TEMA_LABELS, vObdobi, pocetTemat, renderPolozka, denPred,
} from '../src/hlasy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));

const data = read('hlasy.json');
const indicatorIds = new Set(read('indicators.json').indicators.map(i => i.id));
const articleIds = new Set(read('articles.json').articles.map(a => a.id));
const refs = { indicatorIds, articleIds };
const clone = () => structuredClone(data);

// ── Dataset ────────────────────────────────────────────────────────────────

test('hlasy: dataset je validní', () => {
  assert.deepEqual(validateHlasy(data, refs), []);
});

test('hlasy: každá kategorie osob má český popisek', () => {
  for (const k of VALID_KATEGORIE) assert.ok(KATEGORIE_LABELS[k], `chybí popisek pro ${k}`);
});

test('hlasy: LinkedIn je v registru jen jako ruční zdroj', () => {
  const li = data.zdroje.filter(z => /linkedin\.com/.test(z.url));
  assert.ok(li.length >= 1);
  for (const z of li) assert.equal(z.rezim, 'rucni');
});

test('hlasy: automat čte jen kanály s ověřeným robots.txt', () => {
  for (const z of data.zdroje.filter(z => z.rezim === 'auto')) {
    assert.equal(z.typ, 'rss', z.id);
    assert.equal(z.robots.dovoleno, true, z.id);
  }
});

// ── Validátor: co musí odmítnout ───────────────────────────────────────────

test('validátor: osoba se jménem bez dokladu funkce neprojde', () => {
  const d = clone();
  const o = d.osoby.find(x => x.jmeno);
  delete o.funkce_doklad;
  assert.ok(validateHlasy(d, refs).some(e => /funkce_doklad/.test(e)));
});

test('validátor: záznam nesmí odkazovat na funkci bez ověřeného držitele', () => {
  const d = clone();
  d.osoby.push({ id: 'test-bez-drzitele', jmeno: null, funkce: 'předseda', instituce: 'Testovací svaz', kategorie: 'komora', poznamka: 'stránka nedostupná' });
  d.zaznamy.push({ ...structuredClone(d.zaznamy[0]), id: 'test-zaznam', osoba: 'test-bez-drzitele', kde: { nazev: 'Test', url: 'https://example.org/a' } });
  assert.ok(validateHlasy(d, refs).some(e => /nemá ověřeného držitele/.test(e)));
});

test('validátor: záznam bez indikátoru neprojde', () => {
  const d = clone();
  d.zaznamy[0].linked_indicators = [];
  assert.ok(validateHlasy(d, refs).some(e => /linked_indicators/.test(e)));
});

test('validátor: stav tema nesmí nést verdikt', () => {
  const d = clone();
  const z = d.zaznamy.find(x => x.stav === 'tema');
  z.verdikt = 'nesedi';
  assert.ok(validateHlasy(d, refs).some(e => /stav tema nesmí nést verdikt/.test(e)));
});

test('validátor: stav overeno vyžaduje tvrzení, verdikt s čísly a zdroje', () => {
  const d = clone();
  const z = d.zaznamy[0];
  z.stav = 'overeno';
  z.tvrzeni = 'Tvrzení';
  z.verdikt = 'sedi_s_daty';
  z.verdikt_zduvodneni = 'Bez čísel.';
  z.zdroje = [];
  const errs = validateHlasy(d, refs);
  assert.ok(errs.some(e => /konkrétní čísla/.test(e)));
  assert.ok(errs.some(e => /vyžaduje zdroje/.test(e)));
});

test('validátor: dlouhá citace a motivy ve zdůvodnění neprojdou', () => {
  const d = clone();
  const z = d.zaznamy[0];
  z.citace = 'x'.repeat(MAX_CITACE + 1);
  assert.ok(validateHlasy(d, refs).some(e => /citace smí mít/.test(e)));
  z.citace = null;
  Object.assign(z, { stav: 'overeno', tvrzeni: 'T', verdikt: 'nesedi', verdikt_zduvodneni: 'Autor lže, hodnota je 5.', zdroje: [{ nazev: 'Z', url: 'indicator.html?id=x' }] });
  assert.ok(validateHlasy(d, refs).some(e => /motivy/.test(e)));
});

test('validátor: LinkedIn v režimu auto a auto bez povolení v robots neprojdou', () => {
  const d = clone();
  d.zdroje.push({ id: 'test-li', nazev: 'LI', url: 'https://www.linkedin.com/feed/', typ: 'rss', rezim: 'auto', robots: { dovoleno: true, overeno: '2026-12-03', poznamka: 'x' } });
  d.zdroje.push({ id: 'test-auto', nazev: 'A', url: 'https://example.org/feed', typ: 'rss', rezim: 'auto', robots: { dovoleno: false, overeno: '2026-12-03', poznamka: 'x' } });
  const errs = validateHlasy(d, refs);
  assert.ok(errs.some(e => /LinkedIn smí být jen v režimu rucni/.test(e)));
  assert.ok(errs.some(e => /robots\.dovoleno === true/.test(e)));
});

test('validátor: dva záznamy ke stejnému textu neprojdou', () => {
  const d = clone();
  d.zaznamy.push({ ...structuredClone(d.zaznamy[0]), id: 'test-duplicitni-text' });
  assert.ok(validateHlasy(d, refs).some(e => /stejný původní text/.test(e)));
});

// ── Sběrač: robots.txt ─────────────────────────────────────────────────────

const ROBOTS_AI = 'User-agent: *\nDisallow: /hledani\n\n# AI\nUser-agent: AI\nDisallow: /\n';
const ROBOTS_GPT = 'User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n';
const ROBOTS_OPEN = 'User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n';

test('robots: skupiny se sdílenými agenty se čtou správně', () => {
  const g = parseRobots(ROBOTS_GPT);
  assert.deepEqual(g[0].agents, ['gptbot', 'ccbot']);
  assert.deepEqual(g[0].rules, [{ type: 'disallow', path: '/' }]);
});

test('robots: výhrada proti AI zdroj vyřadí, i když „*“ čtení dovoluje', () => {
  assert.equal(robotsAllows(ROBOTS_AI, '/rss').allowed, false);
  assert.match(robotsAllows(ROBOTS_AI, '/rss').reason, /proti AI/);
  assert.equal(robotsAllows(ROBOTS_GPT, '/feed/').allowed, false);
});

test('robots: výjimka vydavatele přeskočí jen jmenované AI roboty, obecný zákaz platí dál', () => {
  assert.equal(robotsAllows(ROBOTS_GPT, '/feed/', { vyjimkaAI: true }).allowed, true);
  assert.equal(robotsAllows('User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /rss/\n', '/rss/', { vyjimkaAI: true }).allowed, false);
  assert.equal(robotsAllows('User-agent: ZdraveCesko-HSPA\nDisallow: /\n', '/feed', { vyjimkaAI: true }).allowed, false);
});

test('validátor: výjimka z výhrady proti AI musí nést rozhodnutí vydavatele', () => {
  const d = clone();
  d.zdroje.push({ id: 'test-vyj', nazev: 'V', url: 'https://example.org/feed', typ: 'rss', rezim: 'auto', robots: { dovoleno: true, overeno: '2026-12-03', poznamka: 'x', vyjimka: { rozhodl: 'agent', datum: '2026-12-03', rozsah: 'x' } } });
  assert.ok(validateHlasy(d, refs).some(e => /robots\.vyjimka/.test(e)));
});

test('robots: otevřený web a prázdný robots.txt čtení dovolují', () => {
  assert.equal(robotsAllows(ROBOTS_OPEN, '/feed/').allowed, true);
  assert.equal(robotsAllows('', '/feed/').allowed, true);
  assert.equal(robotsAllows(ROBOTS_OPEN, '/wp-admin/x').allowed, false);
  assert.equal(robotsAllows(ROBOTS_OPEN, '/wp-admin/admin-ajax.php').allowed, true);
});

test('robots: obecný zákaz a zákaz přímo pro nás platí', () => {
  assert.equal(robotsAllows('User-agent: *\nDisallow: /\n', '/feed').allowed, false);
  assert.equal(robotsAllows('User-agent: ZdraveCesko-HSPA\nDisallow: /feed\n\nUser-agent: *\nAllow: /\n', '/feed').allowed, false);
});

// ── Sběrač: kanály a párování ──────────────────────────────────────────────

const RSS = `<?xml version="1.0"?><rss><channel><title>Test</title>
<item><title><![CDATA[Kubek: úhradová vyhláška ohrozí ambulance]]></title><link>https://example.org/a</link><pubDate>Tue, 01 Dec 2026 08:00:00 +0000</pubDate><dc:creator>Redakce</dc:creator></item>
<item><title>Letenky do Itálie zlevňují</title><link>https://example.org/b</link><pubDate>Wed, 02 Dec 2026 08:00:00 +0000</pubDate></item>
<item><title>Nemocnice hlásí rekordn&#237; rok</title><link>https://example.org/c</link><pubDate>Wed, 02 Dec 2026 09:00:00 +0000</pubDate><dc:creator>Jana Nováková</dc:creator></item>
<item><title>Starý text o pacientech</title><link>https://example.org/d</link><pubDate>Mon, 02 Nov 2026 09:00:00 +0000</pubDate></item>
</channel></rss>`;
const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom"><title>T</title><entry><title>Stanovisko k očkování</title><link rel="alternate" href="https://example.org/e"/><published>2026-12-01T10:00:00Z</published><author><name>Petr Vzorný</name></author></entry></feed>`;
const OSOBY = [
  { id: 'kubek', jmeno: 'Milan Kubek' },
  { id: 'vzorny', jmeno: 'Petr Vzorný' },
  { id: 'bez-jmena', jmeno: null },
];

test('kanál: RSS i Atom dávají titulek, odkaz, datum a autora', () => {
  const rss = parseFeed(RSS);
  assert.equal(rss.length, 4);
  assert.deepEqual(rss[0], { titulek: 'Kubek: úhradová vyhláška ohrozí ambulance', url: 'https://example.org/a', kdy: '2026-12-01', autor: 'Redakce' });
  assert.equal(rss[2].titulek, 'Nemocnice hlásí rekordní rok');
  const atom = parseFeed(ATOM);
  assert.deepEqual(atom[0], { titulek: 'Stanovisko k očkování', url: 'https://example.org/e', kdy: '2026-12-01', autor: 'Petr Vzorný' });
});

test('párování: příjmení v titulku nebo autorovi, i skloňované a bez diakritiky', () => {
  assert.deepEqual(matchOsoby({ titulek: 'Kubek: úhradová vyhláška', autor: '' }, OSOBY), ['kubek']);
  assert.deepEqual(matchOsoby({ titulek: 'Rozhovor s Kubkem', autor: '' }, OSOBY), ['kubek']);
  assert.deepEqual(matchOsoby({ titulek: 'Kubelík hraje v Rudolfinu', autor: '' }, OSOBY), []);
  assert.deepEqual(matchOsoby({ titulek: 'Podle Vzorného to nejde', autor: '' }, OSOBY), ['vzorny']);
  assert.deepEqual(matchOsoby({ titulek: 'Stanovisko', autor: 'Petr Vzorny' }, OSOBY), ['vzorny']);
  assert.deepEqual(matchOsoby({ titulek: 'Cokoli', autor: '' }, OSOBY, { osoby: ['kubek'] }), ['kubek']);
  // Příjmení, které je i křestním jménem: autor jen celým jménem, v titulku ne před dalším jménem.
  const V = [{ id: 'ministr', jmeno: 'Adam Vojtěch' }];
  assert.deepEqual(matchOsoby({ titulek: 'Zemřel Warren Buffett', autor: 'Vojtěch Kristen' }, V), []);
  assert.deepEqual(matchOsoby({ titulek: 'Vojtěch Dyk vydal desku', autor: '' }, V), []);
  assert.deepEqual(matchOsoby({ titulek: 'Vojtěcha kárá vlastní úřad', autor: '' }, V), ['ministr']);
  assert.deepEqual(matchOsoby({ titulek: 'Rozhovor', autor: 'Adam Vojtěch' }, V), ['ministr']);
  const E = [{ id: 'engel', jmeno: 'Martin Engel' }];
  assert.deepEqual(matchOsoby({ titulek: 'Information in English', autor: '' }, E), []);
  assert.deepEqual(matchOsoby({ titulek: 'Lékaři s Englem jdou do stávky', autor: '' }, E), ['engel']);
});

test('filtr tématu: zdravotnický titulek ano, ostatní ne', () => {
  assert.equal(jeZdravotnicke('Vojtěch chce změnit úhradovou vyhlášku'), true);
  assert.equal(jeZdravotnicke('Očkování v lékárnách'), true);
  assert.equal(jeZdravotnicke('Letenky do Itálie zlevňují'), false);
  assert.equal(jeZdravotnicke('Kolekce podzimních šperků'), false);
});

test('výběr kandidátů: okno dní, známé odkazy a zaměření zdroje', () => {
  const items = parseFeed(RSS);
  const base = { osoby: OSOBY, knownUrls: new Set(), days: 8, today: '2026-12-03' };
  const obecne = selectKandidati(items, { ...base, zdroj: { id: 'z', zamereni: 'obecne' } });
  assert.deepEqual(obecne.map(k => k.url), ['https://example.org/a', 'https://example.org/c']);
  assert.deepEqual(obecne[0].osoby, ['kubek']);
  assert.equal(obecne[1].autor, 'Jana Nováková');
  const zdrav = selectKandidati(items, { ...base, zdroj: { id: 'z', zamereni: 'zdravotnictvi' } });
  assert.equal(zdrav.length, 3);
  const known = selectKandidati(items, { ...base, knownUrls: new Set(['https://example.org/a']), zdroj: { id: 'z', zamereni: 'obecne' } });
  assert.deepEqual(known.map(k => k.url), ['https://example.org/c']);
});

test('sběr: ruční zdroj se nečte, zdroj s výhradou proti AI se přeskočí', async () => {
  const calls = [];
  const fetchImpl = async url => {
    calls.push(url);
    const body = url.endsWith('/robots.txt') ? (url.includes('zakaz') ? ROBOTS_AI : ROBOTS_OPEN) : RSS;
    return { ok: true, status: 200, text: async () => body };
  };
  const d = {
    osoby: OSOBY,
    zaznamy: [],
    zdroje: [
      { id: 'rucni', url: 'https://rucni.example/feed', rezim: 'rucni' },
      { id: 'zakaz', url: 'https://zakaz.example/feed', rezim: 'auto', zamereni: 'zdravotnictvi' },
      { id: 'ok', url: 'https://ok.example/feed', rezim: 'auto', zamereni: 'obecne' },
    ],
  };
  const res = await fetchHlasy(d, { days: 8, today: '2026-12-03', fetchImpl, delayMs: 0 });
  assert.deepEqual(res.zdroje.map(z => [z.id, z.stav]), [['rucni', 'rucni'], ['zakaz', 'zakazano'], ['ok', 'precteno']]);
  assert.ok(!calls.some(u => u.startsWith('https://rucni.example')));
  assert.ok(!calls.includes('https://zakaz.example/feed'));
  assert.equal(res.kandidati.length, 2);
  const md = toMarkdown(res);
  assert.match(md, /\*\*kubek\*\*/);
  assert.match(md, /`zakaz`: robots\.txt vyhrazuje obsah proti AI/);
});

test('sběrač: když robots.txt nejde ověřit (503, síť), zdroj se nečte; 404 znamená bez omezení', async () => {
  const calls = [];
  const fetchImpl = async url => {
    calls.push(url);
    if (url === 'https://pad.example/robots.txt') return { ok: false, status: 503, text: async () => '' };
    if (url === 'https://sit.example/robots.txt') throw new Error('ECONNRESET');
    if (url === 'https://bez.example/robots.txt') return { ok: false, status: 404, text: async () => '' };
    return { ok: true, status: 200, text: async () => '<rss><channel></channel></rss>' };
  };
  const z = (id) => ({ id, nazev: id, url: `https://${id}.example/feed`, typ: 'rss', rezim: 'auto', zamereni: 'zdravotnictvi' });
  const res = await fetchHlasy({ osoby: [], zaznamy: [], zdroje: [z('pad'), z('sit'), z('bez')] }, { days: 8, today: '2026-12-03', fetchImpl, delayMs: 0 });
  assert.deepEqual(res.zdroje.map(x => [x.id, x.stav]), [['pad', 'chyba'], ['sit', 'chyba'], ['bez', 'precteno']]);
  assert.ok(!calls.includes('https://pad.example/feed'));
  assert.ok(!calls.includes('https://sit.example/feed'));
  assert.match(toMarkdown(res), /`pad`: robots\.txt nejde ověřit/);
});

// ── Stránka ────────────────────────────────────────────────────────────────

test('stránka: řazení od nejnovějšího a souhrn', () => {
  const s = sortZaznamy([{ id: 'b', kdy: '2026-01-01' }, { id: 'a', kdy: '2026-03-01' }]);
  assert.deepEqual(s.map(x => x.id), ['a', 'b']);
  const st = computeHlasyStats(data);
  assert.equal(st.zaznamu, data.zaznamy.length);
  assert.equal(st.zdrojuAuto + st.zdrojuRucni, data.zdroje.length);
});

test('stránka: odkaz na nevydaný článek se nevykreslí', () => {
  const byId = new Map([
    ['vydany', { id: 'vydany', slug: 'clanek-a.html', title: 'A', published: true, date: '2026-01-01' }],
    ['draft', { id: 'draft', slug: 'clanek-b.html', title: 'B', published: false }],
    ['budouci', { id: 'budouci', slug: 'clanek-c.html', title: 'C', published: true, date: '2099-01-01' }],
  ]);
  const vis = visibleArticles(['vydany', 'draft', 'budouci', 'neexistuje'], byId, new Date('2026-12-03T12:00:00'));
  assert.deepEqual(vis.map(a => a.id), ['vydany']);
});

test('stránka: záznam se vykreslí s odkazem na originál a bez neescapovaného HTML', () => {
  const z = { id: 'x', osoba: 'o', kdy: '2026-12-01', kde: { nazev: 'Web', url: 'https://example.org/a' }, titulek: '<b>Titulek</b>', tema: 'Téma', linked_indicators: ['i1'], stav: 'tema' };
  const html = renderZaznam(z, {
    osobyById: new Map([['o', { jmeno: 'Jan Vzor', funkce: 'předseda', instituce: 'Svaz' }]]),
    indicatorsById: new Map([['i1', { name: 'Ukazatel', value: 12.5, unit: '%', year: 2025 }]]),
    articlesById: new Map(),
    now: new Date(),
  });
  assert.match(html, /href="https:\/\/example\.org\/a"/);
  assert.match(html, /&lt;b&gt;Titulek&lt;\/b&gt;/);
  assert.match(html, /Jan Vzor · předseda, Svaz · 1\. 12\. 2026/);
  assert.match(html, /12,5 <small>%<\/small>/);
  assert.match(html, /Ukazatel \(2025\)/);
  assert.match(html, /nv-razitko-tema/);
  assert.match(html, /Téma a data/);
});

// ── Přehled debat (hlasy.html) ─────────────────────────────────────────────

test('přehled: uložený dataset je validní a nese jen titulky a odkazy', () => {
  const deb = read('hlasy-debaty.json');
  assert.deepEqual(validateDebaty(deb, data), []);
  assert.ok(deb.polozky.length > 0);
});

test('přehled: validátor odmítne text článku, ruční zdroj a neznámé téma', () => {
  const z = data.zdroje.find(x => x.rezim === 'auto').id;
  const r = data.zdroje.find(x => x.rezim === 'rucni').id;
  const ok = { kdy: '2026-12-01', titulek: 'Titulek', url: 'https://a.example/1', zdroj: z, tema: 'penize', vaha: 2 };
  const v = polozky => validateDebaty({ generated_at: 'x', polozky }, data);
  assert.deepEqual(v([ok]), []);
  assert.match(v([{ ...ok, perex: 'text článku' }]).join(), /nepovolené pole 'perex'/);
  assert.match(v([{ ...ok, zdroj: r }]).join(), /není v režimu auto/);
  assert.match(v([{ ...ok, tema: 'sport' }]).join(), /tema 'sport'/);
  assert.match(v([ok, ok]).join(), /duplicitní url/);
});

test('přehled: témata sběrače, validátoru a stránky jsou stejná', () => {
  const ids = [...TEMATA.map(t => t[0]), 'ostatni'].sort();
  assert.deepEqual(ids, [...VALID_TEMA].sort());
  assert.deepEqual(Object.keys(TEMA_LABELS).sort(), ids);
});

test('přehled: téma a váha z titulku', () => {
  assert.equal(tema('Novela zákona o veřejném zdravotním pojištění'), 'legislativa');
  assert.equal(tema('Sestry žádají vyšší platy'), 'penize');
  assert.equal(tema('Podzimní koncert'), 'ostatni');
  assert.equal(vaha({ titulek: 'Koncert', osoby: [] }, { id: 'x' }), 0);
  assert.equal(vaha({ titulek: 'Ministr podepsal úhradovou vyhlášku', osoby: ['m'] }, { id: 'mz' }), 3 + 4 + 2);
  assert.equal(vaha({ titulek: 'Komentář: nic', osoby: [] }, { id: 'x' }), 1);
  assert.equal(vaha({ titulek: 'Vyhlášení výběrového řízení před uzavřením smlouvy o úhradě', osoby: [] }, { id: 'mz' }), 0);
  assert.equal(tema('Vyhlášení výsledků ankety'), 'ostatni');
});

test('přehled: bez stropu na zdroj, rostoucí archiv bez duplicit', () => {
  const d = { zdroje: [{ id: 'a' }], osoby: [] };
  const kandidati = Array.from({ length: 30 }, (_, i) => ({ zdroj: 'a', osoby: [], kdy: '2026-12-01', titulek: `T ${i}`, url: `https://a.example/${i}` }));
  const nove = toDebaty({ kandidati }, d);
  assert.equal(nove.length, 30);
  assert.equal(toDebaty({ kandidati }, d, { perZdroj: 8 }).length, 8);
  const stejne = [1, 2, 3].map(i => ({ zdroj: 'a', osoby: [], kdy: '2026-12-01', titulek: 'Vyhlášení výběrového řízení', url: `https://a.example/v${i}` }));
  assert.equal(toDebaty({ kandidati: stejne }, d).length, 1);
  const stare = { polozky: [{ kdy: '2026-10-01', titulek: 'Stará', url: 'https://a.example/stara', zdroj: 'a', tema: 'ostatni', vaha: 0 }, nove[0]] };
  const m = mergeDebaty(stare, nove, '2026-12-03T00:00:00Z');
  assert.equal(m.polozky.length, 31);
  assert.equal(m.polozky.at(-1).url, 'https://a.example/stara');
});

test('stránka: období, nejdůležitější a počty témat', () => {
  const P = [
    { kdy: '2026-12-03', url: 'u1', zdroj: 'a', tema: 'penize', vaha: 5 },
    { kdy: '2026-12-02', url: 'u2', zdroj: 'a', tema: 'penize', vaha: 7 },
    { kdy: '2026-12-02', url: 'u3', zdroj: 'a', tema: 'leky', vaha: 6 },
    { kdy: '2026-11-20', url: 'u4', zdroj: 'b', tema: 'leky', vaha: 9 },
    { kdy: '2026-12-03', url: 'u5', zdroj: 'b', tema: 'ostatni', vaha: 0 },
    { kdy: '2026-12-09', url: 'u6', zdroj: 'b', tema: 'ostatni', vaha: 9 },
  ];
  assert.equal(denPred('2026-12-03', 1), '2026-12-02');
  assert.deepEqual(vObdobi(P, 2, '2026-12-03').map(p => p.url), ['u1', 'u2', 'u3', 'u5']);
  assert.equal(vObdobi(P, 30, '2026-12-03').length, 5);
  assert.equal(vObdobi(P, 0, '2026-12-03').length, 5);
  assert.deepEqual(pocetTemat(vObdobi(P, 2, '2026-12-03')), [['penize', 2], ['leky', 1], ['ostatni', 1]]);
});

test('stránka: položka přehledu escapuje titulek a odkazuje ven', () => {
  const html = renderPolozka({ kdy: '2026-12-03', titulek: '<b>X</b>', url: 'https://a.example/1', zdroj: 'a', tema: 'penize', vaha: 1, osoby: ['k'] },
    { zdrojeById: new Map([['a', { nazev: 'Zdroj A', druh: 'podcast' }]]), osobyById: new Map([['k', { jmeno: 'Jan Novák' }]]) });
  assert.ok(!html.includes('<b>X</b>'));
  assert.match(html, /rel="noopener nofollow"/);
  assert.match(html, /Zdroj A · podcast/);
  assert.match(html, /Jan Novák/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /<svg class="nv-ik"/);
});

test('matchOsoby: příjmení, které je i běžné slovo, chce křestní jméno', () => {
  const osoby = [{ id: 'mala', jmeno: 'Taťána Malá', jen_cele_jmeno: true }, { id: 'hrib', jmeno: 'Zdeněk Hřib' }];
  assert.deepEqual(matchOsoby({ titulek: 'Malá nemocnice v Rumburku končí' }, osoby), []);
  assert.deepEqual(matchOsoby({ titulek: 'Poslankyně Taťána Malá chce změnit úhrady' }, osoby), ['mala']);
  assert.deepEqual(matchOsoby({ titulek: 'Rozhovor s Taťánou Malou o psychiatrii' }, osoby), ['mala']);
  assert.deepEqual(matchOsoby({ titulek: 'Hřibův návrh: Hřib chce rychlejší eRecept' }, osoby), ['hrib']);
});

test('matchOsoby: válka není Válek, jmenovec s jiným křestním jménem není náš člověk', async () => {
  const { najdiOsoby, jeKrestniJmeno } = await import('../ingest/fetchers/hlasy.js');
  const osoby = [
    { id: 'valek', jmeno: 'Vlastimil Válek', nejasne_tvary: ['Válka', 'Války', 'Válku', 'Válkou'] },
    { id: 'dusek', jmeno: 'Ladislav Dušek', jmenovec_mimo_zdravotnictvi: true },
    { id: 'hrib', jmeno: 'Zdeněk Hřib' },
  ];
  const obecne = { zamereni: 'obecne' };
  const zdrav = { zamereni: 'zdravotnictvi' };
  // Válka jako slovo, ne příjmení.
  assert.deepEqual(matchOsoby({ titulek: 'Válka na Ukrajině je v patu' }, osoby, obecne), []);
  assert.deepEqual(matchOsoby({ titulek: 'Války nesou zbrojařům rekordní zisky' }, osoby, obecne), []);
  assert.deepEqual(matchOsoby({ titulek: 'Válek varuje před miliardovým chaosem' }, osoby, zdrav), ['valek']);
  assert.deepEqual(matchOsoby({ titulek: 'Rozhovor s Válkem o rozpočtu' }, osoby, obecne), ['valek']);
  assert.deepEqual(matchOsoby({ titulek: 'Podle Vlastimila Válka je rozpočet krátký' }, osoby, obecne), ['valek']);
  // Jmenovec: jiné křestní jméno před příjmením.
  assert.deepEqual(matchOsoby({ titulek: 'Jan Dušek: Téměř 3000 let staré nápisy konečně dávají smysl' }, osoby, obecne), []);
  assert.deepEqual(matchOsoby({ titulek: 'Jaroslav Dušek o čtyřech dohodách' }, osoby, zdrav), []);
  assert.deepEqual(matchOsoby({ titulek: 'Ladislav Dušek: data o porodnosti' }, osoby, obecne), ['dusek']);
  // Známý jmenovec: v obecném médiu samotné příjmení jen u zdravotnického titulku.
  assert.deepEqual(matchOsoby({ titulek: 'Dušek: Pravda je jen jedna, jde o vědomí' }, osoby, obecne), []);
  assert.deepEqual(matchOsoby({ titulek: 'Dušek: nemocnice vykazují víc pacientů' }, osoby, obecne), ['dusek']);
  assert.deepEqual(matchOsoby({ titulek: 'Dušek popsal cenu za úspěch kardiologie' }, osoby, zdrav), ['dusek']);
  // Vlastní křestní jméno v pádě s pohyblivým e není jmenovec.
  assert.deepEqual(matchOsoby({ titulek: '„Neměli jsme Zdeňka Hřiba.“ Co stojí za neúspěchem' }, osoby, obecne), ['hrib']);
  assert.deepEqual(najdiOsoby({ titulek: 'Válka na Ukrajině' }, osoby, obecne), { ids: [], odmitnute: ['valek'] });
  assert.equal(jeKrestniJmeno('janem'), true);
  assert.equal(jeKrestniJmeno('exministr'), false);
});

test('sběrač: přetagování archivu smaže chybně přiřazenou osobu, přiřazení podle autora nechá', async () => {
  const { pretaguj } = await import('../ingest/fetchers/hlasy.js');
  const { sestavSlovnik } = await import('../src/hlasy-tagy.js');
  const sl = sestavSlovnik(read('hlasy-tagy.json'));
  const d = {
    zdroje: [{ id: 'o', zamereni: 'obecne' }, { id: 'z', zamereni: 'zdravotnictvi' }],
    osoby: [{ id: 'valek', jmeno: 'Vlastimil Válek', nejasne_tvary: ['Válka'] }, { id: 'cikrt', jmeno: 'Tomáš Cikrt' }],
  };
  const P = (zdroj, titulek, osoby) => ({ kdy: '2026-12-01', titulek, url: `https://a.example/${encodeURIComponent(titulek)}`, zdroj, tema: 'ostatni', vaha: 9, osoby });
  const out = pretaguj({ generated_at: 'x', polozky: [
    P('o', 'Válka s Íránem zanechala jizvy', ['valek']),
    P('z', 'Válka o hranici 600 porodů', ['valek']),
    P('z', 'Telemedicína v Česku', ['cikrt']),
  ] }, d, sl).polozky;
  assert.deepEqual(out.map(p => [p.titulek, p.osoby ?? []]), [
    ['Válka o hranici 600 porodů', []],
    ['Telemedicína v Česku', ['cikrt']],
  ]);
});

test('výbor: 25 členů s profilem na psp.cz a odkazem na plénum', async () => {
  const { renderClenVyboru, plenumUrl } = await import('../src/hlasy.js');
  const vybor = data.osoby.filter(o => o.psp_url);
  assert.equal(vybor.length, 25);
  assert.equal(vybor.filter(o => /^předseda/.test(o.funkce)).length, 1);
  assert.equal(vybor.filter(o => /^místopředsed/.test(o.funkce)).length, 6);
  assert.match(plenumUrl('Jiří Mašek'), /stenozaznamy-psp\?Q=celeJmeno%3A%22Ji/);
  assert.match(renderClenVyboru(vybor[1]), /profil na psp\.cz/);
});

// ── Novinová sazba a vystoupení na plénu ───────────────────────────────────

test('stránka: každé téma má piktogram a všechny odkazy ven se otevírají v nové záložce', async () => {
  const { ikona, renderLegenda, vahaStupen, renderZaznamVyboru } = await import('../src/hlasy.js');
  for (const t of Object.values(TEMA_LABELS)) assert.ok(ikona(t.ikona).includes('<path') || ikona(t.ikona).includes('<circle') || ikona(t.ikona).includes('<rect'), t.label);
  assert.equal(new Set(Object.values(TEMA_LABELS).map(t => ikona(t.ikona))).size, Object.keys(TEMA_LABELS).length);
  assert.match(renderLegenda(), /otevře se v nové záložce/);
  assert.deepEqual([0, 1, 4, 7, 12].map(vahaStupen), [0, 1, 2, 3, 3]);
  const z = renderZaznamVyboru({ nazev: 'Seminář <x>', url: 'https://videoarchiv.psp.cz/playa.php?cast=1', datum: '2026-11-10', minut: 135, kategorie: 'Semináře' });
  assert.match(z, /2 h 15 min/);
  assert.match(z, /VIDEO: KPS/);
  assert.ok(!z.includes('<x>'));
  const html = fs.readFileSync(path.join(ROOT, 'hlasy.html'), 'utf8');
  for (const id of ['hlTop', 'hlKdo', 'hlProjevy', 'hlZaznamy', 'hlVybor', 'hlTemata', 'hlVse', 'hlasyList', 'nvLegenda']) assert.match(html, new RegExp(`id="${id}"`), id);
  const js = fs.readFileSync(path.join(ROOT, 'src', 'hlasy.js'), 'utf8');
  for (const m of js.matchAll(/<a [^>]*href=[^>]*>/g)) assert.match(m[0], /target="_blank"|NOVA_ZALOZKA|hlasy-snemovna\.html|hlasy-tema\.html|href="hlasy\.html"|bodUrl\(|tagUrl\(|osobaUrl\(|href="#texty"/, m[0]);
});

test('projevy: stránka stenoprotokolu → řečníci podle odkazu na poslance', async () => {
  const { parseStenPage, parseIndex, parseDayPage, uryvek, jeRidici, roleZOznaceni, ceskeDatum, pocetSlov, slouc } = await import('../ingest/fetchers/psp-projevy.js');
  const html = `<title>PČR, PS 2025-..., 37. schůze, část 299 (1. 12. 2026)</title><!-- ex -->
<!-- sttm -->(19.00 hodin)<!-- ettm --><br>(pokračuje David Kasal)<br><br><p align="justify">A&nbsp;ještě jedna věc.</p>
<p align="justify"><b><a href="/sqw/detail.sqw?id=6105" id="r1">Předseda PSP Tomio Okamura</a></b>: Prosím. </p>
<p align="justify"><b><a href="/sqw/detail.sqw?id=6534" id="r2">Poslanec Jiří Mašek</a></b>: Děkuji. Pane předsedo, nejsme v&nbsp;rozporu &ndash; zákon oceňuji.</p>
<p>Druhý odstavec.</p><!-- sy --><a href="/sqw/detail.sqw?id=1" id="r9">mimo</a>`;
  const p = parseStenPage(html);
  assert.equal(p.datum, '2026-12-01');
  assert.equal(p.pokracuje, 'David Kasal');
  assert.equal(p.uvod, 'A ještě jedna věc.');
  assert.deepEqual(p.projevy.map(x => [x.pspId, x.kotva, x.oznaceni]), [['6105', 'r1', 'Předseda PSP Tomio Okamura'], ['6534', 'r2', 'Poslanec Jiří Mašek']]);
  assert.equal(p.projevy[1].text, 'Děkuji. Pane předsedo, nejsme v rozporu – zákon oceňuji. Druhý odstavec.');
  assert.equal(uryvek(p.projevy[1].text), '… Pane předsedo, nejsme v rozporu – zákon oceňuji. Druhý odstavec.');
  assert.ok(uryvek('Slovo '.repeat(200)).length <= 302);
  assert.equal(jeRidici('Místopředseda PSP Jan Novák'), true);
  assert.equal(jeRidici('Poslanec Jiří Mašek'), false);
  assert.equal(roleZOznaceni('Ministr zdravotnictví ČR Adam Vojtěch', 'Adam Vojtěch'), 'Ministr zdravotnictví ČR');
  assert.equal(ceskeDatum('Úterý 1. prosince 2026'), '2026-12-01');
  assert.equal(pocetSlov('Zákon č. 48/1997 Sb.'), 5);

  const ix = parseIndex(`<a href="37-1.html">24.</a> <a href="37-5.html">1.</a><a href="37-1.html#q4">Zahájení schůze</a>
<a name="b39" id="b39"></a><b>39. Vládní návrh zákona o návykových látkách /sněmovní tisk <a href="/sqw/historie.sqw?T=321&O=10">321</a>/ &ndash; prvé čtení</b><br><a href="37-5.html#q671">Projednávání</a>`);
  assert.deepEqual(ix.dny, ['37-1.html', '37-5.html']);
  assert.equal(ix.mapa['37-1.html#q4'].bod, 'Zahájení schůze');
  assert.equal(ix.mapa['37-5.html#q671'].tisk, 321);
  const den = parseDayPage(`<title>Úterý 1. prosince 2026</title><a name="q671"></a><a href="s037299.htm#r2">Poslanec Jiří Mašek</a>`);
  assert.deepEqual(den, { datum: '2026-12-01', odkazy: [{ strana: 's037299.htm', kotva: 'r2', oznaceni: 'Poslanec Jiří Mašek', q: 'q671' }] });

  const a = { id: 'a', datum: '2026-12-01' };
  assert.deepEqual(slouc([{ id: 'stary', datum: '2026-09-01' }, { ...a, slov: 1 }], [{ ...a, slov: 2 }, { id: 'b', datum: '2026-12-02' }], '2026-12-03').map(x => [x.id, x.slov]), [['b', undefined], ['a', 2]]);
});

test('projevy: validátor a seskupení podle bodu pořadu', async () => {
  const { validateProjevy } = await import('../ingest/validate-hlasy.js');
  const { skupinyProjevu, jeZdravotniBod, kratkyBod, renderSkupinaProjevu } = await import('../src/hlasy.js');
  const clen = data.osoby.find(o => o.psp_url);
  const ok = { id: 's037299-r10', osoba: clen.id, datum: '2026-12-01', schuze: 37, bod: '39. Vládní návrh zákona o návykových látkách /sněmovní tisk 321/ – prvé čtení', tisk: 321, role: 'Poslanec', slov: 297, uryvek: 'Úryvek <b>.', url: 'https://www.psp.cz/eknih/2025ps/stenprot/037schuz/s037299.htm#r10' };
  const v = projevy => validateProjevy({ generated_at: 'x', projevy }, data);
  assert.deepEqual(v([ok]), []);
  assert.match(v([{ ...ok, osoba: data.osoby.find(o => !o.psp_url).id }]).join(), /není poslanec/);
  assert.match(v([{ ...ok, url: 'https://example.org/x#r1' }]).join(), /stenoprotokolu/);
  assert.match(v([{ ...ok, uryvek: 'x'.repeat(400) }]).join(), /uryvek/);
  assert.match(v([{ ...ok, shrnuti: 'výklad' }]).join(), /nepovolené pole 'shrnuti'/);
  assert.match(v([ok, ok]).join(), /duplicitní/);
  if (fs.existsSync(path.join(ROOT, 'data', 'hlasy-projevy.json'))) assert.deepEqual(validateProjevy(read('hlasy-projevy.json'), data), []);

  assert.equal(jeZdravotniBod(ok.bod), true);
  assert.equal(jeZdravotniBod('1. Vládní návrh zákona o státním rozpočtu'), false);
  assert.equal(kratkyBod(ok.bod), '39. Vládní návrh zákona o návykových látkách');
  const g = skupinyProjevu([{ ...ok, id: 'x', bod: 'Rozpočet', datum: '2026-12-02' }, ok, { ...ok, id: 'y', datum: '2026-11-30' }]);
  assert.deepEqual(g.map(x => [x.zdravotni, x.projevy.length, x.posledni]), [[true, 2, '2026-12-01'], [false, 1, '2026-12-02']]);
  const html = renderSkupinaProjevu(g[0], new Map(data.osoby.map(o => [o.id, o])));
  assert.ok(html.includes(clen.jmeno));
  assert.ok(!html.includes('<b>.'));
  assert.match(html, /sněmovní tisk 321/);
});

test('výbor: záznamy z videoarchivu a strojový přepis', async () => {
  const { validateZaznamy, validatePrepis } = await import('../ingest/validate-hlasy.js');
  const { jeNas, naZaznam, sloucZaznamy, ZDROJ } = await import('../ingest/fetchers/vybor-zaznamy.js');
  const { naUseky, prejmenujMluvci } = await import('../ingest/vybor-prepis.js');
  const r = { Id: '3266', Name: '12. schůze Výboru pro zdravotnictví', obdobi: '10', catname: 'Jednání výborů', ts: '2026-11-04T07:46', tp: '2026-11-04T08:35' };
  assert.equal(jeNas(r), true);
  assert.equal(jeNas({ ...r, obdobi: '9' }), false);
  assert.equal(jeNas({ ...r, Name: 'Tisková konference ministra zdravotnictví', catname: 'Tiskové konference' }), false);
  assert.equal(jeNas({ ...r, Name: 'Budoucnost nemocnic', catname: 'Seminář' }), true);
  const z = naZaznam(r, [{ Id: '5734' }]);
  assert.deepEqual([z.id, z.minut, z.url, z.vybor], [3266, 49, 'https://videoarchiv.psp.cz/playa.php?cast=5734', true]);
  assert.equal(sloucZaznamy([{ id: 3266, prepis: 'data/vybor-prepisy/3266.json' }], [z])[0].prepis, 'data/vybor-prepisy/3266.json');
  const zdroj = { nazev: ZDROJ, url: 'https://videoarchiv.psp.cz/' };
  assert.deepEqual(validateZaznamy({ zdroj, zaznamy: [z] }), []);
  assert.match(validateZaznamy({ zdroj: { nazev: 'psp' }, zaznamy: [{ ...z, url: 'https://example.org/' }] }).join(), /VIDEO: KPS.*videoarchivu/s);
  if (fs.existsSync(path.join(ROOT, 'data', 'vybor-zaznamy.json'))) assert.deepEqual(validateZaznamy(read('vybor-zaznamy.json')), []);

  const w = [
    { text: 'Dobrý', start: 0, end: 0.4, type: 'word', speaker_id: 'a' }, { text: ' ', start: 0.4, end: 0.5, type: 'spacing', speaker_id: 'a' },
    { text: 'den.', start: 0.5, end: 0.9, type: 'word', speaker_id: 'a' }, { text: 'Děkuji.', start: 1, end: 1.5, type: 'word', speaker_id: 'b' },
    { text: '(smích)', start: 2, end: 3, type: 'audio_event', speaker_id: 'b' }, { text: 'Dál.', start: 9, end: 9.5, type: 'word', speaker_id: 'b' },
  ];
  const { useky, mluvci } = prejmenujMluvci(naUseky(w));
  assert.deepEqual(useky.map(u => [u.mluvci, u.text, u.overeno]), [['mluvčí 1', 'Dobrý den.', false], ['mluvčí 2', 'Děkuji.', false], ['mluvčí 2', 'Dál.', false]]);
  assert.deepEqual(mluvci, [{ oznaceni: 'mluvčí 1', jmeno: null }, { oznaceni: 'mluvčí 2', jmeno: null }]);
  const p = { upozorneni: 'Strojový přepis, může obsahovat chyby.', zdroj, zaznam: { url: z.url }, mluvci, useky };
  assert.deepEqual(validatePrepis(p, data), []);
  assert.match(validatePrepis({ ...p, mluvci: [{ oznaceni: 'mluvčí 1', jmeno: 'Někdo Neznámý' }, mluvci[1]] }, data).join(), /není v seznamu osob/);
  assert.match(validatePrepis({ ...p, upozorneni: '' }, data).join(), /strojový přepis/);
});

test('projevy: sekce ukazuje jen posledních 14 dní, archiv v souboru je delší', async () => {
  const { projevyVOkne, PROJEVY_DNI } = await import('../src/hlasy.js');
  assert.equal(PROJEVY_DNI, 14);
  const p = d => ({ id: d, datum: d });
  const okno = projevyVOkne([p('2026-11-19'), p('2026-12-03'), p('2026-11-20'), p('2026-12-04')], '2026-12-03');
  assert.deepEqual(okno.map(x => x.datum), ['2026-12-03', '2026-11-20']);
  assert.deepEqual(projevyVOkne(undefined, '2026-12-03'), []);
});

test('přepis: limit minut ořízne i první úsek', async () => {
  const { limitUseku } = await import('../ingest/vybor-prepis.js');
  assert.deepEqual(limitUseku(600), ['-t', '600']);
  assert.deepEqual(limitUseku(12.2), ['-t', '13']);
  assert.deepEqual(limitUseku(Infinity), []);
});

test('kresby: každé téma i kategorie osoby má vlastní kresbu', async () => {
  const { KRESBY, kresba, kresbaOsoby, inicialy, kresbyDefs } = await import('../src/hlasy-kresby.js');
  const { TEMA_LABELS, KATEGORIE_LABELS } = await import('../src/hlasy.js');
  for (const t of Object.keys(TEMA_LABELS)) assert.ok(KRESBY[t], `chybí kresba tématu ${t}`);
  for (const k of Object.keys(KATEGORIE_LABELS)) assert.ok(KRESBY[kresbaOsoby({ kategorie: k })], `chybí kresba kategorie ${k}`);
  assert.equal(kresbaOsoby({ kategorie: 'stat', instituce: 'Poslanecká sněmovna Parlamentu ČR' }), 'snemovna');
  assert.equal(kresbaOsoby({ kategorie: 'stat', instituce: 'Státní ústav pro kontrolu léčiv' }), 'urad-leky');
  assert.equal(kresbaOsoby({}), 'ostatni');
  assert.match(kresba('neexistuje'), /aria-hidden="true"/);
  for (const [k, v] of Object.entries(KRESBY)) assert.doesNotMatch(v, /<image|href=|<script/i, `kresba ${k} nesmí odkazovat ven`);
  assert.match(kresbyDefs(), /id="nv-srafa"/);
  assert.equal(inicialy('Adam Vojtěch'), 'AV');
  assert.equal(inicialy('Zdenka Němečková Crkvenjaš'), 'ZC');
  assert.equal(inicialy(null), '');
});

test('portréty: seznam sedí se soubory a s osobami, bez portrétu je monogram', async () => {
  const fs = await import('node:fs');
  const { portret, nastavPortrety, recnici, renderRecnici } = await import('../src/hlasy.js');
  const man = JSON.parse(fs.readFileSync(new URL('../data/hlasy-portrety.json', import.meta.url), 'utf8'));
  const osoby = JSON.parse(fs.readFileSync(new URL('../data/hlasy.json', import.meta.url), 'utf8')).osoby;
  const ids = new Set(osoby.map(o => o.id));
  const soubory = fs.readdirSync(new URL('../assets/hlasy/portrety/', import.meta.url)).filter(f => f.endsWith('.webp')).map(f => f.replace('.webp', '')).sort();
  assert.deepEqual([...man.portrety].sort(), soubory);
  for (const id of man.portrety) assert.ok(ids.has(id), `portrét ${id} nemá osobu v hlasy.json`);
  assert.match(man.zdroj, /Poslanecké sněmovny/);

  nastavPortrety(['a']);
  assert.match(portret({ id: 'a', jmeno: 'Jan Novák' }), /<img class="nv-portret" src="assets\/hlasy\/portrety\/a\.webp" alt=""/);
  const m = portret({ id: 'b', jmeno: 'Jan Novák', kategorie: 'komora' });
  assert.match(m, /nv-monogram/);
  assert.match(m, /<b>JN<\/b>/);
  assert.doesNotMatch(portret({ id: 'c', jmeno: null }), /<b>/);

  const pr = [{ osoba: 'a', slov: 100 }, { osoba: 'b', slov: 300 }, { osoba: 'a', slov: 50 }];
  assert.deepEqual(recnici(pr), [{ osoba: 'b', slov: 300, vystoupeni: 1 }, { osoba: 'a', slov: 150, vystoupeni: 2 }]);
  const html = renderRecnici(pr, new Map([['a', { id: 'a', jmeno: 'Jan Novák' }], ['b', { id: 'b', jmeno: 'Eva Malá' }]]));
  assert.match(html, /width:100%/);
  assert.match(html, /width:50%/);
  assert.equal(renderRecnici([], new Map()), '');
  nastavPortrety([]);
});

test('psp-fotky: robots.txt, číslo poslance a adresa fotografie', async () => {
  const { zakazyRobots, jeZakazano, pspId, fotoZDetailu } = await import('../ingest/fetchers/psp-fotky.js');
  const z = zakazyRobots('User-agent: Zly\nDisallow: /\n\nUser-agent: *\nDisallow: /*.mp3$\nDisallow: /doc/\n');
  assert.equal(jeZakazano('/doc/x.pdf', z), true);
  assert.equal(jeZakazano('/a/b.mp3', z), true);
  assert.equal(jeZakazano('/eknih/cdrom/2025ps/eknih/2025ps/poslanci/i6534.jpg', z), false);
  assert.equal(pspId('https://www.psp.cz/sqw/detail.sqw?id=6534'), '6534');
  assert.equal(pspId('https://example.org'), null);
  assert.equal(fotoZDetailu('<img src="/eknih/cdrom/2025ps/eknih/2025ps/poslanci/i6534.jpg" alt="">'), 'https://www.psp.cz/eknih/cdrom/2025ps/eknih/2025ps/poslanci/i6534.jpg');
  assert.equal(fotoZDetailu('<img src="/logo.png">'), null);
});

test('Ze Sněmovny: klíč bodu, ukázka a podstránka bodu', async () => {
  const { klicBodu, bodUrl, skupinyProjevu, ukazkaProjevu, renderBodOdkaz, renderRejstrikBodu, renderBodStranka, renderProjev, UKAZKA_N } = await import('../src/hlasy.js');
  assert.equal(klicBodu(38, '7. Vládní návrh zákona /sněmovní tisk 153/'), 's38-b7');
  assert.equal(klicBodu(37, 'Zahájení schůze'), 's37-zahajeni-schuze');
  assert.equal(klicBodu(37, null), 's37-neurceno');
  assert.equal(bodUrl('s38-b7'), 'hlasy-snemovna.html?bod=s38-b7');

  // v ostrých datech má každý bod vlastní klíč, jinak by podstránka slila dva body
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy-projevy.json'), 'utf8'));
  const skupiny = skupinyProjevu(data.projevy);
  assert.equal(new Set(skupiny.map(g => g.klic)).size, skupiny.length);

  const mk = (id, osoba, bod, datum, slov) => ({ id, osoba, schuze: 1, bod, datum, slov, uryvek: 'u', url: 'https://www.psp.cz/x' });
  const pr = [
    mk('a1', 'a', '2. Zákon o silnicích', '2026-12-03', 900),
    mk('a2', 'a', '1. Zákon o zdravotních službách', '2026-12-01', 100),
    mk('a3', 'a', '1. Zákon o zdravotních službách', '2026-12-02', 100),
    mk('b1', 'b', '1. Zákon o zdravotních službách', '2026-12-01', 500),
  ];
  // zdravotnický bod napřed, každý řečník nejdřív jednou, pak doplnění
  assert.deepEqual(ukazkaProjevu(pr, 3).map(p => p.id), ['a3', 'b1', 'a2']);
  assert.equal(ukazkaProjevu(pr).length, Math.min(UKAZKA_N, pr.length));
  assert.deepEqual(ukazkaProjevu([], 3), []);

  const osoby = new Map([['a', { id: 'a', jmeno: 'Jan Novák' }], ['b', { id: 'b', jmeno: 'Eva Malá' }]]);
  assert.match(renderProjev(pr[1], osoby, true), /href="hlasy-snemovna\.html\?bod=s1-b1"/);
  assert.doesNotMatch(renderProjev(pr[1], osoby), /nv-projev-bod/);
  const sk = skupinyProjevu(pr);
  assert.match(renderBodOdkaz(sk[0]), /href="hlasy-snemovna\.html\?bod=s1-b1"/);
  const rej = renderRejstrikBodu(sk);
  assert.ok(rej.indexOf('Body o zdravotnictví') < rej.indexOf('Ostatní body'));
  const str = renderBodStranka(sk[0], osoby);
  assert.match(str, /Zákon o zdravotních službách/);
  // pořadí, jak vystoupení zazněla: starší napřed
  assert.ok(str.lastIndexOf('1. 12. 2026') < str.lastIndexOf('2. 12. 2026'));
  assert.equal((str.match(/class="nv-projev nv-karta"/g) ?? []).length, 3);

  const html = fs.readFileSync(path.join(ROOT, 'hlasy-snemovna.html'), 'utf8');
  assert.match(html, /id="nvBod"/);
  assert.match(html, /src="src\/hlasy\.js"/);
});

test('psp-fotky: poslanec mimo výbor se dohledá v seznamu podle jména', async () => {
  const { poslanciZeSeznamu, najdiPoslance } = await import('../ingest/fetchers/psp-fotky.js');
  const seznam = poslanciZeSeznamu('<a href="detail.sqw?id=6491&o=10">Vojtěch&nbsp;Adam</a> <a href="/sqw/detail.sqw?id=1">Jan Novák</a><a href="detail.sqw?id=2">Jan Novák</a>');
  assert.equal(najdiPoslance('Mgr. Adam Vojtěch', seznam), '6491');
  assert.equal(najdiPoslance('Jan Novák', seznam), null); // dva různí lidé téhož jména
  assert.equal(najdiPoslance('Nikdo Takový', seznam), null);
});

test('budovy institucí: manifest má soubor, autora předlohy a licenci; zpráva ministerstva dostane budovu', async () => {
  const { nastavBudovy, budova, renderPolozka } = await import('../src/hlasy.js');
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy-portrety.json'), 'utf8'));
  const hl = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy.json'), 'utf8'));
  const zdroje = new Set(hl.zdroje.map(z => z.id));
  const legenda = fs.readFileSync(path.join(ROOT, 'hlasy.html'), 'utf8');
  for (const b of man.budovy ?? []) {
    assert.ok(fs.existsSync(path.join(ROOT, 'assets', 'hlasy', 'kresby', `${b.id}.webp`)), b.id);
    for (const z of b.zdroje) assert.ok(zdroje.has(z), `budova ${b.id}: neznámý zdroj ${z}`);
    assert.ok(b.predloha?.autor && b.predloha?.licence && /^https:\/\//.test(b.predloha?.url ?? ''), `budova ${b.id}: chybí autor, licence nebo odkaz`);
    assert.ok(legenda.includes(b.predloha.autor) && legenda.includes(b.predloha.licence), `legenda neuvádí autora předlohy ${b.id}`);
  }
  nastavBudovy([{ id: 'ministerstvo', zdroje: ['mz'], popis: 'Budova', sirka: 720, vyska: 450 }]);
  assert.match(budova('mz'), /assets\/hlasy\/kresby\/ministerstvo\.webp/);
  assert.equal(budova('jiny'), '');
  const ctx = { zdrojeById: new Map([['mz', { id: 'mz', nazev: 'MZ' }]]), osobyById: new Map() };
  const p = { zdroj: 'mz', tema: 'legislativa', titulek: 'T', url: 'https://mzd.gov.cz/x', kdy: '2026-12-01', vaha: 1 };
  assert.match(renderPolozka(p, ctx, true), /nv-budova/);
  assert.doesNotMatch(renderPolozka({ ...p, zdroj: 'x' }, ctx, true), /nv-budova/);
  nastavBudovy([]);
});

// ── Tagy a nová sazba ──────────────────────────────────────────────────────
test('tagy: slovník je validní a každý titulek v archivu má tag ze slovníku', async () => {
  const { validateTagy } = await import('../ingest/validate-hlasy.js');
  const sl = read('hlasy-tagy.json');
  assert.deepEqual(validateTagy(sl), []);
  assert.ok(sl.tagy.length >= 80, 'tagů má být hodně, aby šly kauzy sledovat');
  const deb = read('hlasy-debaty.json');
  assert.deepEqual(validateDebaty(deb, data, sl), []);
  assert.ok(deb.polozky.every(p => p.tagy?.length >= 1));
  assert.match(validateDebaty({ generated_at: 'x', polozky: [{ ...deb.polozky[0], tagy: ['neexistuje'] }] }, data, sl).join(), /není ve slovníku/);
  assert.match(validateDebaty({ generated_at: 'x', polozky: [{ ...deb.polozky[0], tagy: [] }] }, data, sl).join(), /1 až/);
  assert.match(validateTagy({ ...sl, tagy: [...sl.tagy, { id: 'X y', nazev: 'A', druh: 'nic', vzory: ['Áno'] }] }).join(), /id musí.*druh 'nic'.*bez diakritiky/s);
});

test('tagy: vzory platí od začátku slova, $ znamená celé slovo a + všechny části', async () => {
  const { sestavSlovnik, tagyTextu, jeRutina, pocetTagu, poTydnech } = await import('../src/hlasy-tagy.js');
  const sl = sestavSlovnik(read('hlasy-tagy.json'));
  const t = x => tagyTextu(x, sl);
  assert.ok(t('Očkování na chřipku v lékárně: úřad souhlasí').includes('ockovani-v-lekarnach'));
  assert.ok(!t('Lékárny hlásí výpadek sirupu').includes('ockovani-v-lekarnach'));
  assert.ok(t('VZP zveřejnila první Zprávu o síti').includes('zprava-o-siti'));
  assert.ok(t('VZP zveřejnila první Zprávu o síti').includes('vzp'));
  assert.ok(!t('Vzpoura v nemocnici').includes('vzp'));
  assert.ok(t('Vojtěcha kárá vlastní úřad kvůli školním obědům').includes('skolni-stravovani'));
  assert.deepEqual(t('Podzimní koncert'), ['ruzne']);
  assert.deepEqual(tagyTextu('Podzimní koncert', sl, { tema: 'penize' }), ['financovani']);
  // úřední oznámení kauzu nesleduje a patří na úřední desku
  const vr = t('Vyhlášení výběrového řízení na jednodenní péči v oboru chirurgie');
  assert.ok(jeRutina(vr, sl) && !vr.includes('jednodenni-pece'));
  assert.ok(t('Jednodenní péče se rozšíří do dalších oborů').includes('jednodenni-pece'));
  assert.deepEqual(pocetTagu([{ kdy: '2026-12-01', tagy: ['a', 'b'] }, { kdy: '2026-12-03', tagy: ['a'] }]), [{ id: 'a', n: 2, posledni: '2026-12-03' }, { id: 'b', n: 1, posledni: '2026-12-01' }]);
  const ty = poTydnech(['2026-12-03', '2026-11-30', '2026-11-29', '2026-12-09'], '2026-12-03', 2);
  assert.deepEqual(ty, [{ od: '2026-11-23', n: 1 }, { od: '2026-11-30', n: 2 }]);
});

test('sběrač: zpráva obecného média o raketách nebo vzpouře není zdravotnická; archiv se přetaguje', async () => {
  const { pretaguj } = await import('../ingest/fetchers/hlasy.js');
  const { sestavSlovnik } = await import('../src/hlasy-tagy.js');
  assert.equal(jeZdravotnicke('Sestřelit, či nesestřelit? Spojenci v NATO se rozcházejí'), false);
  assert.equal(jeZdravotnicke('Návrat krále dálnic jako vzpoura proti bruselské křeči'), false);
  assert.equal(jeZdravotnicke('Sestry chtějí větší pravomoci'), true);
  assert.equal(jeZdravotnicke('VZP zveřejnila zprávu'), true);
  const sl = sestavSlovnik(read('hlasy-tagy.json'));
  const d = { zdroje: [{ id: 'o', zamereni: 'obecne' }, { id: 'z', zamereni: 'zdravotnictvi' }] };
  const P = (zdroj, titulek, extra = {}) => ({ kdy: '2026-12-01', titulek, url: `https://a.example/${encodeURIComponent(titulek)}`, zdroj, tema: 'ostatni', vaha: 9, ...extra });
  const out = pretaguj({ generated_at: 'x', polozky: [P('o', 'Rakety nad Ukrajinou'), P('o', 'Rakety a ministr', { osoby: ['m'] }), P('z', 'Pozvánka na webinář'), P('z', 'Novela zákona o úhradách')] }, d, sl).polozky;
  assert.deepEqual(out.map(p => p.titulek), ['Rakety a ministr', 'Pozvánka na webinář', 'Novela zákona o úhradách']);
  assert.equal(out[1].vaha, 0);
  assert.ok(out[1].tagy.includes('akce-a-pozvanky'));
  assert.equal(out[2].tema, 'legislativa');
  assert.ok(out[2].tagy.includes('legislativa'));
});

// Titulní strana stojí na událostech (src/hlasy-udalosti.js): titulek musí mít aspoň dva signály
// (tady „ministerstvo“ + „zákon“ = skóre 4), jinak nahoru nesmí.
const TITULKY = {
  1: 'Ministerstvo navrhlo zákon o školních obědech',
  2: 'Sněmovna schválila novelu o jídelnách',
  3: 'Vláda schválila rozpočet pojišťovny',
  4: 'Ministerstvo zrušilo vyhlášku o lázních',
  5: 'Ministr navrhl zákaz kratomu',
  6: 'Senát schválil zákon o lécích',
};
const Z = (i, kdy, tagy, zdroj = `z${i}`) => ({ kdy, titulek: TITULKY[i] ?? `Drobnost číslo ${i}`, url: `https://a.example/${i}`, zdroj, tema: 'penize', vaha: 0, tagy });

test('sazba: řídké období se doplní z delšího, hlavní zpráva zůstává z období, kauza a zdroj se neopakují', async () => {
  const m = await import('../src/hlasy.js');
  m.nastavSlovnik(read('hlasy-tagy.json'));
  const obd = [Z(1, '2026-12-13', ['skolni-stravovani']), Z(7, '2026-12-13', ['ruzne'])];
  const tyden = [...obd, Z(3, '2026-12-08', ['vzp']), Z(2, '2026-12-08', ['skolni-stravovani', 'szu']), Z(4, '2026-12-08', ['legislativa'], 'z3'), Z(5, '2026-12-08', ['zavislosti'], 'z3'), Z(8, '2026-12-09', ['ruzne'])];
  assert.deepEqual(m.rozvrhTitulni(obd).dalsi, [], 'bez zálohy zůstává prostřední sloupec prázdný');
  const r = m.rozvrhTitulni(obd, tyden);
  assert.equal(r.hlavni.url, 'https://a.example/1', 'hlavní zpráva je z vybraného období');
  assert.deepEqual(r.dalsi.map(p => p.url.slice(-1)).sort(), ['3', '4'], 'zpráva 2 opakuje kauzu hlavní zprávy, zpráva 5 by byla třetí ze zdroje z3, drobnosti nemají skóre');
  assert.equal(m.rozvrhTitulni([], tyden).hlavni.url, 'https://a.example/1', 'prázdné období: titulní strana se celá vezme ze zálohy, nejnovější napřed');
  // plný zdroj nesmí zablokovat stejnou kauzu z jiného zdroje
  const plny = [Z(3, '2026-12-13', ['vzp'], 'A'), Z(5, '2026-12-13', ['legislativa'], 'A')];
  const r2 = m.rozvrhTitulni(plny, [...plny, Z(1, '2026-12-10', ['skolni-stravovani'], 'A'), Z(2, '2026-12-10', ['skolni-stravovani'], 'B')]);
  assert.deepEqual(r2.dalsi.map(p => p.url.slice(-1)), ['5', '2'], 'zpráva 1 je třetí ze zdroje A, zpráva 2 ke stejné kauze ze zdroje B projde');
  const html = m.renderTitulni(obd, { zdrojeById: new Map(), osobyById: new Map() }, tyden);
  assert.match(html, /nv-proc/);
  assert.match(html, /rozhodnutí nebo zákon/);
});

test('sazba: titulní strana bez úřední desky a s jednou kauzou jen jednou, razítka, křivka a časová osa', async () => {
  const m = await import('../src/hlasy.js');
  m.nastavSlovnik(read('hlasy-tagy.json'));
  const d = '2026-12-03';
  const obd = [Z(1, d, ['skolni-stravovani']), Z(2, d, ['skolni-stravovani', 'szu']), Z(3, d, ['vzp']), { ...Z(4, d, ['vyberova-rizeni']) }, Z(7, d, ['szu']), Z(8, d, ['ruzne'])];
  const r = m.rozvrhTitulni(obd);
  assert.equal(r.hlavni.url, 'https://a.example/1');
  assert.deepEqual(r.dalsi.map(p => p.url), ['https://a.example/3']);
  assert.ok(!r.telegraf.some(p => p.url === 'https://a.example/4'), 'výběrové řízení na titulní stranu nepatří');
  assert.ok(r.telegraf.some(p => p.url === 'https://a.example/2'));
  const ctx = { zdrojeById: new Map(), osobyById: new Map(), zaznamByUrl: new Map([['https://a.example/1', { stav: 'overeno', verdikt: 'sedi_s_daty', tvrzeni: 'Tvrzení <x>' }]]), pocetKauz: new Map([['skolni-stravovani', 2]]) };
  const html = m.renderTitulni(obd, ctx);
  assert.match(html, /hlavní zpráva/);
  assert.match(html, /nv-razitko-sedi/);
  assert.match(html, /Tvrzení &lt;x&gt;/);
  assert.match(html, /hlasy-tema\.html\?tag=skolni-stravovani/);
  assert.match(html, /Školní stravování: 2 titulky v archivu/);
  assert.match(m.razitko({ stav: 'overeno', verdikt: 'nesedi' }), /nv-razitko-nesedi[^>]*>Nesedí s daty/);
  assert.match(m.razitko({ stav: 'tema' }), /Téma a data/);
  assert.equal(m.krivka([{ year: 2024, value: 1 }]), '');
  assert.match(m.krivka([{ year: 2022, value: 1 }, { year: 2023, value: 3 }, { year: 2024, value: 2 }]), /<polyline points="3\.0,30\.0 75\.0,4\.0 147\.0,17\.0"[\s\S]*2022–2024/);
  assert.equal(m.renderTagy(['ruzne']), '');
  assert.match(m.renderTagy(['skolni-stravovani', 'szu']), /nv-tag nv-tag-kauza[^>]*>Školní stravování<[\s\S]*>Státní zdravotní ústav</);
  const osa = m.casovaOsa([{ kdy: '2026-11-30', klic: 'a', druh: 'titulek', html: 'A' }, { kdy: '2026-12-02', klic: 'b', druh: 'text', html: 'B' }, { kdy: '2026-12-01', klic: 'c', druh: 'projev', html: 'C' }]);
  assert.deepEqual(osa.map(x => [x.nazev, x.polozky.map(p => p.klic).join('')]), [['Prosinec 2026', 'bc'], ['Listopad 2026', 'a']]);
  assert.match(m.renderOsa(osa), /data-druh="text"[\s\S]*Text s daty/);
  assert.ok(m.tagyZaznamu({ titulek: 'Očkování na chřipku v lékárně', tema: 'x' }).includes('ockovani-v-lekarnach'));
  m.nastavSlovnik({ tagy: [] });
});

test('stránka tagu: existuje, je v mapě webu a v navigaci', () => {
  const html = fs.readFileSync(path.join(ROOT, 'hlasy-tema.html'), 'utf8');
  assert.match(html, /id="nvTema"/);
  assert.match(html, /rel="canonical" href="https:\/\/www\.skorezdravotnictvi\.cz\/hlasy-tema"/);
  assert.match(fs.readFileSync(path.join(ROOT, 'scripts', 'generate-sitemap.js'), 'utf8'), /hlasy-tema\.html/);
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'page-shared.js'), 'utf8'), /'hlasy-snemovna\.html', 'hlasy-tema\.html'/);
});

test('spis tagu: ručně vybrané indikátory mají přednost, jinak se hledá podle vzorů; články jen vydané', async () => {
  const { nastavSlovnik, spisTagu, renderSpis } = await import('../src/hlasy.js');
  const sl = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy-tagy.json'), 'utf8'));
  nastavSlovnik(sl);
  const indikatory = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'indicators.json'), 'utf8')).indicators;
  const platy = sl.tagy.find(t => t.id === 'platy-zdravotniku');
  assert.ok(Array.isArray(platy.indikatory) && platy.indikatory.length);
  const s1 = spisTagu(platy, { indikatory });
  assert.deepEqual(s1.indikatory.map(i => i.id), platy.indikatory);
  assert.ok(!s1.indikatory.some(i => i.id === 'platba_z_kapsy_pct'), 'platby pacientů nejsou platy zdravotníků');
  const diab = sl.tagy.find(t => t.id === 'diabetes');
  const now = new Date('2026-12-03T12:00:00Z');
  const s2 = spisTagu(diab, {
    indikatory,
    clanky: [{ slug: 'clanek-a.html', title: 'Diabetes v datech', date: '2026-11-01', published: true }, { slug: 'clanek-b.html', title: 'Diabetes zítra', date: '2027-01-01', published: true }, { slug: 'clanek-c.html', title: 'Diabetes draft', date: '2026-10-01', published: false }],
    legislativa: [{ title_short: 'Novela o léčbě diabetu', submitter: 'MZ', veklep_status: 'v připomínkách' }, { title_short: 'Novela o odpadech' }],
    now,
  });
  assert.ok(s2.indikatory.length >= 1 && s2.indikatory.length <= 6);
  assert.deepEqual(s2.clanky.map(a => a.slug), ['clanek-a.html']);
  assert.equal(s2.legislativa.length, 1);
  const html = renderSpis(s2);
  assert.match(html, /Co k tomu měříme/);
  assert.match(html, /Vybráno strojově/);
  assert.equal(renderSpis({ indikatory: [], legislativa: [], body: [], clanky: [] }), '');
});

test('matice kdo o čem mluví: jen členové výboru, nula zůstává v řádku a text ji nevykládá jako nezájem', async () => {
  const { nastavSlovnik, maticeTemat, renderMatice } = await import('../src/hlasy.js');
  nastavSlovnik(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy-tagy.json'), 'utf8')));
  const osoby = [
    { id: 'a', jmeno: 'Anna A', funkce: 'členka Výboru pro zdravotnictví', psp_url: 'https://www.psp.cz/sqw/detail.sqw?id=1' },
    { id: 'b', jmeno: 'Boris B', funkce: 'člen Výboru pro zdravotnictví', psp_url: 'https://www.psp.cz/sqw/detail.sqw?id=2' },
    { id: 'm', jmeno: 'Ministr M', funkce: 'ministr zdravotnictví ČR' },
  ];
  const m = maticeTemat(
    [{ id: 'p1', osoba: 'a', datum: '2026-12-01', schuze: 1, bod: 'Novela o léčbě diabetu', uryvek: 'diabetes' }],
    [{ kdy: '2026-12-01', osoby: ['a', 'm'], tagy: ['diabetes', 'vyberova-rizeni'] }], osoby);
  assert.deepEqual(m.radky.map(r => r.osoba.id), ['a', 'b']);
  assert.ok(m.sloupce.includes('diabetes') && !m.sloupce.includes('vyberova-rizeni'));
  assert.equal(m.radky[0].hodnoty[m.sloupce.indexOf('diabetes')], 2);
  assert.equal(m.radky[1].soucet, 0);
  const html = renderMatice(m);
  assert.match(html, /<caption/);
  assert.match(html, /prázdné pole neznamená/);
});

test('RSS kanál tagu: platné XML, jen položky s tagem do dneška, neznámý tag 404', async () => {
  const { feedPolozky, rss, xml } = await import('../src/hlasy-feed.js');
  assert.equal(xml('a<b>&"\''), 'a&lt;b&gt;&amp;&quot;&apos;');
  const polozky = feedPolozky({ tag: 'diabetes' }, {
    titulky: [
      { kdy: '2026-12-02', titulek: 'A & B', url: 'https://x.cz/a', zdroj: 'z', tagy: ['diabetes'] },
      { kdy: '2026-12-09', titulek: 'Budoucí', url: 'https://x.cz/b', zdroj: 'z', tagy: ['diabetes'] },
      { kdy: '2026-12-01', titulek: 'Jiný', url: 'https://x.cz/c', zdroj: 'z', tagy: ['leky'] },
    ],
    projevy: [{ id: 'p', osoba: 'o', datum: '2026-12-03', bod: 'Bod', uryvek: 'Citace', url: 'https://www.psp.cz/eknih/x#r1' }],
    osobyById: new Map([['o', { jmeno: 'Jan Novák' }]]), zdrojeById: new Map([['z', { nazev: 'Zdroj' }]]),
    tagyProjevu: () => ['diabetes'], today: '2026-12-03',
  });
  assert.deepEqual(polozky.map(p => p.url), ['https://www.psp.cz/eknih/x#r1', 'https://x.cz/a']);
  const out = rss({ nazev: 'Diabetes', popis: 'p', stranka: 'https://skorezdravotnictvi.cz/hlasy-tema?tag=diabetes', self: 'https://skorezdravotnictvi.cz/api/hlasy-feed?tag=diabetes', polozky, generovano: '2026-12-03T10:00:00Z' });
  assert.match(out, /^<\?xml version="1\.0"/);
  assert.match(out, /<title>A &amp; B<\/title>/);
  assert.match(out, /Jan Novák ve Sněmovně/);
  assert.equal((out.match(/<item>/g) ?? []).length, 2);
  const { default: handler } = await import('../api/hlasy-feed.js');
  const res = () => ({ h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.c = c; return this; }, send(b) { this.b = b; return this; } });
  const ok = res(); handler({ method: 'GET', query: { tag: 'skolni-stravovani' } }, ok);
  assert.equal(ok.c, 200);
  assert.match(ok.h['Content-Type'], /rss\+xml/);
  const ne = res(); handler({ method: 'GET', query: { tag: 'neexistuje' } }, ne);
  assert.equal(ne.c, 404);
  const post = res(); handler({ method: 'POST', query: {} }, post);
  assert.equal(post.c, 405);
  assert.match(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'), /api\/hlasy-feed\.js/);
});

test('hlasování: data se ověřují sama o sebe (součty, jména, název bodu) a zmatečná hlasování vypadnou', async () => {
  const { mapaPoslancu, hlasovaniKBodum, nazevSediNaBod, cisloBodu, idOsobyZUrl } = await import('../ingest/lib/psp-hlasovani.js');
  assert.equal(cisloBodu('7. Vládní návrh zákona'), 7);
  assert.equal(cisloBodu('Zahájení schůze'), null);
  assert.equal(idOsobyZUrl('https://www.psp.cz/sqw/detail.sqw?id=6447'), '6447');
  assert.ok(nazevSediNaBod('Vl. n. z. o regulaci reklamy - 2. čtení', '7. Vládní návrh zákona, kterým se mění zákon o regulaci reklamy'));
  assert.ok(!nazevSediNaBod('Návrh zákona o myslivosti', '7. Vládní návrh zákona, kterým se mění zákon o regulaci reklamy'), 'obecná slova bod neurčí');
  const osoby = [{ id: 'a', jmeno: 'Anna Nováková', psp_url: 'https://www.psp.cz/sqw/detail.sqw?id=11' }, { id: 'b', jmeno: 'Boris Malý', psp_url: 'https://www.psp.cz/sqw/detail.sqw?id=12' }];
  const poslanec = [['501', '11', '', '', '174'], ['502', '12', '', '', '174'], ['401', '11', '', '', '173']];
  const osobyRows = [['11', '', 'Nováková', 'Anna'], ['12', '', 'Malý', 'Boris']];
  const { mapa, chyby } = mapaPoslancu(osoby, poslanec, osobyRows, 174);
  assert.deepEqual(chyby, []);
  assert.deepEqual([...mapa], [['501', 'a'], ['502', 'b']]);
  assert.match(mapaPoslancu(osoby, poslanec, [['11', '', 'Jiná', 'Anna'], ['12', '', 'Malý', 'Boris']], 174).chyby.join(), /nesedí/);
  const radek = (id, bod, pro, proti, vysl, nazev) => [String(id), '174', '38', String(id - 80000), String(bod), '03.12.2026', '10:00', String(pro), String(proti), '0', '0', '3', '2', 'N', vysl, nazev, ''];
  const hlasovaniRows = [
    radek(80001, 7, 2, 1, 'A', 'Vl. n. z. o regulaci reklamy - závěrečné hlasování'),
    radek(80002, 7, 1, 2, 'R', 'Vl. n. z. o regulaci reklamy - pozměňovací návrh'),
    radek(80003, 7, 3, 0, 'A', 'Vl. n. z. o regulaci reklamy - zpochybněné'),
    radek(80004, 7, 3, 0, 'A', 'Návrh zákona o myslivosti'),
    radek(80005, 9, 3, 0, 'A', 'Vl. n. z. o regulaci reklamy - jiný bod'),
  ];
  const jmenovite = [
    ['501', '80001', 'A'], ['502', '80001', 'B'], ['900', '80001', 'A'],
    ['501', '80002', 'N'], ['502', '80002', 'M'], ['900', '80002', 'A'], ['901', '80002', 'B'],
    ['501', '80003', 'A'], ['501', '80004', 'A'], ['501', '80005', 'A'],
  ];
  const body = [{ schuze: 38, cislo: 7, bod: '7. Vládní návrh zákona, kterým se mění zákon o regulaci reklamy' }];
  const r = hlasovaniKBodum({ body, hlasovaniRows, jmenoviteRows: jmenovite, mapa, organObdobi: 174, zmatecna: new Set(['80003']) });
  assert.deepEqual(r.chyby, []);
  assert.deepEqual(r.hlasovani.map(h => h.id), [80001, 80002]);
  assert.deepEqual(r.hlasovani[0].hlasy, { a: 'ano', b: 'ne' });
  assert.deepEqual(r.hlasovani[1].hlasy, { a: 'ne', b: 'omluven' });
  assert.equal(r.hlasovani[0].datum, '2026-12-03');
  assert.equal(r.vynechano.length, 2);
  // Posunutý sloupec nebo chybějící řádek → součet nesedí → chyba, ne tichý nesmysl.
  const spatne = hlasovaniKBodum({ body, hlasovaniRows, jmenoviteRows: jmenovite.slice(1), mapa, organObdobi: 174, zmatecna: new Set(['80003']) });
  assert.match(spatne.chyby.join(), /jmenovitě 1 pro a 1 proti, souhrn říká 2 a 1/);
  const { validateHlasovani } = await import('../ingest/validate-hlasy.js');
  const hlasy = { osoby };
  assert.deepEqual(validateHlasovani({ generated_at: 'x', hlasovani: r.hlasovani }, hlasy), []);
  assert.match(validateHlasovani({ generated_at: 'x', hlasovani: [{ ...r.hlasovani[0], verdikt: 'rozpor', hlasy: { x: 'ano', a: 'mozna' } }] }, hlasy).join(), /nepovolené pole 'verdikt'.*není poslanec.*volba 'mozna'/s);
  assert.deepEqual(validateHlasovani(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy-hlasovani.json'), 'utf8')), JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy.json'), 'utf8'))), []);
  const { hlasovaniBodu, renderHlasovaniBodu } = await import('../src/hlasy.js');
  const seznam = hlasovaniBodu(r.hlasovani, { schuze: 38, bod: body[0].bod });
  assert.equal(seznam.length, 2);
  const html = renderHlasovaniBodu(seznam, new Map(osoby.map(o => [o.id, o])));
  assert.match(html, /nehodnotíme/);
  assert.match(html, /hlasy\.sqw\?g=80001/);
  assert.match(html, /Omluveni/);
  assert.ok(html.indexOf('80002') < html.indexOf('80001'), 'nejnovější hlasování je nahoře');
  assert.equal(renderHlasovaniBodu([], new Map()), '');
  const { rozdelArchiv } = await import('../ingest/fetchers/psp-hlasovani.js');
  assert.deepEqual(rozdelArchiv(new Map([['hl2025s.unl', 1], ['hl2025h1.unl', 1], ['hl2025h2.unl', 1], ['hl2025z.unl', 1], ['hl2025v.unl', 1]])), { souhrn: 'hl2025s.unl', jmenovite: ['hl2025h1.unl', 'hl2025h2.unl'], zpochybneni: 'hl2025z.unl' });
  assert.throws(() => rozdelArchiv(new Map([['jine.unl', 1]])), /jinou stavbu/);
});

test('Týden v číslech: souhrn počítá sedm dní, věty nesou čísla a stránka je doslova obsahuje', async () => {
  const { tyden, vety, renderStranka } = await import('../scripts/build-hlasy-tyden.js');
  const tagy = { tagy: [
    { id: 'k', nazev: 'Kauza', druh: 'kauza', vzory: ['kauz'] },
    { id: 'vestnik', nazev: 'Věstník', druh: 'rutina', vzory: ['vestnik'] },
    { id: 't', nazev: 'Téma', druh: 'tema', vzory: ['tem'] },
  ] };
  const polozky = [
    { kdy: '2026-12-03', zdroj: 'a', tagy: ['k'] },
    { kdy: '2026-11-27', zdroj: 'b', tagy: ['k', 't'] },
    { kdy: '2026-11-30', zdroj: 'a', tagy: ['vestnik'] },
    { kdy: '2026-11-26', zdroj: 'c', tagy: ['k'] },   // den před oknem
    { kdy: '2026-12-04', zdroj: 'c', tagy: ['k'] },   // budoucnost
  ];
  const projevy = [
    { id: 'p1', osoba: 'x', datum: '2026-12-01', schuze: 38, bod: '7. Zákon', slov: 1200 },
    { id: 'p2', osoba: 'y', datum: '2026-12-02', schuze: 38, bod: '7. Zákon', slov: 300 },
    { id: 'p3', osoba: 'x', datum: '2026-11-20', schuze: 37, bod: '1. Jiný', slov: 999 },
  ];
  const t = tyden({ polozky, projevy, tagy }, '2026-12-03');
  assert.deepEqual([t.od, t.do, t.titulku, t.zdroju, t.deska], ['2026-11-27', '2026-12-03', 3, 2, 1]);
  assert.deepEqual(t.temata, [{ id: 'k', nazev: 'Kauza', titulku: 2 }], 'jen kauzy a nemoci, bez úřední desky a obecných témat');
  assert.deepEqual([t.plenum.vystoupeni, t.plenum.clenu, t.plenum.slov], [2, 2, 1500]);
  assert.equal(t.plenum.body[0].klic, 's38-b7');
  const v = vety(t);
  assert.match(v[0], /od 27\. 11\. do 3\. 12\. 2026 zachytil sběrač 3 titulky z 2 zdrojů/);
  assert.ok(v.some(s => /1 500 slov/.test(s)));
  const html = renderStranka([t]);
  for (const s of v) assert.ok(html.includes(s), `věta chybí na stránce: ${s}`);
  assert.match(html, /hlasy-tema\.html\?tag=k">Kauza<\/a>: 2 titulky/);

  // Commitnutá stránka odpovídá commitnutým datům (scénáře videí z ní citují).
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy-tyden.json'), 'utf8'));
  assert.equal(fs.readFileSync(path.join(ROOT, 'hlasy-tyden.html'), 'utf8'), renderStranka(data.tydny));
  assert.match(fs.readFileSync(path.join(ROOT, 'scripts', 'generate-sitemap.js'), 'utf8'), /hlasy-tyden\.html/);
});

test('sběrač: archiv projde starší stránky kanálu WordPressu, dokud nepřekročí okno', async () => {
  const { dalsiStrana } = await import('../ingest/fetchers/hlasy.js');
  assert.equal(dalsiStrana('https://a.example/feed/', 3), 'https://a.example/feed/?paged=3');
  assert.equal(dalsiStrana('https://a.example/rss', 2), null);
  const polozka = (n, den) => `<item><title>Nemocnice a zdravotnictví ${n}</title><link>https://a.example/c${n}</link><pubDate>${den}</pubDate></item>`;
  const strany = {
    'https://a.example/feed/': polozka(1, 'Wed, 02 Dec 2026 10:00:00 +0000') + polozka(9, 'Thu, 01 Jan 2026 10:00:00 +0000'),
    'https://a.example/feed/?paged=2': polozka(2, 'Mon, 02 Nov 2026 10:00:00 +0000'),
    'https://a.example/feed/?paged=3': polozka(3, 'Fri, 02 Oct 2026 10:00:00 +0000'),
    'https://a.example/feed/?paged=4': polozka(4, 'Wed, 02 Sep 2026 10:00:00 +0000'),
  };
  const calls = [];
  const fetchImpl = async url => {
    calls.push(url);
    if (url.endsWith('/robots.txt')) return { ok: false, status: 404, text: async () => '' };
    if (!strany[url]) return { ok: false, status: 404, text: async () => '' };
    return { ok: true, status: 200, text: async () => `<rss><channel>${strany[url]}</channel></rss>` };
  };
  const d = { osoby: [], zaznamy: [], zdroje: [{ id: 'a', url: 'https://a.example/feed/', rezim: 'auto', zamereni: 'zdravotnictvi' }] };
  const bez = await fetchHlasy(d, { days: 45, today: '2026-12-03', fetchImpl, delayMs: 0 });
  assert.equal(bez.kandidati.length, 1);
  calls.length = 0;
  const res = await fetchHlasy(d, { days: 45, today: '2026-12-03', fetchImpl, delayMs: 0, archiv: true });
  // Stará položka (1. 1.) mezi novými čtení neutne; stránka 3 (2. 10.) je celá starší než okno, dál se nečte.
  assert.ok(calls.includes('https://a.example/feed/?paged=3'));
  assert.ok(!calls.includes('https://a.example/feed/?paged=4'));
  assert.deepEqual(res.kandidati.map(k => k.url).sort(), ['https://a.example/c1', 'https://a.example/c2']);
  assert.match(res.zdroje[0].duvod, /z 3 stránek/);
});
