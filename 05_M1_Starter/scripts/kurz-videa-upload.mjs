#!/usr/bin/env node
// Nahraje videa kurzu do Vercel Blob a zapíše jejich adresy do data/kurz-videa.json.
//
//   KURZ_KLIC=… node scripts/kurz-videa-upload.mjs <adresář s MP4 a PNG> [--base https://www.skorezdravotnictvi.cz]
//
// Pro každý scénář social/reels/kurz/kurz-<modul>-…json s hotovým <slug>.mp4 v adresáři
// si od /api/kurz-videa-token vyžádá token na jeden soubor a nahraje MP4 a plakát
// pod kurz/<modul>/<slug>.<přípona>. Klíč KURZ_KLIC v repu není (viz api/kurz-videa-token.js).

import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { put } from '@vercel/blob/client';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = resolve(process.argv[2] || '.');
const bi = process.argv.indexOf('--base');
const base = bi > 0 ? process.argv[bi + 1] : 'https://www.skorezdravotnictvi.cz';
const klic = process.env.KURZ_KLIC;
if (!klic) { console.error('chybí KURZ_KLIC'); process.exit(2); }
const extra = process.env.KURZ_HLAVICKY ? JSON.parse(process.env.KURZ_HLAVICKY) : {};

async function nahraj(pathname, file) {
  const r = await fetch(`${base}/api/kurz-videa-token`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-kurz-klic': klic, ...extra }, body: JSON.stringify({ pathname }) });
  if (!r.ok) throw new Error(`${pathname}: token ${r.status} ${(await r.text()).slice(0, 120)}`);
  const { token, contentType } = await r.json();
  const blob = await put(pathname, readFileSync(file), { access: 'public', token, contentType });
  return blob.url;
}

const manifestPath = resolve(ROOT, 'data', 'kurz-videa.json');
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { version: 1, videa: [] };
const K = resolve(ROOT, 'social', 'reels', 'kurz');
for (const f of readdirSync(K).filter(x => /^kurz-.*\.json$/.test(x)).sort()) {
  const s = JSON.parse(readFileSync(resolve(K, f), 'utf8'));
  const mp4 = resolve(dir, `${s.slug}.mp4`), png = resolve(dir, `${s.slug}.png`);
  if (!s.module || !existsSync(mp4)) continue;
  const url = await nahraj(`kurz/${s.module}/${s.slug}.mp4`, mp4);
  const poster = existsSync(png) ? await nahraj(`kurz/${s.module}/${s.slug}.png`, png) : null;
  const zaznam = {
    id: s.video, slug: s.slug, modul: s.module, lekce: s.lesson, nazev: s.title,
    delka_s: Math.round(s.beats.reduce((a, b) => a + b.dur, 0)), url, poster,
    prepis: s.beats.filter(b => b.line).map(b => b.line),
  };
  // přetočené video leží na stejné adrese a prohlížeče ho drží rok v mezipaměti → zvýšit ?v=
  const i = manifest.videa.findIndex(v => v.slug === s.slug);
  if (i >= 0) {
    const v = Number((manifest.videa[i].url || '').match(/[?&]v=(\d+)/)?.[1] || 1) + 1;
    zaznam.url += `?v=${v}`;
    if (zaznam.poster) zaznam.poster += `?v=${v}`;
  }
  if (i >= 0) manifest.videa[i] = zaznam; else manifest.videa.push(zaznam);
  console.log(`✓ ${s.slug} → ${url}`);
}
manifest.aktualizovano = new Date().toISOString().slice(0, 10);
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`✓ ${manifest.videa.length} videí v data/kurz-videa.json`);
