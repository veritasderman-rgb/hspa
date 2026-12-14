// Události pro titulní stranu Zdravotnictví dnes: spojování titulků a skóre (src/hlasy-udalosti.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { kmeny, seskup, ohodnot, udalosti, MIN_SKORE } from '../src/hlasy-udalosti.js';
import { sestavSlovnik } from '../src/hlasy-tagy.js';

const here = dirname(fileURLToPath(import.meta.url));
const slovnik = sestavSlovnik(JSON.parse(readFileSync(join(here, '..', 'data', 'hlasy-tagy.json'), 'utf8')));
let n = 0;
const T = (titulek, zdroj, kdy = '2026-12-12', tagy = ['digitalizace'], osoby) => ({ titulek, zdroj, kdy, tagy, url: `https://x.example/${++n}`, tema: 'ostatni', vaha: 0, ...(osoby ? { osoby } : {}) });

test('kmeny: bez diakritiky, bez čísel, krátkých a stop slov; kmen je prvních pět písmen', () => {
  assert.deepEqual([...kmeny('Výpadek eReceptu kvůli podezření na kyberútok v roce 2026')], ['vypad', 'erece', 'podez', 'kyber']);
  assert.equal(kmeny('Video: rozhovor podle roku 2026').size, 0);
});

test('seskup: titulky různých zdrojů o téže věci tvoří jednu událost, cizí titulek zůstává sám', () => {
  const P = [
    T('Podezření na kybernetický útok na systém eRecept', 'sukl', '2026-12-12', ['digitalizace', 'sukl']),
    T('eRecept je po odstávce kvůli podezření na kyberútok opět funkční', 'ct24'),
    T('Výpadek eReceptu. Ústav systém odstavil kvůli podezření na kyberútok', 'irozhlas', '2026-12-12', ['leky', 'digitalizace']),
    T('Nová porodnice ve Zlíně má stát 2,4 miliardy', 'mednews', '2026-12-12', ['porodni-pece']),
    // stejná slova, ale o týden dřív: jiná událost
    T('Podezření na kybernetický útok na systém eRecept se nepotvrdilo', 'hn', '2026-12-01'),
  ];
  const U = seskup(P, slovnik);
  assert.deepEqual(U.map(u => u.clenove.length).sort(), [1, 1, 3]);
  const e = U.find(u => u.clenove.length === 3);
  assert.equal(e.zdroje, 3);
  assert.equal(e.kdy, '2026-12-12');
});

test('seskup: dvě společná slova stačí jen s tagem kauzy či instituce nebo se stejnou osobou', () => {
  const a = T('Vojtěch dokončuje návrh: alkohol ve večerkách jen do deseti', 'hn', '2026-12-06', ['zavislosti']);
  const b = T('Noční prodej alkoholu ve večerkách chce ministr regulovat', 'ct24', '2026-12-06', ['zavislosti']);
  assert.equal(seskup([a, b], slovnik).length, 2, 'tag nemoci dvě slova nespojí');
  assert.equal(seskup([{ ...a, osoby: ['vojtech'] }, { ...b, osoby: ['vojtech'] }], slovnik).length, 1, 'stejná osoba ano');
  assert.equal(seskup([{ ...a, tagy: ['vzp'] }, { ...b, tagy: ['vzp'] }], slovnik).length, 1, 'tag instituce ano');
});

test('seskup: souhrn dne se nespojuje s ničím a neslévá cizí události; sám nemá skóre', () => {
  const P = [
    T('R5M: Ministryně Macková rezignovala | Soud potvrdil tresty pro zdravotnice po smrti muže', 'denik-n', '2026-09-01', ['mz']),
    T('Ministryně Macková rezignovala, prezident demisi přijal', 'ct24', '2026-09-01', ['mz']),
    T('Macková rezignovala na funkci ministryně', 'hn', '2026-09-01', ['mz']),
    T('Soud potvrdil tresty pro zdravotnice po smrti muže na cvičení', 'irozhlas', '2026-09-01', ['soudy-a-pravo']),
    T('Zdravotnice dostaly tresty, soud potvrdil rozsudek po smrti muže', 'novinky', '2026-09-01', ['soudy-a-pravo']),
  ];
  const U = seskup(P, slovnik);
  assert.deepEqual(U.map(u => u.clenove.length).sort(), [1, 2, 2], 'rezignace a rozsudek jsou dvě události, souhrn stojí sám');
  const sam = U.find(u => u.clenove.length === 1);
  assert.ok(sam.hlavni.titulek.includes(' | '));
  assert.equal(ohodnot(sam, slovnik).skore, 0);
});

test('seskup: velké pokrytí událost nerozbije (slova se neodfiltrují podle počtu titulků)', () => {
  const zdroje = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];
  const P = zdroje.map(z => T('Výpadek eReceptu kvůli podezření na kyberútok', z));
  for (const kolik of [8, 9, 12]) {
    const [u, ...dalsi] = udalosti(P.slice(0, kolik), slovnik);
    assert.equal(dalsi.length, 0, `${kolik} zdrojů = jedna událost`);
    assert.equal(u.zdroje, kolik);
    assert.ok(u.skore >= 10);
  }
});

test('seskup: slovo, které je v titulcích většinu dní, zprávy nespojuje', () => {
  // „porodnice“ a „kraj“ se píšou každý den týdne; jinak nemají titulky nic společného
  const dny = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
  const P = dny.map((d, i) => T(`Porodnice v kraji a rozpočet: ${['Zlín staví', 'Cheb zavírá', 'Opava opravuje', 'Tábor hledá', 'Jihlava slaví', 'Kolín čeká', 'Vsetín žádá'][i]}`, `z${i}`, d, ['pece-a-nemocnice']));
  assert.equal(seskup(P, slovnik).length, 7);
  // stejná sledovaná kauza je silnější doklad: tam dvě běžná slova stačí
  assert.equal(seskup(P.slice(0, 3).map(p => ({ ...p, tagy: ['porodni-pece'] })).concat(P.slice(3)), slovnik).length, 5);
  // v krátkém balíku (dva dny) tatáž tři slova stačí
  assert.equal(seskup(P.slice(0, 2), slovnik).length, 1);
});

test('ohodnot: pokrytí rozhoduje, slova dolaďují; důvody jdou vypsat', () => {
  const erecept = udalosti([
    T('Podezření na kybernetický útok na systém eRecept', 'sukl', '2026-12-12', ['digitalizace', 'sukl']),
    T('eRecept je po odstávce kvůli podezření na kyberútok opět funkční', 'ct24'),
    T('SÚKL kvůli podezření na kyberútok odstavil eRecept', 'hn'),
  ], slovnik)[0];
  // 2 další zdroje (+4), výpadek (+2), SÚKL jedná (+2), prvotní zdroj (+1)
  assert.equal(erecept.skore, 9);
  assert.deepEqual(erecept.duvody, ['3 zdroje', 'výpadek nebo krize', 'jedná stát nebo pojišťovna', 'prvotní zdroj']);
});

test('ohodnot: brána a falešné shody staré váhy', () => {
  const jedna = t => udalosti([t], slovnik)[0];
  // výstava: jen záložní tag „různé“ → na titulní stranu nesmí, ani když titulek „jmenuje“ osobu
  assert.equal(jedna(T('Koupelna, Svačina, Senoseč. Šimotová se v Chebu dělí o radost ze života', 'ct24', '2026-12-13', ['ruzne'], ['svacina'])).skore, 0);
  // „vládce“ není vláda
  const nik = jedna(T('Konec rudého ďábla? Dlouholetý vládce Nikaraguy je ve vážném stavu v nemocnici', 'ed', '2026-12-12', ['pece-a-nemocnice']));
  assert.ok(nik.skore < MIN_SKORE, `Nikaragua: ${nik.skore}`);
  // „ministerstva“ je aktér, „rušit“ je rozhodnutí
  const por = jedna(T('Žádné porodnice rušit nebudeme, ujistil Babiš. Postup ministerstva zdravotnictví označil za neideální', 'forum24', '2026-12-13', ['porodni-pece', 'mz']));
  assert.ok(por.skore >= MIN_SKORE, `porodnice: ${por.skore}`);
  // úřední rutina nemá skóre nikdy
  assert.equal(jedna(T('Ministerstvo vyhlásilo výběrové řízení podle zákona', 'mz', '2026-12-12', ['vyberova-rizeni'])).skore, 0);
  // sdělení instituce bez ohlasu: prvotní zdroj se počítá, až když o věci píše i někdo jiný
  const samo = jedna(T('Kurzy první pomoci VZP absolvovalo 2400 lidí', 'vzp', '2026-12-10', ['vzp']));
  assert.deepEqual(samo.duvody, ['jedná stát nebo pojišťovna']);
  assert.ok(samo.skore < MIN_SKORE);
  // samotný komentář má o bod méně
  const kom = ohodnot({ clenove: [T('Komentář: Ministr navrhl špatný zákon', 'hn-nazory', '2026-12-10', ['legislativa', 'komentar'])], zdroje: 1 }, slovnik);
  assert.equal(kom.skore, 3);
  assert.ok(kom.duvody.includes('komentář'));
});

test('udalosti: řazení podle skóre, pak počtu zdrojů, pak data; stabilní', () => {
  const P = [
    T('Ministr navrhl zákaz kratomu', 'a', '2026-12-10', ['zavislosti']),
    T('Vláda schválila rozpočet pojišťovny', 'b', '2026-12-11', ['vzp']),
    T('Drobnost bez významu', 'c', '2026-12-12', ['ruzne']),
  ];
  const U = udalosti(P, slovnik);
  assert.deepEqual(U.map(u => u.hlavni.zdroj), ['b', 'a', 'c']);
  assert.deepEqual(udalosti([...P].reverse(), slovnik).map(u => u.hlavni.url), U.map(u => u.hlavni.url));
});
