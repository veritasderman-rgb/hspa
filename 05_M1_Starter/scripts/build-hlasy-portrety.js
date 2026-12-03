#!/usr/bin/env node
// Kreslené portréty pro hlasy.html: z fotografie udělá černobílou novinovou
// rytinu (obrysová linka + šrafování ve třech tónech). Nic negeneruje, tvář
// zůstává přesně podle předlohy; jde o pevný filtr nad ImageMagickem.
//
// Předlohy: ingest/cache/psp-fotky/<id osoby>.jpg (ingest/fetchers/psp-fotky.js)
// Výstup:   assets/hlasy/portrety/<id osoby>.webp + data/hlasy-portrety.json
//
// Spuštění: node scripts/build-hlasy-portrety.js [--z <složka s .jpg>]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'assets', 'hlasy', 'portrety');
const MANIFEST = path.join(ROOT, 'data', 'hlasy-portrety.json');
export const SIRKA = 240;
export const VYSKA = 300;
export const ZDROJ = 'Předloha: fotografie Kanceláře Poslanecké sněmovny (psp.cz), překresleno filtrem.';

const im = args => execFileSync('convert', args, { stdio: ['ignore', 'pipe', 'inherit'] });

/** Dlaždice šrafury: rovnoběžné čáry s roztečí `krok` px, směr 1 = /, -1 = \. */
function dlazdice(soubor, krok, smer) {
  const body = [];
  for (let i = 0; i < krok; i++) body.push(`point ${smer > 0 ? krok - 1 - i : i},${i}`);
  im(['-size', `${krok}x${krok}`, 'xc:white', '-fill', 'black', '-draw', body.join(' '), soubor]);
}

/** Jedna fotografie → rytina (PNG v `cil`). */
export function prekresli(zdroj, cil, tmp) {
  const g = path.join(tmp, 'g.png');
  // výřez na poměr 4:5 od horní hrany (hlava), šedá, vyrovnaný kontrast
  im([zdroj, '-auto-orient', '-resize', `${SIRKA}x${VYSKA}^`, '-gravity', 'north', '-extent', `${SIRKA}x${VYSKA}`,
    '-colorspace', 'Gray', '-normalize', '-statistic', 'Median', '3x3', '-sigmoidal-contrast', '3x50%', g]);
  // obrys: tužková kresba dělením rozmazanou kopií
  const linka = path.join(tmp, 'linka.png');
  im([g, '(', '+clone', '-blur', '0x2.2', ')', '-compose', 'Divide_Src', '-composite', '-level', '70%,96%', '-threshold', '70%', linka]);
  // tři tóny šrafury: světlý stín /, střední \, tmavý hustě /
  const vrstvy = [[58, 5, 1], [40, 5, -1], [24, 3, 1]].map(([prah, krok, smer], i) => {
    const d = path.join(tmp, `d${i}.png`);
    const v = path.join(tmp, `v${i}.png`);
    dlazdice(d, krok, smer);
    im([g, '-blur', '0x0.8', '-threshold', `${prah}%`, '(', '-size', `${SIRKA}x${VYSKA}`, `tile:${d}`, ')', '-compose', 'Lighten', '-composite', v]);
    return v;
  });
  // nejtmavší místa plnou černou (vlasy, sako)
  const plna = path.join(tmp, 'plna.png');
  im([g, '-blur', '0x1', '-threshold', '11%', plna]);
  const args = [linka];
  for (const v of [...vrstvy, plna]) args.push(v, '-compose', 'Darken', '-composite');
  im([...args, '-colorspace', 'Gray', cil]);
}

function main() {
  const i = process.argv.indexOf('--z');
  const zdrojDir = i >= 0 ? path.resolve(process.argv[i + 1]) : path.join(ROOT, 'ingest', 'cache', 'psp-fotky');
  if (!fs.existsSync(zdrojDir)) throw new Error(`Chybí složka s předlohami: ${zdrojDir}`);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'portrety-'));
  const hotove = [];
  for (const f of fs.readdirSync(zdrojDir).filter(f => f.endsWith('.jpg')).sort()) {
    const id = f.replace(/\.jpg$/, '');
    const png = path.join(tmp, `${id}.png`);
    prekresli(path.join(zdrojDir, f), png, tmp);
    im([png, '-define', 'webp:lossless=true', path.join(OUT_DIR, `${id}.webp`)]);
    hotove.push(id);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.writeFileSync(MANIFEST, `${JSON.stringify({ version: '1.0', zdroj: ZDROJ, sirka: SIRKA, vyska: VYSKA, portrety: hotove }, null, 2)}\n`);
  console.log(`portréty: ${hotove.length} → ${path.relative(ROOT, OUT_DIR)}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
