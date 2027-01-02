// Sdílená logika certifikátů a připomínek kurzu „Jak funguje české zdravotnictví“
// (api/kurz-postup.js, api/kurz-certifikat.js, api/kurz-pripominky.js).
//
// Čisté funkce bez sítě (tokeny, vyhodnocení kvízu, slučování postupu, texty
// e-mailů, výběr příjemců připomínek) a tenké obálky nad Brevo API, které
// berou `fetchFn` jako parametr, aby šly testovat bez sítě.
//
// Stav účastníka drží Brevo v atributech kontaktu (KURZ_*), viz
// docs/kurz-certifikaty.md. Databázi kurz nepotřebuje.
//
// Tajemství pro podpis odkazů: KURZ_SECRET (aspoň 16 znaků). Když chybí,
// odvodí se jako sha256('hspa-kurz-v1:' + BREVO_API_KEY), takže kurz funguje
// bez nové proměnné. Změna klíče Breva (nebo KURZ_SECRET) zneplatní všechny
// dříve rozeslané odkazy na certifikáty a na vypnutí připomínek.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { normalizeApiKey } from './subscribe.js';

export const WEB = 'https://www.skorezdravotnictvi.cz';
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PRAH = 4;                     // správných odpovědí z 5, aby byl modul hotový
export const PRIPOMINKY_DNI = [7, 14, 28]; // odstup 1., 2. a 3. připomínky od poslední aktivity
export const MAX_PRIPOMINEK = PRIPOMINKY_DNI.length;
// První vydání kurzu mělo tolik modulů. Finální certifikáty vydané tehdy (a při
// každém dalším rozšíření) zůstávají platné; nové moduly se jen přidávají na konec.
export const MODULU_PRVNIHO_VYDANI = 8;
export const NAZEV_SEZNAMU = 'Kurz – účastníci';
export const MAX_EMAILU_DEN = 6;        // e-mailů o modulech na jednu adresu za den; certifikát za celý kurz se nepočítá
export const VYDAVATEL = 'Josef Pavlovic';

/** Atributy kontaktu v Brevu. Typy podle Brevo API (text, float, date, boolean). */
export const ATRIBUTY = {
  KURZ_JMENO: 'text',
  KURZ_HOTOVO: 'float',
  KURZ_MODULY: 'text',
  KURZ_ZAHAJEN: 'date',
  KURZ_AKTIVITA: 'date',
  KURZ_DOKONCEN: 'date',
  KURZ_PRIPOMINEK: 'float',
  KURZ_PRIPOMINKA: 'date',
  KURZ_STOP: 'boolean',
  KURZ_EMAILU_DEN: 'text',
};

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/* ---------- Data kurzu ---------- */

let kurzCache = null;
/** Moduly kurzu z data/kurz.json (jen to, co server potřebuje: id, číslo, název, správné odpovědi). */
export function nactiModuly() {
  if (!kurzCache) {
    const data = JSON.parse(readFileSync(new URL('../data/kurz.json', import.meta.url), 'utf8'));
    kurzCache = data.moduly.map(m => ({ id: m.id, cislo: m.cislo, nazev: m.nazev, spravne: m.kviz.map(q => q.spravne) }));
  }
  return kurzCache;
}

/* ---------- Číslovky pro počet modulů ---------- */

// Stejná tabulka a funkce je i v src/kurz-engine.js (API a prohlížeč kód nesdílejí); shodu hlídá tests/kurz.test.js.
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

/* ---------- Konfigurace ---------- */

/** Konfigurace z prostředí. `apiKey` prázdný = kurz certifikáty nevydává (503). */
export function konfigurace(env = process.env) {
  const apiKey = normalizeApiKey(env.BREVO_API_KEY);
  const vlastni = String(env.KURZ_SECRET ?? '').trim();
  const secret = vlastni.length >= 16 ? vlastni
    : apiKey ? createHash('sha256').update(`hspa-kurz-v1:${apiKey}`).digest('hex') : '';
  const listId = Number(env.KURZ_BREVO_LIST_ID || 0) || null;
  return {
    apiKey,
    secret,
    listId,
    fromEmail: String(env.KURZ_FROM_EMAIL ?? '').trim() || 'josef@josefpavlovic.cz',
    fromName: String(env.KURZ_FROM_NAME ?? '').trim() || 'Skóre zdravotnictví · Kurz',
  };
}

/* ---------- Podepsané tokeny ---------- */

const b64url = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const zB64url = s => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const hmac = (data, secret) => createHmac('sha256', secret).update(data).digest('hex').slice(0, 32);

/** Token = base64url(JSON payload) + '.' + HMAC-SHA256 (32 hex znaků). Bez expirace. */
export function podepis(payload, secret) {
  if (!secret) throw new Error('chybí tajemství pro podpis');
  const data = b64url(JSON.stringify(payload));
  return `${data}.${hmac(data, secret)}`;
}

/** Ověří token; vrátí payload, nebo null, když je poškozený nebo pozměněný. */
export function overToken(t, secret) {
  if (!secret) return null;
  const s = String(t ?? '');
  if (s.length > 4000) return null;
  const tecka = s.lastIndexOf('.');
  if (tecka < 1) return null;
  const data = s.slice(0, tecka);
  const podpis = s.slice(tecka + 1);
  if (!/^[A-Za-z0-9_-]+$/.test(data) || !/^[0-9a-f]{32}$/.test(podpis)) return null;
  const ocekavany = hmac(data, secret);
  if (!timingSafeEqual(Buffer.from(podpis), Buffer.from(ocekavany))) return null;
  try {
    const v = JSON.parse(zB64url(data).toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** Kolik e-mailů o modulech dnes na adresu odešlo (atribut KURZ_EMAILU_DEN = „YYYY-MM-DD:počet“). */
export function emailuDnes(v, dnes) {
  const m = /^(\d{4}-\d{2}-\d{2}):(\d+)$/.exec(String(v ?? ''));
  return m && m[1] === dnes ? Number(m[2]) : 0;
}

/** Číslo certifikátu: prvních 10 znaků podpisu velkými písmeny po pěti („3F9A2-C81B0“). */
export function cisloCertifikatu(t) {
  const podpis = String(t ?? '').split('.').pop().slice(0, 10).toUpperCase();
  return `${podpis.slice(0, 5)}-${podpis.slice(5)}`;
}

/* ---------- Vstupy ---------- */

/** Jméno na certifikát: 2–80 znaků, bez řídicích znaků a bez < >. Vrátí očištěné, nebo null. */
export function ocistiJmeno(s) {
  if (typeof s !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f<>\u2028\u2029]/.test(s.replace(/[\t\n\r]/g, ' '))) return null;
  const j = s.replace(/\s+/g, ' ').trim();
  if (j.length < 2 || j.length > 80) return null;
  if (!/\p{L}/u.test(j)) return null;
  return j;
}

export function ocistiEmail(s) {
  const e = String(s ?? '').trim().toLowerCase();
  return EMAIL_RE.test(e) && e.length <= 254 ? e : null;
}

/** Je `odpovedi` pole pěti celých čísel 0–3? */
export function platneOdpovedi(odpovedi, delka = 5) {
  return Array.isArray(odpovedi) && odpovedi.length === delka && odpovedi.every(o => Number.isInteger(o) && o >= 0 && o <= 3);
}

/** Vyhodnocení kvízu na serveru podle data/kurz.json. */
export function vyhodnotNaServeru(modul, odpovedi) {
  const spravne = modul.spravne.filter((s, i) => odpovedi[i] === s).length;
  return { spravne, celkem: modul.spravne.length, hotovo: spravne >= PRAH };
}

/* ---------- Postup ---------- */

/** Id modulů z textu atributu KURZ_MODULY (nebo pole) v pořadí kurzu, jen existující. */
export function rozeberModuly(v, moduly) {
  const ids = new Set((Array.isArray(v) ? v : String(v ?? '').split(',')).map(s => String(s).trim()).filter(Boolean));
  return moduly.filter(m => ids.has(m.id)).map(m => m.id);
}

/** Sloučí hotové moduly: jen přidává, nikdy neubírá. Výsledek v pořadí kurzu. */
export function slucModuly(stare, nove, moduly) {
  return rozeberModuly([...rozeberModuly(stare, moduly), ...rozeberModuly(nove, moduly)], moduly);
}

/** Stav kurzu z hotových id: počty, hotové a zbývající moduly, další na řadě. */
export function stavKurzu(hotoveIds, moduly) {
  const h = new Set(hotoveIds);
  const hotove = moduly.filter(m => h.has(m.id));
  const zbyvajici = moduly.filter(m => !h.has(m.id));
  return { pocet: hotove.length, celkem: moduly.length, zbyva: zbyvajici.length, hotove, zbyvajici, dalsi: zbyvajici[0] || null, dokonceno: zbyvajici.length === 0 };
}

/** Dnešní den v Praze jako YYYY-MM-DD. */
export function dnesPraha(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Datum z atributu Breva (YYYY-MM-DD nebo ISO čas) → YYYY-MM-DD, jinak null. */
export function denZAtributu(v) {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v ?? ''));
  return m ? m[1] : null;
}

/** Počet celých dní mezi dvěma dny YYYY-MM-DD. */
export function dniMezi(od, do_) {
  return Math.round((Date.parse(`${do_}T00:00:00Z`) - Date.parse(`${od}T00:00:00Z`)) / 86400000);
}

/** „21. 12. 2026“ */
export function datumCesky(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : String(iso || '');
}

/** Skloňování: 1 modul, 2–4 moduly, 0 a 5+ modulů. */
export function modulu(n) {
  return n === 1 ? '1 modul' : n >= 2 && n <= 4 ? `${n} moduly` : `${n} modulů`;
}
/** „zbývá 1 modul“, „zbývají 2 moduly“, „zbývá 5 modulů“ */
export function zbyvaModulu(n) {
  return `${n >= 2 && n <= 4 ? 'zbývají' : 'zbývá'} ${modulu(n)}`;
}

/* ---------- Odkazy ---------- */

export const odkazModul = id => `${WEB}/kurz?m=${encodeURIComponent(id)}`;
export const odkazCertifikat = t => `${WEB}/api/kurz-certifikat?t=${encodeURIComponent(t)}`;
export const odkazStop = t => `${WEB}/api/kurz-pripominky?stop=${encodeURIComponent(t)}`;

/** Token průběžného (druh 'modul', `x` = modul) nebo finálního ('kurz') certifikátu. */
export function tokenCertifikatu({ email, jmeno, moduly, datum, druh, modul }, secret) {
  const p = { e: email, j: jmeno, m: moduly, d: datum, k: druh };
  if (druh === 'modul' && modul) p.x = modul;
  return podepis(p, secret);
}

export const tokenStop = (email, secret) => podepis({ e: email, a: 'stop' }, secret);

/**
 * Payload certifikátu z tokenu → data pro generátor, nebo null.
 * Kontroluje tvar: e-mail, jméno, známé moduly, datum, druh.
 */
export function certifikatZTokenu(t, secret, moduly) {
  const p = overToken(t, secret);
  if (!p || p.a) return null;
  const email = ocistiEmail(p.e);
  const jmeno = ocistiJmeno(p.j);
  const ids = rozeberModuly(Array.isArray(p.m) ? p.m : [], moduly);
  const datum = /^\d{4}-\d{2}-\d{2}$/.test(String(p.d)) ? p.d : null;
  if (!email || !jmeno || !datum || !ids.length) return null;
  if (p.k === 'kurz') {
    // Platí celý kurz v rozsahu, v jakém ho účastník dokončil: souvislý začátek dnešního
    // seznamu modulů, aspoň první vydání. Podpis zaručuje, že ho vystavil server.
    if (ids.length < Math.min(MODULU_PRVNIHO_VYDANI, moduly.length) || !ids.every((id, i) => id === moduly[i].id)) return null;
    return { jmeno, email, moduly: ids, datum, druh: 'kurz', modul: null, cislo: cisloCertifikatu(t) };
  }
  if (p.k === 'modul' && ids.includes(p.x)) {
    return { jmeno, email, moduly: ids, datum, druh: 'modul', modul: p.x, cislo: cisloCertifikatu(t) };
  }
  return null;
}

/* ---------- Texty e-mailů ---------- */

const PATA = 'Tento e-mail jste dostali, protože jste na skorezdravotnictvi.cz/kurz po složení kvízu požádali o certifikát. Ukládáme jen jméno, e-mail a postup kurzem. Vydává Josef Pavlovic, Skóre zdravotnictví (HSPA Monitor).';
const styl = {
  telo: 'font-family:Georgia,\'Times New Roman\',serif;font-size:16px;line-height:1.55;color:#1F1A14;max-width:560px',
  pata: 'font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#6B6358;border-top:1px solid #DDD5C6;padding-top:12px;margin-top:28px',
};

function obal(vnitrek, stopUrl) {
  const vypnout = stopUrl ? ` <a href="${esc(stopUrl)}" style="color:#6B6358">Vypnout připomínky</a>.` : '';
  return `<div style="${styl.telo}">${vnitrek}<p style="${styl.pata}">${esc(PATA)}${vypnout}</p></div>`;
}
const pataText = stopUrl => `--\n${PATA}${stopUrl ? `\nVypnout připomínky: ${stopUrl}` : ''}`;
const hlavicky = stopUrl => (stopUrl ? { 'List-Unsubscribe': `<${stopUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {});
const seznamText = ms => ms.map(m => `  ${m.cislo}. ${m.nazev}`).join('\n');
const seznamHtml = ms => `<ul style="padding-left:20px;margin:6px 0 14px">${ms.map(m => `<li>${m.cislo}. ${esc(m.nazev)}</li>`).join('')}</ul>`;

/** E-mail po modulu, dokud kurz není celý hotový. */
export function zpravaPoModulu({ modul, stav, certUrl, stopUrl }) {
  const { pocet, celkem, zbyvajici, dalsi } = stav;
  const { kviz } = cislovkyModulu(celkem);
  const dalsiUrl = dalsi ? odkazModul(dalsi.id) : `${WEB}/kurz`;
  const subject = `Modul ${modul.cislo} hotov: máte ${pocet} z ${celkem}`;
  const text = [
    'Dobrý den,',
    '',
    `složili jste kvíz modulu ${modul.cislo} „${modul.nazev}“. Z kurzu Jak funguje české zdravotnictví máte hotovo ${pocet} z ${celkem} modulů a do certifikátu vám ${zbyvaModulu(zbyvajici.length)}:`,
    seznamText(zbyvajici),
    '',
    dalsi ? `Další na řadě je modul ${dalsi.cislo} „${dalsi.nazev}“: ${dalsiUrl}` : '',
    '',
    `Průběžné osvědčení (PDF): ${certUrl}`,
    '',
    `Certifikát o absolvování kurzu vám pošleme, až složíte kvíz ${kviz}.`,
    '',
    pataText(stopUrl),
  ].join('\n').replace(/\n{3,}/g, '\n\n');
  const html = obal(`
    <p>Dobrý den,</p>
    <p>složili jste kvíz modulu ${modul.cislo} <strong>${esc(modul.nazev)}</strong>. Z kurzu Jak funguje české zdravotnictví máte hotovo <strong>${pocet} z ${celkem}</strong> modulů a do certifikátu vám ${zbyvaModulu(zbyvajici.length)}:</p>
    ${seznamHtml(zbyvajici)}
    ${dalsi ? `<p>Další na řadě: <a href="${esc(dalsiUrl)}" style="color:#B8361E">modul ${dalsi.cislo} ${esc(dalsi.nazev)}</a></p>` : ''}
    <p><a href="${esc(certUrl)}" style="color:#B8361E">Stáhnout průběžné osvědčení (PDF)</a></p>
    <p>Certifikát o absolvování kurzu vám pošleme, až složíte kvíz ${kviz}.</p>`, stopUrl);
  return { subject, text, html, headers: hlavicky(stopUrl) };
}

/** E-mail po posledním modulu. */
export function zpravaDokonceno({ certUrl, datum, celkem = nactiModuly().length }) {
  const { vsech } = cislovkyModulu(celkem);
  const subject = 'Kurz dokončen: váš certifikát';
  const text = [
    'Dobrý den,',
    '',
    `složili jste kvízy ${vsech} kurzu Jak funguje české zdravotnictví. Certifikát o absolvování s datem ${datumCesky(datum)} si stáhnete tady:`,
    certUrl,
    '',
    'Certifikát je připravený pro tisk na A4 na šířku. V dialogu tisku zvolte skutečnou velikost (100 %), ať zůstanou okraje rámečku.',
    '',
    'Děkujeme, že jste kurz prošli až do konce.',
    '',
    pataText(null),
  ].join('\n');
  const html = obal(`
    <p>Dobrý den,</p>
    <p>složili jste kvízy ${vsech} kurzu Jak funguje české zdravotnictví. Certifikát o absolvování s datem ${esc(datumCesky(datum))} si stáhnete tady:</p>
    <p><a href="${esc(certUrl)}" style="color:#B8361E;font-weight:bold">Stáhnout certifikát (PDF)</a></p>
    <p>Certifikát je připravený pro tisk na A4 na šířku. V dialogu tisku zvolte skutečnou velikost (100 %), ať zůstanou okraje rámečku.</p>
    <p>Děkujeme, že jste kurz prošli až do konce.</p>`, null);
  return { subject, text, html, headers: {} };
}

/** Připomínka účastníkovi, který kurz začal a nedokončil. */
export function zpravaPripominka({ stav, stopUrl }) {
  const { pocet, celkem, zbyva, dalsi } = stav;
  const dalsiUrl = dalsi ? odkazModul(dalsi.id) : `${WEB}/kurz`;
  const subject = `Do certifikátu vám zbývá ${zbyva} z ${celkem} modulů`;
  const text = [
    'Dobrý den,',
    '',
    `v kurzu Jak funguje české zdravotnictví máte hotovo ${pocet} z ${celkem} modulů. Do certifikátu vám ${zbyvaModulu(zbyva)}, každý zabere asi čtvrt hodiny.`,
    '',
    dalsi ? `Další na řadě je modul ${dalsi.cislo} „${dalsi.nazev}“: ${dalsiUrl}` : `Kurz: ${dalsiUrl}`,
    '',
    'Postup kurzem si pamatuje prohlížeč, ve kterém jste začali. V jiném prohlížeči se modul odemkne stejným e-mailem.',
    '',
    pataText(stopUrl),
  ].join('\n');
  const html = obal(`
    <p>Dobrý den,</p>
    <p>v kurzu Jak funguje české zdravotnictví máte hotovo <strong>${pocet} z ${celkem}</strong> modulů. Do certifikátu vám ${zbyvaModulu(zbyva)}, každý zabere asi čtvrt hodiny.</p>
    <p>${dalsi ? `Další na řadě: <a href="${esc(dalsiUrl)}" style="color:#B8361E">modul ${dalsi.cislo} ${esc(dalsi.nazev)}</a>` : `<a href="${esc(dalsiUrl)}" style="color:#B8361E">Kurz</a>`}</p>
    <p>Postup kurzem si pamatuje prohlížeč, ve kterém jste začali. V jiném prohlížeči se modul odemkne stejným e-mailem.</p>`, stopUrl);
  return { subject, text, html, headers: hlavicky(stopUrl) };
}

/* ---------- Výběr příjemců připomínek ---------- */

/**
 * Komu dnes poslat připomínku. `kontakty` = položky z Breva
 * ({ email, emailBlacklisted, attributes }). Vrací [{ email, poradi, stav }].
 */
export function vyberPripominky(kontakty, dnes, moduly) {
  const vysledek = [];
  for (const k of kontakty || []) {
    const a = k.attributes || {};
    if (k.emailBlacklisted) continue;
    if (a.KURZ_STOP === true || String(a.KURZ_STOP).toLowerCase() === 'true') continue;
    if (denZAtributu(a.KURZ_DOKONCEN)) continue;
    const ids = rozeberModuly(a.KURZ_MODULY, moduly);
    const pocet = ids.length || Number(a.KURZ_HOTOVO) || 0;
    if (pocet < 1 || pocet >= moduly.length) continue;
    const odeslano = Math.max(0, Math.floor(Number(a.KURZ_PRIPOMINEK) || 0));
    if (odeslano >= MAX_PRIPOMINEK) continue;
    const dny = [denZAtributu(a.KURZ_AKTIVITA), denZAtributu(a.KURZ_PRIPOMINKA)].filter(Boolean).sort();
    const od = dny[dny.length - 1];
    if (!od) continue;
    if (dniMezi(od, dnes) < PRIPOMINKY_DNI[odeslano]) continue;
    const stav = ids.length ? stavKurzu(ids, moduly) : { ...stavKurzu([], moduly), pocet, zbyva: moduly.length - pocet };
    vysledek.push({ email: String(k.email).toLowerCase(), poradi: odeslano + 1, stav });
  }
  return vysledek;
}

/* ---------- Brevo ---------- */

const BREVO = 'https://api.brevo.com/v3';
const hlavickyBrevo = apiKey => ({ accept: 'application/json', 'content-type': 'application/json', 'api-key': apiKey });
/** Krátký otisk adresy do logu (adresa sama se neloguje). */
export const otiskEmailu = e => createHash('sha256').update(`kurz:${e}`).digest('hex').slice(0, 10);

async function brevo(fetchFn, apiKey, metoda, cesta, telo) {
  const r = await fetchFn(`${BREVO}${cesta}`, { method: metoda, headers: hlavickyBrevo(apiKey), ...(telo !== undefined ? { body: JSON.stringify(telo) } : {}) });
  let data = null;
  try { data = await r.json(); } catch { /* prázdné tělo (204) */ }
  return { ok: r.ok, status: r.status, data };
}

/** Kontakt z Breva, nebo null, když neexistuje. Jinou chybu vyhodí. */
export async function nactiKontakt(email, cfg, fetchFn = fetch) {
  const r = await brevo(fetchFn, cfg.apiKey, 'GET', `/contacts/${encodeURIComponent(email)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`brevo kontakt ${r.status} ${r.data?.code || ''}`);
  return r.data || {};
}

/** Založí nebo aktualizuje kontakt (atributy + seznam kurzu). */
export async function ulozKontakt(email, attributes, listId, cfg, fetchFn = fetch) {
  const r = await brevo(fetchFn, cfg.apiKey, 'POST', '/contacts', { email, attributes, updateEnabled: true, ...(listId ? { listIds: [listId] } : {}) });
  if (!r.ok) throw new Error(`brevo uložení ${r.status} ${r.data?.code || ''}`);
}

/** Změní atributy existujícího kontaktu. */
export async function zmenAtributy(email, attributes, cfg, fetchFn = fetch) {
  const r = await brevo(fetchFn, cfg.apiKey, 'PUT', `/contacts/${encodeURIComponent(email)}`, { attributes });
  if (!r.ok && r.status !== 404) throw new Error(`brevo změna ${r.status} ${r.data?.code || ''}`);
  return r.ok;
}

/** Transakční e-mail přes Brevo. */
export async function odesliEmail({ to, jmeno, subject, text, html, headers, tag = 'kurz' }, cfg, fetchFn = fetch) {
  const r = await brevo(fetchFn, cfg.apiKey, 'POST', '/smtp/email', {
    sender: { email: cfg.fromEmail, name: cfg.fromName },
    to: [{ email: to, ...(jmeno ? { name: jmeno } : {}) }],
    subject,
    textContent: text,
    htmlContent: html,
    ...(headers && Object.keys(headers).length ? { headers } : {}),
    tags: [tag],
  });
  return { ok: r.ok, status: r.status };
}

// Atributy a seznam se zakládají při prvním použití; výsledek drží paměť instance.
let pripraveno = null;
export function __resetPripravuForTests() { pripraveno = null; kurzCache = null; }

/**
 * Zajistí atributy KURZ_* a seznam „Kurz – účastníci“. Vrací id seznamu
 * (nebo null, když se ho nepodařilo zjistit; kontakt se pak uloží bez seznamu).
 * Best-effort: chyby jen loguje.
 */
export async function pripravBrevo(cfg, fetchFn = fetch) {
  if (pripraveno) return pripraveno.listId;
  let vse = true;
  for (const [nazev, typ] of Object.entries(ATRIBUTY)) {
    try {
      const r = await brevo(fetchFn, cfg.apiKey, 'POST', `/contacts/attributes/normal/${nazev}`, { type: typ });
      // 400 = atribut už existuje (Brevo vrací invalid_parameter / duplicate).
      if (!r.ok && r.status !== 400) { vse = false; console.error('kurz: atribut se nezaložil', nazev, r.status, r.data?.code); }
    } catch (err) { vse = false; console.error('kurz: atribut se nezaložil', nazev, err?.message); }
  }
  let listId = cfg.listId;
  if (!listId) {
    try {
      for (let offset = 0; offset < 2000 && !listId; offset += 50) {
        const r = await brevo(fetchFn, cfg.apiKey, 'GET', `/contacts/lists?limit=50&offset=${offset}`);
        if (!r.ok) throw new Error(`seznamy ${r.status}`);
        const lists = r.data?.lists || [];
        listId = lists.find(l => l.name === NAZEV_SEZNAMU)?.id || null;
        if (lists.length < 50) break;
      }
      if (!listId) {
        const f = await brevo(fetchFn, cfg.apiKey, 'GET', '/contacts/folders?limit=10&offset=0');
        let folderId = f.data?.folders?.[0]?.id;
        if (!folderId) {
          const nf = await brevo(fetchFn, cfg.apiKey, 'POST', '/contacts/folders', { name: 'Kurz' });
          folderId = nf.data?.id;
        }
        if (!folderId) throw new Error('nejde zjistit složku pro seznam');
        const nl = await brevo(fetchFn, cfg.apiKey, 'POST', '/contacts/lists', { name: NAZEV_SEZNAMU, folderId });
        if (!nl.ok || !nl.data?.id) throw new Error(`seznam se nezaložil ${nl.status}`);
        listId = nl.data.id;
      }
    } catch (err) {
      vse = false;
      console.error('kurz: seznam účastníků nejde zjistit (nastavte KURZ_BREVO_LIST_ID)', err?.message);
      listId = null;
    }
  }
  // Uloží se jen úplný výsledek; po chybě to další požadavek zkusí znovu.
  if (vse && listId) pripraveno = { listId };
  return listId;
}

/** Všechny kontakty seznamu kurzu (stránkuje po 500). */
export async function kontaktySeznamu(listId, cfg, fetchFn = fetch, { max = 20000 } = {}) {
  const vse = [];
  for (let offset = 0; offset < max; offset += 500) {
    const r = await brevo(fetchFn, cfg.apiKey, 'GET', `/contacts/lists/${listId}/contacts?limit=500&offset=${offset}`);
    if (!r.ok) throw new Error(`brevo seznam ${r.status} ${r.data?.code || ''}`);
    const davka = r.data?.contacts || [];
    vse.push(...davka);
    if (davka.length < 500) break;
  }
  return vse;
}

/* ---------- Malá HTML stránka ---------- */

export function stranka({ titulek, text, tlacitko = null, akce = null, sekce = 'Kurz', kicker = 'Kurz · Jak funguje české zdravotnictví', zpet = ['/kurz', 'Zpět na kurz'] }) {
  return `<!DOCTYPE html><html lang="cs"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="robots" content="noindex"><title>${esc(titulek)} · ${esc(sekce)} · Skóre zdravotnictví</title><link rel="stylesheet" href="/src/styles.min.css"><link rel="stylesheet" href="/src/kurz.css"></head><body><main class="kur-stranka" style="margin-top:10vh"><p class="kur-kicker">${esc(kicker)}</p><h1 class="kur-h1">${esc(titulek)}</h1><p>${esc(text)}</p>${tlacitko ? `<form method="post" action="${esc(akce)}"><button class="kur-tlacitko" type="submit">${esc(tlacitko)}</button></form>` : ''}<p><a href="${esc(zpet[0])}">${esc(zpet[1])}</a></p></main></body></html>`;
}
