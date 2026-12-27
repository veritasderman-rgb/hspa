#!/usr/bin/env node
// Druhý, nezávisle napsaný přepočet sady ukazatele-leky-organy a kontroly proti webu a číslům třetích stran.
//   node ingest/vypocty/ukazatele-leky-organy/kontrola.mjs [--zapis]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TADY = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TADY, '..', '..', '..');
const radky = jm => fs.readFileSync(path.join(TADY, 'vstup', jm), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(','));
const n = Number;

export function spocitej() {
  const lide = {}; for (const [s, r, o] of radky('obyvatele.csv')) (lide[s] ??= {})[r] = n(o);
  const leky = radky('leky.csv');
  const davka = new Map(leky.filter(r => r[3]).map(r => [r[2], n(r[3])]));
  // dodávky a vratky zvlášť, vratky v absolutní hodnotě → čistý odběr je rozdíl
  const cisty = skupina => {
    const dod = {}, vrat = {};
    for (const [rok, atc, kod, ddd, pohyb, , bal] of leky) if (atc.startsWith(skupina)) { const c = pohyb === 'D' ? dod : vrat; c[rok] = (c[rok] || 0) + Math.abs(n(bal)) * (n(ddd) || davka.get(kod) || 0); }
    return Object.fromEntries(Object.keys(dod).map(r => [r, dod[r] - (vrat[r] || 0)]));
  };
  const dnu = r => (Date.UTC(n(r) + 1, 0, 1) - Date.UTC(n(r), 0, 1)) / 864e5;
  const lek = sk => Object.fromEntries(Object.entries(cisty(sk)).map(([r, v]) => [r, 1000 * v / (lide.prumer[r] * dnu(r))]));
  const rec = {}; for (const [r, , d, b] of radky('recepty.csv')) (rec[r] ??= { predpis: 0, vydej: 0 })[d] += n(b);
  const org = nazev => Object.fromEntries(radky('organy.csv').filter(r => r[1] === nazev).map(([r, , p]) => [r, 1e6 * n(p) / lide['1_1'][r]]));
  return {
    cisty,
    rady: {
      spotreba_antidiabetik: [1, lek('A10')], pouzivani_antidepresiv: [1, lek('N06A')], spotreba_opioidu: [1, lek('N02A')],
      nevydana_baleni_leku_pct: [1, Object.fromEntries(Object.entries(rec).map(([r, x]) => [r, 100 - 100 * x.vydej / x.predpis]))],
      tbc_uspesnost_lecby: [1, Object.fromEntries(radky('tuberkuloza.csv').map(x => [x[0], 100 * n(x[3]) / n(x[2])]))],
      transplantace_per_milion: [0, org('Transplantace orgánů')],
      zemreli_darci_organu_pmp: [1, org('Zemřelí dárci orgánů - celkem')],
      zijici_darci_ledvin_pmp: [1, org('transplantace ledvin od žijících dárců')],
    },
  };
}

// Spotřeba za Česko, kterou OECD zveřejňuje (Health Statistics, PH_CON; opis z metodických karet, u antidepresiv jen rok 2023)
const OECD = { spotreba_antidiabetik: { 2021: 97.5, 2022: 99.3, 2023: 100.8, 2024: 107.1 }, pouzivani_antidepresiv: { 2023: 75.3 } };

export function kontroly() {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ukazatele-leky-organy.json'), 'utf8'));
  const { rady, cisty } = spocitej(); const vys = []; const add = (nazev, ok, detail) => vys.push({ nazev, ok, detail });
  let k = 0; const roz = [];
  for (const [id, [mist, rada]] of Object.entries(rady)) {
    if (Object.keys(rada).length !== data.ukazatele[id]?.rada.length) roz.push(`${id}: jiný počet let`);
    for (const r of data.ukazatele[id]?.rada || []) { k += 1; if (Math.abs(rada[r.rok] - r.hodnota) > 0.5 / 10 ** mist + 1e-6) roz.push(`${id} ${r.rok}: ${r.hodnota} × ${rada[r.rok]}`); }
  }
  add('Druhý přepočet dá stejná čísla', !roz.length, `porovnáno ${k} hodnot, rozdílů ${roz.length} ${roz.slice(0, 5).join('; ')}`.trim());
  const ind = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'indicators.json'), 'utf8')).indicators.map(i => [i.id, i]));
  const web = Object.entries(data.ukazatele).filter(([id, x]) => { const r = x.rada.filter(q => q.rok >= x.zobrazit_od && q.rok <= x.zobrazit_do); const i = ind[id]; return i.value !== r.at(-1).hodnota || i.year !== r.at(-1).rok || JSON.stringify(i.trend.map(t => [t.year, t.value])) !== JSON.stringify(r.map(q => [q.rok, q.hodnota])); }).map(([id]) => id);
  add('Web ukazuje spočtené řady', !web.length, `rozdílů ${web.length} ${web.join(', ')}`.trim());
  const leky = radky('leky.csv');
  add('Vratky mají ve zdroji vždy záporné znaménko (odečíst je podruhé by je přičetlo)', leky.every(r => (r[4] === 'V') === (n(r[6]) < 0 || r[5] === 'zaporne')), `${leky.filter(r => r[4] === 'V').length} řádků vratek`);
  const bez = new Set(data.kody_bez_denni_davky); let ch = 0, vs = 0; for (const r of leky) { vs += Math.abs(n(r[6])); if (bez.has(r[2])) ch += Math.abs(n(r[6])); }
  add('Balení bez známé denní dávky je pod 0,5 %', ch / vs < 0.005, `${(100 * ch / vs).toFixed(2)} %`);
  const od = Object.entries(OECD).flatMap(([id, x]) => Object.entries(x).map(([r, v]) => 100 * (rady[id][1][r] / v - 1)));
  add('Léky se od hodnot OECD za Česko liší nejvýš o 2 %', od.every(x => Math.abs(x) <= 2), od.map(x => x.toFixed(1)).join(' · '));
  const o = radky('organy.csv'); const h = (nz, r) => n(o.find(x => x[0] === r && x[1] === nz)?.[2] || 0); const roky = [...new Set(o.map(x => x[0]))];
  const spatne = roky.filter(r => h('Zemřelí dárci orgánů - celkem', r) + h('Žijící dárci orgánů', r) !== h('Dárci orgánů (zemřelí + žijící) - celkem', r) + (r === '2014' ? 1 : 0) // KST má v roce 2014 v součtu 327 místo 328
    || h('transplantace ledvin od kadaverozních dárců', r) + h('transplantace ledvin od žijících dárců', r) !== h('Transplantace ledvin- celkem', r)
    || ['ledvin-', 'srdce -', 'jater -', 'plic -', 'pankreatu -', 'Langerhansových ostrůvků -', 'tenkého střeva -', 'dělohy -'].reduce((a, x) => a + h(`Transplantace ${x} celkem`, r), 0) !== h('Transplantace orgánů', r));
  add('Tabulka KST: součty dárců, ledvin a všech orgánů sedí', !spatne.length, `${roky.length} let, nesedí ${spatne.join(', ') || 'žádný'}; v roce 2014 má KST v celkovém součtu dárců o jednoho méně, ukazatele z toho řádku nečerpají`);
  const tb = radky('tuberkuloza.csv').filter(x => Math.round(100 * n(x[3]) / n(x[2])) !== n(x[7])).map(x => x[0]);
  add('Tuberkulóza: celá procenta souhlasí s údajem WHO', !tb.length, `nesedí ${tb.join(', ') || 'žádný rok'}`);
  add('Recepty: všech 12 měsíců předpisu i výdeje každý rok', radky('recepty.csv').length === 96, `${radky('recepty.csv').length} souborů`);
  const c = data.slozeni.A10.ddd; const a10 = cisty('A10');
  add('Složení skupiny A10 vychází ze stejného objemu', Object.entries(c).every(([r, v]) => Math.abs(a10[r] - v) < 1), `${Object.keys(c).length} let`);
  return vys;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const v = kontroly();
  for (const x of v) console.log(`${x.ok ? 'OK   ' : 'CHYBA'} ${x.nazev} — ${x.detail}`);
  if (process.argv.includes('--zapis')) fs.writeFileSync(path.join(TADY, 'protokol.md'), `# Protokol kontroly\n\nGeneruje \`node ingest/vypocty/ukazatele-leky-organy/kontrola.mjs --zapis\`.\n\n| Kontrola | Výsledek | Detail |\n|---|---|---|\n${v.map(x => `| ${x.nazev} | ${x.ok ? 'v pořádku' : 'CHYBA'} | ${x.detail} |`).join('\n')}\n`);
  if (v.some(x => !x.ok)) process.exit(1);
}
