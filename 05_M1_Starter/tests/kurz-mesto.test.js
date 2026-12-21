// Klikací 3D město kurzu (src/kurz-mesto.js, data/kurz-mesto.json).
// Hlídá kostru HTML (seznam budov musí fungovat i bez WebGL), kontrolu dat
// a to, že knihovna three.js jde z vlastní domény a načítá se až líně.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TYPY_BUDOV, DESKA, validujTvarMesta, validujMesto, mestoProModul, mestoHtml, detailBudovyHtml,
  barvaZTextu, smichej, rozmistiStitky,
} from '../src/kurz-mesto.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cti = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const mesto = JSON.parse(cti('data/kurz-mesto.json'));
const kurz = JSON.parse(cti('data/kurz.json'));

// Malý modul a město, na kterých se zkouší přísnost validujMesto.
const VETY = ['Obec rozhoduje o parku a hřišti dřív než lékař.', 'Hygienická stanice je správní úřad v kraji.', 'Školní jídelna vaří podle vyhlášky každý den.'];
const modul = { id: 'zkouska', lekce: VETY.map((v, i) => ({ nadpis: `Lekce ${i + 1}`, odstavce: ['Úvodní odstavec.', v] })) };
const vzor = () => ({
  modul: 'zkouska', titul: 'Zkušební město', popis: 'Šest budov ve třech lekcích.',
  budovy: [
    ['park', 'park', 1, -3, 3], ['domy', 'domy', 1, 3, 3], ['urad', 'hygiena', 2, -3, 0],
    ['lab', 'laborator', 2, 3, 0], ['skola', 'skola', 3, -3, -3], ['obchod', 'obchod', 3, 3, -3],
  ].map(([id, typ, lekce, x, z]) => ({ id, typ, lekce, nazev: `Budova ${id}`, popis: 'Popis budovy, který má aspoň třicet znaků.', citace: VETY[lekce - 1], pozice: [x, z] })),
});

test('kurz-mesto: data mají správný tvar a každý typ budovy stavbu ve scéně', () => {
  assert.deepEqual(validujTvarMesta(mesto), []);
  const scena = cti('src/kurz-mesto-scena.js');
  for (const typ of Object.keys(TYPY_BUDOV)) {
    assert.match(scena, new RegExp(`\\n  '?${typ}'?\\(s\\) \\{`), `ve scéně chybí stavba pro typ ${typ}`);
  }
  for (const b of mesto.budovy) assert.ok(Object.hasOwn(TYPY_BUDOV, b.typ), b.id);
});

test('kurz-mesto: zástupná data se proti modulu nevalidují, hotová musí projít', () => {
  const m = kurz.moduly.find(x => x.id === mesto.modul);
  if (mesto.zastupna) {
    // Texty ještě nejsou z hotového modulu: citace jsou prázdné a validujMesto je odmítne vždy.
    assert.ok(mesto.budovy.every(b => b.citace === ''), 'zástupná data mají mít citace prázdné');
    assert.ok(validujMesto(mesto, m || { id: mesto.modul, lekce: [] }).some(e => e.includes('zástupná')));
    return;
  }
  assert.ok(m, `modul ${mesto.modul} není v data/kurz.json`);
  assert.deepEqual(validujMesto(mesto, m, kurz.moduly), []);
});

test('validujMesto: správné město projde, chyby se hlásí', () => {
  assert.deepEqual(validujMesto(vzor(), modul), []);
  const zkus = (uprav, vzorek) => {
    const m = vzor();
    uprav(m);
    const chyby = validujMesto(m, modul);
    assert.ok(chyby.some(e => vzorek.test(e)), `${vzorek} nenalezeno v: ${chyby.join(' | ')}`);
  };
  zkus(m => { m.budovy[0].citace = 'Tahle věta v lekci vůbec není, i když je dlouhá.'; }, /park: citace není doslova v textu lekce 1/);
  zkus(m => { m.budovy[0].citace = VETY[1]; }, /citace není doslova/);
  zkus(m => { m.budovy[0].citace = ''; }, /citace aspoň 20 znaků/);
  zkus(m => { m.budovy[4].lekce = 2; m.budovy[4].citace = VETY[1]; m.budovy[5].lekce = 2; m.budovy[5].citace = VETY[1]; }, /lekce 3 nemá ve městě žádnou vlastní budovu/);
  zkus(m => { m.budovy[0].lekce = 4; }, /lekce mimo rozsah/);
  zkus(m => { m.budovy[0].typ = 'nemocnice'; }, /neznámý typ nemocnice/);
  zkus(m => { m.budovy[0].nazev = 'x'.repeat(31); }, /název 1 až 30 znaků/);
  zkus(m => { m.budovy[0].popis = 'krátké'; }, /popis 30 až 240 znaků/);
  zkus(m => { m.budovy[0].popis = 'x'.repeat(241); }, /popis 30 až 240 znaků/);
  zkus(m => { m.budovy[0].dozor = 'x'.repeat(61); }, /dozor 1 až 60 znaků/);
  zkus(m => { m.budovy[0].pozice = [DESKA + 1, 0]; }, /pozice má být/);
  zkus(m => { m.budovy[0].pozice = [0]; }, /pozice má být/);
  zkus(m => { m.budovy[1].pozice = [-3, 3.5]; }, /stojí blíž než/);
  zkus(m => { m.budovy[1].id = 'park'; }, /id se opakuje/);
  zkus(m => { m.budovy[1].id = 'Velký Dům'; }, /id jen malá písmena/);
  zkus(m => { m.budovy[0].otoceni = 45; }, /otoceni jen/);
  zkus(m => { m.budovy.length = 5; }, /budov má být 6 až 14/);
  zkus(m => { m.modul = 'jiny'; }, /pole modul nesedí/);
  zkus(m => { m.titul = 'x'.repeat(71); }, /titul je delší/);
  zkus(m => { m.popis = ''; }, /chybí popis/);
  zkus(m => { m.zastupna = true; }, /zástupná/);
  assert.deepEqual(validujTvarMesta(null), ['město není objekt']);
});

test('mestoHtml: kostra se seznamem budov jako tlačítky, scéna zprvu skrytá', () => {
  const m = mestoProModul(vzor(), modul);
  assert.equal(m.budovy.length, 6);
  const html = mestoHtml(m);
  assert.match(html, /<figure class="kur-mesto" data-mesto>/);
  assert.match(html, /<div class="kur-mesto-scena" data-scena hidden>/, 'scéna je skrytá, dokud ji wireMesto nezapne');
  assert.match(html, /<canvas[^>]*data-platno[^>]*aria-hidden="true"/);
  assert.match(html, /data-stitky aria-hidden="true"/);
  assert.match(html, /data-detail aria-live="polite"/);
  const tlacitka = html.match(/<button type="button" class="kur-mesto-budova" data-budova="[a-z0-9-]+" aria-pressed="false">/g) || [];
  assert.equal(tlacitka.length, 6, 'každá budova má tlačítko v seznamu');
  assert.match(html, /<span class="kur-mesto-cislo" aria-hidden="true">6<\/span><span class="kur-mesto-nazev">Budova obchod<\/span><span class="kur-mesto-znacka">Lekce 3<\/span>/);
  assert.equal((html.match(/data-otoc=/g) || []).length, 2);
  assert.ok(html.indexOf('data-detail') < html.indexOf('data-seznam'), 'detail je hned pod scénou, seznam až za ním');
  // text z dat se escapuje
  const zly = mestoHtml({ titul: '<b>T</b>', popis: 'a & b', budovy: [{ id: 'x', nazev: '<i>N</i>' }] });
  assert.ok(!zly.includes('<b>T</b>') && zly.includes('&lt;b&gt;T&lt;/b&gt;') && zly.includes('a &amp; b') && zly.includes('&lt;i&gt;N&lt;/i&gt;'));
});

test('mestoProModul a detailBudovyHtml: kicker, dozor a odkaz na lekci jako u mapy', () => {
  const m = mestoProModul({ ...vzor(), budovy: [...vzor().budovy, { id: 'mimo', typ: 'park', lekce: 9, nazev: 'Mimo', popis: 'x', citace: '', pozice: [0, 0] }] }, modul);
  assert.equal(m.budovy.length, 6, 'budova s lekcí mimo modul se vypustí');
  const b = { ...m.budovy[2], dozor: 'Ministerstvo zdravotnictví' };
  assert.equal(b.kicker, 'Lekce 2 · Lekce 2');
  assert.deepEqual(b.cil, { href: 'kurz.html?m=zkouska&k=l2', krok: 'l2', text: 'Otevřít lekci 2' });
  const html = detailBudovyHtml(b);
  assert.match(html, /<p class="kur-mapa-kicker">Lekce 2 · Lekce 2<\/p>/);
  assert.match(html, /<p class="kur-mapa-detail-nazev">Budova urad<\/p>/);
  assert.match(html, /<p class="kur-mesto-dozor"><span>Kdo to dozoruje<\/span> Ministerstvo zdravotnictví<\/p>/);
  assert.match(html, /<a class="kur-tlacitko kur-tlacitko--odkaz" href="kurz\.html\?m=zkouska&amp;k=l2" data-krok="l2">Otevřít lekci 2 →<\/a>/);
  assert.ok(!detailBudovyHtml(m.budovy[0]).includes('kur-mesto-dozor'), 'bez pole dozor se řádek nevypíše');
  assert.equal(mestoProModul(null, modul), null);
});

test('barvaZTextu a smichej: tokeny webu ve světlém i tmavém režimu', () => {
  assert.deepEqual(barvaZTextu('#fbf8f1').map(v => Math.round(v * 255)), [251, 248, 241, 255]);
  assert.deepEqual(barvaZTextu(' #FFF '), [1, 1, 1, 1]);
  const mut = barvaZTextu('rgba(31,26,20,0.66)');
  assert.deepEqual(mut.slice(0, 3).map(v => Math.round(v * 255)), [31, 26, 20]);
  assert.equal(mut[3], 0.66);
  assert.deepEqual(barvaZTextu('rgb(236 229 216 / 50%)').map(v => Math.round(v * 100) / 100), [0.93, 0.9, 0.85, 0.5]);
  assert.equal(barvaZTextu(''), null);
  assert.equal(barvaZTextu('var(--paper)'), null);
  assert.deepEqual(smichej([0, 0, 0], [1, 1, 1], 0.25), [0.25, 0.25, 0.25]);
  const styly = cti('src/styles.css');
  for (const t of ['--paper', '--paper2', '--ink', '--red', '--good']) {
    const hodnoty = [...styly.matchAll(new RegExp(`\\n\\s*${t}:\\s*([^;]+);`, 'g'))].map(x => x[1]);
    assert.ok(hodnoty.length >= 2, `${t} má mít světlou i tmavou hodnotu`);
    for (const h of hodnoty) assert.ok(barvaZTextu(h), `${t}: ${h} neumím přečíst`);
  }
});

test('rozmistiStitky: štítky se nepřekrývají, vybraný zůstane celý', () => {
  const prekryv = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const polozky = [];
  for (let i = 0; i < 11; i++) polozky.push({ id: `b${i}`, x: 150 + (i % 4) * 45, y: 120 + Math.floor(i / 4) * 16, w: 120, h: 24, c: 24, prednost: i === 5 });
  const r = rozmistiStitky(polozky, { sirka: 600, vyska: 400 });
  assert.equal(Object.keys(r).length, 11);
  assert.equal(r.b5.plny, true, 'vybraná budova má vždy celý štítek');
  const obd = polozky.map((p) => { const w = r[p.id].plny ? p.w : p.c; const h = r[p.id].plny ? p.h : p.c; return { id: p.id, l: r[p.id].x - w / 2, r: r[p.id].x + w / 2, t: r[p.id].y - h, b: r[p.id].y }; });
  const plne = obd.filter(o => r[o.id].plny);
  assert.ok(plne.length >= 1 && plne.length < 11, 'část štítků se v tlačenici sbalí na číslo');
  for (let i = 0; i < plne.length; i++) for (let j = i + 1; j < plne.length; j++) assert.ok(!prekryv(plne[i], plne[j]), `${plne[i].id} × ${plne[j].id}`);
  for (const o of obd) assert.ok(o.l >= 0 && o.r <= 600 && o.t >= 0 && o.b <= 400, `${o.id} je mimo plátno`);
  // na úzkém plátně jsou nevybrané štítky jen čísla
  const uzke = rozmistiStitky(polozky.map(p => ({ ...p, jenCislo: !p.prednost })), { sirka: 360, vyska: 300 });
  assert.equal(Object.values(uzke).filter(x => x.plny).length, 1);
});

test('three.js jde z vlastní domény, s licencí, a načítá se až dynamickým importem', () => {
  const vendor = path.join(ROOT, 'src/vendor/three.module.min.js');
  assert.ok(fs.existsSync(vendor), 'chybí src/vendor/three.module.min.js');
  assert.ok(fs.statSync(vendor).size < 800 * 1024, 'knihovna nemá přerůst 800 kB');
  assert.match(cti('src/vendor/three.module.min.js').slice(0, 200), /SPDX-License-Identifier: MIT/);
  assert.match(cti('src/vendor/three.LICENSE'), /The MIT License/);
  const lehky = cti('src/kurz-mesto.js');
  assert.ok(!/^import[^\n]*(three|kurz-mesto-scena)/m.test(lehky), 'kurz-mesto.js nesmí three ani scénu importovat staticky');
  assert.match(lehky, /import\('\.\/kurz-mesto-scena\.js'\)/);
  const scena = cti('src/kurz-mesto-scena.js');
  assert.match(scena, /from '\.\/vendor\/three\.module\.min\.js'/);
  for (const soubor of [lehky, scena]) assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(soubor), 'žádné CDN ani cizí adresy');
  // CSP stránky kurzu musí pustit skripty z vlastní domény
  const csp = JSON.parse(cti('vercel.json')).headers.flatMap(h => h.headers).filter(h => h.key === 'Content-Security-Policy').map(h => h.value);
  assert.ok(csp.length && csp.every(v => /script-src[^;]*'self'/.test(v)));
});

test('budova s polem jinde: text a odkaz z cílového modulu, citace se hledá tam', () => {
  const kurz = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/kurz.json'), 'utf8'));
  const mesto = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/kurz-mesto.json'), 'utf8'));
  const m = kurz.moduly.find(x => x.id === mesto.modul);
  const sJinde = mesto.budovy.filter(b => b.jinde);
  assert.ok(sJinde.length >= 1, 'město má budovy, které patří do jiného modulu');
  // Bez seznamu modulů cíl nejde ověřit.
  assert.ok(validujMesto(mesto, m, []).some(e => e.includes('v kurzu není')));
  const spatne = JSON.parse(JSON.stringify(mesto));
  spatne.budovy.find(b => b.jinde).jinde.citace = 'Tahle věta v cílové lekci určitě není napsaná.';
  assert.ok(validujMesto(spatne, m, kurz.moduly).some(e => e.includes('jinde.citace není doslova')));
  const hotove = mestoProModul(mesto, m, kurz.moduly);
  const b = hotove.budovy.find(x => x.id === sJinde[0].id);
  const cil = kurz.moduly.find(x => x.id === sJinde[0].jinde.modul);
  assert.equal(b.popis, sJinde[0].jinde.popis);
  assert.equal(b.cil.href, `kurz.html?m=${cil.id}&k=l${sJinde[0].jinde.lekce}`);
  assert.equal(b.cil.krok, undefined, 'odkaz do jiného modulu nepřepíná krok v tomto modulu');
  assert.ok(b.kicker.includes(cil.nazev) && b.znacka === `Modul ${cil.cislo}`);
  // Zamčený cílový modul: odkaz vede na jeho přehled.
  assert.equal(mestoProModul(mesto, m, kurz.moduly, () => false).budovy.find(x => x.id === b.id).cil.href, `kurz.html?m=${cil.id}`);
  // Bez seznamu modulů zůstane budova u své lekce.
  assert.equal(mestoProModul(mesto, m).budovy.find(x => x.id === b.id).cil.krok, `l${sJinde[0].lekce}`);
});
