// Jak členové Výboru pro zdravotnictví hlasovali k bodům, ke kterým na plénu vystoupili.
//
// Čte otevřená data Sněmovny (hl-<období>.zip a poslanci.zip z www.psp.cz/eknih/cdrom/opendata/)
// a k bodům z data/hlasy-projevy.json uloží hlasování pléna: název, datum, výsledek a volbu
// každého člena výboru. Nic nehodnotí; stránka ukazuje vystoupení a hlasování vedle sebe.
//
// Data se před zápisem ověřují sama o sebe (viz ingest/lib/psp-hlasovani.js). Při jakékoli
// neshodě běh skončí chybou a soubor se nepřepíše.
//
// Spuštění (jen z GitHub Actions, psp.cz je z prostředí agenta nedosažitelný):
//   node ingest/fetchers/psp-hlasovani.js [--stdout]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readZip } from '../lib/zip.js';
import { OPENDATA, parseUnl, organObdobi } from '../lib/psp-opendata.js';
import { mapaPoslancu, hlasovaniKBodum, cisloBodu } from '../lib/psp-hlasovani.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'data', 'hlasy-hlasovani.json');
const UA = 'ZdraveCesko-HSPA/1.0 (+https://skorezdravotnictvi.cz; hlasovani clenu zdravotniho vyboru)';
export const OBDOBI = 10;
export const ARCHIV = 'hl-2025ps.zip';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function stahni(url) {
  let last;
  for (let pokus = 1; pokus <= 4; pokus++) {
    await sleep(3000 * pokus);
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(120_000) });
      if (!res.ok) { last = new Error(`HTTP ${res.status} ${url}`); if (res.status < 500 && res.status !== 429 && res.status !== 408) break; continue; }
      return Buffer.from(await res.arrayBuffer());
    } catch (e) { last = e; }
  }
  throw last;
}

/** Soubory archivu hlasování: souhrn (…s.unl), jmenovité hlasy (…h<n>.unl) a zpochybněná hlasování (…z.unl). */
export function rozdelArchiv(zip) {
  const jmena = [...zip.keys()];
  const souhrn = jmena.find(n => /hl\d{4}s\.unl$/i.test(n));
  const jmenovite = jmena.filter(n => /hl\d{4}h\d+\.unl$/i.test(n));
  const zpochybneni = jmena.find(n => /hl\d{4}z\.unl$/i.test(n));
  if (!souhrn || !jmenovite.length) throw new Error(`archiv hlasování má jinou stavbu, než čekáme: ${jmena.join(', ')}`);
  return { souhrn, jmenovite, zpochybneni };
}

export function sestav({ projevy, osoby, hlZip, poslanciZip, now = new Date() }) {
  const organ = organObdobi(OBDOBI);
  const osobyRows = poslanciZip.get('osoby.unl');
  const poslanecRows = poslanciZip.get('poslanec.unl');
  if (!osobyRows || !poslanecRows) throw new Error('poslanci.zip: chybí osoby.unl nebo poslanec.unl');
  const { mapa, chyby: chybyJmen } = mapaPoslancu(osoby.filter(o => o.psp_url), parseUnl(poslanecRows), parseUnl(osobyRows), organ);
  const f = rozdelArchiv(hlZip);
  const bodyMap = new Map();
  for (const p of projevy) {
    const cislo = cisloBodu(p.bod);
    if (cislo) bodyMap.set(`${p.schuze}|${cislo}`, { schuze: p.schuze, cislo, bod: p.bod });
  }
  // Zpochybněné hlasování se opakuje; původní pokus do přehledu nepatří.
  const zmatecna = new Set(f.zpochybneni ? parseUnl(hlZip.get(f.zpochybneni)).map(r => r[0]) : []);
  const r = hlasovaniKBodum({
    body: [...bodyMap.values()], hlasovaniRows: parseUnl(hlZip.get(f.souhrn)),
    jmenoviteRows: f.jmenovite.flatMap(n => parseUnl(hlZip.get(n))), mapa, organObdobi: organ, zmatecna,
  });
  const chyby = [...chybyJmen, ...r.chyby];
  return {
    chyby, vynechano: r.vynechano,
    data: {
      version: '1.0',
      generated_at: now.toISOString(),
      zdroj: { nazev: 'Otevřená data Poslanecké sněmovny: hlasování', url: 'https://www.psp.cz/sqw/hp.sqw?k=1302', poznamka: 'Hlasování pléna k bodům, ke kterým členové Výboru pro zdravotnictví vystoupili. Zpochybněná hlasování a hlasování, jejichž název nesedí na bod pořadu, jsou vynechána.' },
      stav: { bodu: bodyMap.size, hlasovani: r.hlasovani.length, vynechano: r.vynechano.length },
      hlasovani: r.hlasovani,
    },
  };
}

async function main() {
  const stdout = process.argv.includes('--stdout');
  const projevy = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy-projevy.json'), 'utf8')).projevy ?? [];
  const osoby = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy.json'), 'utf8')).osoby;
  const hlZip = readZip(await stahni(`${OPENDATA}/${ARCHIV}`));
  const poslanciZip = readZip(await stahni(`${OPENDATA}/poslanci.zip`));
  const { data, chyby, vynechano } = sestav({ projevy, osoby, hlZip, poslanciZip });
  for (const v of vynechano.slice(0, 40)) console.error(`  vynecháno ${v.id}: ${v.duvod}`);
  if (chyby.length) {
    for (const c of chyby.slice(0, 40)) console.error(`CHYBA: ${c}`);
    console.error(`Data si neodpovídají (${chyby.length} neshod). Nic nezapisuji; nejspíš se změnila stavba otevřených dat.`);
    process.exit(1);
  }
  console.error(`Bodů: ${data.stav.bodu}, hlasování: ${data.stav.hlasovani}, vynecháno: ${data.stav.vynechano}`);
  for (const h of data.hlasovani.slice(0, 5)) console.error(`  ukázka: schůze ${h.schuze}, bod ${h.bod}, ${h.datum}: ${h.nazev} → ${h.vysledek} (${h.pro}:${h.proti}), členů výboru ${Object.keys(h.hlasy).length}`);
  if (stdout) console.log(JSON.stringify(data));
  else fs.writeFileSync(OUT, `${JSON.stringify(data, null, 2)}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(e => { console.error(e); process.exit(1); });
