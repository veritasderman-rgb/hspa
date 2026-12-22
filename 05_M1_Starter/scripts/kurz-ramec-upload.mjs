#!/usr/bin/env node
// Nahraje upoutávku a krátká úvodní videa modulů do Vercel Blob a zapíše je do
// data/kurz-videa.json (pole `upoutavka` a `hacky`). Token a klíč jako u kurz-videa-upload.mjs.
//
//   KURZ_KLIC=… node scripts/kurz-ramec-upload.mjs --hacky <adresář> --upoutavka <kurz-upoutavka.mp4> [--base …] [--verze 2]
//
// Háček = kurz-hacek-<id modulu>.mp4 + .png + .vtt, upoutávka = .mp4 + .png + titulky.vtt vedle ní.
// Při výměně už nahraného souboru zvyšte --verze, jinak prohlížeče drží starou kopii.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { put } from '@vercel/blob/client';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'https://www.skorezdravotnictvi.cz');
const verze = Number(arg('verze', 1));
const klic = process.env.KURZ_KLIC;
if (!klic) { console.error('chybí KURZ_KLIC'); process.exit(2); }

async function nahraj(pathname, file) {
  const r = await fetch(`${base}/api/kurz-videa-token`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-kurz-klic': klic }, body: JSON.stringify({ pathname }) });
  if (!r.ok) throw new Error(`${pathname}: token ${r.status}`);
  const { token, contentType } = await r.json();
  const { url } = await put(pathname, readFileSync(file), { access: 'public', token, contentType });
  return verze > 1 ? `${url}?v=${verze}` : url;
}
const delka = f => Math.round(Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])));
const POZNAMKA = 'Hlas je syntetický. Obraz je 3D animace, některé záběry vytvořila umělá inteligence.';
/** Titulky slepí do odstavce pro textový přepis pod videem. */
const prepis = f => readFileSync(f, 'utf8').split(/\n\s*\n/).slice(1)
  .map(b => b.split('\n').slice(b.includes('-->') ? b.split('\n').findIndex(r => r.includes('-->')) + 1 : 0).join(' ').trim())
  .filter(Boolean).join(' ');

async function zaznam(cesta, nazev, mp4, vtt) {
  return { nazev, delka_s: delka(mp4), url: await nahraj(`${cesta}.mp4`, mp4), poster: await nahraj(`${cesta}.png`, mp4.replace(/mp4$/, 'png')), prepis: [prepis(vtt)], poznamka: POZNAMKA };
}

const manPath = resolve(ROOT, 'data', 'kurz-videa.json');
const man = JSON.parse(readFileSync(manPath, 'utf8'));
const kurz = JSON.parse(readFileSync(resolve(ROOT, 'data', 'kurz.json'), 'utf8'));
const up = arg('upoutavka'), dir = arg('hacky');
if (up) { man.upoutavka = await zaznam('kurz/ramec/kurz-upoutavka', 'Upoutávka kurzu', resolve(up), resolve(dirname(up), 'titulky.vtt')); console.log('✓ upoutávka'); }
if (dir) {
  man.hacky ||= {};
  for (const m of kurz.moduly) {
    const z = resolve(dir, `kurz-hacek-${m.id}`);
    if (!existsSync(`${z}.mp4`)) { console.log(`– ${m.id}: soubor není`); continue; }
    man.hacky[m.id] = await zaznam(`kurz/ramec/kurz-hacek-${m.id}`, `O čem je modul ${m.nazev || m.titul || m.title}`, `${z}.mp4`, `${z}.vtt`);
    console.log(`✓ ${m.id}`);
  }
}
man.aktualizovano = new Date().toISOString().slice(0, 10);
writeFileSync(manPath, JSON.stringify(man, null, 2) + '\n');
