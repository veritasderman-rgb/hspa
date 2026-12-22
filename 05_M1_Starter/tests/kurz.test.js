// Kurz „Jak funguje české zdravotnictví“ (kurz.html, data/kurz.json).
// Hlídá úplnost dat (zdroje, kvízy, odkazy na zbytek webu) a čisté funkce
// rendereru (odkazy na zdroje, brána, vyhodnocení kvízu, postup).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  textSOdkazy, jeOdemceno, platnyDarek, DARKOVE_KODY, videaLekce, videoHtml, delkaVidea, vyhodnotKviz, nactiPostup, zapisPostup, pocetHotovych,
  validujKurz, VOLNE_MODULY, KLIC_POSTUP,
  jeHotovo, ocistiJmeno, nactiUcastnika, nactiCertifikaty, slucCertifikaty, modulyBezOdpovedi, teloPostupu,
  KLIC_UCASTNIK, KLIC_CERTIFIKATY, KLIC_EMAIL, cislovkyModulu,
} from '../src/kurz-engine.js';
import { ocistiJmeno as ocistiJmenoServer, cislovkyModulu as cislovkyServer } from '../api/_kurz.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cti = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const kurz = cti('data/kurz.json');
const seznam = (d, klic) => (Array.isArray(d) ? d : d[klic]);

const ref = {
  explainers: new Set(seznam(cti('data/explainers.json'), 'explainers').map(e => e.id)),
  kauzy: new Set(cti('data/kauzy.json').kauzy.map(k => k.id)),
  indikatory: new Set(cti('data/indicators.json').indicators.map(i => i.id)),
  clanky: new Set(seznam(cti('data/articles.json'), 'articles')
    // Stejně jako isArticleVisible (src/page-shared.js): skrytý je jen článek s published === false.
    .filter(a => a.published !== false && a.published !== 'False')
    .map(a => String(a.slug).replace(/\.html$/, ''))),
};

test('kurz má aspoň osm modulů a data projdou validací', () => {
  assert.ok(kurz.moduly.length >= 8, 'moduly prvního vydání z kurzu nemizí');
  assert.deepEqual(validujKurz(kurz, ref), []);
});

test('číslovky pro počet modulů: tvary pro 1 až 20, stejné v prohlížeči i na serveru', () => {
  assert.deepEqual(cislovkyModulu(8), { moduly: 'osm modulů', vsechny: 'všech osm modulů', vsech: 'všech osmi modulů', po: 'po osmém modulu', kviz: 'osmého modulu' });
  assert.deepEqual(cislovkyModulu(10), { moduly: 'deset modulů', vsechny: 'všech deset modulů', vsech: 'všech deseti modulů', po: 'po desátém modulu', kviz: 'desátého modulu' });
  assert.deepEqual(cislovkyModulu(3), { moduly: 'tři moduly', vsechny: 'všechny tři moduly', vsech: 'všech tří modulů', po: 'po třetím modulu', kviz: 'třetího modulu' });
  assert.equal(cislovkyModulu(1).vsechny, 'jeden modul');
  assert.equal(cislovkyModulu(1).po, 'po prvním modulu');
  assert.equal(cislovkyModulu(9).vsech, 'všech devíti modulů');
  assert.equal(cislovkyModulu(12).kviz, 'dvanáctého modulu');
  assert.equal(cislovkyModulu(20).po, 'po dvacátém modulu');
  for (let n = 1; n <= 20; n++) {
    assert.deepEqual(cislovkyServer(n), cislovkyModulu(n), String(n));
    assert.doesNotMatch(JSON.stringify(cislovkyModulu(n)), /undefined/);
  }
  for (const n of [0, 21, 2.5]) assert.throws(() => cislovkyModulu(n), RangeError);
});

test('počet modulů není v textech kurzu napevno', () => {
  for (const f of ['src/kurz.js', 'kurz.html', 'api/kurz-postup.js', 'api/kurz-pripominky.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /\b(osm|osmi|osmého|osmém)\s+modul/i, f);
  }
});

test('kurz má datum aktualizace', () => {
  assert.match(kurz.aktualizovano, /^\d{4}-\d{2}-\d{2}$/);
});

test('ve veřejných datech nejsou interní poznámky', () => {
  for (const m of kurz.moduly) {
    assert.equal(m.nejistoty, undefined, `${m.id}: pole nejistoty patří do docs, ne na web`);
    const text = JSON.stringify(m);
    assert.doesNotMatch(text, /Chybějící údaj|DOPLNIT|TODO/, `${m.id}: v textu zůstala redakční značka`);
  }
});

test('odkazované články existují jako soubory', () => {
  for (const m of kurz.moduly) {
    for (const slug of m.navazujici?.clanky || []) {
      assert.ok(fs.existsSync(path.join(ROOT, `${slug}.html`)), `${m.id}: chybí ${slug}.html`);
    }
  }
});

test('textSOdkazy převede [n] na odkaz jen u existujícího zdroje a escapuje HTML', () => {
  const html = textSOdkazy('Výdaje <b>rostou</b> [1], viz také [9].', 'penize', [1, 2]);
  assert.match(html, /&lt;b&gt;rostou&lt;\/b&gt;/);
  assert.match(html, /href="#penize-zdroj-1"/);
  assert.match(html, /\[9\]/);
  assert.doesNotMatch(html, /zdroj-9/);
  assert.match(textSOdkazy('Data [1, 2].', 'x', [1, 2]), /zdroj-1.*zdroj-2/);
});

test('brána: volné moduly jsou přístupné vždy, ostatní až po odemčení', () => {
  assert.equal(jeOdemceno(0, false), true);
  assert.equal(jeOdemceno(VOLNE_MODULY, false), false);
  assert.equal(jeOdemceno(VOLNE_MODULY, true), true);
  assert.equal(jeOdemceno(7, undefined), false);
});

test('vyhodnocení kvízu počítá správné a nezodpovězené odpovědi', () => {
  const kviz = [{ spravne: 0 }, { spravne: 2 }, { spravne: 1 }];
  assert.deepEqual(
    { ...vyhodnotKviz(kviz, [0, 1, null]), detail: undefined },
    { spravne: 1, celkem: 3, nezodpovezeno: 1, detail: undefined },
  );
});

test('postup přežije poškozené nebo chybějící úložiště', () => {
  assert.deepEqual(nactiPostup(null), {});
  assert.deepEqual(nactiPostup({ getItem: () => '{nejde' }), {});
  assert.deepEqual(nactiPostup({ getItem: () => { throw new Error('zakázáno'); } }), {});
  const ulozene = { getItem: k => (k === KLIC_POSTUP ? '{"penize":{"kviz":5}}' : null) };
  assert.deepEqual(nactiPostup(ulozene), { penize: { kviz: 5 } });
});

test('hotový modul = kvíz aspoň na 80 %', () => {
  const moduly = [{ id: 'a', kviz: [1, 2, 3, 4, 5] }, { id: 'b', kviz: [1, 2, 3, 4, 5] }];
  let p = zapisPostup({}, 'a', { kviz: 4 });
  p = zapisPostup(p, 'b', { kviz: 3 });
  assert.equal(pocetHotovych(p, moduly), 1);
});

test('stránka kurzu je v navigaci a v sitemapě', () => {
  const shared = fs.readFileSync(path.join(ROOT, 'src/page-shared.js'), 'utf8');
  assert.match(shared, /href: 'kurz\.html'/);
  const sitemap = fs.readFileSync(path.join(ROOT, 'scripts/generate-sitemap.js'), 'utf8');
  assert.match(sitemap, /\/kurz\.html/);
});

test('dárkový kód: platí jen kódy ze seznamu, bez ohledu na velikost písmen', () => {
  assert.ok(DARKOVE_KODY.length >= 1);
  assert.equal(platnyDarek(DARKOVE_KODY[0]), true);
  assert.equal(platnyDarek(` ${DARKOVE_KODY[0].toUpperCase()} `), true);
  assert.equal(platnyDarek('neco-jineho'), false);
  assert.equal(platnyDarek(''), false);
  assert.equal(platnyDarek(null), false);
});

test('videa k lekci: jen videa modulu a lekce s https adresou, v pořadí id', () => {
  const m = { videa: [
    { id: 'penize-L1-b', modul: 'penize', lekce: 1, url: 'https://x/b.mp4', nazev: 'B', delka_s: 67 },
    { id: 'penize-L1-a', modul: 'penize', lekce: 1, url: 'https://x/a.mp4', nazev: 'A <b>', delka_s: 59, prepis: ['První věta.'] },
    { id: 'penize-L2-a', modul: 'penize', lekce: 2, url: 'https://x/c.mp4', nazev: 'C' },
    { id: 'uhrady-L1-a', modul: 'uhrady', lekce: 1, url: 'javascript:alert(1)', nazev: 'D' },
  ] };
  assert.deepEqual(videaLekce(m, 'penize', 1).map(v => v.id), ['penize-L1-a', 'penize-L1-b']);
  assert.equal(videaLekce(m, 'uhrady', 1).length, 0);
  assert.equal(videaLekce(null, 'penize', 1).length, 0);
  assert.equal(delkaVidea(67), '1:07');
  const html = videoHtml(m.videa[1]);
  assert.ok(html.includes('preload="none"') && html.includes('A &lt;b&gt;') && html.includes('Přepis komentáře'));
});

test('data/kurz-videa.json: každé video patří k existující lekci a má https adresu', () => {
  const man = cti('data/kurz-videa.json');
  const kurz = cti('data/kurz.json');
  for (const v of man.videa) {
    const mod = kurz.moduly.find(x => x.id === v.modul);
    assert.ok(mod, `${v.id}: neznámý modul`);
    assert.ok(v.lekce >= 1 && v.lekce <= mod.lekce.length, `${v.id}: lekce mimo rozsah`);
    assert.ok(/^https:\/\//.test(v.url), `${v.id}: adresa videa`);
  }
});


/* ---------- Certifikáty: čisté funkce prohlížeče ---------- */

const pamet = (data = {}) => ({ getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } });

test('certifikát: klíče úložiště jsou oddělené', () => {
  assert.equal(new Set([KLIC_POSTUP, KLIC_UCASTNIK, KLIC_CERTIFIKATY, KLIC_EMAIL]).size, 4);
});

test('certifikát: jméno validuje prohlížeč stejně jako server', () => {
  for (const j of ['Jana Nováková', '  Jana   N ', 'J', '<b>x</b>', 'x'.repeat(81), '1234', 'Žofie Šťastná-Příhodová Němečková']) {
    assert.equal(ocistiJmeno(j), ocistiJmenoServer(j), j);
  }
});

test('certifikát: účastník a odkazy z úložiště', () => {
  assert.equal(nactiUcastnika(pamet()), null);
  assert.equal(nactiUcastnika(pamet({ [KLIC_UCASTNIK]: '{"jmeno":"J","email":"a@b.cz"}' })), null);
  assert.deepEqual(nactiUcastnika(pamet({ [KLIC_UCASTNIK]: '{"jmeno":"Jana Nová","email":"a@b.cz"}' })), { jmeno: 'Jana Nová', email: 'a@b.cz' });
  assert.equal(nactiUcastnika({ getItem() { throw new Error('zakázáno'); } }), null);
  assert.deepEqual(nactiCertifikaty(pamet({ [KLIC_CERTIFIKATY]: 'rozbité' })), { moduly: {}, kurz: null });
  const url = 'https://skorezdravotnictvi.cz/api/kurz-certifikat?t=abc.0123';
  const c = slucCertifikaty({ moduly: { penize: url }, kurz: null }, {
    certifikaty: { uhrady: url, zle: 'https://jinde.example/x', xss: 'javascript:alert(1)' },
    certifikat_kurz: url,
  });
  assert.deepEqual(Object.keys(c.moduly), ['penize', 'uhrady']);
  assert.equal(c.kurz, url);
});

test('certifikát: tělo požadavku nese hlavní modul a ostatní hotové s odpověďmi', () => {
  const moduly = kurz.moduly;
  const postup = {
    penize: { kviz: 5, odpovedi: [0, 1, 2, 3, 0] },
    uhrady: { kviz: 4 },
    'leky-technologie': { kviz: 2, odpovedi: [0, 0, 0, 0, 0] },
    'kdo-rozhoduje': { kviz: 4, odpovedi: [1, 1, 1, 1, 1] },
  };
  assert.ok(jeHotovo(postup, moduly[0]));
  assert.ok(!jeHotovo(postup, moduly[2]));
  assert.deepEqual(modulyBezOdpovedi(postup, moduly), ['uhrady']);
  const t = teloPostupu({ ucastnik: { jmeno: 'Jana Nová', email: 'a@b.cz' }, modulId: 'kdo-rozhoduje', postup, moduly });
  assert.equal(t.modul, 'kdo-rozhoduje');
  assert.deepEqual(t.odpovedi, [1, 1, 1, 1, 1]);
  assert.deepEqual(t.dalsi.map(d => d.modul), ['penize']);
  assert.equal(t.souhlas, true);
  assert.equal(t.web, '');
});

/* ---------- Kroky modulu, přehrávač a mapy ---------- */

test('kroky modulu: přehled, lekce s videi, souvislosti a kvíz', async () => {
  const { krokyModulu, platnyKrok, zapisKrok, nactiKroky, KLIC_KROKY } = await import('../src/kurz-engine.js');
  const kurz = cti('data/kurz.json');
  const videa = cti('data/kurz-videa.json');
  for (const m of kurz.moduly) {
    const kroky = krokyModulu(m, videa);
    assert.equal(kroky.length, m.lekce.length + 3, m.id);
    assert.equal(kroky[0].id, 'prehled');
    assert.equal(kroky.at(-1).id, 'kviz');
    assert.equal(new Set(kroky.map(k => k.id)).size, kroky.length);
    // Moduly prvního vydání mají video u každé lekce; novější modul smí být zatím bez videí,
    // pak ale nesmí mít videa jen u některých lekcí a popis lekce říká aspoň délku čtení.
    const sVideem = kroky.filter(x => x.typ === 'lekce' && x.videa.length).length;
    if (m.cislo <= 8) assert.equal(sVideem, m.lekce.length, `${m.id}: video u každé lekce`);
    else assert.ok(sVideem === 0 || sVideem === m.lekce.length, `${m.id}: videa buď u všech lekcí, nebo u žádné`);
    for (const k of kroky.filter(x => x.typ === 'lekce')) assert.ok(/min/.test(k.popis), `${m.id} ${k.id}`);
  }
  const kroky = krokyModulu(kurz.moduly[0], null);
  assert.equal(platnyKrok(kroky, 'l2'), 'l2');
  assert.equal(platnyKrok(kroky, 'nesmysl'), 'prehled');
  assert.equal(platnyKrok(kroky, null), 'prehled');
  let stav = zapisKrok({}, 'penize', 'l1');
  stav = zapisKrok(stav, 'penize', 'l2');
  stav = zapisKrok(stav, 'penize', 'l1');
  assert.deepEqual(stav.penize, { krok: 'l1', videne: ['l1', 'l2'] });
  // Přehled pozici nepřepíše: „Pokračovat“ vydrží i po návratu na vstupní stránku modulu.
  stav = zapisKrok(stav, 'penize', 'prehled');
  assert.deepEqual(stav.penize, { krok: 'l1', videne: ['l1', 'l2', 'prehled'] });
  assert.equal(zapisKrok({}, 'uhrady', 'prehled').uhrady.krok, 'prehled');
  const uloziste = { getItem: k => (k === KLIC_KROKY ? JSON.stringify(stav) : null) };
  assert.deepEqual(nactiKroky(uloziste), stav);
  assert.deepEqual(nactiKroky({ getItem: () => '{rozbité' }), {});
  assert.deepEqual(nactiKroky({ getItem: () => '[1]' }), {});
  assert.deepEqual(nactiKroky(null), {});
});

test('přehrávač lekce: jedno okno, seznam jen u víc videí, text je escapovaný', async () => {
  const { prehravacHtml } = await import('../src/kurz-engine.js');
  const v = [
    { id: 'a', url: 'https://x/a.mp4', poster: 'https://x/a.png', nazev: 'A <b>', delka_s: 59, prepis: ['První <věta>.'] },
    { id: 'b', url: 'https://x/b.mp4', nazev: 'B', delka_s: 67 },
  ];
  assert.equal(prehravacHtml([]), '');
  const jedno = prehravacHtml([v[0]]);
  assert.equal((jedno.match(/<video /g) || []).length, 1);
  assert.ok(!jedno.includes('kur-playlist'));
  assert.ok(jedno.includes('preload="none"') && jedno.includes('A &lt;b&gt;') && jedno.includes('První &lt;věta&gt;.'));
  const dve = prehravacHtml(v);
  assert.equal((dve.match(/<video /g) || []).length, 1);
  assert.equal((dve.match(/data-video="/g) || []).length, 2);
  assert.ok(dve.includes('1:07'));
});

test('data/kurz-mapy.json: každý modul má mapu a každý uzel doslovnou oporu v textu lekce', async () => {
  const { validujMapu } = await import('../src/kurz-engine.js');
  const kurz = cti('data/kurz.json');
  const mapy = cti('data/kurz-mapy.json');
  assert.deepEqual(Object.keys(mapy.moduly).sort(), kurz.moduly.map(m => m.id).sort());
  for (const m of kurz.moduly) assert.deepEqual(validujMapu(mapy.moduly[m.id], m), [], m.id);
});

test('validujMapu: chytí citaci mimo text, číslo bez opory a lekci bez uzlu', async () => {
  const { validujMapu } = await import('../src/kurz-engine.js');
  const kurz = cti('data/kurz.json');
  const m = kurz.moduly[0];
  const dobra = cti('data/kurz-mapy.json').moduly[m.id];
  const kopie = () => JSON.parse(JSON.stringify(dobra));
  const prvni = Object.keys(dobra.uzly)[0];
  let x = kopie(); x.uzly[prvni].citace = 'tahle věta v textu lekce určitě nikde není';
  assert.ok(validujMapu(x, m).some(c => c.includes('citace není doslova')));
  x = kopie(); x.uzly[prvni].hodnota = '999 %';
  assert.ok(validujMapu(x, m).some(c => c.includes('číslo 999')));
  x = kopie(); for (const u of Object.values(x.uzly)) if (u.lekce === 2) u.lekce = 1;
  assert.ok(validujMapu(x, m).some(c => c.includes('lekce 2 nemá')));
  x = kopie(); x.hrany.push({ z: prvni, do: 'neexistuje' });
  assert.ok(validujMapu(x, m).some(c => c.includes('neznámý nebo stejný uzel')));
});

test('mapa: HTML má prvek na každý uzel, zvýrazní lekci a escapuje text', async () => {
  const { mapaHtml } = await import('../src/kurz-mapa.js');
  const mapa = {
    titul: 'T <i>', popis: 'P', radky: [{ stitek: 'Řádek', uzly: ['a', 'b'] }], hrany: [{ z: 'a', do: 'b' }],
    uzly: { a: { nazev: 'A <b>', skupina: 1, znacka: 'Lekce 1', popis: 'x' }, b: { nazev: 'B', skupina: 2, hodnota: '5 %', popis: 'y' } },
  };
  const html = mapaHtml(mapa, { zvyraznit: 2 });
  assert.equal((html.match(/data-uzel="/g) || []).length, 2);
  assert.equal((html.match(/kur-mapa-uzel--tady/g) || []).length, 1);
  assert.ok(html.includes('A &lt;b&gt;') && html.includes('T &lt;i&gt;') && !html.includes('<b>'));
});

test('mapa: klepnutí na prvek otevře jeho lekci v nové záložce, prvek čtené lekce zůstává tlačítkem', async () => {
  const { mapaHtml } = await import('../src/kurz-mapa.js');
  const cil = n => ({ href: `kurz.html?m=x&k=l${n}`, krok: `l${n}`, text: `Otevřít lekci ${n}` });
  const mapa = { titul: 'T', radky: [{ uzly: ['a', 'b'] }], hrany: [], uzly: { a: { nazev: 'A', skupina: 1, popis: 'x', cil: cil(1) }, b: { nazev: 'B', skupina: 2, popis: 'y', cil: cil(2) } } };
  const html = mapaHtml(mapa, { zvyraznit: 2 });
  assert.match(html, /<a href="kurz\.html\?m=x&amp;k=l1" target="_blank" rel="noopener"[^>]*data-uzel="a"/);
  assert.match(html, /<button type="button" aria-pressed="false"[^>]*data-uzel="b"/);
  assert.equal((mapaHtml(mapa).match(/target="_blank"/g) || []).length, 2);
});

/* ---------- Obrázky v textu lekcí ---------- */

// Jeden platný vzorek od každého typu (bez čísel, aby prošel proti kterékoli lekci).
const VZORKY_OBRAZKU = {
  sloupce: { bars: [{ label: 'První <b>', value: 3, text: 'tři', hi: true, inner: { label: 'uvnitř', value: 1, text: 'jedna' } }, { label: 'Druhý', value: 2, text: 'dva', mute: true }], note: 'Poznámka' },
  rozpad: { total: { label: 'Celek', text: 'vše', value: 10 }, parts: [{ label: 'Část <i>', value: 4, text: 'čtyři', hi: true }, { label: 'Jiná', value: 2, text: 'dvě' }] },
  tok: { nodes: [{ id: 'a', label: 'A <b>', sub: 'pod', col: 0, row: 0 }, { id: 'b', label: 'B', col: 1, row: 0, hi: true }], edges: [{ from: 'a', to: 'b', label: 'platí' }] },
  organigram: { nodes: [{ id: 'r', label: 'Kořen <b>' }, { id: 'd', label: 'Dítě', parent: 'r', icon: 'urad', s: 2 }, { id: 'v', label: 'Vnouče', parent: 'd' }], edges: [{ from: 'v', to: 'r', label: 'radí' }] },
  cesta: { token: { label: 'hlášení' }, stops: [{ label: 'Lékař <b>', sub: 'hlásí' }, { label: 'Hygiena', hi: true }, { label: 'Laboratoř' }] },
  osa: { points: [{ date: 'jaro', label: 'Začátek <b>' }, { date: 'léto', label: 'Konec', hi: true }] },
  stupne: { variant: 'skala', steps: [{ tag: 'A', label: 'Nejlepší <b>' }, { tag: 'B', label: 'Střed', hi: true }, { tag: 'C', label: 'Nejhorší', sub: 'pod' }] },
  vypocet: { lines: [{ text: 'a × b <c>', note: 'pozn.' }, { text: '= výsledek', result: true }] },
  karty: { cards: [{ title: 'Karta <b>', value: 'hodně', text: 'text' }, { text: 'jen text', hi: true }] },
  tabulka: { head: ['', 'Sloupec <b>'], rows: [['Řádek', 'buňka <i>'], ['Druhý', 'jiná']] },
  cislo: { value: 'mnoho <b>', label: 'popis čísla', items: ['štítek'] },
};
const obrazekVzorek = typ => ({ lekce: 1, po_odstavci: 0, typ, titulek: `Zkušební obrázek <${typ}>`, zdroj: 'Zdroj & spol.', data: JSON.parse(JSON.stringify(VZORKY_OBRAZKU[typ])) });

test('data/kurz-grafiky.json: obrázky všech modulů projdou kontrolou proti textu lekcí', async () => {
  const { validujGrafiky, TYPY_OBRAZKU } = await import('../src/kurz-engine.js');
  const kurz = cti('data/kurz.json');
  const grafiky = cti('data/kurz-grafiky.json');
  const idModulu = kurz.moduly.map(m => m.id);
  for (const id of Object.keys(grafiky.moduly)) assert.ok(idModulu.includes(id), `neznámý modul ${id}`);
  const videne = new Set();
  for (const m of kurz.moduly) {
    const obrazky = grafiky.moduly[m.id] || [];
    assert.deepEqual(validujGrafiky(obrazky, m), [], m.id);
    obrazky.forEach(o => videne.add(o.typ));
  }
  assert.ok(Object.values(grafiky.moduly).flat().length >= 20, 'obrázků je podezřele málo');
  for (const t of videne) assert.ok(TYPY_OBRAZKU.includes(t));
});

test('validujGrafiky: chytí číslo mimo text, neznámý typ, špatný odstavec, špatný tvar dat a dva obrázky na jednom místě', async () => {
  const { validujGrafiky, TYPY_OBRAZKU } = await import('../src/kurz-engine.js');
  const m = cti('data/kurz.json').moduly[0];
  for (const typ of TYPY_OBRAZKU) assert.deepEqual(validujGrafiky([obrazekVzorek(typ)], m), [], typ);
  let o = obrazekVzorek('sloupce'); o.data.bars[0].text = '987654 Kč';
  assert.ok(validujGrafiky([o], m).some(c => c.includes('číslo 987654 není v textu lekce 1')));
  o = obrazekVzorek('sloupce'); o.titulek = 'Titulek s číslem 987654';
  assert.ok(validujGrafiky([o], m).some(c => c.includes('číslo 987654')));
  o = obrazekVzorek('sloupce'); o.data.bars[0].value = 987654;
  assert.deepEqual(validujGrafiky([o], m), [], 'value je jen délka pruhu, nekontroluje se proti textu');
  o = obrazekVzorek('sloupce'); o.typ = 'kolac';
  assert.ok(validujGrafiky([o], m).some(c => c.includes('neznámý typ kolac')));
  o = obrazekVzorek('osa'); o.po_odstavci = m.lekce[0].odstavce.length;
  assert.ok(validujGrafiky([o], m).some(c => c.includes('po_odstavci mimo rozsah')));
  o = obrazekVzorek('osa'); o.lekce = 99;
  assert.ok(validujGrafiky([o], m).some(c => c.includes('lekce neexistuje')));
  o = obrazekVzorek('osa'); o.titulek = 'Krátký';
  assert.ok(validujGrafiky([o], m).some(c => c.includes('titulek 8 až 90')));
  o = obrazekVzorek('osa'); delete o.zdroj;
  assert.ok(validujGrafiky([o], m).some(c => c.includes('chybí zdroj')));
  o = obrazekVzorek('sloupce'); delete o.data.bars[1].value;
  assert.ok(validujGrafiky([o], m).some(c => c.includes('číselnou hodnotu')));
  o = obrazekVzorek('rozpad'); o.data.parts[0].value = 9;
  assert.ok(validujGrafiky([o], m).some(c => c.includes('nad celek')));
  o = obrazekVzorek('tok'); o.data.edges.push({ from: 'a', to: 'zzz' });
  assert.ok(validujGrafiky([o], m).some(c => c.includes('neznámého')));
  o = obrazekVzorek('organigram'); o.data.nodes[1].parent = 'nikdo';
  assert.ok(validujGrafiky([o], m).some(c => c.includes('neznámého rodiče')));
  o = obrazekVzorek('cesta'); o.data.stops.length = 2;
  assert.ok(validujGrafiky([o], m).some(c => c.includes('3 až 5 stanovišť')));
  o = obrazekVzorek('stupne'); o.data.variant = 'kopec';
  assert.ok(validujGrafiky([o], m).some(c => c.includes('variant')));
  o = obrazekVzorek('vypocet'); delete o.data.lines[1].result;
  assert.ok(validujGrafiky([o], m).some(c => c.includes('result: true')));
  o = obrazekVzorek('tabulka'); o.data.rows[1].push('navíc');
  assert.ok(validujGrafiky([o], m).some(c => c.includes('jiný počet buněk')));
  o = obrazekVzorek('cislo'); delete o.data.value;
  assert.ok(validujGrafiky([o], m).some(c => c.includes('chybí value')));
  o = obrazekVzorek('karty'); o.data.cards[0].text = 'MUDr. Novák to řekl';
  assert.ok(validujGrafiky([o], m).some(c => c.includes('jméno osoby')));
  assert.ok(validujGrafiky([obrazekVzorek('osa'), obrazekVzorek('karty')], m).some(c => c.includes('dva obrázky za stejným odstavcem')));
  const ctyri = ['osa', 'karty', 'cislo', 'cesta'].map((t, i) => ({ ...obrazekVzorek(t), po_odstavci: i }));
  if (m.lekce[0].odstavce.length >= 4) assert.ok(validujGrafiky(ctyri, m).some(c => c.includes('víc než 3 obrázky')));
});

test('svislá cesta se štítky a tabulka složená na telefonu do karet: kontrola dat i vykreslení', async () => {
  const { validujGrafiky } = await import('../src/kurz-engine.js');
  const { grafikaHtml } = await import('../src/kurz-grafika.js');
  const m = cti('data/kurz.json').moduly[0];
  const stop = i => ({ label: `Krok ${'abcdefgh'[i]}`, sub: 'popis' });
  let o = obrazekVzorek('cesta');
  o.data = { stops: Array.from({ length: 7 }, (_, i) => stop(i)) };
  assert.ok(validujGrafiky([o], m).some(c => c.includes('3 až 5 stanovišť')), 'bez svisle nejvýš 5');
  o.data.svisle = true; o.data.stops[2].znacka = 'Tady se <b>ozvěte</b>'; o.data.note = 'Poznámka';
  assert.deepEqual(validujGrafiky([o], m), []);
  const html = grafikaHtml(o);
  assert.ok(html.includes('kur-graf-cesta--svisle') && html.includes('kur-graf-stan-znacka">Tady se &lt;b&gt;ozvěte') && html.includes('kur-graf-pozn'));
  o.data.stops.push(stop(7));
  assert.ok(validujGrafiky([o], m).some(c => c.includes('3 až 7 stanovišť')));
  o.data.stops.length = 3; delete o.data.svisle;
  assert.ok(validujGrafiky([o], m).some(c => c.includes('jen u svislé cesty')));
  o = obrazekVzorek('cesta'); o.data = { svisle: true, stops: [stop(0), stop(1), { label: 'Konec', znacka: 'za 987654 dnů' }] };
  assert.ok(validujGrafiky([o], m).some(c => c.includes('číslo 987654')), 'i číslo ve štítku musí být v textu');

  const t = obrazekVzorek('tabulka');
  t.data = { mobil: 'karty', head: ['Kdo', 'Co <smí>'], rows: [['Úřad', 'rozhodne']] };
  assert.deepEqual(validujGrafiky([t], m), []);
  const tab = grafikaHtml(t);
  assert.ok(tab.includes('kur-graf-tabulka--karty') && tab.includes('role="table"') && tab.includes('role="rowheader"') && tab.includes('aria-hidden="true">Co &lt;smí&gt;</span>rozhodne'));
  delete t.data.head;
  assert.ok(validujGrafiky([t], m).some(c => c.includes('potřebuje head')));
  assert.ok(!grafikaHtml(obrazekVzorek('tabulka')).includes('role='), 'běžná tabulka se nemění');
});

test('grafikaHtml: figure s titulkem a zdrojem pro každý typ, text escapovaný, údaje i jako text', async () => {
  const { grafikaHtml, grafikyLekce, TYPY_GRAFIKY, urovneOrganigramu } = await import('../src/kurz-grafika.js');
  const { TYPY_OBRAZKU } = await import('../src/kurz-engine.js');
  assert.deepEqual([...TYPY_GRAFIKY].sort(), [...TYPY_OBRAZKU].sort());
  for (const typ of TYPY_OBRAZKU) {
    const html = grafikaHtml(obrazekVzorek(typ));
    assert.ok(html.startsWith(`<figure class="kur-graf kur-graf--${typ}"`), typ);
    assert.equal((html.match(/<figcaption/g) || []).length, 1, typ);
    assert.ok(html.includes(`Zkušební obrázek &lt;${typ}&gt;`) && html.includes('Zdroj: Zdroj &amp; spol.'), typ);
    assert.ok(!/<(b|i|c)>/.test(html), `${typ}: neescapovaný text z dat`);
    assert.ok(!html.includes('<canvas') && !html.includes('<script'), typ);
    assert.ok(!html.includes('undefined') && !html.includes('NaN'), typ);
  }
  const sl = grafikaHtml(obrazekVzorek('sloupce'));
  assert.ok(sl.includes('width:100%') && sl.includes('width:66.67%') && sl.includes('width:33.33%'), 'délky pruhů podle value');
  assert.ok(sl.includes('kur-graf-sloupec--hi') && sl.includes('kur-graf-sloupec--mute') && sl.includes('z toho uvnitř'));
  const ro = grafikaHtml(obrazekVzorek('rozpad'));
  assert.ok(ro.includes('width:40%') && ro.includes('kur-graf-dil--zbytek') && !ro.includes('bez údaje v textu') && ro.includes('>ostatní</span>'), 'zbytek bez popisku je „ostatní“');
  const roZ = obrazekVzorek('rozpad'); roZ.data.zbytek = 'nezmiňují <ho>';
  assert.ok(grafikaHtml(roZ).includes('nezmiňují &lt;ho&gt;'), 'popisek nepojmenované části z dat');
  const schody = obrazekVzorek('stupne'); schody.data.variant = 'schody';
  assert.ok(grafikaHtml(schody).includes('Čtěte zdola nahoru') && !grafikaHtml(obrazekVzorek('stupne')).includes('Čtěte zdola'));
  assert.match(fs.readFileSync(path.join(ROOT, 'src/kurz.css'), 'utf8'), /\.kur-graf-stupne--schody \{[^}]*column-reverse/, 'nejnižší stupeň schodů je dole');
  const tab = grafikaHtml(obrazekVzorek('tabulka'));
  assert.ok(tab.includes('<th scope="col">') && tab.includes('<th scope="row">') && tab.includes('<caption'));
  const org = grafikaHtml(obrazekVzorek('organigram'));
  assert.equal((org.match(/data-guzel="/g) || []).length, 3);
  assert.equal((org.match(/class="kur-graf-radek/g) || []).length, 3, 'tři úrovně = tři řádky');
  assert.ok(org.includes('Vnouče → Kořen &lt;b&gt; (radí)'), 'vazby i jako text pro čtečky');
  assert.ok(!org.includes('urad'), 'piktogram icon se na webu nekreslí');
  assert.deepEqual([...urovneOrganigramu(VZORKY_OBRAZKU.organigram.nodes).values()], [0, 1, 2]);
  const tk = grafikaHtml(obrazekVzorek('tok'));
  assert.ok(tk.includes('A &lt;b&gt; → B (platí)') && tk.includes('aria-hidden="true"'));
  assert.ok(grafikaHtml(obrazekVzorek('stupne')).includes('kur-graf-skala-pole--hi'));
  assert.equal(grafikaHtml({ typ: 'kolac', titulek: 'x', data: {} }), '');
  assert.equal(grafikaHtml({ typ: 'sloupce', titulek: 'x' }), '');
  assert.equal(grafikaHtml(null), '');
  const podle = grafikyLekce([{ lekce: 1, po_odstavci: 2 }, { lekce: 2, po_odstavci: 0 }, { lekce: 1, po_odstavci: 0 }], 1);
  assert.deepEqual([...podle.keys()].sort(), [0, 2]);
  assert.equal(grafikyLekce(undefined, 1).size, 0);
});

test('mapa kurzu: každý modul právě jednou, hrany jen mezi sousedy a s popiskem', async () => {
  const { MAPA_KURZU, validujMapuKurzu } = await import('../src/kurz-engine.js');
  assert.deepEqual(validujMapuKurzu(MAPA_KURZU, kurz.moduly), []);
  assert.ok(MAPA_KURZU.hrany.every(h => h.length === 3), 'každá hrana má popisek');
  assert.ok(validujMapuKurzu({ ...MAPA_KURZU, hrany: [['penize', 'stret-zajmu', 'daleko']] }, kurz.moduly).some(c => c.includes('sousedními')));
  assert.ok(validujMapuKurzu(MAPA_KURZU, [...kurz.moduly, { id: 'novy-modul' }]).some(c => c.includes('novy-modul')));
});

/* ---------- Výzvy „Vyzkoušejte si“ ---------- */

test('data/kurz-nastroje.json: cíle existují, nejsou pod heslem a výzvy mají jednotný tvar', async () => {
  const { validujNastroje, jePodHeslem, nastrojeLekce } = await import('../src/kurz-engine.js');
  const nastroje = cti('data/kurz-nastroje.json');
  const stranky = new Set(fs.readdirSync(ROOT).filter(f => f.endsWith('.html')));
  assert.deepEqual(validujNastroje(nastroje, kurz, { stranky, indikatory: ref.indikatory }), []);
  // Stejná pravidla jako middleware.js: srovnávač pojišťoven je pod heslem, atlas pojištěnců ne.
  const middleware = fs.readFileSync(path.join(ROOT, 'middleware.js'), 'utf8');
  for (const cesta of ['/pojistovny.html', '/pojistovny-:path*', '/pojistovna.html']) assert.ok(middleware.includes(`'${cesta}'`), `middleware chrání ${cesta}`);
  for (const h of ['pojistovny.html', 'pojistovny-penize.html', 'pojistovna.html?zp=111', 'pojistovny-prispevky.html#x']) assert.ok(jePodHeslem(h), h);
  for (const h of ['pojistenci.html', 'kraje.html', 'poplatky.html']) assert.ok(!jePodHeslem(h), h);
  const spatne = { moduly: { penize: [
    { lekce: 1, href: 'pojistovny-penize.html', nazev: 'Srovnávač', vyzva: 'Otevřete srovnávač pojišťoven a porovnejte dvě pojišťovny mezi sebou.', druh: 'data' },
    { lekce: 99, href: 'kraje.html', nazev: 'Kraje', vyzva: 'Vyberte kraj a porovnejte ho s průměrem celé republiky v tabulce.', druh: 'mapa' },
    { lekce: 2, href: 'neexistuje.html', nazev: 'Nic', vyzva: 'Otevřete stránku, která v repozitáři vůbec není, a zkuste ji najít.', druh: 'data' },
    { lekce: 2, href: 'https://example.com/', nazev: 'Cizí web', vyzva: 'Otevřete cizí web a přečtěte si na něm něco úplně jiného než kurz.', druh: 'data' },
    { lekce: 3, href: 'indicator.html?id=neni_takovy', nazev: 'Indikátor', vyzva: 'Rozbalte kartu (details.oz-inf[data-diag="A69"]) a přečtěte poznámku pod ní.', druh: 'data' },
  ] } };
  const chyby = validujNastroje(spatne, kurz, { stranky, indikatory: ref.indikatory }).join('\n');
  for (const cast of ['pod heslem', 'lekce mimo rozsah', 'v repu není', 'vnější odkaz', 'indikátor neni_takovy', 'technický selektor']) assert.ok(chyby.includes(cast), cast);
  assert.ok(nastrojeLekce(nastroje, 'penize', 3).length >= 1);
  assert.deepEqual(nastrojeLekce(nastroje, 'penize', 99), []);
});

test('blok Vyzkoušejte si: odkaz v nové záložce, adresa v textu je odkaz, text je escapovaný', async () => {
  const { vyzkousejteHtml } = await import('../src/kurz-engine.js');
  assert.equal(vyzkousejteHtml([]), '');
  const html = vyzkousejteHtml([{ lekce: 1, href: 'kraje.html', nazev: 'Krajský <pohled>', druh: 'mapa', vyzva: 'Vyberte kraj. Pak otevřete indicator.html?id=nadeje_doziti_total a porovnejte.', proc: 'Ověříte si rozdíly.' }], new Map([['nadeje_doziti_total', 'Naděje dožití']]));
  assert.ok(html.includes('Vyzkoušejte si') && html.includes('Krajský &lt;pohled&gt;'));
  assert.ok(html.includes('<a href="indicator.html?id=nadeje_doziti_total" target="_blank" rel="noopener">indikátor „Naděje dožití“</a>'));
  assert.equal((html.match(/target="_blank" rel="noopener"/g) || []).length, 3);
  assert.ok(vyzkousejteHtml([{ lekce: 1, href: 'https://www.nedovarenytapir.cz/#/prirucka', nazev: 'Tapír', druh: 'dokument', vyzva: 'Přečtěte si příručku.' }]).includes('na webu Nedovařený tapír'));
});

/* ---------- Odkazy mezi lekcemi (značka {{modul#lekce|text}}) ---------- */

test('značka odkazu na lekci: odkaz, zamčený cíl, neznámý cíl a čistý text pro citace', async () => {
  const { bezZnacek, znackyLekci, cilOdkazuLekce } = await import('../src/kurz-engine.js');
  const veta = 'Viz {{uhrady#2|lekce o dohodovacím řízení}} a {{penize|modul Kudy tečou peníze}} [1].';
  assert.equal(bezZnacek(veta), 'Viz lekce o dohodovacím řízení a modul Kudy tečou peníze [1].');
  assert.deepEqual(znackyLekci(veta), [{ modul: 'uhrady', lekce: 2, text: 'lekce o dohodovacím řízení' }, { modul: 'penize', lekce: null, text: 'modul Kudy tečou peníze' }]);
  // Bez cíle zůstane jen text, odkaz na zdroj funguje dál.
  assert.equal(textSOdkazy(veta, 'x', [1]), 'Viz lekce o dohodovacím řízení a modul Kudy tečou peníze <sup class="kur-refs"><a href="#x-zdroj-1" class="kur-ref" aria-label="Zdroj 1">1</a></sup>.');
  const odemceny = textSOdkazy(veta, 'kdo-rozhoduje', [1], cilOdkazuLekce(kurz.moduly, true, 'kdo-rozhoduje'));
  assert.ok(odemceny.includes('<a class="kur-odkaz-lekce" href="kurz.html?m=uhrady&amp;k=l2">lekce o dohodovacím řízení</a>'));
  assert.ok(odemceny.includes('<a class="kur-odkaz-lekce" href="kurz.html?m=penize">modul Kudy tečou peníze</a>'));
  // Zamčený cílový modul vede na přehled; první modul je volný vždy.
  const zamceny = cilOdkazuLekce(kurz.moduly, false, 'penize');
  assert.deepEqual(zamceny('uhrady', 2), { href: 'kurz.html?m=uhrady' });
  assert.deepEqual(zamceny('penize', 3), { href: 'kurz.html?m=penize&k=l3', krok: 'l3' });
  assert.equal(zamceny('neni', 1), null);
  assert.equal(zamceny('uhrady', 99), null);
  assert.equal(textSOdkazy('{{neni#1|text <b>}}', 'x', [], zamceny), 'text &lt;b&gt;');
  // Validace hlídá cíl značky.
  const spatny = JSON.parse(JSON.stringify(kurz));
  spatny.moduly[0].lekce[0].odstavce[0] += ' {{uhrady#99|lekce, která není}} {{neni|modul, který není}} {{rozbita';
  const chyby = validujKurz(spatny, ref).join('\n');
  for (const cast of ['lekci 99 modulu „uhrady“', 'neznámý modul „neni“', 'poškozená značka']) assert.ok(chyby.includes(cast), cast);
  // V kurzu značky jsou a všechny míří na existující lekci (hlídá i první test souboru).
  const vsechny = kurz.moduly.flatMap(m => m.lekce.flatMap(l => l.odstavce.flatMap(znackyLekci)));
  assert.ok(vsechny.length >= 50, `značek v kurzu: ${vsechny.length}`);
  // Kde text jmenuje jiný modul, vede do něj z téhož odstavce aspoň jedna značka.
  for (const m of kurz.moduly) for (const l of m.lekce) for (const o of l.odstavce) {
    const cile = new Set(znackyLekci(o).map(z => z.modul));
    for (const x of kurz.moduly) if (bezZnacek(o).includes(`modul ${x.nazev}`)) assert.ok(cile.has(x.id), `${m.id}: „modul ${x.nazev}“ bez značky`);
  }
});

/* ---------- Úvod, závěr a cesty kurzem ---------- */

test('data/kurz-ramec.json: úvod a závěr jen z vět a čísel kurzu, cesty míří na existující moduly', async () => {
  const { validujRamec, ramecHtml, cestyHtml, cilOdkazuLekce, videoRamce } = await import('../src/kurz-engine.js');
  const ramec = cti('data/kurz-ramec.json');
  const glosar = cti('data/glossary.json').terms;
  assert.deepEqual(validujRamec(ramec, kurz, { glosar }), []);
  // Nové číslo nebo věta, která v lekci není, neprojde.
  const spatny = JSON.parse(JSON.stringify(ramec));
  spatny.uvod.casti[0].polozky[0].text += ' Platí to pro 123 456 lidí.';
  spatny.zaver.casti[0].polozky[0].opory[0].citace = 'Tahle věta v žádné lekci kurzu napsaná není.';
  spatny.cesty[0].poradi.push({ modul: 'neni-takovy' });
  const chyby = validujRamec(spatny, kurz).join('\n');
  for (const cast of ['číslo 123456 není v žádné citaci', 'citace není doslova', 'neznámý modul neni-takovy']) assert.ok(chyby.includes(cast), cast);
  // Stránka: každá položka má odkaz na lekci; zamčený modul vede na přehled.
  const html = ramecHtml(ramec.uvod, kurz.moduly, cilOdkazuLekce(kurz.moduly, false));
  assert.ok(html.includes('href="kurz.html?m=penize&amp;k=l1"'), 'volný modul vede na lekci');
  assert.ok(html.includes('href="kurz.html?m=uhrady"') && !html.includes('m=uhrady&amp;k='), 'zamčený modul vede na přehled');
  assert.ok(html.includes('Jak kurz číst'));
  // Cesty: bez výběru jen tlačítka, s výběrem pořadí s odkazy; neznámá cesta = bez výběru.
  const bez = cestyHtml(ramec.cesty, null, kurz.moduly);
  assert.equal((bez.match(/data-cesta="[a-z]/g) || []).length, ramec.cesty.length);
  assert.ok(!bez.includes('kur-cesta-kroky'));
  const s = cestyHtml(ramec.cesty, ramec.cesty[0].id, kurz.moduly, { [ramec.cesty[0].poradi[0].modul]: { kviz: 5 } });
  assert.ok(s.includes('kur-cesta-kroky') && s.includes('aria-pressed="true"') && s.includes('hotovo') && s.includes('jen lekce'));
  assert.ok(!cestyHtml(ramec.cesty, 'nesmysl', kurz.moduly).includes('kur-cesta-kroky'));
  // Místa pro upoutávku a háčky se ukážou jen se záznamem v manifestu videí.
  assert.equal(videoRamce({ videa: [] }), null);
  assert.equal(videoRamce({ hacky: { penize: { url: 'http://x', nazev: 'a' } } }, 'penize'), null);
  assert.ok(videoRamce({ upoutavka: { url: 'https://x/y.mp4', nazev: 'Upoutávka' } }));
  const man = cti('data/kurz-videa.json');
  if (man.upoutavka) assert.ok(videoRamce(man), 'upoutávka má https adresu a název');
  if (man.hacky) assert.deepEqual(Object.keys(man.hacky).sort(), kurz.moduly.map(m => m.id).sort(), 'háček má každý modul');
  for (const v of [man.upoutavka, ...Object.values(man.hacky || {})].filter(Boolean)) {
    assert.match(v.poznamka || '', /syntetický/, `${v.nazev}: přiznaný syntetický hlas`);
    assert.ok(v.prepis?.[0] && videoHtml(v).includes('kur-video-poznamka'));
  }
  for (const id of Object.keys(man.hacky || {})) assert.ok(kurz.moduly.some(m => m.id === id) && videoRamce(man, id), `háček ${id}`);
});

/* ---------- iterace 1: odkazy na zdroje, staré názvy modulů, popup ---------- */

test('textSOdkazy: čárku mezi odkazy na zdroje dostanou jen indexy těsně za sebou', async () => {
  const { textSOdkazy: t } = await import('../src/kurz-engine.js');
  // Dva indexy oddělené textem: žádná čárka navíc před druhým (dřív ji přidávalo CSS každému dalšímu indexu v odstavci).
  const dva = t('První věta [1]. Druhá věta [2].', 'x', [1, 2]);
  assert.equal(dva, 'První věta <sup class="kur-refs"><a href="#x-zdroj-1" class="kur-ref" aria-label="Zdroj 1">1</a></sup>. Druhá věta <sup class="kur-refs"><a href="#x-zdroj-2" class="kur-ref" aria-label="Zdroj 2">2</a></sup>.');
  // Indexy těsně za sebou se spojí do jedné skupiny „29, 30“ a neslijí se v 2930.
  const vedle = t('Číslo [29][30] a [1] [2].', 'x', [1, 2, 29, 30]);
  assert.equal((vedle.match(/<sup /g) || []).length, 2);
  assert.match(vedle, /zdroj-29[^<]*>29<\/a>, <a href="#x-zdroj-30"/);
  assert.match(vedle, /zdroj-1[^<]*>1<\/a>, <a href="#x-zdroj-2"/);
  const css = fs.readFileSync(path.join(ROOT, 'src/kurz.css'), 'utf8');
  assert.doesNotMatch(css, /\.kur-refs\s*\+\s*\.kur-refs/, 'sourozenecký selektor nevidí text mezi indexy; čárku skládá textSOdkazy');
});

test('texty kurzu, laboratoří a her nejmenují moduly postaru', () => {
  const stare = [/Veřejné zdraví a prostředí/, /Veřejné zdraví a prevence/];
  const soubory = ['data/kurz.json', 'data/kurz-laboratore.json', 'data/kurz-ramec.json', 'data/kurz-mapy.json', 'data/kurz-grafiky.json', 'data/kurz-nastroje.json',
    'data/kurz-mesto.json', 'data/kurz-stab.json', 'data/kurz-stab-brifinky.json', 'data/kurz-trasovani.json', 'data/kurz-videa.json',
    'src/kurz.js', 'src/kurz-engine.js', 'src/kurz-trasovani.js', 'src/kurz-lab-ohnisko.js', 'src/kurz-lab-sireni.js', 'src/kurz-stab.js', 'kurz.html', 'kurz-laborator.html', 'kurz-trasovani.html'];
  for (const s of soubory) {
    const text = fs.readFileSync(path.join(ROOT, s), 'utf8');
    for (const re of stare) assert.doesNotMatch(text, re, `${s}: starý název modulu`);
  }
  // Kde text říká „modul <Název>“ značkou odkazu, musí název odpovídat skutečnému modulu.
  const kurz = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/kurz.json'), 'utf8'));
  const nazvy = new Map(kurz.moduly.map(m => [m.id, m.nazev]));
  for (const m of kurz.moduly) for (const l of m.lekce) for (const o of l.odstavce) {
    for (const [, id, , viditelny] of o.matchAll(/\{\{([a-z0-9-]+)(?:#(\d+))?\|([^}]+)\}\}/g)) {
      const mm = viditelny.match(/^modulu? (.+)$/);
      if (mm) assert.equal(mm[1], nazvy.get(id), `${m.id}: odkaz „${viditelny}“ vede do modulu ${id}`);
    }
  }
});

test('rezimPopupuKurzu: kdo kurz odemkl nebo čte modul, časované okno newsletteru nedostane', async () => {
  const { rezimPopupuKurzu } = await import('../src/kurz-engine.js');
  assert.equal(rezimPopupuKurzu('', false), 'auto');
  assert.equal(rezimPopupuKurzu('', true), 'manual');
  assert.equal(rezimPopupuKurzu('?m=penize', false), 'manual');
  assert.equal(rezimPopupuKurzu('?m=penize&k=l2', false), 'manual');
  assert.equal(rezimPopupuKurzu('?s=uvod', false), 'manual');
  const js = fs.readFileSync(path.join(ROOT, 'src/kurz.js'), 'utf8');
  assert.match(js, /popups: rezimPopupuKurzu\(/);
  assert.match(js, /ulozOdemceno\(\);\s*markNewsletterSubscribed\(\);/, 'odemčení e-mailem = čtenář už odebírá, popup se mu nemá nabízet');
});

test('úvodní stránka kurzu neslibuje kauzu v každém modulu, když ji některý nemá', () => {
  const kurz = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/kurz.json'), 'utf8'));
  const js = fs.readFileSync(path.join(ROOT, 'src/kurz.js'), 'utf8');
  if (kurz.moduly.some(m => !m.pripad)) assert.doesNotMatch(js, /Každý modul:[^<]*, jedna kauza jako příklad/);
});

test('nezlom: číslo se nezalomí uprostřed ani před jednotkou, značky a data zůstanou', async () => {
  const { nezlom } = await import('../src/kurz-engine.js');
  assert.equal(nezlom('šlo o 39 068 odběrů a 1 477 271 hodnot'), 'šlo o 39\u00a0068 odběrů a 1\u00a0477\u00a0271 hodnot');
  assert.equal(nezlom('1,4 % proti 46,0 %'), '1,4\u00a0% proti 46,0\u00a0%');
  assert.equal(nezlom('51 092 Kč a 18,6 mld. korun, 62 procent'), '51\u00a0092\u00a0Kč a 18,6\u00a0mld. korun, 62\u00a0procent');
  assert.equal(nezlom('v roce 2024 a 2025'), 'v roce 2024 a 2025', 'roky vedle sebe se nespojují');
  assert.equal(nezlom('bez dohody do 31. října a od 1. ledna 2027'), 'bez dohody do 31.\u00a0října a od 1.\u00a0ledna 2027', 'den a měsíc drží pohromadě');
  assert.equal(nezlom('<a href="#m-zdroj-12" aria-label="Zdroj 12 345">12</a> 5 %'), '<a href="#m-zdroj-12" aria-label="Zdroj 12 345">12</a> 5\u00a0%', 'uvnitř značek se nic nemění');
  assert.equal(nezlom('§ 16 a 3 procentní body'), '§ 16 a 3 procentní body', 'glosářové heslo „§ 16“ a slovo procentní zůstávají');
});

test('číslovka do dvaceti v textu lekce dovoluje číslici v obrázku a v mapě, jiné číslo ne', async () => {
  const { cislovkyV, chybyObrazku } = await import('../src/kurz-engine.js');
  assert.deepEqual(cislovkyV('v pěti případech a osm center, dvanácti krajům'), ['5', '8', '12']);
  assert.deepEqual(cislovkyV('pětina, osmdesát, dvakrát, třída'), [], 'odvozená slova se nepočítají');
  const modul = { lekce: [{ odstavce: ['Limit překročilo pět orgánů z 57.', 'Druhý odstavec.'] }] };
  const obr = hodnota => ({ lekce: 1, po_odstavci: 0, typ: 'rozpad', titulek: 'Střet zájmů zmiňuje málo orgánů', zdroj: 'test', data: { total: { label: 'Orgány', text: '57', value: 57 }, parts: [{ label: 'Zmiňují', value: 5, text: hodnota }] } });
  assert.ok(!chybyObrazku(obr('5'), modul).some(c => /číslo 5 /.test(c)), 'číslice 5 je kryta číslovkou „pět“');
  assert.ok(chybyObrazku(obr('6'), modul).some(c => /číslo 6 /.test(c)), 'číslo, které v textu není, dál neprojde');
});

/* ---------- Učební prvky: otázka, shrnutí, kontrola, cíle, příklad, čas ---------- */

// Zkušební modul v plném novém tvaru (nezávislý na obsahu data/kurz.json).
const modulNovy = () => ({
  id: 'zkusebni', nazev: 'Zkušební', zdroje: [{ id: 1 }],
  cile: [{ text: 'Spočítat <pojistné>.', lekce: [1, 2] }, 'Starý tvar cíle.'],
  lekce: [1, 2, 3].map(n => ({
    nadpis: `Lekce ${n}`, odstavce: ['Sazba je 13,5 % ze základu [1]. Platí ji tři skupiny plátců.'],
    otazka: 'Kolik se platí?', shrnuti: ['Sazba je 13,5 % ze základu.', 'Plátci jsou 3 skupiny.'],
    kontrola: [{ otazka: 'Kdo <platí>?', moznosti: ['nikdo z nich', 'tři skupiny', 'jen samotný stát'], spravna: 1, vysvetleni: ['Nikdo to není.', 'Ano, jsou tři [1].', 'Stát je jen jeden.'], opora: 'Platí ji tři skupiny plátců.' }],
  })),
  kviz: [0, 1, 2, 3, 1].map(spravne => ({ otazka: 'Která?', moznosti: ['aaaa', 'bbbb', 'cccc', 'dddd'], spravne, vysvetleni: ['Protože A je takové.', 'Protože B je takové.', 'Protože C je takové.', 'Protože D je takové.'], lekce: 2, opora: 'Sazba je 13,5 % ze základu' })),
  priklad: { titul: 'Výpočet', lekce: 1, zadani: 'Základ je 10 000 Kč.', kroky: [{ text: 'Vezmeme základ.' }, { text: 'Násobíme.', vypocet: '10 000 × 13,5 % = 1 350' }], zaver: 'Hotovo.', smyslena: true },
});

test('učební prvky: platný modul projde, každé porušení pravidla se ohlásí', async () => {
  const { chybyUceni, maNovyTvar } = await import('../src/kurz-engine.js');
  assert.deepEqual(chybyUceni(modulNovy()), []);
  assert.equal(maNovyTvar(modulNovy()), true);
  assert.deepEqual(chybyUceni({ lekce: [{ odstavce: ['x'] }], cile: ['Cíl.'], kviz: [{ moznosti: ['a', 'b', 'c', 'd'], spravne: 0, vysvetleni: 'starý tvar' }] }), [], 'všechna nová pole jsou volitelná');
  const spatne = [
    [m => { m.cile[0].lekce = [9]; }, 'seznam existujících lekcí'],
    [m => { m.lekce[0].otazka = 'Bez otazníku.'; }, 'zakončená otazníkem'],
    [m => { m.lekce[0].otazka = 'Proč 77 %?'; }, 'číslo 77 z otázky'],
    [m => { m.lekce[0].shrnuti = ['Jediná věta shrnutí.']; }, '2 až 3 věty'],
    [m => { m.lekce[0].shrnuti[1] = 'Plátců je celkem 99 druhů.'; }, 'číslo 99 ze shrnutí'],
    [m => { m.lekce[0].kontrola[0].moznosti.push('navíc'); }, '3 různé možnosti'],
    [m => { m.lekce[0].kontrola[0].vysvetleni.pop(); }, '3 vysvětlení'],
    [m => { m.lekce[0].kontrola[0].spravna = 3; }, 'spravna je 0, 1 nebo 2'],
    [m => { m.lekce[0].kontrola[0].opora = 'Tahle věta v lekci není.'; }, 'opora není doslova'],
    [m => { m.kviz[0].vysvetleni.pop(); }, 'jeden text ke každé možnosti'],
    [m => { m.kviz[0].lekce = 7; }, 'lekce 7 neexistuje'],
    [m => { m.priklad.smyslena = false; }, 'ze zadání není v lekci'],
    [m => { m.priklad.kroky.length = 1; }, '2 až 6 kroků'],
    [m => { m.priklad.lekce = 0; }, 'priklad: lekce neexistuje'],
  ];
  for (const [zkaz, hlaska] of spatne) { const m = modulNovy(); zkaz(m); assert.ok(chybyUceni(m).some(c => c.includes(hlaska)), `${hlaska}: ${chybyUceni(m)}`); }
});

test('odpovědi se nedají uhodnout z délky ani z pozice (moduly v novém tvaru)', async () => {
  const { chybyRozlozeni, rozlozeniOdpovedi, maNovyTvar } = await import('../src/kurz-engine.js');
  const nove = kurz.moduly.filter(maNovyTvar);
  assert.deepEqual(chybyRozlozeni(nove), [], 'celý kurz');
  for (const m of nove) assert.deepEqual(chybyRozlozeni([m]), [], m.id);
  const m = modulNovy();
  m.kviz.forEach((q) => { q.spravne = 0; q.moznosti[0] = 'nejdelší možnost ze všech'; });
  assert.equal(rozlozeniOdpovedi([m]).nejdelsi, 5);
  const ch = chybyRozlozeni([m]).join(' ');
  assert.ok(ch.includes('jediná nejdelší') && ch.includes('kviz: správná je na 1. místě'), ch);
});

test('učební prvky: HTML je escapované, kontrola funguje klávesnicí a verdikt říká slovem', async () => {
  const u = await import('../src/kurz-uceni.js');
  const m = modulNovy();
  assert.ok(u.otazkaLekceHtml(m.lekce[0]).includes('Na co lekce odpoví'));
  assert.equal(u.otazkaLekceHtml({}) + u.shrnutiHtml({}) + u.kontrolaHtml({ lekce: [{}] }, 1) + u.prikladHtml({}, 1), '', 'bez dat nic');
  assert.equal((u.shrnutiHtml(m.lekce[0]).match(/<li>/g) || []).length, 2);
  const k = u.kontrolaHtml(m, 1);
  assert.equal((k.match(/<button type="button"/g) || []).length, 3);
  assert.ok(k.includes('aria-live="polite"') && k.includes('role="group"') && k.includes('Kdo &lt;platí&gt;?'));
  assert.ok(!k.includes('Ano, jsou tři'), 'vysvětlení se neprozradí před volbou');
  assert.ok(u.odezvaHtml(m.lekce[0].kontrola[0], 1).includes('Správně.'));
  assert.ok(u.odezvaHtml(m.lekce[0].kontrola[0], 0).includes('Tohle ne.') && u.odezvaHtml(m.lekce[0].kontrola[0], 0).includes('Nikdo to není.'));
  const p = u.prikladHtml(m, 1);
  assert.ok(p.includes('Smyšlená čísla') && p.includes('Ukázat další krok') && u.prikladHtml(m, 2) === '');
  assert.equal((p.match(/kur-priklad-krok" hidden/g) || []).length, 1, 'první krok je vidět, další se odkrývají');
  assert.ok(u.cileHtml(m, n => `?k=l${n}`).includes('href="?k=l1" data-krok="l1">lekce 1</a>, <a href="?k=l2"'));
  assert.ok(!u.cileHtml(m).includes('<a ') && u.cileHtml(m).includes('Starý tvar cíle.') && u.cileHtml(m).includes('&lt;pojistné&gt;'));
});

test('vysvětlení kvízu: zvolená i správná možnost, odkaz do lekce, starý tvar dál platí', async () => {
  const { vysvetleniKvizuHtml: v } = await import('../src/kurz-uceni.js');
  const m = modulNovy();
  const chyba = v(m, m.kviz[1], 0);
  assert.ok(chyba.includes('Vaše odpověď: aaaa.') && chyba.includes('Protože A') && chyba.includes('Správně je: bbbb.') && chyba.includes('Protože B'));
  assert.ok(chyba.includes('Vraťte se do lekce 2') && chyba.includes('data-krok="l2"'));
  const ok = v(m, m.kviz[1], 1);
  assert.ok(ok.includes('Správně.') && ok.includes('Protože B') && !ok.includes('Protože A') && !ok.includes('Vraťte se'));
  const stary = v(m, { moznosti: ['x', 'y', 'z', 'w'], spravne: 2, vysvetleni: 'Jedno pro všechny.' }, 0);
  assert.ok(stary.includes('Správně je: z.') && stary.includes('Jedno pro všechny.') && !stary.includes('Vaše odpověď') && !stary.includes('data-krok'));
});

test('čas modulu se počítá z délky videí a textu, pevné minuty v datech nejsou', async () => {
  const { casModulu, casKurzu, casVetou, casKratce, hodinSlovy, minutRamce } = await import('../src/kurz-engine.js');
  const m = { id: 'a', lekce: [{ odstavce: [Array(400).fill('slovo').join(' ')] }] };
  const man = { videa: [{ id: 'a1', modul: 'a', lekce: 1, url: 'https://x/a.mp4', delka_s: 180 }] };
  assert.deepEqual(casModulu(m, man), { video: 3, cteni: 2 });
  assert.equal(casVetou(casModulu(m, man)), 'Stačí video (asi 3 minuty), nebo text (asi 2 minuty). Obojí zabere asi 5 minut, kvíz je navíc.');
  assert.equal(casVetou(casModulu(m, null)), 'Čtení zabere asi 2 minuty, kvíz je navíc.');
  assert.deepEqual(casKratce({ video: 15.1, cteni: 8.9 }), ['video 15 min', 'nebo text 9 min']);
  assert.deepEqual([60, 151, 253, 330].map(hodinSlovy), ['1 hodina', '2,5 hodiny', '4 hodiny', '5,5 hodiny']);
  const c = casKurzu(kurz.moduly, cti('data/kurz-videa.json'));
  assert.ok(c.video > 60 && c.cteni > 60);
  const ramec = cti('data/kurz-ramec.json');
  for (const s of ['uvod', 'zaver']) assert.ok(minutRamce(ramec[s]) >= 2 && ramec[s].minut === undefined);
  for (const x of kurz.moduly) assert.equal(x.minut, undefined, `${x.id}: minuty se počítají, do dat nepatří`);
  for (const f of ['src/kurz.js', 'kurz.html', 'jak-funguje.html']) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /čtvrthodin/i, f);
});

test('slovníček na úvodu: každý pojem má oporu v lekci nebo v glosáři a odkaz na ni', async () => {
  const { validujRamec, ramecHtml, cilOdkazuLekce } = await import('../src/kurz-engine.js');
  const ramec = cti('data/kurz-ramec.json');
  const glosar = cti('data/glossary.json').terms;
  const html = ramecHtml(ramec.uvod, kurz.moduly, cilOdkazuLekce(kurz.moduly, true));
  assert.equal((html.match(/class="kur-slovnicek-pojem"/g) || []).length, ramec.uvod.slovnicek.pojmy.length);
  assert.ok(html.indexOf('kur-slovnicek') < html.indexOf('kurRamec-0'), 'slovníček stojí před hráči');
  const kotvy = new Set(glosar.map(g => g.anchor));
  const odkazy = [...html.matchAll(/glosar\.html#([a-z0-9-]+)/g)].map(x => x[1]);
  assert.ok(odkazy.length && odkazy.every(k => kotvy.has(k)), odkazy.join(', '));
  const spatny = JSON.parse(JSON.stringify(ramec));
  spatny.uvod.slovnicek.pojmy.find(p => p.opory[0].glosar).opory[0].citace = 'Tahle věta v glosáři není.';
  spatny.uvod.slovnicek.pojmy[0].vyznam += ' Je jich 12.';
  const chyby = validujRamec(spatny, kurz, { glosar }).join('\n');
  assert.match(chyby, /citace není doslova v hesle/);
  assert.match(chyby, /slovníček, pojem 1: číslo 12 není v žádné citaci/);
});

test('cesty podle role vedou i do lekcí, ze kterých čerpají rady pro tutéž roli', () => {
  // Lekce, o které se opírá „Co s tím v praxi“ pro skupinu dané role (kontrola čtením 22. 12. 2026).
  const nutne = {
    reditel: { penize: [4], 'kdo-rozhoduje': [1, 3, 4, 5], 'leky-technologie': [5], 'jak-vznika-zmena': [1, 2], 'stret-zajmu': [2, 3, 5] },
    kraj: { penize: [2, 3, 4], uhrady: [2, 3, 5], 'primarni-pece-prevence': [1, 3, 4], 'jak-vznika-zmena': [2, 3, 5], 'stret-zajmu': [2, 3, 4, 5], 'kvalita-bezpeci': [5] },
    novinar: { uhrady: [2, 3, 5], penize: [3, 5] },
    obec: { 'kdo-rozhoduje': [1, 2, 3, 5], penize: [2, 3, 4], 'mereni-vykonu': [4, 5], 'stret-zajmu': [2, 3, 4, 5] },
    'obec-nemocnice': { 'kdo-rozhoduje': [1, 2, 3, 5], penize: [2, 3, 4], uhrady: [2, 3, 5], 'mereni-vykonu': [4, 5], 'stret-zajmu': [2, 3, 4, 5], 'kvalita-bezpeci': [3, 5] },
    pacienti: { 'sit-dostupnost': [2, 3], 'kdo-rozhoduje': [2, 5], 'jak-vznika-zmena': [1, 2, 3], 'mereni-vykonu': [3, 4, 5], penize: [3, 5] },
  };
  const { cesty } = cti('data/kurz-ramec.json');
  for (const [id, moduly] of Object.entries(nutne)) {
    const c = cesty.find(x => x.id === id);
    for (const [modul, lekce] of Object.entries(moduly)) {
      const k = c?.poradi.find(x => x.modul === modul);
      assert.ok(k, `${id}: chybí modul ${modul}`);
      if (k.lekce) for (const l of lekce) assert.ok(k.lekce.includes(l), `${id}: v modulu ${modul} chybí lekce ${l}`);
    }
  }
});

test('část pro praxi: odkaz na lekci se hlídá a vykreslí', async () => {
  const { validujKurz, textSOdkazy, cilOdkazuLekce } = await import('../src/kurz-engine.js');
  const k = JSON.parse(JSON.stringify(kurz));
  k.moduly[0].v_praxi.urady[0] = 'Projděte {{uhrady#3|lekci o vyhlášce}}.';
  assert.deepEqual(validujKurz(k), []);
  assert.ok(textSOdkazy(k.moduly[0].v_praxi.urady[0], 'penize', [], cilOdkazuLekce(k.moduly, true)).includes('href="kurz.html?m=uhrady&amp;k=l3"'));
  k.moduly[0].v_praxi.urady[0] = 'Projděte {{uhrady#9|lekci o vyhlášce}}.';
  assert.match(validujKurz(k).join('\n'), /odkaz na lekci 9/);
  assert.match(fs.readFileSync(path.join(ROOT, 'src/kurz.js'), 'utf8'), /v_praxi\?\.\[klic\][^\n]*t\(v\)/);
});

test('cesta pro studenta je první a prochází celý kurz', () => {
  const [prvni] = cti('data/kurz-ramec.json').cesty;
  assert.equal(prvni.id, 'student');
  assert.deepEqual(prvni.poradi.map(p => p.modul).sort(), kurz.moduly.map(m => m.id).sort());
});
