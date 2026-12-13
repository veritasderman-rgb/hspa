// Testy přepisů Týdenního monitoringu zdravotních hrozeb MZd:
//   ingest/fetchers/mzd_monitoring.js  (titul, témata, XML z pdftohtml → přepis)
//   scripts/build-zpravy-mzd.js         (rejstřík, stránky, odkazy na zdroj)
//   src/ochrana-zdravi.js               (okénko „Co se děje“, sekce „Chybí“ bez kroků)
// Bez sítě a bez poppleru: výstup pdftohtml je vložený jako text.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseTitul, slugCisla, parseTemata, parseXml, toPrepis, joinLines, parseObdobi, sraz, cistyOdkaz,
} from '../ingest/fetchers/mzd_monitoring.js';
import { renderStranka, strucne, zkratit, citace, najdiRozbory, tydnyLabel, naCislo, sloupecCisel, sestavRady, zdrojeCisla, klicRady } from '../scripts/build-zpravy-mzd.js';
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

// Výstup `pdftohtml -xml` ve zkratce: písma, pak kousky textu s polohou.
const F = '<fontspec id="0" size="11" family="A,Bold" color="#000000"/><fontspec id="1" size="17" family="A" color="#000000"/><fontspec id="2" size="17" family="A,Bold" color="#000000"/><fontspec id="3" size="30" family="A,Bold" color="#000000"/>';
const t = (top, left, w, font, txt, h = 18) => `<text top="${top}" left="${left}" width="${w}" height="${h}" font="${font}">${txt}</text>`;
const XML = `<pdf2xml>
<page number="1" position="absolute" top="0" left="0" height="1262" width="892">${F}
${t(53, 106, 147, 0, '<b>TÝDENNÍ BULLETIN </b>')}
${t(460, 106, 500, 3, '<b>TÝDENNÍ MONITORING</b>', 40)}
${t(690, 106, 300, 0, '9. LISTOPADU AŽ 29. LISTOPADU 2026')}
</page>
<page number="2" position="absolute" top="0" left="0" height="1262" width="892">
${t(100, 74, 300, 3, '<b>Ebola v KDR</b>', 40)}
${t(180, 100, 70, 3, '<b>12 366 </b>', 40)}${t(190, 180, 150, 0, 'potvrzených případů')}
${t(180, 420, 60, 3, '<b>6 082 </b>', 40)}${t(190, 490, 50, 0, 'úmrtí')}
${t(260, 80, 40, 2, '<b>Země </b>')}${t(260, 300, 110, 2, '<b>Počet případů </b>')}${t(260, 460, 80, 2, '<b>Poznámka </b>')}
${t(300, 80, 60, 2, '<b>Keňa </b>')}${t(300, 340, 12, 1, '9 ')}${t(300, 460, 380, 1, 'Lokální ohnisko navázané na importovaný')}
${t(327, 460, 200, 1, 'případ z KDR.')}
${t(370, 80, 70, 2, '<b>Uganda </b>')}${t(370, 335, 20, 1, '20 ')}${t(370, 460, 300, 1, 'Epidemie byla ukončena.')}
${t(420, 74, 200, 2, '<b>Hodnocení rizika </b>')}${t(420, 276, 500, 1, 'Pro běžnou populaci zůstává riziko velmi nízké, i když')}
${t(447, 74, 700, 1, 'se importované případy mohou objevit u zdravotníků z nejvíce zasaže-')}
${t(474, 74, 700, 1, 'ných oblastí. Více na <a href="https://mzd.gov.cz/ebola/?utm_source=chatgpt.com">stránce ministerstva</a> a v provincii Sud-')}
</page>
<page number="3" position="absolute" top="0" left="0" height="1262" width="892">
${t(110, 74, 700, 1, 'Kivu, kde přibývají nové případy.')}
</page>
<page number="4" position="absolute" top="0" left="0" height="1262" width="892">
${t(53, 106, 147, 0, '<b>TÝDENNÍ BULLETIN </b>')}
</page></pdf2xml>`;

test('toPrepis: záhlaví pryč, čísla s popisky, tabulka, tučný úvod jako nadpis, odkaz bez utm, odstavec přes zlom strany', () => {
  const prepis = toPrepis(parseXml(XML));
  assert.equal(prepis.length, 4);
  assert.ok(!prepis.flatMap(p => p.bloky).some(b => /BULLETIN/.test(b.x ?? '')), 'záhlaví pryč');
  assert.equal(parseObdobi(prepis), '9. listopadu až 29. listopadu 2026');
  const s2 = prepis[1].bloky;
  assert.equal(s2[0].t, 'h2');
  const kpi = s2.find(b => b.t === 'kpi');
  assert.deepEqual(kpi.polozky, [{ cislo: '12 366', popis: 'potvrzených případů' }, { cislo: '6 082', popis: 'úmrtí' }]);
  const tab = s2.find(b => b.t === 'table');
  assert.deepEqual(tab.hlavicka, ['Země', 'Počet případů', 'Poznámka']);
  assert.deepEqual(tab.radky, [['Keňa', '9', 'Lokální ohnisko navázané na importovaný případ z KDR.'], ['Uganda', '20', 'Epidemie byla ukončena.']]);
  assert.ok(s2.some(b => b.t === 'h4' && b.x === 'Hodnocení rizika'), JSON.stringify(s2.map(b => [b.t, b.x])));
  const p = s2[s2.length - 1];
  assert.match(p.x, /^Pro běžnou populaci .* zasažených oblastí\. .* Sud-Kivu, kde přibývají nové případy\.$/);
  assert.deepEqual(p.odkazy, [{ url: 'https://mzd.gov.cz/ebola/', text: 'stránce ministerstva' }]);
  assert.deepEqual(prepis[2].bloky, [], 'odstavec se přestěhoval na předchozí stranu');
});

test('sraz a cistyOdkaz', () => {
  assert.equal(sraz('H L A V N Í   T É M A'), 'HLAVNÍ TÉMA');
  assert.equal(sraz('Běžný text a b c'), 'Běžný text a b c');
  assert.equal(cistyOdkaz('https://a.cz/x?utm_source=chatgpt.com'), 'https://a.cz/x');
  assert.equal(cistyOdkaz('https://a.cz/x?id=3&amp;utm_source=y'), 'https://a.cz/x?id=3');
});

const CISLO = {
  slug: 'monitoring-hrozeb-2026-46-48', nazev: 'Týdenní monitoring zdravotních hrozeb (46.-48. týden 2026)',
  tyden_od: 46, tyden_do: 48, rok: 2026, obdobi: '9. listopadu až 29. listopadu 2026', vydano: '2026-12-01',
  temata: ['Ebola v KDR', 'Katar – MERS'], stran: 3,
  zdroj: { clanek_url: 'https://mzd.gov.cz/tydenni-monitoring-46-48/', pdf_url: 'https://mzd.gov.cz/wp-content/uploads/2026/12/Tydenni-monitoring-46-48_2026.pdf' },
  prepis: [
    { strana: 1, bloky: [{ t: 'h2', x: 'TÝDENNÍ MONITORING' }] },
    { strana: 2, bloky: [{ t: 'kicker', x: 'HLAVNÍ TÉMA' }, { t: 'h3', x: 'EBOLA' }, { t: 'p', x: 'Epidemii Eboly se ani po více než šesti měsících nedaří dostat pod kontrolu. Dosud bylo potvrzeno více než 12 tisíc případů.' }] },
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

test('stránka přepisu: čísla k rozpočítání, tabulka s pruhy, vývoj přes čísla, odkazy z PDF, prázdná strana, zdroje k tématu', () => {
  const strana = (n) => ({ strana: 2, bloky: [
    { t: 'h2', x: 'Ebola v KDR' },
    { t: 'kpi', x: 'x', polozky: [{ cislo: String(n).replace(/\B(?=(\d{3})+$)/g, ' '), popis: 'potvrzených případů' }, { cislo: '8', popis: 'provincií' }] },
    { t: 'table', hlavicka: ['Země', 'Počet případů', 'Poznámka'], radky: [['KDR', '12 366', 'a'], ['Keňa', '9', 'b'], ['Nigérie', '1*', 'c']] },
    { t: 'p', x: 'Více na stránce ministerstva.', odkazy: [{ url: 'https://mzd.gov.cz/ebola/', text: 'stránce ministerstva' }, { url: 'javascript:alert(1)', text: 'Více' }] },
  ] });
  const cisla = [44, 45, 46].map((tyden, i) => ({ ...CISLO, slug: `s${tyden}`, tyden_od: tyden, tyden_do: tyden, prepis: [{ strana: 1, bloky: [] }, strana(10000 + i * 1000), { strana: 3, bloky: [] }] }));
  const rady = sestavRady(cisla);
  assert.deepEqual(rady.get('ebol||potvrzených případů').map(b => b.v), [10000, 11000, 12000]);
  // Dvě nemoci se stejným prvním slovem nadpisu a stejným popiskem se nesmí slít do jedné řady.
  assert.notEqual(klicRady('Horečka dengue v Evropě - 2026', 'autochtonních případů'), klicRady('Horečka chikungunya v Evropě', 'autochtonních případů'));
  assert.notEqual(klicRady('Spalničky v EU/EEA', 'případů'), klicRady('Spalničky v regionu Ameriky', 'případů'));
  assert.equal(klicRady('Ebola – epidemie v roce 2026 – Konžská demokratická republika', 'x'), klicRady('Ebola – epidemie v roce 2026', 'x'));
  assert.equal(klicRady('Týdenní přehled výskytu infekčních onemocnění', 'případů'), null);
  const zdroje = { temata: [{ id: 'e', nazev: 'Ebola', vzor: 'ebol', zdroje: [{ nazev: 'INSP', url: 'https://insp.cd/', kdo: 'INSP', typ: 'původní zdroj', jazyk: 'fr' }] }, { id: 'x', nazev: 'Jiné', vzor: 'lassa', zdroje: [] }] };
  assert.deepEqual(zdrojeCisla(cisla[2], zdroje).map(x => x.id), ['e']);
  const html = renderStranka(cisla[2], { rady, zdroje });
  assert.ok(html.includes('data-count="12000"'));
  assert.ok(!html.includes('data-count="8"'), 'malá čísla se nerozpočítávají');
  assert.ok(html.includes('class="oz-zp-vyvoj"') && html.includes('10 000') && html.includes('href="zprava-mzd-s44.html"'));
  assert.ok(!renderStranka(cisla[1], { rady, zdroje }).includes('oz-zp-vyvoj'), 'křivka až od tří čísel');
  assert.ok(html.includes('<table class="oz-zp-table">') && html.includes('class="oz-zp-bars"'));
  assert.ok(html.includes('<a href="https://mzd.gov.cz/ebola/" target="_blank" rel="noopener">stránce ministerstva</a>'));
  assert.ok(!html.includes('javascript:'));
  assert.match(html, /id="strana-3"[\s\S]*jen graf, mapa nebo tabulka jako obrázek/);
  assert.ok(html.includes('Kde si to přečíst z první ruky') && html.includes('href="https://insp.cd/"'));
  assert.equal(naCislo('12 366'), 12366);
  assert.equal(naCislo('1*'), 1);
  assert.equal(naCislo('Keňa'), null);
  assert.equal(sloupecCisel({ hlavicka: ['a', 'b'], radky: [['x', 'y'], ['x', 'y'], ['x', 'y']] }), -1);
});

test('data/zpravy-mzd-zdroje.json: platné vzory, https odkazy, každé téma sedí aspoň na jedno číslo', () => {
  const zdroje = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'zpravy-mzd-zdroje.json'), 'utf8'));
  const dir = path.join(ROOT, 'data', 'zpravy-mzd');
  const cisla = fs.readdirSync(dir).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const ids = new Set();
  for (const tm of zdroje.temata) {
    assert.ok(!ids.has(tm.id), tm.id); ids.add(tm.id);
    assert.doesNotThrow(() => new RegExp(tm.vzor, 'i'));
    assert.ok(tm.zdroje.length > 0, tm.id);
    for (const z of tm.zdroje) {
      assert.match(z.url, /^https:\/\//, z.url);
      assert.ok(['původní zdroj', 'zpravodajství'].includes(z.typ), z.typ);
      assert.ok(z.nazev && z.kdo && z.jazyk, z.url);
    }
    assert.ok(cisla.some(c => zdrojeCisla(c, { temata: [tm] }).length), `téma ${tm.id} nesedí na žádné číslo`);
  }
});

test('přepisy v repu: žádné prostrkané štítky, tabulky mají řádky na šířku hlavičky', () => {
  const dir = path.join(ROOT, 'data', 'zpravy-mzd');
  for (const f of fs.readdirSync(dir)) {
    const z = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const b of z.prepis.flatMap(p => p.bloky)) {
      if (b.t === 'table') assert.ok(b.radky.every(r => r.length === b.hlavicka.length), f);
      // jen prostrkaná písmena („T Ý D E N“); řádky jako „5 · 3 · 23–40“ jsou čísla, ne štítek
      else assert.ok(!/^(?:\p{L} ){4,}/u.test(b.x), `${f}: ${b.x.slice(0, 40)}`);
    }
  }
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
