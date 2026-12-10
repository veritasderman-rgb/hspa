// Týdenní monitoring zdravotních hrozeb (MZd ČR) → strukturovaný přepis.
//
// CO: Operační centrum pro mimořádné události ve veřejném zdraví MZd vydává od
// září 2026 bulletin „Týdenní monitoring zdravotních hrozeb“ (kategorie
// „Monitoring hrozeb pro veřejné zdraví“ na mzd.gov.cz, WordPress kategorie 863).
// Článek na webu nese jen seznam témat; celý obsah je v PDF v příloze.
//
// JAK: seznam článků i přiložených PDF bere z veřejného WordPress REST API
// (posts?categories=863, media?parent=<id>), PDF stáhne do ingest/cache,
// převede `pdftohtml -xml` (poppler-utils) a z polohy, písma a odkazů
// jednotlivých kousků textu složí nadpisy, odstavce a tabulky. Výstup je jeden JSON na číslo v data/zpravy-mzd/.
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
//
// Vstupem je `pdftohtml -xml`: každý kousek textu má polohu, výšku, písmo (velikost,
// tučnost) a případný odkaz. Z toho se skládají řádky → bloky → pásy (bloky vedle
// sebe) → tabulky, nadpisy a odstavce.

const RE_FONT = /<fontspec id="(\d+)" size="(-?\d+)" family="([^"]*)" color="([^"]*)"\/>/g;
const RE_PAGE = /<page number="(\d+)"[^>]*height="(\d+)" width="(\d+)"[^>]*>([\s\S]*?)<\/page>/g;
const RE_TEXT = /<text top="(-?\d+)" left="(-?\d+)" width="(-?\d+)" height="(-?\d+)" font="(\d+)">([\s\S]*?)<\/text>/g;

/** Odkaz z PDF bez sledovacích parametrů (utm_*, osiřelé „?utm“). */
export function cistyOdkaz(url) {
  let u = decodeEntities(url).trim();
  u = u.replace(/([?&])utm[^&#]*(&|$)/g, (m, a, b) => (b === '&' ? a : '')).replace(/[?&]$/, '');
  return u;
}

/** Rozparsuje výstup `pdftohtml -xml` na stránky s kousky textu. */
export function parseXml(xml) {
  const fonts = {};
  for (const m of xml.matchAll(RE_FONT)) fonts[m[1]] = { size: Number(m[2]), bold: /bold/i.test(m[3]), color: m[4].toLowerCase() };
  const pages = [];
  for (const pm of xml.matchAll(RE_PAGE)) {
    const page = { n: Number(pm[1]), h: Number(pm[2]), w: Number(pm[3]), frags: [] };
    for (const t of pm[4].matchAll(RE_TEXT)) {
      const inner = t[6];
      const text = decodeEntities(inner.replace(/<[^>]+>/g, ''));
      if (!text.trim()) continue;
      const f = fonts[t[5]] ?? { size: Number(t[4]), bold: false };
      const links = [...inner.matchAll(/<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)]
        .map(m => ({ url: cistyOdkaz(m[1]), text: decodeEntities(m[2].replace(/<[^>]+>/g, '')) }));
      page.frags.push({
        top: Number(t[1]), left: Number(t[2]), w: Number(t[3]), h: Number(t[4]),
        size: f.size, bold: f.bold || /^\s*<b>[\s\S]*<\/b>\s*$/.test(inner), text,
        ...(links.length ? { links } : {}),
      });
    }
    pages.push(page);
  }
  return pages;
}

// Záhlaví a zápatí, které se opakuje na každé stránce, a čísla témat v kolečku.
const RE_ZAHLAVI = [
  /^TÝDENNÍ BULLETIN$/i,
  /^\d{1,2}\.\s*(?:[-–]\s*\d{1,2}\.\s*)?TÝDEN$/i,
  /^OPERAČNÍ CENTRUM PRO MIMOŘÁDNÉ UDÁLOSTI VE VEŘEJNÉM ZDRAVÍ$/i,
  /^0\d$/,
  /^[│|•·]$/,
];

const mode = (xs, w) => {
  const c = new Map();
  xs.forEach((x, i) => c.set(x, (c.get(x) ?? 0) + (w?.[i] ?? 1)));
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
};

const isUpper = (s) => {
  const letters = s.replace(/[^A-Za-zÀ-ž]/g, '');
  return letters.length >= 4 && letters === letters.toUpperCase();
};

/** „H L A V N Í   T É M A“ → „HLAVNÍ TÉMA“ (prostrkaný text). */
export function sraz(s) {
  const t = s.trim();
  if (!/^(?:\S {1,4}){3,}\S$/.test(t)) return t;
  return t.split(/ {2,}/).map(w => w.replace(/ /g, '')).join(' ');
}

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

/** Kousky textu jedné stránky → řádky (kousky na stejné lince těsně vedle sebe). */
function radky(frags) {
  const fr = [...frags].sort((a, b) => a.top - b.top || a.left - b.left);
  const rows = [];
  for (const f of fr) {
    const r = rows.find(x => Math.abs(x.top - f.top) <= Math.max(3, 0.3 * Math.min(x.h, f.h)) );
    if (r) r.items.push(f); else rows.push({ top: f.top, h: f.h, items: [f] });
  }
  const segs = [];
  for (const r of rows) {
    r.items.sort((a, b) => a.left - b.left);
    let cur = null;
    for (const f of r.items) {
      if (cur && f.left - cur.right <= Math.max(10, 0.9 * f.h)) {
        cur.parts.push(f); cur.right = Math.max(cur.right, f.left + f.w);
      } else { cur = { parts: [f], left: f.left, right: f.left + f.w }; segs.push(cur); }
    }
  }
  return segs.map(sg => {
    // Mezera mezi kousky, když je mezi nimi na stránce místo (pdftohtml ji často dává jako zvláštní kousek).
    let text = '';
    let prevRight = null;
    for (const f of sg.parts) {
      if (text && prevRight != null && f.left - prevRight >= 2 && !/\s$/.test(text) && !/^\s/.test(f.text)) text += ' ';
      text += f.text;
      prevRight = f.left + f.w;
    }
    const lettered = sg.parts.filter(f => /[A-Za-zÀ-ž0-9]/.test(f.text));
    let lead = '';
    for (const f of sg.parts) { if (f.bold || !f.text.trim()) lead += f.text; else break; }
    const odkazy = [];
    for (const f of sg.parts) {
      for (const l of f.links ?? []) {
        const last = odkazy[odkazy.length - 1];
        if (last && last.url === l.url) last.text += l.text; else odkazy.push({ text: l.text, url: l.url });
      }
    }
    return {
      top: Math.min(...sg.parts.map(f => f.top)), h: Math.max(...sg.parts.map(f => f.h)),
      left: sg.left, right: sg.right,
      size: mode(lettered.map(f => f.size), lettered.map(f => f.text.length)) || sg.parts[0].size,
      text: sraz(text).replace(/\s+/g, ' ').trim(),
      bold: lettered.length > 0 && lettered.every(f => f.bold),
      lead: sraz(lead).replace(/\s+/g, ' ').trim(),
      odkazy,
    };
  }).filter(sg => sg.text && !RE_ZAHLAVI.some(re => re.test(sg.text)));
}

/** Řádky → bloky (řádky pod sebou stejným písmem ve stejném sloupci). */
function bloky(segs) {
  const out = [];
  for (const sg of [...segs].sort((a, b) => a.top - b.top || a.left - b.left)) {
    let best = null;
    for (const b of out) {
      const l = b.lines[b.lines.length - 1];
      const pitch = sg.top - l.top;
      if (pitch < 0.5 * l.h || pitch > 1.65 * Math.max(l.h, sg.h)) continue;
      if (Math.abs(l.size - sg.size) > 1) continue;
      const over = Math.min(b.x1, sg.right) - Math.max(b.x0, sg.left);
      if (over < 0.3 * Math.min(b.x1 - b.x0, sg.right - sg.left)) continue;
      // Stejný levý okraj (odstavec), nebo stejný střed (vycentrovaný nadpis přes dva řádky).
      if (Math.abs(l.left - sg.left) > 14 && Math.abs((l.left + l.right) / 2 - (sg.left + sg.right) / 2) > 14) continue;
      if (!best || Math.abs(b.x0 - sg.left) < Math.abs(best.x0 - sg.left)) best = b;
    }
    if (best) {
      best.lines.push(sg); best.x0 = Math.min(best.x0, sg.left); best.x1 = Math.max(best.x1, sg.right); best.y1 = sg.top + sg.h;
    } else out.push({ lines: [sg], x0: sg.left, x1: sg.right, y0: sg.top, y1: sg.top + sg.h });
  }
  return out.map(b => {
    const text = joinLines(b.lines.map(l => l.text));
    // Úvodní tučný běh: celé tučné řádky shora + tučný začátek dalšího řádku.
    const leadLines = [];
    for (const l of b.lines) {
      if (l.bold) { leadLines.push(l.text); continue; }
      if (l.lead) leadLines.push(l.lead);
      break;
    }
    return {
      x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, text,
      size: mode(b.lines.map(l => l.size), b.lines.map(l => l.text.length)),
      bold: b.lines.every(l => l.bold),
      lead: joinLines(leadLines),
      odkazy: b.lines.flatMap(l => l.odkazy),
    };
  }).filter(b => b.text);
}

function odkazyBloku(b) {
  const m = new Map();
  for (const o of b.odkazy ?? []) {
    const t = (m.get(o.url) ?? '') + o.text;
    m.set(o.url, t);
  }
  return [...m.entries()].map(([url, text]) => ({ url, text: text.replace(/\s+/g, ' ').replace(/^[\s:–-]+|[\s:–-]+$/g, '').trim() }));
}

/** Jeden textový blok → položky přepisu (nadpis, odstavec, případně nadpis + odstavec). */
function klasifikuj(b, telo) {
  const x = b.text;
  const od = odkazyBloku(b);
  const s = (t, text) => ({ t, x: text, ...(od.length ? { odkazy: od } : {}) });
  const slova = (x.match(/[A-Za-zÀ-ž]/g) ?? []).length >= 4;
  if (isUpper(x) && x.length < 30 && !/[\d–]/.test(x) && b.size <= telo) return [s('kicker', x)];
  if (slova && b.size >= telo * 1.6 && x.length < 160) return [s('h2', x)];
  if (slova && b.bold && x.length < 150 && (b.size >= telo * 1.12 || isUpper(x))) return [s('h3', x)];
  if (slova && b.bold && x.length < 150) return [s('h4', x)];
  if (slova && b.size >= telo * 1.25 && x.length < 80) return [s('h3', x)];
  if (isUpper(x) && x.length < 60) return [s('kicker', x)];
  if (b.lead && b.lead.length >= 4 && b.lead.length < 150 && x.startsWith(b.lead) && x.length > b.lead.length + 20) {
    return [{ t: 'h4', x: b.lead.replace(/[:\s]+$/, '') }, s('p', x.slice(b.lead.length).replace(/^[\s:–-]+/, ''))];
  }
  return [s('p', x)];
}

const disjoint = (cells) => cells.every((a, i) => cells.every((c, j) => i === j || a.x1 <= c.x0 + 2 || c.x1 <= a.x0 + 2));

/** Bloky jedné stránky → položky v pořadí čtení, s tabulkami a řádky čísel. */
function poskladej(bl, telo) {
  const sorted = [...bl].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const bands = [];
  for (const b of sorted) {
    const band = bands[bands.length - 1];
    if (band && b.y0 < band.y1 - 2) { band.cells.push(b); band.y1 = Math.max(band.y1, b.y1); }
    else bands.push({ cells: [b], y1: b.y1 });
  }
  for (const band of bands) band.cells.sort((a, b) => a.x0 - b.x0);
  const jeRadek = (band) => band.cells.length >= 2 && band.cells.length <= 8 && disjoint(band.cells);
  const out = [];
  for (let i = 0; i < bands.length; i++) {
    const band = bands[i];
    if (band.cells.length === 1) { out.push(...klasifikuj(band.cells[0], telo)); continue; }
    // Tabulka: aspoň tři pásy pod sebou, každý z buněk vedle sebe, první s krátkými záhlavími.
    if (jeRadek(band) && band.cells.every(c => c.text.length < 50) && !/^\d/.test(band.cells[0].text) && !band.cells.every(c => /^\d/.test(c.text))) {
      let j = i;
      while (j + 1 < bands.length && jeRadek(bands[j + 1]) && bands[j + 1].cells.length <= band.cells.length) j++;
      if (j - i >= 2) {
        const cols = band.cells;
        const radek = (bd) => {
          const r = cols.map(() => []);
          for (const c of bd.cells) {
            let best = 0; let bestV = -Infinity;
            cols.forEach((h, k) => {
              const over = Math.min(h.x1 + 25, c.x1) - Math.max(h.x0 - 25, c.x0);
              const v = over > 0 ? over : -Math.abs((h.x0 + h.x1) / 2 - (c.x0 + c.x1) / 2);
              if (v > bestV) { bestV = v; best = k; }
            });
            r[best].push(c.text);
          }
          return r.map(c => c.join(' '));
        };
        const od = bands.slice(i, j + 1).flatMap(bd => bd.cells.flatMap(odkazyBloku));
        out.push({ t: 'table', hlavicka: cols.map(c => c.text), radky: bands.slice(i + 1, j + 1).map(radek), ...(od.length ? { odkazy: od } : {}) });
        i = j;
        continue;
      }
    }
    // Řádek čísel s popisky: vedle sebe („12 366 │ potvrzených případů“), nebo čísla
    // nahoře a popisky v dalším pásu pod nimi.
    const jeCislo = (t) => /^[\d\s.,%*]+$/.test(t);
    if (disjoint(band.cells) && band.cells.every(c => c.text.length < 60) && band.cells.some(c => jeCislo(c.text))) {
      let polozky = null;
      const dalsi = bands[i + 1];
      if (band.cells.every(c => jeCislo(c.text)) && dalsi && dalsi.cells.length === band.cells.length
        && dalsi.cells.every(c => !jeCislo(c.text) && c.text.length < 60)) {
        polozky = band.cells.map((c, k) => ({ cislo: c.text, popis: dalsi.cells[k].text }));
        i++;
      } else {
        const p = [];
        let ok = true;
        for (const c of band.cells) {
          if (jeCislo(c.text)) p.push({ cislo: c.text, popis: null });
          else if (p.length && p[p.length - 1].popis == null) p[p.length - 1].popis = c.text;
          else ok = false;
        }
        if (ok && p.length && p.every(k => k.popis)) polozky = p;
      }
      if (polozky) out.push({ t: 'kpi', x: polozky.map(k => `${k.cislo} ${k.popis}`).join(' · '), polozky });
      else out.push({ t: 'p', x: band.cells.map(c => c.text).join(' · ') });
      continue;
    }
    // Jinak sloupce vedle sebe: nejdřív celý levý, pak pravý.
    const cols = [];
    for (const c of band.cells) {
      const col = cols.find(k => Math.min(k.x1, c.x1) - Math.max(k.x0, c.x0) > 0);
      if (col) { col.cells.push(c); col.x0 = Math.min(col.x0, c.x0); col.x1 = Math.max(col.x1, c.x1); }
      else cols.push({ cells: [c], x0: c.x0, x1: c.x1 });
    }
    cols.sort((a, b) => a.x0 - b.x0);
    for (const col of cols) for (const c of col.cells.sort((a, b) => a.y0 - b.y0)) out.push(...klasifikuj(c, telo));
  }
  return out;
}

/**
 * Stránky z parseXml → přepis [{ strana, bloky }]. Položky: h2 | h3 | h4 | p | kicker | kpi
 * ({ t, x, odkazy? }) a table ({ t, hlavicka, radky }).
 */
export function toPrepis(pages) {
  const segsPerPage = pages.map(p => radky(p.frags));
  const all = segsPerPage.flat();
  const telo = mode(all.filter(sg => sg.text.length > 40).map(sg => sg.size), all.filter(sg => sg.text.length > 40).map(sg => sg.text.length)) || 12;
  const prepis = pages.map((p, i) => ({ strana: i + 1, bloky: poskladej(bloky(segsPerPage[i]), telo) }));
  // Sousední stejné položky (opakovaný popisek) a odstavec přetékající na další stranu.
  for (const pg of prepis) pg.bloky = pg.bloky.filter((b, k, arr) => !(k > 0 && b.x && arr[k - 1].x === b.x));
  for (let i = 0; i + 1 < prepis.length; i++) {
    const a = prepis[i].bloky[prepis[i].bloky.length - 1];
    const b = prepis[i + 1].bloky[0];
    if (a?.t === 'p' && b?.t === 'p' && !/[.!?:…]$/.test(a.x) && /^[a-záčďéěíňóřšťúůýž(„0-9A-ZÁ-Ž]/.test(b.x) && (/-$/.test(a.x) || /^[a-záčďéěíňóřšťúůýž]/.test(b.x))) {
      a.x = joinLines([a.x, b.x]);
      if (b.odkazy) a.odkazy = [...(a.odkazy ?? []), ...b.odkazy];
      prepis[i + 1].bloky.shift();
    }
  }
  return prepis;
}

/** „9. LISTOPADU AŽ 29. LISTOPADU 2026“ z první stránky → „9. listopadu až 29. listopadu 2026“. */
export function parseObdobi(prepis) {
  const text = (prepis[0]?.bloky ?? []).map(b => b.x ?? '').join(' \n ');
  const m = text.match(/(\d{1,2}\.\s*[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]+(?:\s+\d{4})?\s+(?:AŽ|DO|[-–])\s+\d{1,2}\.\s*[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]+\s+\d{4})/);
  return m ? m[1].toLowerCase().replace(/\s+/g, ' ') : null;
}

export function pdfNaPrepis(pdfPath) {
  const xml = execFileSync('pdftohtml', ['-xml', '-i', '-q', '-stdout', pdfPath], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return toPrepis(parseXml(xml));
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

/**
 * Znovu převede už stažená čísla z PDF v cache (bez sítě). Hodí se po úpravě převodníku:
 * metadata z webu MZd zůstanou, přepíše se jen přepis, počet stran a období.
 */
export function prepsatZCache({ outDir = OUT_DIR, cacheDir = CACHE_DIR } = {}) {
  const v = { prepsano: [], chybi: [] };
  for (const f of fs.readdirSync(outDir).filter(x => x.endsWith('.json'))) {
    const file = path.join(outDir, f);
    const z = JSON.parse(fs.readFileSync(file, 'utf8'));
    const pdf = path.join(cacheDir, path.basename(new URL(z.zdroj.pdf_url).pathname));
    if (!fs.existsSync(pdf)) { v.chybi.push(z.slug); continue; }
    const sha = crypto.createHash('sha256').update(fs.readFileSync(pdf)).digest('hex');
    if (sha !== z.zdroj.pdf_sha256) { v.chybi.push(`${z.slug} (PDF v cache je jiné než to, ze kterého přepis vznikl)`); continue; }
    const prepis = pdfNaPrepis(pdf);
    z.prepis = prepis; z.stran = prepis.length; z.obdobi = parseObdobi(prepis) ?? z.obdobi;
    fs.writeFileSync(file, JSON.stringify(z, null, 1) + '\n');
    v.prepsano.push(z.slug);
  }
  return v;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]) && process.argv.includes('--z-cache')) {
  const v = prepsatZCache();
  console.log(`Týdenní monitoring MZd: z cache znovu převedeno ${v.prepsano.length} čísel`);
  for (const e of v.chybi) console.error(`  ! bez PDF v cache: ${e}`);
} else if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const force = process.argv.includes('--force');
  fetchMzdMonitoring({ force }).then(v => {
    console.log(`Týdenní monitoring MZd: ${v.nove.length} nových/změněných, ${v.beze_zmeny.length} beze změny`);
    for (const s of v.nove) console.log(`  + ${s}`);
    for (const e of v.chyby) console.error(`  ! ${e}`);
    if (v.chyby.length && !v.nove.length && !v.beze_zmeny.length) process.exit(1);
  }).catch(err => { console.error(err); process.exit(1); });
}
