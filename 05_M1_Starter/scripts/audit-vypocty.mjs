#!/usr/bin/env node
// Audit původu čísel: počítá je skript, nebo je někdo zapsal ručně?
//   node scripts/audit-vypocty.mjs            zapíše docs/audit-vypocty.md
//   node scripts/audit-vypocty.mjs --baseline zmenší seznam dluhů po doplnění skriptu
// Pravidla: ingest/vypocty/README.md. Hlídá tests/vypocty.test.js.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cti = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const je = p => fs.existsSync(path.join(ROOT, p));
const V = 'ingest/vypocty';
export const DLUHY = `${V}/dluhy.json`;
const VYPOCET = /vlastní výpočet|výpočet HSPA|spočten|spočít|dopočt|přepočten|přepočet|součet (?:řád|sloup|všech)|vypočten|vypočít|= ?\d[\d\u00a0 ]* ?\/ ?\d/;

export function auditSouboru() {
  const reg = cti(`${V}/registr.json`).soubory;
  const soubory = fs.readdirSync(path.join(ROOT, 'data')).filter(f => /\.(json|csv|geojson)$/.test(f) && !/^snapshot-/.test(f) && !/^pojistovny-zpravy-siti-mista-/.test(f));
  return {
    reg,
    chybiVRegistru: soubory.filter(f => !reg[f]),
    navic: Object.keys(reg).filter(f => !soubory.includes(f)),
    chybiSkript: Object.entries(reg).filter(([, z]) => (['skript', 'sada'].includes(z.typ) && !z.skript) || (z.skript && !je(z.skript))).map(([f]) => f),
    neuplneSady: [...new Set(Object.values(reg).map(z => z.sada).filter(Boolean))].filter(s => {
      const d = fs.existsSync(path.join(ROOT, V, s)) ? fs.readdirSync(path.join(ROOT, V, s)) : [];
      return !['zadani.md', 'vstup.json', 'vypocet.py', 'protokol.md'].every(f => d.includes(f)) || !d.some(f => /^kontrola\./.test(f));
    }),
  };
}

/** Ručně zapsané indikátory: skript v kartě, popsaný výpočet bez skriptu, nebo opsaná hodnota. */
export function auditIndikatoru() {
  const out = { zive: [], skript: [], bezSkriptu: [], opsane: [] };
  for (const i of cti('data/indicators.json').indicators) {
    if (i.source?.origin === 'live') { out.zive.push(i.id); continue; }
    const t = (je(i.method_card_url) ? fs.readFileSync(path.join(ROOT, i.method_card_url), 'utf8') : '') + (i.source?.name || '');
    const skripty = (t.match(/(?:ingest|scripts)\/[\w/.-]+\.(?:m?js|py)/g) || []).filter(je);
    (skripty.length ? out.skript : VYPOCET.test(t) ? out.bezSkriptu : out.opsane).push(i.id);
  }
  return out;
}

export function auditKraju() {
  const d = cti('data/regions.json').datasets;
  return { celkem: d.length, bezZdroje: d.filter(x => !x.source).map(x => x.id), odhady: d.filter(x => !x.source && /odhad|extrapol|zkonstruov|kalibrov/i.test(x.note || '')).map(x => x.id) };
}

function main() {
  const s = auditSouboru(); const i = auditIndikatoru(); const k = auditKraju();
  if (process.argv.includes('--baseline')) {
    fs.writeFileSync(path.join(ROOT, DLUHY), JSON.stringify({ poznamka: 'Známé dluhy: karta popisuje výpočet, ale neuvádí skript; krajská sada nemá zdroj. Seznam se smí jen zkracovat.', indikatory_bez_skriptu: i.bezSkriptu, kraje_bez_zdroje: k.bezZdroje }, null, 1) + '\n');
  }
  const poc = Object.values(s.reg).reduce((m, z) => ({ ...m, [z.typ]: (m[z.typ] || 0) + 1 }), {});
  const sez = a => a.map(x => `\`${x}\``).join(', ') || 'nic';
  const md = `# Odkud jsou čísla na webu

Generuje \`node scripts/audit-vypocty.mjs\`, needituj ručně. Pravidla: [\`ingest/vypocty/README.md\`](../05_M1_Starter/ingest/vypocty/README.md).

## Soubory v \`data/\`

| Typ | Souborů |
|---|---|
${['sada', 'skript', 'opis', 'redakcni', 'generovane'].map(t => `| ${t} | ${poc[t] || 0} |`).join('\n')}

Jen typ \`sada\` má zadání, otisk vstupu i druhý přepočet. U typu \`skript\` čísla počítá program,
ale zadání je rozeseté v kódu a dokumentaci.

## Indikátory (${i.zive.length + i.skript.length + i.bezSkriptu.length + i.opsane.length})

| Původ hodnoty | Počet |
|---|---|
| živá data, počítá skript | ${i.zive.length} |
| zapsaná hodnota, karta odkazuje na skript | ${i.skript.length} |
| **karta zmiňuje výpočet, skript neuvádí** | **${i.bezSkriptu.length}** |
| hodnota opsaná ze zdroje, výpočet karta nezmiňuje | ${i.opsane.length} |

Třetí řádek určuje hledání slov jako „spočteno“ nebo „přepočteno“ v kartě, takže může zahrnout
i případy, kde počítal vydavatel dat. Neznamená, že je číslo špatně: znamená, že ho z repozitáře
nejde jedním příkazem zopakovat.

${sez(i.bezSkriptu)}

## Krajské sady (${k.celkem})

**${k.bezZdroje.length} z ${k.celkem} sad nemá vyplněný zdroj**, ${k.odhady.length} z nich se v poznámce samo označuje
za odhad, kalibraci nebo extrapolaci.

Bez zdroje: ${sez(k.bezZdroje)}

Označené jako odhad: ${sez(k.odhady)}
`;
  fs.writeFileSync(path.join(ROOT, '..', 'docs', 'audit-vypocty.md'), md);
  console.log(`soubory ${JSON.stringify(poc)} | indikátory: živé ${i.zive.length}, skript ${i.skript.length}, bez skriptu ${i.bezSkriptu.length}, opsané ${i.opsane.length} | kraje bez zdroje ${k.bezZdroje.length}/${k.celkem}, odhady ${k.odhady.length}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
