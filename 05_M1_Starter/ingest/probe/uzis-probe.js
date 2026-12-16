// Sonda ÚZIS: stáhne otevřená data a datové souhrny, které jsou z prostředí
// agenta nedosažitelné (datanzis.uzis.gov.cz, www.nzip.cz), a uloží je do
// adresáře pro artefakt. Nic nepočítá a nesahá na datový kontrakt — hodnoty
// se ověřují až nad staženými soubory (PLAN-DATA-NZIP-LIVE.md, ověřovací protokol).
//
// Spouští .github/workflows/uzis-probe.yml. Lokálně: node ingest/probe/uzis-probe.js --out /tmp/x
import fs from 'node:fs';
import path from 'node:path';

const UA = { 'User-Agent': 'ZdraveCesko-HSPA/1.0' };
const D = 'https://datanzis.uzis.gov.cz/data';

// Otevřená data (CSV / CSV.GZ). U každého se zkusí i `<soubor>-metadata.json`.
export const CSV = [
  `${D}/PPS-02-KRK/PPS-02-07/Otevrena-data-PPS-02-07-kolorektum-cekaci-doba.csv`,
  `${D}/PPS-04-PLICE/PPS-04-01/Otevrena-data-PPS-04-01-oslovene-osoby-casny-zachyt-karcinom-plic.csv`,
  `${D}/PPS-06-SLUCH/PPS-06-01/Otevrena-data-PPS-06-01-screening-sluchu-novorozenci.csv`,
  `${D}/PPS-06-SLUCH/PPS-06-02/Otevrena-data-PPS-06-02-sluch-screening-pokryti-populace.csv`,
  `${D}/PPS-08-PREVENCE/PPS-08-06/Otevrena-data-PPS-08-06-screening-demence-prakticky-lekar.csv`,
  `${D}/PPS-08-PREVENCE/PPS-08-08/Otevrena-data-PPS-08-08-chronicka-dialyzacni-lecba-podil-osob-nefrolog.csv`,
  `${D}/PPS-09-DETI/PPS-09-02/Otevrena-data-PPS-09-02-vcasny-zachyt-poruchy-autistickeho-spektra.csv`,
  `${D}/PPS-09-DETI/PPS-09-03/Otevrena-data-PPS-09-03-screening-kycle.csv`,
  `${D}/OIS-04-NISDZ/OIS-04-18/Otevrena-data-OIS-04-18-hospitalizace-pacientu-pokus-o-sebevrazdu.csv`,
  `${D}/OIS-04-NISDZ/OIS-04-19/Otevrena-data-OIS-04-19-pacienti-centra-dusevniho-zdravi.csv`,
  `${D}/SSS-06-SHNU/SSS-06-01/Otevrena-data-SSS-06-01-nezadouci-udalosti-luzkova-pece.csv`,
  `${D}/NR-29-RPN/NR-29-01/Otevrena-data-NR-29-01-pohlavni-nemoci.csv`,
  `${D}/NR-06-LPZ/NR-06-38/Otevrena-data-NR-06-38-zemreli-vek-pohlavi-kraje-diagnozy-mista.csv`,
  `${D}/NR-12-NRRZ-ROD/NR-12-16/Otevrena-data-NR-12-16-rodicky-cesko.csv.gz`,
  `${D}/NR-19-NRKN/NR-19-05/Otevrena-data-NR-19-05-totalni-endoprotezy-pocet.csv`,
  `${D}/NR-07-NOR/NR-07-01/Otevrena-data-NR-07-01-novotvary-incidence-prevalence-regiony.csv.gz`,
];

// Stránky NZIP s datovým souhrnem: stáhne se stránka a všechny odkazované XLSX/ZIP.
export const PAGES = [
  'https://www.nzip.cz/data/1802-vykaz-a038-zdravotnicka-zachranna-sluzba-datovy-souhrn',
  'https://www.nzip.cz/data/1811-vykaz-a089-domaci-zdravotni-pece-datovy-souhrn',
  'https://www.nzip.cz/data/1779-luzkovy-fond-kapacity-datovy-souhrn',
  'https://www.nzip.cz/data/1780-luzkovy-fond-obloznost-datovy-souhrn',
  'https://www.nzip.cz/data/2180-pristrojove-vybaveni-datovy-souhrn',
  'https://www.nzip.cz/data/1702-proockovanost-chripka-kraje-okresy-datovy-souhrn',
  'https://www.nzip.cz/data/2780-laboratorni-data-datovy-souhrn',
  'https://www.nzip.cz/data/2394-naklady-zdravotni-pojistovny-segmenty-datovy-souhrn',
  'https://www.nzip.cz/data/2367-centrove-leky-datovy-souhrn',
  'https://www.nzip.cz/data/2714-palp-komplexni-vystup-datovy-souhrn',
  'https://www.nzip.cz/data/2762-hospitalizacni-pripady-alp-cz-drg-cvsp-datovy-souhrn',
  'https://www.nzip.cz/data/2362-primarni-pece-zatez-pld-datovy-souhrn',
  'https://www.nzip.cz/clanek/2371-odmenovani-platy-mzdy-datovy-souhrn',
  'https://www.nzip.cz/data/2712-intenzivni-pece-hodnoceni-datovy-souhrn',
  'https://www.nzip.cz/data/2226-osetrovaci-dny-akutni-intenzivni-pece-datovy-souhrn',
];

async function get(url, timeoutMs = 180_000) {
  const ctl = AbortSignal.timeout(timeoutMs);
  const res = await fetch(url, { headers: UA, signal: ctl, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function name(url) {
  return decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop());
}

async function save(url, dir, report) {
  try {
    const buf = await get(url);
    fs.writeFileSync(path.join(dir, name(url)), buf);
    report.push({ url, ok: true, bytes: buf.length });
    console.log(`  ok   ${buf.length.toString().padStart(10)}  ${url}`);
    return buf;
  } catch (e) {
    const c = e.cause ? ` (${e.cause.code ?? ''} ${e.cause.message ?? e.cause})` : '';
    report.push({ url, ok: false, error: String(e.message ?? e) + c });
    console.log(`  FAIL ${String(e.message ?? e)}${c}  ${url}`);
    return null;
  }
}

export async function probe(out) {
  fs.mkdirSync(path.join(out, 'csv'), { recursive: true });
  fs.mkdirSync(path.join(out, 'souhrny'), { recursive: true });
  const report = [];
  console.log('Otevřená data (datanzis.uzis.gov.cz):');
  for (const u of CSV) {
    await save(u, path.join(out, 'csv'), report);
    await save(`${u.replace(/\.gz$/, '')}-metadata.json`, path.join(out, 'csv'), report);
  }
  console.log('Datové souhrny (www.nzip.cz):');
  for (const p of PAGES) {
    const html = await save(p, path.join(out, 'souhrny'), report);
    if (!html) continue;
    const links = [...new Set([...html.toString('utf8').matchAll(/(?:href|src)="([^"]+\.(?:xlsx|zip|csv|pdf))"/gi)].map(m => m[1]))]
      .map(h => (h.startsWith('http') ? h : new URL(h, p).href))
      .filter(h => !/\.pdf$/i.test(h) || /metodick/i.test(h));
    for (const l of links) await save(l, path.join(out, 'souhrny'), report);
  }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  const ok = report.filter(r => r.ok).length;
  console.log(`\nHotovo: ${ok}/${report.length} souborů.`);
  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf('--out');
  const out = i > -1 ? process.argv[i + 1] : 'uzis-probe-out';
  probe(out).catch(e => { console.error(e); process.exit(1); });
}
