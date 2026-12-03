// Vystoupení členů Výboru pro zdravotnictví na plénu Sněmovny.
//
// Čte stenoprotokoly pléna (www.psp.cz/eknih/<období>/stenprot/…), které
// robots.txt Sněmovny strojově číst dovoluje. Z každého vystoupení člena výboru
// (data/hlasy.json → osoby[] s psp_url) uloží datum, bod pořadu, počet slov,
// krátký doslovný úryvek a odkaz na stenozáznam. Mluvčího určuje odkaz
// detail.sqw?id=… přímo ve stenoprotokolu, ne odhad podle jména.
//
// Nečte: zvuk (/*.mp3$), dokumenty (/doc/, orig2.sqw). Bez jazykového modelu.
// User-Agent ZdraveCesko-HSPA/1.0, jeden požadavek za 3 sekundy.
//
// Spuštění:
//   node ingest/fetchers/psp-projevy.js [--schuze 37,38] [--od 2026-11-19] [--stdout]
// Bez --schuze pokračuje od poslední schůze uložené v data/hlasy-projevy.json
// a zkusí i následující. --stdout nic nezapisuje a vypíše výsledek do logu.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'data', 'hlasy-projevy.json');

export const USER_AGENT = 'ZdraveCesko-HSPA/1.0';
export const DELAY_MS = 3000;
export const OBDOBI = '2025ps';
export const MIN_SLOV = 40;
export const DNI_UCHOVAT = 60;
const BASE = `https://www.psp.cz/eknih/${OBDOBI}/stenprot/`;

const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
const ENT = { nbsp: ' ', ndash: '–', mdash: '—', amp: '&', quot: '"', lt: '<', gt: '>', bdquo: '„', ldquo: '“', rdquo: '”', hellip: '…', agrave: 'à', eacute: 'é', sect: '§', rsaquo: '›', lsaquo: '‹', apos: "'" };

/** HTML → prostý text (bez značek, s rozbalenými entitami, jedna mezera). */
export function cistyText(html) {
  return String(html ?? '')
    .replace(/<!-- sttm -->[\s\S]*?<!-- ettm -->/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

export const pocetSlov = text => (text.match(/[\p{L}\p{N}]+/gu) ?? []).length;

/** „1. prosince 2026“ nebo „1. 12. 2026“ → 2026-12-01; jinak null. */
export function ceskeDatum(text) {
  const t = String(text ?? '');
  let m = t.match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = t.match(new RegExp(`(\\d{1,2})\\.\\s*(${MESICE.join('|')})\\s*(\\d{4})`, 'i'));
  if (m) return `${m[3]}-${String(MESICE.indexOf(m[2].toLowerCase()) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

/**
 * Jedna stránka stenoprotokolu (sNNNPPP.htm).
 * Vrací { datum, pokracuje, uvod, projevy: [{ pspId, kotva, oznaceni, text }] }.
 * „uvod“ je text před prvním řečníkem: dokončení vystoupení z minulé stránky.
 */
export function parseStenPage(html) {
  const title = (html.match(/<title>([\s\S]*?)<\/title>/i) ?? [])[1] ?? '';
  const datum = ceskeDatum((title.match(/\(([^)]*)\)\s*$/) ?? [])[1] ?? title);
  const od = html.indexOf('<!-- ex -->');
  const po = html.indexOf('<!-- sy -->');
  const telo = html.slice(od >= 0 ? od : 0, po >= 0 ? po : html.length);
  const re = /<b>\s*<a href="[^"]*detail\.sqw\?id=(\d+)[^"]*"[^>]*\bid="(r\d+)"[^>]*>([\s\S]*?)<\/a>\s*<\/b>\s*:?/g;
  const znacky = [...telo.matchAll(re)];
  const prvni = znacky.length ? znacky[0].index : telo.length;
  let uvod = cistyText(telo.slice(0, prvni));
  const pokr = uvod.match(/^\(pokračuje ([^)]+)\)\s*/);
  if (pokr) uvod = uvod.slice(pokr[0].length);
  const projevy = znacky.map((m, i) => ({
    pspId: m[1],
    kotva: m[2],
    oznaceni: cistyText(m[3]),
    text: cistyText(telo.slice(m.index + m[0].length, i + 1 < znacky.length ? znacky[i + 1].index : telo.length)),
  }));
  return { datum, pokracuje: pokr ? pokr[1] : null, uvod, projevy };
}

/** Pořad schůze (index.htm): „37-5.html#q671“ → { bod, tisk }. */
export function parseIndex(html) {
  const mapa = {};
  let bod = null;
  const re = /<a name="b\d+"[^>]*>\s*<\/a>\s*<b>([\s\S]*?)<\/b>|<a href="(\d+-\d+\.html)#(q\d+)"[^>]*>([\s\S]*?)<\/a>/g;
  for (const m of html.matchAll(re)) {
    if (m[1] !== undefined) {
      const text = cistyText(m[1]);
      const tisk = (text.match(/sněmovní tisk\s*(\d+)/i) ?? [])[1];
      bod = { bod: text, tisk: tisk ? Number(tisk) : null };
    } else {
      mapa[`${m[2]}#${m[3]}`] = bod ?? { bod: cistyText(m[4]), tisk: null };
    }
  }
  const dny = [...new Set([...html.matchAll(/<a href="(\d+-\d+\.html)"/g)].map(m => m[1]))];
  return { mapa, dny };
}

/**
 * Stránka jednacího dne (37-5.html): pořadí kotev bodů (qNNN) a odkazů na
 * vystoupení (sNNNPPP.htm#rK). Vrací { datum, odkazy: [{ strana, kotva, oznaceni, q }] }.
 */
export function parseDayPage(html) {
  const datum = ceskeDatum(cistyText((html.match(/<title>([\s\S]*?)<\/title>/i) ?? [])[1] ?? '')) ?? ceskeDatum(cistyText(html).slice(0, 4000));
  const odkazy = [];
  let q = null;
  const re = /<a\s+(?:name|id)="(q\d+)"|<a href="(s\d+\.htm)#(r\d+)"[^>]*>([\s\S]*?)<\/a>/g;
  for (const m of html.matchAll(re)) {
    if (m[1]) q = m[1];
    else odkazy.push({ strana: m[2], kotva: m[3], oznaceni: cistyText(m[4]), q });
  }
  return { datum, odkazy };
}

const POZDRAV = /^(Děkuj|Vážen|(Dobr[ýé]|Hezk[ýé]|Krásn[ýé]) (den|ráno|dopoledne|poledne|odpoledne|podvečer|večer))/;

/** Krátký doslovný úryvek: přeskočí úvodní pozdravy, zkrátí na hranici slova. */
export function uryvek(text, max = 300) {
  const vety = text.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) ?? [text];
  let i = 0;
  while (i < 3 && i < vety.length - 1 && POZDRAV.test(vety[i].trim()) && vety[i].length < 70) i++;
  let t = vety.slice(i).join('').trim();
  if (t.length > max) t = `${t.slice(0, max).replace(/\s+\S*$/, '')}…`;
  return (i ? '… ' : '') + t;
}

/** Řídí schůzi (předseda / místopředseda PSP): procedurální slova, ne vystoupení. */
export const jeRidici = oznaceni => /^(Předsed|Místopředsed)\S*\s+PSP\b/.test(oznaceni);

/** „Poslankyně Michaela Šebelová“ → role „Poslankyně“ (vše před jménem). */
export function roleZOznaceni(oznaceni, jmeno) {
  const i = oznaceni.lastIndexOf(jmeno);
  return (i > 0 ? oznaceni.slice(0, i) : oznaceni).trim() || null;
}

/* ── Síť ──────────────────────────────────────────────────────────────── */

const sleep = ms => new Promise(r => setTimeout(r, ms));
let posledni = 0;
const cache = new Map();

async function stahni(url) {
  if (cache.has(url)) return cache.get(url);
  for (let pokus = 0; pokus < 3; pokus++) {
    const cekat = posledni + DELAY_MS - Date.now();
    if (cekat > 0) await sleep(cekat);
    posledni = Date.now();
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
      if (res.status === 404) { cache.set(url, null); return null; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = new TextDecoder('windows-1250').decode(Buffer.from(await res.arrayBuffer()));
      cache.set(url, html);
      return html;
    } catch (e) {
      console.error(`  chyba ${url}: ${e.cause?.code ?? e.message} (pokus ${pokus + 1}/3)`);
      await sleep(15000);
    }
  }
  throw new Error(`Nepodařilo se stáhnout ${url}`);
}

const pad3 = n => String(n).padStart(3, '0');
const stranaUrl = (schuze, strana) => `${BASE}${pad3(schuze)}schuz/${strana}`;
const dalsiStrana = strana => strana.replace(/(\d{3})\.htm$/, (_, n) => `${pad3(Number(n) + 1)}.htm`);

/** Dopočítá slova, když vystoupení pokračuje na dalších stránkách. */
async function slovaPokracovani(schuze, strana) {
  let slov = 0;
  let s = strana;
  for (let i = 0; i < 12; i++) {
    s = dalsiStrana(s);
    const html = await stahni(stranaUrl(schuze, s));
    if (!html) break;
    const p = parseStenPage(html);
    if (!p.pokracuje) break;
    slov += pocetSlov(p.uvod);
    if (p.projevy.length) break;
  }
  return slov;
}

/** Projde jednu schůzi; vrací { projevy, stat } nebo null, když schůze neexistuje. */
export async function sberSchuze(schuze, osoby, { od = null, log = console.error } = {}) {
  const dir = `${BASE}${pad3(schuze)}schuz/`;
  const indexHtml = await stahni(`${dir}index.htm`);
  if (!indexHtml) return null;
  const { mapa, dny } = parseIndex(indexHtml);
  const podlePsp = new Map(osoby.map(o => [String(o.psp_url.match(/id=(\d+)/)?.[1]), o]));
  const stat = { schuze, dny: [], stran: 0, vynechano_ridici: 0, vynechano_kratke: 0, rezim: 'dny' };
  const projevy = [];
  const videno = new Set();

  const zpracujStranu = async (strana, bodPodleKotvy) => {
    const html = await stahni(stranaUrl(schuze, strana));
    if (!html) return false;
    stat.stran++;
    const p = parseStenPage(html);
    // Bod pořadu: kotva vystoupení ze stránky dne; chybí-li, platí bod předchozího vystoupení na téže straně.
    let bodStrany = bodPodleKotvy?.get('*') ?? null;
    for (let i = 0; i < p.projevy.length; i++) {
      const pr = p.projevy[i];
      if (bodPodleKotvy?.has(pr.kotva)) bodStrany = bodPodleKotvy.get(pr.kotva);
      const osoba = podlePsp.get(pr.pspId);
      const id = `${strana.replace(/\.htm$/, '')}-${pr.kotva}`;
      if (!osoba || videno.has(id)) continue;
      videno.add(id);
      if (jeRidici(pr.oznaceni)) { stat.vynechano_ridici++; continue; }
      let slov = pocetSlov(pr.text);
      if (i === p.projevy.length - 1) slov += await slovaPokracovani(schuze, strana);
      if (slov < MIN_SLOV) { stat.vynechano_kratke++; continue; }
      const b = bodStrany;
      projevy.push({
        id, osoba: osoba.id, datum: p.datum, schuze,
        bod: b?.bod ?? null, tisk: b?.tisk ?? null,
        role: roleZOznaceni(pr.oznaceni, osoba.jmeno),
        slov, uryvek: uryvek(pr.text),
        url: `${stranaUrl(schuze, strana)}#${pr.kotva}`,
      });
    }
    return true;
  };

  let odkazuCelkem = 0;
  for (const den of dny) {
    const html = await stahni(dir + den);
    if (!html) continue;
    const d = parseDayPage(html);
    odkazuCelkem += d.odkazy.length;
    stat.dny.push({ den, datum: d.datum, odkazu: d.odkazy.length });
    if (od && d.datum && d.datum < od) continue;
    // bod pořadu: poslední známá kotva qNNN před odkazem na vystoupení
    let bod = null;
    const kotvy = new Map();   // strana → (kotva → bod) pro VŠECHNA vystoupení; '*' = bod na začátku strany
    const seClenem = new Set();
    for (const o of d.odkazy) {
      if (o.q && mapa[`${den}#${o.q}`]) bod = mapa[`${den}#${o.q}`];
      if (!kotvy.has(o.strana)) kotvy.set(o.strana, new Map([['*', bod]]));
      kotvy.get(o.strana).set(o.kotva, bod);
      if (osoby.some(os => o.oznaceni.endsWith(os.jmeno))) seClenem.add(o.strana);
    }
    const strany = new Map([...kotvy].filter(([strana]) => seClenem.has(strana)));
    log(`  ${den} (${d.datum}): ${d.odkazy.length} vystoupení, ${strany.size} stran se členy výboru`);
    for (const [strana, kotvy] of strany) await zpracujStranu(strana, kotvy);
  }

  if (!odkazuCelkem) {
    // Stránky dnů nemají očekávanou podobu: projdi stenoprotokol stranu po straně (bez bodů pořadu).
    stat.rezim = 'postupne';
    log(`  schůze ${schuze}: na stránkách dnů nejsou odkazy na vystoupení, čtu strany postupně`);
    for (let n = 1; n < 2000; n++) if (!(await zpracujStranu(`s${pad3(schuze)}${pad3(n)}.htm`, null))) break;
  }
  return { projevy: od ? projevy.filter(p => !p.datum || p.datum >= od) : projevy, stat };
}

/** Sloučí nové projevy se starými, zahodí starší než DNI_UCHOVAT dní, seřadí od nejnovějšího. */
export function slouc(stare, nove, dnes) {
  const mez = new Date(new Date(`${dnes}T00:00:00Z`).getTime() - DNI_UCHOVAT * 864e5).toISOString().slice(0, 10);
  const podleId = new Map([...stare, ...nove].map(p => [p.id, p]));
  return [...podleId.values()].filter(p => p.datum && p.datum >= mez).sort((a, b) => b.datum.localeCompare(a.datum) || b.id.localeCompare(a.id));
}

async function main() {
  const args = process.argv.slice(2);
  const arg = k => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
  const stdout = args.includes('--stdout');
  const hlasy = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy.json'), 'utf8'));
  const osoby = hlasy.osoby.filter(o => o.psp_url);
  const stary = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { projevy: [], stav: {} };
  const dnes = new Date().toISOString().slice(0, 10);
  const od = arg('od') ?? new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);

  let schuze = (arg('schuze') ?? '').split(',').map(Number).filter(Boolean);
  const hledatDalsi = !schuze.length;
  if (hledatDalsi) schuze = [stary.stav?.posledni_schuze ?? 37];

  const nove = [];
  const staty = [];
  let posledniSchuze = stary.stav?.posledni_schuze ?? null;
  for (let i = 0; i < schuze.length; i++) {
    const s = schuze[i];
    console.error(`Schůze ${s}`);
    const r = await sberSchuze(s, osoby, { od });
    if (!r) { console.error(`  schůze ${s}: stenoprotokol zatím není`); continue; }
    nove.push(...r.projevy);
    staty.push(r.stat);
    posledniSchuze = Math.max(posledniSchuze ?? 0, s);
    if (hledatDalsi && i === schuze.length - 1 && schuze.length < 4) schuze.push(s + 1);
  }

  const vystup = {
    version: '1.0',
    generated_at: new Date().toISOString(),
    zdroj: {
      nazev: 'Stenoprotokoly Poslanecké sněmovny',
      url: BASE,
      poznamka: 'Úryvky jsou doslovné ze stenoprotokolu. Novější části nemusí být jazykově korigované ani autorizované řečníkem.',
    },
    stav: { posledni_schuze: posledniSchuze, behy: staty },
    projevy: slouc(stary.projevy ?? [], nove, dnes),
  };
  console.error(`Nových vystoupení: ${nove.length}, v souboru celkem: ${vystup.projevy.length}`);
  if (stdout) {
    console.log('<<<PROJEVY_JSON');
    console.log(JSON.stringify(vystup));
    console.log('PROJEVY_JSON>>>');
  } else {
    fs.writeFileSync(OUT, `${JSON.stringify(vystup, null, 2)}\n`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(e => { console.error(e); process.exit(1); });
}
