#!/usr/bin/env node
// Druhý, nezávisle napsaný přepočet sady ukazatele-dalsi a kontroly proti webu a údajům samotných zdrojů.
//   node ingest/vypocty/ukazatele-dalsi/kontrola.mjs [--zapis]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TADY = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TADY, '..', '..', '..');

export function spocitej() {
  const t = {};
  for (const l of fs.readFileSync(path.join(TADY, 'vstup', 'hodnoty.csv'), 'utf8').trim().split('\n').slice(1)) {
    const m = l.match(/^([^,]+),(\d{4}),(?:"([^"]*)"|([^,]*)),(.*)$/);
    ((t[m[1]] ??= {})[m[2]] ??= []).push([m[3] ?? m[4], Number(m[5])]);
  }
  const sec = (id, r, re = /./) => t[id][r].filter(([p]) => re.test(p)).reduce((a, [, v]) => a + v, 0);
  const roky = (id, f) => Object.fromEntries(Object.keys(t[id]).map(r => [r, f(r)]).filter(([, v]) => v > 0));
  const cast = (id, a, b, krat = 100) => roky(id, r => (krat * sec(id, r, a)) / sec(id, r, b));
  const opis = id => roky(id, r => sec(id, r));
  const lozka = id => roky(id, r => {
    const vy = new Map(t[id][r].filter(([p]) => p.startsWith('využití')).map(([p, v]) => [p.slice(8), v]));
    let dny = 0; let n = 0;
    for (const [p, v] of t[id][r]) if (p.startsWith('lůžka')) { n += v; dny += v * 365 * vy.get(p.slice(6)); }
    return (100 * dny) / (365 * n);
  });
  // segment 1.7 už podsegment 1.7.1 obsahuje: spočte se všechno a 1.7.1 se odečte
  const seg = (id, c) => roky(id, r => {
    const v = re => sec(id, r, re); const dvakrat = v(/^segment 1\.7\.1 /);
    return (100 * (v(new RegExp(`^segment ${c}(\\.| )`)) - (c === 1 ? dvakrat : 0))) / (v(/./) - dvakrat);
  });
  return {
    t,
    rady: {
      bezpecnost_padu_nemocnice: [2, cast('bezpecnost_padu_nemocnice', /události/, /pacienti/, 1000)],
      dekubity_hospitalizace: [2, cast('dekubity_hospitalizace', /události/, /pacienti/)],
      screening_plicni: [1, roky('screening_plicni', r => Object.keys(t.screening_plicni).filter(q => q <= r).reduce((a, q) => a + sec('screening_plicni', q), 0) / 5000)],
      predcasne_porody_pct: [1, cast('predcasne_porody_pct', /31|36/, /./)],
      preziti_ohca_30d: [1, cast('preziti_ohca_30d', /sekund/, /zahájené/)],
      dojezd_zzs: [2, cast('dojezd_zzs', /do 20/, /všechny/)],
      hospicova_pece_luzka: [2, roky('hospicova_pece_luzka', r => sec('hospicova_pece_luzka', r, /podle ÚZIS/))],
      podil_vydaje_ambulantni_pece: [1, seg('podil_vydaje_ambulantni_pece', 1)],
      podil_vydaje_leky: [1, seg('podil_vydaje_leky', 6)],
      podil_vydaje_luzkova_pece: [1, seg('podil_vydaje_luzkova_pece', 2)],
      obloznost_intenzivni_pece_pct: [1, lozka('obloznost_intenzivni_pece_pct')],
      obloznost_interna_standard_pct: [1, lozka('obloznost_interna_standard_pct')],
      prispevek_na_peci_prijemci: [1, opis('prispevek_na_peci_prijemci')],
      vydaje_dusevni_zdravi_pct: [1, cast('vydaje_dusevni_zdravi_pct', /kapitola/, /pojišťovny/)],
      vydaje_prevence_pct: [3, opis('vydaje_prevence_pct')],
      prezit_karcinom_plic_5let: [1, opis('prezit_karcinom_plic_5let')],
      vakcinace_hexa_deti: [0, opis('vakcinace_hexa_deti')],
      ehealth_adoption: [1, opis('ehealth_adoption')],
      porodni_asistentky_vykazujici_icz_921: [0, roky('porodni_asistentky_vykazujici_icz_921', r => t.porodni_asistentky_vykazujici_icz_921[r].at(-1)[1])],
    },
  };
}

export function kontroly() {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ukazatele-dalsi.json'), 'utf8')).ukazatele;
  const { rady, t } = spocitej(); const vys = []; const add = (nazev, ok, detail) => vys.push({ nazev, ok, detail });
  const h = (id, r, re) => t[id][r].filter(([p]) => re.test(p)).reduce((a, [, v]) => a + v, 0);
  let k = 0; const roz = [];
  for (const [id, [mist, rada]] of Object.entries(rady)) {
    if (Object.keys(rada).length !== data[id]?.rada.length) roz.push(`${id}: jiný počet let`);
    for (const r of data[id]?.rada || []) { k += 1; if (!(Math.abs(rada[r.rok] - r.hodnota) <= 0.5 / 10 ** mist + 1e-6)) roz.push(`${id} ${r.rok}: ${r.hodnota} × ${rada[r.rok]}`); }
  }
  add('Druhý přepočet dá stejná čísla', !roz.length && Object.keys(rady).length === Object.keys(data).length, `porovnáno ${k} hodnot, rozdílů ${roz.length} ${roz.slice(0, 5).join('; ')}`.trim());
  const ind = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'indicators.json'), 'utf8')).indicators.map(i => [i.id, i]));
  const web = Object.entries(data).filter(([id, x]) => { const r = x.rada.filter(q => q.rok >= x.zobrazit_od && q.rok <= x.zobrazit_do); const i = ind[id]; return i.value !== r.at(-1).hodnota || i.year !== r.at(-1).rok || JSON.stringify(i.trend.map(q => [q.year, q.value])) !== JSON.stringify(r.map(q => [q.rok, q.hodnota])); }).map(([id]) => id);
  add('Web ukazuje spočtené řady', !web.length, `rozdílů ${web.length} ${web.join(', ')}`.trim());
  const pp = [h('predcasne_porody_pct', '2024', /31|36/), h('predcasne_porody_pct', '2024', /./)];
  add('Předčasné porody 2024: otevřená data se od perinatální zprávy ÚZIS (5 464 z 82 479) liší do 0,5 %', Math.abs(pp[0] / 5464 - 1) < 0.005 && Math.abs(pp[1] / 82479 - 1) < 0.005, `${pp[0]} z ${pp[1]}`);
  const s24 = (h('podil_vydaje_leky', '2024', /./) - h('podil_vydaje_leky', '2024', /^segment 1\.7\.1 /)) / 1e9;
  const pod = ['podil_vydaje_ambulantni_pece', 'podil_vydaje_leky', 'podil_vydaje_luzkova_pece'].map(i => rady[i][1]['2024']);
  add('Úhrady 2024: součet sedmi pojišťoven 504,8 mld. Kč, tři velké segmenty dají 90 až 100 %', Math.abs(s24 - 504.8) < 0.1 && pod[0] + pod[1] + pod[2] > 90 && pod[0] + pod[1] + pod[2] < 100, `${s24.toFixed(1)} mld. Kč, ${(pod[0] + pod[1] + pod[2]).toFixed(1)} %`);
  const hos = Object.keys(t.hospicova_pece_luzka).map(r => h('hospicova_pece_luzka', r, /^lůžka/) / h('hospicova_pece_luzka', r, /podle/) * 1e5);
  add('Hospice: ze zveřejněného přepočtu vychází v každém roce 10,4 až 11,0 mil. obyvatel', hos.every(x => x > 10.4e6 && x < 11e6), `${(Math.min(...hos) / 1e6).toFixed(2)} až ${(Math.max(...hos) / 1e6).toFixed(2)} mil.`);
  const kd = Object.values(t.dekubity_hospitalizace).every(x => x.length === 14) && Object.values(t.bezpecnost_padu_nemocnice).every(x => x.length === 4);
  add('Nežádoucí události: v každém roce jsou všechny kategorie zařízení', kd, '7 kategorií u dekubitů, 2 u pádů');
  const l = h('obloznost_intenzivni_pece_pct', '2024', /^lůžka/);
  add('Intenzivní lůžka 2024: počet se od samostatného souhrnu OIS-11-48 liší do 5 %', Math.abs(l / 5700 - 1) < 0.05, `${l} lůžek`);
  return vys;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const v = kontroly();
  for (const x of v) console.log(`${x.ok ? 'OK   ' : 'CHYBA'} ${x.nazev} — ${x.detail}`);
  if (process.argv.includes('--zapis')) fs.writeFileSync(path.join(TADY, 'protokol.md'), `# Protokol kontroly\n\nGeneruje \`node ingest/vypocty/ukazatele-dalsi/kontrola.mjs --zapis\`.\n\n| Kontrola | Výsledek | Detail |\n|---|---|---|\n${v.map(x => `| ${x.nazev} | ${x.ok ? 'v pořádku' : 'CHYBA'} | ${x.detail} |`).join('\n')}\n`);
  if (v.some(x => !x.ok)) process.exit(1);
}
