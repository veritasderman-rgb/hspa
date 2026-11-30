// Úplnost dat srovnávače po pojišťovnách: má každá ze sedmi ZP stejná data jako ostatní?
//
// Projde data/pojistovny*.json, v každém najde skupiny klíčované pojišťovnou (objekt s kódy ZP
// nebo pole záznamů s `kod`) a porovná, které údaje má která pojišťovna vyplněné. „Očekávaný“ je
// údaj, který má vyplněný aspoň polovina pojišťoven (≥ 4 ze 7): co má jen jedna nebo dvě, je
// zvláštnost zdroje, ne mezera ostatních. Katalogy s vlastními položkami každé pojišťovny
// (příspěvky, smluvní programy) se neporovnávají po položkách, jen zda ZP nějaké má. Kódy odborností
// se kryjí s kódy pojišťoven (201, 205, 207, 209), proto číselník odborností není skupina pojišťoven.
//
//   npm run audit:pojistovny-uplnost            tabulka dataset × ZP a seznam mezer
//   node scripts/pojistovny-uplnost.js --json   strojově čitelný výstup
//
// Čistá funkce `uplnost(datasety)` → { datasety: [{soubor, ocekavano, zp: {kód: {ma, chybi[]}}}], celkem }.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const KODY = ['111', '201', '205', '207', '209', '211', '213'];
export const ZKRATKY = { 111: 'VZP', 201: 'VoZP', 205: 'ČPZP', 207: 'OZP', 209: 'ZPŠ', 211: 'ZP MV', 213: 'RBP' };
/** Katalogy: každá ZP má vlastní položky; porovnává se jen, zda je kolekce položek (hodnota = její klíč) neprázdná. */
const KATALOGY = { 'pojistovny-prispevky.json': 'prispevky', 'pojistovny-smluvni-programy.json': 'programy' };
/** Klíče, které nejsou údaj o pojišťovně (popisky, zdroje, poznámky redakce). */
const PRESKOC = new Set(['zdroj', 'zdroje', 'pozn', 'poznamka', 'poznamky', 'poznamky_autora', 'poznamky_zdroje', 'citace', 'url', 'kod', 'zkratka', 'nazev', 'nazev_alt', 'soubor', 'radek', 'definice', 'popis', 'overeno', 'stav_k', 'kontroly']);
const PRAH = 4;

const prazdne = (v) => v == null || v === '' || (Array.isArray(v) && !v.length)
  || (typeof v === 'object' && !Array.isArray(v) && 'hodnota' in v && v.hodnota == null);
const klicPolozky = (x) => x?.rok ?? x?.id ?? x?.key ?? x?.mesic ?? null;

/** Zploští hodnotu na { cesta: true|false } (true = vyplněno). */
export function listy(v, p = '', out = {}, hloubka = 0) {
  if (prazdne(v)) { out[p || '.'] = false; return out; }
  if (Array.isArray(v)) {
    if (v.every((x) => x && typeof x === 'object' && !Array.isArray(x) && klicPolozky(x) != null)) { for (const x of v) listy(x, `${p}[${klicPolozky(x)}]`, out, hloubka + 1); return out; }
    out[p || '.'] = true; return out;
  }
  if (typeof v === 'object') {
    if ('hodnota' in v || hloubka > 6) { out[p || '.'] = true; return out; }
    for (const [k, x] of Object.entries(v)) { if (k.startsWith('_') || PRESKOC.has(k)) continue; listy(x, p ? `${p}.${k}` : k, out, hloubka + 1); }
    return out;
  }
  out[p || '.'] = true;
  return out;
}

/** Má záznam pojišťovny v katalogu aspoň jednu položku? Rozhoduje kolekce položek, ne metadata záznamu (odkazy, data ověření). */
export function maPolozky(zaznam, kolekce) {
  const v = zaznam && typeof zaznam === 'object' ? zaznam[kolekce] : null;
  return Array.isArray(v) ? v.length > 0 : Boolean(v && typeof v === 'object' && Object.keys(v).length);
}

/** Skupiny klíčované pojišťovnou kdekoli v datasetu: [{cesta, zp: {kód: hodnota}}]. */
export function skupinyZp(v, p = '', out = []) {
  if (!v || typeof v !== 'object') return out;
  let sk = null;
  if (Array.isArray(v)) {
    const z = v.filter((x) => x && typeof x === 'object' && KODY.includes(String(x.kod ?? x.zp ?? '')));
    if (z.length >= PRAH && z.length === v.length) sk = Object.fromEntries(z.map((x) => [String(x.kod ?? x.zp), x]));
  } else {
    const kl = Object.keys(v).filter((k) => KODY.includes(k));
    // kódy odborností (201 rehabilitace, 205 pneumologie…) se kryjí s kódy pojišťoven: objekt, který má
    // i jiné trojmístné klíče, je číselník odborností, ne skupina pojišťoven
    const jineKody = Object.keys(v).some((k) => /^\d{3}$/.test(k) && !KODY.includes(k));
    if (kl.length >= PRAH && !jineKody) sk = Object.fromEntries(kl.map((k) => [k, v[k]]));
    else if (jineKody) return out;
  }
  if (sk) { out.push({ cesta: p || '(kořen)', zp: sk }); return out; }
  for (const [k, x] of Array.isArray(v) ? v.entries() : Object.entries(v)) skupinyZp(x, Array.isArray(v) ? `${p}[${klicPolozky(x) ?? k}]` : (p ? `${p}.${k}` : k), out);
  return out;
}

/** @param {Record<string, object>} datasety  název souboru → obsah */
export function uplnost(datasety) {
  const vysledek = [];
  for (const [soubor, data] of Object.entries(datasety)) {
    const zp = Object.fromEntries(KODY.map((k) => [k, { ma: 0, chybi: [] }]));
    let ocekavano = 0;
    for (const sk of skupinyZp(data)) {
      if (KATALOGY[soubor]) { // jen: má pojišťovna v katalogu aspoň něco?
        ocekavano += 1;
        for (const k of KODY) { if (maPolozky(sk.zp[k], KATALOGY[soubor])) zp[k].ma += 1; else zp[k].chybi.push(`${sk.cesta}: žádná položka`); }
        continue;
      }
      const per = Object.fromEntries(KODY.map((k) => [k, k in sk.zp ? listy(sk.zp[k]) : {}]));
      const cesty = new Set(Object.values(per).flatMap((o) => Object.keys(o)));
      for (const c of cesty) {
        const maji = KODY.filter((k) => per[k][c] === true);
        if (maji.length < PRAH) continue; // zvláštnost zdroje, ne mezera
        ocekavano += 1;
        for (const k of KODY) { if (maji.includes(k)) zp[k].ma += 1; else zp[k].chybi.push(sk.cesta === '(kořen)' || sk.cesta === 'pojistovny' ? c : `${sk.cesta} › ${c}`); }
      }
    }
    if (ocekavano) vysledek.push({ soubor, ocekavano, zp });
  }
  const celkem = Object.fromEntries(KODY.map((k) => [k, { ma: vysledek.reduce((s, d) => s + d.zp[k].ma, 0), ocekavano: vysledek.reduce((s, d) => s + d.ocekavano, 0) }]));
  return { datasety: vysledek, celkem };
}

export function nacti(dir) {
  return Object.fromEntries(fs.readdirSync(dir).filter((f) => /^pojistovny.*\.json$/.test(f)).sort().map((f) => [f, JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))]));
}

function main() {
  const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
  const u = uplnost(nacti(dir));
  if (process.argv.includes('--json')) { process.stdout.write(`${JSON.stringify(u, null, 1)}\n`); return; }
  const pct = (a, b) => `${Math.round((a / b) * 100)} %`.padStart(7);
  console.log(`${'dataset'.padEnd(38)}${'údajů'.padStart(6)}${KODY.map((k) => ZKRATKY[k].padStart(7)).join('')}`);
  for (const d of u.datasety) console.log(`${d.soubor.replace('pojistovny-', '').replace('.json', '').padEnd(38)}${String(d.ocekavano).padStart(6)}${KODY.map((k) => pct(d.zp[k].ma, d.ocekavano)).join('')}`);
  console.log(`${'CELKEM'.padEnd(38)}${String(u.celkem['111'].ocekavano).padStart(6)}${KODY.map((k) => pct(u.celkem[k].ma, u.celkem[k].ocekavano)).join('')}`);
  console.log('\nCo komu chybí (údaj má aspoň polovina pojišťoven):');
  for (const k of KODY) {
    console.log(`\n${ZKRATKY[k]} (${k}): ${u.celkem[k].ocekavano - u.celkem[k].ma} mezer`);
    for (const d of u.datasety) { const c = d.zp[k].chybi; if (c.length) console.log(`  ${d.soubor.replace('pojistovny-', '').replace('.json', '')}: ${c.length}× ${c.slice(0, 6).join(' | ')}${c.length > 6 ? ` … a ${c.length - 6} dalších` : ''}`); }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
