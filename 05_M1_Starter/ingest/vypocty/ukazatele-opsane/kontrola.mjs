#!/usr/bin/env node
// Druhý, nezávisle napsaný přepočet opsaných ukazatelů a kontrola citátů proti webu.
//   node ingest/vypocty/ukazatele-opsane/kontrola.mjs [--zapis]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TADY = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TADY, '..', '..', '..');
const cti = (...p) => JSON.parse(fs.readFileSync(path.join(...p), 'utf8'));
const PREVOD = new Set(['2', '100', '1000', '100000', '1000000']);

// všechna čísla v citátu ve všech čteních: 1 552, 23,9, 21.4 i 106 607
function cislaCitatu(c) {
  const s = new Set(c.includes(' tři') ? ['3'] : []);
  for (const m of c.matchAll(/\d+/g)) {
    s.add(String(Number(m[0])));
    const zbytek = c.slice(m.index);
    for (const re of [/^\d{1,3}(?:[ ,]\d{3})+(?!\d)/, /^\d{1,3}[ ,]\d{3}(?!\d)/]) { const t = zbytek.match(re); if (t) s.add(t[0].replace(/[ ,]/g, '')); }
    const d = zbytek.match(/^\d+[.,]\d+/); if (d) s.add(String(Number(d[0].replace(',', '.'))));
  }
  return s;
}

export function spocitej() {
  const { opisy, obyvatele } = cti(TADY, 'vstup', 'opisy.json');
  return opisy.map(r => {
    const cisla = r.vzorec.match(/\d+(?:\.\d+)?/g) || []; const v = cislaCitatu(r.citat);
    const mimo = cisla.filter(x => !v.has(String(Number(x))) && !PREVOD.has(x));
    if (!/^[\d.+\-*/() ]+$/.test(r.vzorec.replace('OBYVATELE', '1'))) throw new Error(`nepovolený výraz: ${r.vzorec}`);
    const zasobnik = r.vzorec.replace('OBYVATELE', String(obyvatele[r.rok]));
    return { ...r, mimo, hodnota: new Function(`return ${zasobnik}`)() };
  });
}

export function kontroly() {
  const { ukazatele: data, cekaji_na_overeni: cekaji } = cti(ROOT, 'data', 'ukazatele-opsane.json');
  const vstup = cti(TADY, 'vstup.json'); const vys = []; const add = (nazev, ok, detail) => vys.push({ nazev, ok, detail });
  const s = spocitej();
  const mimo = s.filter(r => r.mimo.length);
  add('Každé číslo výrazu stojí v citátu ze zdroje', !mimo.length, `${s.length} opisů, mimo citát ${mimo.length} ${mimo.slice(0, 3).map(r => `${r.ukazatel} ${r.rok}`).join(', ')}`.trim());
  const roz = s.filter(r => { const d = data[r.ukazatel]?.rada.find(q => q.rok === r.rok); const mist = (String(d?.hodnota).split('.')[1] || '').length; return !d || Math.abs(d.hodnota - r.hodnota) > 0.5 / 10 ** mist + 1e-6; });
  add('Druhý přepočet dá stejná čísla', !roz.length && s.length === Object.values(data).reduce((a, x) => a + x.rada.length, 0), `porovnáno ${s.length} hodnot, rozdílů ${roz.length}`);
  const ind = Object.fromEntries(cti(ROOT, 'data', 'indicators.json').indicators.map(i => [i.id, i]));
  const web = Object.entries(data).filter(([id, x]) => { const i = ind[id]; const r = x.rada.filter(q => q.rok >= x.zobrazit_od && q.rok <= x.zobrazit_do); return i.value !== r.at(-1).hodnota || i.year !== r.at(-1).rok || JSON.stringify(i.trend.map(q => [q.year, q.value])) !== JSON.stringify(r.map(q => [q.rok, q.hodnota])); }).map(([id]) => id);
  add('Web ukazuje opsané řady', !web.length, `rozdílů ${web.length} ${web.join(', ')}`.trim());
  const txt = vstup.zdroje.filter(z => z.zpusob === 'text');
  add('Citáty byly nalezeny skriptem v každém textovém zdroji', txt.every(z => z.overeno && z.sha256), `${txt.length} zdrojů skriptem, ${vstup.zdroje.filter(z => z.zpusob === 'obrazek').length} čtením obrázku, ${vstup.zdroje.filter(z => z.zpusob === 'ctenar').length} v prohlížeči`);
  const oci = vstup.zdroje.filter(z => ['obrazek', 'ctenar'].includes(z.zpusob));
  add('Zdroje ověřené očima mají datum ověření', oci.every(z => z.overeno), oci.map(z => `${z.soubor} ${z.overeno}`).join(', '));
  add('Neověřené ukazatele jsou vypsané a nejsou v datech', cekaji.every(c => !data[c.ukazatel]), cekaji.map(c => c.ukazatel).join(', '));
  return vys;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const v = kontroly();
  for (const x of v) console.log(`${x.ok ? 'OK   ' : 'CHYBA'} ${x.nazev} — ${x.detail}`);
  if (process.argv.includes('--zapis')) fs.writeFileSync(path.join(TADY, 'protokol.md'), `# Protokol kontroly\n\nGeneruje \`node ingest/vypocty/ukazatele-opsane/kontrola.mjs --zapis\`.\n\n| Kontrola | Výsledek | Detail |\n|---|---|---|\n${v.map(x => `| ${x.nazev} | ${x.ok ? 'v pořádku' : 'CHYBA'} | ${x.detail} |`).join('\n')}\n`);
  if (v.some(x => !x.ok)) process.exit(1);
}
