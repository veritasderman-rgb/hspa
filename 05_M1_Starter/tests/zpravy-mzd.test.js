// Testy přepisů Týdenního monitoringu zdravotních hrozeb MZd:
//   ingest/fetchers/mzd_monitoring.js  (titul, témata, bbox → přepis)
//   scripts/build-zpravy-mzd.js         (rejstřík, stránky, odkazy na zdroj)
//   src/ochrana-zdravi.js               (okénko „Co se děje“, sekce „Chybí“ bez kroků)
// Bez sítě a bez pdftotext: bbox výstup je vložený jako text.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseTitul, slugCisla, parseTemata, parseBbox, toPrepis, joinLines, parseObdobi,
} from '../ingest/fetchers/mzd_monitoring.js';
import { renderStranka, strucne, zkratit, citace, najdiRozbory, tydnyLabel } from '../scripts/build-zpravy-mzd.js';
import { coSeDejeHtml, chybiHtml } from '../src/ochrana-zdravi.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('parseTitul a slug: jeden týden i rozsah', () => {
  assert.deepEqual(parseTitul('Týdenní monitoring zdravotních hrozeb (46.-48. týden 2026)'), { od: 46, do: 48, rok: 2026 });
  assert.deepEqual(parseTitul('Týdenní monitoring zdravotních hrozeb (45. týden 2026)'), { od: 45, do: 45, rok: 2026 });
  assert.equal(slugCisla({ od: 46, do: 48, rok: 2026 }), 'monitoring-hrozeb-2026-46-48');
  assert.equal(slugCisla({ od: 9, do: 9, rok: 2027 }), 'monitoring-hrozeb-2027-09');
  assert.equal(parseTitul('Něco jiného'), null);
});

test('parseTemata: WordPress rozdělí slovo značkou, entity se dekódují', () => {
  const html = '<div>1. E<span style="x">bola v KDR<br />\n</span><span>2. Spalničky &#8211; region Amerika</span></div>';
  assert.deepEqual(parseTemata(html), ['Ebola v KDR', 'Spalničky – region Amerika']);
});

test('joinLines: dělení slov se spojí, skutečný spojovník zůstane', () => {
  assert.equal(joinLines(['nejvíce zasaže-', 'ných provincií']), 'nejvíce zasažených provincií');
  assert.equal(joinLines(['v provincii Nord-', 'Kivu je nárůst']), 'v provincii Nord-Kivu je nárůst');
});

const BBOX = `<doc><page width="842" height="1191">
<flow><block xMin="0" yMin="0" xMax="1" yMax="1">
<line xMin="106" yMin="30" xMax="250" yMax="43.5"><word xMin="1" yMin="1" xMax="1" yMax="1">TÝDENNÍ</word><word xMin="1" yMin="1" xMax="1" yMax="1">BULLETIN</word></line>
</block><block xMin="0" yMin="0" xMax="1" yMax="1">
<line xMin="106" yMin="460" xMax="600" yMax="494"><word xMin="1" yMin="1" xMax="1" yMax="1">TÝDENNÍ</word><word xMin="1" yMin="1" xMax="1" yMax="1">MONITORING</word></line>
</block><block xMin="0" yMin="0" xMax="1" yMax="1">
<line xMin="106" yMin="690" xMax="600" yMax="702"><word xMin="1" yMin="1" xMax="1" yMax="1">9.</word><word xMin="1" yMin="1" xMax="1" yMax="1">LISTOPADU</word><word xMin="1" yMin="1" xMax="1" yMax="1">AŽ</word><word xMin="1" yMin="1" xMax="1" yMax="1">29.</word><word xMin="1" yMin="1" xMax="1" yMax="1">LISTOPADU</word><word xMin="1" yMin="1" xMax="1" yMax="1">2026</word></line>
</block></flow></page>
<page width="842" height="1191"><flow>
<block xMin="0" yMin="0" xMax="1" yMax="1"><line xMin="441" yMin="503" xMax="700" yMax="515.2"><word xMin="1" yMin="1" xMax="1" yMax="1">SPALNIČKY</word><word xMin="1" yMin="1" xMax="1" yMax="1">–</word><word xMin="1" yMin="1" xMax="1" yMax="1">VÝSKYT</word><word xMin="1" yMin="1" xMax="1" yMax="1">V</word></line></block>
<block xMin="0" yMin="0" xMax="1" yMax="1"><line xMin="117" yMin="505" xMax="260" yMax="523.3"><word xMin="1" yMin="1" xMax="1" yMax="1">Česká</word><word xMin="1" yMin="1" xMax="1" yMax="1">republika</word></line></block>
<block xMin="0" yMin="0" xMax="1" yMax="1"><line xMin="441" yMin="516" xMax="700" yMax="528.2"><word xMin="1" yMin="1" xMax="1" yMax="1">REGIONU</word><word xMin="1" yMin="1" xMax="1" yMax="1">AMERIKY</word></line></block>
<block xMin="0" yMin="0" xMax="1" yMax="1"><line xMin="379" yMin="530" xMax="395" yMax="542"><word xMin="1" yMin="1" xMax="1" yMax="1">03</word></line></block>
<block xMin="0" yMin="0" xMax="1" yMax="1">
<line xMin="441" yMin="544" xMax="800" yMax="553.8"><word xMin="1" yMin="1" xMax="1" yMax="1">Od</word><word xMin="1" yMin="1" xMax="1" yMax="1">počátku</word><word xMin="1" yMin="1" xMax="1" yMax="1">roku</word><word xMin="1" yMin="1" xMax="1" yMax="1">bylo</word><word xMin="1" yMin="1" xMax="1" yMax="1">v</word><word xMin="1" yMin="1" xMax="1" yMax="1">regionu</word><word xMin="1" yMin="1" xMax="1" yMax="1">Ameriky</word><word xMin="1" yMin="1" xMax="1" yMax="1">potvrzeno</word><word xMin="1" yMin="1" xMax="1" yMax="1">téměř</word><word xMin="1" yMin="1" xMax="1" yMax="1">59</word></line>
<line xMin="441" yMin="558" xMax="800" yMax="567.8"><word xMin="1" yMin="1" xMax="1" yMax="1">tisíc</word><word xMin="1" yMin="1" xMax="1" yMax="1">případů</word><word xMin="1" yMin="1" xMax="1" yMax="1">spalniček</word><word xMin="1" yMin="1" xMax="1" yMax="1">a</word><word xMin="1" yMin="1" xMax="1" yMax="1">více</word><word xMin="1" yMin="1" xMax="1" yMax="1">než</word><word xMin="1" yMin="1" xMax="1" yMax="1">80</word><word xMin="1" yMin="1" xMax="1" yMax="1">úmrtí.</word></line>
</block></flow></page></doc>`;

test('toPrepis: zahodí záhlaví a čísla v kolečku, spojí nadpis přes vložený blok ze sousedního sloupce', () => {
  const prepis = toPrepis(parseBbox(BBOX));
  assert.equal(prepis.length, 2);
  assert.ok(!prepis[0].bloky.some(b => /BULLETIN/.test(b.x)), 'záhlaví pryč');
  assert.equal(parseObdobi(prepis), '9. listopadu až 29. listopadu 2026');
  const s2 = prepis[1].bloky;
  assert.ok(s2.some(b => b.t === 'h3' && b.x === 'SPALNIČKY – VÝSKYT V REGIONU AMERIKY'), JSON.stringify(s2));
  assert.ok(!s2.some(b => b.x === '03'));
  assert.ok(s2.some(b => b.t === 'p' && /téměř 59 tisíc případů spalniček/.test(b.x)));
});

const CISLO = {
  slug: 'monitoring-hrozeb-2026-46-48', nazev: 'Týdenní monitoring zdravotních hrozeb (46.-48. týden 2026)',
  tyden_od: 46, tyden_do: 48, rok: 2026, obdobi: '9. listopadu až 29. listopadu 2026', vydano: '2026-12-01',
  temata: ['Ebola v KDR', 'Katar – MERS'], stran: 3,
  zdroj: { clanek_url: 'https://mzd.gov.cz/tydenni-monitoring-46-48/', pdf_url: 'https://mzd.gov.cz/wp-content/uploads/2026/12/Tydenni-monitoring-46-48_2026.pdf' },
  prepis: [
    { strana: 1, bloky: [{ t: 'h2', x: 'TÝDENNÍ MONITORING' }] },
    { strana: 2, bloky: [{ t: 'p', x: 'HLAVNÍ TÉMA' }, { t: 'h3', x: 'EBOLA' }, { t: 'p', x: 'Epidemii Eboly se ani po více než šesti měsících nedaří dostat pod kontrolu. Dosud bylo potvrzeno více než 12 tisíc případů.' }] },
    { strana: 3, bloky: [{ t: 'p', x: 'Text <s> se escapuje & tak' }] },
  ],
};

test('strucne a zkratit: hlavní téma z druhé strany, zkrácení na celé věty', () => {
  assert.match(strucne(CISLO).hlavni, /^Epidemii Eboly/);
  assert.equal(zkratit('První věta. Druhá věta je delší.', 15), 'První věta.');
  assert.equal(tydnyLabel(CISLO), '46.–48. týden 2026');
});

test('stránka přepisu: odkaz na PDF a článek MZd, poděkování, citace, odkazy na stránky originálu, escapování', () => {
  const html = renderStranka(CISLO, { predchozi: null, dalsi: null, rozbory: [{ url: 'clanek-x.html', nazev: 'Rozbor' }] });
  assert.ok(html.includes(`href="${CISLO.zdroj.pdf_url}"`));
  assert.ok(html.includes(`href="${CISLO.zdroj.clanek_url}"`));
  assert.ok(html.includes(`${CISLO.zdroj.pdf_url}#page=2`));
  assert.match(html, /Díky, ministerstvo\./);
  assert.ok(html.includes(citace(CISLO).replace(/&/g, '&amp;')));
  assert.ok(html.includes('Text &lt;s&gt; se escapuje &amp; tak'));
  assert.ok(!html.includes('TÝDENNÍ MONITORING</h2>'), 'titulní strana se nepřepisuje');
  assert.ok(html.includes('href="clanek-x.html"'));
});

test('najdiRozbory: článek odkazující na PDF se přiřadí, nepublikovaný ne', () => {
  const m = najdiRozbory([CISLO], [
    { slug: 'clanek-a.html', title: 'A', published: true },
    { slug: 'clanek-b.html', title: 'B', published: false },
  ], () => '<a href="https://mzd.gov.cz/wp-content/uploads/2026/12/Tydenni-monitoring-46-48_2026.pdf">x</a>');
  assert.deepEqual(m[CISLO.slug], [{ url: 'clanek-a.html', nazev: 'A' }]);
});

test('okénko Co se děje: poslední číslo, odkazy na přepis, PDF i web MZd, poděkování, archiv', () => {
  const idx = {
    zdroj: { url: 'https://mzd.gov.cz/category/x/' },
    cisla: [
      { slug: 's2', tydny: '46.–48. týden 2026', vydano: '2026-12-01', stran: 13, temata: ['Ebola'], hlavni: 'Hlavní text', prepis: 'zprava-mzd-s2.html', pdf_url: 'https://mzd.gov.cz/a.pdf', clanek_url: 'https://mzd.gov.cz/a/', rozbory: [] },
      { slug: 's1', tydny: '45. týden 2026', vydano: '2026-11-12', stran: 9, temata: ['MERS'], prepis: 'zprava-mzd-s1.html', pdf_url: 'https://mzd.gov.cz/b.pdf', clanek_url: 'https://mzd.gov.cz/b/', rozbory: [{ url: 'clanek-c.html', nazev: 'C' }] },
    ],
  };
  const h = coSeDejeHtml(idx);
  for (const s of ['zprava-mzd-s2.html', 'https://mzd.gov.cz/a.pdf', 'https://mzd.gov.cz/a/', 'Díky, ministerstvo', 'Starší čísla (1)', 'zprava-mzd-s1.html', 'clanek-c.html', 'https://mzd.gov.cz/category/x/']) {
    assert.ok(h.includes(s), s);
  }
  assert.match(coSeDejeHtml({ cisla: [] }), /žádné číslo/);
});

test('sekce Chybí už nemá řádek „Další krok“ a data ho nenesou', () => {
  assert.ok(!chybiHtml([{ co: 'X', kdo: 'Y', stav: 'Z', krok: 'K' }]).includes('Další krok'));
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ochrana-zdravi.json'), 'utf8'));
  assert.ok((d.chybi || []).every(c => !('krok' in c)));
});

test('rejstřík data/zpravy-mzd.json sedí na vygenerované stránky', () => {
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'zpravy-mzd.json'), 'utf8'));
  assert.ok(idx.cisla.length > 0);
  for (const c of idx.cisla) {
    assert.ok(fs.existsSync(path.join(ROOT, c.prepis)), c.prepis);
    assert.match(c.pdf_url, /^https:\/\/mzd\.gov\.cz\/wp-content\/uploads\/.+\.pdf$/);
    assert.match(c.clanek_url, /^https:\/\/mzd\.gov\.cz\//);
    assert.ok(fs.existsSync(path.join(ROOT, 'data', 'zpravy-mzd', `${c.slug}.json`)));
  }
});
