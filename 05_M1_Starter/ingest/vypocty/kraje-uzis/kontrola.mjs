#!/usr/bin/env node
// Druhý, nezávisle napsaný přepočet sady kraje-uzis (hlavní výpočet: vypocet.py) a kontrola proti cizím číslům.
//   node ingest/vypocty/kraje-uzis/kontrola.mjs           zkontroluje a při chybě skončí kódem 1
//   node ingest/vypocty/kraje-uzis/kontrola.mjs --zapis   navíc přepíše protokol.md
// Čte jen vstup/*.csv, nic nestahuje, takže běží i v testech (tests/vypocty-kraje.test.js).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TADY = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TADY, '..', '..', '..');
const KRAJE = ['CZ010', 'CZ020', 'CZ031', 'CZ032', 'CZ041', 'CZ042', 'CZ051', 'CZ052', 'CZ053', 'CZ063', 'CZ064', 'CZ071', 'CZ072', 'CZ080'];
const VAHY = new Map([[15, 5500], [20, 6000], [25, 6000], [30, 6500], [35, 7000], [40, 7000], [45, 7000], [50, 7000], [55, 6500], [60, 6000],
  [65, 5500], [70, 5000], [75, 4000], [80, 2500], [85, 1500], [90, 800], [95, 200]]);

const csv = (jm, kde = TADY) => {
  const [h, ...r] = fs.readFileSync(path.join(kde, 'vstup', jm), 'utf8').trim().split('\n').map(x => x.split(','));
  return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]])));
};
const kolem = (a, mist) => Math.round((a + Number.EPSILON) * 10 ** mist) / 10 ** mist;
const cz = (x, m) => x.toFixed(m).replace('.', ',');

export function spocitej() {
  const lide = new Map(); // rok|území|dolní hranice věku
  for (const r of csv('obyvatele.csv', path.join(TADY, '..', 'kraje-csu'))) {
    if (r.pohlavi !== '0') continue;
    const v = Number(r.vek);
    for (const d of ['vse', v >= 95 ? 95 : v - (v % 5)]) lide.set(`${r.k_31_12}|${r.uzemi}|${d}`, (lide.get(`${r.k_31_12}|${r.uzemi}|${d}`) || 0) + Number(r.obyvatel));
  }
  const pok = csv('pokryti.csv'); const ock = csv('ockovani.csv'); const dia = csv('diabetes.csv'); const ses = csv('sestry.csv');
  const psy = csv('psychiatri.csv'); const zzs = csv('zzs.csv'); const odv = csv('odvratitelne.csv'); const nav = csv('navstevy.csv'); const chol = csv('cholesterol.csv');
  const sum = (radky, pole, kdyz) => radky.reduce((s, r) => (kdyz(r) ? s + Number(r[pole]) : s), 0);
  const v = (r, u, pole = 'uzemi') => u === 'CZ' || r[pole] === u;
  const stred = (y, u, d) => 0.5 * (lide.get(`${y - 1}|${u}|${d}`) + lide.get(`${y}|${u}|${d}`));
  const podil = (co, vek) => u => { const k = r => r.co === co && r.rok === '2025' && vek(r.vek) && v(r, u); return sum(pok, 'vysetreno', k) / sum(pok, 'populace', k) * 100; };
  const od = r => parseInt(r, 10);
  const ockov = (co, obd) => u => { const r = ock.find(x => x.co === co && x.obdobi === obd && x.uzemi === u); return r.ockovano / r.populace * 100; };
  const zachranka = rok => u => 100 * sum(zzs, 'udalosti', r => r.rok === rok && v(r, u) && /do 20 minut/.test(r.ukazatel)) / sum(zzs, 'udalosti', r => r.rok === rok && v(r, u) && /minutách celkem/.test(r.ukazatel));
  const odvrat = rok => u => {
    let s = 0; let w = 0;
    for (const [d, vaha] of VAHY) {
      const kod = d === 95 ? '66095999' : `66${String(d).padStart(3, '0')}${String(d + 4).padStart(3, '0')}`;
      s += vaha * sum(odv, 'hospitalizace', r => r.rok === String(rok) && r.vek_kod === kod && v(r, u)) / stred(rok, u, d); w += vaha;
    }
    return 1e5 * s / w;
  };
  const f = {
    screening_mamografie_kraje: [1, podil('mamografie', x => od(x) >= 50 && od(x) < 70)],
    screening_kolorektalni_kraje: [1, podil('kolorektum', x => od(x) >= 50 && od(x) < 75)],
    prohlidka_prakticky_lekar_kraje: [1, podil('prohlidka', x => od(x) === 18)],
    zachyt_demence_65_80_kraje: [1, podil('demence', () => true)],
    zachyt_pas_18_mesicu_kraje: [1, podil('autismus', () => true)],
    vakcinace_mmr_deti_kraje: [1, ockov('mmr_do_2_let', '2023')],
    vakcinace_chripka_65_kraje: [1, ockov('chripka_65', '2025')],
    prevalence_diabetu_kraje: [1, u => 100 * dia.find(r => r.rok === '2025' && r.uzemi === u).leceni_diabetici / lide.get(`2025|${u}|vse`)],
    sestry_per_1000_kraje: [2, u => 1000 * ses.filter(r => r.rok === '2023' && r.uzemi === u).reduce((s, r) => s + Number(r.uvazky), 0) / lide.get(`2023|${u}|vse`)],
    psychiatri_per_100k_kraje: [1, u => 1e5 * sum(psy, 'uvazky', r => r.rok === '2025' && v(r, u)) / lide.get(`2025|${u}|vse`)],
    dojezd_zzs_kraje: [1, zachranka('2024')],
    hospitalizace_acsc_kraje: [0, odvrat(2025)],
    ambulantni_kontakty_kraje: [1, u => sum(nav, 'navstevy', r => r.rok === '2025' && v(r, u, 'uzemi_pacienta') && !/^(8|9|014$|015$|019$)/.test(r.odbornost)) / stred(2025, u, 'vse')],
    cholesterol_prumer_kraje: [2, u => { const x = chol.filter(r => r.uzemi.length === 5 && v(r, u)); const n = x.reduce((s, r) => s + Number(r.osob_s_hodnotou), 0); return x.reduce((s, r) => s + r.prumer_mmol_l * (r.osob_s_hodnotou / n), 0); }],
  };
  return { f, ock, dia, ses, zzs, zachranka, odvrat, psy };
}

export function kontroly() {
  const out = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'kraje-uzis.json'), 'utf8')).ukazatele;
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

  // Ukazatele webu, které vznikly jinou cestou (vlastní fetchery, publikace ÚZIS). Porovnávají se jen za stejný rok.
  const ind = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'indicators.json'), 'utf8')).indicators.map(i => [i.id, i]));
  for (const [kraj, id, rok] of [['screening_mamografie_kraje', 'screening_mamograficky', 2025], ['screening_kolorektalni_kraje', 'screening_kolorektalni', 2025], ['prohlidka_prakticky_lekar_kraje', 'prohlidka_prakticky_lekar', 2025],
    ['zachyt_demence_65_80_kraje', 'zachyt_demence_65_80', 2025], ['zachyt_pas_18_mesicu_kraje', 'zachyt_pas_18_mesicu', 2025], ['vakcinace_mmr_deti_kraje', 'vakcinace_mmr_deti', 2023], ['cholesterol_prumer_kraje', 'cholesterol_prumer_dospeli', 2025], ['dojezd_zzs_kraje', 'dojezd_zzs', 2024]]) {
    const bod = [...(ind[id].trend || []), { year: ind[id].year, value: ind[id].value }].filter(t => Number(t.year) === rok).pop();
    if (bod) add(`Česko = celostátní ukazatel ${id} (${rok})`, Math.abs(bod.value - out[kraj].cr) < 0.06, `${out[kraj].cr} × ${bod.value}`);
  }
  const nej = (radky, f) => Math.max(...radky.map(f));
  const o = nej(s.ock, r => Math.abs(100 * r.ockovano / r.populace - (r.podil_uvedeny_uzis > 1 ? 1 : 100) * r.podil_uvedeny_uzis));
  add('Očkování: náš podíl = podíl uvedený v tabulce ÚZIS', o < 0.01, `${s.ock.length} hodnot, největší rozdíl ${cz(o, 4)} bodu`);
  const d = nej(['CZ', ...KRAJE], u => Math.abs(s.f.prevalence_diabetu_kraje[1](u) - s.dia.find(r => r.rok === '2025' && r.uzemi === u).na_100k_uvedene_uzis / 1000));
  add('Diabetes: naše míra proti míře uvedené ÚZIS', d < 0.1, `největší rozdíl ${cz(d, 2)} bodu (ÚZIS dělí jiným stavem obyvatel)`);
  const se = nej(['CZ', ...KRAJE], u => Math.abs(s.f.sestry_per_1000_kraje[1](u) / (s.ses.filter(r => r.rok === '2023' && r.uzemi === u).reduce((a, r) => a + Number(r.uvazky_na_100k), 0) / 100) - 1) * 100);
  add('Sestry: naše míra proti míře uvedené ÚZIS', se < 1, `největší rozdíl ${cz(se, 2)} %`);
  const soucet = (nazev, r, pole, tol) => { const a = r.filter(x => x.uzemi !== 'CZ').reduce((x, y) => x + Number(y[pole]), 0); const b = r.filter(x => x.uzemi === 'CZ').reduce((x, y) => x + Number(y[pole]), 0); add(`Součet krajů = Česko: ${nazev}`, Math.abs(a / b - 1) <= tol, `${Math.round(a)} × ${Math.round(b)}`); };
  soucet('úvazky sester 2023', s.ses.filter(r => r.rok === '2023'), 'uvazky', 0.0001);
  soucet('léčení diabetici 2025 (rozdíl = lidé s neuvedeným krajem)', s.dia.filter(r => r.rok === '2025'), 'leceni_diabetici', 0.005);
  soucet('děti v kohortě MMR 2023', s.ock.filter(r => r.co === 'mmr_do_2_let' && r.obdobi === '2023'), 'populace', 0.02);
  const ch = csv('cholesterol.csv');
  const orp = ch.filter(r => r.orp !== 'CELKEM'); const cr = ch.find(r => r.orp === 'CELKEM');
  const lidi = orp.reduce((a, r) => a + Number(r.osob_s_hodnotou), 0);
  add('Cholesterol: každá obec s rozšířenou působností jednou, součet a průměr = řádek za Česko v tabulce ÚZIS', new Set(orp.map(r => r.orp)).size === orp.length && Math.abs(lidi / cr.osob_s_hodnotou - 1) < 0.001 && Math.abs(s.f.cholesterol_prumer_kraje[1]('CZ') - cr.prumer_mmol_l) < 0.001, `${orp.length} ORP, ${lidi} × ${cr.osob_s_hodnotou} lidí, ${cz(s.f.cholesterol_prumer_kraje[1]('CZ'), 4)} × ${cz(Number(cr.prumer_mmol_l), 4)}`);
  const bezZl = ['do 20 minut', 'minutách celkem'].map(t => s.zzs.filter(r => r.rok === '2025' && r.uzemi !== 'CZ072' && r.ukazatel.includes(t)).reduce((a, r) => a + Number(r.udalosti), 0));
  const zl = s.zachranka('2025');
  add('Záchranka: rok 2025 má ve Zlínském kraji chybné hlášení, proto mapa ukazuje rok 2024', zl('CZ072') < 10 && s.zachranka('2024')('CZ072') > 90, `Zlínský kraj 2025 ${cz(zl('CZ072'), 1)} %, 2024 ${cz(s.zachranka('2024')('CZ072'), 1)} %; Česko 2025 ${cz(zl('CZ'), 2)} %, bez Zlínského kraje ${cz(100 * bezZl[0] / bezZl[1], 1)} %`);
  const ac = s.odvrat(2023)('CZ');
  add('Odvratitelné hospitalizace proti OECD (592 za rok 2023), jiná standardní populace', ac / 592 > 0.75 && ac / 592 < 1.3, `naše ${Math.round(ac)}, o ${Math.round((ac / 592 - 1) * 100)} % víc`);
  add('Návštěvy lékaře proti OECD (9,0 za rok 2024)', Math.abs(out.ambulantni_kontakty_kraje.cr / 9 - 1) < 0.1, `naše ${cz(out.ambulantni_kontakty_kraje.cr, 1)}`);
  return vys;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const v = kontroly(); const chyby = v.filter(x => !x.ok);
  for (const x of v) console.log(x.ok ? 'OK   ' : 'CHYBA', x.nazev, '—', x.detail);
  if (process.argv.includes('--zapis')) {
    fs.writeFileSync(path.join(TADY, 'protokol.md'), `# Protokol: krajské ukazatele z dat ÚZIS\n\nZapisuje \`node ingest/vypocty/kraje-uzis/kontrola.mjs --zapis\`, needituj ručně.\n\n**Výsledek: ${chyby.length ? `${chyby.length} kontrol neprošlo` : 'všechny kontroly prošly'}.**\n\n| Kontrola | Výsledek | Podrobnost |\n|---|---|---|\n${v.map(x => `| ${x.nazev} | ${x.ok ? 'v pořádku' : 'CHYBA'} | ${x.detail} |`).join('\n')}\n`);
  }
  process.exit(chyby.length ? 1 : 0);
}
