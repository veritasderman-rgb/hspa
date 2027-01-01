// Zprávy o síti (§ 52a zákona č. 48/1997 Sb.): parsery, transform, validátor a renderer stránky.
// Parsery se testují na skutečném textu zpráv v ingest/manual/pojistovny/zpravy-o-siti-2026/
// (kontrolní součty proti číslům, která zpráva uvádí sama) a na krátkých ručních vzorcích okrajů.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseVozp, parseVozpLokality, parseZps, VOZP_KRAJE, cislo, klic, parseVzp, parseCpzp, parseCpzpZmeny, parseCpzpPojistenci, ozpCisla, parseOzpTabulka, parseOzpZajem, dsrRadky } from '../ingest/lib/zpravy-siti-parse.js';
import { sestav } from '../ingest/transform_pojistovny_zpravy_siti.js';
import { odkazyZeStranky, rbpZajemZeStranky, zpsOdkazy, ZDROJE } from '../ingest/fetchers/pojistovny_zpravy_siti.js';
import { validateZpravySiti } from '../ingest/lib/validate-zpravy-siti.js';
import { zpKody, nalezeno, souhrnHtml, zajemUroven, zverejneniHtml, nalezitostiHtml, zajemHtml, shodaHtml, sitHtml, oborHtml, zpSMezirocne, zmenyGrafHtml, zmenyHtml, renderZpravySiti } from '../src/pojistovny-zpravy-siti.js';
import { ZP_STRANKY } from '../src/pojistovny-shell.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'ingest/manual/pojistovny/zpravy-o-siti-2026');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const zdroj = (...p) => fs.readFileSync(path.join(SRC, ...p), 'utf8');
const D = JSON.parse(read('data/pojistovny-zpravy-siti.json'));
const MAPPING = JSON.parse(read('ingest/mapping/pojistovny_zpravy_siti.json'));
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

test('cislo a klic: české formáty čísel a párování názvů', () => {
  assert.equal(cislo('5 384,9'), 5384.9);
  assert.equal(cislo('-0,2'), -0.2);
  assert.equal(cislo('1 302'), 1302);
  assert.equal(cislo('ANO'), null);
  assert.equal(klic('Žďár nad Sázavou'), 'zdarnadsazavou');
  assert.equal(klic('Brandýs N/L -St. Boleslav'), 'brandysnlstboleslav');
});

test('VZP: obor, kódy, úroveň a součet území sedí na souhrn zprávy', () => {
  const d = parseVzp(zdroj('vzp', 'zprava_o_siti_2026_10_01_a_2_01.txt'));
  assert.equal(d.obor, 'diabetologie');
  assert.deepEqual(d.kody, ['103']);
  assert.equal(d.uroven, 'okres');
  assert.equal(d.stav_k, '2026-10-01');
  assert.equal(d.radky.length, 77);
  assert.deepEqual(d.nerozpoznano, []);
  assert.equal(sum(d.radky, (r) => r.pracoviste), d.souhrn.pracoviste.nyni);
  const kolin = d.radky.find((r) => r.uzemi === 'Kolín');
  assert.deepEqual([kolin.kraj, kolin.pracoviste, kolin.uvazky, kolin.zajem, kolin.potreba], ['Středočeský kraj', 5, 2.6, true, '1']);
  assert.equal(d.radky.find((r) => r.uzemi === 'Praha').kraj, 'Hlavní město Praha');
});

test('VZP: tabulka po ORP má 206 řádků, zájem jen v obcích (⁸) a výčet obcí zvlášť', () => {
  const d = parseVzp(zdroj('vzp', 'zprava_o_siti_2026_10_01_a_1_01.txt'));
  assert.equal(d.uroven, 'orp');
  assert.equal(d.radky.length, 206);
  assert.deepEqual(d.nerozpoznano, []);
  assert.ok(d.radky.some((r) => r.jen_obce && r.zajem), 'řádek „ANO⁸“ se čte jako zájem jen v konkrétních obcích');
  assert.ok(d.obce.length > 0 && d.obce.every((o) => o.kraj && o.orp && o.obce.length));
  assert.equal(parseVzp(zdroj('vzp', 'zprava_o_siti_2026_10_01_a_5_06.txt')).radky.length, 14);
});

test('ČPZP: každá tabulka odbornosti sedí na vlastní řádek „Celkem“', () => {
  for (const f of fs.readdirSync(path.join(SRC, 'cpzp')).filter((x) => /_ICP_/.test(x))) {
    const d = parseCpzp(zdroj('cpzp', f));
    assert.deepEqual(d.nerozpoznano, [], f);
    assert.equal(d.radky.length, { orp: 206, okres: 77, kraj: 14 }[d.uroven], f);
    assert.equal(sum(d.radky, (r) => r.icp), d.celkem.icp, `${f}: IČP`);
    assert.equal(sum(d.radky, (r) => r.pojistenci), d.celkem.pojistenci, `${f}: pojištěnci`);
    if (d.celkem.uvazky != null) assert.ok(Math.abs(sum(d.radky, (r) => r.uvazky) - d.celkem.uvazky) < 0.06, `${f}: úvazky`);
  }
});

test('ČPZP: zalomený název území, sloučené odbornosti, CT bez úvazků a slovní poznámka', () => {
  const orp = parseCpzp(zdroj('cpzp', '001_ICP_ORP_2026.txt'));
  assert.ok(orp.radky.some((r) => r.uzemi === 'Brandýs nad Labem-Stará Boleslav'));
  assert.deepEqual(parseCpzp(zdroj('cpzp', '209_409_ICP_OKRES_2026.txt')).kody, ['209', '409']);
  const ct = parseCpzp(zdroj('cpzp', 'CT_ICP_OKRES_2026.txt'));
  assert.deepEqual(ct.kody, ['CT']);
  assert.ok(ct.radky.every((r) => r.uvazky === null));
  assert.match(parseCpzp(zdroj('cpzp', '505_ICP_KRAJ_2026.txt')).poznamka, /neshledává potřebu/);
  const vzorek = 'Počet pracovišť (IČP) podle okresů – odbornost 103\nokres\nRychnov nad\nKněžnou\nCZ0524 4,07 4 4 1801 ANO\nSemily CZ0514 1,57 2 2 1220 NE\nCelkem 5,64 6 6 3021\n';
  const v = parseCpzp(vzorek);
  assert.deepEqual(v.radky.map((r) => [r.uzemi, r.kod_uzemi, r.uvazky, r.zajem]), [['Rychnov nad Kněžnou', 'CZ0524', 4.07, true], ['Semily', 'CZ0514', 1.57, false]]);
});

test('ČPZP: změny v síti a pojištěnci po třech úrovních', () => {
  const z = parseCpzpZmeny(zdroj('cpzp', 'zmeny_site.txt'));
  assert.deepEqual(z.nerozpoznano, []);
  assert.equal(z.obdobi, '10/2025 - 09/2026');
  assert.deepEqual(z.radky[0], { kody: ['002'], okres: 'Benešov', nove: 0, ukoncene: 1, zmena: -1 });
  assert.ok(z.radky.every((r) => r.zmena === r.nove - r.ukoncene));
  const p = parseCpzpPojistenci(zdroj('cpzp', 'pojistenci.txt'));
  assert.deepEqual([p.orp.length, p.okres.length, p.kraj.length], [206, 77, 14]);
  const celkem = sum(p.kraj, (x) => x.pojistenci);
  assert.equal(sum(p.orp, (x) => x.pojistenci), celkem);
  assert.equal(sum(p.okres, (x) => x.pojistenci), celkem);
});

test('OZP: dělení sedmi čísel se slepenými tisíci', () => {
  assert.deepEqual(ozpCisla('12 14 14 5,65 2 1,20 8 677'), [[12, 14, 14, 5.65, 2, 1.2, 8677]]);
  assert.deepEqual(ozpCisla('854 1 651 1 782 1 305,12 556 448,66 273 947'), [[854, 1651, 1782, 1305.12, 556, 448.66, 273947]]);
  assert.deepEqual(ozpCisla('1 2 3'), []);
});

test('OZP: tabulky v -raw, zděděný loňský řádek a zalomený název', () => {
  const text = 'Počty pracovišť a lékařů - okres\nLiberecký kraj Česká Lípa 128 hemodialýza 01.10.2026 1 1 1 0,88 6 5,00 4 381\n30.09.2025 1 1 1 0,88 6 5,00 4 506\n'
    + 'Středočeský kraj Brandýs nad Labem-Stará\nBoleslav\n001 všeobecné praktické lékařství 30.09.2025 39 44 66 46,24 27 24,84 27 100\n';
  const d = parseOzpTabulka(text, 'okres');
  assert.deepEqual(d.nerozpoznano, []);
  assert.deepEqual(d.radky.map((r) => [r.uzemi, r.kody[0], r.datum, r.pojistenci]), [['Česká Lípa', '128', '2026-10-01', 4381], ['Česká Lípa', '128', '2025-09-30', 4506], ['Brandýs nad Labem-Stará Boleslav', '001', '2025-09-30', 27100]]);
  for (const [f, u, n] of [['ORP.txt', 'orp', 206], ['okres.txt', 'okres', 77], ['kraj.txt', 'kraj', 14]]) {
    const t = parseOzpTabulka(zdroj('ozp', f), u);
    assert.deepEqual(t.nerozpoznano, [], f);
    assert.ok(new Set(t.radky.map((r) => r.uzemi)).size >= n, f);
  }
});

test('OZP: oblasti zájmu rozliší obec, okres a kraj podle pozice sloupce', () => {
  const d = parseOzpZajem(zdroj('ozp', 'oblasti_zajmu.txt'));
  assert.deepEqual(d.nerozpoznano, []);
  assert.deepEqual(d.radky[0], { kod: '001', popis: 'všeobecné praktické lékařství', obec: 'Prachatice', okres: 'Prachatice', kraj: 'Jihočeský kraj' });
  assert.ok(d.radky.some((r) => r.kod === '015' && !r.obec && !r.okres), 'krajský obor bez obce a okresu');
  assert.ok(d.radky.some((r) => !r.obec && r.okres), 'řádek jen s okresem');
});

test('VoZP: přehled po odbornostech, slepený okres a ORP, pomlčka = nula, sloučené kódy', () => {
  const okresy = parseVzp(zdroj('vzp', 'zprava_o_siti_2026_10_01_a_2_01.txt')).radky.map((r) => r.uzemi);
  const d = parseVozp(zdroj('vozp', '103-prehled-smluvnich-poskytovatelu.txt'), okresy);
  assert.deepEqual([d.uroven, d.kody, d.radky.length, d.nerozpoznano.length], ['okres', ['103'], 77, 0]);
  assert.deepEqual(d.radky[1], { kraj: 'Jihočeský kraj', uzemi: 'České Budějovice', pracoviste: 8, uvazky: 9.1, pojistenci: 29009 });
  const orp = parseVozp(zdroj('vozp', '001-prehled-smluvnich-poskytovatelu.txt'), okresy);
  assert.equal(orp.uroven, 'orp');
  assert.ok(orp.radky.some((r) => r.uzemi === 'Dobruška'), 'okres a ORP bez mezery („Rychnov nad KněžnouDobruška“)');
  assert.ok(orp.radky.some((r) => r.uzemi === 'Brandýs nad Labem-Stará Boleslav'));
  const kch = parseVozp(zdroj('vozp', '505-prehled-smluvnich-poskytovatelu.txt'), okresy);
  assert.deepEqual(kch.radky.find((r) => r.kraj === 'Jihomoravský kraj'), { kraj: 'Jihomoravský kraj', uzemi: 'Jihomoravský kraj', pracoviste: 0, uvazky: 0, pojistenci: 87375 });
  assert.deepEqual(parseVozp(zdroj('vozp', '210-prehled-smluvnich-poskytovatelu.txt'), okresy).kody, ['409'], '„210 (409)“ = dětská neurologie');
  assert.deepEqual(parseVozp(zdroj('vozp', '702-prehled-smluvnich-poskytovatelu.txt'), okresy).kody, ['702'], '„702 (včetně 703)“');
  assert.equal(VOZP_KRAJE['Vysočina'], 'Kraj Vysočina');
});

test('VoZP: preferované lokality — křížek patří sloupci se stejným středem, zalomený název', () => {
  for (const [u, n] of [['orp', 206], ['okres', 77], ['kraj', 14]]) {
    const text = zdroj('vozp', `preferovane-lokality_${u}.txt`);
    const l = parseVozpLokality(text);
    assert.deepEqual([l.uroven, l.radky.length, l.nerozpoznano.length], [u, n, 0]);
    // každý křížek v tabulce se přiřadil (legenda pod tabulkou má na každé straně jeden navíc)
    const krizku = text.split('\n').filter((r) => r.startsWith('5\t') && r.endsWith('\tX')).length;
    const legend = text.split('\n').filter((r) => r.endsWith('\t=')).length;
    const dvojite = u === 'kraj' ? l.radky.filter((r) => r.kody.includes('409')).length : 0; // „210 (409)“ a „409“ jsou tentýž obor
    assert.equal(l.radky.reduce((s, r) => s + r.kody.length, 0) + dvojite, krizku - legend, u);
  }
  const brandys = parseVozpLokality(zdroj('vozp', 'preferovane-lokality_orp.txt')).radky.find((r) => r.uzemi.startsWith('Brandýs'));
  assert.deepEqual(brandys, { kraj: 'Středočeský kraj', uzemi: 'Brandýs nad Labem-Stará Boleslav', kody: ['001', '002', '014', '603'] });
});

test('ZPŠ: tři podoby tabulky, tři hodnoty zájmu', () => {
  const a = parseZps('Zpráva o síti;;;;;;\n;;;;;;\nORP;Počet pojištěnců;Počet poskytovatelů;Počet úvazků ;Zájem na uzavření smlouvy;Předběžný stav sítě;\nHlavní město Praha;1780;478;464.83;ANO;Předběžně  dostačující;\nStod;0;2;2.48;NE ;x;\n', '014');
  assert.deepEqual(a.radky.map((r) => [r.uzemi, r.kod, r.pojistenci, r.poskytovatelu, r.uvazky, r.zajem]), [['Hlavní město Praha', '014', 1780, 478, 464.83, 'ano'], ['Stod', '014', 0, 2, 2.48, 'ne']]);
  const okres = parseZps(zdroj('zps', 'okres.csv'));
  assert.deepEqual(okres.nerozpoznano, []);
  assert.equal(new Set(okres.radky.map((r) => r.uzemi)).size, 77);
  assert.equal(new Set(okres.radky.map((r) => r.kod)).size, 22);
  assert.ok(okres.radky.some((r) => r.zajem === 'individualne'));
  assert.deepEqual(parseZps('Okres;Počet pojištěnců;Odbornost;Odbornost název;Počet poskytovatelů ;Počet úvazků ;Zájem;Stav\nZlín;7;925;domácí péče;3;2.01;možná;x\n').nerozpoznano.length, 1, 'neznámá hodnota zájmu se nezahodí potichu');
  assert.deepEqual(zpsOdkazy('<a href="https://www.zpskoda.cz/sites/default/files/docs/2026/11/odbornost-001.xlsx">a</a><a href="https://www.zpskoda.cz/sites/default/files/docs/2026/11/okresy-pro-zverejneniupravene-xlsx.xlsx">b</a><a href="https://www.zpskoda.cz/sites/default/files/docs/2026/11/zverejneni-dle-kraju-2.xlsx">c</a>').map((x) => x.nazev), ['orp-001', 'okres', 'kraj']);
});

test('ZP MV ČR: rozbalení odpovědi Power BI (vnořené úrovně, slovníky, mezisoučty, sloupcová osa)', () => {
  const t26 = dsrRadky(JSON.parse(zdroj('zpmv', 'T_2.6.json')));
  assert.equal(t26.uplne, true);
  const interna = t26.radky.filter((r) => r['XLS_vybrane_odbornosti.pzs_odb_text'].startsWith('101'));
  assert.deepEqual(interna.map((r) => r['DAX_typ_pzs.Typ PZS']), ['Ambulantní PZS', 'Lůžkoví PZS']);
  assert.ok(interna.every((r) => Number.isInteger(r['Míry.Počet IČP (síť)'])));
  const t12 = dsrRadky(JSON.parse(zdroj('zpmv', 'T_1.2.json')));
  assert.ok(t12.radky.every((r) => r['DAX_region.Okres'] && r.X.length === 3 && r.X[0] + r.X[1] === r.X[2]), 'muži + ženy = celkem');
  assert.deepEqual(dsrRadky({}), { radky: [], uplne: false });
});

test('stahovač: odkazy z rozcestníků a tabulka filtru RBP', () => {
  const vzp = odkazyZeStranky('<a href="https://media.vzpstatic.cz/media/Default/dokumenty/zprava-o-siti/zprava_a_1_01.pdf">x</a><a href="https://media.vzpstatic.cz/media/Default/dokumenty/zprava-o-siti/zprava_a_1_01.pdf">x</a>', ZDROJE.vzp);
  assert.deepEqual(vzp, [{ url: 'https://media.vzpstatic.cz/media/Default/dokumenty/zprava-o-siti/zprava_a_1_01.pdf', nazev: 'zprava_a_1_01' }]);
  const cpzp = odkazyZeStranky('<a href="../../cdn/file/AbC1.pdf" target="_blank">103_IČP_OKRES_2026</a><a href="../../cdn/file/Zm2.pdf">Podrobnější informace ke změnám ve smluvní síti</a>', ZDROJE.cpzp);
  assert.deepEqual(cpzp.map((x) => x.nazev), ['103_ICP_OKRES_2026', 'zmeny_site']);
  assert.equal(cpzp[0].url, 'https://www.cpzp.cz/cdn/file/AbC1.pdf');
  const rbp = rbpZajemZeStranky('<span id="snippet--result_number">1 výsledků</span><div class="poskytovatele_list"><a href="/systemfiles/article/image/1789994756po-103-diabetologie.png"></a><table><tbody><tr><td>Jihočeský kraj</td><td>Tábor</td><td>Soběslav</td></tr></tbody></table></div>');
  assert.deepEqual(rbp, { kod: '103', radky: [['Jihočeský kraj', 'Tábor', 'Soběslav']], pocet: 1 });
});

test('transform: sestavení ze zdrojů dá stejná data jako commitnutý dataset', () => {
  const cerstve = sestav(SRC, MAPPING);
  for (const k of ['souhrn', 'obory', 'zebricek_okresu', 'zmeny_cpzp', 'nalezitosti', 'kvalita']) assert.deepEqual(JSON.parse(JSON.stringify(cerstve[k])), D[k], `blok ${k} je zastaralý: npm run transform:pojistovny-zpravy-siti`);
});

test('dataset: validátor, kontrolní součty a základní tvar', () => {
  const v = validateZpravySiti(D);
  assert.deepEqual(v.errors, []);
  assert.equal(D.kvalita.kontroly_ok, D.kvalita.kontroly_celkem);
  assert.equal(D.obory.length, 48);
  assert.deepEqual(D.zp_s_daty, ['111', '201', '205', '207', '209', '211', '213']);
  assert.ok(Object.values(D.zpravy).every((z) => z.stav === 'zverejnena'), 'všech sedm pojišťoven má zprávu');
  const diab = D.obory.find((o) => o.id === '103');
  assert.deepEqual([diab.uroven, diab.dojezd_min, diab.uzemi.length], ['okres', 45, 77]);
  assert.equal(diab.cr['111'].pracoviste, 583);
  assert.deepEqual(D.obory.find((o) => o.id === '409').cr['205'], { viz: '209' }, 'ČPZP slučuje dětskou neurologii s neurologií');
});

test('validátor chytí rozbitá data', () => {
  const kopie = JSON.parse(JSON.stringify(D));
  kopie.obory[0].uzemi[0]['111'][3] = kopie.obory[0].uzemi[0]['111'][3] === 1 ? 0 : 1;
  kopie.kvalita.kontroly_ok -= 1;
  delete kopie.nalezitosti.zp['111'].zmeny.pozn;
  kopie.zpravy['201'] = { stav: 'nenalezena', overeno: '2026-11-30', hledano: [] };
  const e = validateZpravySiti(kopie).errors.join('\n');
  assert.match(e, /uzemi_zajem/);
  assert.match(e, /kontrolní součty/);
  assert.match(e, /nalezitosti 111\/zmeny/);
  assert.match(e, /kde se hledalo/);
});

test('renderer: souhrn nahoře se počítá z dat', () => {
  assert.equal(nalezeno({ ...D, zp_s_daty: ['111'] }, '201'), null, 'bez zprávy není co počítat');
  assert.ok(nalezeno(D, '205') >= nalezeno(D, '207'));
  const h = souhrnHtml(D);
  assert.equal((h.match(/class="zpv-tile"/g) || []).length, 4);
  assert.match(h, /data-value="7"/);
  assert.doesNotMatch(h, /chybí/);
  const uplne = D.zp_s_daty.filter((k) => nalezeno(D, k) === D.nalezitosti.pozadavky.length).length;
  assert.match(h, new RegExp(`data-value="${uplne}"`));
});

test('renderer: sekce stránky', () => {
  assert.deepEqual(zpKody(D), ['111', '201', '205', '207', '209', '211', '213']);
  assert.equal(zpKody(D, true).length, 7);
  assert.deepEqual([zajemUroven(0, 77), zajemUroven(5, 77), zajemUroven(20, 77), zajemUroven(60, 77), zajemUroven(null, 77)], [0, 1, 2, 3, null]);
  const z = zverejneniHtml(D);
  assert.match(z, /7 ze 7 pojišťoven/);
  assert.equal((z.match(/<tr data-zp=/g) || []).length, 7);
  const n = nalezitostiHtml(D);
  assert.match(n, /Inventář obsahu, ne právní posudek/);
  assert.match(n, /nalezeno \d+ z 10/);
  assert.equal((n.match(/<details class="zpc-acc" data-zp=/g) || []).length, 7);
  assert.match(zajemHtml(D), /16\/77/);
  const sh = shodaHtml(D);
  assert.match(sh, /shodne většina pojišťoven/);
  assert.match(sh, /<details class="zpc-acc"><summary>Všechny okresy/, 'celá tabulka je až na rozkliknutí');
});

test('renderer: síť jako podíl sítě VZP, území zúžená na shodu, změny jako graf', () => {
  const podil = sitHtml(D);
  assert.match(podil, /% sítě VZP/);
  assert.match(podil, /zpc-ibar/);
  assert.notEqual(sitHtml(D, 'uvazky'), sitHtml(D, 'pracoviste'));
  assert.doesNotMatch(sitHtml(D, 'pracoviste'), /zpc-ibar/);
  const radku = (h) => (h.match(/<tr><th scope="row">/g) || []).length;
  const diab = D.obory.find((o) => o.id === '103');
  assert.equal(radku(oborHtml(D, '103', 'vse')), 77);
  assert.equal(radku(oborHtml(D, '103')), diab.uzemi.filter((r) => r.z > diab.zajem_zp.length / 2).length, 'výchozí pohled = shoda většiny');
  assert.equal(radku(oborHtml(D, '103', 'shoda')), diab.uzemi.filter((r) => r.z >= 2).length);
  assert.equal(radku(oborHtml(D, '103', 'shoda3')), diab.uzemi.filter((r) => r.z >= 3).length);
  assert.ok(radku(oborHtml(D, '103', 'zajem')) >= radku(oborHtml(D, '103', 'shoda')));
  assert.doesNotMatch(oborHtml(D, '103'), /pracovišť ·/);
  assert.match(oborHtml(D, '103', 'vse', true), /pracovišť ·/);
  assert.deepEqual(zpSMezirocne(D), ['111', '207', '213']);
  assert.match(zmenyHtml(D), /VoZP, ZPŠ, ZP MV ČR změny ve zprávě neuvádějí/);
  assert.match(zmenyGrafHtml(D, '111'), /VZP ČR: kde úvazků nejvíc přibylo a ubylo/);
  const zm = zmenyHtml(D);
  assert.match(zm, /nových a \d+ ukončených/);
  assert.match(zm, /<details class="zpc-acc"><summary>Všechny obory a pojišťovny/);
  const vse = renderZpravySiti(D);
  assert.deepEqual(Object.keys(vse), ['zpsSouhrn', 'zpsZverejneni', 'zpsNalezitosti', 'zpsZajem', 'zpsShoda', 'zpsSit', 'zpsObor', 'zpsZmeny']);
  assert.ok(Object.values(renderZpravySiti(null)).every((h) => /nepodařilo načíst/.test(h)));
});

test('stránka: kontejnery, modul, záložka, index a sitemapa, a11y sken, validátor', () => {
  const html = read('pojistovny-zpravy-siti.html');
  for (const id of ['zpsSouhrn', 'zpsZverejneni', 'zpsNalezitosti', 'zpsZajem', 'zpsShoda', 'zpsSit', 'zpsObor', 'zpsZmeny']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /<meta name="robots" content="index, follow">/);
  assert.match(html, /src="src\/pojistovny-zpravy-siti\.js"/);
  assert.equal(ZP_STRANKY.find((s) => s.id === 'zpravy-siti').href, 'pojistovny-zpravy-siti.html');
  assert.match(read('scripts/generate-sitemap.js'), /\{ loc: '\/pojistovny-zpravy-siti\.html',/);
  assert.match(read('tests/a11y/axe-scan.mjs'), /'pojistovny-zpravy-siti\.html'/);
  assert.match(read('ingest/validate-pojistovny.js'), /zpravySiti: 'pojistovny-zpravy-siti\.json'/);
});
