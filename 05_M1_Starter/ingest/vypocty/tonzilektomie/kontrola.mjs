#!/usr/bin/env node
// Druhý, nezávisle napsaný přepočet sady tonzilektomie a kontroly proti webu a Eurostatu.
//   node ingest/vypocty/tonzilektomie/kontrola.mjs [--zapis]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TADY = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TADY, '..', '..', '..');
const OECD = 'AUS AUT BEL CAN CHL COL CRI CZE DNK EST FIN FRA DEU GRC HUN ISL IRL ISR ITA JPN KOR LVA LTU LUX MEX NLD NZL NOR POL PRT SVK SVN ESP SWE CHE TUR GBR USA'.split(' ');
const EU = 'AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE'.split(' ');
const r1 = x => Math.round(x * 10 + 1e-9) / 10;

export function nacti() {
  const [, ...radky] = fs.readFileSync(path.join(TADY, 'vstup', 'hodnoty.csv'), 'utf8').trim().split('\n');
  const o = new Map(); const e = new Map();
  for (const l of radky) {
    const [zdroj, zeme, measure, jed, forma, rok, hod] = l.split(',');
    (zdroj === 'OECD' ? o : e).set([zeme, measure, jed, forma, rok].join('|'), Number(hod));
  }
  return { o, e };
}

export function spocitej() {
  const { o, e } = nacti();
  const s = (z, r) => o.get(`${z}|PRC|PRC_10P5PS|_T|${r}`);
  const prumer = (cl, r) => {
    const h = cl.map(z => [z, s(z, r)]).filter(([, v]) => v !== undefined).sort((a, b) => b[1] - a[1]);
    return { zemi: h.length, prumer: r1(h.reduce((a, [, v]) => a + v, 0) / h.length), poradi: h.findIndex(([z]) => z === 'CZE') + 1 };
  };
  const zm = (a, b) => r1(((s('CZE', b) - s('CZE', a)) / s('CZE', a)) * 100);
  return { o, e, s, oecd: prumer(OECD, 2024), eu: prumer(EU, 2024), zmena: { '2015_2024': zm(2015, 2024), '2019_2024': zm(2019, 2024), '2021_2024': zm(2021, 2024) } };
}

export function kontroly() {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tonzilektomie.json'), 'utf8'));
  const { o, e, s, oecd, eu, zmena } = spocitej(); const vys = []; const add = (nazev, ok, detail) => vys.push({ nazev, ok, detail });
  add('Druhý přepočet průměru OECD a EU 2024 dá stejná čísla', oecd.prumer === d.oecd.prumer && oecd.zemi === d.oecd.zemi && eu.prumer === d.eu.prumer && eu.zemi === d.eu.zemi,
    `OECD ${oecd.prumer} (${oecd.zemi} zemí) × ${d.oecd.prumer}; EU ${eu.prumer} (${eu.zemi} zemí) × ${d.eu.prumer}`);
  add('Pořadí Česka se shoduje', oecd.poradi === d.oecd.poradi_cr_od_nejvyssi && eu.poradi === d.eu.poradi_cr_od_nejvyssi, `OECD ${oecd.poradi}., EU ${eu.poradi}.`);
  add('Změny české řady se shodují', JSON.stringify(zmena) === JSON.stringify(d.cr_zmena_pct), JSON.stringify(zmena));
  const rada = d.cr_rada.filter(r => Math.abs(r.na_100k - s('CZE', r.rok)) > 1e-9 || r.pocet !== o.get(`CZE|PRC|PRC|_T|${r.rok}`));
  add('Česká řada odpovídá vstupu OECD', rada.length === 0, `${d.cr_rada.length} let, rozdílů ${rada.length}`);
  const roz = [];
  for (let r = 2010; r <= 2020; r++) {
    const es = e.get(`CZ|PRC|P_HTHAB|TOT_PAT|${r}`); const ep = e.get(`CZ|PRC|NR|TOT_PAT|${r}`);
    if (es === undefined) continue;
    if (Math.abs(es - s('CZE', r)) > 0.06) roz.push(`${r} sazba ${es} × ${s('CZE', r)}`);
    if (Math.abs(ep - o.get(`CZE|PRC|PRC|_T|${r}`)) / ep > 0.001) roz.push(`${r} počet ${ep} × ${o.get(`CZE|PRC|PRC|_T|${r}`)}`);
  }
  add('Eurostat 2010–2020 má pro Česko stejné hodnoty jako OECD (sazba ±0,06, počet ±0,1 %)', roz.length === 0, roz.length ? roz.join('; ') : 'shoda ve všech letech; 2020 Eurostat 3 846, OECD 3 848 výkonů');
  const lidi = o.get('CZE|PRC|PRC|_T|2024') / s('CZE', 2024) * 1e5;
  add('Počet a sazba 2024 odpovídají počtu obyvatel Česka (10,8 až 11,0 milionu)', lidi > 10.8e6 && lidi < 11.0e6, `${Math.round(lidi)} obyvatel`);
  const den = ['DAY', 'HBEDT', 'HBOUT'].reduce((a, m) => a + (o.get(`CZE|PRC|PT_PRC|${m}|2024`) ?? 0), 0);
  add('Česko 2024: formy péče dávají dohromady 100 %, jednodenní 0 %', Math.abs(den - 100) < 0.2 && o.get('CZE|PRC|PT_PRC|DAY|2024') === 0, `${den} %`);
  const ind = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'indicators.json'), 'utf8')).indicators.find(i => i.id === 'tonzilektomie_100k');
  const web = ind && ind.value === s('CZE', 2024) && ind.year === 2024 && ind.benchmark.oecd === d.oecd.prumer && ind.benchmark.eu === d.eu.prumer
    && JSON.stringify(ind.trend.map(t => [t.year, t.value])) === JSON.stringify(d.cr_rada.filter(r => r.rok >= 2015).map(r => [r.rok, r.na_100k]));
  add('Web ukazuje spočtené hodnoty (indicators.json: hodnota, trend 2015–2024, benchmark)', Boolean(web), ind ? `${ind.value}, OECD ${ind.benchmark.oecd}, EU ${ind.benchmark.eu}` : 'indikátor chybí');
  return vys;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const vys = kontroly();
  const ok = vys.every(v => v.ok);
  const md = `# Protokol kontroly\n\nGeneruje \`node ingest/vypocty/tonzilektomie/kontrola.mjs --zapis\`.\n\n| Kontrola | Výsledek | Detail |\n|---|---|---|\n${vys.map(v => `| ${v.nazev} | ${v.ok ? 'v pořádku' : 'CHYBA'} | ${v.detail} |`).join('\n')}\n\n${ok ? 'Všechny tvrdé kontroly prošly.' : 'Některá kontrola selhala.'}\n`;
  if (process.argv.includes('--zapis')) fs.writeFileSync(path.join(TADY, 'protokol.md'), md);
  console.log(md);
  process.exit(ok ? 0 : 1);
}
