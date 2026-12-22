// Kurz „Jak funguje české zdravotnictví“ (kurz.html): čisté funkce bez DOM.
// Renderer je v src/kurz.js, data v data/kurz.json, testy v tests/kurz.test.js.

/** Kolik modulů je volně bez přihlášení k newsletteru (první N podle pořadí). */
export const VOLNE_MODULY = 1;

/** Klíče v localStorage. Úložiště patří jednomu čtenáři v jednom prohlížeči. */
export const KLIC_ODEMCENO = 'hspa-kurz-odemceno';
export const KLIC_POSTUP = 'hspa-kurz-postup';
/** E-mail z brány kurzu (předvyplní formulář certifikátu). */
export const KLIC_EMAIL = 'hspa-kurz-email';
/** Jméno a e-mail pro certifikát; uloží se až po prvním odeslání. */
export const KLIC_UCASTNIK = 'hspa-kurz-ucastnik';
/** Odkazy na certifikáty z odpovědí serveru: { moduly: { id: url }, kurz: url }. */
export const KLIC_CERTIFIKATY = 'hspa-kurz-certifikaty';

// Dárkové odkazy: kurz.html?darek=<kód> odemkne všechny moduly bez e-mailu.
// Kód není tajemství (brána je jen v prohlížeči); nový dárek = nový řádek.
export const DARKOVE_KODY = ['vanoce-2026'];
export function platnyDarek(kod) {
  return typeof kod === 'string' && DARKOVE_KODY.includes(kod.trim().toLowerCase());
}

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Značka odkazu na jinou lekci nebo modul v textu kurzu:
 *   {{id-modulu#3|lekce o dohodovacím řízení}}  → odkaz na 3. lekci modulu
 *   {{id-modulu|modul Jak se platí za péči}}    → odkaz na přehled modulu
 * Čtenář vidí jen text za svislítkem.
 */
const ZNACKA_LEKCE = /\{\{([a-z0-9-]+)(?:#(\d+))?\|([^{}|]+)\}\}/g;

/**
 * Dva indexy zdrojů těsně za sebou („[29][30]“) se spojí do jedné skupiny „29, 30“,
 * jinak by se slily v číslo 2930. Indexy oddělené textem zůstávají každý zvlášť.
 */
export const SOUSEDNI_ZDROJE = /<\/sup>\s*<sup class="kur-refs">/g;

/** Text bez značek odkazů na lekce (zůstane jen viditelný text). Pro citace, počty slov a hledání. */
export function bezZnacek(text) {
  return String(text ?? '').replace(ZNACKA_LEKCE, '$3');
}

/** Všechny značky odkazů v textu: [{ modul, lekce (číslo nebo null), text }]. */
export function znackyLekci(text) {
  return [...String(text ?? '').matchAll(ZNACKA_LEKCE)].map(([, modul, lekce, t]) => ({ modul, lekce: lekce ? Number(lekce) : null, text: t }));
}

/**
 * Text odstavce → bezpečné HTML. Odkazy na zdroje „[1]“ nebo „[1, 3]“ se
 * změní na horní index s kotvou na zdroj v seznamu daného modulu.
 * Čísla, která v seznamu zdrojů nejsou, zůstanou jako prostý text, aby
 * nevznikl odkaz do prázdna.
 * Značka {{modul#lekce|text}} se změní na odkaz, který vrátí `cilLekce(modul, lekce)`
 * ({ href, krok? } nebo null); bez něj nebo bez cíle zůstane jen text.
 */
export function textSOdkazy(text, modulId, zdrojeIds, cilLekce = null) {
  const platne = new Set((zdrojeIds || []).map(Number));
  return escapeHtml(text).replace(/\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g, (cele, obsah) => {
    const cisla = obsah.split(/\s*,\s*/).map(c => c.trim());
    if (!cisla.every(c => /^\d+$/.test(c) && platne.has(Number(c)))) return cele;
    const odkazy = cisla.map(c =>
      `<a href="#${escapeHtml(modulId)}-zdroj-${c}" class="kur-ref" aria-label="Zdroj ${c}">${c}</a>`);
    return `<sup class="kur-refs">${odkazy.join(', ')}</sup>`;
  }).replace(SOUSEDNI_ZDROJE, ', ').replace(ZNACKA_LEKCE, (cele, modul, lekce, viditelny) => {
    const cil = typeof cilLekce === 'function' ? cilLekce(modul, lekce ? Number(lekce) : null) : null;
    if (!cil?.href) return viditelny;
    return `<a class="kur-odkaz-lekce" href="${escapeHtml(cil.href)}"${cil.krok ? ` data-krok="${escapeHtml(cil.krok)}"` : ''}>${viditelny}</a>`;
  });
}

/**
 * Nezlomitelné mezery v hotovém HTML: mezi skupinami číslic („1 477 271“) a mezi číslem
 * a jednotkou („46,0 %“, „20 Kč“, „18,6 mld.“) a mezi dnem a měsícem („31. října“). Bez nich se číslo na úzké obrazovce zalomí
 * uprostřed nebo zůstane jednotka sama na dalším řádku. Mění jen text mimo značky, data
 * (a tedy citace map, obrázků a videí) zůstávají s obyčejnou mezerou.
 */
export function nezlom(html) {
  return String(html ?? '').split(/(<[^>]*>)/).map((kus) => {
    if (kus.startsWith('<')) return kus;
    return kus
      .replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0')
      .replace(/(\d) (?=(?:%|Kč|mld\.|mil\.|tis\.|procent[aůy]?(?![a-záčďéěíňóřšťúůýž])))/g, '$1\u00a0')
      .replace(/(\d{1,2}\.) (?=(?:ledna|února|března|dubna|května|června|července|srpna|září|října|listopadu|prosince)(?![a-záčďéěíňóřšťúůýž]))/g, '$1\u00a0');
  }).join('');
}

/**
 * Cíl odkazu na lekci pro textSOdkazy: adresa lekce (krok l<n>) nebo přehledu modulu.
 * Zamčený cílový modul vede vždy na svůj přehled; odkaz uvnitř téhož modulu nese `krok`,
 * aby se přepnul bez načtení. Neznámý modul nebo lekce mimo rozsah = null (zůstane text).
 */
export function cilOdkazuLekce(moduly, odemceno, zModulu = null) {
  return (id, lekce) => {
    const i = (moduly || []).findIndex(m => m.id === id);
    if (i < 0) return null;
    const m = moduly[i];
    if (lekce !== null && (!Number.isInteger(lekce) || lekce < 1 || lekce > (m.lekce || []).length)) return null;
    const zaklad = `kurz.html?m=${encodeURIComponent(id)}`;
    if (lekce === null || !jeOdemceno(i, odemceno)) return { href: zaklad };
    return id === zModulu ? { href: `${zaklad}&k=l${lekce}`, krok: `l${lekce}` } : { href: `${zaklad}&k=l${lekce}` };
  };
}

/**
 * Režim vyskakovacích oken na stránce kurzu. Kdo kurz odemkl (e-mailem, tedy už newsletter
 * odebírá, nebo dárkem) a kdo má otevřený modul, úvod nebo závěr, čte nebo hraje: časované
 * okno s nabídkou newsletteru by mu překrylo lekci, laboratoř nebo hru. 'manual' = bez časovače.
 */
export function rezimPopupuKurzu(search, odemceno) {
  const p = new URLSearchParams(search || '');
  return odemceno || p.has('m') || p.has('s') ? 'manual' : 'auto';
}

/** Je modul na pozici `index` (0 = první) pro čtenáře přístupný? */
export function jeOdemceno(index, odemceno) {
  return index < VOLNE_MODULY || odemceno === true;
}

/**
 * Vyhodnotí kvíz. `odpovedi` je pole indexů zvolených možností (null =
 * nezodpovězeno). Vrací počet správných, celkem a u každé otázky stav.
 */
export function vyhodnotKviz(kviz, odpovedi) {
  const detail = (kviz || []).map((q, i) => {
    const zvoleno = odpovedi?.[i];
    return { zvoleno, spravne: q.spravne, ok: zvoleno === q.spravne };
  });
  return {
    spravne: detail.filter(d => d.ok).length,
    celkem: detail.length,
    nezodpovezeno: detail.filter(d => d.zvoleno === null || d.zvoleno === undefined).length,
    detail,
  };
}

/** Bezpečně načte postup čtenáře z úložiště (může být prázdné nebo zakázané). */
export function nactiPostup(storage) {
  try {
    const raw = storage?.getItem(KLIC_POSTUP);
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

/** Zapíše do postupu výsledek jednoho modulu a vrátí nový objekt. */
export function zapisPostup(postup, modulId, zmena) {
  const dalsi = { ...(postup || {}) };
  dalsi[modulId] = { ...(dalsi[modulId] || {}), ...zmena };
  return dalsi;
}

/** Kolik modulů má čtenář hotových (kvíz aspoň na 4 z 5). */
export function pocetHotovych(postup, moduly) {
  return (moduly || []).filter(m => jeHotovo(postup, m)).length;
}

/** Je modul hotový (kvíz aspoň na 4 z 5)? */
export function jeHotovo(postup, modul) {
  const p = postup?.[modul.id];
  return !!p && typeof p.kviz === 'number' && p.kviz >= Math.ceil((modul.kviz?.length || 5) * 0.8);
}

/* ---------- Číslovky pro počet modulů ---------- */

// Stejná tabulka a funkce je i v api/_kurz.js (API a prohlížeč kód nesdílejí); shodu hlídá tests/kurz.test.js.
const ZAKLADNI = ['jeden', 'dva', 'tři', 'čtyři', 'pět', 'šest', 'sedm', 'osm', 'devět', 'deset', 'jedenáct', 'dvanáct', 'třináct', 'čtrnáct', 'patnáct', 'šestnáct', 'sedmnáct', 'osmnáct', 'devatenáct', 'dvacet'];
const DRUHY_PAD = ['jednoho', 'dvou', 'tří', 'čtyř', 'pěti', 'šesti', 'sedmi', 'osmi', 'devíti', 'deseti', 'jedenácti', 'dvanácti', 'třinácti', 'čtrnácti', 'patnácti', 'šestnácti', 'sedmnácti', 'osmnácti', 'devatenácti', 'dvaceti'];
const RADOVE = ['první', 'druhý', 'třetí', 'čtvrtý', 'pátý', 'šestý', 'sedmý', 'osmý', 'devátý', 'desátý', 'jedenáctý', 'dvanáctý', 'třináctý', 'čtrnáctý', 'patnáctý', 'šestnáctý', 'sedmnáctý', 'osmnáctý', 'devatenáctý', 'dvacátý'];

/**
 * Tvary pro počet modulů 1 až 20:
 *   moduly  „osm modulů“          vsechny „všech osm modulů“    vsech „všech osmi modulů“
 *   po      „po osmém modulu“     kviz    „osmého modulu“ (kvíz osmého modulu)
 */
export function cislovkyModulu(n) {
  if (!Number.isInteger(n) || n < 1 || n > 20) throw new RangeError(`počet modulů mimo 1 až 20: ${n}`);
  const i = n - 1;
  const malo = n >= 2 && n <= 4;
  const moduly = `${ZAKLADNI[i]} ${n === 1 ? 'modul' : malo ? 'moduly' : 'modulů'}`;
  const radova = RADOVE[i];
  const konci = radova.endsWith('í');
  return {
    moduly,
    vsechny: n === 1 ? moduly : `${malo ? 'všechny' : 'všech'} ${moduly}`,
    vsech: n === 1 ? 'jednoho modulu' : `všech ${DRUHY_PAD[i]} modulů`,
    po: `po ${konci ? `${radova}m` : `${radova.slice(0, -1)}ém`} modulu`,
    kviz: `${konci ? `${radova}ho` : `${radova.slice(0, -1)}ého`} modulu`,
  };
}

/* ---- Certifikát (api/kurz-postup.js) ---- */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Stejná pravidla jako server (api/_kurz.js ocistiJmeno): 2–80 znaků, písmeno, bez < > a řídicích znaků. */
export function ocistiJmeno(s) {
  if (typeof s !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f<>]/.test(s)) return null;
  const j = s.replace(/\s+/g, ' ').trim();
  return j.length >= 2 && j.length <= 80 && /\p{L}/u.test(j) ? j : null;
}

function nactiObjekt(storage, klic) {
  try {
    const raw = storage?.getItem(klic);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** Uložený účastník { jmeno, email }, nebo null. */
export function nactiUcastnika(storage) {
  const v = nactiObjekt(storage, KLIC_UCASTNIK);
  const jmeno = ocistiJmeno(v?.jmeno);
  const email = String(v?.email ?? '').trim();
  return jmeno && EMAIL_RE.test(email) ? { jmeno, email } : null;
}

export function nactiCertifikaty(storage) {
  const v = nactiObjekt(storage, KLIC_CERTIFIKATY) || {};
  const moduly = v.moduly && typeof v.moduly === 'object' ? v.moduly : {};
  return { moduly, kurz: typeof v.kurz === 'string' ? v.kurz : null };
}

const jeOdkazCertifikatu = u => typeof u === 'string' && /^https:\/\/[^/]+\/api\/kurz-certifikat\?t=[A-Za-z0-9_.%-]+$/.test(u);

/** Sloučí odkazy z odpovědi serveru do uložených; cizí adresy zahodí. */
export function slucCertifikaty(ulozene, odpoved) {
  const dalsi = { moduly: { ...(ulozene?.moduly || {}) }, kurz: ulozene?.kurz || null };
  for (const [id, url] of Object.entries(odpoved?.certifikaty || {})) if (jeOdkazCertifikatu(url)) dalsi.moduly[id] = url;
  if (jeOdkazCertifikatu(odpoved?.certifikat_kurz)) dalsi.kurz = odpoved.certifikat_kurz;
  return dalsi;
}

/** Moduly hotové dřív bez uložených odpovědí (pro certifikát je nutné kvíz zopakovat). */
export function modulyBezOdpovedi(postup, moduly) {
  return (moduly || []).filter(m => jeHotovo(postup, m) && !Array.isArray(postup[m.id].odpovedi)).map(m => m.id);
}

/**
 * Tělo požadavku na /api/kurz-postup: hlavní modul a všechny ostatní hotové
 * moduly s uloženými odpověďmi (server je ověří znovu a e-mail pošle jen jednou).
 */
export function teloPostupu({ ucastnik, modulId, postup, moduly, souhlas = true, web = '' }) {
  const odpovedi = postup?.[modulId]?.odpovedi;
  const dalsi = (moduly || [])
    .filter(m => m.id !== modulId && jeHotovo(postup, m) && Array.isArray(postup[m.id].odpovedi))
    .map(m => ({ modul: m.id, odpovedi: postup[m.id].odpovedi }));
  return { email: ucastnik.email, jmeno: ucastnik.jmeno, modul: modulId, odpovedi, souhlas, web, dalsi };
}

/* ---------- Čas: videa z manifestu, čtení ze skutečné délky textu ---------- */

/** Rychlost čtení pro odhad času (slov za minutu). */
export const SLOV_ZA_MINUTU = 200;
const pocetSlov = t => bezZnacek(t).split(/\s+/).filter(Boolean).length;

/** Počet slov výkladu modulu (jen odstavce lekcí, bez značek odkazů). */
export function slovLekce(modul) {
  return pocetSlov((modul.lekce || []).flatMap(o => o.odstavce || []).join(' '));
}

const secti = videa => videa.reduce((n, v) => n + (Number(v.delka_s) || 0), 0) / 60;

/** Čas modulu v minutách (nezaokrouhleno): { video, cteni }. Bez manifestu videí je video 0. */
export function casModulu(modul, manifest) {
  const videa = (modul.lekce || []).flatMap((_, i) => videaLekce(manifest, modul.id, i + 1));
  return { video: secti(videa), cteni: slovLekce(modul) / SLOV_ZA_MINUTU };
}

/** Čas celého kurzu v minutách. */
export function casKurzu(moduly, manifest) {
  return (moduly || []).map(m => casModulu(m, manifest)).reduce((a, b) => ({ video: a.video + b.video, cteni: a.cteni + b.cteni }), { video: 0, cteni: 0 });
}

const celych = n => Math.max(1, Math.round(n));
const minutSlovy = n => `${n} ${n === 1 ? 'minutu' : n < 5 ? 'minuty' : 'minut'}`;

/** Krátký údaj na kartu a do osnovy: ['video 15 min', 'nebo text 9 min']. */
export function casKratce({ video, cteni }) {
  if (!video) return [`text ${celych(cteni)} min`];
  return [`video ${celych(video)} min`, `nebo text ${celych(cteni)} min`];
}

/** Věta o čase modulu: video a text jsou dvě cesty ke stejné látce, ne dvě povinnosti. */
export function casVetou({ video, cteni }) {
  if (!video) return `Čtení zabere asi ${minutSlovy(celych(cteni))}, kvíz je navíc.`;
  return `Stačí video (asi ${minutSlovy(celych(video))}), nebo text (asi ${minutSlovy(celych(cteni))}). Obojí zabere asi ${minutSlovy(celych(video + cteni))}, kvíz je navíc.`;
}

/** Hodiny zaokrouhlené na půlhodiny: „4 hodiny“, „2,5 hodiny“, „6 hodin“. */
export function hodinSlovy(minut) {
  const h = Math.max(0.5, Math.round(minut / 30) / 2);
  const cislo = String(h).replace('.', ',');
  return `${cislo} ${h === 1 ? 'hodina' : !Number.isInteger(h) || h < 5 ? 'hodiny' : 'hodin'}`;
}

/** Délka čtení stránky úvodu nebo závěru v minutách. */
export function minutRamce(stranka) {
  const texty = [stranka?.perex, ...(stranka?.jak_cist || []), ...(stranka?.slovnicek?.pojmy || []).flatMap(p => [p.pojem, p.vyznam]), ...(stranka?.casti || []).flatMap(c => [c.nadpis, c.uvod, ...(c.polozky || []).flatMap(p => [p.nazev, p.text])])];
  return celych(pocetSlov(texty.filter(Boolean).join(' ')) / SLOV_ZA_MINUTU);
}

/* ---------- Učební prvky: otázka lekce, shrnutí, průběžná kontrola, cíle, řešený příklad ---------- */
// Tvar polí a pravidla: docs/data-model.md § 28. HTML a obsluha: src/kurz-uceni.js.
// Všechna pole jsou volitelná; modul bez nich se zobrazí jako dřív.

/** Cíl modulu jednotně: { text, lekce: [čísla] } (řetězec = bez vazby na lekci). */
export function cilModulu(c) {
  return typeof c === 'string' ? { text: c, lekce: [] } : { text: String(c?.text ?? ''), lekce: Array.isArray(c?.lekce) ? c.lekce : [] };
}

/** Vysvětlení k možnosti `i`: pole má jedno na možnost, řetězec platí pro celou otázku. */
export function vysvetleniMoznosti(q, i) {
  return Array.isArray(q?.vysvetleni) ? q.vysvetleni[i] ?? '' : String(q?.vysvetleni ?? '');
}

/** Má modul úplný nový tvar (každá lekce otázku, shrnutí a kontrolu, každá otázka kvízu vysvětlení ke všem možnostem a lekci)? */
export function maNovyTvar(m) {
  return (m.lekce || []).length > 0
    && m.lekce.every(l => l.otazka && l.shrnuti?.length && l.kontrola?.length)
    && (m.kviz || []).every(q => Array.isArray(q.vysvetleni) && Number.isInteger(q.lekce));
}

/** Kontrola učebních prvků jednoho modulu. Vrací pole chyb (bez předpony modulu). */
export function chybyUceni(m) {
  const chyby = [];
  const lekce = m.lekce || [];
  const jeLekce = n => Number.isInteger(n) && n >= 1 && n <= lekce.length;
  const text = n => bezZnacek((lekce[n - 1]?.odstavce || []).join('\n'));
  const cizi = (co, n) => { const t = text(n); const v = new Set([...cislaV(t), ...cislovkyV(t)]); return [...new Set(cislaV(bezZnacek(co).replace(/\[\d+(?:\s*,\s*\d+)*\]/g, '')))].filter(c => !v.has(c)); };
  const opora = (o, n, kde) => {
    const vse = Array.isArray(o) ? o : [o];
    if (!vse.length || !vse.every(x => typeof x === 'string' && x.length >= 15)) { chyby.push(`${kde}: opora má být doslovná věta z lekce (aspoň 15 znaků)`); return; }
    for (const x of vse) if (!text(n).includes(x)) chyby.push(`${kde}: opora není doslova v textu lekce ${n}: „${x.slice(0, 60)}“`);
  };
  const ruzne = a => new Set(a.map(x => String(x).trim().toLowerCase())).size === a.length;

  for (const [i, c] of (m.cile || []).entries()) {
    const kde = `cíl ${i + 1}`;
    if (typeof c === 'string') { if (!c.trim()) chyby.push(`${kde}: prázdný`); continue; }
    if (!c || !jeText(c.text, 260)) chyby.push(`${kde}: chybí text (nejvýš 260 znaků)`);
    if (!Array.isArray(c?.lekce) || !c.lekce.length || !c.lekce.every(jeLekce) || !ruzne(c.lekce)) chyby.push(`${kde}: lekce má být seznam existujících lekcí`);
  }

  lekce.forEach((l, i) => {
    const n = i + 1;
    if (l.otazka !== undefined) {
      if (!jeText(l.otazka, 160) || !/\?$/.test(l.otazka)) chyby.push(`lekce ${n}: otazka je jedna otázka do 160 znaků zakončená otazníkem`);
      else if (/\{\{|\[\d/.test(l.otazka)) chyby.push(`lekce ${n}: otazka nesmí mít odkazy ani zdroje`);
      else for (const c of cizi(l.otazka, n)) chyby.push(`lekce ${n}: číslo ${c} z otázky není v textu lekce`);
    }
    if (l.shrnuti !== undefined) {
      if (!rozsah(l.shrnuti, 2, 3) || !l.shrnuti.every(x => jeText(x, 220) && x.length >= 15)) chyby.push(`lekce ${n}: shrnuti jsou 2 až 3 věty po 15 až 220 znacích`);
      else for (const c of cizi(l.shrnuti.join(' '), n)) chyby.push(`lekce ${n}: číslo ${c} ze shrnutí není v textu lekce`);
    }
    if (l.kontrola !== undefined) {
      if (!rozsah(l.kontrola, 1, 3)) { chyby.push(`lekce ${n}: kontrola má 1 až 3 otázky`); return; }
      l.kontrola.forEach((k, ki) => {
        const kde = `lekce ${n}, kontrola ${ki + 1}`;
        if (!jeText(k?.otazka, 400)) chyby.push(`${kde}: chybí otazka (nejvýš 400 znaků)`);
        if (!rozsah(k?.moznosti, 3, 3) || !k.moznosti.every(x => jeText(x, 200)) || !ruzne(k.moznosti)) chyby.push(`${kde}: 3 různé možnosti do 200 znaků`);
        if (!Number.isInteger(k?.spravna) || k.spravna < 0 || k.spravna > 2) chyby.push(`${kde}: spravna je 0, 1 nebo 2`);
        if (!rozsah(k?.vysvetleni, 3, 3) || !k.vysvetleni.every(x => jeText(x, 400) && x.length >= 10)) chyby.push(`${kde}: 3 vysvětlení (ke každé možnosti jedno, 10 až 400 znaků)`);
        opora(k?.opora, n, kde);
      });
    }
  });

  (m.kviz || []).forEach((q, i) => {
    const kde = `otázka ${i + 1}`;
    if (q.lekce !== undefined && !jeLekce(q.lekce)) chyby.push(`${kde}: lekce ${q.lekce} neexistuje`);
    if (Array.isArray(q.vysvetleni) && (q.vysvetleni.length !== (q.moznosti || []).length || !q.vysvetleni.every(x => jeText(x, 500) && x.length >= 10))) chyby.push(`${kde}: vysvetleni jako pole má jeden text ke každé možnosti`);
    if (Array.isArray(q.moznosti) && !ruzne(q.moznosti)) chyby.push(`${kde}: možnosti se opakují`);
    if (q.opora !== undefined) { if (jeLekce(q.lekce)) opora(q.opora, q.lekce, kde); else chyby.push(`${kde}: opora potřebuje i lekci`); }
  });

  const p = m.priklad;
  if (p !== undefined) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return [...chyby, 'priklad má být objekt'];
    if (!jeText(p.titul, 90)) chyby.push('priklad: titul 1 až 90 znaků');
    if (!jeText(p.zadani, 600)) chyby.push('priklad: zadani 1 až 600 znaků');
    if (!jeText(p.zaver, 400)) chyby.push('priklad: zaver 1 až 400 znaků');
    if (!rozsah(p.kroky, 2, 6) || !p.kroky.every(k => jeText(k?.text, 400) && volText(k?.vypocet, 120))) chyby.push('priklad: 2 až 6 kroků { text, vypocet? }');
    if (typeof p.smyslena !== 'boolean') chyby.push('priklad: smyslena má být true nebo false');
    if (!jeLekce(p.lekce)) chyby.push('priklad: lekce neexistuje');
    // Skutečná čísla musí být z lekce; vypočtené mezivýsledky patří do kroků a závěru.
    else if (p.smyslena === false && p.zadani) for (const c of cizi(p.zadani, p.lekce)) chyby.push(`priklad: číslo ${c} ze zadání není v lekci ${p.lekce}; smyšlené číslo označte smyslena: true`);
  }
  return chyby;
}

/** Podíl, který nesmí překročit otázky, kde je správná možnost jediná nejdelší. */
export const PODIL_NEJDELSI = 0.45;

/** Kde leží správné odpovědi a jak často je správná možnost jediná nejdelší (kvíz i průběžné kontroly). */
export function rozlozeniOdpovedi(moduly) {
  const r = { kviz: [0, 0, 0, 0], kontrola: [0, 0, 0], celkem: 0, nejdelsi: 0 };
  const pridej = (druh, moznosti, spravna) => {
    r[druh][spravna]++;
    r.celkem++;
    if (moznosti.every((x, i) => i === spravna || x.length < moznosti[spravna].length)) r.nejdelsi++;
  };
  for (const m of moduly || []) {
    for (const q of m.kviz || []) pridej('kviz', q.moznosti, q.spravne);
    for (const l of m.lekce || []) for (const k of l.kontrola || []) pridej('kontrola', k.moznosti, k.spravna);
  }
  return r;
}

/** Dá se správná odpověď uhodnout bez čtení? Vrací pole chyb (prázdné = v pořádku). */
export function chybyRozlozeni(moduly) {
  const r = rozlozeniOdpovedi(moduly);
  const chyby = [];
  if (r.celkem && r.nejdelsi / r.celkem > PODIL_NEJDELSI) chyby.push(`správná možnost je jediná nejdelší u ${r.nejdelsi} z ${r.celkem} otázek (nejvýš ${Math.round(PODIL_NEJDELSI * 100)} %)`);
  for (const druh of ['kviz', 'kontrola']) {
    const n = r[druh].reduce((a, b) => a + b, 0);
    if (n < 5) continue;
    r[druh].forEach((x, i) => { if (Math.abs(x / n - 1 / r[druh].length) > 0.21) chyby.push(`${druh}: správná je na ${i + 1}. místě u ${x} z ${n} otázek, pozice nejsou vyvážené`); });
  }
  return chyby;
}

/**
 * Kontrola dat kurzu. Vrací pole chyb (prázdné = v pořádku).
 * `ref` = množiny existujících id: explainers, kauzy, indikatory, clanky.
 */
export function validujKurz(data, ref = {}) {
  const chyby = [];
  const moduly = data?.moduly;
  if (!Array.isArray(moduly) || moduly.length === 0) return ['kurz nemá žádné moduly'];
  const ids = new Set();
  moduly.forEach((m, mi) => {
    const kde = `modul ${m.id || mi + 1}`;
    if (!m.id || !/^[a-z0-9-]+$/.test(m.id)) chyby.push(`${kde}: neplatné id`);
    if (ids.has(m.id)) chyby.push(`${kde}: duplicitní id`);
    ids.add(m.id);
    if (m.cislo !== mi + 1) chyby.push(`${kde}: cislo ${m.cislo} neodpovídá pořadí ${mi + 1}`);
    for (const pole of ['nazev', 'podtitul']) if (!m[pole]) chyby.push(`${kde}: chybí ${pole}`);
    if (!Array.isArray(m.lekce) || m.lekce.length < 3) chyby.push(`${kde}: lekce má méně než 3 oddíly`);

    const zdroje = m.zdroje || [];
    if (zdroje.length < 5) chyby.push(`${kde}: méně než 5 zdrojů`);
    const zdrojIds = new Set();
    for (const z of zdroje) {
      if (!Number.isInteger(z.id)) chyby.push(`${kde}: zdroj bez číselného id`);
      if (zdrojIds.has(z.id)) chyby.push(`${kde}: duplicitní zdroj ${z.id}`);
      zdrojIds.add(z.id);
      if (!/^https?:\/\//.test(z.url || '')) chyby.push(`${kde}: zdroj ${z.id} nemá URL`);
      if (!z.titul) chyby.push(`${kde}: zdroj ${z.id} nemá titul`);
    }

    // Každý odkaz [n] v textu musí mířit na existující zdroj.
    const texty = [
      ...(m.lekce || []).flatMap(o => o.odstavce || []),
      ...(m.kviz || []).flatMap(q => q.vysvetleni || ''),
      ...(m.lekce || []).flatMap(o => [...(Array.isArray(o.shrnuti) ? o.shrnuti : []), ...(Array.isArray(o.kontrola) ? o.kontrola : []).flatMap(k => k?.vysvetleni || [])]),
      m.pripad?.text || '', m.pripad?.lekce || '',
      ...(m.omyly || []).map(o => o.realita || ''),
      ...Object.values(m.v_praxi || {}).flat(),
    ];
    for (const t of texty) {
      for (const [, obsah] of String(t).matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)) {
        for (const c of obsah.split(/\s*,\s*/)) {
          if (!zdrojIds.has(Number(c))) chyby.push(`${kde}: odkaz [${c}] nemá zdroj`);
        }
      }
    }
    // Každá značka {{modul#lekce|text}} musí mířit na existující modul a lekci.
    for (const t of texty) {
      for (const z of znackyLekci(t)) {
        const cil = moduly.find(x => x.id === z.modul);
        if (!cil) chyby.push(`${kde}: odkaz na neznámý modul „${z.modul}“`);
        else if (z.lekce !== null && (z.lekce < 1 || z.lekce > (cil.lekce || []).length)) chyby.push(`${kde}: odkaz na lekci ${z.lekce} modulu „${z.modul}“, která neexistuje`);
      }
      if (/\{\{|\}\}/.test(bezZnacek(t))) chyby.push(`${kde}: poškozená značka odkazu na lekci`);
    }
    for (const k of m.klicova_cisla || []) {
      if (!zdrojIds.has(k.zdroj)) chyby.push(`${kde}: klíčové číslo „${k.hodnota}“ bez zdroje`);
    }
    for (const o of m.omyly || []) {
      if (o.zdroj !== undefined && !zdrojIds.has(o.zdroj)) chyby.push(`${kde}: omyl odkazuje na neexistující zdroj`);
    }

    const kviz = m.kviz || [];
    if (kviz.length !== 5) chyby.push(`${kde}: kvíz nemá 5 otázek`);
    kviz.forEach((q, qi) => {
      if (!Array.isArray(q.moznosti) || q.moznosti.length !== 4) chyby.push(`${kde}: otázka ${qi + 1} nemá 4 možnosti`);
      if (!Number.isInteger(q.spravne) || q.spravne < 0 || q.spravne >= (q.moznosti?.length || 0)) {
        chyby.push(`${kde}: otázka ${qi + 1} má neplatnou správnou odpověď`);
      }
      if (!q.vysvetleni) chyby.push(`${kde}: otázka ${qi + 1} nemá vysvětlení`);
    });
    for (const c of chybyUceni(m)) chyby.push(`${kde}: ${c}`);

    for (const skupina of ['management', 'urady', 'novinari']) {
      if (!Array.isArray(m.v_praxi?.[skupina]) || m.v_praxi[skupina].length === 0) {
        chyby.push(`${kde}: v_praxi.${skupina} je prázdné`);
      }
    }

    const nav = m.navazujici || {};
    const over = (pole, mnozina, popis) => {
      if (!mnozina) return;
      for (const id of nav[pole] || []) if (!mnozina.has(id)) chyby.push(`${kde}: ${popis} „${id}“ neexistuje`);
    };
    over('explainers', ref.explainers, 'explainer');
    over('kauzy', ref.kauzy, 'kauza');
    over('indikatory', ref.indikatory, 'indikátor');
    over('clanky', ref.clanky, 'článek');
    if (m.pripad?.kauza_id && ref.kauzy && !ref.kauzy.has(m.pripad.kauza_id)) {
      chyby.push(`${kde}: případová kauza „${m.pripad.kauza_id}“ neexistuje`);
    }
  });
  return chyby;
}

// ---- Videa k lekcím (data/kurz-videa.json, soubory ve Vercel Blob) ----

/** Videa jedné lekce v pořadí podle id (L1-a, L1-b, …). `lekce` je pořadí od 1. */
export function videaLekce(manifest, modulId, lekce) {
  return (manifest?.videa || [])
    .filter(v => v.modul === modulId && v.lekce === lekce && /^https:\/\//.test(v.url || ''))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
}

export function delkaVidea(s) {
  const n = Math.max(0, Math.round(Number(s) || 0));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}

/** HTML jednoho videa: přehrávač bez přednačtení, popisek a textový přepis komentáře. */
export function videoHtml(v) {
  const prepis = (v.prepis || []).map(p => `<p>${escapeHtml(p)}</p>`).join('');
  return `<figure class="kur-video">
      <video controls preload="none" playsinline${v.poster ? ` poster="${escapeHtml(v.poster)}"` : ''} src="${escapeHtml(v.url)}"></video>
      <figcaption><strong>${escapeHtml(v.nazev)}</strong> · ${delkaVidea(v.delka_s)}${v.poznamka ? `<br><span class="kur-video-poznamka">${escapeHtml(v.poznamka)}</span>` : ''}</figcaption>
      ${prepis ? `<details class="kur-video-prepis"><summary>Přepis komentáře</summary>${prepis}</details>` : ''}
    </figure>`;
}

/* ---------- Kroky modulu (jedna lekce na obrazovku) ---------- */

export const KLIC_KROKY = 'hspa-kurz-kroky';

/** Čas lekce do osnovy: „video 4 min nebo text 1 min“. */
export function popisLekce(videa, slov) {
  return videa.length || slov ? casKratce({ video: secti(videa), cteni: slov / SLOV_ZA_MINUTU }).join(' ') : '';
}

/**
 * Kroky, kterými čtenář modul prochází: přehled, lekce, souvislosti, kvíz.
 * Každý krok je jedna obrazovka; id jde do adresy (?k=<id>).
 */
export function krokyModulu(modul, manifest) {
  const kroky = [{ id: 'prehled', typ: 'prehled', nazev: 'Přehled modulu', popis: '' }];
  (modul.lekce || []).forEach((l, i) => {
    const videa = videaLekce(manifest, modul.id, i + 1);
    const slov = pocetSlov((l.odstavce || []).join(' '));
    kroky.push({ id: `l${i + 1}`, typ: 'lekce', lekce: i + 1, nazev: l.nadpis, popis: popisLekce(videa, slov), cas: { video: secti(videa), cteni: slov / SLOV_ZA_MINUTU }, otazka: l.otazka || '', videa });
  });
  const casti = [];
  if ((modul.omyly || []).length) casti.push('omyly');
  if (modul.pripad) casti.push('případ');
  casti.push('praxe');
  const nazev = casti.join(', ');
  kroky.push({ id: 'praxe', typ: 'praxe', nazev: nazev.charAt(0).toUpperCase() + nazev.slice(1), popis: '' });
  kroky.push({ id: 'kviz', typ: 'kviz', nazev: 'Kvíz a certifikát', popis: `${(modul.kviz || []).length} otázek` });
  return kroky;
}

/** Platné id kroku, jinak přehled. */
export function platnyKrok(kroky, id) {
  return kroky.some(k => k.id === id) ? id : kroky[0].id;
}

/** Uložený stav kroků: { [modulId]: { krok, videne: [id kroků] } }. Vadná data = prázdný stav. */
export function nactiKroky(storage) {
  try {
    const o = JSON.parse(storage?.getItem(KLIC_KROKY) || '{}');
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    const cisty = {};
    for (const [m, s] of Object.entries(o)) {
      if (!s || typeof s !== 'object') continue;
      cisty[m] = { krok: typeof s.krok === 'string' ? s.krok : '', videne: Array.isArray(s.videne) ? s.videne.filter(x => typeof x === 'string') : [] };
    }
    return cisty;
  } catch { return {}; }
}

/**
 * Nový stav po otevření kroku (nemění vstup). Přehled modulu uloženou pozici
 * nepřepisuje, jinak by návrat na vstupní stránku modulu smazal „Pokračovat“.
 */
export function zapisKrok(stav, modulId, krokId) {
  const s = stav[modulId] || { krok: '', videne: [] };
  return { ...stav, [modulId]: { krok: krokId === 'prehled' && s.krok ? s.krok : krokId, videne: s.videne.includes(krokId) ? s.videne : [...s.videne, krokId] } };
}

/**
 * Kde čtenář skončil: { modul, krok, nazev }, nebo null, když ještě nezačal (nebo má hotovo všechno).
 * Úložiště nemá časy, proto platí naposledy začatý nedokončený modul (pořadí klíčů = pořadí prvního otevření).
 * Když žádný rozdělaný není, ale něco už hotové je, vrací první krok dalšího nehotového modulu.
 */
export function posledniMisto(moduly, kroky, postup, odemceno) {
  const dostupne = (moduly || []).filter((m, i) => jeOdemceno(i, odemceno) && !jeHotovo(postup, m));
  const misto = (m, krok) => ({ modul: m.id, krok, nazev: krokyModulu(m, null).find(k => k.id === krok)?.nazev || m.nazev });
  for (const id of Object.keys(kroky || {}).reverse()) {
    const m = dostupne.find(x => x.id === id);
    const krok = kroky[id].krok;
    if (m && krok !== 'prehled' && krokyModulu(m, null).some(k => k.id === krok)) return misto(m, krok);
  }
  return pocetHotovych(postup, moduly) && dostupne.length ? misto(dostupne[0], 'l1') : null;
}

/**
 * Jeden přehrávač na lekci se seznamem videí. Video se mění bez načtení
 * stránky (src/kurz.js), po dohrání naskočí další. Rozbaluje ho tlačítko „Pustit video“.
 */
export function prehravacHtml(videa) {
  if (!videa.length) return '';
  const v = videa[0];
  const prepis = x => (x.prepis || []).map(p => `<p>${escapeHtml(p)}</p>`).join('');
  const seznam = videa.length > 1 ? `
      <ol class="kur-playlist" aria-label="Videa k lekci">${videa.map((x, i) => `
        <li><button type="button" class="kur-playlist-polozka" data-video="${i}"${i === 0 ? ' aria-current="true"' : ''}>
          <span class="kur-playlist-cislo" aria-hidden="true">${i + 1}</span>
          <span class="kur-playlist-nazev">${escapeHtml(x.nazev)}</span>
          <span class="kur-playlist-delka">${delkaVidea(x.delka_s)}</span>
        </button></li>`).join('')}
      </ol>` : '';
  return `<div class="kur-prehravac" data-prehravac>
      <video controls preload="none" playsinline${v.poster ? ` poster="${escapeHtml(v.poster)}"` : ''} src="${escapeHtml(v.url)}"></video>
      <p class="kur-prehravac-titul" data-titul aria-live="polite"><strong>${escapeHtml(v.nazev)}</strong> · ${delkaVidea(v.delka_s)}</p>
      ${seznam}
      <details class="kur-video-prepis"><summary>Přepis komentáře</summary><div data-prepis>${prepis(v)}</div></details>
    </div>`;
}

/* ---------- Mapa modulu (klikací schéma na přehledu) ---------- */

/**
 * Kontrola mapy modulu. Vrací pole chyb (prázdné = v pořádku).
 * Mapa: { modul, titul, popis, radky: [{ stitek?, uzly: [id] }], uzly: { id: { nazev, hodnota?, lekce, popis, citace } }, hrany: [{ z, do, popis? }] }
 * Každý uzel patří k lekci a jeho `citace` musí být doslova v textu té lekce.
 */
export function validujMapu(mapa, modul) {
  const chyby = [];
  const err = s => chyby.push(`${mapa?.modul || '?'}: ${s}`);
  if (!mapa || typeof mapa !== 'object') return ['mapa není objekt'];
  if (mapa.modul !== modul.id) err('pole modul nesedí');
  for (const k of ['titul', 'popis']) if (typeof mapa[k] !== 'string' || !mapa[k].trim()) err(`chybí ${k}`);
  if ((mapa.titul || '').length > 70) err('titul je delší než 70 znaků');
  if ((mapa.popis || '').length > 200) err('popis je delší než 200 znaků');
  const uzly = mapa.uzly && typeof mapa.uzly === 'object' ? mapa.uzly : {};
  const ids = Object.keys(uzly);
  if (ids.length < 6 || ids.length > 12) err(`uzlů má být 6 až 12, je ${ids.length}`);
  const radky = Array.isArray(mapa.radky) ? mapa.radky : [];
  if (radky.length < 3 || radky.length > 5) err(`řádků má být 3 až 5, je ${radky.length}`);
  const vRadcich = [];
  radky.forEach((r, i) => {
    const u = Array.isArray(r?.uzly) ? r.uzly : [];
    if (u.length < 1 || u.length > 3) err(`řádek ${i + 1}: 1 až 3 uzly, je ${u.length}`);
    if (r?.stitek !== undefined && (typeof r.stitek !== 'string' || r.stitek.length > 28)) err(`řádek ${i + 1}: štítek nejvýš 28 znaků`);
    vRadcich.push(...u);
  });
  for (const id of ids) if (vRadcich.filter(x => x === id).length !== 1) err(`uzel ${id} má být v řádcích právě jednou`);
  for (const id of vRadcich) if (!uzly[id]) err(`řádky odkazují na neznámý uzel ${id}`);
  const lekce = modul.lekce || [];
  const text = i => bezZnacek((lekce[i - 1]?.odstavce || []).join('\n'));
  const pokryte = new Set();
  for (const [id, u] of Object.entries(uzly)) {
    if (!/^[a-z0-9-]+$/.test(id)) err(`uzel ${id}: id jen malá písmena, číslice a pomlčky`);
    if (typeof u.nazev !== 'string' || !u.nazev.trim() || u.nazev.length > 34) err(`uzel ${id}: název 1 až 34 znaků`);
    if (u.hodnota !== undefined && (typeof u.hodnota !== 'string' || u.hodnota.length > 16)) err(`uzel ${id}: hodnota nejvýš 16 znaků`);
    if (typeof u.popis !== 'string' || u.popis.length < 30 || u.popis.length > 240) err(`uzel ${id}: popis 30 až 240 znaků`);
    if (!Number.isInteger(u.lekce) || u.lekce < 1 || u.lekce > lekce.length) { err(`uzel ${id}: lekce mimo rozsah`); continue; }
    pokryte.add(u.lekce);
    if (typeof u.citace !== 'string' || u.citace.length < 20) err(`uzel ${id}: citace aspoň 20 znaků`);
    else if (!text(u.lekce).includes(u.citace)) err(`uzel ${id}: citace není doslova v textu lekce ${u.lekce}`);
    else if (u.hodnota) {
      const cisla = u.hodnota.match(/\d+(?:[,.]\d+)?/g) || [];
      // Číslo stojí v citaci číslicí, nebo jako číslovka do dvaceti slovem („je čtrnáct“ → 14).
      for (const c of cisla) if (!u.citace.includes(c) && !cislovkyV(u.citace).includes(c)) err(`uzel ${id}: číslo ${c} z hodnoty není v citaci`);
    }
  }
  lekce.forEach((_, i) => { if (!pokryte.has(i + 1)) err(`lekce ${i + 1} nemá v mapě žádný uzel`); });
  const hrany = Array.isArray(mapa.hrany) ? mapa.hrany : [];
  if (hrany.length < ids.length - 3) err('hran je málo, mapa má ukazovat vztahy');
  const radekUzlu = id => radky.findIndex(r => (r.uzly || []).includes(id));
  for (const h of hrany) {
    if (!uzly[h?.z] || !uzly[h?.do] || h.z === h.do) { err(`hrana ${h?.z} → ${h?.do}: neznámý nebo stejný uzel`); continue; }
    if (h.popis !== undefined && (typeof h.popis !== 'string' || h.popis.length > 20)) err(`hrana ${h.z} → ${h.do}: popis nejvýš 20 znaků`);
    const d = Math.abs(radekUzlu(h.z) - radekUzlu(h.do));
    if (d > 1) err(`hrana ${h.z} → ${h.do}: jen mezi sousedními řádky nebo v jednom řádku`);
    if (d === 0) {
      const r = radky[radekUzlu(h.z)].uzly;
      if (Math.abs(r.indexOf(h.z) - r.indexOf(h.do)) !== 1) err(`hrana ${h.z} → ${h.do}: v řádku jen mezi sousedy`);
    }
  }
  return chyby;
}

/* ---------- Mapa kurzu (úvodní stránka) ---------- */

// Mapa celého kurzu na úvodní stránce: všechny moduly jako jeden obrázek.
// Uzly, které v datech nejsou, se vynechají i s hranami a prázdnými řádky.
// Řádek má nejvýš tři uzly (na šířce 390 px by čtvrtý nebyl čitelný) a hrana vede
// jen mezi sousedními řádky nebo sousedy v řádku; třetí prvek hrany je popisek.
// Vazby přes víc řádků (šipka by vedla přes cizí uzly) jsou v `souvisi`
// a ukážou se jako odkaz v detailu uzlu.
export const MAPA_KURZU = {
  radky: [
    { stitek: 'Kdo a za co', uzly: ['penize', 'uhrady', 'kdo-rozhoduje'] },
    { stitek: 'Péče', uzly: ['leky-technologie', 'sit-dostupnost', 'primarni-pece-prevence'] },
    { stitek: 'Zdraví populace', uzly: ['verejne-zdravi', 'prevence-mimo-ordinaci', 'determinanty-zdravi'] },
    { stitek: 'Čísla a měření', uzly: ['epidemiologie-nakazy', 'epidemiologie-cisla', 'mereni-vykonu'] },
    { stitek: 'Kvalita a změna', uzly: ['kvalita-bezpeci', 'jak-vznika-zmena'] },
    { stitek: 'Nové metody a zájmy', uzly: ['inovace', 'stret-zajmu'] },
  ],
  hrany: [
    ['penize', 'uhrady', 'co se rozděluje'],
    ['kdo-rozhoduje', 'uhrady', 'kdo o nich jedná'],
    ['uhrady', 'leky-technologie', 'úhrada léků'],
    ['uhrady', 'sit-dostupnost', 'úhrady tvoří síť'],
    ['kdo-rozhoduje', 'sit-dostupnost', 'kdo za síť odpovídá'],
    ['sit-dostupnost', 'primarni-pece-prevence', 'první kontakt'],
    ['primarni-pece-prevence', 'prevence-mimo-ordinaci', 'patra prevence'],
    ['primarni-pece-prevence', 'determinanty-zdravi', 'co ordinace nezmění'],
    ['verejne-zdravi', 'prevence-mimo-ordinaci', 'hygiena dozírá'],
    ['prevence-mimo-ordinaci', 'determinanty-zdravi', 'koho rizika zasahují'],
    ['verejne-zdravi', 'epidemiologie-nakazy', 'hlášení a karanténa'],
    ['determinanty-zdravi', 'epidemiologie-cisla', 'poměr a rozdíl'],
    ['determinanty-zdravi', 'mereni-vykonu', 'odvratitelná úmrtí'],
    ['epidemiologie-nakazy', 'epidemiologie-cisla', 'jak ta čísla číst'],
    ['mereni-vykonu', 'epidemiologie-cisla', 'stejné míry podrobně'],
    ['epidemiologie-cisla', 'kvalita-bezpeci', 'počet a jmenovatel'],
    ['mereni-vykonu', 'jak-vznika-zmena', 'z dat k rozhodnutí'],
    ['kvalita-bezpeci', 'inovace', 'pilot a jeho měření'],
    ['jak-vznika-zmena', 'stret-zajmu', 'kdo do změny mluví'],
    ['stret-zajmu', 'inovace', 'výrobce a odborník'],
  ],
  souvisi: [
    ['kdo-rozhoduje', 'stret-zajmu'],
    ['leky-technologie', 'inovace'],
  ],
};
/** Kontrola rozvržení mapy kurzu proti modulům. Vrací pole chyb (prázdné = v pořádku). */
export function validujMapuKurzu(mapa, moduly) {
  const chyby = [];
  const ids = new Set((moduly || []).map(m => m.id));
  const vRadcich = (mapa?.radky || []).flatMap(r => r.uzly || []);
  for (const id of ids) if (vRadcich.filter(x => x === id).length !== 1) chyby.push(`modul ${id} má být v mapě kurzu právě jednou`);
  for (const id of vRadcich) if (!ids.has(id)) chyby.push(`mapa kurzu odkazuje na neznámý modul ${id}`);
  (mapa?.radky || []).forEach((r, i) => {
    if (!r.stitek || r.stitek.length > 28) chyby.push(`řádek ${i + 1}: štítek 1 až 28 znaků`);
    if (!Array.isArray(r.uzly) || r.uzly.length < 1 || r.uzly.length > 3) chyby.push(`řádek ${i + 1}: 1 až 3 moduly`);
  });
  const radek = id => (mapa?.radky || []).findIndex(r => (r.uzly || []).includes(id));
  for (const [z, d, popis] of mapa?.hrany || []) {
    if (!ids.has(z) || !ids.has(d) || z === d) { chyby.push(`hrana ${z} → ${d}: neznámý nebo stejný modul`); continue; }
    if (popis !== undefined && (typeof popis !== 'string' || !popis.trim() || popis.length > 22)) chyby.push(`hrana ${z} → ${d}: popisek 1 až 22 znaků`);
    const rozdil = Math.abs(radek(z) - radek(d));
    if (rozdil > 1) chyby.push(`hrana ${z} → ${d}: jen mezi sousedními řádky`);
    if (rozdil === 0) { const u = mapa.radky[radek(z)].uzly; if (Math.abs(u.indexOf(z) - u.indexOf(d)) !== 1) chyby.push(`hrana ${z} → ${d}: v řádku jen mezi sousedy`); }
  }
  for (const [a, b] of mapa?.souvisi || []) if (!ids.has(a) || !ids.has(b) || a === b) chyby.push(`souvisi ${a} ↔ ${b}: neznámý nebo stejný modul`);
  return chyby;
}

/* ---------- Obrázky v textu lekcí (data/kurz-grafiky.json, src/kurz-grafika.js) ---------- */

export const TYPY_OBRAZKU = ['sloupce', 'rozpad', 'tok', 'osa', 'vypocet', 'karty', 'tabulka', 'cislo', 'organigram', 'cesta', 'stupne'];

const jeText = (v, max = 400) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const jeCislo = v => typeof v === 'number' && Number.isFinite(v);
const volText = (v, max = 400) => v === undefined || v === null || jeText(v, max);
const rozsah = (a, min, max) => Array.isArray(a) && a.length >= min && a.length <= max;

// Tvar pole `data` podle typu. Vrací pole chyb (bez předpony).
const TVAR_OBRAZKU = {
  sloupce(d) {
    const ch = [];
    if (!rozsah(d.bars, 1, 8)) return ['sloupce: 1 až 8 sloupců (bars)'];
    d.bars.forEach((b, i) => {
      if (!jeText(b?.label, 80)) ch.push(`sloupce: sloupec ${i + 1} nemá popisek (label)`);
      if (!jeCislo(b?.value) || b.value < 0) ch.push(`sloupce: sloupec ${i + 1} nemá nezápornou číselnou hodnotu (value)`);
      if (!jeText(b?.text, 60)) ch.push(`sloupce: sloupec ${i + 1} nemá text hodnoty (text)`);
      if (b?.inner !== undefined) {
        if (!jeText(b.inner?.label, 80) || !jeCislo(b.inner?.value) || !jeText(b.inner?.text, 60)) ch.push(`sloupce: sloupec ${i + 1} má neúplný vnořený pruh (inner: label, value, text)`);
        else if (jeCislo(b.value) && b.inner.value > b.value) ch.push(`sloupce: sloupec ${i + 1} má vnořený pruh větší než celek`);
      }
    });
    if (!volText(d.note, 400)) ch.push('sloupce: note má být text');
    return ch;
  },
  rozpad(d) {
    const ch = [];
    const t = d.total;
    if (!t || !jeText(t.label, 80) || !jeText(t.text, 60) || !jeCislo(t.value) || t.value <= 0) ch.push('rozpad: total potřebuje label, text a kladné value');
    if (!rozsah(d.parts, 1, 6)) return [...ch, 'rozpad: 1 až 6 částí (parts)'];
    let soucet = 0;
    d.parts.forEach((p, i) => {
      if (!jeText(p?.label, 80) || !jeText(p?.text, 60) || !jeCislo(p?.value) || p.value < 0) ch.push(`rozpad: část ${i + 1} potřebuje label, text a nezáporné value`);
      else soucet += p.value;
    });
    if (t && jeCislo(t.value) && soucet > t.value * 1.0005) ch.push('rozpad: části se sčítají nad celek');
    if (!volText(d.note, 400)) ch.push('rozpad: note má být text');
    if (!volText(d.zbytek, 80)) ch.push('rozpad: zbytek (popisek nepojmenované části) má být krátký text');
    return ch;
  },
  tok(d) {
    const ch = [];
    if (!rozsah(d.nodes, 2, 9)) return ['tok: 2 až 9 uzlů (nodes)'];
    const ids = new Set();
    const mista = new Set();
    d.nodes.forEach((n, i) => {
      if (!jeText(String(n?.id ?? ''), 40) || ids.has(n.id)) ch.push(`tok: uzel ${i + 1} nemá jedinečné id`);
      ids.add(n?.id);
      if (!jeText(n?.label, 60)) ch.push(`tok: uzel ${i + 1} nemá popisek (label)`);
      if (!volText(n?.sub, 80)) ch.push(`tok: uzel ${i + 1} má špatné sub`);
      if (!Number.isInteger(n?.col) || n.col < 0 || n.col > 3 || !Number.isInteger(n?.row) || n.row < 0 || n.row > 2) ch.push(`tok: uzel ${i + 1} má být v mřížce col 0–3 × row 0–2`);
      else { const k = `${n.col}:${n.row}`; if (mista.has(k)) ch.push(`tok: dva uzly na stejném místě (${k})`); mista.add(k); }
    });
    if (!Array.isArray(d.edges) || !d.edges.length) ch.push('tok: chybí šipky (edges)');
    for (const h of d.edges || []) {
      if (!ids.has(h?.from) || !ids.has(h?.to) || h.from === h.to) ch.push(`tok: šipka ${h?.from} → ${h?.to} vede z neznámého nebo do stejného uzlu`);
      if (!volText(h?.label, 30)) ch.push(`tok: popisek šipky ${h?.from} → ${h?.to} nejvýš 30 znaků`);
    }
    return ch;
  },
  organigram(d) {
    const ch = [];
    if (!rozsah(d.nodes, 2, 9)) return ['organigram: 2 až 9 uzlů (nodes)'];
    const podle = new Map();
    d.nodes.forEach((n, i) => {
      if (!jeText(String(n?.id ?? ''), 40) || podle.has(n.id)) ch.push(`organigram: uzel ${i + 1} nemá jedinečné id`);
      podle.set(n?.id, n);
      if (!jeText(n?.label, 60)) ch.push(`organigram: uzel ${i + 1} nemá popisek (label)`);
      if (!volText(n?.sub, 80)) ch.push(`organigram: uzel ${i + 1} má špatné sub`);
      if (n?.level !== undefined && (!Number.isInteger(n.level) || n.level < 0 || n.level > 3)) ch.push(`organigram: uzel ${i + 1} má level mimo 0–3`);
    });
    const naUrovni = {};
    for (const n of d.nodes) {
      if (n?.parent !== undefined && !podle.has(n.parent)) { ch.push(`organigram: uzel ${n.id} má neznámého rodiče ${n.parent}`); continue; }
      let h = 0; let x = n; const videno = new Set();
      while (x && x.parent !== undefined && !Number.isInteger(x.level)) {
        if (videno.has(x.id)) { ch.push(`organigram: uzel ${n.id} je v kruhu`); h = 0; break; }
        videno.add(x.id); x = podle.get(x.parent); h++;
      }
      if (x && Number.isInteger(x.level)) h += x.level;
      if (h > 3) ch.push(`organigram: uzel ${n.id} je hlouběji než 4 úrovně`);
      naUrovni[h] = (naUrovni[h] || 0) + 1;
    }
    for (const [u, n] of Object.entries(naUrovni)) if (n > 4) ch.push(`organigram: úroveň ${Number(u) + 1} má víc než 4 uzly`);
    if (!d.nodes.some(n => n?.parent !== undefined) && !(d.edges || []).length) ch.push('organigram: uzly nejsou ničím spojené (parent nebo edges)');
    for (const h of d.edges || []) {
      if (!podle.has(h?.from) || !podle.has(h?.to) || h.from === h.to) ch.push(`organigram: vazba ${h?.from} → ${h?.to} vede z neznámého nebo do stejného uzlu`);
      if (!volText(h?.label, 30)) ch.push(`organigram: popisek vazby ${h?.from} → ${h?.to} nejvýš 30 znaků`);
    }
    return ch;
  },
  cesta(d) {
    const ch = [];
    if (d.svisle !== undefined && d.svisle !== true) ch.push('cesta: svisle smí být jen true');
    if (!rozsah(d.stops, 3, d.svisle ? 7 : 5)) return [...ch, `cesta: 3 až ${d.svisle ? 7 : 5} stanovišť (stops)`];
    d.stops.forEach((s, i) => {
      if (!jeText(s?.label, 60) || !volText(s?.sub, 120)) ch.push(`cesta: stanoviště ${i + 1} potřebuje label (a sub jako text)`);
      if (s?.znacka !== undefined && (!d.svisle || !jeText(s.znacka, 40))) ch.push(`cesta: znacka u stanoviště ${i + 1} má být text do 40 znaků a jen u svislé cesty`);
    });
    if (!volText(d.note, 400)) ch.push('cesta: note má být text');
    if (d.token !== undefined && !jeText(d.token?.label, 40)) ch.push('cesta: token potřebuje label');
    return ch;
  },
  osa(d) {
    const ch = [];
    if (!rozsah(d.points, 2, 5)) return ['osa: 2 až 5 bodů (points)'];
    d.points.forEach((p, i) => { if (!jeText(p?.date, 40) || !jeText(p?.label, 120)) ch.push(`osa: bod ${i + 1} potřebuje date a label`); });
    return ch;
  },
  stupne(d) {
    const ch = [];
    if (!['schody', 'pyramida', 'skala'].includes(d.variant)) ch.push('stupne: variant má být schody, pyramida nebo skala');
    if (!rozsah(d.steps, 3, 5)) return [...ch, 'stupne: 3 až 5 stupňů (steps)'];
    // Barevný semafor (značení potravin A až E) je jediná povolená barevná rampa a jen u škály o pěti stupních.
    if (d.ramp !== undefined && (d.ramp !== 'semafor' || d.variant !== 'skala' || d.steps.length !== 5)) ch.push('stupne: ramp smí být jen "semafor" u varianty skala s pěti stupni');
    d.steps.forEach((s, i) => { if (!jeText(s?.label, 80) || !volText(s?.sub, 160) || !volText(s?.tag, 12)) ch.push(`stupne: stupeň ${i + 1} potřebuje label (sub a tag jako text)`); });
    return ch;
  },
  vypocet(d) {
    const ch = [];
    if (!rozsah(d.lines, 2, 4)) return ['vypocet: 2 až 4 řádky (lines)'];
    d.lines.forEach((l, i) => { if (!jeText(l?.text, 120) || !volText(l?.note, 120)) ch.push(`vypocet: řádek ${i + 1} potřebuje text (a note jako text)`); });
    if (d.lines[d.lines.length - 1]?.result !== true) ch.push('vypocet: poslední řádek má mít result: true');
    return ch;
  },
  karty(d) {
    const ch = [];
    if (!rozsah(d.cards, 2, 6)) return ['karty: 2 až 6 karet (cards)'];
    d.cards.forEach((c, i) => {
      if (!volText(c?.title, 80) || !volText(c?.value, 40) || !volText(c?.text, 240)) ch.push(`karty: karta ${i + 1} má špatný text`);
      if (!c || (!c.title && !c.value && !c.text)) ch.push(`karty: karta ${i + 1} je prázdná`);
    });
    if (!volText(d.note, 400)) ch.push('karty: note má být text');
    return ch;
  },
  tabulka(d) {
    const ch = [];
    if (!rozsah(d.rows, 1, 6)) return ['tabulka: 1 až 6 řádků (rows)'];
    const sloupcu = Array.isArray(d.rows[0]) ? d.rows[0].length : 0;
    if (sloupcu < 2 || sloupcu > 4) ch.push('tabulka: 2 až 4 sloupce');
    d.rows.forEach((r, i) => {
      if (!Array.isArray(r) || r.length !== sloupcu) ch.push(`tabulka: řádek ${i + 1} má jiný počet buněk`);
      else if (!r.every(b => typeof b === 'string' && b.length <= 80)) ch.push(`tabulka: řádek ${i + 1} má mít krátké textové buňky`);
    });
    // Roh nad sloupcem s názvy řádků smí zůstat prázdný.
    if (d.head !== undefined && (!Array.isArray(d.head) || d.head.length !== sloupcu || !d.head.every((h, i) => typeof h === 'string' && h.length <= 40 && (i === 0 || h.trim())))) ch.push('tabulka: head má mít stejný počet textových buněk jako řádky');
    if (d.mobil !== undefined && (d.mobil !== 'karty' || !d.head)) ch.push('tabulka: mobil smí být jen "karty" a potřebuje head');
    if (!volText(d.note, 400)) ch.push('tabulka: note má být text');
    return ch;
  },
  cislo(d) {
    const ch = [];
    if (!jeText(d.value, 24)) ch.push('cislo: chybí value (nejvýš 24 znaků)');
    if (!jeText(d.label, 200)) ch.push('cislo: chybí label');
    if (d.items !== undefined && (!rozsah(d.items, 0, 4) || !d.items.every(x => jeText(x, 80)))) ch.push('cislo: items nejvýš 4 krátké štítky');
    return ch;
  },
};

const normCisla = s => String(s).replace(/(\d)[\s\u00a0\u202f](?=\d{3}\b)/g, '$1').replace(/\u00a0/g, ' ');
const cislaV = s => normCisla(s).match(/\d+(?:[,.]\d+)?/g) || [];

// Číslovky do dvaceti zapsané slovem. Text lekce píše malá čísla slovy („v pěti případech“),
// obrázek je vedle ostatních hodnot ukazuje číslicí. Obrázek smí použít číslici, když v textu
// téže lekce stojí odpovídající číslovka; jiné číslo než to z textu se do obrázku nedostane.
const CISLOVKY = [
  [1, 'jeden|jedna|jedno|jednu|jednoho|jedné|jednom|jedním|jednou'], [2, 'dva|dvě|dvou|dvěma'], [3, 'tři|tří|třem|třech|třemi'],
  [4, 'čtyři|čtyř|čtyřem|čtyřech|čtyřmi'], [5, 'pět|pěti'], [6, 'šest|šesti'], [7, 'sedm|sedmi'], [8, 'osm|osmi'], [9, 'devět|devíti'],
  [10, 'deset|deseti'], [11, 'jedenáct|jedenácti'], [12, 'dvanáct|dvanácti'], [13, 'třináct|třinácti'], [14, 'čtrnáct|čtrnácti'],
  [15, 'patnáct|patnácti'], [16, 'šestnáct|šestnácti'], [17, 'sedmnáct|sedmnácti'], [18, 'osmnáct|osmnácti'], [19, 'devatenáct|devatenácti'], [20, 'dvacet|dvaceti'],
].map(([n, tvary]) => [String(n), new RegExp(`(?<![a-záčďéěíňóřšťúůýž])(?:${tvary})(?![a-záčďéěíňóřšťúůýž])`, 'i')]);
/** Čísla, která text obsahuje jako číslovku slovem (jen 1 až 20). */
export const cislovkyV = s => CISLOVKY.filter(([, re]) => re.test(String(s))).map(([n]) => n);

/** Chyby jednoho obrázku proti textu jeho lekce (bez předpony). */
export function chybyObrazku(o, modul) {
  const chyby = [];
  if (!o || typeof o !== 'object') return ['obrázek není objekt'];
  const l = (modul.lekce || [])[o.lekce - 1];
  if (!Number.isInteger(o.lekce) || !l) return ['lekce neexistuje'];
  const odstavce = l.odstavce || [];
  if (!TYPY_OBRAZKU.includes(o.typ)) chyby.push(`neznámý typ ${o.typ}`);
  if (!Number.isInteger(o.po_odstavci) || o.po_odstavci < 0 || o.po_odstavci >= odstavce.length) chyby.push(`po_odstavci mimo rozsah 0..${odstavce.length - 1}`);
  if (typeof o.titulek !== 'string' || o.titulek.length < 8 || o.titulek.length > 90) chyby.push('titulek 8 až 90 znaků');
  if (typeof o.zdroj !== 'string' || !o.zdroj.trim()) chyby.push('chybí zdroj');
  if (!o.data || typeof o.data !== 'object' || Array.isArray(o.data)) { chyby.push('chybí data'); return chyby; }
  if (TVAR_OBRAZKU[o.typ]) chyby.push(...TVAR_OBRAZKU[o.typ](o.data));
  // Každé číslo v titulku a v datech musí stát v textu téže lekce, číslicí nebo číslovkou do dvaceti
  // (value, col, row, s a level jsou jen pro kreslení).
  const textLekce = bezZnacek(odstavce.join('\n'));
  const vTextu = new Set([...cislaV(textLekce), ...cislovkyV(textLekce)]);
  const texty = [];
  const projdi = v => {
    if (typeof v === 'string') texty.push(v);
    else if (Array.isArray(v)) v.forEach(projdi);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!['value', 'col', 'row', 's', 'level'].includes(k)) projdi(x);
  };
  projdi(o.data);
  if (typeof o.titulek === 'string') texty.push(o.titulek);
  for (const c of new Set(texty.flatMap(cislaV))) if (!vTextu.has(c)) chyby.push(`číslo ${c} není v textu lekce ${o.lekce}`);
  if (/(MUDr\.|prof\.|doc\.)\s+[A-ZÁ-Ž]/.test(JSON.stringify(o))) chyby.push('možné jméno osoby');
  return chyby;
}

/**
 * Kontrola obrázků jednoho modulu. Vrací pole chyb (prázdné = v pořádku).
 * obrazky: [{ lekce, po_odstavci, typ, titulek, data, zdroj, ze_scenare? }]
 */
export function validujGrafiky(obrazky, modul) {
  const chyby = [];
  if (!Array.isArray(obrazky)) return [`${modul?.id || '?'}: obrázky nejsou pole`];
  const err = s => chyby.push(`${modul.id}: ${s}`);
  const naLekci = {};
  const naMiste = {};
  obrazky.forEach((o, i) => {
    for (const c of chybyObrazku(o, modul)) err(`obrázek ${i + 1} (lekce ${o?.lekce}): ${c}`);
    if (!o || !Number.isInteger(o.lekce)) return;
    naLekci[o.lekce] = (naLekci[o.lekce] || 0) + 1;
    const k = `${o.lekce}:${o.po_odstavci}`;
    naMiste[k] = (naMiste[k] || 0) + 1;
  });
  for (const [k, n] of Object.entries(naMiste)) if (n > 1) err(`dva obrázky za stejným odstavcem (${k})`);
  for (const [l, n] of Object.entries(naLekci)) if (n > 3) err(`lekce ${l}: víc než 3 obrázky`);
  return chyby;
}

/* ---------- Výzvy „Vyzkoušejte si“ pod textem lekce (data/kurz-nastroje.json) ---------- */

export const DRUHY_NASTROJU = { kalkulacka: 'Kalkulačka', mapa: 'Mapa', model: 'Model', vyhledavac: 'Vyhledávač', data: 'Data', dokument: 'Dokument', hra: 'Hra' };
/** Jediný cíl mimo web: výuková aplikace Nedovařený tapír (adresy za #/). */
export const TAPIR_URL = 'https://www.nedovarenytapir.cz/#/';
/** Stránky pod heslem (middleware.js): srovnávač pojišťoven. Do výzev nepatří. */
export const jePodHeslem = href => /^pojistovn(y|a)([-.?#]|$)/.test(String(href || ''));

const ODKAZ_STRANKY = /\b([a-z0-9][a-z0-9_-]*\.html(?:[?#][A-Za-z0-9_=&%.-]+)?)/g;
const jeTapir = href => typeof href === 'string' && href.startsWith(TAPIR_URL) && /^[a-z0-9/?=_-]+$/i.test(href.slice(TAPIR_URL.length));
const idIndikatoru = href => /^indicator\.html\?id=([a-z0-9_]+)/.exec(href)?.[1] || /^indikator-([a-z0-9_]+)\.html/.exec(href)?.[1] || null;

/** Výzvy jedné lekce (lekce = pořadí od 1). */
export function nastrojeLekce(nastroje, modulId, lekce) {
  return (nastroje?.moduly?.[modulId] || []).filter(n => n.lekce === lekce);
}

/**
 * Blok „Vyzkoušejte si“. Adresa stránky webu napsaná ve výzvě se stane odkazem;
 * `nazvyIndikatoru` (Map id → název) dá odkazu na indikátor lidské jméno.
 * Stránky se otevírají v nové záložce, aby čtenář nepřišel o místo v lekci.
 */
export function vyzkousejteHtml(seznam, nazvyIndikatoru = null) {
  if (!seznam?.length) return '';
  const odkazVTextu = (cele, href) => {
    if (jePodHeslem(href)) return cele;
    const id = idIndikatoru(href);
    const text = id ? `indikátor ${nazvyIndikatoru?.get?.(id) ? `„${nazvyIndikatoru.get(id)}“` : id}` : href;
    return `<a href="${href}" target="_blank" rel="noopener">${escapeHtml(text)}</a>`;
  };
  const polozka = n => `
      <li class="kur-zkus-polozka">
        <p class="kur-zkus-hlava"><span class="kur-zkus-druh">${escapeHtml(DRUHY_NASTROJU[n.druh] || 'Nástroj')}</span> <a class="kur-zkus-nazev" href="${escapeHtml(n.href)}" target="_blank" rel="noopener">${escapeHtml(n.nazev)}</a></p>
        <p class="kur-zkus-vyzva">${escapeHtml(n.vyzva).replace(ODKAZ_STRANKY, odkazVTextu)}</p>
        ${n.proc ? `<p class="kur-zkus-proc">${escapeHtml(n.proc)}</p>` : ''}
        <p class="kur-zkus-akce"><a class="kur-tlacitko kur-tlacitko--odkaz" href="${escapeHtml(n.href)}" target="_blank" rel="noopener">Otevřít${jeTapir(n.href) ? ' na webu Nedovařený tapír' : ''} <span aria-hidden="true">↗</span><span class="kur-sr"> (nová záložka)</span></a></p>
      </li>`;
  return `
    <section class="kur-zkus" aria-label="Vyzkoušejte si">
      <h3 class="kur-zkus-nadpis">Vyzkoušejte si</h3>
      <ul class="kur-zkus-seznam">${seznam.map(polozka).join('')}</ul>
    </section>`;
}

/**
 * Kontrola výzev. Vrací pole chyb (prázdné = v pořádku).
 * ref.stranky = Set souborů *.html v kořeni webu, ref.indikatory = Set id indikátorů (obojí volitelné).
 */
export function validujNastroje(nastroje, kurz, ref = {}) {
  const chyby = [];
  const moduly = new Map((kurz?.moduly || []).map(m => [m.id, m]));
  if (!nastroje?.moduly || typeof nastroje.moduly !== 'object') return ['výzvy nemají pole moduly'];
  const overStranku = (href, kde) => {
    if (jePodHeslem(href)) { chyby.push(`${kde}: stránka ${href} je pod heslem`); return; }
    const soubor = href.split(/[?#]/)[0];
    if (!/^[a-z0-9][a-z0-9_-]*\.html$/.test(soubor)) { chyby.push(`${kde}: ${href} není stránka webu`); return; }
    if (ref.stranky && !ref.stranky.has(soubor)) chyby.push(`${kde}: stránka ${soubor} v repu není`);
    const id = idIndikatoru(href);
    if (id && ref.indikatory && !ref.indikatory.has(id)) chyby.push(`${kde}: indikátor ${id} neexistuje`);
    if (soubor === 'indicator.html' && !id) chyby.push(`${kde}: indicator.html bez ?id=`);
  };
  for (const [mid, seznam] of Object.entries(nastroje.moduly)) {
    const m = moduly.get(mid);
    if (!m) { chyby.push(`${mid}: modul v kurzu není`); continue; }
    if (!Array.isArray(seznam) || !seznam.length) { chyby.push(`${mid}: prázdný seznam výzev`); continue; }
    const naLekci = {};
    seznam.forEach((n, i) => {
      const kde = `${mid} výzva ${i + 1}`;
      if (!Number.isInteger(n?.lekce) || n.lekce < 1 || n.lekce > m.lekce.length) { chyby.push(`${kde}: lekce mimo rozsah 1..${m.lekce.length}`); return; }
      naLekci[n.lekce] = (naLekci[n.lekce] || 0) + 1;
      if (typeof n.href !== 'string') chyby.push(`${kde}: chybí href`);
      else if (/^https?:/.test(n.href)) { if (!jeTapir(n.href)) chyby.push(`${kde}: vnější odkaz smí vést jen na ${TAPIR_URL}`); }
      else overStranku(n.href, kde);
      if (!jeText(n.nazev, 90) || n.nazev.length < 3) chyby.push(`${kde}: název 3 až 90 znaků`);
      if (!jeText(n.vyzva, 420) || n.vyzva.length < 40) chyby.push(`${kde}: výzva 40 až 420 znaků`);
      else {
        if (!/^\p{Lu}/u.test(n.vyzva)) chyby.push(`${kde}: výzva začíná velkým písmenem`);
        if (/[#.][a-z]+[A-Z][A-Za-z]*|\[data-|details\./.test(n.vyzva.replace(ODKAZ_STRANKY, ''))) chyby.push(`${kde}: výzva obsahuje technický selektor`);
        for (const [, href] of n.vyzva.matchAll(ODKAZ_STRANKY)) overStranku(href, `${kde} (odkaz v textu)`);
      }
      if (n.proc !== undefined && !jeText(n.proc, 160)) chyby.push(`${kde}: proc nejvýš 160 znaků`);
      if (!DRUHY_NASTROJU[n.druh]) chyby.push(`${kde}: neznámý druh ${n.druh}`);
      if (/(MUDr\.|prof\.|doc\.|Ing\.)\s+[A-ZÁ-Ž]/.test(JSON.stringify(n))) chyby.push(`${kde}: možné jméno osoby`);
    });
    for (const [l, pocet] of Object.entries(naLekci)) if (pocet > 2) chyby.push(`${mid}: lekce ${l} má víc než 2 výzvy`);
  }
  return chyby;
}

/* ---------- Úvod, závěr a cesty kurzem (data/kurz-ramec.json) ---------- */

export const KLIC_CESTA = 'hspa-kurz-cesta';
/** Stránky rámce: kurz.html?s=uvod a kurz.html?s=zaver. Nejsou to moduly. */
export const STRANKY_RAMCE = ['uvod', 'zaver'];

/**
 * Kontrola úvodu, závěru a cest. Vrací pole chyb (prázdné = v pořádku).
 * Každá položka úvodu a závěru má aspoň jednu oporu { modul, lekce, citace }, citace je doslova
 * v textu lekce a každé číslo z názvu a textu položky stojí v některé z jejích citací:
 * rámec nesmí přinést číslo ani tvrzení, které v kurzu není.
 * Pojem slovníčku (uvod.slovnicek) se smí opřít i o glosář: opora { glosar: klíč hesla, citace }.
 * Doslovnost citací z glosáře se hlídá jen s předanými hesly (`ref.glosar`, pole z data/glossary.json).
 */
export function validujRamec(ramec, kurz, ref = {}) {
  const chyby = [];
  const moduly = new Map((kurz?.moduly || []).map(m => [m.id, m]));
  const textLekce = (m, l) => bezZnacek((m.lekce?.[l - 1]?.odstavce || []).join('\n'));
  const hesla = ref.glosar ? new Map(ref.glosar.map(g => [g.key, g])) : null;
  // Opory jedné položky: citace musí stát doslova v lekci (nebo v hesle) a nést všechna čísla textu.
  const overOpory = (opory, text, kde, err, { glosar = false } = {}) => {
    const vCitacich = new Set();
    for (const op of opory) {
      if (typeof op?.citace !== 'string' || op.citace.length < 15) { err(`${kde}: citace aspoň 15 znaků`); continue; }
      if (glosar && op.glosar !== undefined) {
        const h = hesla?.get(op.glosar);
        if (hesla && !h) err(`${kde}: heslo „${op.glosar}“ v glosáři není`);
        else if (h && !`${h.full || ''}\n${h.short_def || ''}`.includes(op.citace)) err(`${kde}: citace není doslova v hesle „${op.glosar}“: „${op.citace.slice(0, 50)}…“`);
        else cislaV(op.citace).forEach(c => vCitacich.add(c));
        continue;
      }
      const m = moduly.get(op.modul);
      if (!m) { err(`${kde}: opora v neznámém modulu ${op.modul}`); continue; }
      if (!Number.isInteger(op.lekce) || op.lekce < 1 || op.lekce > m.lekce.length) { err(`${kde}: lekce ${op.lekce} modulu ${m.id} neexistuje`); continue; }
      if (!textLekce(m, op.lekce).includes(op.citace)) err(`${kde}: citace není doslova v lekci ${op.lekce} modulu ${m.id}: „${op.citace.slice(0, 50)}…“`);
      else cislaV(op.citace).forEach(c => vCitacich.add(c));
    }
    for (const c of new Set(cislaV(text))) if (!vCitacich.has(c)) err(`${kde}: číslo ${c} není v žádné citaci`);
    if (/(MUDr\.|prof\.|doc\.|Ing\.)\s+[A-ZÁ-Ž]/.test(text)) err(`${kde}: možné jméno osoby`);
  };
  for (const klic of STRANKY_RAMCE) {
    const s = ramec?.[klic];
    const err = t => chyby.push(`${klic}: ${t}`);
    if (!s || typeof s !== 'object') { err('chybí'); continue; }
    if (!jeText(s.titul, 70)) err('titul 1 až 70 znaků');
    if (!jeText(s.perex, 400)) err('perex 1 až 400 znaků');
    if (s.slovnicek !== undefined) {
      const sl = s.slovnicek;
      if (!jeText(sl?.nadpis, 90) || !volText(sl?.uvod, 300)) err('slovníček: nadpis do 90 a úvod do 300 znaků');
      if (!rozsah(sl?.pojmy, 5, 8)) err('slovníček: 5 až 8 pojmů');
      else sl.pojmy.forEach((p, i) => {
        const kde = `slovníček, pojem ${i + 1}`;
        if (!jeText(p?.pojem, 40)) err(`${kde}: pojem 1 až 40 znaků`);
        if (!jeText(p?.vyznam, 240) || p.vyznam.length < 20) err(`${kde}: význam 20 až 240 znaků`);
        if (!rozsah(p?.opory, 1, 4)) err(`${kde}: 1 až 4 opory v lekcích nebo v glosáři`);
        else overOpory(p.opory, `${p.pojem || ''} ${p.vyznam || ''}`, kde, err, { glosar: true });
      });
    }
    if (!rozsah(s.casti, 1, 8)) { err('1 až 8 částí'); continue; }
    s.casti.forEach((c, ci) => {
      if (!jeText(c?.nadpis, 90)) err(`část ${ci + 1}: chybí nadpis`);
      if (!volText(c?.uvod, 300)) err(`část ${ci + 1}: úvod nejvýš 300 znaků`);
      if (!rozsah(c?.polozky, 1, 10)) { err(`část ${ci + 1}: 1 až 10 položek`); return; }
      c.polozky.forEach((po, pi) => {
        const kde = `část ${ci + 1}, položka ${pi + 1}`;
        if (!jeText(po?.nazev, 80)) err(`${kde}: název 1 až 80 znaků`);
        if (!jeText(po?.text, 320) || po.text.length < 20) err(`${kde}: text 20 až 320 znaků`);
        if (!rozsah(po?.opory, 1, 4)) { err(`${kde}: 1 až 4 opory v textu lekcí`); return; }
        overOpory(po.opory, `${po.nazev || ''} ${po.text || ''}`, kde, err);
      });
    });
    if (s.jak_cist !== undefined && (!rozsah(s.jak_cist, 1, 6) || !s.jak_cist.every(x => jeText(x, 240) && !/\d/.test(x)))) err('jak_cist: 1 až 6 krátkých vět bez čísel');
  }
  const cesty = Array.isArray(ramec?.cesty) ? ramec.cesty : [];
  if (cesty.length < 2 || cesty.length > 10) chyby.push(`cesty: 2 až 10 rolí, je ${cesty.length}`);
  const idCest = new Set();
  for (const c of cesty) {
    const err = t => chyby.push(`cesta ${c?.id}: ${t}`);
    if (typeof c?.id !== 'string' || !/^[a-z0-9-]+$/.test(c.id) || idCest.has(c.id)) { err('id má být jedinečné, malými písmeny'); continue; }
    idCest.add(c.id);
    if (!jeText(c.nazev, 60)) err('název 1 až 60 znaků');
    if (!volText(c.poznamka, 240)) err('poznámka nejvýš 240 znaků');
    if (!rozsah(c.poradi, 3, 20)) { err('pořadí má mít 3 až 20 modulů'); continue; }
    const videne = new Set();
    for (const k of c.poradi) {
      const m = moduly.get(k?.modul);
      if (!m) { err(`neznámý modul ${k?.modul}`); continue; }
      if (videne.has(m.id)) err(`modul ${m.id} je v pořadí dvakrát`);
      videne.add(m.id);
      if (k.lekce !== undefined && (!rozsah(k.lekce, 1, m.lekce.length - 1) || !k.lekce.every(l => Number.isInteger(l) && l >= 1 && l <= m.lekce.length) || new Set(k.lekce).size !== k.lekce.length)) err(`modul ${m.id}: lekce mají být různá čísla v rozsahu modulu a ne všechny`);
    }
    for (const id of c.odlozit || []) {
      if (!moduly.has(id)) err(`odlozit: neznámý modul ${id}`);
      else if (videne.has(id)) err(`modul ${id} je v pořadí i mezi odloženými`);
    }
  }
  return chyby;
}

const lekceSlovy = l => (l.length === 1 ? `jen lekce ${l[0]}` : `jen lekce ${l.slice(0, -1).join(', ')} a ${l[l.length - 1]}`);

/**
 * Stránka úvodu nebo závěru (HTML). `cilLekce` je funkce z cilOdkazuLekce: u zamčeného modulu
 * vede odkaz na jeho přehled. Opory se ukazují jako odkazy „Modul 2, lekce 5“.
 */
export function ramecHtml(stranka, moduly, cilLekce) {
  if (!stranka) return '';
  const podleId = new Map((moduly || []).map(m => [m.id, m]));
  const odkazy = (opory) => {
    const videne = new Set();
    const cile = [];
    for (const op of opory || []) {
      const k = `${op.modul}#${op.lekce}`;
      const m = podleId.get(op.modul);
      if (!m || videne.has(k)) continue;
      videne.add(k);
      const cil = cilLekce?.(op.modul, op.lekce);
      const text = `Modul ${m.cislo}, lekce ${op.lekce}: ${m.lekce[op.lekce - 1]?.nadpis || m.nazev}`;
      cile.push(cil?.href ? `<a href="${escapeHtml(cil.href)}">${escapeHtml(text)}</a>` : escapeHtml(text));
    }
    return cile.length ? `<p class="kur-ramec-opory"><span class="kur-sr">Vykládá se v: </span>${cile.join(' · ')}</p>` : '';
  };
  const odkazyGlosar = opory => [...new Set((opory || []).map(o => o.glosar).filter(Boolean))];
  const kotvaHesla = k => k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-'); // shodu s glosářem hlídá test
  const slovnicek = stranka.slovnicek?.pojmy?.length ? `
      <section class="kur-ramec-cast" aria-labelledby="kurRamecSlovnicek">
        <h2 class="kur-h2" id="kurRamecSlovnicek">${escapeHtml(stranka.slovnicek.nadpis)}</h2>
        ${stranka.slovnicek.uvod ? `<p class="kur-ramec-uvod">${escapeHtml(stranka.slovnicek.uvod)}</p>` : ''}
        <dl class="kur-slovnicek">${stranka.slovnicek.pojmy.map((p) => {
          const cile = [
            ...[...new Map((p.opory || []).filter(o => podleId.has(o.modul)).map(o => [`${o.modul}#${o.lekce}`, o])).values()].map((o) => {
              const cil = cilLekce?.(o.modul, o.lekce);
              const text = `modul ${podleId.get(o.modul).cislo}, lekce ${o.lekce}`;
              return cil?.href ? `<a href="${escapeHtml(cil.href)}">${text}</a>` : text;
            }),
            ...odkazyGlosar(p.opory).map(k => `<a href="glosar.html#${kotvaHesla(k)}">glosář: ${escapeHtml(k)}</a>`),
          ];
          return `
          <div class="kur-slovnicek-pojem">
            <dt>${escapeHtml(p.pojem)}</dt>
            <dd>${escapeHtml(p.vyznam)} <span class="kur-slovnicek-kde">(${cile.join(', ')})</span></dd>
          </div>`;
        }).join('')}
        </dl>
      </section>` : '';
  const cast = (c, i) => `
      <section class="kur-ramec-cast" aria-labelledby="kurRamec-${i}">
        <h2 class="kur-h2" id="kurRamec-${i}">${escapeHtml(c.nadpis)}</h2>
        ${c.uvod ? `<p class="kur-ramec-uvod">${escapeHtml(c.uvod)}</p>` : ''}
        <ol class="kur-ramec-polozky">${(c.polozky || []).map(po => `
          <li class="kur-ramec-polozka">
            <h3 class="kur-ramec-nazev">${escapeHtml(po.nazev)}</h3>
            <p class="kur-ramec-text">${escapeHtml(po.text)}</p>
            ${odkazy(po.opory)}
          </li>`).join('')}
        </ol>
      </section>`;
  return `${slovnicek}${(stranka.casti || []).map(cast).join('')}${stranka.jak_cist?.length ? `
      <section class="kur-ramec-cast" aria-labelledby="kurRamecCist">
        <h2 class="kur-h2" id="kurRamecCist">Jak kurz číst</h2>
        <ul class="kur-ramec-cist">${stranka.jak_cist.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
      </section>` : ''}`;
}

/**
 * Výběr role a doporučené pořadí modulů na úvodní stránce. Jen doporučení:
 * odemykání ani certifikát se neřídí cestou. `vybrana` = id cesty nebo null.
 */
export function cestyHtml(cesty, vybrana, moduly, postup = {}) {
  if (!cesty?.length) return '';
  const podleId = new Map((moduly || []).map(m => [m.id, m]));
  const c = cesty.find(x => x.id === vybrana) || null;
  const tlacitka = cesty.map(x => `<button type="button" class="kur-cesta-role" data-cesta="${escapeHtml(x.id)}" aria-pressed="${x.id === c?.id}">${escapeHtml(x.nazev)}</button>`).join('');
  let vysledek = '<p class="kur-cesty-napoveda">Vyberte, co je vám nejblíž. Ukážeme, kterými moduly začít a co může počkat. Certifikát za celý kurz dál vyžaduje všechny moduly.</p>';
  if (c) {
    const kroky = c.poradi.map((k) => {
      const m = podleId.get(k.modul);
      if (!m) return '';
      const hotovo = jeHotovo(postup, m);
      return `<li class="kur-cesta-krok${hotovo ? ' kur-cesta-krok--hotovo' : ''}"><a href="kurz.html?m=${encodeURIComponent(m.id)}"><span class="kur-cesta-modul">Modul ${m.cislo}</span> ${escapeHtml(m.nazev)}</a>${k.lekce ? ` <span class="kur-cesta-jen">${lekceSlovy(k.lekce)}</span>` : ''}${hotovo ? ' <span class="kur-cesta-hotovo">hotovo</span>' : ''}</li>`;
    }).join('');
    const odlozit = (c.odlozit || []).map(id => podleId.get(id)).filter(Boolean).map(m => `${m.cislo}. ${escapeHtml(m.nazev)}`);
    vysledek = `
      <h3 class="kur-cesta-nadpis" tabindex="-1">Doporučené pořadí: ${escapeHtml(c.nazev)}</h3>
      <ol class="kur-cesta-kroky">${kroky}</ol>
      ${odlozit.length ? `<p class="kur-cesta-pozn"><strong>Může počkat:</strong> ${odlozit.join(', ')}.</p>` : ''}
      ${c.poznamka ? `<p class="kur-cesta-pozn">${escapeHtml(c.poznamka)}</p>` : ''}
      <p class="kur-cesta-pozn"><button type="button" class="kur-odkaz-tlacitko" data-cesta="">Zrušit výběr</button></p>`;
  }
  return `
    <section class="kur-cesty" aria-labelledby="kurCestyNadpis" data-cesty>
      <h2 class="kur-h2" id="kurCestyNadpis">Kdo jste? Cesta kurzem podle role</h2>
      <div class="kur-cesty-role" role="group" aria-label="Vyberte svou roli">${tlacitka}</div>
      <div class="kur-cesty-vysledek" aria-live="polite">${vysledek}</div>
    </section>`;
}

/** Upoutávka kurzu a krátká úvodní videa modulů z data/kurz-videa.json (pole `upoutavka`, `hacky[<id modulu>]`). */
export function videoRamce(manifest, modulId = null) {
  const v = modulId ? manifest?.hacky?.[modulId] : manifest?.upoutavka;
  return v && typeof v === 'object' && /^https:\/\//.test(v.url || '') && typeof v.nazev === 'string' && v.nazev.trim() ? v : null;
}
