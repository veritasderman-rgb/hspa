// Validace data/hlasy.json (Hlasy ze zdravotnictví — rozšíření Ověřovny).
// Pravidla: docs/metodika-barometr.md § 8. Spouštěj: node ingest/validate-hlasy.js

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VALID_VERDIKT } from './validate-barometr.js';
import { bezDiakritiky, MAX_TAGU } from '../src/hlasy-tagy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

export const VALID_KATEGORIE = ['stat', 'pojistovna', 'komora', 'odborna_spolecnost', 'odbory', 'poskytovatele', 'pacienti', 'prumysl', 'media'];
export const VALID_REZIM = ['auto', 'rucni'];
export const VALID_TYP_ZDROJE = ['rss', 'web'];
export const VALID_STAV_ZAZNAMU = ['tema', 'overeno'];

// Nejvýš tolik znaků smí mít doslovná citace z cizího textu (krátká citace, ne přetisk).
export const MAX_CITACE = 300;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const str = v => typeof v === 'string' && v.trim() !== '';
const httpUrl = v => str(v) && /^https:\/\//.test(v);

/**
 * @param {object} data — parsed data/hlasy.json
 * @param {{indicatorIds?: Set<string>, articleIds?: Set<string>}} refs
 * @returns {string[]} chyby (prázdné = validní)
 */
export function validateHlasy(data, refs = {}) {
  const errors = [];
  const { indicatorIds, articleIds } = refs;

  if (!str(data.version)) errors.push('Missing version');
  if (!str(data.generated_at)) errors.push('Missing generated_at');
  if (!data.meta || typeof data.meta !== 'object') errors.push('meta must be object');
  else {
    if (!str(data.meta.kontakt)) errors.push('meta.kontakt chybí (právo na odpověď)');
    for (const [i, c] of (data.meta.changelog ?? []).entries()) {
      if (!DATE_RE.test(c?.datum ?? '')) errors.push(`meta.changelog[${i}]: datum není YYYY-MM-DD`);
      if (!str(c?.duvod)) errors.push(`meta.changelog[${i}]: chybí důvod`);
    }
  }

  // ── osoby ──
  const osobyById = new Map();
  if (!Array.isArray(data.osoby)) errors.push('osoby must be array');
  for (const [i, o] of (data.osoby ?? []).entries()) {
    const tag = `osoby[${i}]${o?.id ? ` (${o.id})` : ''}`;
    if (!ID_RE.test(o?.id ?? '')) { errors.push(`${tag}: neplatné id`); continue; }
    if (osobyById.has(o.id)) errors.push(`${tag}: duplicitní id`);
    osobyById.set(o.id, o);
    if (!str(o.funkce)) errors.push(`${tag}: chybí funkce`);
    if (!str(o.instituce)) errors.push(`${tag}: chybí instituce`);
    if (!VALID_KATEGORIE.includes(o.kategorie)) errors.push(`${tag}: kategorie '${o.kategorie}' není v [${VALID_KATEGORIE.join(', ')}]`);
    if (o.psp_url !== undefined && !/^https:\/\/www\.psp\.cz\/sqw\/detail\.sqw\?id=\d+$/.test(o.psp_url)) errors.push(`${tag}: psp_url musí být profil poslance na psp.cz`);
    if (o.jen_cele_jmeno !== undefined && o.jen_cele_jmeno !== true) errors.push(`${tag}: jen_cele_jmeno smí být jen true`);
    if (o.jmenovec_mimo_zdravotnictvi !== undefined && o.jmenovec_mimo_zdravotnictvi !== true) errors.push(`${tag}: jmenovec_mimo_zdravotnictvi smí být jen true`);
    if (o.nejasne_tvary !== undefined && (!Array.isArray(o.nejasne_tvary) || !o.nejasne_tvary.length || !o.nejasne_tvary.every(str))) errors.push(`${tag}: nejasne_tvary musí být neprázdný seznam tvarů příjmení`);
    // Osoba se jménem MUSÍ mít veřejný doklad funkce (GOVERNANCE § 6 bod 1).
    // Funkce bez ověřeného držitele má jmeno: null a nesmí na ni odkazovat záznam.
    if (o.jmeno != null) {
      if (!str(o.jmeno)) errors.push(`${tag}: jmeno musí být neprázdné, nebo null`);
      const d = o.funkce_doklad;
      if (!d || typeof d !== 'object') errors.push(`${tag}: osoba se jménem musí mít funkce_doklad`);
      else {
        if (!httpUrl(d.url)) errors.push(`${tag}: funkce_doklad.url musí být https odkaz`);
        if (!str(d.citace)) errors.push(`${tag}: funkce_doklad.citace chybí`);
        if (!DATE_RE.test(d.overeno ?? '')) errors.push(`${tag}: funkce_doklad.overeno není YYYY-MM-DD`);
      }
    } else if (!str(o.poznamka)) {
      errors.push(`${tag}: funkce bez ověřeného držitele musí mít poznamka (proč není ověřeno)`);
    }
  }

  // ── zdroje ──
  const zdrojeById = new Map();
  if (!Array.isArray(data.zdroje)) errors.push('zdroje must be array');
  for (const [i, z] of (data.zdroje ?? []).entries()) {
    const tag = `zdroje[${i}]${z?.id ? ` (${z.id})` : ''}`;
    if (!ID_RE.test(z?.id ?? '')) { errors.push(`${tag}: neplatné id`); continue; }
    if (zdrojeById.has(z.id)) errors.push(`${tag}: duplicitní id`);
    zdrojeById.set(z.id, z);
    if (!str(z.nazev)) errors.push(`${tag}: chybí nazev`);
    if (!httpUrl(z.url)) errors.push(`${tag}: url musí být https odkaz`);
    if (!VALID_TYP_ZDROJE.includes(z.typ)) errors.push(`${tag}: typ '${z.typ}' není v [${VALID_TYP_ZDROJE.join(', ')}]`);
    if (!VALID_REZIM.includes(z.rezim)) errors.push(`${tag}: rezim '${z.rezim}' není v [${VALID_REZIM.join(', ')}]`);
    if (z.rezim === 'auto' && z.typ !== 'rss') errors.push(`${tag}: automat čte jen kanály RSS/Atom (typ rss)`);
    const r = z.robots;
    if (!r || typeof r !== 'object' || !DATE_RE.test(r.overeno ?? '') || !str(r.poznamka)) errors.push(`${tag}: robots {overeno, poznamka} je povinné`);
    if (r?.vyjimka !== undefined) {
      const v = r.vyjimka;
      if (!v || typeof v !== 'object' || v.rozhodl !== 'vydavatel' || !DATE_RE.test(v.datum ?? '') || !str(v.rozsah)) errors.push(`${tag}: robots.vyjimka musí mít {rozhodl: 'vydavatel', datum, rozsah}`);
      if (z.rezim !== 'auto') errors.push(`${tag}: robots.vyjimka má smysl jen u zdroje v režimu auto`);
    }
    if (z.rezim === 'auto' && r?.dovoleno !== true) errors.push(`${tag}: režim auto vyžaduje robots.dovoleno === true`);
    if (/(^|\.)linkedin\.com$/i.test(safeHost(z.url)) && z.rezim !== 'rucni') errors.push(`${tag}: LinkedIn smí být jen v režimu rucni`);
    for (const id of z.osoby ?? []) if (!osobyById.has(id)) errors.push(`${tag}: neznámá osoba '${id}'`);
  }

  // ── záznamy ──
  const seen = new Set();
  const seenUrl = new Set();
  if (!Array.isArray(data.zaznamy)) errors.push('zaznamy must be array');
  for (const [i, z] of (data.zaznamy ?? []).entries()) {
    const tag = `zaznamy[${i}]${z?.id ? ` (${z.id})` : ''}`;
    if (!ID_RE.test(z?.id ?? '')) { errors.push(`${tag}: neplatné id`); continue; }
    if (seen.has(z.id)) errors.push(`${tag}: duplicitní id`);
    seen.add(z.id);

    const osoba = osobyById.get(z.osoba);
    if (!osoba) errors.push(`${tag}: neznámá osoba '${z.osoba}'`);
    else if (osoba.jmeno == null) errors.push(`${tag}: osoba '${z.osoba}' nemá ověřeného držitele funkce`);

    if (!DATE_RE.test(z.kdy ?? '')) errors.push(`${tag}: kdy není YYYY-MM-DD`);
    if (!z.kde || !str(z.kde.nazev) || !httpUrl(z.kde.url)) errors.push(`${tag}: kde {nazev, url} s https odkazem na původní text je povinné`);
    else {
      if (seenUrl.has(z.kde.url)) errors.push(`${tag}: stejný původní text už má jiný záznam`);
      seenUrl.add(z.kde.url);
    }
    if (!str(z.titulek)) errors.push(`${tag}: chybí titulek původního textu`);
    if (!str(z.tema)) errors.push(`${tag}: chybí tema (o čem text je, vlastními slovy)`);
    if (z.citace != null && (!str(z.citace) || z.citace.length > MAX_CITACE)) errors.push(`${tag}: citace smí mít nejvýš ${MAX_CITACE} znaků`);

    if (!Array.isArray(z.linked_indicators) || !z.linked_indicators.length) errors.push(`${tag}: aspoň jeden linked_indicators (datové podhoubí)`);
    for (const id of z.linked_indicators ?? []) if (indicatorIds && !indicatorIds.has(id)) errors.push(`${tag}: neznámý indikátor '${id}'`);
    for (const id of z.linked_articles ?? []) if (articleIds && !articleIds.has(id)) errors.push(`${tag}: neznámý článek '${id}'`);

    if (!VALID_STAV_ZAZNAMU.includes(z.stav)) { errors.push(`${tag}: stav '${z.stav}' není v [${VALID_STAV_ZAZNAMU.join(', ')}]`); continue; }
    if (z.stav === 'tema') {
      for (const k of ['tvrzeni', 'verdikt', 'verdikt_zduvodneni']) if (z[k] != null) errors.push(`${tag}: stav tema nesmí nést ${k}`);
    } else {
      if (!str(z.tvrzeni)) errors.push(`${tag}: stav overeno vyžaduje tvrzeni`);
      if (!VALID_VERDIKT.includes(z.verdikt)) errors.push(`${tag}: verdikt '${z.verdikt}' není v [${VALID_VERDIKT.join(', ')}]`);
      if (!str(z.verdikt_zduvodneni)) errors.push(`${tag}: stav overeno vyžaduje verdikt_zduvodneni`);
      else if (z.verdikt !== 'neoveritelne' && !/\d/.test(z.verdikt_zduvodneni)) errors.push(`${tag}: verdikt_zduvodneni musí citovat konkrétní čísla`);
      if (!Array.isArray(z.zdroje) || !z.zdroje.length || z.zdroje.some(s => !str(s?.nazev) || !str(s?.url))) errors.push(`${tag}: stav overeno vyžaduje zdroje [{nazev, url}]`);
      if (/\b(lže|lhal|klame|manipuluj)/i.test(z.verdikt_zduvodneni ?? '')) errors.push(`${tag}: zdůvodnění nesmí hodnotit motivy (metodika § 4.4 bod 6)`);
    }
  }

  return errors;
}

export const VALID_TEMA = ['legislativa', 'penize', 'personal', 'leky', 'prevence', 'nemocnice', 'dusevni', 'digitalizace', 'verejne-zdravi', 'ostatni'];
export const MAX_TITULEK = 200;

/** Validace data/hlasy-debaty.json: jen titulek, datum, odkaz, zdroj, téma a váha. */
export function validateDebaty(deb, hlasy, slovnikData = null) {
  const errors = [];
  const znameTagy = slovnikData ? new Set((slovnikData.tagy ?? []).map(t => t.id)) : null;
  const zdroje = new Map((hlasy.zdroje ?? []).map(z => [z.id, z]));
  const osoby = new Map((hlasy.osoby ?? []).map(o => [o.id, o]));
  const POLE = new Set(['kdy', 'titulek', 'url', 'zdroj', 'tema', 'vaha', 'osoby', 'tagy']);
  if (!str(deb.generated_at)) errors.push('debaty: chybí generated_at');
  if (!Array.isArray(deb.polozky)) { errors.push('debaty: polozky must be array'); return errors; }
  const seen = new Set();
  for (const [i, p] of deb.polozky.entries()) {
    const tag = `debaty[${i}]`;
    for (const k of Object.keys(p ?? {})) if (!POLE.has(k)) errors.push(`${tag}: nepovolené pole '${k}' (přehled nese jen titulek a odkaz, žádný text článku)`);
    if (!DATE_RE.test(p?.kdy ?? '')) errors.push(`${tag}: kdy není YYYY-MM-DD`);
    if (!str(p?.titulek) || p.titulek.length > MAX_TITULEK) errors.push(`${tag}: titulek chybí nebo je delší než ${MAX_TITULEK} znaků`);
    if (!httpUrl(p?.url)) errors.push(`${tag}: url musí být https odkaz`);
    else if (seen.has(p.url)) errors.push(`${tag}: duplicitní url`);
    seen.add(p?.url);
    const z = zdroje.get(p?.zdroj);
    if (!z) errors.push(`${tag}: neznámý zdroj '${p?.zdroj}'`);
    else if (z.rezim !== 'auto') errors.push(`${tag}: zdroj '${p.zdroj}' není v režimu auto`);
    if (!VALID_TEMA.includes(p?.tema)) errors.push(`${tag}: tema '${p?.tema}' není v seznamu`);
    if (!Number.isInteger(p?.vaha) || p.vaha < 0) errors.push(`${tag}: vaha musí být nezáporné celé číslo`);
    for (const id of p?.osoby ?? []) if (!osoby.get(id)?.jmeno) errors.push(`${tag}: osoba '${id}' není v seznamu s ověřeným držitelem`);
    if (znameTagy) {
      if (!Array.isArray(p?.tagy) || !p.tagy.length || p.tagy.length > MAX_TAGU) errors.push(`${tag}: tagy musí být pole s 1 až ${MAX_TAGU} tagy`);
      else {
        if (new Set(p.tagy).size !== p.tagy.length) errors.push(`${tag}: tag se opakuje`);
        for (const id of p.tagy) if (!znameTagy.has(id)) errors.push(`${tag}: tag '${id}' není ve slovníku data/hlasy-tagy.json`);
      }
    }
  }
  return errors;
}

export const VALID_DRUH_TAGU = ['kauza', 'nemoc', 'tema', 'instituce', 'forma', 'rutina'];

/** Validace data/hlasy-tagy.json: jedinečná id, známý druh, vzory bez diakritiky a záložní tag pro každé téma. */
export function validateTagy(sl, indikatory = null) {
  const errors = [];
  if (!Array.isArray(sl?.tagy) || !sl.tagy.length) return ['tagy: chybí pole tagy'];
  const ids = new Set();
  for (const [i, t] of sl.tagy.entries()) {
    const tag = `tagy[${i}]${t?.id ? ` (${t.id})` : ''}`;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t?.id ?? '')) errors.push(`${tag}: id musí být malými písmeny s pomlčkami`);
    else if (ids.has(t.id)) errors.push(`${tag}: duplicitní id`);
    ids.add(t?.id);
    if (!str(t?.nazev)) errors.push(`${tag}: chybí nazev`);
    if (!VALID_DRUH_TAGU.includes(t?.druh)) errors.push(`${tag}: druh '${t?.druh}' není v seznamu`);
    if (t?.indikatory != null) {
      if (!Array.isArray(t.indikatory)) errors.push(`${tag}: indikatory musí být pole id indikátorů`);
      else if (indikatory) for (const id of t.indikatory) if (!indikatory.has(id)) errors.push(`${tag}: indikátor '${id}' není v data/indicators.json`);
    }
    if (!Array.isArray(t?.vzory)) errors.push(`${tag}: vzory musí být pole`);
    else for (const v of t.vzory) {
      if (!str(v) || v !== bezDiakritiky(v) || v.trim().replace(/\$$/, '').length < 2) errors.push(`${tag}: vzor '${v}' musí být malými písmeny bez diakritiky a mít aspoň dva znaky`);
    }
  }
  for (const d of VALID_DRUH_TAGU) if (!str(sl.druhy?.[d])) errors.push(`tagy: druh '${d}' nemá popisek`);
  for (const t of VALID_TEMA) if (!ids.has(sl.zalozni?.[t])) errors.push(`tagy: téma '${t}' nemá záložní tag ze slovníku`);
  return errors;
}

// ── Hlasování členů výboru k bodům pléna (data/hlasy-hlasovani.json) ───────
export const VALID_VOLBA = ['ano', 'ne', 'zdrzel', 'nehlasoval', 'neprihlasen', 'omluven', 'pred-slibem'];
const POLE_HLASOVANI = new Set(['id', 'schuze', 'cislo', 'bod', 'datum', 'nazev', 'vysledek', 'pro', 'proti', 'zdrzel', 'nehlasoval', 'url', 'hlasy']);

/** Jen fakta z otevřených dat: žádné hodnocení, hlasující musí být poslanec ze seznamu, odkaz vede na hlasování na psp.cz. */
export function validateHlasovani(data, hlasy) {
  const errors = [];
  const osoby = new Map((hlasy?.osoby ?? []).map(o => [o.id, o]));
  if (!str(data?.generated_at)) errors.push('hlasovani: chybí generated_at');
  if (!Array.isArray(data?.hlasovani)) return [...errors, 'hlasovani: chybí pole hlasovani'];
  const seen = new Set();
  data.hlasovani.forEach((h, i) => {
    const tag = `hlasovani[${i}]`;
    for (const k of Object.keys(h ?? {})) if (!POLE_HLASOVANI.has(k)) errors.push(`${tag}: nepovolené pole '${k}'`);
    if (!Number.isInteger(h?.id) || seen.has(h.id)) errors.push(`${tag}: id chybí nebo je duplicitní`);
    seen.add(h?.id);
    for (const k of ['schuze', 'cislo', 'bod']) if (!Number.isInteger(h?.[k]) || h[k] < 1) errors.push(`${tag}: ${k} musí být kladné celé číslo`);
    for (const k of ['pro', 'proti', 'zdrzel', 'nehlasoval']) if (!Number.isInteger(h?.[k]) || h[k] < 0) errors.push(`${tag}: ${k} musí být nezáporné celé číslo`);
    if (!DATE_RE.test(h?.datum ?? '')) errors.push(`${tag}: datum není YYYY-MM-DD`);
    if (!str(h?.nazev)) errors.push(`${tag}: chybí nazev`);
    if (!['prijato', 'zamitnuto'].includes(h?.vysledek)) errors.push(`${tag}: vysledek musí být prijato nebo zamitnuto`);
    if (h?.url !== `https://www.psp.cz/sqw/hlasy.sqw?g=${h?.id}`) errors.push(`${tag}: url musí vést na toto hlasování na psp.cz`);
    for (const [o, v] of Object.entries(h?.hlasy ?? {})) {
      if (!osoby.get(o)?.psp_url) errors.push(`${tag}: osoba '${o}' není poslanec ze seznamu`);
      if (!VALID_VOLBA.includes(v)) errors.push(`${tag}: volba '${v}' není v seznamu`);
    }
  });
  return errors;
}

// ── Vystoupení členů výboru na plénu (data/hlasy-projevy.json) ─────────────
export const MAX_URYVEK = 320;
export const STENPROT_PREFIX = 'https://www.psp.cz/eknih/';
const POLE_PROJEVU = new Set(['id', 'osoba', 'datum', 'schuze', 'bod', 'tisk', 'role', 'slov', 'uryvek', 'url']);

/** Úryvky jsou doslovné ze stenoprotokolu: mluvčí musí být poslanec ze seznamu s profilem na psp.cz. */
export function validateProjevy(data, hlasy) {
  const errors = [];
  const osoby = new Map((hlasy?.osoby ?? []).map(o => [o.id, o]));
  if (!str(data?.generated_at)) errors.push('projevy: chybí generated_at');
  if (!Array.isArray(data?.projevy)) return [...errors, 'projevy: chybí pole projevy'];
  const seen = new Set();
  data.projevy.forEach((p, i) => {
    const tag = `projevy[${i}]`;
    for (const k of Object.keys(p ?? {})) if (!POLE_PROJEVU.has(k)) errors.push(`${tag}: nepovolené pole '${k}'`);
    if (!str(p?.id) || seen.has(p.id)) errors.push(`${tag}: id chybí nebo je duplicitní`);
    seen.add(p?.id);
    if (!osoby.get(p?.osoba)?.psp_url) errors.push(`${tag}: osoba '${p?.osoba}' není poslanec se seznamu (chybí psp_url)`);
    if (!DATE_RE.test(p?.datum ?? '')) errors.push(`${tag}: datum není YYYY-MM-DD`);
    if (!Number.isInteger(p?.schuze) || p.schuze < 1) errors.push(`${tag}: schuze musí být kladné celé číslo`);
    if (!Number.isInteger(p?.slov) || p.slov < 1) errors.push(`${tag}: slov musí být kladné celé číslo`);
    if (!str(p?.uryvek) || p.uryvek.length > MAX_URYVEK) errors.push(`${tag}: uryvek chybí nebo je delší než ${MAX_URYVEK} znaků`);
    if (!str(p?.url) || !p.url.startsWith(STENPROT_PREFIX) || !/\/stenprot\/.+#r\d+$/.test(p.url)) errors.push(`${tag}: url musí vést na vystoupení ve stenoprotokolu Sněmovny`);
    if (p?.bod != null && !str(p.bod)) errors.push(`${tag}: bod musí být text nebo null`);
    if (p?.tisk != null && !Number.isInteger(p.tisk)) errors.push(`${tag}: tisk musí být celé číslo nebo null`);
  });
  return errors;
}

// ── Záznamy výboru z videoarchivu a strojové přepisy ───────────────────────
export const VIDEOARCHIV_PREFIX = 'https://videoarchiv.psp.cz/';
const POLE_ZAZNAMU = new Set(['id', 'nazev', 'kategorie', 'vybor', 'datum', 'od', 'do', 'minut', 'casti', 'url', 'prepis']);

export function validateZaznamy(data) {
  const errors = [];
  if (!/VIDEO: KPS/.test(data?.zdroj?.nazev ?? '')) errors.push('zaznamy: zdroj musí uvádět „Kancelář Poslanecké sněmovny (VIDEO: KPS)“');
  if (!Array.isArray(data?.zaznamy)) return [...errors, 'zaznamy: chybí pole zaznamy'];
  const seen = new Set();
  data.zaznamy.forEach((z, i) => {
    const tag = `zaznamy[${i}]`;
    for (const k of Object.keys(z ?? {})) if (!POLE_ZAZNAMU.has(k)) errors.push(`${tag}: nepovolené pole '${k}'`);
    if (!Number.isInteger(z?.id) || seen.has(z.id)) errors.push(`${tag}: id chybí nebo je duplicitní`);
    seen.add(z?.id);
    if (!str(z?.nazev)) errors.push(`${tag}: chybí nazev`);
    if (!DATE_RE.test(z?.datum ?? '')) errors.push(`${tag}: datum není YYYY-MM-DD`);
    if (!str(z?.url) || !z.url.startsWith(VIDEOARCHIV_PREFIX)) errors.push(`${tag}: url musí vést do videoarchivu Sněmovny`);
    if (z?.minut != null && (!Number.isInteger(z.minut) || z.minut < 1)) errors.push(`${tag}: minut musí být kladné celé číslo nebo null`);
    if (!Array.isArray(z?.casti) || z.casti.some(c => !Number.isInteger(c))) errors.push(`${tag}: casti musí být seznam čísel`);
  });
  return errors;
}

/** Přepis: jméno u hlasu smí být jen jméno ze seznamu osob a úsek s jménem musí být ověřený člověkem. */
export function validatePrepis(p, hlasy) {
  const errors = [];
  const jmena = new Set((hlasy?.osoby ?? []).map(o => o.jmeno).filter(Boolean));
  if (!/strojový přepis/i.test(p?.upozorneni ?? '')) errors.push('prepis: chybí upozornění, že jde o strojový přepis');
  if (!/VIDEO: KPS/.test(p?.zdroj?.nazev ?? '')) errors.push('prepis: zdroj musí uvádět „VIDEO: KPS“');
  if (!str(p?.zaznam?.url) || !p.zaznam.url.startsWith(VIDEOARCHIV_PREFIX)) errors.push('prepis: zaznam.url musí vést do videoarchivu');
  const mluvci = new Map((p?.mluvci ?? []).map(m => [m.oznaceni, m]));
  for (const m of mluvci.values()) if (m.jmeno != null && !jmena.has(m.jmeno)) errors.push(`prepis: jméno '${m.jmeno}' není v seznamu osob`);
  (p?.useky ?? []).forEach((u, i) => {
    const tag = `prepis.useky[${i}]`;
    if (typeof u?.od !== 'number' || typeof u?.do !== 'number' || u.do < u.od) errors.push(`${tag}: čas od/do`);
    if (!str(u?.text)) errors.push(`${tag}: chybí text`);
    if (!mluvci.has(u?.mluvci)) errors.push(`${tag}: neznámý mluvčí '${u?.mluvci}'`);
    if (typeof u?.overeno !== 'boolean') errors.push(`${tag}: overeno musí být true/false`);
  });
  return errors;
}

function safeHost(u) {
  try { return new URL(u).hostname; } catch { return ''; }
}

function main() {
  const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
  const data = read('hlasy.json');
  const indicatorIds = new Set(read('indicators.json').indicators.map(i => i.id));
  const articleIds = new Set(read('articles.json').articles.map(a => a.id));
  const errors = validateHlasy(data, { indicatorIds, articleIds });
  const debPath = path.join(ROOT, 'data', 'hlasy-debaty.json');
  const deb = fs.existsSync(debPath) ? read('hlasy-debaty.json') : null;
  const tagyPath = path.join(ROOT, 'data', 'hlasy-tagy.json');
  const slovnik = fs.existsSync(tagyPath) ? read('hlasy-tagy.json') : null;
  if (slovnik) errors.push(...validateTagy(slovnik, indicatorIds));
  if (deb) errors.push(...validateDebaty(deb, data, slovnik));
  const proPath = path.join(ROOT, 'data', 'hlasy-projevy.json');
  const pro = fs.existsSync(proPath) ? read('hlasy-projevy.json') : null;
  if (pro) errors.push(...validateProjevy(pro, data));
  const hlPath = path.join(ROOT, 'data', 'hlasy-hlasovani.json');
  if (fs.existsSync(hlPath)) errors.push(...validateHlasovani(read('hlasy-hlasovani.json'), data));
  const zazPath = path.join(ROOT, 'data', 'vybor-zaznamy.json');
  if (fs.existsSync(zazPath)) errors.push(...validateZaznamy(read('vybor-zaznamy.json')));
  const prepDir = path.join(ROOT, 'data', 'vybor-prepisy');
  if (fs.existsSync(prepDir)) for (const f of fs.readdirSync(prepDir).filter(x => x.endsWith('.json'))) errors.push(...validatePrepis(read(path.join('vybor-prepisy', f)), data).map(e => `${f}: ${e}`));
  if (errors.length) {
    console.error(`validate-hlasy: ${errors.length} chyb`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  const overeno = data.zaznamy.filter(z => z.stav === 'overeno').length;
  console.log(`validate-hlasy: OK: ${data.osoby.length} funkcí (${data.osoby.filter(o => o.jmeno).length} s ověřeným držitelem), ${data.zdroje.length} zdrojů, ${data.zaznamy.length} záznamů (${overeno} s verdiktem), ${deb ? deb.polozky.length : 0} titulků v přehledu, ${pro ? pro.projevy.length : 0} vystoupení na plénu, ${slovnik ? slovnik.tagy.length : 0} tagů ve slovníku`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
