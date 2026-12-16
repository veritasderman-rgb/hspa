// Zprávy o síti × registr poskytovatelů ÚZIS: kontext ke zprávám pojišťoven a vyhledání „moje území“.
//
// CO TO DĚLÁ
//  1. Z otevřených dat NRPZS (ÚZIS, NR-01-06, místa poskytování zdravotních služeb) spočítá, kolik
//     ambulantních míst poskytování má oprávnění v oboru, který zpráva o síti sleduje, a to v území,
//     na kterém se obor podle nařízení vlády sleduje (ORP, okres, kraj).
//  2. Pro každý okres uloží seznam těch míst (název, adresa, ORP, obory), aby šlo na stránce ukázat,
//     kdo konkrétně v území je.
//  3. K místu připíše pojišťovny, které k 31. 12. 2024 vedly zařízení téhož IČO jako smluvní
//     (ÚZIS, NR-04-64, odvozený číselník IČZ podle údajů pojišťoven).
//  4. Sestaví převodník obec → ORP, okres, kraj (ČSÚ, vazba číselníků 65 a 43) pro hledání podle obce.
//
// CO TO NENÍ
//  - Registr eviduje OPRÁVNĚNÍ k poskytování služeb v oboru, ne smlouvu s pojišťovnou ani úvazek.
//    Počet míst v registru proto není „kolik jich má být ve zprávě“; je to jmenovatel pro čtenáře.
//  - Číselník IČZ nese smlouvu zařízení jako celku (IČZ), ne odbornost pracoviště (IČP), a končí
//    31. 12. 2024. U polikliniky smlouva na jednu odbornost neznamená smlouvu na všechny.
//  - Převod názvu oboru z registru na obor zprávy je jen tam, kde je jednoznačný
//    (ingest/mapping/pojistovny_zpravy_siti_registr.json). Obor bez protějšku zůstane prázdný.
//
// Vstupy se stahují do ingest/cache/ (gitignored): NRPZS 28 MB, číselník IČZ 68 MB, vazba ČSÚ 0,5 MB.
// Výstupy: data/pojistovny-zpravy-siti-registr.json, data/pojistovny-zpravy-siti-mista-<okres>.json,
//          data/obce-uzemi.json
//
// Spuštění: node ingest/transform_pojistovny_zpravy_siti_registr.js [--force]
//           [--nrpzs soubor.csv] [--icz soubor.csv] [--vazba soubor.csv]   (už stažené soubory)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from './config.js';
import { fetchWithRetry } from './lib/http.js';
import { parseCsv } from './lib/csv.js';
import { klic } from './lib/zpravy-siti-parse.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CACHE = path.join(__dirname, 'cache');
const OUT = path.join(ROOT, 'data', 'pojistovny-zpravy-siti-registr.json');
const OUT_DATA = path.join(ROOT, 'data');
const MISTA_PREFIX = 'pojistovny-zpravy-siti-mista-'; // plochý název: matcher middleware.js '/data/pojistovny-:path*' nepokryje podsložky
const OUT_OBCE = path.join(ROOT, 'data', 'obce-uzemi.json');

export const ICZ_CSV_URL = 'https://data.mzcr.cz/data/distribuce/456/Otevrena-data-NR-04-64-ciselnik-icz-pojistovny-historicke.csv';
export const CSU_VAZBA_URL = 'https://apl2.czso.cz/iSMS/do_cis_export?kodcis=65&typdat=1&cisvaz=43_1182&datpohl=01.01.2026&cisjaz=203&format=2&separator=%3B';
export const ICZ_STAV_K = '2024-12-31';
const ZP = ['111', '201', '205', '207', '209', '211', '213'];

/** Název souboru se seznamem míst pro okres. */
export const slugOkresu = (okres) => String(okres).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Obory péče v registru: seznam oddělený čárkou; názvy samy čárku neobsahují. */
export const oboryRegistru = (text) => String(text || '').split(',').map((x) => x.trim()).filter(Boolean);

/**
 * Sestaví převodník „název oboru v registru“ → id oborů zprávy.
 * @returns {(nazev: string) => string[]}
 */
export function prevodOboru(mapping) {
  const m = new Map();
  for (const [id, nazvy] of Object.entries(mapping.obory)) for (const n of nazvy) m.set(klic(n), [...(m.get(klic(n)) || []), id]);
  for (const [n, ids] of Object.entries(mapping.spolecne || {})) m.set(klic(n), [...(m.get(klic(n)) || []), ...ids]);
  return (nazev) => m.get(klic(nazev)) || [];
}

/**
 * Obory zprávy, které místo z registru pokrývá.
 * Ambulantní obory: forma péče musí obsahovat „ambulantní“. Domácí péče (925): forma „domácí péče“
 * a profese ze seznamu mapování.
 */
export function oboryMista(radek, mapping, prevod) {
  const forma = String(radek.ZZ_forma_pece || '').toLowerCase();
  const nazvy = oboryRegistru(radek.ZZ_obor_pece);
  const out = new Set();
  if (forma.includes(mapping.forma_ambulantni)) for (const n of nazvy) for (const id of prevod(n)) out.add(id);
  const dp = mapping.domaci_pece;
  if (dp && forma.includes('domácí péče') && nazvy.some((n) => dp.profese.some((p) => klic(p) === klic(n)))) out.add(dp.obor);
  return [...out].sort();
}

/**
 * Smluvní zařízení podle číselníku IČZ: IČO → množina kódů ZP (platné k ICZ_STAV_K).
 */
export function smlouvyPodleIco(radky, stavK = ICZ_STAV_K) {
  const out = new Map();
  for (const r of radky) {
    if (String(r.posledni_zaznam) !== '1' || String(r.smluvni_zarizeni) !== '1') continue;
    const zp = String(r.CPO);
    if (!ZP.includes(zp)) continue;
    if (!r.plat_do_rozsirena || r.plat_do_rozsirena < stavK) continue;
    if (r.plat_od_rozsirena && r.plat_od_rozsirena > stavK) continue;
    const ico = String(r.ICO ?? '').trim().padStart(8, '0');
    if (/^0+$/.test(ico)) continue;
    if (!out.has(ico)) out.set(ico, new Set());
    out.get(ico).add(zp);
  }
  return out;
}

/**
 * Jádro: z řádků registru spočítá místa po oborech a územích a seznamy míst po okresech.
 * @param {object[]} radky řádky NRPZS
 * @param {{obory: {id:string, uroven:string}[], kanon: {orp:Map, okres:Map, kraj:Map}}} sit obory a kanonické názvy území ze zpráv
 */
export function sestavRegistr(radky, mapping, sit, smlouvy = new Map()) {
  const prevod = prevodOboru(mapping);
  const uroven = new Map(sit.obory.map((o) => [o.id, o.uroven]));
  const pocty = {}; // oborId → { název území → počet míst }
  const cr = {};
  const mista = new Map(); // okres → pole míst
  const neznama = new Set();
  const videno = new Set();
  let bezUzemi = 0;
  for (const r of radky) {
    const ids = oboryMista(r, mapping, prevod).filter((id) => uroven.has(id));
    if (!ids.length) continue;
    const idMista = `${r.ZZ_ID}|${r.ZZ_misto_poskytovani_ID}`;
    if (videno.has(idMista)) continue; // registr má místo jednou; pojistka proti duplicitě v exportu
    videno.add(idMista);
    const u = {
      // Praha je ve zprávách jedno ORP; registr ji dělí na správní obvody Praha 1–22
      orp: sit.kanon.orp.get(klic(/^Praha \d+$/.test(r.ZZ_ORP_nazev || '') ? 'Praha' : r.ZZ_ORP_nazev)),
      okres: sit.kanon.okres.get(klic(r.ZZ_okres_nazev === 'Hlavní město Praha' ? 'Praha' : r.ZZ_okres_nazev)),
      kraj: sit.kanon.kraj.get(klic(r.ZZ_kraj_nazev)),
    };
    if (!u.kraj && u.okres) u.kraj = sit.krajOkresu?.get(u.okres); // řádek registru bez názvu kraje
    if (!u.okres || !u.kraj || !u.orp) {
      // domácí péče a část míst nemá adresu; jiné neznámé území je chyba převodu názvů
      if (r.ZZ_okres_nazev || r.ZZ_ORP_nazev) neznama.add(`${r.ZZ_kraj_nazev}|${r.ZZ_okres_nazev}|${r.ZZ_ORP_nazev}`);
      bezUzemi += 1;
      continue;
    }
    for (const id of ids) {
      const nazev = u[uroven.get(id)];
      pocty[id] ||= {};
      pocty[id][nazev] = (pocty[id][nazev] || 0) + 1;
      cr[id] = (cr[id] || 0) + 1;
    }
    const ico = String(r.poskytovatel_ICO ?? '').trim().padStart(8, '0');
    const adresa = [r.ZZ_ulice, r.ZZ_cislo_domovni_orientacni].filter(Boolean).join(' ');
    if (!mista.has(u.okres)) mista.set(u.okres, []);
    mista.get(u.okres).push([
      r.ZZ_nazev || r.poskytovatel_nazev || '', r.ZZ_obec || '', adresa, u.orp, ids,
      [...(smlouvy.get(ico) || [])].sort(),
    ]);
  }
  for (const pole of mista.values()) pole.sort((a, b) => a[1].localeCompare(b[1], 'cs') || a[0].localeCompare(b[0], 'cs'));
  return { pocty, cr, mista, neznama: [...neznama], bezUzemi };
}

/**
 * Převodník obcí: ČSÚ dává obec → ORP, gazetteer (data/obce-gps.json) obec → okres.
 * @returns {{orp:string[], okres:string[], obce:[string, number, number][], chyby:string[]}}
 */
export function sestavObce(vazba, gazetteer, kanon) {
  const orpKod = new Map(vazba.map((r) => [String(r.chodnota2), r.text1]));
  const orp = []; const okres = []; const iOrp = new Map(); const iOkres = new Map();
  const idx = (pole, mapa, nazev) => { if (!mapa.has(nazev)) { mapa.set(nazev, pole.length); pole.push(nazev); } return mapa.get(nazev); };
  const obce = []; const chyby = [];
  const orpObce = (kod) => kanon.orp.get(klic(orpKod.get(String(kod || '').replace(/^CZ/, '')) || ''));
  const okresObce = (okr) => kanon.okres.get(klic(okr === 'Hlavní město Praha' ? 'Praha' : okr));
  // gazetteer nemá u několika obcí okres: vezme se okres, do kterého patří většina obcí téhož ORP
  const hlasy = new Map();
  for (const [, , , okr, kod] of gazetteer) {
    const o = okresObce(okr); const p = orpObce(kod);
    if (!o || !p) continue;
    if (!hlasy.has(p)) hlasy.set(p, new Map());
    hlasy.get(p).set(o, (hlasy.get(p).get(o) || 0) + 1);
  }
  const okresOrp = (p) => (p === 'Praha' ? 'Praha' : [...(hlasy.get(p) || [])].sort((a, b) => b[1] - a[1])[0]?.[0]);
  for (const [nazev, , , okr, kod] of gazetteer) {
    const p = orpObce(kod);
    const o = okresObce(okr) || (p && okresOrp(p));
    if (!o || !p) { chyby.push(`${nazev} (${okr}, ${kod}): ${!p ? 'neznámé ORP' : 'neznámý okres'}`); continue; }
    obce.push([nazev, idx(okres, iOkres, o), idx(orp, iOrp, p)]);
  }
  obce.sort((a, b) => a[0].localeCompare(b[0], 'cs') || okres[a[1]].localeCompare(okres[b[1]], 'cs'));
  return { orp, okres, obce, chyby };
}

async function nacti(nazev, url, soubor, force) {
  if (soubor) return { text: fs.readFileSync(soubor, 'utf8'), zmeneno: null };
  const cesta = path.join(CACHE, nazev);
  if (!force && fs.existsSync(cesta) && Date.now() - fs.statSync(cesta).mtimeMs < 7 * 864e5) return { text: fs.readFileSync(cesta, 'utf8'), zmeneno: null };
  console.log(`  [registr] stahuji ${url}`);
  const text = await fetchWithRetry(url, { parse: 'text', timeoutMs: 300_000 });
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(cesta, text);
  await new Promise((r) => setTimeout(r, 1000)); // nejvýš 1 požadavek za sekundu
  return { text, zmeneno: null };
}

export async function main(argv = process.argv.slice(2)) {
  const arg = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : null; };
  const force = argv.includes('--force');
  const mapping = JSON.parse(fs.readFileSync(path.join(__dirname, 'mapping', 'pojistovny_zpravy_siti_registr.json'), 'utf8'));
  const siti = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'pojistovny-zpravy-siti.json'), 'utf8'));
  const gaz = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'obce-gps.json'), 'utf8')).obce;

  // kanonické názvy území = ty, které nese dataset zpráv
  const kanon = { orp: new Map(), okres: new Map(), kraj: new Map() };
  const krajOkresu = new Map();
  for (const o of siti.obory) for (const r of o.uzemi) { kanon[o.uroven].set(klic(r.u), r.u); if (r.k) kanon.kraj.set(klic(r.k), r.k); if (r.k && o.uroven === 'okres') krajOkresu.set(r.u, r.k); }

  const nrpzs = parseCsv((await nacti('nrpzs_mista.csv', CONFIG.uzis.nrpzs_opendata_csv, arg('nrpzs'), force)).text);
  const icz = parseCsv((await nacti('pojistovny_icz.csv', ICZ_CSV_URL, arg('icz'), force)).text);
  const vazba = parseCsv((await nacti('csu_orp_obce.csv', CSU_VAZBA_URL, arg('vazba'), force)).text, { delimiter: [';', ','] });

  const smlouvy = smlouvyPodleIco(icz);
  const reg = sestavRegistr(nrpzs, mapping, { obory: siti.obory, kanon, krajOkresu }, smlouvy);
  if (reg.neznama.length) throw new Error(`Registr: ${reg.neznama.length} území neznám, např. ${reg.neznama.slice(0, 5).join(' ; ')}`);
  const obce = sestavObce(vazba, gaz, kanon);
  if (obce.chyby.length > 5) throw new Error(`Obce: ${obce.chyby.length} nepřevedených, např. ${obce.chyby.slice(0, 5).join(' ; ')}`);

  const stavK = arg('stav') || new Date().toISOString().slice(0, 10);
  const bezProtejsku = siti.obory.filter((o) => !reg.cr[o.id]).map((o) => o.id);
  const doc = {
    version: '1.0',
    stav_k: stavK,
    jednotka: 'místo poskytování zdravotních služeb s oprávněním v oboru (ambulantní forma péče; u domácí péče forma „domácí péče“)',
    upozorneni: [
      'Registr eviduje oprávnění poskytovat služby v oboru. Neříká, jestli má poskytovatel smlouvu s pojišťovnou, ani jaký úvazek v oboru pracuje.',
      'Jedno místo může mít oprávnění ve více oborech a počítá se v každém z nich.',
      `Smlouva s pojišťovnou je z číselníku IČZ (ÚZIS, NR-04-64), stav k ${ICZ_STAV_K}: týká se zařízení jako celku podle IČO, ne jednotlivé odbornosti.`,
    ],
    zdroje: [
      { id: 'nrpzs', nazev: 'ÚZIS · NRPZS, místa poskytování zdravotních služeb (NR-01-06)', url: CONFIG.uzis.nrpzs_opendata_csv, stazeno: stavK, radku: nrpzs.length },
      { id: 'icz', nazev: 'ÚZIS · odvozený číselník IČZ podle údajů pojišťoven (NR-04-64)', url: ICZ_CSV_URL, stav_k: ICZ_STAV_K, ico_se_smlouvou: smlouvy.size },
      { id: 'csu', nazev: 'ČSÚ · vazba číselníků ORP (65) a obcí (43)', url: CSU_VAZBA_URL, radku: vazba.length },
    ],
    mist_celkem: [...reg.mista.values()].reduce((s, p) => s + p.length, 0),
    mist_bez_uzemi: reg.bezUzemi,
    bez_protejsku: Object.fromEntries(bezProtejsku.map((id) => [id, mapping.bez_protejsku?.[id] || 'Registr tento obor samostatně nevede nebo ho nelze jednoznačně převést.'])),
    obory: Object.fromEntries(Object.keys(reg.cr).sort().map((id) => [id, { cr: reg.cr[id], uzemi: reg.pocty[id] }])),
    // ORP, jehož místa leží ve více okresech: stránka musí pro seznam míst načíst všechny
    orp_okresy: (() => {
      const m = new Map();
      for (const [okres, pole] of reg.mista) for (const x of pole) { if (!m.has(x[3])) m.set(x[3], new Set()); m.get(x[3]).add(okres); }
      return Object.fromEntries([...m].filter(([, o]) => o.size > 1).sort((a, b) => a[0].localeCompare(b[0], 'cs')).map(([orp, o]) => [orp, [...o].sort((a, b) => a.localeCompare(b, 'cs'))]));
    })(),
    okresy: Object.fromEntries([...reg.mista].sort((a, b) => a[0].localeCompare(b[0], 'cs')).map(([o, p]) => [o, { soubor: `${slugOkresu(o)}.json`, mist: p.length }])),
  };
  fs.writeFileSync(OUT, `${JSON.stringify(doc)}\n`);
  for (const f of fs.readdirSync(OUT_DATA)) if (f.startsWith(MISTA_PREFIX) && f.endsWith('.json')) fs.rmSync(path.join(OUT_DATA, f));
  for (const [okres, pole] of reg.mista) {
    fs.writeFileSync(path.join(OUT_DATA, `${MISTA_PREFIX}${slugOkresu(okres)}.json`), `${JSON.stringify({ okres, stav_k: stavK, pole: ['nazev', 'obec', 'adresa', 'orp', 'obory', 'smlouva_zp_2024'], mista: pole })}\n`);
  }
  fs.writeFileSync(OUT_OBCE, `${JSON.stringify({ version: '1.0', zdroj: 'ČSÚ (vazba ORP–obec, stav k 1. 1. 2026) a data/obce-gps.json', pole: ['nazev', 'okres (index)', 'orp (index)'], orp: obce.orp, okres: obce.okres, obce: obce.obce })}\n`);
  console.log(`pojistovny-zpravy-siti-registr.json: ${doc.mist_celkem} míst, ${Object.keys(doc.obory).length} oborů, bez protějšku ${bezProtejsku.join(', ') || '—'}, bez území ${reg.bezUzemi}`);
  console.log(`obce-uzemi.json: ${obce.obce.length} obcí, nepřevedeno ${obce.chyby.length}${obce.chyby.length ? ` (${obce.chyby.join('; ')})` : ''}`);
  return doc;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
