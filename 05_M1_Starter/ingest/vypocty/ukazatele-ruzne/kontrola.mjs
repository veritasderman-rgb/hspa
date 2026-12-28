#!/usr/bin/env node
// Druhý, nezávisle napsaný přepočet sady ukazatele-ruzne a kontroly proti webu a údajům samotných zdrojů.
//   node ingest/vypocty/ukazatele-ruzne/kontrola.mjs [--zapis]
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
  const lide = (r, re) => (t.obyvatele[r] || []).find(([p]) => re.test(p))?.[1];
  const roky = (id, f) => Object.fromEntries(Object.keys(t[id]).map(r => [r, f(r)]).filter(([, v]) => Number.isFinite(v)));
  const na = (id, stav, krat, re) => roky(id, r => (krat * sec(id, r, re)) / lide(r, stav));
  const cast = (id, a, b) => roky(id, r => (100 * sec(id, r, a)) / sec(id, r, b));
  const opis = id => roky(id, r => sec(id, r));
  return {
    t,
    rady: {
      amputace_dk_diabetici: [1, opis('amputace_dk_diabetici')],
      nadmerna_umrtnost_schizofrenie: [1, opis('nadmerna_umrtnost_schizofrenie')],
      nahrada_kycelniho_kloubu_100k: [1, opis('nahrada_kycelniho_kloubu_100k')],
      nahrada_kolenniho_kloubu_100k: [1, na('nahrada_kolenniho_kloubu_100k', /průměr/, 1e5)],
      psychiatri_per_100k: [1, na('psychiatri_per_100k', /průměr/, 1e5)],
      neuspokojene_zadosti_pobytove_pece_seniori: [1, cast('neuspokojene_zadosti_pobytove_pece_seniori', /^žádosti/, /^lůžka/)],
      pecovatelska_sluzba_klienti_per_1000_65plus: [1, na('pecovatelska_sluzba_klienti_per_1000_65plus', /65\+/, 1000)],
      konopi_lecebne_vydej: [1, roky('konopi_lecebne_vydej', r => sec('konopi_lecebne_vydej', r) / 1000)],
      umrti_doma_nebo_hospici_pct: [1, cast('umrti_doma_nebo_hospici_pct', /doma|hospic/, /doma|jinde/)],
      centralizace_velmi_predcasnych_porodu: [1, cast('centralizace_velmi_predcasnych_porodu', /centrum/, /./)],
      asistovana_reprodukce_cykly_mil: [0, na('asistovana_reprodukce_cykly_mil', /průměr/, 1e6, /^(IVF|KET|OoR|EmR|FREEZ|FREMB)$/)],
      nevyuzite_osetrovaci_dny_ip: [0, roky('nevyuzite_osetrovaci_dny_ip', r => 365 * sec('nevyuzite_osetrovaci_dny_ip', r, /lůžka/) - sec('nevyuzite_osetrovaci_dny_ip', r, /dny/))],
      pacienti_domaci_pece_per_1000: [2, roky('pacienti_domaci_pece_per_1000', r => sec('pacienti_domaci_pece_per_1000', r, /podle ÚZIS/))],
      pet_skenery_per_milion: [1, na('pet_skenery_per_milion', /průměr/, 1e6)],
      pedopsychiatri_per_100k_deti: [1, na('pedopsychiatri_per_100k_deti', /0–19/, 1e5)],
      podil_peritonealni_dialyzy: [1, cast('podil_peritonealni_dialyzy', /peritone/, /celkem/)],
      umrtnost_predavkovani_drogy: [1, roky('umrtnost_predavkovani_drogy', r => (1e6 * (sec('umrtnost_predavkovani_drogy', r, /celkem/) - (Number(r) > 2022 ? sec('umrtnost_predavkovani_drogy', r, /Benzo/) : 0))) / lide(r, /15–64/))],
      lpod_share_critical: [1, cast('lpod_share_critical', /omezenou/, /^dodané/)],
      porodni_asistentka_navstevy_porody: [1, cast('porodni_asistentka_navstevy_porody', /^ženy.*(2025|2026Q1)/, /^porody.*(2025|2026Q1)/)],
    },
  };
}

export function kontroly() {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ukazatele-ruzne.json'), 'utf8')).ukazatele;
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
  const dr = ['2021', '2022'].map(r => [r, h('umrtnost_predavkovani_drogy', r, /^(?!celkem|Benzo)/), h('umrtnost_predavkovani_drogy', r, /^celkem/)]);
  add('Předávkování 2021 a 2022: řádek „celkem“ se rovná součtu látek bez benzodiazepinů', dr.every(([, a, b]) => a === b), dr.map(x => `${x[0]}: ${x[1]} = ${x[2]}`).join(', '));
  add('Předčasné porody 2023: počet dětí je stejný jako v ročence ÚZIS (847)', h('centralizace_velmi_predcasnych_porodu', '2023', /./) === 847, `${h('centralizace_velmi_predcasnych_porodu', '2023', /./)}, v centrech ${h('centralizace_velmi_predcasnych_porodu', '2023', /centrum/)} (ročenka 749)`);
  const fet = h('asistovana_reprodukce_cykly_mil', '2019', /^KET$/);
  add('Asistovaná reprodukce 2019: přenosy rozmrazených embryí se shodují s ESHRE (16 174) do 1 %', Math.abs(fet / 16174 - 1) < 0.01, `${fet}`);
  const dp = Object.entries(t.pacienti_domaci_pece_per_1000).map(([r]) => Math.abs(1000 * h('pacienti_domaci_pece_per_1000', r, /^pacienti/) / h('obyvatele', r, /průměr/) / h('pacienti_domaci_pece_per_1000', r, /podle/) - 1));
  add('Domácí péče: přepočet ÚZIS se od vlastního liší nejvýš o 1 %', Math.max(...dp) < 0.01, `${(100 * Math.max(...dp)).toFixed(2)} %`);
  const z24 = h('umrti_doma_nebo_hospici_pct', '2024', /doma|jinde/);
  add('Zemřelí 2024: součet míst úmrtí je celkový počet zemřelých (112 211)', z24 === 112211, `${z24}`);
  add('Intenzivní péče: součet pracovišť je stejný jako řádek CELKEM (5 712 lůžek v roce 2023)', h('nevyuzite_osetrovaci_dny_ip', '2023', /lůžka/) === 5712, `${h('nevyuzite_osetrovaci_dny_ip', '2023', /lůžka/)}`);
  const kl = Object.values(t.konopi_lecebne_vydej).filter(x => x.length > 1).every(x => x.length === 12);
  add('Konopí 2018–2023: dvanáct měsíců v každém roce, 2020 dává 66 970,9 g jako řádek Celkem', kl && Math.abs(h('konopi_lecebne_vydej', '2020', /./) - 66970.9) < 2, `${h('konopi_lecebne_vydej', '2020', /./).toFixed(1)} g`);
  return vys;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const v = kontroly();
  for (const x of v) console.log(`${x.ok ? 'OK   ' : 'CHYBA'} ${x.nazev} — ${x.detail}`);
  if (process.argv.includes('--zapis')) fs.writeFileSync(path.join(TADY, 'protokol.md'), `# Protokol kontroly\n\nGeneruje \`node ingest/vypocty/ukazatele-ruzne/kontrola.mjs --zapis\`.\n\n| Kontrola | Výsledek | Detail |\n|---|---|---|\n${v.map(x => `| ${x.nazev} | ${x.ok ? 'v pořádku' : 'CHYBA'} | ${x.detail} |`).join('\n')}\n`);
  if (v.some(x => !x.ok)) process.exit(1);
}
