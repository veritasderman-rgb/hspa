#!/usr/bin/env node
// Druhý, nezávisle napsaný přepočet sady ukazatele-uzis a kontrola proti webu a číslům, která uvádí sám zdroj.
//   node ingest/vypocty/ukazatele-uzis/kontrola.mjs [--zapis]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TADY = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TADY, '..', '..', '..');
/** CSV s uvozovkami i čárkou uvnitř pole. */
function csv(jm) {
  const [h, ...r] = fs.readFileSync(path.join(TADY, 'vstup', jm), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)
    .map(l => [...l.matchAll(/(?:^|,)(?:"([^"]*)"|([^,]*))/g)].map(m => m[1] ?? m[2]));
  return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]])));
}
const cz = (x, m) => x.toFixed(m).replace('.', ',');

export function spocitej() {
  const ob = Object.fromEntries(csv('obyvatele.csv').map(r => [`${r.stav}|${r.rok}`, Number(r.obyvatel)]));
  // rok → [čitatel, jmenovatel]; f vrátí dvojici příspěvků řádku
  const rada = (jm, rok, f) => { const o = {}; for (const r of csv(jm)) { const [a, b] = f(r); const y = Number(r[rok]); o[y] ??= [0, 0]; o[y][0] += a; o[y][1] += b; } return o; };
  const n = Number;
  const lide = (jm, sl, stav) => Object.fromEntries(Object.entries(rada(jm, 'rok', r => [n(r[sl]), 0])).map(([y, [a]]) => [y, [a, ob[`${stav}|${y}`]]]).filter(([, [, b]]) => b));
  const vag = pole => rada('porody.csv', 'rok', r => (r.zpusob_porodu === '1' ? [r[pole] === '1' ? n(r.porodu) : 0, n(r.porodu)] : [0, 0]));
  const toks = {}; for (const r of csv('toks.csv')) (toks[r.rok] ??= {})[r.kvartal] = n(r.dny_prumer_cr);
  const dem = lide('demence.csv', 'leceno', '1_1'); for (const y of Object.keys(dem)) dem[y][1] = ob[`1_1_65plus|${n(y) + 1}`];
  let konec25 = 0; for (const l of fs.readFileSync(path.join(TADY, '..', 'kraje-csu', 'vstup', 'obyvatele.csv'), 'utf8').split('\n')) { const [y, u, p, v, o] = l.split(','); if (y === '2025' && u === 'CZ' && p === '0' && n(v) >= 65) konec25 += n(o); }
  if (dem[2025]) dem[2025][1] ??= konec25;
  return {
    cdz_pacienti_osetreni: [1, 0, rada('cdz.csv', 'rok', r => [n(r.pocet_pacientu), 0])],
    cekaci_doba_toks_kolonoskopie: [1, 1, Object.fromEntries(Object.entries(toks).filter(([, q]) => Object.keys(q).length === 4).map(([y, q]) => [y, [q.Q1 + q.Q2 + q.Q3 + q.Q4, 4]]))],
    hospitalizace_pokus_o_sebevrazdu: [1e5, 1, lide('pokusy.csv', 'pocet_hospitalizaci', '1_1')],
    kapavka_incidence: [1e5, 1, lide('kapavka.csv', 'pripadu', 'prumer')],
    medikacni_pochybeni_hlasena: [1000, 2, rada('nezadouci.csv', 'rok', r => (r.NU_kod === 'R33S01' ? [n(r.NU_absolutni_pocet), n(r.NU_pocet_pacientu)] : [0, 0]))],
    nefrologicka_pece_pred_dialyzou: [100, 1, rada('nefrolog.csv', 'rok', r => [n(r.pocet_nefro), n(r.pocet_dialyzovanych)])],
    poraneni_hraze_3_4_stupen: [100, 2, Object.fromEntries(Object.entries(vag('hraz_III_IV')).filter(([y]) => n(y) >= 2016))],
    epiziotomie_pct: [100, 2, vag('epiziotomie')],
    screening_kycli_troji_sito: [100, 1, rada('kycle.csv', 'rok_narozeni', r => [n(r.pocet_tri_screeningy), n(r.populace)])],
    screening_sluchu_5let: [100, 1, rada('sluch5.csv', 'rok', r => [n(r.pocet_vysetrenych), n(r.populace)])],
    screening_sluchu_novorozenci: [100, 1, rada('sluch-novorozenci.csv', 'rok', r => [n(r.pocet_vysetrenych), n(r.populace)])],
    demence_prevalence_lecena: [1000, 1, dem],
    incidence_kolorektalni: [1e5, 1, lide('kolorektum.csv', 'pripadu', 'prumer')],
    vakcinace_chripka_65: [100, 1, Object.fromEntries(csv('chripka.csv').map(r => [r.sezona.slice(-4), [n(r.ockovano), n(r.populace_65)]]))],
    zachyt_demence_65_80: [100, 1, rada('zachyt-demence.csv', 'rok', r => [n(r.pocet_vysetrenych), n(r.populace)])],
    zachyt_pas_18_mesicu: [100, 1, rada('zachyt-autismus.csv', 'rok', r => [n(r.pocet_vysetrenych), n(r.pocet_pojistencu)])],
  };
}

export function kontroly() {
  const out = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ukazatele-uzis.json'), 'utf8')).ukazatele;
  const s = spocitej(); const vys = []; const add = (nazev, ok, detail) => vys.push({ nazev, ok, detail });
  let n = 0; const roz = [];
  for (const [id, [krat, mist, rada]] of Object.entries(s)) {
    if (Object.keys(rada).length !== out[id]?.rada.length) roz.push(`${id}: jiný počet let`);
    for (const r of out[id]?.rada || []) {
      n += 1; const [a, b] = rada[r.rok]; const v = b ? krat * a / b : a;
      if (Math.abs(v - r.hodnota) > 0.5 / 10 ** mist + 1e-6 || Math.round(a) !== r.citatel) roz.push(`${id} ${r.rok}: ${r.hodnota} × ${v}`);
    }
  }
  add('Druhý přepočet dá stejná čísla', !roz.length && Object.keys(out).length === Object.keys(s).length, `porovnáno ${n} hodnot, rozdílů ${roz.length} ${roz.slice(0, 5).join('; ')}`.trim());
  const ind = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'indicators.json'), 'utf8')).indicators.map(i => [i.id, i]));
  const web = []; for (const [id, x] of Object.entries(out)) { const m = new Map(x.rada.map(r => [r.rok, r.hodnota])); for (const t of [...ind[id].trend, ind[id]]) if (m.get(t.year) !== t.value) web.push(`${id} ${t.year}`); }
  add('Web ukazuje přesně spočtená čísla (hodnota i celá řada)', !web.length, `rozdílů ${web.length} ${web.slice(0, 5).join(', ')}`.trim());
  const ne = csv('nezadouci.csv').filter(r => r.NU_kod === 'R33S01'); const d = Math.max(...ne.filter(r => n && Number(r.NU_pocet_pacientu)).map(r => Math.abs(1000 * r.NU_absolutni_pocet / r.NU_pocet_pacientu - Number(r.NU_relativni_pocet))));
  add('Medikační pochybení: poměr za každou kategorii zařízení sedí s poměrem, který uvádí ÚZIS', d < 0.011, `${ne.length} řádků, největší rozdíl ${cz(d, 3)}`);
  const por = csv('porody.csv').filter(r => r.rok === '2024').reduce((a, r) => a + Number(r.porodu), 0);
  const nar = Number(fs.readFileSync(path.join(TADY, '..', 'kraje-csu', 'vstup', 'narozeni.csv'), 'utf8').split('\n').find(l => l.startsWith('2024,CZ,')).split(',')[2]);
  add('Porody 2024: rodiček je o trochu méně než živě narozených dětí podle ČSÚ', por / nar > 0.95 && por / nar < 1, `${por} × ${nar}`);
  const sl = csv('sluch5.csv').find(r => Number(r.pocet_vysetrenych) > Number(r.populace)); const ky = csv('kycle.csv').find(r => Number(r.pocet_tri_screeningy) > Number(r.populace));
  add('Žádný okres nemá víc vyšetřených než dětí (sluch, kyčle)', !sl && !ky, sl || ky ? JSON.stringify(sl || ky) : 'v pořádku');
  return vys;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const v = kontroly(); const chyby = v.filter(x => !x.ok);
  for (const x of v) console.log(x.ok ? 'OK   ' : 'CHYBA', x.nazev, '—', x.detail);
  if (process.argv.includes('--zapis')) fs.writeFileSync(path.join(TADY, 'protokol.md'), `# Protokol: celostátní ukazatele z dat ÚZIS\n\nZapisuje \`node ingest/vypocty/ukazatele-uzis/kontrola.mjs --zapis\`, needituj ručně.\n\n**Výsledek: ${chyby.length ? `${chyby.length} kontrol neprošlo` : 'všechny kontroly prošly'}.**\n\n| Kontrola | Výsledek | Podrobnost |\n|---|---|---|\n${v.map(x => `| ${x.nazev} | ${x.ok ? 'v pořádku' : 'CHYBA'} | ${x.detail} |`).join('\n')}\n`);
  process.exit(chyby.length ? 1 : 0);
}
