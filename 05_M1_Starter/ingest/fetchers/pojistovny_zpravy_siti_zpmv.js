// Zpráva o síti ZP MV ČR (211) — snímek veřejného reportu v Power BI.
//
// ZP MV ČR nezveřejňuje zprávu jako PDF, ale jako report vložený na
// https://www.zpmvcr.cz/poskytovatele/zprava-o-siti (20 stránek: T 1.1–T 3.4). Skript ho otevře
// v prohlížeči a chová se STEJNĚ jako čtenář: prokliká záložky z rozcestníku, u tabulek s přepínačem
// SOUHRN / REGIONY přepne na REGIONY a každou tabulku doroluje do konce. Ukládá odpovědi, které si
// report sám vyžádal. ŽÁDNÉ vlastní dotazy do datového modelu neposílá: model obsahuje i sloupce,
// které report neukazuje, a ty nás nezajímají a číst je nebudeme.
//
// Report vrací dlouhé tabulky po oknech (asi 450 řádků); další okno si vyžádá až při rolování.
// Proto má každá záložka dva soubory:
//   T_<číslo>.json        první odpověď výchozího pohledu (celostátní souhrn)
//   T_<číslo>.okna.json   { pohled: 'regiony' | 'vychozi', okna: [odpověď, …] } — všechna okna
//                         nejpodrobnějšího pohledu; skládá je dsrOkna() v ingest/lib/zpravy-siti-parse.js
//
// Spuštění: node ingest/fetchers/pojistovny_zpravy_siti_zpmv.js [--rok 2026]   (~10 min, potřebuje Playwright;
//           HSPA_CHROMIUM=/cesta/k/chromium, pokud Playwright nenajde vlastní prohlížeč)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STRANKA = 'https://www.zpmvcr.cz/poskytovatele/zprava-o-siti';
const ZALOZKY = ['T 1.2', 'T 1.3', 'T 1.4', 'T 2.0', 'T 2.1', 'T 2.2', 'T 2.3', 'T 2.4', 'T 2.5', 'T 2.6', 'T 2.7', 'T 2.8', 'T 2.9', 'T 2.10', 'T 3.1', 'T 3.2', 'T 3.3', 'T 3.4'];

async function main() {
  const i = process.argv.indexOf('--rok');
  const rok = i > 0 ? process.argv[i + 1] : String(new Date().getFullYear());
  const outDir = path.resolve(__dirname, '..', 'manual', 'pojistovny', `zpravy-o-siti-${rok}`, 'zpmv');
  const { chromium } = await import('playwright');

  const html = await (await fetch(STRANKA, { headers: { 'User-Agent': 'ZdraveCesko-HSPA/1.0' } })).text();
  const embed = (html.match(/https:\/\/app\.powerbi\.com\/view\?r=[A-Za-z0-9_=-]+/) || [])[0];
  if (!embed) throw new Error('Na stránce ZP MV ČR není vložený report Power BI (změnila se stránka?)');

  // HSPA_CHROMIUM = cesta k Chromiu, když se verze Playwrightu liší od předinstalovaného prohlížeče
  const browser = await chromium.launch(process.env.HSPA_CHROMIUM ? { executablePath: process.env.HSPA_CHROMIUM } : {});
  const page = await (await browser.newContext({ viewport: { width: 1700, height: 1100 } })).newPage();
  let aktualni = null;
  const odpovedi = {}; // klíč „T 2.6|vychozi“ nebo „T 2.6|regiony“ → [text odpovědi]
  let prislo = 0;
  page.on('response', async (r) => {
    if (!/querydata/.test(r.url()) || !aktualni) return;
    const kam = aktualni;
    try { const t = await r.text(); (odpovedi[kam] ||= []).push(t); prislo += 1; } catch { /* odpověď zrušena navigací */ }
  });
  // roluje tabulkou, dokud report posílá další okna (čtyři rolování bez odpovědi = konec)
  const dorolluj = async () => {
    let klid = 0;
    for (let i = 0; i < 400 && klid < 4; i += 1) {
      const pred = prislo;
      await page.mouse.move(700, 500);
      await page.mouse.wheel(0, 4000);
      await page.waitForTimeout(1300);
      klid = prislo === pred ? klid + 1 : 0;
    }
  };
  await page.goto(embed, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(5000);
  const pohledy = {};
  for (const z of ZALOZKY) {
    aktualni = `${z}|vychozi`;
    await page.getByText(z, { exact: true }).first().click({ timeout: 10000 });
    await page.waitForTimeout(5000);
    const regiony = page.getByRole('button', { name: 'REGIONY' }).first();
    if (await regiony.count()) {
      aktualni = `${z}|regiony`;
      await regiony.click({ timeout: 10000 });
      await page.waitForTimeout(5000);
    }
    pohledy[z] = aktualni.split('|')[1];
    await dorolluj();
    aktualni = null;
    await page.getByText('ZPĚT NA SEZNAM TABULEK').first().click({ timeout: 10000 });
    await page.waitForTimeout(1500);
  }
  await browser.close();

  // tabulka = odpověď s řádky dat (DS s PH); nadpisy a filtry jsou malé odpovědi bez skupin
  const tabulky = (texty) => (texty || []).filter((t) => t.length > 2500 && /"PH"/.test(t));
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  for (const z of ZALOZKY) {
    const vychozi = tabulky(odpovedi[`${z}|vychozi`]);
    const nej = [...vychozi].sort((a, b) => b.length - a.length)[0];
    if (!nej) throw new Error(`${z}: report nevrátil žádná data`);
    const jmeno = z.replace(' ', '_');
    fs.writeFileSync(path.join(outDir, `${jmeno}.json`), `${JSON.stringify(JSON.parse(nej))}\n`);
    const okna = tabulky(odpovedi[`${z}|${pohledy[z]}`]).map((t) => JSON.parse(t));
    fs.writeFileSync(path.join(outDir, `${jmeno}.okna.json`), `${JSON.stringify({ pohled: pohledy[z], okna })}\n`);
    console.log(`  ${z}: pohled ${pohledy[z]}, oken ${okna.length}`);
  }
  fs.writeFileSync(path.join(outDir, 'zdroj.json'), `${JSON.stringify({ kod: '211', stranka: STRANKA, report: embed, stazeno: new Date().toISOString().slice(0, 10), zalozky: ZALOZKY, pohledy }, null, 1)}\n`);
  console.log(`zpmv: ${ZALOZKY.length} tabulek → ${path.relative(process.cwd(), outDir)}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
