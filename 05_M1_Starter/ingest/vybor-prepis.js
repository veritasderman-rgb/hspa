// Strojový přepis jednoho záznamu jednání výboru z videoarchivu Sněmovny.
//
// Postup: part.php (seznam úseků záznamu) → ffmpeg vytáhne z každého úseku jen
// zvuk (mono, 16 kHz) → ElevenLabs Scribe (čeština, rozlišení mluvčích, časy)
// → data/vybor-prepisy/<id záznamu>.json. Zvuk se nikam neukládá ani necommituje.
//
// Přepis rozliší hlasy jako „mluvčí 1, 2…“. Jména NEPŘIŘAZUJE: to dělá člověk
// po poslechu (pole „jmeno“ u mluvčího a „overeno“ u úseku). Výrok se do Hlasů
// dostane jen s potvrzením člověka (GOVERNANCE § 6).
//
// Potřebuje: ffmpeg v PATH a proměnnou ELEVENLABS_API_KEY (v Actions secret).
// Zdroj: Kancelář Poslanecké sněmovny (VIDEO: KPS), podmínky videoarchiv.psp.cz/podminky.php.
//
// Spuštění: node ingest/vybor-prepis.js --zaznam <id> [--max-minut 30]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE = 'https://videoarchiv.psp.cz/';
const UA = 'ZdraveCesko-HSPA/1.0';
export const PAUZA_S = 2.5;        // delší ticho téhož mluvčího = nový úsek
export const MAX_USEK_ZNAKU = 900;

/**
 * Slova z odpovědi Scribe → úseky { od, do, mluvci, text }.
 * Nový úsek při změně mluvčího, po delší pauze nebo když je úsek dlouhý a končí větou.
 */
export function naUseky(words, posun = 0) {
  const useky = [];
  let u = null;
  for (const w of words ?? []) {
    if (w.type === 'audio_event') continue;
    const mluvci = w.speaker_id ?? 'neurčen';
    const novy = !u || u.mluvci !== mluvci
      || (w.type === 'word' && w.start - u.do > PAUZA_S)
      || (u.text.length > MAX_USEK_ZNAKU && /[.!?]\s*$/.test(u.text));
    if (novy) {
      if (w.type !== 'word') continue;
      u = { od: w.start, do: w.end, mluvci, text: '' };
      useky.push(u);
    }
    u.text += w.text;
    if (w.type === 'word') u.do = w.end;
  }
  return useky
    .map(x => ({ od: Math.round((x.od + posun) * 10) / 10, do: Math.round((x.do + posun) * 10) / 10, mluvci: x.mluvci, text: x.text.replace(/\s+/g, ' ').trim(), overeno: false }))
    .filter(x => x.text);
}

/** speaker_0 → „mluvčí 1“; pořadí podle prvního výskytu. */
export function prejmenujMluvci(useky) {
  const poradi = new Map();
  for (const u of useky) if (!poradi.has(u.mluvci)) poradi.set(u.mluvci, `mluvčí ${poradi.size + 1}`);
  return {
    useky: useky.map(u => ({ ...u, mluvci: poradi.get(u.mluvci) })),
    mluvci: [...poradi.values()].map(oznaceni => ({ oznaceni, jmeno: null })),
  };
}

async function json(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

/** Výstupní volba ffmpeg, která úsek ořízne na zbývající rozpočet sekund. */
export function limitUseku(zbyva) {
  return Number.isFinite(zbyva) ? ['-t', String(Math.ceil(zbyva))] : [];
}

async function prepisSoubor(soubor, klic) {
  const form = new FormData();
  form.set('model_id', 'scribe_v1');
  form.set('language_code', 'ces');
  form.set('diarize', 'true');
  form.set('timestamps_granularity', 'word');
  form.set('tag_audio_events', 'false');
  form.set('file', new Blob([fs.readFileSync(soubor)], { type: 'audio/mpeg' }), path.basename(soubor));
  const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': klic }, body: form });
  if (!res.ok) throw new Error(`ElevenLabs HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

async function main() {
  const args = process.argv.slice(2);
  const arg = k => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
  const id = Number(arg('zaznam'));
  const maxMinut = Number(arg('max-minut') ?? 0);
  const klic = process.env.ELEVENLABS_API_KEY;
  if (!id) throw new Error('Chybí --zaznam <id>');
  if (!klic) throw new Error('Chybí ELEVENLABS_API_KEY (secret repozitáře).');
  const seznam = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'vybor-zaznamy.json'), 'utf8'));
  const z = seznam.zaznamy.find(x => x.id === id);
  if (!z) throw new Error(`Záznam ${id} není v data/vybor-zaznamy.json`);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vybor-'));
  const kusy = [];
  let stazeno = 0;
  for (const cast of z.casti) {
    const part = await json(`${BASE}part.php?cast=${cast}`);
    for (const [i, item] of (part.items ?? []).entries()) {
      // Limit platí i uvnitř úseku: bez -t by první dlouhý úsek šel do přepisu celý.
      const zbyva = maxMinut ? maxMinut * 60 - stazeno : Infinity;
      if (zbyva <= 0) break;
      const src = item.sources?.[0]?.src;
      if (!src) continue;
      const mp3 = path.join(tmp, `${cast}-${String(i).padStart(3, '0')}.mp3`);
      const rez = [...(item.from > 0 ? ['-ss', String(item.from)] : []), ...(item.to > 0 ? ['-to', String(item.to)] : [])];
      console.error(`  část ${cast}, úsek ${i + 1}/${part.items.length} (${item.label})`);
      execFileSync('ffmpeg', ['-loglevel', 'error', '-user_agent', UA, ...rez, '-i', new URL(src, BASE).href, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '32k', ...limitUseku(zbyva), '-y', mp3], { stdio: ['ignore', 'inherit', 'inherit'] });
      stazeno += Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3]).toString().trim()) || 0;
      kusy.push(mp3);
    }
  }
  if (!kusy.length) throw new Error('Záznam nemá žádný přehratelný úsek.');
  // Jeden soubor = jedno rozlišení mluvčích pro celé jednání.
  const seznamKusu = path.join(tmp, 'kusy.txt');
  fs.writeFileSync(seznamKusu, kusy.map(k => `file '${k}'`).join('\n'));
  const cele = path.join(tmp, 'cele.mp3');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', seznamKusu, '-c', 'copy', '-y', cele], { stdio: ['ignore', 'inherit', 'inherit'] });
  const r = await prepisSoubor(cele, klic);
  const vsechny = naUseky(r.words);
  const posun = stazeno;
  fs.rmSync(tmp, { recursive: true, force: true });

  const { useky, mluvci } = prejmenujMluvci(vsechny);
  const out = {
    version: '1.0',
    generated_at: new Date().toISOString(),
    zaznam: { id: z.id, nazev: z.nazev, datum: z.datum, url: z.url },
    zdroj: seznam.zdroj,
    upozorneni: 'Strojový přepis, může obsahovat chyby. Mluvčí jsou rozlišeni jen podle hlasu; jména doplňuje člověk po poslechu.',
    uplny: !maxMinut,
    delka_s: Math.round(posun),
    mluvci,
    useky,
  };
  const dir = path.join(ROOT, 'data', 'vybor-prepisy');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${z.id}.json`), `${JSON.stringify(out, null, 2)}\n`);
  console.error(`Přepis: ${useky.length} úseků, ${mluvci.length} hlasů, ${Math.round(posun / 60)} min`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(e => { console.error(e.message); process.exit(1); });
}
