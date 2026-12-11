// Kauzovník (kauzy.html, data/kauzy.json): datová a redakční pravidla.
// Nejdůležitější je pravidlo jmen: jméno smí být jen u pravomocně odsouzených
// (vč. soudem schválené dohody o vině a trestu) a u netrestních stran sporu.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  KATEGORIE, STAV_KAUZY, STAV_AKTERA, STAVY_SE_JMENEM,
  filtrujKauzy, skupinaStavu, desetileti, histogram, souhrn, renderKarta, fmtDatum,
} from '../src/kauzy-engine.js';
import { prerender, vlozDoHtml } from '../scripts/build-kauzy.js';
import { spisTagu } from '../src/hlasy.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/kauzy.json'), 'utf8'));
const kauzy = data.kauzy;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

test('kauzovník má data a unikátní id', () => {
  assert.ok(kauzy.length >= 100, `čekáno aspoň 100 kauz, je ${kauzy.length}`);
  const ids = kauzy.map(k => k.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicitní id');
  for (const id of ids) assert.match(id, /^[a-z0-9-]+$/, `id ${id} není slug`);
});

test('v datech nejsou interní pole (klíče začínající _)', () => {
  const projdi = (o, cesta) => {
    if (Array.isArray(o)) o.forEach((x, i) => projdi(x, `${cesta}[${i}]`));
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
      assert.ok(!k.startsWith('_'), `interní pole ${cesta}.${k}`);
      projdi(v, `${cesta}.${k}`);
    }
  };
  projdi(data, 'data');
});

test('pravidlo jmen: jméno jen u pravomocně odsouzených a netrestních stran', () => {
  for (const k of kauzy) for (const a of k.akteri ?? []) {
    if (a.jmeno_verejne) {
      assert.ok(STAVY_SE_JMENEM.has(a.procesni_stav),
        `${k.id}: jméno „${a.jmeno_verejne}“ u stavu ${a.procesni_stav}`);
    }
  }
});

test('každá kauza má povinná pole, známé kategorie a stavy a aspoň dva zdroje', () => {
  for (const k of kauzy) {
    for (const pole of ['nazev', 'shrnuti', 'systemova_lekce', 'stav_kauzy', 'kategorie', 'overeno']) {
      assert.ok(k[pole], `${k.id}: chybí ${pole}`);
    }
    assert.ok(KATEGORIE[k.kategorie], `${k.id}: neznámá kategorie ${k.kategorie}`);
    assert.ok(STAV_KAUZY[k.stav_kauzy], `${k.id}: neznámý stav ${k.stav_kauzy}`);
    assert.ok(Number.isInteger(k.zavaznost) && k.zavaznost >= 1 && k.zavaznost <= 5, `${k.id}: závažnost`);
    assert.ok(Number.isInteger(k.rok_od), `${k.id}: rok_od`);
    assert.ok((k.zdroje ?? []).length >= 2, `${k.id}: méně než 2 zdroje`);
    for (const z of k.zdroje) assert.match(String(z.url), /^https?:\/\//, `${k.id}: zdroj bez URL`);
    for (const a of k.akteri ?? []) assert.ok(STAV_AKTERA[a.procesni_stav], `${k.id}: neznámý stav aktéra ${a.procesni_stav}`);
  }
});

test('související kauzy a tagy Zdravotnictví dnes odkazují na existující záznamy', () => {
  const ids = new Set(kauzy.map(k => k.id));
  const tagy = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/hlasy-tagy.json'), 'utf8')).tagy.map(t => t.id));
  for (const k of kauzy) {
    for (const s of k.souvisejici ?? []) assert.ok(ids.has(s), `${k.id}: souvisejici ${s} neexistuje`);
    for (const t of k.hlasy_tagy ?? []) assert.ok(tagy.has(t), `${k.id}: tag ${t} není ve slovníku hlasy-tagy.json`);
  }
});

test('filtr: kategorie, desetiletí, stav, závažnost a fulltext bez diakritiky', () => {
  const vzorek = [
    { id: 'a', nazev: 'Nemocnice Motol', shrnuti: 'zakázky', kategorie: 'zakazky_korupce', rok_od: 2025, stav_kauzy: 'vyšetřování', zavaznost: 5 },
    { id: 'b', nazev: 'Pojišťovna', shrnuti: 'ztráty', kategorie: 'pojistovny_financovani', rok_od: 1996, stav_kauzy: 'netrestní_uzavřeno', zavaznost: 3 },
    { id: 'c', nazev: 'Rath', shrnuti: 'úplatky', kategorie: 'zakazky_korupce', rok_od: 2008, stav_kauzy: 'pravomocně_uzavřeno', zavaznost: 5 },
  ];
  assert.deepEqual(filtrujKauzy(vzorek, { kat: ['zakazky_korupce'] }).map(k => k.id), ['c', 'a']);
  assert.deepEqual(filtrujKauzy(vzorek, { dek: '1990' }).map(k => k.id), ['b']);
  assert.deepEqual(filtrujKauzy(vzorek, { stav: 'uzavreno' }).map(k => k.id), ['c']);
  assert.deepEqual(filtrujKauzy(vzorek, { zav: '5', razeni: 'chrono-desc' }).map(k => k.id), ['a', 'c']);
  assert.deepEqual(filtrujKauzy(vzorek, { q: 'UPLATKY' }).map(k => k.id), ['c']);
  assert.equal(skupinaStavu('arbitráž_spor_probíhá'), 'bezi');
  assert.equal(desetileti({ rok_od: 1966 }), 1990);
  assert.equal(desetileti({ rok_od: 2026 }), 2020);
});

test('souhrn a histogram sedí na celkový počet', () => {
  const s = souhrn(kauzy);
  assert.equal(s.uzavreno + s.castecne + s.bezi + s.netrestni, kauzy.length);
  assert.equal(histogram(kauzy).reduce((a, r) => a + r.n, 0), kauzy.length);
});

test('karta vypisuje veřejné označení, ne jména z jiných polí, a escapuje HTML', () => {
  const k = {
    id: 'x', nazev: '<b>Test</b>', shrnuti: 's', systemova_lekce: 'l', kategorie: 'jine', stav_kauzy: 'vyšetřování', zavaznost: 2, rok_od: 2020, overeno: '2026-12-11',
    akteri: [{ verejne_oznaceni: 'bývalý ředitel nemocnice', jmeno_verejne: null, procesni_stav: 'obviněn', datum_stavu: '2025-02', zdroj: 'https://example.cz' }],
    zdroje: [{ titul: 'A', url: 'https://example.cz/a' }, { titul: 'B', url: 'javascript:alert(1)' }],
  };
  const html = renderKarta(k, { esc });
  assert.ok(html.includes('bývalý ředitel nemocnice'));
  assert.ok(html.includes('&lt;b&gt;Test&lt;/b&gt;'));
  assert.ok(!html.includes('href="javascript:'), 'nebezpečné URL se nesmí stát odkazem');
  assert.equal(fmtDatum('2019-06-21'), '21. června 2019');
  assert.equal(fmtDatum('2019-06'), 'červen 2019');
});

test('kauzy.html má zapečený aktuální prerender', () => {
  const html = fs.readFileSync(path.join(ROOT, 'kauzy.html'), 'utf8');
  const cerstve = vlozDoHtml(html, prerender(data), data);
  assert.equal(html, cerstve, 'kauzy.html je zastaralý — spusť node scripts/build-kauzy.js');
  assert.equal((html.match(/class="kz-karta /g) ?? []).length, kauzy.length);
});

test('spis tagu ve Zdravotnictví dnes ukazuje kauzy z kauzovníku', () => {
  const tag = { id: 'vzp', nazev: 'VZP', druh: 'instituce' };
  const spis = spisTagu(tag, { kauzy });
  assert.ok(spis.kauzy.length > 0, 'tag vzp má mít kauzy v kauzovníku');
  assert.ok(spis.kauzy.every(k => k.hlasy_tagy.includes('vzp')));
});

test('kauzovník je prolinkovaný z homepage, Zdravotnictví dnes, nástrojů, sitemapy a navigace', () => {
  const cti = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  assert.ok(cti('index.html').includes('href="kauzy.html"'), 'homepage');
  assert.ok(cti('hlasy.html').includes('href="kauzy.html"'), 'hlasy.html');
  assert.ok(cti('nastroje.html').includes('href="kauzy.html"'), 'nastroje.html');
  assert.ok(cti('barometr.html').includes('href="kauzy.html"'), 'barometr.html');
  assert.ok(cti('sitemap.xml').includes('/kauzy'), 'sitemap.xml');
  assert.ok(cti('src/page-shared.js').includes("href: 'kauzy.html'"), 'navigace');
});
