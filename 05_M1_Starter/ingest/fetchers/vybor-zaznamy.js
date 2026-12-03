// Záznamy jednání Výboru pro zdravotnictví ve videoarchivu Sněmovny.
//
// Čte veřejný seznam záznamů videoarchiv.psp.cz (akce_data.php, subakce_data.php)
// a ukládá jen metadata: název, kategorii, datum, délku a odkaz na přehrávač.
// Video ani zvuk nestahuje (přepis dělá samostatně ingest/vybor-prepis.js).
//
// Podmínky užití videoarchivu (videoarchiv.psp.cz/podminky.php): záznamy lze
// stahovat a sdělovat veřejnosti, s uvedením zdroje „Kancelář Poslanecké
// sněmovny (VIDEO: KPS)“; nelze je zpeněžovat ani užít v politické kampani.
//
// User-Agent ZdraveCesko-HSPA/1.0, jeden požadavek za 3 sekundy.
// Spuštění: node ingest/fetchers/vybor-zaznamy.js [--stdout]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'data', 'vybor-zaznamy.json');

export const USER_AGENT = 'ZdraveCesko-HSPA/1.0';
export const DELAY_MS = 3000;
export const BASE = 'https://videoarchiv.psp.cz/';
export const OBDOBI = '10';
export const ZDROJ = 'Kancelář Poslanecké sněmovny (VIDEO: KPS)';

const VYBOR = /výbor(u)? pro zdravotnictví/i;
const ZDRAV = /zdravotn|nemocn|pacient|léčiv|léčb|pojišťov|duševní|onkolog|lékař|sester|paliativ|očkov/i;
const KATEGORIE_AKCI = new Set(['Seminář', 'Kulatý stůl', 'Veřejné slyšení', 'Konference']);

/** Patří záznam do přehledu? Schůze výboru vždy; semináře a kulaté stoly podle názvu. */
export function jeNas(r) {
  if (r.obdobi !== OBDOBI) return false;
  if (VYBOR.test(r.Name ?? '')) return true;
  return KATEGORIE_AKCI.has(r.catname) && ZDRAV.test(r.Name ?? '');
}

const minut = (od, do_) => {
  const m = Math.round((new Date(`${do_}:00Z`) - new Date(`${od}:00Z`)) / 60000);
  return Number.isFinite(m) && m > 0 && m < 24 * 60 ? m : null;
};

/** Řádek seznamu + jeho části → záznam pro data/vybor-zaznamy.json. */
export function naZaznam(r, casti) {
  const c = (casti ?? []).map(x => Number(x.Id)).filter(Number.isInteger);
  return {
    id: Number(r.Id),
    nazev: String(r.Name ?? '').trim(),
    kategorie: r.catname,
    vybor: VYBOR.test(r.Name ?? ''),
    datum: String(r.ts).slice(0, 10),
    od: r.ts,
    do: r.tp,
    minut: minut(r.ts, r.tp),
    casti: c,
    url: c.length ? `${BASE}playa.php?cast=${c[0]}` : BASE,
  };
}

/** Sloučí se starým souborem: ručně doplněná pole (prepis) zůstávají. */
export function sloucZaznamy(stare, nove) {
  const drive = new Map((stare ?? []).map(z => [z.id, z]));
  return nove
    .map(z => (drive.get(z.id)?.prepis ? { ...z, prepis: drive.get(z.id).prepis } : z))
    .sort((a, b) => b.od.localeCompare(a.od) || b.id - a.id);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
let posledni = 0;
async function stahniJson(url) {
  for (let pokus = 0; pokus < 4; pokus++) {
    const cekat = posledni + DELAY_MS - Date.now();
    if (cekat > 0) await sleep(cekat);
    posledni = Date.now();
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      console.error(`  chyba ${url}: ${e.cause?.code ?? e.message} (pokus ${pokus + 1}/4)`);
      await sleep(15000);
    }
  }
  throw new Error(`Nepodařilo se stáhnout ${url}`);
}

export async function sberZaznamu({ log = console.error } = {}) {
  const seznam = await stahniJson(`${BASE}akce_data.php`);
  const nase = (seznam.rows ?? []).filter(jeNas);
  log(`Videoarchiv: ${seznam.rows?.length ?? 0} záznamů, z toho ${nase.length} pro přehled`);
  const out = [];
  for (const r of nase) {
    const sub = await stahniJson(`${BASE}subakce_data.php?Id=${encodeURIComponent(r.Id)}`);
    out.push(naZaznam(r, Array.isArray(sub) ? sub : (sub.rows ?? [])));
  }
  return out;
}

async function main() {
  const stdout = process.argv.includes('--stdout');
  const stary = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { zaznamy: [] };
  const vystup = {
    version: '1.0',
    generated_at: new Date().toISOString(),
    zdroj: { nazev: ZDROJ, url: BASE, podminky: `${BASE}podminky.php` },
    zaznamy: sloucZaznamy(stary.zaznamy, await sberZaznamu()),
  };
  if (stdout) {
    console.log('<<<ZAZNAMY_JSON');
    console.log(JSON.stringify(vystup));
    console.log('ZAZNAMY_JSON>>>');
  } else {
    fs.writeFileSync(OUT, `${JSON.stringify(vystup, null, 2)}\n`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(e => { console.error(e); process.exit(1); });
}
