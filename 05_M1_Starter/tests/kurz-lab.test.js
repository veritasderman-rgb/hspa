// Laboratoře kurzu (data/kurz-laboratore.json, src/kurz-lab-*.js).
// 1) Model šíření: shoda s jádrem výukové aplikace Nedovařený tapír (uložené
//    výstupy v tests/fixtures/kurz-lab-tapir.json) a invarianty modelu.
// 2) Data laboratoří: struktura, zdroje, jednoznačnost úloh a otázek.
// 3) Čisté funkce rozhraní: podíly nemocných, úlohy, stav rozehrané hry.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  simuluj, krokSEIR, pocatecniStav, parametry, efektivniR, prahImunity, konecnaVelikost, nasobekOpatreni, VYCHOZI,
} from '../src/kurz-lab-seir.js';
import {
  LABORATORE, KLIC_LAB, labyLekce, validujLaboratore, podilyJidla, vyhodnotUlohu, vychoziNastaveni, ocistiNastaveni,
  parametryModelu, prazdnyStavOhniska, ocistiStavOhniska, zapisOdpoved, krokHotov, odemcenyKrok, skoreOhniska,
  rozhodnutiKroku, nactiLab, zapisLab, sOdkazy, cele, desetinne, procenta,
} from '../src/kurz-lab-engine.js';
import { labHtml } from '../src/kurz-lab.js';
import { blokyKroku, krivkaSvg } from '../src/kurz-lab-ohnisko.js';
import { grafSvg, hezkyStrop } from '../src/kurz-lab-sireni.js';
import { SITEMAP_EXCLUDED, STATIC_PAGES } from '../scripts/generate-sitemap.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cti = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const data = cti('data/kurz-laboratore.json');
const tapir = cti('tests/fixtures/kurz-lab-tapir.json');
const sireni = data.laboratore['kurz-lab-sireni'];
const ohnisko = data.laboratore['kurz-lab-ohnisko'];
const blizko = (a, b, tol, zprava) => assert.ok(Math.abs(a - b) <= tol, `${zprava}: ${a} vs ${b} (tolerance ${tol})`);

/* ---------- model: shoda s jádrem Tapíra ---------- */

test('model: denní krok dává stejné výsledky jako jádro Tapíra na osmi sadách parametrů', () => {
  assert.ok(tapir.sady.length >= 8);
  const funkce = new Set(tapir.sady.map(s => s.funkce));
  for (const f of ['runSEIR', 'stepSEIR', 'stepSEIRV']) assert.ok(funkce.has(f), `chybí sada pro ${f}`);
  for (const s of tapir.sady) {
    const r = simuluj(s.parametry);
    assert.equal(r.parametry.krokuZaDen, 1, 'srovnává se denní krok');
    for (const v of s.vzorky) {
      const d = r.rada[v.den];
      for (const k of ['S', 'E', 'I', 'R', 'V', 'nove']) {
        blizko(d[k], v[k], 1e-9 * Math.max(1, Math.abs(v[k])), `${s.id}, den ${v.den}, ${k}`);
      }
      if (v.reff !== null) blizko(d.reff, v.reff, 1e-9, `${s.id}, den ${v.den}, Reff`);
    }
    blizko(r.souhrn.vrchol, s.vrchol, 1e-9 * s.vrchol, `${s.id}: vrchol`);
    assert.equal(r.souhrn.denVrcholu, s.denVrcholu, `${s.id}: den vrcholu`);
    const konec = r.rada[r.rada.length - 1];
    for (const k of ['S', 'R', 'V']) blizko(konec[k], s.konec[k], 1e-9 * Math.max(1, s.konec[k]), `${s.id}: konec ${k}`);
  }
});

/* ---------- model: invarianty ---------- */

const SADY = [
  {}, { r0: 0.8 }, { r0: 1.2, dny: 2000 }, { r0: 5, imunni: 0.3 }, { r0: 15, imunni: 0.9, krokuZaDen: 4 },
  { r0: 18, krokuZaDen: 1 }, { r0: 3, opatreni: { od: 20, do: 80, sila: 0.7 } }, { r0: 4, ockovani: { podil: 0.5, ucinnost: 0.8 }, krokuZaDen: 8 },
  { populace: 500, nakazlivi0: 500 }, { r0: 2, latence: 0.5, nakazlivost: 0.5, krokuZaDen: 1 },
];

test('model: populace se zachovává a žádná skupina není záporná', () => {
  for (const p of SADY) {
    const r = simuluj(p);
    for (const d of r.rada) {
      const soucet = d.S + d.E + d.I + d.R + d.V;
      blizko(soucet, r.parametry.populace, 1e-6 * r.parametry.populace, `součet skupin (${JSON.stringify(p)}, den ${d.den})`);
      for (const k of ['S', 'E', 'I', 'R', 'V']) assert.ok(d[k] >= 0, `${k} < 0 (${JSON.stringify(p)}, den ${d.den})`);
    }
    // Vnímavých nepřibývá, uzdravených neubývá.
    for (let i = 1; i < r.rada.length; i++) {
      assert.ok(r.rada[i].S <= r.rada[i - 1].S + 1e-9);
      assert.ok(r.rada[i].R >= r.rada[i - 1].R - 1e-9);
    }
  }
});

test('model: práh R = 1 odděluje růst od poklesu', () => {
  for (const r0 of [1.5, 2.5, 4, 12, 18]) {
    const prah = prahImunity(r0);
    const pod = simuluj({ r0, imunni: prah - 0.03, krokuZaDen: 4 });
    const nad = simuluj({ r0, imunni: prah + 0.03, krokuZaDen: 4 });
    assert.ok(pod.souhrn.roste, `R0 ${r0}: pod prahem imunity má nákaza růst`);
    assert.ok(pod.souhrn.vrchol > VYCHOZI.nakazlivi0 * 1.05, `R0 ${r0}: pod prahem má být vrchol nad počátkem`);
    assert.ok(!nad.souhrn.roste, `R0 ${r0}: nad prahem nákaza neroste`);
    assert.equal(nad.souhrn.denVrcholu, 0, `R0 ${r0}: nad prahem je nejvíc nakažlivých hned na začátku`);
    blizko(efektivniR(r0, prah), 1, 1e-12, 'R na prahu');
  }
  assert.equal(prahImunity(1), 0);
  assert.equal(prahImunity(0.5), 0);
  blizko(prahImunity(12), 0.9167, 5e-4, 'práh pro R0 = 12');
  blizko(prahImunity(18), 0.9444, 5e-4, 'práh pro R0 = 18');
  // Imunita a opatření se násobí.
  blizko(efektivniR(3, 0.5, 1 / 3), 1, 1e-12, 'R0 3, polovina imunních, třetinové opatření');
});

test('model: konečná velikost odpovídá teorii a s jemnějším krokem se k ní blíží', () => {
  blizko(konecnaVelikost(2), 0.7968, 1e-4, 'teorie pro R0 = 2');
  blizko(konecnaVelikost(3), 0.9405, 1e-4, 'teorie pro R0 = 3');
  assert.equal(konecnaVelikost(0.9), 0);
  assert.equal(konecnaVelikost(3, 0.3), 0, 'pod prahem se epidemie nerozvine');
  for (const [r0, s0] of [[1.5, 1], [2.5, 1], [3, 1], [3, 0.6], [5, 0.5]]) {
    const teorie = konecnaVelikost(r0, s0);
    const p = { r0, imunni: 1 - s0, populace: 1e7, nakazlivi0: 1, dny: 3000 };
    const hruby = simuluj({ ...p, krokuZaDen: 1 }).souhrn.nakazenoPodil;
    const jemny = simuluj({ ...p, krokuZaDen: 24 }).souhrn.nakazenoPodil;
    blizko(jemny, teorie, 0.003, `R0 ${r0}, vnímaví ${s0}: jemný krok`);
    blizko(hruby, teorie, 0.03, `R0 ${r0}, vnímaví ${s0}: denní krok`);
    assert.ok(Math.abs(jemny - teorie) <= Math.abs(hruby - teorie) + 1e-6, 'jemnější krok není dál od teorie');
  }
});

test('model: opatření snižuje vrchol, pozdější opatření ho snižuje méně, vstupy se ořezávají', () => {
  const bez = simuluj({ r0: 2.5 }).souhrn;
  const drive = simuluj({ r0: 2.5, opatreni: { od: 20, do: 365, sila: 0.65 } }).souhrn;
  const pozdeji = simuluj({ r0: 2.5, opatreni: { od: 27, do: 365, sila: 0.65 } }).souhrn;
  assert.ok(drive.vrchol < pozdeji.vrchol && pozdeji.vrchol < bez.vrchol);
  assert.ok(drive.nakazeno < pozdeji.nakazeno && pozdeji.nakazeno < bez.nakazeno);
  assert.equal(nasobekOpatreni({ od: 10, do: 20, sila: 0.4 }, 9), 1);
  assert.equal(nasobekOpatreni({ od: 10, do: 20, sila: 0.4 }, 10), 0.6);
  assert.equal(nasobekOpatreni({ od: 10, do: 20, sila: 0.4 }, 21), 1);
  const q = parametry({ r0: -3, imunni: 7, populace: 'x', krokuZaDen: 1000, opatreni: { sila: 5 } });
  assert.deepEqual([q.r0, q.imunni, q.populace, q.krokuZaDen, q.opatreni.sila], [0, 1, VYCHOZI.populace, 48, 1]);
  const s = pocatecniStav({ populace: 1000, nakazlivi0: 10, imunni: 0.5, ockovani: { podil: 0.2, ucinnost: 1 } });
  assert.deepEqual(s, { S: 290, E: 0, I: 10, R: 500, V: 200 });
  // Krok vstup nemění a je deterministický.
  const stav = { S: 990, E: 0, I: 10, R: 0, V: 0 };
  const a = krokSEIR(stav, { beta: 1, sigma: 0.5, gamma: 0.3 });
  assert.deepEqual(stav, { S: 990, E: 0, I: 10, R: 0, V: 0 });
  assert.deepEqual(a, krokSEIR(stav, { beta: 1, sigma: 0.5, gamma: 0.3 }));
});

/* ---------- data ---------- */

test('data laboratoří projdou validací a validátor chytá chyby', () => {
  assert.deepEqual(validujLaboratore(data), []);
  const kopie = () => JSON.parse(JSON.stringify(data));
  const rozbij = (uprav, vzor) => {
    const d = kopie(); uprav(d.laboratore);
    const chyby = validujLaboratore(d);
    assert.ok(chyby.some(c => vzor.test(c)), `čekána chyba ${vzor}, je: ${chyby.join(' | ') || 'žádná'}`);
  };
  rozbij((l) => { l['kurz-lab-ohnisko'].kroky[2].otazky[0].opora = 'hlaseni'; }, /neopírá o dokument téhož kroku/);
  rozbij((l) => { l['kurz-lab-ohnisko'].kroky[0].otazky[0].moznosti[1].spravne = true; }, /právě jednu správnou/);
  rozbij((l) => { l['kurz-lab-ohnisko'].kroky[4].tabulka.osoby.push({ id: 'navic', role: 'x', nemocny: false, dolozeno: false, jedl: [] }); }, /11 osob/);
  rozbij((l) => { l['kurz-lab-ohnisko'].kroky[4].tabulka.poznamka = 'Tabulka podle zprávy.'; }, /označena jako cvičná/);
  rozbij((l) => { for (const i of [0, 1, 2]) l['kurz-lab-ohnisko'].kroky[4].tabulka.osoby[i].jedl = ['voda', 'mleko']; }, /největším rozdílem|příliš malý/);
  rozbij((l) => { l['kurz-lab-ohnisko'].kroky[0].dokumenty[0].odstavce.push('Viz [9].'); }, /neexistující zdroj \[9\]/);
  rozbij((l) => { l['kurz-lab-ohnisko'].krivka.pripady.pop(); }, /šest případů/);
  rozbij((l) => { l['kurz-lab-sireni'].upozorneni = 'Model ukazuje, co se stane, když se nákaza začne šířit v populaci.'; }, /ilustrace, ne předpověď/);
  rozbij((l) => { l['kurz-lab-sireni'].ulohy[0].zamceno = ['imunni']; }, /potřebný posuvník imunni je zamčený/);
  rozbij((l) => { delete l['kurz-lab-sireni']; }, /chybí laboratoř kurz-lab-sireni/);
});

test('laboratoře nejmenují nikoho navíc a čísla případu sedí napříč daty', () => {
  const text = JSON.stringify(ohnisko);
  // Jmenována smí být jen kuchařka a autoři zdrojů; smyšlená jména členů domácnosti z původní hry jsou pryč.
  for (const jmeno of ['Warren', 'Margaret', 'Helen', 'Bessie', 'Patrick', 'Katherine', 'Thompson', 'Baker', 'Biggs', 'Jenkins']) {
    assert.ok(!text.includes(jmeno), `v datech zůstalo jméno ${jmeno}`);
  }
  assert.equal((text.match(/Mary Mallon/g) || []).length, 2, 'kuchařka je jmenována jednou v textu a jednou v titulu zdroje');
  const t = ohnisko.kroky.find(k => k.tabulka).tabulka;
  assert.equal(t.osoby.length, 11);
  assert.equal(t.osoby.filter(o => o.nemocny).length, 6);
  // Nemocní v tabulce = role, které uvádí zpráva; cvičné osoby jsou jen mezi zdravými.
  assert.ok(t.osoby.filter(o => o.nemocny).every(o => o.dolozeno));
  assert.equal(t.osoby.filter(o => !o.dolozeno).length, 4);
  assert.equal(ohnisko.krivka.pripady.filter(p => p.dolozeno).length, 2, 'doložený je jen první a poslední den');
  assert.equal(ohnisko.krivka.pripady[0].den, '1906-08-27');
  assert.equal(ohnisko.krivka.pripady.at(-1).den, '1906-09-03');
  assert.equal(ohnisko.kroky.find(k => k.domacnosti).domacnosti.radky.length, 7, 'sedm domácností s tyfem');
  // Hodnoty nemocí v Laboratoři šíření: jen spalničky 12–18 jako v lekci.
  const s = JSON.stringify(sireni);
  for (const slovo of ['covid', 'chřipk', 'ebol', 'neštovic']) assert.ok(!s.toLowerCase().includes(slovo), `šíření zmiňuje ${slovo}`);
  assert.deepEqual(sireni.ulohy[0].cil.hodnoty, [12, 18]);
});

test('seznam LABORATORE, blok lekce a stránka laboratoří', () => {
  assert.deepEqual(Object.keys(data.laboratore).sort(), Object.keys(LABORATORE).sort());
  assert.deepEqual(labyLekce('epidemiologie-nakazy', 3), ['kurz-lab-ohnisko', 'kurz-trasovani']);
  assert.deepEqual(labyLekce('epidemiologie-nakazy', 5), ['krizovy-stab']);
  assert.deepEqual(labyLekce('epidemiologie-nakazy', 4), ['kurz-lab-sireni']);
  assert.deepEqual(labyLekce('penize', 1), []);
  for (const id of Object.keys(LABORATORE)) {
    const html = labHtml(id);
    assert.ok(html.includes(`data-lab="${id}"`));
    // Laboratoř v lekci má tlačítko a plochu; hra na samostatné stránce jen odkaz na existující stránku.
    if (LABORATORE[id].stranka) {
      assert.ok(html.includes(`href="${LABORATORE[id].stranka}"`) && !html.includes('data-lab-start'));
      assert.ok(fs.existsSync(path.join(ROOT, LABORATORE[id].stranka)), `${LABORATORE[id].stranka} neexistuje`);
    } else assert.ok(html.includes('data-lab-start') && html.includes('data-lab-plocha'));
    assert.ok(/Na certifikát nemá vliv/.test(html));
  }
  assert.equal(labHtml('neznama'), '');
  const stranka = fs.readFileSync(path.join(ROOT, 'kurz-laborator.html'), 'utf8');
  assert.ok(/<meta name="robots" content="noindex/.test(stranka), 'dočasná stránka je noindex');
  assert.equal(SITEMAP_EXCLUDED['/kurz-laborator.html']?.typ, 'noindex');
  assert.ok(!STATIC_PAGES.some(p => p.loc === '/kurz-laborator.html'));
  // Laboratoře nesmí vstupovat do postupu kurzu ani do certifikátu.
  for (const f of ['src/kurz-lab.js', 'src/kurz-lab-engine.js', 'src/kurz-lab-dom.js', 'src/kurz-lab-sireni.js', 'src/kurz-lab-ohnisko.js', 'src/kurz-laborator.js']) {
    const kod = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!/KLIC_POSTUP|kurz-postup|kurz-certifikat|document\.cookie|sessionStorage/.test(kod), `${f} sahá na postup kurzu, certifikát nebo cookies`);
  }
  assert.notEqual(KLIC_LAB, 'hspa-kurz-postup');
  // Styly: jen tokeny, žádné vlastní barvy.
  const css = fs.readFileSync(path.join(ROOT, 'src/kurz-lab.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.deepEqual(css.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi) || [], [], 'kurz-lab.css má jen barvy z tokenů');
  assert.ok(/prefers-reduced-motion/.test(css));
});

/* ---------- šíření: úlohy ---------- */

test('úlohy šíření jdou splnit posuvníky a dávají okamžitou odpověď', () => {
  const [prah, zpozdeni, sila] = sireni.ulohy;
  const n = (u, zmena) => ocistiNastaveni(sireni, { ...vychoziNastaveni(sireni, u), ...zmena });

  // Práh: R0 12 → asi 92 %, R0 18 → asi 94,5 %.
  assert.equal(vyhodnotUlohu(sireni, prah, n(prah, {})).stav, 'malo');
  assert.equal(vyhodnotUlohu(sireni, prah, n(prah, { imunni: 97 })).stav, 'moc');
  assert.equal(vyhodnotUlohu(sireni, prah, n(prah, { r0: 7 })).stav, 'mimo');
  const a = vyhodnotUlohu(sireni, prah, n(prah, { imunni: 92 }));
  assert.deepEqual([a.stav, a.cast, a.hotovo], ['ok', 12, false]);
  assert.match(a.text, /91,7 %/);
  assert.equal(vyhodnotUlohu(sireni, prah, n(prah, { imunni: 91.5 })).stav, 'malo', 'těsně pod prahem ještě ne');
  const b = vyhodnotUlohu(sireni, prah, n(prah, { r0: 18, imunni: 94.5 }), [12]);
  assert.deepEqual([b.stav, b.cast, b.hotovo], ['ok', 18, true]);
  // Text „hotovo“ odpovídá výpočtu i lekci (zhruba 92 a 94 %).
  assert.equal(Math.round(prahImunity(12) * 100), 92);
  assert.equal(Math.round(prahImunity(18) * 100), 94);
  assert.match(prah.hotovo, /92 %.*94 %/);

  // Zpoždění: opatření o týden později = vyšší a pozdější vrchol.
  const z0 = vyhodnotUlohu(sireni, zpozdeni, n(zpozdeni, {}));
  assert.deepEqual([z0.stav, z0.hotovo], ['start', false]);
  const z1 = vyhodnotUlohu(sireni, zpozdeni, n(zpozdeni, { od: 23 }));
  assert.deepEqual([z1.stav, z1.hotovo], ['malo', false]);
  const z2 = vyhodnotUlohu(sireni, zpozdeni, n(zpozdeni, { od: 27 }));
  assert.deepEqual([z2.stav, z2.hotovo], ['ok', true]);
  assert.match(z2.text, /× vyšší a přijde o \d+ (den|dny|dní) později/);
  const sim = od => simuluj(parametryModelu(sireni, n(zpozdeni, { od }))).souhrn;
  assert.ok(sim(27).vrchol > 2 * sim(20).vrchol, 'týden zpoždění má vrchol aspoň zdvojnásobit');
  assert.ok(sim(20).rPoOpatreni < 1, 'zadání tvrdí, že R klesne pod jednu');

  // Síla: R0 3, polovina imunních → stačí asi třetina.
  assert.equal(vyhodnotUlohu(sireni, sila, n(sila, {})).stav, 'malo');
  assert.equal(vyhodnotUlohu(sireni, sila, n(sila, { sila: 33 })).stav, 'malo');
  assert.deepEqual([vyhodnotUlohu(sireni, sila, n(sila, { sila: 34 })).stav, vyhodnotUlohu(sireni, sila, n(sila, { sila: 34 })).hotovo], ['ok', true]);
  assert.equal(vyhodnotUlohu(sireni, sila, n(sila, { sila: 60 })).stav, 'moc');
  blizko(efektivniR(3, 0.5), 1.5, 1e-12, 'zadání úlohy: R = 1,5');

  // Nastavení se ořezává do mezí posuvníků a drží krok.
  assert.deepEqual(ocistiNastaveni(sireni, { r0: 99, imunni: -5, od: 3.4, sila: 'x' }), { r0: 18, imunni: 0, od: 3, sila: 0 });
  assert.equal(parametryModelu(sireni, n(null, { sila: 0 })).opatreni, null);
});

test('graf šíření a křivka ohniska se vykreslí jako SVG s textovou alternativou', () => {
  const hlavni = simuluj(parametryModelu(sireni, vychoziNastaveni(sireni, sireni.ulohy[1])));
  const svg = grafSvg({ sirka: 360, hlavni, srovnani: null, opatreniOd: 20, popisSrovnani: '' });
  assert.match(svg, /<svg[^>]+role="img"[^>]+aria-label="[^"]*Vrchol/);
  assert.ok(svg.includes('kur-lab-graf-cara') && svg.includes('kur-lab-graf-vrchol') && svg.includes('opatření'));
  assert.ok(!/NaN|undefined|Infinity/.test(svg));
  assert.deepEqual([0, 7, 14790, 20000, 20001].map(hezkyStrop), [1, 10, 20000, 20000, 50000]);
  const k = krivkaSvg(ohnisko.krivka, { sirka: 340, okno: true });
  assert.equal((k.match(/kur-lab-krivka-sloupec/g) || []).length, 6 + 4, 'šest sloupců, čtyři z nich cvičné');
  assert.ok(k.includes('kur-lab-krivka-okno') && !/NaN|undefined/.test(k));
  assert.ok(!krivkaSvg(ohnisko.krivka, { sirka: 340, okno: false }).includes('kur-lab-krivka-okno'));
});

/* ---------- ohnisko ---------- */

test('podíly nemocných: zmrzlina odděluje nemocné od zdravých, voda nejde srovnat', () => {
  const t = ohnisko.kroky.find(k => k.tabulka).tabulka;
  const z = podilyJidla(t.osoby, 'zmrzlina');
  assert.deepEqual([z.jedli.nemocni, z.jedli.celkem, z.nejedli.nemocni, z.nejedli.celkem], [6, 7, 0, 4]);
  blizko(z.rozdil, 6 / 7, 1e-12, 'rozdíl u zmrzliny');
  const v = podilyJidla(t.osoby, 'voda');
  assert.deepEqual([v.jedli.celkem, v.nejedli.celkem, v.nejedli.podil, v.rozdil], [11, 0, null, null]);
  // Součet obou skupin dá u každého jídla celou domácnost a všech šest nemocných.
  for (const j of t.jidla) {
    const p = podilyJidla(t.osoby, j.id);
    assert.equal(p.jedli.celkem + p.nejedli.celkem, 11);
    assert.equal(p.jedli.nemocni + p.nejedli.nemocni, 6);
    if (j.id !== 'zmrzlina' && p.rozdil !== null) assert.ok(Math.abs(p.rozdil) < 0.25, `${j.id}: rozdíl má být malý`);
  }
  // Soper: nemocní nejedli syrové nic, co by nejedli i zdraví; ne všichni nemocní jedli škeble.
  assert.ok(t.osoby.some(o => !o.nemocny && o.jedl.includes('syrove')));
  assert.ok(t.osoby.some(o => o.nemocny && !o.jedl.includes('skeble')));
  assert.deepEqual(podilyJidla([], 'x'), { jedli: { nemocni: 0, celkem: 0, podil: null }, nejedli: { nemocni: 0, celkem: 0, podil: null }, rozdil: null });
});

test('ohnisko: otázky stojí u svých dokumentů a další blok se ukáže až po rozhodnutí', () => {
  // Původní hra měla otázky o krok posunuté za dokumenty. Tady každá otázka patří
  // k dokumentu téhož kroku a jméno kuchařky padne až v posledním bloku ověření.
  for (const k of ohnisko.kroky) {
    const bloky = blokyKroku(k);
    assert.equal(bloky.length, k.dokumenty.length);
    assert.equal(bloky.reduce((s, b) => s + b.otazky.length, 0), k.otazky.length, `krok ${k.id}: každá otázka má svůj blok`);
    assert.equal(bloky.reduce((s, b) => s + b.prvky.length, 0), (k.prvky || []).length, `krok ${k.id}: každý prvek má svůj blok`);
    assert.ok(bloky[0].otazky.length + bloky[0].prvky.length > 0 || bloky.length > 1, `krok ${k.id}: první blok nemá být slepý`);
  }
  const predJmenem = [];
  for (const k of ohnisko.kroky) {
    for (const b of blokyKroku(k)) {
      if (JSON.stringify(b.dokument).includes('Mary Mallon')) { predJmenem.push('STOP'); break; }
      predJmenem.push(...b.otazky.map(o => o.id));
    }
    if (predJmenem.includes('STOP')) break;
  }
  assert.ok(predJmenem.includes('STOP'));
  for (const id of ['o-nosic', 'o-jidlo', 'o-voda']) assert.ok(predJmenem.indexOf(id) >= 0 && predJmenem.indexOf(id) < predJmenem.indexOf('STOP'), `${id} má přijít před jménem`);
  // Kroky odpovídají krokům z lekce v jejím pořadí.
  assert.deepEqual(ohnisko.kroky.map(k => k.id), ['potvrdit', 'definice', 'popis', 'hypoteza', 'overeni', 'opatreni']);
});

test('ohnisko: stav hry, odemykání kroků, skóre a uložení', () => {
  let s = prazdnyStavOhniska();
  assert.equal(odemcenyKrok(ohnisko, s), 0);
  const o1 = ohnisko.kroky[0].otazky[0];
  const spatna = o1.moznosti.findIndex(m => !m.spravne);
  const dobra = o1.moznosti.findIndex(m => m.spravne);
  s = zapisOdpoved(s, o1.id, spatna, false);
  assert.equal(krokHotov(ohnisko.kroky[0], s), false, 'špatná odpověď krok neodemkne');
  s = zapisOdpoved(s, o1.id, dobra, true);
  assert.deepEqual(s.odpovedi[o1.id], { prvni: spatna, posledni: dobra, hotovo: true, napoprve: false });
  assert.equal(odemcenyKrok(ohnisko, s), 1);
  assert.equal(zapisOdpoved(s, o1.id, spatna, false), s, 'hotová otázka se nepřepisuje');

  // Projdi celou hru správně napoprvé (kromě první otázky).
  for (const k of ohnisko.kroky) {
    for (const v of k.vylouceni || []) s = zapisOdpoved(s, `v-${v.id}`, v.verdikt, true);
    for (const o of k.otazky) {
      if (o.id === o1.id) continue;
      s = o.bez_hodnoceni ? zapisOdpoved(s, o.id, 1, null) : zapisOdpoved(s, o.id, o.moznosti.findIndex(m => m.spravne), true);
    }
  }
  assert.equal(odemcenyKrok(ohnisko, s), ohnisko.kroky.length, 'po všech rozhodnutích je odemčené shrnutí');
  const skore = skoreOhniska(ohnisko, s);
  const hodnocenych = ohnisko.kroky.flatMap(rozhodnutiKroku).filter(r => r.hodnoceno).length;
  assert.deepEqual(skore, { napoprve: hodnocenych - 1, celkem: hodnocenych });
  assert.equal(hodnocenych, 15, '10 hodnocených otázek a 5 podezřelých');
  // Otázku bez hodnocení lze měnit a do skóre nevstupuje.
  const volna = ohnisko.kroky.flatMap(k => k.otazky).find(o => o.bez_hodnoceni);
  assert.equal(zapisOdpoved(s, volna.id, 2, null).odpovedi[volna.id].posledni, 2);

  // Uložení a načtení přes úložiště; vadná data nic nerozbijí.
  const pamet = new Map();
  const storage = { getItem: k => (pamet.has(k) ? pamet.get(k) : null), setItem: (k, v) => pamet.set(k, v) };
  storage.setItem(KLIC_LAB, JSON.stringify(zapisLab(nactiLab(storage), 'kurz-lab-ohnisko', { ...s, krok: 4, jidlo: 'zmrzlina' })));
  const zpet = ocistiStavOhniska(ohnisko, nactiLab(storage)['kurz-lab-ohnisko']);
  assert.equal(zpet.krok, 4);
  assert.equal(zpet.jidlo, 'zmrzlina');
  assert.deepEqual(zpet.odpovedi, s.odpovedi);
  assert.deepEqual(ocistiStavOhniska(ohnisko, { v: 1, krok: 5, odpovedi: { cizi: { hotovo: true } }, jidlo: 'rum' }), prazdnyStavOhniska(), 'krok nad odemčený, cizí otázka a neznámé jídlo se zahodí');
  assert.deepEqual(ocistiStavOhniska(ohnisko, 'nesmysl'), prazdnyStavOhniska());
  storage.setItem(KLIC_LAB, '{rozbité');
  assert.deepEqual(nactiLab(storage), {});
  assert.deepEqual(nactiLab(null), {});
  assert.deepEqual(nactiLab({ getItem() { throw new Error('zakázáno'); } }), {});
});

test('pomocné funkce: čísla česky a odkazy na zdroje', () => {
  assert.equal(cele(14790.2).replace(/\s/g, ' '), '14 790');
  assert.equal(desetinne(1.25, 2), '1,25');
  assert.equal(procenta(6 / 7), '86\u00a0%', 'číslo a procento drží pohromadě (nezlomitelná mezera)');
  const html = sOdkazy('Zpráva <b> [1] a [9].', 'kurz-lab-ohnisko', [1, 2]);
  assert.ok(html.includes('href="#kurz-lab-ohnisko-zdroj-1"') && html.includes('&lt;b&gt;') && html.includes('[9]'));
});

test('laboratoř ohniska: po výběru jídla se živá oblast plní až z překresleného srovnání', async () => {
  const { readFileSync } = await import('node:fs');
  const zdroj = readFileSync(new URL('../src/kurz-lab-ohnisko.js', import.meta.url), 'utf8');
  const od = zdroj.indexOf('if (b.dataset.jidlo) {');
  assert.ok(od > 0, 'větev výběru jídla existuje');
  const vetev = zdroj.slice(od, zdroj.indexOf('return;', od));
  const kresli = vetev.indexOf('kresli(');
  const cteni = vetev.indexOf("querySelector('[data-podily]')");
  assert.ok(kresli > 0 && cteni > kresli, 'srovnání se čte až po kresli()');
  assert.ok(!/kresli\(\{[^)]*ohlas:[^)]*data-podily/.test(vetev), 'text srovnání se nepředává do kresli() jako argument (vyhodnotil by se před překreslením)');
  assert.ok(/hlaseni\.textContent = telo\.querySelector\('\[data-podily\]'\)/.test(vetev));
});

test('sOdkazy: dva zdroje těsně za sebou se spojí čárkou, oddělené textem zůstanou bez ní', () => {
  const vedle = sOdkazy('Tyfem [1][3].', 'kurz-lab-ohnisko', [1, 2, 3]);
  assert.equal((vedle.match(/<sup /g) || []).length, 1);
  assert.match(vedle, />1<\/a>, <a class="kur-ref" href="#kurz-lab-ohnisko-zdroj-3"/);
  const zvlast = sOdkazy('Domě [2]. Soper [3].', 'kurz-lab-ohnisko', [1, 2, 3]);
  assert.equal((zvlast.match(/<sup /g) || []).length, 2);
  assert.doesNotMatch(zvlast, /<\/a>, /);
});
