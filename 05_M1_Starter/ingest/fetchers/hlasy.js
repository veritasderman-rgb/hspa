// Sběrač „Hlasy ze zdravotnictví“.
//
// Přečte data/hlasy.json → zdroje[] s režimem „auto“, u každého nejdřív ověří
// robots.txt a potom stáhne RSS/Atom kanál. Z kanálu bere JEN metadata položek
// (titulek, odkaz, datum, autor) a hledá v nich osoby ze seznamu osoby[].
// Text článků nestahuje a nic nepublikuje: výstupem je seznam KANDIDÁTŮ, ze
// kterého záznam do data/hlasy.json připraví redakce (PR třídy C).
//
// Pravidla přístupu:
//   - User-Agent ZdraveCesko-HSPA/1.0, jeden požadavek za 3 sekundy.
//   - Zdroj, jehož robots.txt zakazuje cestu kanálu pro „*“, pro nás, nebo
//     obsahuje výhradu vůči AI robotům (User-agent: AI, GPTBot, ClaudeBot…
//     s Disallow: /), se NEČTE. Takový zdroj patří do režimu „rucni“.
//   - Zdroj v režimu „rucni“ (LinkedIn, weby s výhradou) se nečte nikdy.
//   - Výjimka vydavatele (zdroj.robots.vyjimka): u jmenovitě schváleného zdroje
//     se nepoužije výhrada mířená na jmenované AI roboty (GPTBot, ClaudeBot…).
//     Pravidla pro „*“ a pro nás platí dál. Bere se jen titulek a odkaz z RSS.
//
// Spuštění: node ingest/fetchers/hlasy.js [--days 14] [--archiv] [--out soubor.json] [--markdown soubor.md]
// --archiv: u kanálů WordPressu (/feed/) projde i starší stránky ?paged=N, okno až 200 dní.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { sestavSlovnik, tagyTextu, jeRutina } from '../../src/hlasy-tagy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

export const USER_AGENT = 'ZdraveCesko-HSPA/1.0';
export const DELAY_MS = 3000;

// Skupiny robots.txt, kterými weby vyhrazují obsah proti strojovému zpracování AI.
export const AI_AGENT_TOKENS = [
  'ai', 'gptbot', 'chatgpt-user', 'oai-searchbot', 'claudebot', 'claude-web', 'anthropic-ai',
  'ccbot', 'google-extended', 'perplexitybot', 'bytespider', 'applebot-extended', 'meta-externalagent',
];

const OUR_TOKEN = 'zdravecesko-hspa';

/** Rozloží robots.txt na skupiny { agents: [...], rules: [{type, path}] }. */
export function parseRobots(txt) {
  const groups = [];
  let cur = null;
  let lastWasAgent = false;
  for (const raw of String(txt ?? '').split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else if (key === 'allow' || key === 'disallow') {
      if (cur) cur.rules.push({ type: key, path: val });
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

function ruleMatches(rulePath, urlPath) {
  if (rulePath === '') return false;
  const anchored = rulePath.endsWith('$');
  const body = anchored ? rulePath.slice(0, -1) : rulePath;
  const re = new RegExp('^' + body.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (anchored ? '$' : ''));
  return re.test(urlPath);
}

/** Smí skupina pravidel cestu? Nejdelší shoda vyhrává, při shodě délky Allow. */
function groupAllows(group, urlPath) {
  let best = null;
  for (const r of group.rules) {
    if (!ruleMatches(r.path, urlPath)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.type === 'allow')) best = r;
  }
  return !best || best.type === 'allow';
}

/**
 * Rozhodne, zda smíme cestu strojově číst.
 * @returns {{allowed: boolean, reason: string}}
 */
export function robotsAllows(robotsTxt, urlPath, { vyjimkaAI = false } = {}) {
  const groups = parseRobots(robotsTxt);
  const forAgent = token => groups.filter(g => g.agents.includes(token));

  // S výjimkou vydavatele se přeskočí jen skupiny jmenovaných AI robotů;
  // obecná pravidla („*“) a pravidla přímo pro nás platí vždy.
  for (const token of vyjimkaAI ? [] : AI_AGENT_TOKENS) {
    for (const g of forAgent(token)) {
      if (!groupAllows(g, urlPath)) return { allowed: false, reason: `robots.txt vyhrazuje obsah proti AI (User-agent: ${token})` };
    }
  }
  const own = forAgent(OUR_TOKEN);
  const general = own.length ? own : forAgent('*');
  for (const g of general) {
    if (!groupAllows(g, urlPath)) return { allowed: false, reason: 'robots.txt cestu zakazuje' };
  }
  return { allowed: true, reason: 'robots.txt čtení dovoluje' };
}

function decodeEntities(s) {
  return String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decodeEntities(m[1]) : '';
}

function toIsoDate(s) {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** Vrátí položky RSS 2.0 nebo Atom kanálu: { titulek, url, kdy, autor }. */
export function parseFeed(xml) {
  const src = String(xml ?? '');
  const items = [];
  for (const m of src.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const b = m[0];
    items.push({
      titulek: tag(b, 'title'),
      url: tag(b, 'link') || tag(b, 'guid'),
      kdy: toIsoDate(tag(b, 'pubDate') || tag(b, 'dc:date')),
      autor: tag(b, 'dc:creator') || tag(b, 'author'),
    });
  }
  for (const m of src.matchAll(/<entry[\s>][\s\S]*?<\/entry>/gi)) {
    const b = m[0];
    const href = b.match(/<link[^>]*href="([^"]+)"[^>]*\/?>/i);
    items.push({
      titulek: tag(b, 'title'),
      url: href ? decodeEntities(href[1]) : '',
      kdy: toIsoDate(tag(b, 'published') || tag(b, 'updated')),
      autor: tag(b.match(/<author[\s>][\s\S]*?<\/author>/i)?.[0] ?? '', 'name'),
    });
  }
  return items.filter(i => i.titulek && /^https?:\/\//.test(i.url));
}

function fold(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Běžná česká křestní jména (bez diakritiky). Stojí-li jiné z nich před příjmením,
// jde o jmenovce: „Jan Dušek“ není Ladislav Dušek, „Petr Kolář“ není David Kolář.
export const KRESTNI_JMENA = new Set(`
adam ales alexandr antonin bedrich bohumil bohuslav bohdan boris bretislav ctibor ctirad cyril dalibor daniel david dominik dusan eduard emil erik evzen filip frantisek hynek ignac igor ivan ivo jakub jan jaromir jaroslav jindrich jiri josef jozef kamil karel kristian kryštof kvetoslav ladislav leo leopold libor lubomir lubos ludek ludvik lukas marcel marek marian martin matej matous michal milan milos miloslav miroslav mojmir norbert oldrich ondrej oskar otakar otto patrik pavel petr premysl radek radim radko radomir radovan robert roman rostislav rudolf samuel slavomir stanislav stepan svatopluk tadeas teodor tobias tomas vaclav valdemar vavrinec viktor vilem vit vitezslav vladimir vladislav vlastimil vojtech vratislav zbynek zdenek zikmund
alena alexandra alice alzbeta andrea anezka aneta anna barbora bara blanka bozena dagmar dana daniela denisa diana dita dominika drahomira eliska ema emilie eva gabriela hana helena irena iva ivana jana jarmila jaroslava jirina jitka jindriska johana jolana jana julie kamila karolina katerina klara kristyna lada lenka libuse lucie ludmila magdalena marcela marie marketa marta martina michaela milada milena miloslava miroslava monika nada natalie nikola olga pavla pavlina petra radka renata romana ruzena sabina silvie simona sona stanislava svetlana sarka tatana tereza vendula vera veronika viktorie vladimira vlasta zdenka zdenka zuzana
`.trim().split(/\s+/));

const PADY_JMENA = ['', 'a', 'u', 'e', 'i', 'o', 'y', 'em', 'ou', 'ovi', 'ho', 'mu'];

/** Je slovo (bez diakritiky) tvarem běžného křestního jména? „Janem“, „Pavla“, „Marka“ ano. */
export function jeKrestniJmeno(slovo) {
  const w = String(slovo ?? '').toLowerCase();
  if (KRESTNI_JMENA.has(w)) return true;
  for (const n of KRESTNI_JMENA) {
    for (const kmen of new Set([n, n.replace(/[aeiouy]$/, ''), n.replace(/e([klr])$/, '$1')])) {
      if (w.length > kmen.length && w.startsWith(kmen) && PADY_JMENA.includes(w.slice(kmen.length))) return true;
    }
  }
  return false;
}

/**
 * Najde osoby ze seznamu, které položka zmiňuje. U zdroje s pevně danými
 * osobami (zdroj.osoby) se položka přiřadí jim; jinak se hledá příjmení
 * v autorovi a titulku (bez diakritiky, na hranici slova).
 */
export function matchOsoby(item, osoby, zdroj = {}) {
  return najdiOsoby(item, osoby, zdroj).ids;
}

/**
 * Jako matchOsoby, ale vrátí i osoby, jejichž příjmení v titulku stojí, ale pravidla
 * ho odmítla (jmenovec, tvar shodný s běžným slovem). Přetagování archivu podle toho
 * maže staré chybné přiřazení a nesahá na přiřazení podle autora.
 */
export function najdiOsoby(item, osoby, zdroj = {}) {
  if (Array.isArray(zdroj.osoby) && zdroj.osoby.length) return { ids: [...zdroj.osoby], odmitnute: [] };
  const strip = v => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const autor = fold(item.autor);
  const titulek = strip(item.titulek);
  const zdravotnickyZdroj = zdroj.zamereni === 'zdravotnictvi';
  const out = [];
  const odmitnute = [];
  for (const o of osoby) {
    if (!o?.jmeno) continue;
    // Autor kanálu: jen celé jméno. Příjmení samo nestačí — „Vojtěch“ je i křestní jméno.
    if (autor && autor.includes(fold(o.jmeno))) { out.push(o.id); continue; }
    const casti = strip(o.jmeno).trim().split(/\s+/);
    const prijmeni = casti.pop();
    if (prijmeni.length < 4) continue;
    // Skloňování: kmen bez koncové samohlásky + česká pádová koncovka (ne libovolné znaky: „English“ není Engel).
    // Pohyblivé e: Kubek → Kubkovi, Engel → Englem.
    const kmen = prijmeni.replace(/[aeiouy]$/, '').replace(/e([kcl])$/, 'e?$1');
    // Vlastní křestní jméno v libovolném pádě, i s pohyblivým e („Zdeňka“ od Zdeněk, „Pavla“ od Pavel).
    const krestniRe = new RegExp(`^${casti[0].replace(/[aeiouy]$/, '').replace(/e([kclr])$/, 'e?$1')}[a-z]{0,3}$`, 'i');
    // Tvary příjmení, které jsou i běžným slovem („Válka“, „Války“): jen s křestním jménem.
    const nejasne = new Set((o.nejasne_tvary ?? []).map(t => strip(t).toLowerCase()));
    const re = new RegExp(`(^|[^A-Za-z])(${kmen}(?:|a|u|e|i|o|y|em|ou|om|ho|mu|ym|eho|emu|ych|ymi|ovi|ova|ove|ovu|ovou))(?![A-Za-z])(\\s+[A-Z][a-z]+)?`, 'g');
    let zmineno = false;
    let shoda = false;
    for (const m of titulek.matchAll(re)) {
      zmineno = true;
      // Za příjmením jde další jméno s velkým písmenem („Vojtěch Dyk“, „Vojtěchem Filipem“) → je to křestní jméno někoho jiného.
      if (m[3] && (m[2].toLowerCase() === prijmeni.toLowerCase() || jeKrestniJmeno(prijmeni.toLowerCase()))) continue;
      const pred = titulek.slice(0, m.index + m[1].length).match(/([A-Za-z]+)\s+$/)?.[1];
      const sKrestnim = Boolean(pred && krestniRe.test(pred));
      // Před příjmením stojí jiné křestní jméno → jmenovec („Jan Dušek“, „Petr Kolář“).
      if (!sKrestnim && pred && /^[A-Z]/.test(pred) && jeKrestniJmeno(pred.toLowerCase())) continue;
      if (!sKrestnim) {
        // Příjmení, které je i běžné slovo („Malá“, „Síla“): jen s křestním jménem před ním.
        if (o.jen_cele_jmeno) continue;
        if (nejasne.has(m[2].toLowerCase())) continue;
        // Známý jmenovec mimo zdravotnictví (herec, vědec, diplomat): v obecném médiu
        // samotné příjmení platí jen u titulku o zdravotnictví.
        if (o.jmenovec_mimo_zdravotnictvi && !zdravotnickyZdroj && !jeZdravotnicke(item.titulek)) continue;
      }
      shoda = true;
      break;
    }
    if (shoda) out.push(o.id);
    else if (zmineno) odmitnute.push(o.id);
  }
  return { ids: out, odmitnute };
}

// Zdravotnická témata pro filtr obecných médií (bez diakritiky, začátek slova).
// „vzp“ a „sestra“ jen jako celé slovo: jinak projde „vzpoura“ nebo „sestřelit“.
export const KLICOVA_SLOVA = [
  'zdravotni', 'zdravi', 'nemocnic', 'lekar', 'pacient', 'pojistov', 'ordinac', 'lecb', 'leciv', 'leku', 'leky',
  'ockovan', 'vakcin', 'screening', 'prevenc', 'sestra', 'sestry', 'sester', 'sestram', 'sestru(?![a-z])', 'zachrank', 'hygien', 'epidemi', 'onkolog', 'rakovin',
  'dusevni', 'psychiatr', 'dlouhodob', 'pecovatel', 'uhradov', 'vzp(?![a-z])', 'uzis', 'sukl', 'erecept', 'ezdravi',
];

/** Týká se titulek zdravotnictví? */
export function jeZdravotnicke(titulek) {
  const t = fold(titulek);
  return KLICOVA_SLOVA.some(k => new RegExp(`(^|[^a-z])${k}`).test(t));
}

/**
 * Vybere kandidáty: položky zdroje za posledních `days` dní, které ještě nejsou
 * v záznamech. Zdroj zaměřený na zdravotnictví dává všechny položky; obecné
 * médium jen ty, které zmiňují osobu ze seznamu nebo mají zdravotnický titulek.
 */
export function selectKandidati(items, { zdroj, osoby, knownUrls, days, today }) {
  const since = new Date(new Date(`${today}T00:00:00Z`).getTime() - days * 86400000).toISOString().slice(0, 10);
  const out = [];
  for (const it of items) {
    if (!it.kdy || it.kdy < since || it.kdy > today) continue;
    if (knownUrls.has(it.url)) continue;
    const ids = matchOsoby(it, osoby, zdroj);
    if (!ids.length && zdroj.zamereni !== 'zdravotnictvi' && !jeZdravotnicke(it.titulek)) continue;
    out.push({ zdroj: zdroj.id, osoby: ids, autor: it.autor || null, kdy: it.kdy, titulek: it.titulek, url: it.url });
  }
  return out;
}

export const MAX_MARKDOWN = 200;

export function toMarkdown(result) {
  const lines = [`Sběr ${result.generated_at.slice(0, 10)}, okno ${result.days} dní, ${result.kandidati.length} kandidátů. Jsou to titulky a odkazy; záznam z nich připraví redakce.`, ''];
  if (!result.kandidati.length) lines.push('Žádný nový kandidát.');
  // Nahoře texty lidí ze seznamu, potom ostatní podle data.
  const sorted = [...result.kandidati].sort((a, b) => (b.osoby.length > 0) - (a.osoby.length > 0) || b.kdy.localeCompare(a.kdy));
  for (const k of sorted.slice(0, MAX_MARKDOWN)) {
    const kdo = k.osoby.length ? `**${k.osoby.join(', ')}**` : (k.autor ? k.autor.replace(/[[\]*_`]/g, '') : 'autor neuveden');
    lines.push(`- ${k.kdy} · ${kdo} · [${k.titulek.replace(/[[\]]/g, '')}](${k.url}) · \`${k.zdroj}\``);
  }
  if (sorted.length > MAX_MARKDOWN) lines.push('', `… a dalších ${sorted.length - MAX_MARKDOWN} (celý seznam je v artefaktu běhu).`);
  const skipped = result.zdroje.filter(z => z.stav === 'zakazano' || z.stav === 'chyba');
  if (skipped.length) {
    lines.push('', 'Zdroje, které se nepodařilo přečíst:');
    for (const z of skipped) lines.push(`- \`${z.id}\`: ${z.duvod}`);
  }
  return lines.join('\n') + '\n';
}

export const MAX_ARCHIV = 6000;
export const MAX_TITULEK = 200;

// Témata přehledu: první shoda vyhrává (bez diakritiky, začátek slova).
export const TEMATA = [
  ['legislativa', ['zakon', 'novel', 'vyhlask', 'snemovn', 'senat', 'vlad', 'poslanc', 'legislativ', 'narizeni', 'ustavni']],
  ['penize', ['uhrad', 'rozpoc', 'pojistn', 'miliard', 'milion', 'financ', 'plat', 'odmen', 'dotac', 'deficit', 'cen']],
  ['personal', ['lekar', 'sestra', 'sestry', 'sester', 'sestram', 'personal', 'odbor', 'stavk', 'atestac', 'medik', 'zamestnan', 'prescas']],
  ['leky', ['lek', 'leciv', 'lekarn', 'sukl', 'vakcin', 'ockovan', 'antibiotik', 'farma']],
  ['prevence', ['prevenc', 'screening', 'prohlidk', 'koureni', 'alkohol', 'obezit', 'zdravy zivotni', 'stravov', 'jidel', 'obed', 'vyziv']],
  ['nemocnice', ['nemocnic', 'zachrank', 'pohotovost', 'urgent', 'luzk', 'ambulanc', 'ordinac', 'operac', 'porodnic', 'pacient', 'pece', 'peci', 'klinik', 'lecb', 'chirurg', 'transplant', 'onkolog', 'rakovin', 'diabet', 'kardio']],
  ['dusevni', ['dusevni', 'psychiatr', 'psycholog', 'depres', 'sebevra', 'zavislost']],
  ['digitalizace', ['digital', 'ezdrav', 'erecept', 'ehr', 'telemedic', 'umela inteligenc', 'data', 'registr']],
  ['verejne-zdravi', ['hygien', 'epidemi', 'chripk', 'covid', 'nakaz', 'infekc', 'zloutenk', 'spalnick']],
];

/** Téma titulku podle klíčových slov; nic nesedí → 'ostatni'. */
export function tema(titulek) {
  const t = fold(titulek);
  for (const [id, slova] of TEMATA) if (slova.some(k => new RegExp(`(^|[^a-z])${k}`).test(t))) return id;
  return 'ostatni';
}

// Rutinní úřední oznámení nemají v „nejdůležitějších“ co dělat.
const RUTINA = /(^|[^a-z])(vyberove(ho)? rizeni|volne misto|pozvanka|vyrocni zprav)/;
const POLITIKA = ['zakon', 'novel', 'vyhlask', 'snemovn', 'vlad', 'ministr', 'rozpoc', 'uhrad', 'pojistn', 'reform', 'dohodovaci', 'stavk'];
const INSTITUCE = new Set(['mz', 'sukl', 'vzp', 'zpmv', 'zp-skoda', 'szp', 'kancelar-zp', 'clk', 'clnk', 'spl', 'lok-scl', 'nrr']);

/**
 * Váha položky = odhad dopadu na zdravotní politiku. Jen z titulku a zdroje:
 * +3 jmenuje osobu ze seznamu, +2 za každé politické slovo (nejvýš 4),
 * +2 zdroj je instituce, která rozhoduje nebo vyjednává, +1 komentář.
 * Rutinní oznámení (výběrová řízení, volná místa, pozvánky) mají váhu 0.
 */
export function vaha(k, zdroj, rutina = false) {
  const t = fold(k.titulek);
  if (rutina || RUTINA.test(t)) return 0;
  let v = 0;
  if (k.osoby?.length) v += 3;
  v += Math.min(4, 2 * POLITIKA.filter(s => new RegExp(`(^|[^a-z])${s}`).test(t)).length);
  if (INSTITUCE.has(zdroj?.id)) v += 2;
  if (/(^|[^a-z])(komentar|glosa|nazor)/.test(t) || /nazory/.test(zdroj?.id ?? '')) v += 1;
  return v;
}

/**
 * Položky pro stránku hlasy.html: titulek, odkaz, zdroj, téma a váha.
 * Strop na zdroj není (rozhodnutí vydavatele z 3. 12. 2026): do přehledu jde každý kandidát,
 * aby se seznam v týdenním issue a stránka nerozcházely. perZdroj zůstává jen jako volitelný parametr.
 */
export function toDebaty(result, data, { perZdroj = Infinity, slovnik = null } = {}) {
  const byId = new Map((data.zdroje ?? []).map(z => [z.id, z]));
  const pocet = new Map();
  const seen = new Set();
  const polozky = [];
  for (const k of [...result.kandidati].sort((a, b) => b.kdy.localeCompare(a.kdy) || a.url.localeCompare(b.url))) {
    const z = byId.get(k.zdroj);
    const klic = `${k.zdroj}\u0000${fold(k.titulek)}`;
    // Stejný titulek z jednoho zdroje (opakovaná úřední oznámení) jen jednou.
    if (!z || !/^https:\/\//.test(k.url) || seen.has(k.url) || seen.has(klic)) continue;
    seen.add(klic);
    const n = pocet.get(k.zdroj) ?? 0;
    if (n >= perZdroj) continue;
    pocet.set(k.zdroj, n + 1);
    seen.add(k.url);
    const titulek = k.titulek.replace(/\s+/g, ' ').trim();
    if (!titulek) continue;
    const t = tema(titulek);
    const tagy = slovnik ? tagyTextu(titulek, slovnik, { tema: t }) : null;
    polozky.push({
      kdy: k.kdy,
      titulek: titulek.length > MAX_TITULEK ? `${titulek.slice(0, MAX_TITULEK - 1)}…` : titulek,
      url: k.url,
      zdroj: k.zdroj,
      tema: t,
      vaha: vaha(k, z, tagy ? jeRutina(tagy, slovnik) : false),
      ...(tagy ? { tagy } : {}),
      ...(k.osoby.length ? { osoby: k.osoby } : {}),
    });
  }
  return polozky;
}

/**
 * Přepočet archivu podle dnešních pravidel: téma, tagy, osoby a váha se počítají znovu z titulku,
 * takže nový tag ve slovníku platí i zpětně. Položka obecného média, která není
 * o zdravotnictví a nikoho ze seznamu nejmenuje, z archivu vypadne.
 */
export function pretaguj(deb, data, slovnik) {
  const byId = new Map((data.zdroje ?? []).map(z => [z.id, z]));
  const polozky = [];
  for (const p of deb.polozky ?? []) {
    const z = byId.get(p.zdroj);
    if (!z) continue;
    // Osoby podle dnešních pravidel: chybné přiřazení z titulku (jmenovec, „Válka“ jako Válek)
    // vypadne, přiřazení podle autora kanálu (titulek ho neobsahuje) zůstane.
    const nalez = najdiOsoby({ titulek: p.titulek }, data.osoby ?? [], z);
    const osoby = [...new Set([...(p.osoby ?? []).filter(id => !nalez.odmitnute.includes(id)), ...nalez.ids])];
    if (z.zamereni !== 'zdravotnictvi' && !osoby.length && !jeZdravotnicke(p.titulek)) continue;
    const t = tema(p.titulek);
    const tagy = tagyTextu(p.titulek, slovnik, { tema: t });
    polozky.push({
      kdy: p.kdy, titulek: p.titulek, url: p.url, zdroj: p.zdroj, tema: t,
      vaha: vaha({ titulek: p.titulek, osoby }, z, jeRutina(tagy, slovnik)),
      tagy,
      ...(osoby.length ? { osoby } : {}),
    });
  }
  return { ...deb, polozky };
}

/** Archiv roste: nové položky se přidají ke starým (klíč = url), nic se nemaže až do stropu. */
export function mergeDebaty(stare, nove, generatedAt, { max = MAX_ARCHIV } = {}) {
  const byUrl = new Map();
  for (const p of [...(stare?.polozky ?? []), ...nove]) if (p?.url) byUrl.set(p.url, p);
  const polozky = [...byUrl.values()].sort((a, b) => b.kdy.localeCompare(a.kdy) || b.vaha - a.vaha || a.url.localeCompare(b.url)).slice(0, max);
  return { version: '1.0', generated_at: generatedAt, polozky };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, application/atom+xml, text/xml, text/plain, */*' }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/**
 * Projde zdroje v režimu „auto“ a vrátí kandidáty.
 * @param {object} data — obsah data/hlasy.json
 */
/** Nejvýš tolik stránek starších položek na jeden kanál v režimu archivu. */
export const MAX_STRAN = 2500;

/**
 * URL další stránky kanálu, nebo null, když kanál stránkovat neumí.
 * Stránkujeme jen kanály WordPressu (cesta končí /feed/), které berou ?paged=N.
 */
export function dalsiStrana(feedUrl, n) {
  const u = new URL(feedUrl);
  if (!/\/feed\/?$/.test(u.pathname)) return null;
  u.searchParams.set('paged', String(n));
  return u.toString();
}

export async function fetchHlasy(data, { days = 14, today = new Date().toISOString().slice(0, 10), fetchImpl = fetch, delayMs = DELAY_MS, archiv = false, maxStran = MAX_STRAN, odStrany = 2 } = {}) {
  const osoby = Array.isArray(data.osoby) ? data.osoby : [];
  const knownUrls = new Set((data.zaznamy ?? []).map(z => z?.kde?.url).filter(Boolean));
  const result = { generated_at: new Date().toISOString(), days, zdroje: [], kandidati: [] };
  const robotsCache = new Map();
  let first = true;

  for (const zdroj of data.zdroje ?? []) {
    if (zdroj.rezim !== 'auto') { result.zdroje.push({ id: zdroj.id, stav: 'rucni', duvod: 'režim ruční, automat zdroj nečte' }); continue; }
    try {
      const u = new URL(zdroj.url);
      if (!robotsCache.has(u.origin)) {
        if (!first) await sleep(delayMs);
        first = false;
        // Chybějící robots.txt (404/410) = žádné omezení. Cokoli jiného (5xx, síť)
        // znamená, že pravidla ověřit nejde → zdroj se nečte.
        robotsCache.set(u.origin, await get(`${u.origin}/robots.txt`, fetchImpl).catch(err => {
          if (/^HTTP (404|410)$/.test(err?.message ?? '')) return '';
          return { chyba: String(err?.message ?? err) };
        }));
      }
      const robots = robotsCache.get(u.origin);
      if (typeof robots !== 'string') { result.zdroje.push({ id: zdroj.id, stav: 'chyba', duvod: `robots.txt nejde ověřit (${robots.chyba})` }); continue; }
      const verdict = robotsAllows(robots, u.pathname + u.search, { vyjimkaAI: Boolean(zdroj.robots?.vyjimka) });
      if (!verdict.allowed) { result.zdroje.push({ id: zdroj.id, stav: 'zakazano', duvod: verdict.reason }); continue; }
      await sleep(delayMs);
      const items = parseFeed(await get(zdroj.url, fetchImpl));
      // Archiv: starší stránky kanálu, dokud nejsou všechny položky starší než okno,
      // stránka je prázdná, neopakuje jen to, co už máme (kanál ?paged ignoruje), nebo nevrátí chybu.
      let stran = 1;
      if (archiv && dalsiStrana(zdroj.url, 2)) {
        // Navázání na dřívější běh: stránky 2 … odStrany−1 už jsou přečtené.
        if (odStrany > 2) stran = odStrany - 1;
        const since = new Date(new Date(`${today}T00:00:00Z`).getTime() - days * 86400000).toISOString().slice(0, 10);
        const videno = new Set(items.map(i => i.url));
        // Stop, až je celá stránka starší než okno: rozhoduje nejnovější položka stránky,
        // ne nejstarší (jedna stará položka mezi novými by jinak čtení utnula).
        const nejnovejsi = list => list.reduce((m, i) => (i.kdy && (!m || i.kdy > m) ? i.kdy : m), null);
        let posledni = nejnovejsi(items);
        while (stran < maxStran && (!posledni || posledni.slice(0, 10) >= since)) {
          await sleep(delayMs);
          const url = new URL(dalsiStrana(zdroj.url, stran + 1));
          // Stránka s ?paged má vlastní cestu s dotazem; robots.txt může dotazy zakazovat.
          if (!robotsAllows(robots, url.pathname + url.search, { vyjimkaAI: Boolean(zdroj.robots?.vyjimka) }).allowed) break;
          let dalsi;
          try { dalsi = parseFeed(await get(url.toString(), fetchImpl)); } catch { break; }
          const nove = dalsi.filter(i => i.url && !videno.has(i.url));
          if (!nove.length) break;
          stran += 1;
          for (const i of nove) { videno.add(i.url); items.push(i); }
          posledni = nejnovejsi(nove);
        }
      }
      const kandidati = selectKandidati(items, { zdroj, osoby, knownUrls, days, today });
      result.kandidati.push(...kandidati);
      result.zdroje.push({ id: zdroj.id, stav: 'precteno', duvod: `${items.length} položek${stran > 1 ? ` z ${stran} stránek` : ''}, ${kandidati.length} kandidátů` });
    } catch (err) {
      result.zdroje.push({ id: zdroj.id, stav: 'chyba', duvod: String(err.message ?? err) });
    }
  }
  result.kandidati.sort((a, b) => b.kdy.localeCompare(a.kdy) || a.url.localeCompare(b.url));
  return result;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  // --pretagovat soubor: jen přepočet archivu podle slovníku tagů, bez sítě.
  const jen = opt('--pretagovat');
  if (jen) {
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy.json'), 'utf8'));
    const slovnik = sestavSlovnik(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy-tagy.json'), 'utf8')));
    const deb = JSON.parse(fs.readFileSync(jen, 'utf8'));
    const nove = pretaguj(deb, data, slovnik);
    fs.writeFileSync(jen, JSON.stringify(nove, null, 2) + '\n');
    console.log(`Přetagováno ${nove.polozky.length} položek (vypadlo ${deb.polozky.length - nove.polozky.length}).`);
    return;
  }
  const days = Number(opt('--days') ?? 14);
  // --archiv: u kanálů WordPressu projde i starší stránky (?paged=N), okno až 200 dní.
  const archiv = args.includes('--archiv');
  const strop = archiv ? 200 : 90;
  if (!Number.isInteger(days) || days < 1 || days > strop) { console.error(`--days musí být celé číslo 1–${strop}`); process.exit(2); }
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy.json'), 'utf8'));
  // --zdroje a,b: jen vybrané zdroje; --max-stran N a --od-strany N: strop a navázání archivu.
  const vyber = opt('--zdroje');
  // Výběr platí jen pro čtení; archiv se přetagovává s celým katalogem, jinak by
  // pretaguj() zahodil položky nevybraných zdrojů.
  const kCteni = vyber ? { ...data, zdroje: data.zdroje.filter(z => new Set(vyber.split(',')).has(z.id)) } : data;
  const maxStran = Number(opt('--max-stran') ?? MAX_STRAN);
  const odStrany = Number(opt('--od-strany') ?? 2);
  const result = await fetchHlasy(kCteni, { days, archiv, maxStran, odStrany });
  const out = opt('--out');
  if (out) fs.writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
  const deb = opt('--debaty');
  if (deb) {
    const slovnik = sestavSlovnik(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hlasy-tagy.json'), 'utf8')));
    const stare = fs.existsSync(deb) ? JSON.parse(fs.readFileSync(deb, 'utf8')) : { polozky: [] };
    fs.writeFileSync(deb, JSON.stringify(pretaguj(mergeDebaty(stare, toDebaty(result, data, { slovnik }), result.generated_at), data, slovnik), null, 2) + '\n');
  }
  const md = opt('--markdown');
  if (md) fs.writeFileSync(md, toMarkdown(result));
  for (const z of result.zdroje) console.log(`${z.id}: ${z.stav} (${z.duvod})`);
  console.log(`Kandidátů: ${result.kandidati.length}`);
  if (!out && !md) console.log(toMarkdown(result));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(err => { console.error(err); process.exit(1); });
}
