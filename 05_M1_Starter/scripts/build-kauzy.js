// Zapéká do kauzy.html statický seznam kauz (krátké karty bez detailu), aby obsah
// viděly i crawlery, AI odpovědní enginy a čtenáři bez JavaScriptu. Prohlížeč ho
// po načtení data/kauzy.json nahradí plnými kartami (src/kauzy.js).
//
// Použití: node scripts/build-kauzy.js   (idempotentní; přepisuje jen blok mezi značkami)

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderKarta, souhrn, filtrujKauzy } from '../src/kauzy-engine.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const START = '<!-- kauzy:prerender:start -->';
const END = '<!-- kauzy:prerender:end -->';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function prerender(data) {
  const kauzy = filtrujKauzy(data.kauzy, { razeni: 'chrono' });
  const nazvy = new Map(kauzy.map(k => [k.id, k.nazev]));
  return kauzy.map(k => renderKarta(k, { esc, nazvy, kratka: true })).join('\n');
}

export function vlozDoHtml(html, blok, data) {
  const a = html.indexOf(START);
  const b = html.indexOf(END);
  if (a === -1 || b === -1 || b < a) throw new Error('kauzy.html: chybí značky prerenderu');
  let out = html.slice(0, a + START.length) + '\n' + blok + '\n' + html.slice(b);
  const s = souhrn(data.kauzy);
  out = out.replace(/(<dd data-kz="celkem">)[^<]*(<\/dd>)/, `$1${s.celkem}$2`)
    .replace(/(<dd data-kz="uzavreno">)[^<]*(<\/dd>)/, `$1${s.uzavreno}$2`)
    .replace(/(<dd data-kz="bezi">)[^<]*(<\/dd>)/, `$1${s.bezi + s.castecne}$2`)
    .replace(/(<dd data-kz="netrestni">)[^<]*(<\/dd>)/, `$1${s.netrestni}$2`);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const data = JSON.parse(readFileSync(resolve(ROOT, 'data/kauzy.json'), 'utf8'));
  const path = resolve(ROOT, 'kauzy.html');
  const html = readFileSync(path, 'utf8');
  const out = vlozDoHtml(html, prerender(data), data);
  if (out !== html) writeFileSync(path, out);
  console.log(`kauzy.html: ${data.kauzy.length} kauz zapečeno${out === html ? ' (beze změny)' : ''}`);
}
