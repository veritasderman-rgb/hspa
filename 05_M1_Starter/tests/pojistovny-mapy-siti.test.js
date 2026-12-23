// Mapy sítě pojišťoven: výpočty (src/zpravy-siti-mapy-engine.js), data z odpovědí podle zák. 106/1999 Sb.,
// hranice území a renderer stránky pojistovny-mapy-siti.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as E from '../src/zpravy-siti-mapy-engine.js';
import { renderVse, mapaSvg, stupen, volbaOboruHtml, PODLE_OBORU } from '../src/pojistovny-mapy-siti.js';
import { sestav, orpDoOkresu, VEK_MIN_OSOB } from '../ingest/transform_pojistovny_zpravy_siti.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cti = (...p) => JSON.parse(fs.readFileSync(path.join(ROOT, ...p), 'utf8'));
const d = cti('data/pojistovny-zpravy-siti.json');
const mapy = cti('data/pojistovny-mapy-siti.json');
const geo = cti('data/cz-mapa-uzemi.json');
const obor = (id) => d.obory.find((o) => o.id === id);

test('hranice: každé území zpráv má na mapě plochu a naopak', () => {
  for (const [u, id] of [['orp', '001'], ['okres', '103'], ['kraj', '104']]) {
    assert.deepEqual(Object.keys(geo[u]).sort(), obor(id).uzemi.map((r) => r.u).sort(), u);
    assert.ok(Object.values(geo[u]).every(([c, x, y]) => /^M\d+ \d+l/.test(c) && x > 0 && y > 0), u);
  }
});

test('odpovědi 106: co RBP a ZP MV ČR potvrdily, je v datech', () => {
  for (const o of d.obory) for (const k of ['211', '213']) assert.ok(o.zajem_zp.includes(k), `${k} ${o.id}: všude ano, nebo ne`);
  for (const id of ['104', '402', '810', '604', '702', '504', '203', '208']) assert.equal(obor(id).cr['213'].uzemi_zajem, 0, `RBP ${id}`);
  for (const id of ['603', '604', '809', '810', '925']) assert.equal(obor(id).cr['211'].uzemi_zajem, 0, `ZP MV ${id}`);
  assert.deepEqual(obor('810').cr['207'], { viz: '809' }, 'OZP má CT a MR v radiologii');
  // zájem ZP MV ČR po ORP = okres, do kterého ORP spadá
  const okres = orpDoOkresu(cti('data/obce-uzemi.json'));
  assert.equal(okres.size, 206);
  const praktik = obor('001'); const okresu = new Set(praktik.uzemi.filter((r) => r['211'][3] === 1).map((r) => okres.get(r.u.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''))));
  assert.equal(okresu.size, praktik.cr['211'].zajem_okresy, 'tolik okresů pojišťovna vyjmenovala');
});

test('mapy.json: odpovídá transformu, věk jen od pěti lidí, žádné osobní údaje', () => {
  const src = path.join(ROOT, 'ingest/manual/pojistovny/zpravy-o-siti-2026');
  const { mapy: cerstve } = sestav(src, cti('ingest/mapping/pojistovny_zpravy_siti.json'));
  assert.deepEqual(JSON.parse(JSON.stringify(cerstve.loni)), mapy.loni, 'npm run transform:pojistovny-zpravy-siti');
  assert.deepEqual(JSON.parse(JSON.stringify(cerstve.vek)), mapy.vek);
  const odp = cti('ingest/mapping/pojistovny_zpravy_siti_odpovedi.json');
  for (const k of ['odpovedi', 'ministerstvo', 'overeni', 'zadost']) assert.deepEqual(mapy[k], odp[k], k);
  for (const o of Object.values(mapy.vek.obory)) for (const [, n] of Object.values(o.uzemi)) assert.ok(n >= VEK_MIN_OSOB);
  assert.match(mapy.vek.obory['603'].pozn, /i dětskou gynekologii/, 'T 2.4 = 603 + 604 dohromady');
  assert.ok(mapy.vek.obory['604'].osob < mapy.vek.obory['603'].osob, 'dětská gynekologie má vlastní věk z T 2.5');
  assert.deepEqual(Object.keys(mapy.odpovedi).sort(), [...d.zp_s_daty].sort());
  assert.doesNotMatch(JSON.stringify(mapy), /Mgr\.|JUDr\.|Ing\.|narozen|@|bytem/, 'bez jmen úředníků a údajů žadatele');
});

test('pojištěnci: každý jednou, součet za zemi stejný po ORP, okresech i krajích', () => {
  const p = E.pojistenci(d);
  const s = Object.fromEntries(Object.entries(p).map(([u, m]) => [u, [...m.values()].reduce((a, x) => a + x.celkem, 0)]));
  assert.ok(s.orp > 10.7e6 && s.orp < 11e6);
  assert.ok(Math.abs(s.orp - s.okres) < 2000 && Math.abs(s.okres - s.kraj) < 100);
});

test('podíl lidí: počítá se z hlasů a pojištěnců, sloučené obory se hlásí', () => {
  const p = E.podilHledajicich(d, '001');
  assert.ok(p.uzemi.every((x) => x.v >= 0 && x.v <= 100.0001));
  const usti = p.uzemi.find((x) => x.u === 'Ústí nad Labem');
  assert.equal(usti.kdo.length, 7); assert.equal(Math.round(usti.v), 100);
  assert.deepEqual(p.neuvadi, []);
  assert.deepEqual(E.podilHledajicich(d, '306').neuvadi, ['205']);
});

test('shoda proti náhodě: očekávané rozdělení má stejný počet hlasů jako skutečné', () => {
  assert.deepEqual(E.rozdeleniHlasu([0.5, 0.5]), [0.25, 0.5, 0.25]);
  assert.deepEqual(E.rozdeleniHlasu([1, 0]), [0, 1, 0]);
  const { skutecne, ocekavano } = E.shodaProtiNahode(d);
  const h = (a) => a.reduce((s, x, i) => s + x * i, 0);
  assert.ok(Math.abs(h(skutecne) - h(ocekavano)) < 1e-6);
  assert.ok(skutecne[6] + skutecne[7] > 1.5 * (ocekavano[6] + ocekavano[7]), 'věta o šesti hlasech na stránce');
  assert.ok(Math.abs(skutecne[3] / ocekavano[3] - 1) < 0.05, 'věta o třech hlasech na stránce');
  const p = E.prebytekHlasu(d).uzemi;
  assert.ok(Math.abs(p.reduce((s, x) => s + x.v, 0)) < 5, 'přebytky se za zemi vyruší');
  assert.deepEqual([...p].sort((a, b) => a.v - b.v).slice(0, 5).map((x) => x.u).sort(), ['Brno-město', 'Olomouc', 'Ostrava-město', 'Plzeň-město', 'Praha'], 'věta o městech s fakultní nemocnicí');
});

test('spearman, potřeba úvazků, nuly, změny, věk', () => {
  assert.equal(E.spearman([1, 2, 3], [10, 20, 30]), 1);
  assert.equal(E.spearman([1, 2, 3], [3, 2, 1]), -1);
  assert.equal(E.spearman([1, 2, 3], [1, 1, 1]), null);
  assert.deepEqual(E.potrebaCislo('2 a více'), { n: 2, aspon: true });
  assert.deepEqual(E.potrebaCislo('1'), { n: 1, aspon: false });
  assert.equal(E.potrebaCislo(undefined), null);
  for (const o of d.obory) for (const r of o.uzemi) if (r['111']?.[4]) assert.ok(E.potrebaCislo(r['111'][4]), `nečitelná potřeba „${r['111'][4]}“`);
  const n = E.nuly(d);
  assert.ok(n.nikdo.every((x) => obor(x.id).uzemi_zp.every((k) => !(obor(x.id).uzemi.find((r) => r.u === x.u)[k]?.[0]))));
  const z = E.zmena(d, mapy, '001', '111');
  assert.ok(Math.abs(z.celkem - (obor('001').cr['111'].uvazky - obor('001').cr['111'].uvazky_predtim)) < 1, 'součet území sedí na změnu za zemi');
  assert.equal(E.zmena(d, mapy, '001', '201'), null, 'VoZP loňský stav neuvádí');
  const v = E.vek(d, mapy, '001');
  assert.ok(v.rho > 0 && v.ctvrtiny.nejstarsi > v.ctvrtiny.nejmladsi);
});

test('renderer: všechny sekce u všech oborů, mapa má plochu pro každé území a tabulku', () => {
  assert.equal(stupen(0, [0, 20]), 0); assert.equal(stupen(21, [0, 20]), 2);
  assert.equal((mapaSvg(geo, 'okres', new Map(), { popis: 'x' }).match(/class="zpm-u zpm-na"/g) || []).length, 77);
  for (const o of d.obory) {
    const r = renderVse(d, mapy, geo, { obor: o.id });
    for (const id of PODLE_OBORU) assert.doesNotMatch(r[id](), /undefined|NaN|\[object/, `${o.id} ${id}`);
  }
  const r = renderVse(d, mapy, geo);
  for (const [id, f] of Object.entries(r)) assert.doesNotMatch(f(), /undefined|NaN|\[object/, id);
  assert.equal((r.zpmSedm().match(/<svg/g) || []).length, 7);
  assert.match(r.zpmLide(), /<details class="zpc-acc"><summary>Všeobecné praktické lékařství: všechna území · 206/);
  for (const k of d.zp_s_daty) for (const s of [{ nuly: k }, { kmen: k }]) assert.doesNotMatch(renderVse(d, mapy, geo, s)[s.nuly ? 'zpmNuly' : 'zpmKmen'](), /undefined|NaN/);
  assert.equal((volbaOboruHtml(d).match(/<option/g) || []).length, 48);
});

test('články série „Kde pojišťovny hledají lékaře“: zapečené grafy sedí na data a nevedou za heslo', async () => {
  const { CLANKY, doplnGrafy, pulka } = await import('../scripts/build-grafy-zpravy-siti.mjs');
  assert.equal(pulka('M10 10l3 1 3 1-6-2z'), 'M5 5l2 1 1 0-3-1z');
  const registr = cti('data/articles.json').articles;
  for (const c of CLANKY) {
    const html = fs.readFileSync(path.join(ROOT, c), 'utf8');
    assert.equal(doplnGrafy(html), html, `${c}: node scripts/build-grafy-zpravy-siti.mjs`);
    assert.doesNotMatch(html, /href="(?:data\/)?pojistovn[ya][^"]*"/, `${c}: srovnávač je pod heslem`);
    assert.doesNotMatch(html, /undefined|NaN|\[object/, c);
    assert.match(html, /členem Správní rady VZP ČR/, `${c}: přiznaný střet zájmů vydavatele`);
    const ids = new Set([...html.matchAll(/ id="(u[okr]\d+)"/g)].map((m) => m[1]));
    for (const m of html.matchAll(/href="#(u[okr]\d+)"/g)) assert.ok(ids.has(m[1]), `${c}: chybí hranice ${m[1]}`);
    // Vydat článek s nevyplněným místem nejde
    if (/DOPLNIT/.test(html)) assert.ok(registr.find((a) => a.slug === c)._review_note, `${c}: DOPLNIT jen v zadrženém článku`);
  }
});
