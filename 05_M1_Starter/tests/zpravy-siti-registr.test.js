// Zprávy o síti × registr ÚZIS: převod oborů, počty po území, převodník obcí a sekce „Moje území“.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { oboryRegistru, prevodOboru, oboryMista, smlouvyPodleIco, sestavRegistr, sestavObce, slugOkresu } from '../ingest/transform_pojistovny_zpravy_siti_registr.js';
import { klic } from '../ingest/lib/zpravy-siti-parse.js';
import { hledejObce, uzemiObce, radkyUzemi, mojeUzemiHtml, mistaHtml, okresyProMista, anatomieHtml, schemaSvg } from '../src/zpravy-siti-uzemi.js';

const cti = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const mapping = cti('ingest/mapping/pojistovny_zpravy_siti_registr.json');
const d = cti('data/pojistovny-zpravy-siti.json');
const registr = cti('data/pojistovny-zpravy-siti-registr.json');
const obce = cti('data/obce-uzemi.json');

test('registr: obor péče se dělí po čárkách a převádí jen jednoznačné názvy', () => {
  assert.deepEqual(oboryRegistru('kardiologie, vnitřní lékařství'), ['kardiologie', 'vnitřní lékařství']);
  const p = prevodOboru(mapping);
  assert.deepEqual(p('Kardiologie'), ['107']);
  assert.deepEqual(p('endokrinologie a diabetologie').sort(), ['103', '104']);
  assert.deepEqual(p('praktické lékárenství'), []);
});

test('registr: ambulantní obor chce ambulantní formu, domácí péče formu domácí péče', () => {
  const p = prevodOboru(mapping);
  assert.deepEqual(oboryMista({ ZZ_obor_pece: 'kardiologie', ZZ_forma_pece: 'ambulantní péče' }, mapping, p), ['107']);
  assert.deepEqual(oboryMista({ ZZ_obor_pece: 'kardiologie', ZZ_forma_pece: 'akutní lůžková péče standardní' }, mapping, p), []);
  assert.deepEqual(oboryMista({ ZZ_obor_pece: 'Všeobecná sestra', ZZ_forma_pece: 'zdrav. péče poskytovaná ve vlastním soc. prostředí pacienta - domácí péče - ošetřovatelská' }, mapping, p), ['925']);
  assert.deepEqual(oboryMista({ ZZ_obor_pece: 'Všeobecná sestra', ZZ_forma_pece: 'ambulantní péče' }, mapping, p), []);
});

test('registr: smlouva se bere jen z platného posledního záznamu smluvního zařízení', () => {
  const r = (x) => ({ posledni_zaznam: 1, smluvni_zarizeni: 1, CPO: 111, ICO: '123', plat_od_rozsirena: '2010-01-01', plat_do_rozsirena: '2024-12-31', ...x });
  const s = smlouvyPodleIco([r({}), r({ CPO: 205, smluvni_zarizeni: 0 }), r({ CPO: 207, plat_do_rozsirena: '2023-06-30' }), r({ CPO: 211, ICO: '456' })]);
  assert.deepEqual([...s.get('00000123')], ['111']);
  assert.deepEqual([...s.get('00000456')], ['211']);
});

test('registr: počty po území, Praha jako jedno ORP, neznámé území se hlásí', () => {
  const kanon = { orp: new Map([['praha', 'Praha'], ['trutnov', 'Trutnov']]), okres: new Map([['praha', 'Praha'], ['trutnov', 'Trutnov']]), kraj: new Map([[klic('Hlavní město Praha'), 'Hlavní město Praha'], [klic('Královéhradecký kraj'), 'Královéhradecký kraj']]) };
  const sit = { obory: [{ id: '001', uroven: 'orp' }, { id: '107', uroven: 'okres' }], kanon };
  const m = (x) => ({ ZZ_ID: '1', ZZ_misto_poskytovani_ID: '1', ZZ_forma_pece: 'ambulantní péče', ZZ_kraj_nazev: 'Hlavní město Praha', ZZ_okres_nazev: 'Hlavní město Praha', ZZ_ORP_nazev: 'Praha 4', ZZ_obor_pece: 'všeobecné praktické lékařství', poskytovatel_ICO: '123', ...x });
  const out = sestavRegistr([m({}), m({}), m({ ZZ_ID: '2', ZZ_obor_pece: 'kardiologie, všeobecné praktické lékařství' }), m({ ZZ_ID: '3', ZZ_ORP_nazev: 'Nikde', ZZ_okres_nazev: 'Nikde' })], mapping, sit, new Map([['00000123', new Set(['111'])]]));
  assert.deepEqual(out.pocty['001'], { Praha: 2 });
  assert.deepEqual(out.pocty['107'], { Praha: 1 });
  assert.equal(out.neznama.length, 1);
  assert.deepEqual(out.mista.get('Praha')[0][5], ['111']);
  assert.equal(slugOkresu('Ústí nad Orlicí'), 'usti-nad-orlici');
});

test('registr: převodník obcí doplní chybějící okres podle ORP', () => {
  const kanon = { orp: new Map([['a', 'A']]), okres: new Map([['x', 'X']]) };
  const o = sestavObce([{ chodnota2: '1', text1: 'A' }, { chodnota2: '2', text1: 'A' }], [['Jedna', 0, 0, 'X', 'CZ1'], ['Dva', 0, 0, '', 'CZ2'], ['Tři', 0, 0, 'X', 'CZ9']], kanon);
  assert.deepEqual(o.obce.map((x) => x[0]), ['Dva', 'Jedna']);
  assert.equal(o.chyby.length, 1);
});

test('dataset registru: sedí na obory a území zpráv', () => {
  const idObory = new Set(d.obory.map((o) => o.id));
  for (const [id, x] of Object.entries(registr.obory)) {
    assert.ok(idObory.has(id), `obor ${id}`);
    const o = d.obory.find((y) => y.id === id);
    const uz = new Set(o.uzemi.map((r) => r.u));
    let s = 0;
    for (const [u, n] of Object.entries(x.uzemi)) { assert.ok(uz.has(u), `${id}: území ${u}`); s += n; }
    assert.equal(s, x.cr, `${id}: součet území = ČR`);
  }
  for (const id of Object.keys(registr.bez_protejsku)) assert.ok(idObory.has(id) && !registr.obory[id]);
  assert.equal(Object.keys(registr.obory).length + Object.keys(registr.bez_protejsku).length, d.obory.length);
  assert.equal(Object.keys(registr.okresy).length, 77);
  let mist = 0;
  for (const [okres, x] of Object.entries(registr.okresy)) {
    const f = cti(`data/pojistovny-zpravy-siti-mista/${x.soubor}`);
    assert.equal(f.okres, okres);
    assert.equal(f.mista.length, x.mist);
    mist += f.mista.length;
  }
  assert.equal(mist, registr.mist_celkem);
});

test('obce: každá má okres a ORP, které zprávy znají', () => {
  assert.ok(obce.obce.length > 6200);
  const orp = new Set(d.obory.find((o) => o.uroven === 'orp').uzemi.map((r) => r.u));
  const okres = new Set(d.obory.find((o) => o.uroven === 'okres').uzemi.map((r) => r.u));
  for (const x of obce.orp) assert.ok(orp.has(x), `ORP ${x}`);
  for (const x of obce.okres) assert.ok(okres.has(x), `okres ${x}`);
  assert.equal(obce.orp.length, 206);
  assert.equal(obce.okres.length, 77);
});

test('Moje území: hledání bez diakritiky, území obce a řádky oborů', () => {
  const n = hledejObce(obce, 'ceske bud');
  assert.equal(n[0].nazev, 'České Budějovice');
  assert.deepEqual(hledejObce(obce, 'x'), []);
  const uz = uzemiObce(d, obce, hledejObce(obce, 'Trutnov')[0].i);
  assert.deepEqual(uz, { obec: 'Trutnov', orp: 'Trutnov', okres: 'Trutnov', kraj: 'Královéhradecký kraj' });
  const radky = radkyUzemi(d, registr, uz);
  assert.equal(radky.length, d.obory.length);
  const vpl = radky.find((r) => r.id === '001');
  assert.equal(vpl.uzemi, 'Trutnov');
  assert.ok(vpl.registr > 0);
  assert.equal(vpl.zajem.length + vpl.bezZajmu.length + vpl.neuvadi.length, d.zp_s_daty.length);
  const html = mojeUzemiHtml(d, registr, uz);
  assert.match(html, /Koho tu pojišťovny hledají/);
  assert.match(html, /data-zpsu-mista="001"/);
  assert.equal(mojeUzemiHtml(d, registr, null), '');
  assert.match(mojeUzemiHtml(d, null, uz), /Koho tu pojišťovny hledají/);
});

test('Moje území: seznam míst filtruje obor a ORP, text se escapuje', () => {
  const mista = [['<b>A</b>', 'Obec', 'Ulice 1', 'Trutnov', ['001'], ['111']], ['B', 'Jinde', '', 'Dvůr Králové nad Labem', ['001'], []], ['C', 'Obec', '', 'Trutnov', ['107'], []]];
  const h = mistaHtml(mista, '001', 'orp', 'Trutnov');
  assert.match(h, /<b>1<\/b> míst/);
  assert.match(h, /&lt;b&gt;A/);
  assert.match(mistaHtml(mista, '001', 'okres', 'Trutnov'), /<b>2<\/b> míst/);
  assert.match(mistaHtml(mista, '305', 'okres', 'Trutnov'), /žádné místo/);
});

test('vysvětlení: anatomie řádku a schéma s popisem', () => {
  assert.match(anatomieHtml(d), /pracovišť/);
  assert.match(anatomieHtml(d, 'Trutnov'), /<b>Trutnov<\/b>/);
  const svg = schemaSvg();
  assert.match(svg, /<title id="zpsuSchemaT">/);
  assert.match(svg, /role="img"/);
});

test('ZP MV ČR: síť je po území u všech oborů a součty sedí na souhrn', () => {
  for (const o of d.obory) {
    assert.ok(o.uzemi_zp.includes('211'), `${o.id} ${o.nazev}: ZP MV bez území`);
    const c = o.cr['211'];
    const s = o.uzemi.reduce((a, r) => a + (r['211']?.[0] || 0), 0);
    assert.equal(s + (c.mimo_uzemi || 0), c.pracoviste, `${o.id}: součet pracovišť`);
  }
  assert.equal(d.kvalita.kontroly_ok, d.kvalita.kontroly_celkem);
  assert.ok(d.kvalita.kontroly_celkem > 250);
  assert.equal(new Set(d.obory.find((o) => o.id === '001').uzemi.map((r) => r.k)).size, 14);
});

test('Moje území: seznam míst u ORP přes hranici okresů sedí na počet v registru', () => {
  for (const [orp, okresy] of Object.entries(registr.orp_okresy)) {
    const uz = { orp, okres: okresy[0], kraj: null };
    const nacist = okresyProMista(d, registr, 'orp', uz);
    assert.deepEqual([...nacist].sort(), [...okresy].sort(), orp);
    const mista = nacist.flatMap((ok) => cti(`data/pojistovny-zpravy-siti-mista/${registr.okresy[ok].soubor}`).mista);
    for (const id of ['001', '014']) assert.equal(mista.filter((m) => m[4].includes(id) && m[3] === orp).length, registr.obory[id].uzemi[orp] || 0, `${orp} ${id}`);
  }
  assert.ok(registr.orp_okresy.Turnov.length >= 2);
  assert.deepEqual(okresyProMista(d, registr, 'okres', { okres: 'Trutnov' }), ['Trutnov']);
});

test('zprávy o síti: podíly zájmu napsané ve stránce (a ve videu) odpovídají datům', () => {
  const html = fs.readFileSync(new URL('../pojistovny-zpravy-siti.html', import.meta.url), 'utf8');
  const d = cti('data/pojistovny-zpravy-siti.json');
  const cpzp = Math.round(d.souhrn['205'].podil_zajem);
  const ozp = Math.round(d.souhrn['207'].podil_zajem);
  assert.ok(html.includes(`ČPZP hlásí zájem o novou smlouvu v ${cpzp} % území, OZP v ${ozp} %.`),
    `věta s podíly ve stránce neodpovídá datům (ČPZP ${cpzp} %, OZP ${ozp} %)`);
});
