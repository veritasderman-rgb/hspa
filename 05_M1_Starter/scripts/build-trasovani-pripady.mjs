#!/usr/bin/env node
// Najde ověřené případy hry Trasování (kurz-trasovani.html) a uloží je do data/kurz-trasovani.json
// jako `overene`: pro každou obtížnost číslo pokusu, ve kterém vzorový řešitel získal aspoň 90 bodů.
// Spustit po každé změně obyvatel, rozvrhu, akcí nebo pravidel v src/kurz-trasovani-jadro.js:
//   node scripts/build-trasovani-pripady.mjs [počet na obtížnost]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { novyPripad } from '../src/kurz-trasovani-jadro.js';

const SOUBOR = fileURLToPath(new URL('../data/kurz-trasovani.json', import.meta.url));
const data = JSON.parse(fs.readFileSync(SOUBOR, 'utf8'));
const pocet = Number(process.argv[2]) || 60;
data.overene = {};
for (const u of data.urovne) {
  const cisla = [];
  for (let s = 1; s <= pocet; s++) cisla.push(novyPripad(data, s, u.id, { hledej: true }).pokus);
  data.overene[u.id] = cisla;
  console.log(`${u.id}: ${pocet} případů, nejvíc pokusů ${Math.max(...cisla)}`);
}
const text = JSON.stringify(data, null, 1).replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (_, v) => `[${v.replace(/\s+/g, ' ')}]`);
fs.writeFileSync(SOUBOR, `${text}\n`);
