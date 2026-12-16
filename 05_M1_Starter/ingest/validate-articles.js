// Validace publikační hygieny článků (clanek-*.html).
// Spouštěj v CI před deployem: node ingest/validate-articles.js
//
// Co kontroluje:
//   1. Konzistence articles.json ↔ HTML soubory (existence, datum, slug)
//   2. Detekce redakčních / draft / status bannerů, které se neměly dostat
//      do publikovaného článku. Pravidlo: jakýkoli <p>, <aside>, <div>
//      v <header class="article-header"> obsahující frází jako
//      "Status:", "draft", "review-pending", "pracovní", "auditní revizi",
//      "audit-status" → fail.
//   3. Článek s audit-status=draft/flagged/draft-flagged MUSÍ mít
//      published: false v articles.json.
//   4. Interní procesní poznámky ve VIDITELNÉM textu kdekoli v <main>
//      (nejen v hlavičce) — viz INTERNAL_PROCESS_MARKERS. U publikovaného
//      článku fail, u draftu warning.
//   5. Publikovaný článek nesmí mít <meta name="robots" content="noindex …">
//      — draftový noindex ho vyřadí ze sitemapy i z vyhledávačů.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const REDACTION_PATTERNS = [
  /Status:\s*(pracovní|draft|review[\s-]pending|flagged)/i,
  /pracovn[íi]\s+draft/i,
  /auditn[ií]\s+revizi/i,
  /TODO[:\s]/,
  /XXX[:\s]/,
  /FIXME[:\s]/,
  // Generic banner shapes (background warning + Status: …)
  /background:\s*#fff7e6[^>]*>\s*<strong>\s*Status:/i,
];

const NON_PUBLISHABLE_STATUSES = new Set(['draft', 'flagged', 'draft-flagged']);

// Obsah <meta name="…"> nezávisle na pořadí a počtu atributů. Naivní
// „name hned za ním content" regex vrací null u zápisu, který prohlížeč
// respektuje (<meta content="noindex, follow" name="robots">, nebo cokoli
// vloženého mezi oba atributy) — kontrola by pak tiše prošla nad stránkou,
// která je fakticky noindex.
function metaContent(html, name) {
  const wanted = name.toLowerCase();
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = {};
    for (const m of tag.matchAll(/([a-zA-Z_:][-\w:.]*)\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/g)) {
      attrs[m[1].toLowerCase()] = m[2].replace(/^["']|["']$/g, '');
    }
    if ((attrs.name ?? '').trim().toLowerCase() === wanted) return attrs.content ?? null;
  }
  return null;
}

function extractMeta(html) {
  return metaContent(html, 'article:audit-status');
}

export function extractRobots(html) {
  return metaContent(html, 'robots');
}

function extractHeaderBlock(html) {
  // Najdi <header class="article-header"> … </header>
  const m = /<header\s+class=["']article-header["'][^>]*>([\s\S]*?)<\/header>/i.exec(html);
  return m ? m[1] : null;
}

function findRedactionBanners(html) {
  const header = extractHeaderBlock(html) || html.slice(0, 8000);
  const hits = [];
  for (const re of REDACTION_PATTERNS) {
    const m = re.exec(header);
    if (m) hits.push({ pattern: re.source, snippet: m[0].slice(0, 120) });
  }
  return hits;
}

/**
 * Detekuje <aside class="article-review-banner"> kdekoli v <main>.
 * Tento banner je interní redakční / procesní poznámka (status revize,
 * „vytvořeno daily routine", „čeká na ruční schválení") a NEPATŘÍ do
 * publikovaného článku. V draftu je tolerován (draft je v UI skrytý).
 */
function findReviewBanner(html) {
  const m = /<aside\s+class=["']article-review-banner["'][\s\S]*?<\/aside>/i.exec(html);
  if (!m) return null;
  return m[0].replace(/\s+/g, ' ').slice(0, 140);
}

/**
 * Interní procesní žargon ve VIDITELNÉ vrstvě článku — nezávisle na tom, jakou
 * třídu jeho obal nese (issue #847: blok „Pozn. k revizi" unikl do čtenářské
 * vrstvy v <aside class="article-audit-note">, kterou detektor bannerů neznal).
 * Fráze jsou volené tak, aby šlo o redakční proces, ne o téma článku — proto
 * ne samotné „draft" či „audit" (článek smí psát o návrhu zákona i o auditu NKÚ).
 * HTML komentáře se odstraňují: `audit:` blok v hlavičce je správné místo,
 * kam tyhle poznámky patří.
 */
const INTERNAL_PROCESS_MARKERS = [
  /Republikace\s+teprve\s+po/i,
  /(?:Status|status)\s+(?:článku\s+)?(?:je\s+|ponechán\s*(?:jako)?\s*)?[:\s]\s*(?:review-pending|draft|partial|flagged)/,
  /\b(?:podléhá|čeká\s+na)\s+ručním?u?\s+schválení/i,
  /vytvořeno\s+daily\s+routine/i,
  /\baudit-status\b/i,
  /\breview-pending\b/i,
  /\bdraft-flagged\b/i,
  /\b(?:TODO|FIXME|XXX):/,
  // 2026-08-20: předpublikační formulace, které dosavadní vzory míjely.
  // Dávka 24 zadržených článků nesla věty typu „Článek je rozpracovaný draft —
  // před publikací ověřit …" přímo v .article-sources-disclaimer, tedy v TĚLE
  // článku. Kontrola bannerů kouká jen do <header class="article-header">,
  // takže je nezachytila, a chyběl i vzor pro „rozpracovaný" (existující
  // /pracovn[íi]\s+draft/ sedí na „pracovní draft", ne na „rozpracovaný draft").
  // Vzory níž jsou schválně sebereferenční — mluví o TOMTO textu a jeho vydání,
  // takže neplácnou článek, který píše o cizím draftu zákona nebo o auditu NKÚ.
  /(?:článek|text)\s+je\s+(?:rozpracovan\w+|pracovní)\s+draft/i,
  // Kmeny, ne celé tvary — enumerace tvarů minula budoucí trpný rod
  // („před publikací SE OVĚŘÍ", nalezeno review v PR #1021 ve dvou už
  // publikovaných článcích). Kmen pokryje ověřit/ověřte/ověří/ověřuje,
  // doplnit/doplní, dohledat/dohledá i budoucí a zvratné varianty.
  /před\s+publikací\s+(?:se\s+)?(?:ověř|prověř|dohled|dopln|doplň|vyžád|nahra|zváž|aktualiz|budou)/i,
  /je\s+bod(?:em)?\s+před\s+publikací/i,
  /čeká\s+na\s+redakční\s+(?:ověřen|schválen|revi|kontrol)/i,
  /v\s+tomto\s+draftu/i,
  /tento\s+draft\s+(?:\w+\s+){0,2}uvádí/i,
];

export function findInternalProcessNotes(html) {
  const visible = html.replace(/<!--[\s\S]*?-->/g, ' ');
  const body = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(visible)?.[1] ?? visible;
  const text = body.replace(/<[^>]+>/g, ' ');
  const hits = [];
  for (const re of INTERNAL_PROCESS_MARKERS) {
    const m = re.exec(text);
    if (m) {
      const at = Math.max(0, m.index - 40);
      hits.push({
        pattern: re.source,
        snippet: text.slice(at, m.index + 90).replace(/\s+/g, ' ').trim(),
      });
    }
  }
  return hits;
}

// Neuzavřený HTML komentář spolkne zbytek dokumentu: prohlížeč vykreslí
// prázdnou stránku, a přitom žádný jiný check neselže (meta i <header> v textu
// souboru pořád jsou). Takhle zmizel publikovaný clanek-pyll.html — blok
// „audit:" před <body> neměl „-->". Vrací pozici prvního „<!--" bez konce, nebo null.
export function findUnterminatedComment(html) {
  // <script> a <style> jsou raw-text elementy, „<!--" v nich komentář neotevírá.
  const blank = (m) => ' '.repeat(m.length);
  const src = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, blank)
    .replace(/<style\b[\s\S]*?<\/style>/gi, blank);
  let i = 0;
  for (;;) {
    const open = src.indexOf('<!--', i);
    if (open === -1) return null;
    const close = src.indexOf('-->', open + 4);
    if (close === -1) {
      return { line: src.slice(0, open).split('\n').length };
    }
    i = close + 3;
  }
}

function validate() {
  const articlesFile = path.join(ROOT, 'data', 'articles.json');
  if (!fs.existsSync(articlesFile)) {
    console.error('FAIL: data/articles.json not found');
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(articlesFile, 'utf8'));
  const articles = data.articles ?? [];

  // Rubriky (páteř sekce Články) — každý publikovaný článek musí mít platné `rubric`.
  const rubricsFile = path.join(ROOT, 'data', 'rubrics.json');
  let validRubrics = null;
  if (fs.existsSync(rubricsFile)) {
    validRubrics = new Set(JSON.parse(fs.readFileSync(rubricsFile, 'utf8')).rubrics.map(r => r.id));
  }

  // Tagy — řízený slovník (data/tags.json). Volný text mimo slovník → fail
  // u publikovaného článku (drift taxonomie), warning u draftu.
  const tagsFile = path.join(ROOT, 'data', 'tags.json');
  let validTags = null;
  let tagAliases = {};
  if (fs.existsSync(tagsFile)) {
    const tagsData = JSON.parse(fs.readFileSync(tagsFile, 'utf8'));
    validTags = new Set(tagsData.tags.map(t => t.label));
    tagAliases = tagsData.aliases ?? {};
  }

  // Druh textu — uzavřený enum (normalizuje scripts/normalize-article-metadata.js).
  const VALID_KINDS = new Set(['article', 'analysis', 'explainer', 'manifest']);

  const errors = [];
  const warnings = [];

  // Redakční pořadové číslo musí být unikátní.
  //
  // Historicky ho nastavoval každý draft už při vzniku jako `max+1`. Dva PR
  // připravené tutéž noc si sáhly pro stejné číslo, druhý spadl do konfliktu
  // a při jeho řešení stylem „vezmi obojí" vznikla dvojice se shodným číslem —
  // takhle jich v korpusu bylo 18, aniž by na to cokoli upozornilo. Číslo teď
  // přiděluje až publikační cron (assignPublicationNumber), kde je publikace
  // sériová; tenhle test hlídá, že se ruční přidělování nevrátí zadními vrátky.
  const byNumber = new Map();
  for (const a of articles) {
    if (a.number == null || a.number === '') continue;
    const key = String(a.number);
    if (!byNumber.has(key)) byNumber.set(key, []);
    byNumber.get(key).push(a.slug ?? a.id ?? '?');
  }
  for (const [num, slugs] of byNumber) {
    if (slugs.length > 1) {
      errors.push(`number #${num} použit ${slugs.length}×: ${slugs.join(', ')} — číslo přiděluje až publikace, v draftu ho nenastavuj`);
    }
  }

  for (const a of articles) {
    if (!a.slug) {
      errors.push(`${a.id || '?'}: missing slug`);
      continue;
    }

    // Publikovaný článek číslo mít musí (přidělí ho cron při vydání) — bez něj
    // by vypadl z řazení podle `number` na homepage i v hubu. Draft ho mít
    // nemusí a nemá; to je celý smysl přesunu přidělování na publikaci.
    if (a.published !== false && (a.number == null || a.number === '')) {
      errors.push(`${a.id} (${a.slug}): publikovaný článek nemá "number" — cron ho měl přidělit při publikaci`);
    }

    // Kontrola rubriky (jen pro publikované — drafty smí rubric doplnit později)
    if (validRubrics) {
      if (!a.rubric) {
        if (a.published !== false) {
          errors.push(`${a.id} (${a.slug}): chybí pole "rubric" (publikovaný článek musí mít rubriku)`);
        } else {
          warnings.push(`${a.id}: draft bez rubriky (doplň před publikací)`);
        }
      } else if (!validRubrics.has(a.rubric)) {
        errors.push(`${a.id} (${a.slug}): rubric="${a.rubric}" není v data/rubrics.json`);
      }
    }
    // Tag (řízený slovník) — publikovaný článek: fail; draft: warning.
    if (validTags) {
      if (!a.tag) {
        if (a.published !== false) errors.push(`${a.id} (${a.slug}): chybí pole "tag"`);
        else warnings.push(`${a.id}: draft bez tagu (doplň před publikací)`);
      } else if (!validTags.has(a.tag)) {
        const hint = tagAliases[a.tag] ? ` (alias → "${tagAliases[a.tag]}", spusť scripts/normalize-article-metadata.js)` : ' (doplň do data/tags.json, nebo použij existující label)';
        if (a.published !== false) errors.push(`${a.id} (${a.slug}): tag="${a.tag}" není v data/tags.json${hint}`);
        else warnings.push(`${a.id}: draft s tagem mimo slovník: "${a.tag}"${hint}`);
      }
    }

    // Kind (enum) — publikovaný: fail; draft: warning.
    if (!a.kind || !VALID_KINDS.has(a.kind)) {
      const msg = `kind="${a.kind ?? '(chybí)'}" — povolené: ${[...VALID_KINDS].join(', ')}`;
      if (a.published !== false) errors.push(`${a.id} (${a.slug}): ${msg}`);
      else warnings.push(`${a.id}: draft — ${msg}`);
    }

    // Vazba na datový kontrakt — články bez linked_indicators jsou v korpusu
    // sirotci (nefunguje related-by-indicators ani zpětné odkazy z indikátorů).
    // Zatím warning (legacy články), nový obsah má vazbu mít vždy.
    if (!Array.isArray(a.linked_indicators) || a.linked_indicators.length === 0) {
      warnings.push(`${a.id}: bez linked_indicators (článek je mimo sémantickou síť — dopln vazbu na indikátory)`);
    }

    const file = path.join(ROOT, a.slug);
    if (!fs.existsSync(file)) {
      errors.push(`${a.id}: HTML file ${a.slug} not found`);
      continue;
    }
    const html = fs.readFileSync(file, 'utf8');

    const openComment = findUnterminatedComment(html);
    if (openComment) {
      errors.push(`${a.id} (${a.slug}): neuzavřený HTML komentář od řádku ${openComment.line} — chybí "-->", zbytek stránky se nevykreslí`);
    }

    // Konzistence audit-status ↔ published
    const auditStatus = extractMeta(html);
    if (auditStatus && NON_PUBLISHABLE_STATUSES.has(auditStatus)) {
      if (a.published !== false) {
        errors.push(`${a.id}: audit-status="${auditStatus}" v HTML, ale published !== false v articles.json (musí být false)`);
      }
    }

    // Publikovaný článek nesmí zůstat na draftovém `robots: noindex` — jinak
    // vypadne ze sitemapy i z vyhledávačů, ačkoli na webu normálně visí.
    // Publikace (scripts/publish-scheduled.js → applyPublishToHtml) robots
    // srovnává na `index, follow`; články vydané mimo tuhle cestu tam ale
    // noindex nechávaly (v korpusu jich takhle bylo 7, než to hlídal validátor).
    const robots = extractRobots(html);
    if (robots && /noindex/i.test(robots) && a.published !== false) {
      errors.push(`${a.id} (${a.slug}): publikovaný článek má robots="${robots}" — musí být "index, follow" (noindex ho vyřadí ze sitemapy i z vyhledávačů)`);
    }

    // Nepublikovaný draft je dosažitelný přes URL, takže musí nést
    // `noindex, nofollow` — jinak se do vyhledávačů dostane dřív než článek.
    // Při publikaci ho applyPublishToHtml přepne na `index, follow`.
    if (a.published === false && !(robots && /noindex/i.test(robots) && /nofollow/i.test(robots))) {
      errors.push(`${a.id} (${a.slug}): nepublikovaný draft má robots="${robots ?? 'chybí'}" — musí být "noindex, nofollow"`);
    }

    // Detekce redakčních bannerů v publikovaných článcích
    const banners = findRedactionBanners(html);
    if (banners.length && a.published !== false) {
      for (const b of banners) {
        errors.push(`${a.id} (${a.slug}): redakční banner ponechán v publikovaném článku: /${b.pattern}/ — "${b.snippet}"`);
      }
    } else if (banners.length) {
      // Draft → jen varování, draft se nepublikuje (filter v UI)
      warnings.push(`${a.id}: ${banners.length} redakčních markerů v draftu (OK pokud zůstane published:false)`);
    }

    // <aside class="article-review-banner"> — interní procesní poznámka,
    // nepatří do publikovaného článku (v draftu tolerováno).
    const reviewBanner = findReviewBanner(html);
    if (reviewBanner && a.published !== false) {
      errors.push(`${a.id} (${a.slug}): <aside class="article-review-banner"> v publikovaném článku — interní redakční poznámka, odstraň před publikací: "${reviewBanner}"`);
    } else if (reviewBanner) {
      warnings.push(`${a.id}: article-review-banner v draftu (musí být odstraněn před publikací)`);
    }

    // Interní procesní žargon ve viditelné vrstvě — nezávisle na obalu (#847).
    const internalNotes = findInternalProcessNotes(html);
    if (internalNotes.length && a.published !== false) {
      for (const n of internalNotes) {
        errors.push(`${a.id} (${a.slug}): interní redakční poznámka ve viditelném textu (/${n.pattern}/) — patří do HTML komentáře "audit:", ne do článku: "${n.snippet}"`);
      }
    } else if (internalNotes.length) {
      warnings.push(`${a.id}: ${internalNotes.length} interních procesních markerů ve viditelném textu draftu (odstraň před publikací)`);
    }
  }

  // Referenční integrita sérií: každý slug v data/series.json musí existovat
  // v articles.json (série je jediný zdroj pravdy o členství — mrtvý slug by
  // v navigaci sérií vyrobil trvalé „připravujeme").
  const seriesFile = path.join(ROOT, 'data', 'series.json');
  if (fs.existsSync(seriesFile)) {
    const bySlug = new Set(articles.map(a => a.slug));
    const seriesData = JSON.parse(fs.readFileSync(seriesFile, 'utf8'));
    for (const s of seriesData.series ?? []) {
      if (!s.id || !s.title || !Array.isArray(s.parts)) {
        errors.push(`series "${s.id ?? '?'}": chybí id/title/parts`);
        continue;
      }
      for (const d of s.parts) {
        if (!bySlug.has(d.slug)) {
          errors.push(`series "${s.id}" díl ${d.n}: slug "${d.slug}" není v articles.json`);
        }
      }
      const nums = s.parts.map(d => d.n);
      const expected = Array.from({ length: s.parts.length }, (_, i) => i + 1);
      if (JSON.stringify(nums) !== JSON.stringify(expected)) {
        errors.push(`series "${s.id}": číslování dílů není souvislé 1..${s.parts.length} (${nums.join(',')})`);
      }
    }
  }

  console.log(`Articles validated: ${articles.length}`);
  if (warnings.length) {
    console.log(`Warnings: ${warnings.length}`);
    for (const w of warnings) console.log('  ⚠ ' + w);
  }
  if (errors.length) {
    console.error(`\nFAIL: ${errors.length} error(s):`);
    for (const e of errors) console.error('  ✗ ' + e);
    process.exit(1);
  }
  console.log('\nOK: všechny články prošly publikační hygienou.');
}

// validate() jen při přímém spuštění — aby import z testů (kvůli
// findInternalProcessNotes) nespouštěl celou validaci a neshodil proces.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  validate();
}
