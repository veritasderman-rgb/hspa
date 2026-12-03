// Oficiální portréty členů Výboru pro zdravotnictví z webu Sněmovny.
//
// Pro každou osobu z data/hlasy.json, která má psp_url (detail.sqw?id=…),
// stáhne její fotografii z www.psp.cz. Fotografie se v repozitáři neukládá
// v původní podobě: slouží jen jako předloha pro kreslený portrét
// (scripts/build-hlasy-portrety.js). Užití fotografií Kanceláře Poslanecké
// sněmovny je rozhodnutí vydavatele z 3. 12. 2026.
//
// Před stahováním čte robots.txt a cestu, kterou zakazuje, nestáhne.
// User-Agent ZdraveCesko-HSPA/1.0, jeden požadavek za 3 sekundy.
//
// Spuštění:
//   node ingest/fetchers/psp-fotky.js            → ingest/cache/psp-fotky/<id osoby>.jpg
//   node ingest/fetchers/psp-fotky.js --stdout   → base64 do logu (běh z Actions)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
export const CACHE = path.join(ROOT, 'ingest', 'cache', 'psp-fotky');
const USER_AGENT = 'ZdraveCesko-HSPA/1.0';
const DELAY_MS = 3000;
const ORIGIN = 'https://www.psp.cz';
export const OBDOBI = '2025ps';

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Zákazy pro „User-agent: *“ z robots.txt jako pole regulárních výrazů. */
export function zakazyRobots(txt) {
  const out = [];
  let plati = false;
  for (const radek of String(txt ?? '').split(/\r?\n/)) {
    const r = radek.replace(/#.*/, '').trim();
    const m = r.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const [, klic, hodnota] = m;
    if (/^user-agent$/i.test(klic)) plati = hodnota === '*';
    else if (plati && /^disallow$/i.test(klic) && hodnota) {
      const re = hodnota.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$|\$$/, '$');
      out.push(new RegExp(`^${re}`));
    }
  }
  return out;
}

export const jeZakazano = (cesta, zakazy) => zakazy.some(re => re.test(cesta));

/** Číslo poslance z odkazu detail.sqw?id=… */
export const pspId = url => String(url ?? '').match(/detail\.sqw\?id=(\d+)/)?.[1] ?? null;

/** Adresa fotografie na stránce poslance (první obrázek ze složky poslanci). */
export function fotoZDetailu(html) {
  const m = String(html ?? '').match(/<img[^>]+src="([^"]*\/poslanci\/i\d+\.jpg)"/i);
  return m ? new URL(m[1], ORIGIN).href : null;
}

let posledni = 0;
async function stahni(url) {
  const cekat = posledni + DELAY_MS - Date.now();
  if (cekat > 0) await sleep(cekat);
  posledni = Date.now();
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

const jeJpeg = buf => buf.length > 2000 && buf[0] === 0xff && buf[1] === 0xd8;

/** Odkazy na poslance ze seznamu: [{ id, jmeno }] (jméno bez titulů, jak ho stránka uvádí). */
export function poslanciZeSeznamu(html) {
  return [...String(html ?? '').matchAll(/<a[^>]+href="[^"]*detail\.sqw\?id=(\d+)[^"]*"[^>]*>([^<]+)<\/a>/gi)].map(m => ({ id: m[1], jmeno: m[2].replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim() }));
}

const klic = j => String(j ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b[a-z]{1,6}\.\s*/g, '').split(/[\s,]+/).filter(Boolean).sort().join(' ');

/** Číslo poslance podle jména (pořadí jména a příjmení nehraje roli); jinak null. */
export function najdiPoslance(jmeno, seznam) {
  const k = klic(jmeno);
  const shody = seznam.filter(p => klic(p.jmeno) === k);
  return new Set(shody.map(p => p.id)).size === 1 ? shody[0].id : null;
}

const SEZNAMY = [`${ORIGIN}/sqw/snem.sqw?P1=0&P2=0`, `${ORIGIN}/sqw/hp.sqw?k=192`];

async function main() {
  const doLogu = process.argv.includes('--stdout');
  const vsichni = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy.json'), 'utf8')).osoby;
  const jen = process.argv.includes('--jen-dalsi');
  const osoby = jen ? [] : vsichni.filter(o => pspId(o.psp_url));
  const zakazy = zakazyRobots((await stahni(`${ORIGIN}/robots.txt`)).toString('utf8'));
  const smi = url => !jeZakazano(new URL(url).pathname + new URL(url).search, zakazy);
  // Lidé mimo výbor, kteří jsou poslanci (foto_psp: true): číslo dohledáme v seznamu poslanců.
  const dalsi = vsichni.filter(o => o.foto_psp && !pspId(o.psp_url) && o.jmeno);
  if (dalsi.length) {
    let seznam = [];
    for (const u of SEZNAMY) {
      if (seznam.length > 50) break;
      try { if (smi(u)) seznam = poslanciZeSeznamu(new TextDecoder('windows-1250').decode(await stahni(u))); } catch (e) { console.error(`  seznam ${u}: ${e.message}`); }
    }
    console.error(`  seznam poslanců: ${seznam.length} odkazů`);
    for (const o of dalsi) {
      const id = najdiPoslance(o.jmeno, seznam);
      console.error(`  ${o.jmeno}: ${id ? `detail.sqw?id=${id}` : 'v seznamu poslanců nenalezen'}`);
      if (id) osoby.push({ ...o, psp_url: `${ORIGIN}/sqw/detail.sqw?id=${id}` });
    }
  }
  const out = {};
  for (const o of osoby) {
    const id = pspId(o.psp_url);
    const prima = `${ORIGIN}/eknih/cdrom/${OBDOBI}/eknih/${OBDOBI}/poslanci/i${id}.jpg`;
    let buf = null;
    try {
      if (smi(prima)) buf = await stahni(prima);
    } catch { /* zkusíme stránku poslance */ }
    if (!buf || !jeJpeg(buf)) {
      buf = null;
      try {
        if (smi(o.psp_url)) {
          const foto = fotoZDetailu(new TextDecoder('windows-1250').decode(await stahni(o.psp_url)));
          if (foto && smi(foto)) buf = await stahni(foto);
        }
      } catch (e) { console.error(`  ${o.jmeno}: ${e.message}`); }
    }
    if (buf && jeJpeg(buf)) {
      out[o.id] = buf;
      console.error(`  ${o.jmeno}: ${buf.length} B`);
    } else console.error(`  ${o.jmeno}: fotografie nenalezena`);
  }
  if (doLogu) {
    console.log('<<<FOTKY_JSON');
    console.log(JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.toString('base64')]))));
    console.log('FOTKY_JSON>>>');
  } else {
    fs.mkdirSync(CACHE, { recursive: true });
    for (const [k, v] of Object.entries(out)) fs.writeFileSync(path.join(CACHE, `${k}.jpg`), v);
  }
  console.error(`psp-fotky: ${Object.keys(out).length} z ${osoby.length} fotografií`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(e => { console.error(e); process.exit(1); });
}
