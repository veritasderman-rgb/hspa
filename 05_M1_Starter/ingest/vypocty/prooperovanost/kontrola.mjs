#!/usr/bin/env node
// Druhý, nezávisle napsaný přepočet prooperovanosti (hlavní výpočet: vypocet.py).
// Čte tytéž soubory z ingest/cache/onconet a porovná KAŽDÉ číslo v data/prooperovanost.json.
//   node ingest/vypocty/prooperovanost/kontrola.mjs      (nejdřív pusť vypocet.py)

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CACHE = path.join(ROOT, 'ingest', 'cache', 'onconet');

export const DIAGNOZY = {
  c25: {
    nazev: 'Rakovina slinivky (C25)',
    // Levostranná pankreatektomie, Whippleova operace, totální pankreatoduodenektomie.
    // 51329 (lokální excize) vynecháno: kód zahrnuje i nekrektomii, tedy výkon pro zánět.
    kody: ['51321', '51323', '51327'],
    drg: [],
  },
  c34: {
    nazev: 'Rakovina plic (C34)',
    // Pneumonektomie, lobektomie, segmentální a klínovitá resekce, otevřeně i torakoskopicky.
    kody: ['57247', '57249', '57251', '90870', '90842'],
    // Od roku 2022 části operací kód resekce v sadě chybí (novější kódy ÚZIS do výčtu
    // nezařadil). Hospitalizace je ale zařazená do DRG báze pro resekci plic:
    // 04-I02 anatomická, 04-I03 extraanatomická resekce.
    drg: ['04-I02', '04-I03'],
  },
};

export const KRAJE = {
  CZ010: 'Praha', CZ020: 'Středočeský', CZ031: 'Jihočeský', CZ032: 'Plzeňský', CZ041: 'Karlovarský',
  CZ042: 'Ústecký', CZ051: 'Liberecký', CZ052: 'Královéhradecký', CZ053: 'Pardubický', CZ063: 'Vysočina',
  CZ064: 'Jihomoravský', CZ071: 'Olomoucký', CZ072: 'Zlínský', CZ080: 'Moravskoslezský',
};
export const VEK = {
  102: '18–29', 103: '30–39', 104: '40–49', 105: '50–59', 106: '60–69', 107: '70–79', 108: '80–89', 109: '90 a více',
};
const PRIDRUZENE = [
  'dcci_infarkt_myokardu', 'dcci_srdecni_selhani', 'dcci_onemocneni_perifernich_cev', 'dcci_cevni_nemoci_mozku',
  'dcci_demence', 'dcci_chronicke_plicni_onemocneni', 'dcci_diabetes_s_chronickymi_komplikacemi',
  'dcci_onemocneni_ledvin', 'dcci_stredne_zavazne_nebo_vazne_onemocneni_jater',
];
const OBDOBI = [2021, 2024];
const MIN_N = 10; // menší skupiny se nezveřejňují

export function radekCsv(line, sep) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Byl nádor odstraněn při primární léčbě? Příznak je_pl_oper nestačí, zahrnuje i stenty a endoskopii. */
export function jeResekce(r, { kody, drg }) {
  for (let i = 1; i <= 20; i++) if (kody.includes((r[`pl_kod_lecby_${i}`] || '').trim())) return true;
  return drg.some(b => (r.pl_hp_drg_prvni || '').startsWith(b) || (r.pl_hp_drg_posledni || '').startsWith(b));
}

/** Wilsonův 95% interval, v procentech na jedno desetinné místo. */
export function wilson(k, n) {
  const z = 1.96; const p = k / n; const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n); const h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - h) / d, (c + h) / d].map(x => r1(x * 100));
}
const r1 = x => Math.round(x * 10) / 10;

function podil(rows, f) {
  const n = rows.length; if (n < MIN_N) return null;
  const k = rows.filter(f).length; const [od, doo] = wilson(k, n);
  return { nemocnych: n, pocet: k, podil: r1((k / n) * 100), od, do: doo };
}
const skup = (rows, key) => rows.reduce((m, r) => ((m[key(r)] ??= []).push(r), m), {});

/**
 * Nepřímá standardizace na věk a stadium: kolik operací by kraj měl, kdyby se u stejně
 * starých lidí ve stejném stadiu operovalo jako v průměru celé země.
 */
export function standardizuj(rows, f, klicSkupiny) {
  const vrstvy = skup(rows, r => `${r.vek}|${r.stadium}`);
  const sazba = Object.fromEntries(Object.entries(vrstvy).map(([k, v]) => [k, v.filter(f).length / v.length]));
  const celkem = rows.filter(f).length / rows.length;
  return Object.fromEntries(Object.entries(skup(rows, klicSkupiny)).map(([k, v]) => {
    const o = v.filter(f).length; const e = v.reduce((s, r) => s + sazba[`${r.vek}|${r.stadium}`], 0);
    // Byarova aproximace intervalu pro poměr pozorovaných a očekávaných
    const lo = o ? (o * (1 - 1 / (9 * o) - 1.96 / (3 * Math.sqrt(o))) ** 3) / e : 0;
    const hi = ((o + 1) * (1 - 1 / (9 * (o + 1)) + 1.96 / (3 * Math.sqrt(o + 1))) ** 3) / e;
    return [k, { ocekavano: r1(e), standardizovany: r1((o / e) * celkem * 100), std_od: r1(lo * celkem * 100), std_do: Math.min(100, r1(hi * celkem * 100)) }];
  }));
}

export function spocitej(rows, id) {
  const res = r => r.res; const mdt = r => r.mdt;
  const [a, b] = OBDOBI; const obd = rows.filter(r => r.rok >= a && r.rok <= b);
  const brzy = r => r.stadium === '1' || r.stadium === '2'; const i3 = r => brzy(r) || r.stadium === '3';
  const roky = [...new Set(rows.map(r => r.rok))].sort();
  const tab = (rs, key, f) => Object.fromEntries(Object.entries(skup(rs, key)).map(([k, v]) => [k, podil(v, f)]));
  const kraje = (rs, f) => {
    const s = standardizuj(rs, f, r => r.kraj); const p = tab(rs, r => r.kraj, f);
    return Object.keys(KRAJE).map(k => ({ kod: k, kraj: KRAJE[k], ...p[k], ...s[k] }));
  };
  const vek = (rs, f) => Object.entries(tab(rs, r => r.vek, f)).filter(([, v]) => v).map(([k, v]) => ({ vek: VEK[k], ...v }));
  const nic = r => !r.res && !r.lecba;
  const out = {
    nazev: DIAGNOZY[id].nazev, kody: DIAGNOZY[id].kody, drg: DIAGNOZY[id].drg,
    roky: roky.map(y => { const v = rows.filter(r => r.rok === y); return { rok: y, vsichni: podil(v, res), stadia_1_2: podil(v.filter(brzy), res), stadium_4_podil: r1((v.filter(r => r.stadium === '4').length / v.length) * 100), tym: podil(v, mdt) }; }),
    obdobi: `${a}–${b}`,
    celkem: podil(obd, res),
    stadia: Object.entries(tab(obd, r => r.stadium, res)).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, v]) => ({ stadium: k, ...v })),
    casna_bez_lecby: podil(obd.filter(brzy), nic),
    kraje_resekce: kraje(obd.filter(i3), res),
    kraje_tym: kraje(obd.filter(r => i3(r) && r.rok >= 2023), mdt),
    vek_resekce: vek(obd.filter(brzy), res),
    vek_resekce_bez_pridruzenych: vek(obd.filter(r => brzy(r) && r.pridruzene === 0), res),
    vek_bez_lecby: vek(obd.filter(brzy), nic),
    vek_tym: vek(obd.filter(brzy), mdt),
    umrti_90_dni: (() => {
      const op = rows.filter(r => r.den != null && r.rok >= a && r.rok <= 2023 && !(r.umrti != null && r.umrti < r.den));
      const f = r => r.umrti != null && r.umrti - r.den <= 90;
      return { obdobi: '2021–2023', celkem: podil(op, f), vek: vek(op, f) };
    })(),
  };
  if (id === 'c34') {
    out.nemalobunecne = [2019, 2020, 2021, 2022, 2023, 2024].map(y => {
      const v = rows.filter(r => r.rok === y);
      return { rok: y, bez_malobunecneho: podil(v.filter(r => r.typ !== '4'), res), jen_urceny_typ: podil(v.filter(r => ['1', '2', '3', '5'].includes(r.typ)), res) };
    });
    out.jen_podle_kodu = [2019, 2020, 2021, 2022, 2023, 2024].map(y => ({ rok: y, ...podil(rows.filter(r => r.rok === y), r => r.resKod) }));
  } else {
    out.bez_neuroendokrinnich = roky.filter(y => y >= 2019).map(y => ({ rok: y, ...podil(rows.filter(r => r.rok === y && !/^8(15|24)/.test(r.morf)), res) }));
  }
  return out;
}

export function naRadek(raw, id) {
  const def = DIAGNOZY[id]; const c = v => (v === '' || v == null || v === 'NA' ? null : Number(v));
  let den = null;
  for (let i = 1; i <= 20; i++) if (def.kody.includes((raw[`pl_kod_lecby_${i}`] || '').trim())) { const t = c(raw[`time_datum_dg_to_zahajeni_pl_lecba_${i}`]); if (t != null && (den == null || t > den)) den = t; }
  return {
    rok: Number(raw.rok_dg), stadium: raw.stadium, kraj: raw.kraj_kod, vek: raw.vekova_kategorie_10let_dg, typ: raw.klasifikace_zn_plic_who2015_kod, morf: raw.morfologie_kod,
    res: jeResekce(raw, def), resKod: jeResekce(raw, { ...def, drg: [] }), den,
    mdt: raw.je_mdt === '1', lecba: ['je_pl_radio', 'je_pl_chemo', 'je_pl_target'].some(k => raw[k] === '1'),
    pridruzene: PRIDRUZENE.filter(k => raw[k] === '1').length, umrti: raw.umrti === '1' ? c(raw.time_datum_dg_to_umrti) : null,
  };
}

async function nacti(id) {
  const f = path.join(CACHE, `otevrena-data-${id}.csv`);
  const rl = readline.createInterface({ input: fs.createReadStream(f, 'utf8'), crlfDelay: Infinity });
  let h = null; let sep = ','; const rows = [];
  for await (const line of rl) {
    if (!line) continue;
    if (!h) { const l = line.replace(/^\uFEFF/, ''); sep = l.includes(';') ? ';' : ','; h = radekCsv(l, sep); continue; }
    const v = radekCsv(line, sep);
    if (v.length !== h.length) throw new Error(`${id}: řádek ${rows.length + 2} má ${v.length} polí místo ${h.length}`);
    rows.push(naRadek(Object.fromEntries(h.map((k, i) => [k, v[i]])), id));
  }
  return rows;
}

/** Rekurzivní porovnání; vrací seznam cest, kde se výsledky liší. */
export function rozdily(a, b, cesta = '') {
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(k => rozdily(a[k], b[k], `${cesta}/${k}`));
  }
  return a === b ? [] : [`${cesta}: ${JSON.stringify(a)} × ${JSON.stringify(b)}`];
}
const cisel = x => (x && typeof x === 'object' ? Object.values(x).reduce((s, v) => s + cisel(v), 0) : typeof x === 'number' ? 1 : 0);

async function main() {
  const hotovo = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'prooperovanost.json'), 'utf8')).diagnozy;
  const znovu = {};
  for (const id of Object.keys(DIAGNOZY)) znovu[id] = spocitej(await nacti(id), id);
  const r = rozdily(hotovo, znovu);
  if (r.length) { console.error(`✗ ${r.length} rozdílů proti vypocet.py`); r.slice(0, 40).forEach(x => console.error('  ' + x)); process.exit(1); }
  console.log(`✓ nezávislý přepočet sedí: ${cisel(hotovo)} čísel bez rozdílu`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e); process.exit(1); });
