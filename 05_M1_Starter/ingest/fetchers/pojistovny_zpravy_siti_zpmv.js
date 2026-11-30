// Zpráva o síti ZP MV ČR (211) — pasivní snímek veřejného reportu v Power BI.
//
// ZP MV ČR nezveřejňuje zprávu jako PDF, ale jako report vložený na
// https://www.zpmvcr.cz/poskytovatele/zprava-o-siti (20 stránek: T 1.1–T 3.4). Skript ho otevře
// v prohlížeči, prokliká záložky z rozcestníku STEJNĚ jako čtenář a uloží odpovědi, které si report
// sám vyžádal (výchozí zobrazení tabulek). ŽÁDNÉ vlastní dotazy do datového modelu neposílá:
// model obsahuje i sloupce, které report neukazuje, a ty nás nezajímají a číst je nebudeme.
//
// Důsledek: máme jen to, co report ukáže bez rozbalování — celostátní čísla po odbornostech
// (T 2.0, T 2.6–T 2.10), kraje u praktiků a zubařů (T 2.1, T 2.3), pojištěnce po okresech (T 1.2)
// a výčet okresů se zájmem o smlouvu (T 3.1–T 3.4). Okresní členění sítě v něm je, ale až po
// ručním rozbalení; do srovnání nejde.
//
// Výstup: ingest/manual/pojistovny/zpravy-o-siti-<rok>/zpmv/T_<číslo>.json (surová odpověď reportu)
// Spuštění: node ingest/fetchers/pojistovny_zpravy_siti_zpmv.js [--rok 2026]   (~3 min, potřebuje Playwright;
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
  const odpovedi = {};
  page.on('response', async (r) => {
    if (!/querydata/.test(r.url()) || !aktualni) return;
    try { (odpovedi[aktualni] ||= []).push(await r.text()); } catch { /* odpověď zrušena navigací */ }
  });
  await page.goto(embed, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(5000);
  for (const z of ZALOZKY) {
    aktualni = z;
    await page.getByText(z, { exact: true }).first().click({ timeout: 10000 });
    await page.waitForTimeout(5000);
    await page.getByText('ZPĚT NA SEZNAM TABULEK').first().click({ timeout: 10000 });
    await page.waitForTimeout(1500);
  }
  await browser.close();

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  for (const z of ZALOZKY) {
    // stránka posílá víc dotazů (nadpis, filtr, tabulka); tabulka je ta největší odpověď
    const nej = (odpovedi[z] || []).sort((a, b) => b.length - a.length)[0];
    if (!nej) throw new Error(`${z}: report nevrátil žádná data`);
    fs.writeFileSync(path.join(outDir, `${z.replace(' ', '_')}.json`), `${JSON.stringify(JSON.parse(nej))}\n`);
  }
  fs.writeFileSync(path.join(outDir, 'zdroj.json'), `${JSON.stringify({ kod: '211', stranka: STRANKA, report: embed, stazeno: new Date().toISOString().slice(0, 10), zalozky: ZALOZKY }, null, 1)}\n`);
  console.log(`zpmv: ${ZALOZKY.length} tabulek → ${path.relative(process.cwd(), outDir)}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
