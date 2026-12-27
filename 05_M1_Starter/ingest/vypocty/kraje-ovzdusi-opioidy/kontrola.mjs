#!/usr/bin/env node
// Druhý, nezávisle napsaný přepočet sady kraje-ovzdusi-opioidy a kontrola proti cizím číslům.
//   node ingest/vypocty/kraje-ovzdusi-opioidy/kontrola.mjs [--zapis]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TADY = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TADY, '..', '..', '..');
const csv = p => { const [h, ...r] = fs.readFileSync(p, 'utf8').trim().split('\n').map(x => x.split(',')); return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
const kolem = a => Math.round((a + Number.EPSILON) * 10) / 10;
const cz = (x, m = 1) => x.toFixed(m).replace('.', ',');

export function kontroly() {
  const out = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'kraje-ovzdusi-opioidy.json'), 'utf8')).ukazatele;
  const lide = {};
  for (const r of csv(path.join(TADY, '..', 'kraje-csu', 'vstup', 'obyvatele.csv'))) if (r.pohlavi === '0') { const k = `${r.uzemi}${r.k_31_12}`; lide[k] = (lide[k] || 0) + Number(r.obyvatel); }
  const pm = {}; const op = {};
  for (const r of csv(path.join(TADY, 'vstup', 'pm25.csv'))) for (const u of ['CZ', r.uzemi]) { pm[u] ??= [0, 0]; pm[u][0] += Number(r.obyvatel_2021); pm[u][1] += (r.pm25_2021_2025 - pm[u][1]) * r.obyvatel_2021 / pm[u][0]; } // klouzavý vážený průměr
  for (const r of csv(path.join(TADY, 'vstup', 'opioidy.csv'))) for (const u of ['CZ', r.uzemi]) op[`${u}${r.rok}`] = (op[`${u}${r.rok}`] || 0) + Number(r.ddd);
  const opi = (u, rok, dni) => 2000 * op[`${u}${rok}`] / dni / (lide[`${u}${rok}`] + lide[`${u}${rok - 1}`]);
  const vys = []; const add = (nazev, ok, detail) => vys.push({ nazev, ok, detail });
  const kraje = Object.keys(out.pm25_expozice.kraje); const roz = [];
  for (const u of ['CZ', ...kraje]) for (const [id, f] of [['pm25_expozice', v => pm[v][1]], ['spotreba_opioidu_kraje', v => opi(v, 2025, 365)]]) {
    const b = u === 'CZ' ? out[id].cr : out[id].kraje[u]; if (kolem(f(u)) !== b) roz.push(`${id} ${u}: ${b} × ${f(u)}`);
  }
  add('Druhý přepočet dá stejná čísla', !roz.length, `porovnáno ${2 * (kraje.length + 1)} čísel, rozdílů ${roz.length} ${roz.join('; ')}`.trim());
  add('Ovzduší: obyvatel ve čtvercích je tolik jako ve sčítání 2021 (10 524 167)', Math.abs(pm.CZ[0] / 10524167 - 1) < 0.005, `${pm.CZ[0]}`);
  const d = kraje.map(u => pm[u][0] / lide[`${u}2021`] - 1);
  add('Ovzduší: obyvatelé krajů proti ČSÚ (konec roku 2021), hrubá hranice krajů', d.every(x => Math.abs(x) < 0.03), `rozdíl ${cz(Math.min(...d) * 100)} až ${cz(Math.max(...d) * 100)} %`);
  const ind = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'indicators.json'), 'utf8')).indicators.map(i => [i.id, i]));
  const suk = ind.spotreba_opioidu.trend.find(t => t.year === 2024)?.value; const nas = opi('CZ', 2024, 366);
  add('Opioidy: hrazené léky (ÚZIS) proti všem dodávkám do lékáren (SÚKL), 2024', suk && nas < suk && nas > suk * 0.8, `${cz(nas)} × ${cz(suk)}; ÚZIS nemá léky placené pacientem`);
  const eea = ind.pm25_expozice.trend.filter(t => t.year >= 2021).map(t => t.value);
  add('Ovzduší: pětiletý průměr leží v rozsahu ročních hodnot EEA od roku 2021', pm.CZ[1] <= Math.max(...eea) + 0.5 && pm.CZ[1] >= Math.min(...eea) - 0.5, `${cz(pm.CZ[1])} × ${cz(Math.min(...eea))} až ${cz(Math.max(...eea))}`);
  return vys;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const v = kontroly(); const chyby = v.filter(x => !x.ok);
  for (const x of v) console.log(x.ok ? 'OK   ' : 'CHYBA', x.nazev, '—', x.detail);
  if (process.argv.includes('--zapis')) fs.writeFileSync(path.join(TADY, 'protokol.md'), `# Protokol: PM2,5 a opioidy za kraje\n\nZapisuje \`node ingest/vypocty/kraje-ovzdusi-opioidy/kontrola.mjs --zapis\`, needituj ručně.\n\n**Výsledek: ${chyby.length ? `${chyby.length} kontrol neprošlo` : 'všechny kontroly prošly'}.**\n\n| Kontrola | Výsledek | Podrobnost |\n|---|---|---|\n${v.map(x => `| ${x.nazev} | ${x.ok ? 'v pořádku' : 'CHYBA'} | ${x.detail} |`).join('\n')}\n`);
  process.exit(chyby.length ? 1 : 0);
}
