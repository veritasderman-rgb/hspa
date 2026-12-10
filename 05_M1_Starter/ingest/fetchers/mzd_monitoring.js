// Týdenní monitoring zdravotních hrozeb (MZd ČR) → strukturovaný přepis.
//
// CO: Operační centrum pro mimořádné události ve veřejném zdraví MZd vydává od
// září 2026 bulletin „Týdenní monitoring zdravotních hrozeb“ (kategorie
// „Monitoring hrozeb pro veřejné zdraví“ na mzd.gov.cz, WordPress kategorie 863).
// Článek na webu nese jen seznam témat; celý obsah je v PDF v příloze.
//
// JAK: seznam článků i přiložených PDF bere z veřejného WordPress REST API
// (posts?categories=863, media?parent=<id>), PDF stáhne do ingest/cache,
// převede `pdftotext -bbox-layout` (poppler-utils) a z pozic řádků složí
// nadpisy a odstavce. Výstup je jeden JSON na číslo v data/zpravy-mzd/.
// Stránky přepisů z nich staví scripts/build-zpravy-mzd.js.
//
// Bulletin je úřední dílo (§ 3 písm. a) zák. 121/2000 Sb.), přepis v plném znění
// je proto v pořádku; u každého čísla zůstává odkaz na originál. Grafy, mapy
// a tabulky jsou v přepisu jen jako text, který v nich je.
//
// Spuštění: node ingest/fetchers/mzd_monitoring.js [--force]
//   --force  znovu stáhne a převede i čísla, která už v data/zpravy-mzd/ jsou

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const UA = 'ZdraveCesko-HSPA/1.0 (+https://skorezdravotnictvi.cz)';
const API = 'https://mzd.gov.cz/wp-json/wp/v2';
export const KATEGORIE = 863;
export const OUT_DIR = path.resolve(ROOT, 'data', 'zpravy-mzd');
const CACHE_DIR = path.resolve(ROOT, 'ingest', 'cache', 'mzd-monitoring');

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—' };
export function decodeEntities(s) {
  return String(s ?? '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITY[n.toLowerCase()] ?? m);
}

/** „Týdenní monitoring zdravotních hrozeb (46.-48. týden 2026)“ → { od: 46, do: 48, rok: 2026 } */
export function parseTitul(title) {
  const t = decodeEntities(title);
  const m = t.match(/\((\d{1,2})\.\s*(?:[-–]\s*(\d{1,2})\.\s*)?týden\s+(\d{4})\)/i);
  if (!m) return null;
  const od = Number(m[1]);
  const doT = m[2] ? Number(m[2]) : od;
  return { od, do: doT, rok: Number(m[3]) };
}

export function slugCisla({ od, do: doT, rok }) {
  return `monitoring-hrozeb-${rok}-${String(od).padStart(2, '0')}${doT !== od ? `-${String(doT).padStart(2, '0')}` : ''}`;
}

/** Témata z těla článku: řádky „1. Ebola …“ oddělené <br>. Značky se mažou bez mezery
 *  (WordPress tam rozděluje slova: „1. E<span>bola“). */
export function parseTemata(html) {
  const text = decodeEntities(String(html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, ''));
  return text.split('\n')
    .map(l => l.replace(/\s+/g, ' ').trim())
    .map(l => l.match(/^\d{1,2}\.\s*(.+)$/))
    .filter(Boolean)
    .map(m => m[1].replace(/^([A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ])\s(?=[a-záčďéěíňóřšťúůýž])/, '$1').trim());
}

// ─── Převod PDF → bloky ─────────────────────────────────────────────────

const RE_LINE = /<line xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([\s\S]*?)<\/line>/g;
const RE_WORD = /<word [^>]*>([\s\S]*?)<\/word>/g;

/** Rozparsuje výstup `pdftotext -bbox-layout` na stránky → bloky → řádky. */
export function parseBbox(xhtml) {
  const pages = [];
  for (const pm of xhtml.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)) {
    const page = { w: Number(pm[1]), h: Number(pm[2]), blocks: [] };
    for (const bm of pm[3].matchAll(/<block [^>]*>([\s\S]*?)<\/block>/g)) {
      const lines = [];
      for (const lm of bm[1].matchAll(RE_LINE)) {
        const words = [...lm[5].matchAll(RE_WORD)].map(w => decodeEntities(w[1]).trim()).filter(Boolean);
        if (!words.length) continue;
        const [x0, y0, x1, y1] = lm.slice(1, 5).map(Number);
        lines.push({ x0, y0, x1, y1, h: y1 - y0, text: words.join(' ') });
      }
      if (lines.length) page.blocks.push({ lines });
    }
    pages.push(page);
  }
  return pages;
}

// Záhlaví a zápatí, které se opakuje na každé stránce.
const RE_ZAHLAVI = [
  /^TÝDENNÍ BULLETIN$/i,
  /^\d{1,2}\.\s*(?:[-–]\s*\d{1,2}\.\s*)?TÝDEN$/i,
  /^OPERAČNÍ CENTRUM PRO MIMOŘÁDNÉ UDÁLOSTI VE VEŘEJNÉM ZDRAVÍ$/i,
];

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

const isUpper = (s) => {
  const letters = s.replace(/[^A-Za-zÁ-žÀ-ÿ]/g, '');
  return letters.length >= 4 && letters === letters.toUpperCase();
};

/** Spojí řádky odstavce: dělení slov na konci řádku („zasaže-“ + „ných“) zruší,
 *  skutečné spojovníky („Nord-“ + „Kivu“) nechá. */
export function joinLines(texts) {
  let out = '';
  for (const raw of texts) {
    const t = raw.trim();
    if (!t) continue;
    if (!out) { out = t; continue; }
    if (/[a-záčďéěíňóřšťúůýž]-$/.test(out) && /^[a-záčďéěíňóřšťúůýž]/.test(t)) out = out.slice(0, -1) + t;
    else if (/-$/.test(out) && /^[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/.test(t)) out += t;
    else out += ' ' + t;
  }
  return out.replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').replace(/\(\s+/g, '(').trim();
}

/**
 * Stránky z parseBbox → přepis [{ strana, bloky: [{ t: 'h2'|'h3'|'p', x }] }].
 * Velikost písma odhaduje z výšky řádku; základní je nejčastější výška řádků
 * s delším textem v celém dokumentu.
 */
export function toPrepis(pages) {
  const all = pages.flatMap(p => p.blocks.flatMap(b => b.lines));
  const telo = median(all.filter(l => l.text.length > 40).map(l => Math.round(l.h * 2) / 2)) || 11;

  return pages.map((page, i) => {
    // 1) vyhodit záhlaví/zápatí, čísla stránek a samotná čísla témat v kolečku („01“)
    const blocks = page.blocks.map(b => ({
      lines: b.lines.filter(l => {
        if (RE_ZAHLAVI.some(re => re.test(l.text))) return false;
        if (/^\d{1,2}$/.test(l.text) && (l.y0 > page.h * 0.92 || l.h > telo * 1.6)) return false;
        if (/^0\d$/.test(l.text)) return false; // číslo tématu v kolečku („01“)
        if (/^[│|•·–-]$/.test(l.text)) return false;
        return true;
      }),
    })).filter(b => b.lines.length);

    // 2) spojit bloky, které jsou jen rozdělený odstavec nebo nadpis na dva řádky.
    //    Pokračování se hledá i o pár bloků zpět: ve dvou sloupcích bývá mezi
    //    dvěma řádky jednoho nadpisu vložený blok z vedlejšího sloupce.
    const navazuje = (prev, fl) => {
      const pl = prev.lines[prev.lines.length - 1];
      return Math.abs(pl.h - fl.h) < 0.6 && Math.abs(pl.x0 - fl.x0) < 4
        && fl.y0 - pl.y1 >= -1 && fl.y0 - pl.y1 < fl.h * 0.9
        && !/[.!?:]$/.test(pl.text);
    };
    const merged = [];
    for (const b of blocks) {
      const fl = b.lines[0];
      let cil = null;
      for (let k = merged.length - 1; k >= Math.max(0, merged.length - 3); k--) {
        if (navazuje(merged[k], fl)) { cil = merged[k]; break; }
      }
      if (cil) cil.lines.push(...b.lines);
      else merged.push({ lines: [...b.lines] });
    }

    // 3) klasifikace
    const bloky = [];
    for (const b of merged) {
      const x = joinLines(b.lines.map(l => l.text));
      if (!x) continue;
      const h = median(b.lines.map(l => l.h));
      let t = 'p';
      // Nadpis musí mít slova; čísla z tabulek a „12 366 │ úmrtí“ zůstávají textem.
      const nadpisovy = x.length < 160 && !x.includes('│') && (x.match(/[A-Za-zÁ-ž]/g) ?? []).length >= 4;
      if (nadpisovy && h >= telo * 1.75) t = 'h2';
      else if (nadpisovy && x.length < 140 && (h >= telo * 1.18 || (isUpper(x) && h >= telo * 0.95))) t = 'h3';
      const last = bloky[bloky.length - 1];
      if (last && last.x === x) continue;
      bloky.push({ t, x });
    }
    return { strana: i + 1, bloky };
  });
}

/** „9. LISTOPADU AŽ 29. LISTOPADU 2026“ z první stránky → „9. listopadu až 29. listopadu 2026“. */
export function parseObdobi(prepis) {
  const text = (prepis[0]?.bloky ?? []).map(b => b.x).join(' \n ');
  const m = text.match(/(\d{1,2}\.\s*[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]+(?:\s+\d{4})?\s+(?:AŽ|DO|[-–])\s+\d{1,2}\.\s*[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]+\s+\d{4})/);
  return m ? m[1].toLowerCase().replace(/\s+/g, ' ') : null;
}

export function pdfNaPrepis(pdfPath) {
  const xhtml = execFileSync('pdftotext', ['-bbox-layout', pdfPath, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return toPrepis(parseBbox(xhtml));
}

// ─── Síť ────────────────────────────────────────────────────────────────

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

async function download(url, file) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, 5).toString() !== '%PDF-') throw new Error(`Není PDF: ${url}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  return buf;
}

export async function fetchMzdMonitoring({ force = false } = {}) {
  const posts = await getJson(`${API}/posts?categories=${KATEGORIE}&per_page=100&_fields=id,date,modified,link,title,content`);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const vysledek = { nove: [], beze_zmeny: [], chyby: [] };

  for (const post of posts) {
    const titul = decodeEntities(post.title?.rendered ?? '').trim();
    const cislo = parseTitul(titul);
    if (!cislo) { vysledek.chyby.push(`${post.id}: nečitelný titul „${titul}“`); continue; }
    const slug = slugCisla(cislo);
    const outFile = path.join(OUT_DIR, `${slug}.json`);
    // PDF z cache se použije jen pro číslo, které ještě nemáme převedené. Když MZd
    // článek upraví, mohlo vyměnit i PDF na stejné adrese, takže se stáhne znovu.
    let pouzitCache = !force;
    if (!force && fs.existsSync(outFile)) {
      const stary = JSON.parse(fs.readFileSync(outFile, 'utf8'));
      if (stary.zdroj?.upraveno === post.modified) { vysledek.beze_zmeny.push(slug); continue; }
      pouzitCache = false;
    }
    try {
      const media = await getJson(`${API}/media?parent=${post.id}&per_page=20&_fields=id,source_url,mime_type,date`);
      const pdf = media.find(m => m.mime_type === 'application/pdf');
      if (!pdf) throw new Error('článek nemá přiložené PDF');
      const pdfFile = path.join(CACHE_DIR, path.basename(new URL(pdf.source_url).pathname));
      const buf = (pouzitCache && fs.existsSync(pdfFile)) ? fs.readFileSync(pdfFile) : await download(pdf.source_url, pdfFile);
      const prepis = pdfNaPrepis(pdfFile);
      const zaznam = {
        slug,
        nazev: titul,
        vydavatel: 'Ministerstvo zdravotnictví ČR, Operační centrum pro mimořádné události ve veřejném zdraví',
        tyden_od: cislo.od,
        tyden_do: cislo.do,
        rok: cislo.rok,
        obdobi: parseObdobi(prepis),
        vydano: post.date.slice(0, 10),
        temata: parseTemata(post.content?.rendered),
        stran: prepis.length,
        zdroj: {
          clanek_url: post.link,
          pdf_url: pdf.source_url,
          wp_id: post.id,
          upraveno: post.modified,
          pdf_sha256: crypto.createHash('sha256').update(buf).digest('hex'),
          stazeno: new Date().toISOString(),
        },
        prepis,
      };
      fs.writeFileSync(outFile, JSON.stringify(zaznam, null, 1) + '\n');
      vysledek.nove.push(slug);
    } catch (err) {
      // Nepovedené číslo nepřepisuje to, co už v repu je (poslední dobrá verze zůstává).
      vysledek.chyby.push(`${slug}: ${err.message}`);
    }
  }
  return vysledek;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const force = process.argv.includes('--force');
  fetchMzdMonitoring({ force }).then(v => {
    console.log(`Týdenní monitoring MZd: ${v.nove.length} nových/změněných, ${v.beze_zmeny.length} beze změny`);
    for (const s of v.nove) console.log(`  + ${s}`);
    for (const e of v.chyby) console.error(`  ! ${e}`);
    if (v.chyby.length && !v.nove.length && !v.beze_zmeny.length) process.exit(1);
  }).catch(err => { console.error(err); process.exit(1); });
}
