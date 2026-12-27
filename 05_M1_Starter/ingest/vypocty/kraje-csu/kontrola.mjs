#!/usr/bin/env node
// Druhý, nezávisle napsaný přepočet sady kraje-csu (hlavní výpočet: vypocet.py) a kontrola proti cizím číslům.
//   node ingest/vypocty/kraje-csu/kontrola.mjs           zkontroluje a při chybě skončí kódem 1
//   node ingest/vypocty/kraje-csu/kontrola.mjs --zapis   navíc přepíše protokol.md
// Čte jen vstup/*.csv, nic nestahuje, takže běží i v testech (tests/vypocty-kraje.test.js).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TADY = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TADY, '..', '..', '..');
const KRAJE = ['CZ010', 'CZ020', 'CZ031', 'CZ032', 'CZ041', 'CZ042', 'CZ051', 'CZ052', 'CZ053', 'CZ063', 'CZ064', 'CZ071', 'CZ072', 'CZ080'];
// Váhy evropské standardní populace 2013 podle dolní hranice skupiny.
const VAHY = new Map([[0, 1000], [1, 4000], [5, 5500], [10, 5500], [15, 5500], [20, 6000], [25, 6000], [30, 6500], [35, 7000], [40, 7000], [45, 7000],
  [50, 7000], [55, 6500], [60, 6000], [65, 5500], [70, 5000], [75, 4000], [80, 2500], [85, 1500], [90, 800], [95, 200]]);

const csv = jm => {
  const [h, ...r] = fs.readFileSync(path.join(TADY, 'vstup', jm), 'utf8').trim().split('\n').map(x => x.split(','));
  return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]])));
};
const mapa = (radky, klic, hod) => new Map(radky.map(r => [klic(r), Number(r[hod])]));
const kolem = (a, mist) => Math.round((a + Number.EPSILON) * 10 ** mist) / 10 ** mist;

export function spocitej() {
  const umrti = mapa(csv('umrti.csv'), r => [r.rok, r.uzemi, r.pricina, r.vek === 'Celkem' ? 'vse' : parseInt(r.vek, 10)].join('|'), 'zemreli');
  const lide = new Map(); // rok|území|pohlaví|dolní hranice věku
  for (const r of csv('obyvatele.csv')) {
    const v = Number(r.vek); const d = v >= 95 ? 95 : v === 0 ? 0 : v < 5 ? 1 : v - (v % 5);
    for (const klic of [`${r.k_31_12}|${r.uzemi}|${r.pohlavi}|${d}`, `${r.k_31_12}|${r.uzemi}|${r.pohlavi}|vse`]) lide.set(klic, (lide.get(klic) || 0) + Number(r.obyvatel));
  }
  const nar = mapa(csv('narozeni.csv'), r => `${r.rok}|${r.uzemi}`, 'zive_narozeni');
  const nad = mapa(csv('nadeje.csv'), r => `${r.zdroj}|${r.obdobi}|${r.uzemi}|${r.pohlavi}`, 'nadeje_doziti');
  const ucty = mapa(csv('ucty.csv'), r => `${r.rok}|${r.uzemi}`, 'cisty_disponibilni_duchod_kc_na_obyvatele');
  const chud = mapa(csv('chudoba.csv'), r => `${r.rok}|${r.region_soudrznosti}`, 'mira_ohrozeni_prijmovou_chudobou');
  const roc = mapa(csv('rocenka.csv'), r => `${r.tabulka}|${r.uzemi}|${r.ukazatel}`, 'hodnota');

  // u = jedno území nebo seznam krajů (region soudržnosti)
  const secti = (us, f) => [us].flat().reduce((s, u) => s + f(u), 0);
  const osobo = (roky, us, d, p = '0') => roky.reduce((s, y) => s + secti(us, u => 0.5 * lide.get(`${y - 1}|${u}|${p}|${d}`) + 0.5 * lide.get(`${y}|${u}|${p}|${d}`)), 0);
  const zem = (roky, us, pr, d) => roky.reduce((s, y) => s + secti(us, u => umrti.get([y, u, pr, d].join('|'))), 0);
  const mira = (roky, us, pr, strop = Infinity, nasob = () => 1) => {
    let cit = 0; let vahy = 0;
    for (const [d, w] of VAHY) { if (d >= strop) continue; vahy += w; cit += w * nasob(d) * (zem(roky, us, pr, d) / osobo(roky, us, d)); }
    return 1e5 * cit / vahy;
  };
  const stredVeku = d => (d === 0 ? 0.5 : d === 1 ? 3 : d + 2.5);
  const na = (u, k) => roc.get(`27.101|${u}|${k}`);

  const f = {
    nadeje_doziti_total_kraje: [1, u => nad.get(`oecd|2024|${u}|0`)],
    nadeje_doziti_zeny: [1, u => nad.get(`csu|${u === 'CZ' ? 2025 : '2024-2025'}|${u}|2`)],
    mortalita_kvn_kraje: [1, u => mira([2024], u, 'I00TI99')],
    mortalita_onkologicka_kraje: [1, u => mira([2024], u, 'C00TC97')],
    sebevrazdy_per_100k_kraje: [1, u => mira([2022, 2023, 2024], u, 'X60TX84Y870')],
    predcasna_umrtnost_75_kraje: [1, u => mira([2025], u, '0', 75)],
    pyll_potencialne_ztracene_roky_kraje: [0, u => mira([2025], u, '0', 75, d => 75 - stredVeku(d))],
    kojenecka_umrtnost_kraje: [1, u => 1000 * zem([2023, 2024, 2025], u, '0', 0) / [2023, 2024, 2025].reduce((s, y) => s + nar.get(`${y}|${u}`), 0)],
    prijem_disponibilni_kraje: [0, u => ucty.get(`2024|${u}`)],
    ohrozeni_chudobou_kraje: [1, u => chud.get(`2025|${u.slice(0, 4)}`)],
    lekari_per_1000: [2, u => 1000 * (na(u, 'lekari_vcetne_zubnich_uvazky') - na(u, 'zubni_lekari_uvazky')) / na(u, 'obyvatel_31_12')],
    stomatologove_per_1000_kraje: [2, u => 1000 * na(u, 'zubni_lekari_uvazky') / na(u, 'obyvatel_31_12')],
    hospitalizace_na_100k_kraje: [0, u => 1e5 * na(u, 'hospitalizace_akutni') / osobo([2025], u, 'vse')],
    incidence_prsu: [1, u => roc.get(`21.115|${u}|incidence_c50_zeny_na_100k`)],
    incidence_kolorektalni_kraje: [1, u => {
      const m = osobo([2024], u, 'vse', '1'); const z = osobo([2024], u, 'vse', '2');
      return roc.get(`21.115|${u}|incidence_c18_c20_muzi_na_100k`) * (m / (m + z)) + roc.get(`21.115|${u}|incidence_c18_c20_zeny_na_100k`) * (z / (m + z));
    }],
  };
  return { f, mira, zem, osobo, nad, roc, lide };
}

/** Naděje dožití ze zkrácené úmrtnostní tabulky; jen kontrola převzatých hodnot. */
function nadeje(s, rok, u) {
  let l = 1; let t = 0; const d = [...VAHY.keys()];
  d.forEach((a, i) => {
    const m = s.zem([rok], u, '0', a) / s.osobo([rok], u, a);
    if (i === d.length - 1) { t += l / m; return; }
    const n = d[i + 1] - a; const podil = a === 0 ? 0.1 : 0.5;
    const q = n * m / (1 + n * (1 - podil) * m);
    t += n * l * (1 - q) + n * podil * l * q; l *= 1 - q;
  });
  return t;
}

export function kontroly() {
  const out = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'kraje-csu.json'), 'utf8')).ukazatele;
  const s = spocitej(); const vys = [];
  const add = (nazev, ok, detail) => vys.push({ nazev, ok, detail });

  let porovnano = 0; const rozdily = [];
  for (const [id, [mist, fce]] of Object.entries(s.f)) {
    for (const u of ['CZ', ...KRAJE]) {
      porovnano += 1; const a = kolem(fce(u), mist); const b = u === 'CZ' ? out[id]?.cr : out[id]?.kraje[u];
      if (a !== b) rozdily.push(`${id} ${u}: ${b} × ${a}`);
    }
  }
  add('Druhý přepočet dá stejná čísla', rozdily.length === 0 && Object.keys(out).length === Object.keys(s.f).length, `porovnáno ${porovnano} čísel, rozdílů ${rozdily.length}${rozdily.length ? `: ${rozdily.slice(0, 5).join('; ')}` : ''}`);

  // Eurostat počítá tutéž míru sám. Kraje jsme sečetli do regionů soudržnosti a porovnali.
  let nej = 0; let n = 0; let nejCr = 0;
  for (const r of csv('eurostat-umrtnost.csv')) {
    const cr = r.region_soudrznosti === 'CZ';
    const my = s.mira([Number(r.rok)], cr ? 'CZ' : KRAJE.filter(k => k.startsWith(r.region_soudrznosti)), r.pricina);
    const d = Math.abs(my / Number(r.standardizovana_umrtnost) - 1) * 100;
    if (cr) nejCr = Math.max(nejCr, d); else { nej = Math.max(nej, d); n += 1; }
  }
  add('Standardizovaná úmrtnost sedí s Eurostatem (8 regionů soudržnosti, 2022 a 2023)', n >= 40 && nej < 0.1, `${n} hodnot, největší rozdíl ${nej.toFixed(3).replace('.', ',')} %; za celé Česko ${nejCr.toFixed(2).replace('.', ',')} % (Eurostat započítává i Čechy zemřelé v cizině)`);

  // Eurostat zveřejňuje ztracené roky do 75 let za regiony, jen metodu standardizace nepopisuje. Proto širší tolerance.
  const roky = csv('eurostat-ztracene-roky.csv').map(r => s.mira([2023], r.region_soudrznosti === 'CZ' ? 'CZ' : KRAJE.filter(k => k.startsWith(r.region_soudrznosti)), '0', 75, d => 75 - (d === 0 ? 0.5 : d === 1 ? 3 : d + 2.5)) / Number(r.ztracene_roky_do_75_na_100k) - 1);
  add('Ztracené roky života do 75 let proti Eurostatu (8 regionů a Česko, 2023)', roky.length === 9 && roky.every(x => Math.abs(x) < 0.05), `rozdíl ${(Math.min(...roky) * 100).toFixed(1).replace('.', ',')} až ${(Math.max(...roky) * 100).toFixed(1).replace('.', ',')} %`);

  let e = 0; for (const u of ['CZ', ...KRAJE]) e = Math.max(e, Math.abs(nadeje(s, 2024, u) - s.nad.get(`oecd|2024|${u}|0`)));
  add('Naděje dožití OECD proti vlastní zkrácené tabulce z dat ČSÚ (2024)', e < 0.35, `největší rozdíl ${e.toFixed(2).replace('.', ',')} roku`);

  const soucet = (nazev, f, tol = 0.5) => { const a = KRAJE.reduce((x, k) => x + f(k), 0); const b = f('CZ'); add(nazev, Math.abs(a - b) <= tol, `${Math.round(a)} × ${Math.round(b)}`); };
  for (const [pr, y] of [['I00TI99', 2024], ['C00TC97', 2024], ['X60TX84Y870', 2024], ['0', 2025]]) soucet(`Součet krajů = Česko: zemřelí ${pr === '0' ? 'celkem' : pr.replace('T', '–')} ${y}`, u => s.zem([y], u, pr, 'vse'));
  soucet('Součet krajů = Česko: obyvatelé 31. 12. 2025', u => s.lide.get(`2025|${u}|0|vse`));
  for (const k of ['lekari_vcetne_zubnich_uvazky', 'zubni_lekari_uvazky', 'hospitalizace_akutni']) soucet(`Součet krajů = Česko: ${k}`, u => s.roc.get(`27.101|${u}|${k}`), 1);
  add('Obyvatelé v ročence = obyvatelé v datové sadě', ['CZ', ...KRAJE].every(u => s.roc.get(`27.101|${u}|obyvatel_31_12`) === s.lide.get(`2025|${u}|0|vse`)), '15 území');
  add('Hospitalizace stejné v tabulkách 21.103 a 27.101', ['CZ', ...KRAJE].every(u => s.roc.get(`21.103|${u}|hospitalizace_akutni`) === s.roc.get(`27.101|${u}|hospitalizace_akutni`)), '15 území');
  const vek = ['CZ', ...KRAJE].every(u => [2022, 2023, 2024].every(y => ['0', 'I00TI99', 'C00TC97', 'X60TX84Y870'].every(p => [...VAHY.keys()].reduce((a, d) => a + s.zem([y], u, p, d), 0) === s.zem([y], u, p, 'vse'))));
  add('Součet věkových skupin = celkem', vek, '15 území × 3 roky × 4 příčiny');
  const ind = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'indicators.json'), 'utf8')).indicators.map(i => [i.id, i]));
  add('Disponibilní důchod = celostátní ukazatel webu', ind.prijem_disponibilni.value === out.prijem_disponibilni_kraje.cr || ind.prijem_disponibilni.year !== 2024, `${out.prijem_disponibilni_kraje.cr}`);
  return vys;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const v = kontroly(); const chyby = v.filter(x => !x.ok);
  for (const x of v) console.log(x.ok ? 'OK   ' : 'CHYBA', x.nazev, '—', x.detail);
  if (process.argv.includes('--zapis')) {
    fs.writeFileSync(path.join(TADY, 'protokol.md'), `# Protokol: krajské ukazatele z ČSÚ, OECD a Eurostatu\n\nZapisuje \`node ingest/vypocty/kraje-csu/kontrola.mjs --zapis\`, needituj ručně.\n\n**Výsledek: ${chyby.length ? `${chyby.length} kontrol neprošlo` : 'všechny kontroly prošly'}.**\n\n| Kontrola | Výsledek | Podrobnost |\n|---|---|---|\n${v.map(x => `| ${x.nazev} | ${x.ok ? 'v pořádku' : 'CHYBA'} | ${x.detail} |`).join('\n')}\n`);
  }
  process.exit(chyby.length ? 1 : 0);
}
