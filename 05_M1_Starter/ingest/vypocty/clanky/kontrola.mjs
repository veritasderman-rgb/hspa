#!/usr/bin/env node
// Druhý, nezávisle napsaný přepočet sady „clanky“ a kontrola, že výsledek stojí v textu článku.
//   node ingest/vypocty/clanky/kontrola.mjs [--zapis]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TADY = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TADY, '..', '..', '..');
const cti = p => JSON.parse(fs.readFileSync(p, 'utf8'));

// Zaokrouhlení polovina nahoru v celých číslech, aby plovoucí čárka nerozhodovala hranu.
function zaokr(citatel, jmenovatel, mist) {
  const k = 10n ** BigInt(mist);
  const c = BigInt(citatel) * k * 2n + BigInt(jmenovatel);
  const q = c / (BigInt(jmenovatel) * 2n);
  const s = q.toString().padStart(mist + 1, '0');
  return mist ? `${s.slice(0, -mist)},${s.slice(-mist)}` : s;
}
// Vstupy jsou celá čísla; kdyby nebyla, převedeme je na zlomek s jmenovatelem 10^n.
function zlomek(x) {
  const [c, d = ''] = String(x).split('.');
  return [BigInt(c + d), 10n ** BigInt(d.length)];
}
const den = s => Date.UTC(...s.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0)));

function prepocet(v) {
  const m = v.mist;
  if (v.typ === 'dny') return String(Math.round((den(v.do.datum) - den(v.od.datum)) / 86400000));
  if (v.typ === 'soucet') {
    // Společný jmenovatel = největší mocnina deseti mezi sčítanci.
    const z = v.scitance.map(x => zlomek(x.hodnota));
    const d = z.reduce((a, [, b]) => (b > a ? b : a), 1n);
    return zaokr(z.reduce((a, [c, b]) => a + c * (d / b), 0n), d, m);
  }
  if (v.typ === 'soucin') {
    let [c, d] = [1n, 1n];
    for (const x of v.cinitele) { const [a, b] = zlomek(x.hodnota); c *= a; d *= b; }
    return zaokr(c, d, m);
  }
  const [p, q] = v.typ === 'podil_pct' ? [v.cast.hodnota, v.celek.hodnota] : [v.b.hodnota, v.a.hodnota];
  const [pc, pd] = zlomek(p); const [qc, qd] = zlomek(q);
  if (v.typ === 'nasobek') return zaokr(pc * qd, qc * pd, m);
  if (v.typ === 'podil_pct') return zaokr(pc * qd * 100n, qc * pd, m);
  if (v.typ === 'zmena_pct') return zaokr((pc * qd - qc * pd) * 100n, qc * pd, m);
  throw new Error(`neznámý typ ${v.typ}`);
}

export function kontroly() {
  const vys = [];
  const ulozene = cti(path.join(TADY, 'vysledky.json'));
  const ind = new Map(cti(path.join(ROOT, 'data', 'indicators.json')).indicators.map(i => [i.id, i]));
  for (const f of fs.readdirSync(path.join(TADY, 'vstup')).filter(f => f.endsWith('.json')).sort()) {
    const slug = f.replace(/\.json$/, '');
    const d = cti(path.join(TADY, 'vstup', f));
    const html = fs.readFileSync(path.join(ROOT, d.html), 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/&nbsp;|\u00a0/g, ' ');
    for (const v of d.vypocty) {
      const text = prepocet(v);
      const ul = ulozene[slug]?.vysledky?.[v.id]?.text;
      const vstupy = [v.a, v.b, ...(v.cinitele || []), ...(v.scitance || [])].filter(x => x?.indikator);
      const nesedi = vstupy.filter(x => {
        const i = ind.get(x.indikator);
        const t = i && (i.trend || []).find(t => t.year === x.rok);
        return !t || t.value !== x.hodnota;
      });
      let ok = text === ul && nesedi.length === 0;
      let detail = `přepočet ${text} × uloženo ${ul}`;
      if (nesedi.length) detail += `; vstup nesedí s indicators.json: ${nesedi.map(x => `${x.indikator} ${x.rok}`).join(', ')}`;
      if (v.v_textu) {
        const vTextu = html.includes(v.v_textu);
        const obsahuje = v.v_textu.includes(text);
        ok = ok && vTextu && obsahuje;
        detail += `; v článku „${v.v_textu}“ ${vTextu ? 'je' : 'NENÍ'}${obsahuje ? '' : ', ale nesedí s výsledkem'}`;
      } else detail += '; ve viditelném textu se neuvádí';
      vys.push({ nazev: `${slug} · ${v.id}`, ok, detail });
    }
  }
  return vys;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const vys = kontroly();
  const ok = vys.every(v => v.ok);
  const md = `# Protokol kontroly\n\nGeneruje \`node ingest/vypocty/clanky/kontrola.mjs --zapis\`.\n\n| Výpočet | Výsledek | Detail |\n|---|---|---|\n${vys.map(v => `| ${v.nazev} | ${v.ok ? 'v pořádku' : 'CHYBA'} | ${v.detail} |`).join('\n')}\n\n${ok ? 'Všechny tvrdé kontroly prošly.' : 'Některá kontrola selhala.'}\n`;
  if (process.argv.includes('--zapis')) fs.writeFileSync(path.join(TADY, 'protokol.md'), md);
  console.log(md);
  process.exit(ok ? 0 : 1);
}
