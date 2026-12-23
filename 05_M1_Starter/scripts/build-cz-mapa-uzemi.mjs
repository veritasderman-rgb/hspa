// Hranice ORP, okresů a krajů pro mapy → data/cz-mapa-uzemi.json (cesty SVG, jedna sdílená topologie).
//
// Vstup: adresář s obce.json a okresy.json z github.com/siwekm/czech-geojson (data ČÚZK, RÚIAN/INSPIRE –
// Územní správní jednotky, licence CC BY 4.0) a data/obce-uzemi.json (vazba ČSÚ obec → okres, ORP).
// Obce se sloučí do ORP, okresů a krajů, společně zjednoduší (hranice na sebe sedí) a převedou na celá čísla.
//
// Hranice se mění zřídka; spouští se ručně a výstup je v repu:
//   git clone --depth 1 https://github.com/siwekm/czech-geojson /tmp/czech-geojson
//   node scripts/build-cz-mapa-uzemi.mjs /tmp/czech-geojson      (mapshaper si vezme přes npx)
//
// Výstup: { viewBox, orp|okres|kraj: { "<název>": [cesta, x, y] } }, x a y = střed pro popisek.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SIRKA = 1600;
const UROVNE = ['orp', 'okres', 'kraj'];
// Obce, které vazba ČSÚ v data/obce-uzemi.json nemá (vojenské újezdy, Mnichov) → [okres, ORP]
const DOPLNEK = {
  CZ0712503941: ['Olomouc', 'Olomouc'], CZ0646592935: ['Vyškov', 'Vyškov'], CZ0312545422: ['Český Krumlov', 'Český Krumlov'],
  CZ0411554677: ['Cheb', 'Mariánské Lázně'], CZ0412555177: ['Karlovy Vary', 'Karlovy Vary'],
  // dvojice stejnojmenných obcí v jednom okrese; rozhodla sousední ORP
  CZ0321553921: ['Domažlice', 'Domažlice'], CZ0321553930: ['Domažlice', 'Horšovský Týn'],
  CZ0643582891: ['Brno-venkov', 'Tišnov'], CZ0643581429: ['Brno-venkov', 'Šlapanice'],
};

function main(zdroj) {
  if (!zdroj) throw new Error('Chybí adresář s obce.json a okresy.json (viz hlavička).');
  const cti = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const obce = cti(path.join(zdroj, 'obce.json')).features;
  const okresKod = Object.fromEntries(cti(path.join(zdroj, 'okresy.json')).features.map((f) => [f.id.slice(0, 6), /^Hlavní město/.test(f.name) ? 'Praha' : f.name]));
  const vazba = cti(path.join(ROOT, 'data', 'obce-uzemi.json'));
  const zpravy = cti(path.join(ROOT, 'data', 'pojistovny-zpravy-siti.json'));
  const krajOrp = Object.fromEntries(zpravy.obory.find((o) => o.uroven === 'orp').uzemi.map((r) => [r.u, r.k]));
  const podle = new Map(); const podleNazvu = new Map();
  for (const [n, ok, orp] of vazba.obce) {
    const v = [vazba.okres[ok], vazba.orp[orp]];
    for (const [m, k] of [[podle, `${n}|${v[0]}`], [podleNazvu, n]]) { if (!m.has(k)) m.set(k, []); m.get(k).push(v); }
  }
  const features = obce.map((f) => {
    const kand = podle.get(`${f.name}|${okresKod[f.id.slice(0, 6)]}`) || podleNazvu.get(f.name) || [];
    const v = DOPLNEK[f.id] || (new Set(kand.map(String)).size === 1 ? kand[0] : null);
    if (!v) throw new Error(`Obec ${f.name} (${f.id}) nemá jednoznačné ORP; doplňte DOPLNEK`);
    return { type: 'Feature', properties: { okres: v[0], orp: v[1], kraj: krajOrp[v[1]] }, geometry: f.geometry };
  });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cz-mapa-'));
  fs.writeFileSync(path.join(tmp, 'obce.json'), JSON.stringify({ type: 'FeatureCollection', features }));
  fs.mkdirSync(path.join(tmp, 'geo'));
  execFileSync('npx', ['-y', '-p', 'mapshaper', 'mapshaper-xl', '8gb', 'obce.json', 'snap',
    '-proj', '+proj=laea +lat_0=49.8 +lon_0=15.4 +ellps=GRS80 +units=m',
    '-clean', 'gap-fill-area=2km2',
    '-dissolve', 'orp', '+', 'name=orp', '-target', 'obce', '-dissolve', 'okres', '+', 'name=okres',
    '-target', 'obce', '-dissolve', 'kraj', '+', 'name=kraj',
    '-target', 'orp,okres,kraj', '-simplify', '2.6%', 'keep-shapes', '-clean', '-each', 'cx=this.innerX,cy=this.innerY',
    '-o', 'geo', 'format=geojson'], { cwd: tmp, stdio: 'inherit' });

  const vrstvy = Object.fromEntries(UROVNE.map((u) => [u, cti(path.join(tmp, 'geo', `${u}.json`)).features]));
  const kruhy = (g) => (g.type === 'MultiPolygon' ? g.coordinates.flat() : g.coordinates);
  const body = vrstvy.kraj.flatMap((f) => kruhy(f.geometry).flat());
  const [minX, maxX, minY, maxY] = body.reduce((a, [x, y]) => [Math.min(a[0], x), Math.max(a[1], x), Math.min(a[2], y), Math.max(a[3], y)], [Infinity, -Infinity, Infinity, -Infinity]);
  const k = (SIRKA - 8) / (maxX - minX);
  const bod = ([x, y]) => [Math.round((x - minX) * k) + 4, Math.round((maxY - y) * k) + 4];
  const cesta = (g) => kruhy(g).map((r) => {
    const p = r.map(bod).filter((b, i, a) => !i || b[0] !== a[i - 1][0] || b[1] !== a[i - 1][1]).slice(0, -1);
    if (p.length < 3) return '';
    return `M${p[0].join(' ')}l${p.slice(1).map((b, i) => `${b[0] - p[i][0]} ${b[1] - p[i][1]}`).join(' ')}z`.replace(/ -/g, '-');
  }).join('');
  const out = { zdroj: 'ČÚZK, RÚIAN – Územní správní jednotky (CC BY 4.0), zjednodušeno; vazba obcí ČSÚ', viewBox: `0 0 ${SIRKA} ${Math.round((maxY - minY) * k) + 8}` };
  for (const u of UROVNE) out[u] = Object.fromEntries(vrstvy[u].map((f) => [f.properties[u], [cesta(f.geometry), ...bod([f.properties.cx, f.properties.cy])]]).sort((a, b) => a[0].localeCompare(b[0], 'cs')));
  fs.writeFileSync(path.join(ROOT, 'data', 'cz-mapa-uzemi.json'), `${JSON.stringify(out)}\n`);
  console.log(`cz-mapa-uzemi.json: ${UROVNE.map((u) => `${u} ${Object.keys(out[u]).length}`).join(', ')}, ${Math.round(fs.statSync(path.join(ROOT, 'data', 'cz-mapa-uzemi.json')).size / 1024)} kB`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2]);
