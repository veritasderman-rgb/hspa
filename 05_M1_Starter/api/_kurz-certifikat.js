// Generátor certifikátu kurzu „Jak funguje české zdravotnictví“ (PDF, A4 na šířku).
//
// certifikatPdf({ jmeno, email, moduly, datum, druh, modul, cislo }) → Uint8Array
//   druh 'kurz'  = certifikát o absolvování (všech osm modulů)
//   druh 'modul' = průběžné osvědčení po jednom modulu (`modul` = jeho id)
//
// Čistá funkce: bez sítě a bez zápisu, stejný vstup = stejné PDF (datum
// vytvoření v metadatech je den certifikátu). Písma Source Serif 4 a Inter
// (OFL, licence v api/_fonts/) se vkládají jako podmnožina znaků.
// Barvy a značka HSPA Kompas podle assets/brand/: červená patří jen hrotu střelky.

import { readFileSync } from 'node:fs';
import { PDFDocument, rgb, LineCapStyle } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { nactiModuly, datumCesky, zbyvaModulu, VYDAVATEL } from './_kurz.js';

const A4_SIRKA = 841.89;
const A4_VYSKA = 595.28;

const hex = h => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const BARVY = {
  papir: hex('#FBF8F1'),
  inkoust: hex('#1F1A14'),
  tlumena: hex('#5F574B'),
  jemna: hex('#8E8473'),
  linka: hex('#C9BFAE'),
  cervena: hex('#B8361E'),
};

let pismaCache = null;
function pisma() {
  if (!pismaCache) {
    const f = n => readFileSync(new URL(`./_fonts/${n}`, import.meta.url));
    pismaCache = {
      serif: f('SourceSerif4-Regular.ttf'),
      serifTucne: f('SourceSerif4-Semibold.ttf'),
      serifKurziva: f('SourceSerif4-Italic.ttf'),
      sans: f('Inter-Regular.ttf'),
      sansTucne: f('Inter-Semibold.ttf'),
    };
  }
  return pismaCache;
}

let kontrolaCache = null;
/** Má písmo jména (Source Serif 4 Semibold) glyf pro každý znak? Jinak by se v PDF ukázaly prázdné obdélníky. */
export function jmenoJdeVysazet(text) {
  if (!kontrolaCache) kontrolaCache = { serif: fontkit.create(pisma().serifTucne), sans: fontkit.create(pisma().sans) };
  return [...String(text)].every(z => /\s/.test(z) || kontrolaCache.serif.hasGlyphForCodePoint(z.codePointAt(0)));
}
function emailJdeVysazetSans(text) {
  if (!kontrolaCache) jmenoJdeVysazet('');
  return [...String(text)].every(z => kontrolaCache.sans.hasGlyphForCodePoint(z.codePointAt(0)));
}

/* ---------- Kreslicí pomůcky ---------- */

function sirka(text, font, size, prostrkani = 0) {
  return font.widthOfTextAtSize(text, size) + prostrkani * Math.max(0, [...text].length - 1);
}

/** Text vystředěný na `cx`; s prostrkáním se kreslí po znacích. */
function stred(page, text, { font, size, y, cx = A4_SIRKA / 2, color = BARVY.inkoust, prostrkani = 0 }) {
  if (!prostrkani) {
    page.drawText(text, { x: cx - font.widthOfTextAtSize(text, size) / 2, y, size, font, color });
    return;
  }
  vlevo(page, text, { font, size, y, x: cx - sirka(text, font, size, prostrkani) / 2, color, prostrkani });
}

function vlevo(page, text, { font, size, y, x, color = BARVY.inkoust, prostrkani = 0 }) {
  if (!prostrkani) { page.drawText(text, { x, y, size, font, color }); return; }
  let px = x;
  for (const znak of text) {
    page.drawText(znak, { x: px, y, size, font, color });
    px += font.widthOfTextAtSize(znak, size) + prostrkani;
  }
}

function vpravo(page, text, { font, size, y, x, color = BARVY.inkoust }) {
  page.drawText(text, { x: x - font.widthOfTextAtSize(text, size), y, size, font, color });
}

/** Největší velikost písma do `max`, při které se text vejde do `maxSirka`. */
export function velikostNaSirku(text, font, max, maxSirka, min = 9) {
  const w = font.widthOfTextAtSize(text, max);
  return w <= maxSirka ? max : Math.max(min, Math.floor((max * maxSirka / w) * 10) / 10);
}

/** Zalomí text do řádků nejvýš `maxSirka` (po slovech; příliš dlouhé slovo zůstane celé). */
function zalom(text, font, size, maxSirka) {
  const radky = [];
  let radek = '';
  for (const slovo of String(text).split(/\s+/).filter(Boolean)) {
    const zkus = radek ? `${radek} ${slovo}` : slovo;
    if (radek && font.widthOfTextAtSize(zkus, size) > maxSirka) { radky.push(radek); radek = slovo; } else radek = zkus;
  }
  if (radek) radky.push(radek);
  return radky;
}

const linka = (page, x1, y1, x2, y2, tloustka = 0.5, color = BARVY.inkoust) =>
  page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: tloustka, color, lineCap: LineCapStyle.Round });

/** Značka HSPA Kompas (assets/brand/compass-mark.svg) se středem v (cx, cy) a průměrem kruhu ~ 0,88 × velikost. */
function kompas(page, cx, cy, velikost) {
  const s = velikost / 100;
  const o = { x: cx - 50 * s, y: cy + 50 * s, scale: s };
  const ink = BARVY.inkoust;
  page.drawCircle({ x: cx, y: cy, size: 44 * s, borderColor: ink, borderWidth: 3 * s });
  for (const uhel of [90, 180, 270]) {
    const r = uhel * Math.PI / 180;
    const bod = d => [cx + Math.sin(r) * d * s, cy + Math.cos(r) * d * s];
    const [x1, y1] = bod(44);
    const [x2, y2] = bod(37);
    linka(page, x1, y1, x2, y2, 2.6 * s, ink);
  }
  page.drawSvgPath('M45 8 L55 8 L50 16.5 Z', { ...o, color: ink });
  page.drawSvgPath('M33 79.44 L55.2 53 L44.8 47 Z', { ...o, borderColor: ink, borderWidth: 2.6, color: BARVY.papir });
  page.drawSvgPath('M67 20.56 L55.2 53 L44.8 47 Z', { ...o, color: BARVY.cervena });
  page.drawCircle({ x: cx, y: cy, size: 3.4 * s, color: BARVY.papir, borderColor: ink, borderWidth: 2.6 * s });
}

/** Čtvrtkruh stupnice kompasu v rohu: střed v rohu rámečku, dílky směrem dovnitř. */
function rohovaStupnice(page, x, y, smerX, smerY) {
  const R = 30;
  for (let stupen = 7.5; stupen <= 82.5; stupen += 7.5) {
    const r = stupen * Math.PI / 180;
    const delka = stupen % 45 === 0 ? 7 : stupen % 15 === 0 ? 4.2 : 2.4;
    const dx = Math.cos(r) * smerX;
    const dy = Math.sin(r) * smerY;
    linka(page, x + dx * R, y + dy * R, x + dx * (R - delka), y + dy * (R - delka), stupen % 45 === 0 ? 0.7 : 0.45, BARVY.jemna);
  }
  // jemný oblouk
  const kroku = 24;
  for (let i = 0; i < kroku; i++) {
    const a = (i / kroku) * Math.PI / 2;
    const b = ((i + 1) / kroku) * Math.PI / 2;
    linka(page, x + Math.cos(a) * smerX * (R + 3), y + Math.sin(a) * smerY * (R + 3), x + Math.cos(b) * smerX * (R + 3), y + Math.sin(b) * smerY * (R + 3), 0.4, BARVY.linka);
  }
}

function ramecek(page, dvojity) {
  page.drawRectangle({ x: 0, y: 0, width: A4_SIRKA, height: A4_VYSKA, color: BARVY.papir });
  const o = 24;
  page.drawRectangle({ x: o, y: o, width: A4_SIRKA - 2 * o, height: A4_VYSKA - 2 * o, borderColor: BARVY.inkoust, borderWidth: 1.1 });
  const v = o + 5;
  if (dvojity) page.drawRectangle({ x: v, y: v, width: A4_SIRKA - 2 * v, height: A4_VYSKA - 2 * v, borderColor: BARVY.inkoust, borderWidth: 0.4 });
  const r = (dvojity ? v : o) + 1;
  rohovaStupnice(page, r, r, 1, 1);
  rohovaStupnice(page, A4_SIRKA - r, r, -1, 1);
  rohovaStupnice(page, r, A4_VYSKA - r, 1, -1);
  rohovaStupnice(page, A4_SIRKA - r, A4_VYSKA - r, -1, -1);
}

/** Drobná ozdoba: linka – kosočtverec – linka. */
function ozdoba(page, y, pul = 46) {
  const cx = A4_SIRKA / 2;
  linka(page, cx - pul, y, cx - 6, y, 0.5, BARVY.jemna);
  linka(page, cx + 6, y, cx + pul, y, 0.5, BARVY.jemna);
  page.drawSvgPath('M0 -2.6 L2.6 0 L0 2.6 L-2.6 0 Z', { x: cx, y, color: BARVY.inkoust });
}

/** Pečeť: kruh se stupnicí a počtem modulů uprostřed. */
function pecet(page, f, cx, cy, horni, dolni) {
  const R = 37;
  page.drawCircle({ x: cx, y: cy, size: R, borderColor: BARVY.inkoust, borderWidth: 0.9 });
  page.drawCircle({ x: cx, y: cy, size: R - 9.5, borderColor: BARVY.inkoust, borderWidth: 0.4 });
  for (let stupen = 0; stupen < 360; stupen += 7.5) {
    const r = stupen * Math.PI / 180;
    const delka = stupen % 90 === 0 ? 6 : stupen % 45 === 0 ? 4.4 : 2.6;
    linka(page, cx + Math.sin(r) * (R - 2), cy + Math.cos(r) * (R - 2), cx + Math.sin(r) * (R - 2 - delka), cy + Math.cos(r) * (R - 2 - delka), stupen % 45 === 0 ? 0.7 : 0.4, BARVY.inkoust);
  }
  stred(page, horni, { font: f.serifTucne, size: 17, y: cy - 1, cx });
  stred(page, dolni, { font: f.sansTucne, size: 5.4, y: cy - 10.5, cx, prostrkani: 1.1, color: BARVY.tlumena });
}

/** Ciferník postupu: kruh rozdělený na osm dílů, hotové díly silně, s počtem uprostřed. */
function cifernikPostupu(page, f, cx, cy, moduly, hotove) {
  const R = 30;
  const n = moduly.length;
  const h = new Set(hotove);
  const mezera = 7; // stupňů mezi díly
  moduly.forEach((m, i) => {
    const od = i * 360 / n + mezera / 2;
    const do_ = (i + 1) * 360 / n - mezera / 2;
    const hotovo = h.has(m.id);
    const kroku = 10;
    for (let k = 0; k < kroku; k++) {
      const a = (od + (do_ - od) * k / kroku) * Math.PI / 180;
      const b = (od + (do_ - od) * (k + 1) / kroku) * Math.PI / 180;
      linka(page, cx + Math.sin(a) * R, cy + Math.cos(a) * R, cx + Math.sin(b) * R, cy + Math.cos(b) * R, hotovo ? 3.2 : 0.6, hotovo ? BARVY.inkoust : BARVY.jemna);
    }
  });
  stred(page, `${h.size}/${n}`, { font: f.serifTucne, size: 17, y: cy - 1, cx });
  stred(page, 'HOTOVO', { font: f.sansTucne, size: 5.4, y: cy - 10.5, cx, prostrkani: 1.1, color: BARVY.tlumena });
}

/** Podpisový blok: text nad linkou a popisek pod ní. */
function blokPodpisu(page, f, { cx, y, text, popisek }) {
  const w = 190;
  stred(page, text, { font: f.serif, size: 12.5, y: y + 8, cx });
  linka(page, cx - w / 2, y, cx + w / 2, y, 0.6, BARVY.inkoust);
  stred(page, popisek, { font: f.sans, size: 7, y: y - 12, cx, prostrkani: 0.9, color: BARVY.tlumena });
}

/** Políčka osmi modulů s názvy; hotové vyplněné. `vyrazny` = id modulu zvýrazněného šipkou. */
function pruhModulu(page, f, { y, moduly, hotove, vyrazny = null, sirkaPruhu = 680, osa = false }) {
  const n = moduly.length;
  const mezera = 8;
  const w = (sirkaPruhu - mezera * (n - 1)) / n;
  const x0 = (A4_SIRKA - sirkaPruhu) / 2;
  const h = new Set(hotove);
  // Časová osa (finální certifikát): tenká linka spojující kroužky místo dílků stupnice.
  if (osa) linka(page, x0 + w / 2, y - 15, x0 + sirkaPruhu - w / 2, y - 15, 0.6, BARVY.inkoust);
  moduly.forEach((m, i) => {
    const x = x0 + i * (w + mezera);
    const hotovo = h.has(m.id);
    const cx = x + w / 2;
    // dílek stupnice
    if (!osa) page.drawRectangle({ x, y, width: w, height: 5, color: hotovo ? BARVY.inkoust : undefined, borderColor: BARVY.inkoust, borderWidth: hotovo ? 0 : 0.5 });
    if (vyrazny === m.id) page.drawSvgPath('M-4 0 L4 0 L0 5.5 Z', { x: cx, y: y + 13, color: BARVY.inkoust });
    // číslo s kroužkem
    const ky = y - 15;
    if (hotovo) {
      page.drawCircle({ x: cx, y: ky, size: 7.5, color: BARVY.inkoust });
      page.drawSvgPath('M-3.3 0.2 L-1 2.6 L3.4 -2.4', { x: cx, y: ky, borderColor: BARVY.papir, borderWidth: 1.2, borderLineCap: LineCapStyle.Round });
    } else {
      page.drawCircle({ x: cx, y: ky, size: 7.5, color: BARVY.papir, borderColor: BARVY.jemna, borderWidth: 0.6 });
      stred(page, String(m.cislo), { font: f.sansTucne, size: 7, y: ky - 2.5, cx, color: BARVY.jemna });
    }
    const radky = zalom(`${m.cislo}. ${m.nazev}`, f.sans, 7.4, w - 2).slice(0, 3);
    radky.forEach((r, ri) => stred(page, r, { font: f.sans, size: 7.4, y: ky - 19 - ri * 9.4, cx, color: hotovo ? BARVY.inkoust : BARVY.jemna }));
  });
}

function hlavickaZnacky(page, f, yZnacka) {
  kompas(page, A4_SIRKA / 2, yZnacka, 46);
  stred(page, 'SKÓRE ZDRAVOTNICTVÍ · HSPA MONITOR', { font: f.sansTucne, size: 7.6, y: yZnacka - 36, prostrkani: 2.1, color: BARVY.inkoust });
}

function paticka(page, f, cislo, veta) {
  const text = `Č. ${cislo}   ·   ${veta}`;
  const size = velikostNaSirku(text, f.sans, 7, A4_SIRKA - 140, 5.5);
  stred(page, text, { font: f.sans, size, y: 44, color: BARVY.tlumena });
}

/* ---------- Certifikát ---------- */

/**
 * @param {{ jmeno: string, email: string, moduly: string[], datum: string, druh: 'kurz'|'modul', modul?: string|null, cislo?: string }} vstup
 * @returns {Promise<Uint8Array>}
 */
export async function certifikatPdf({ jmeno, email, moduly: hotoveIds, datum, druh, modul = null, cislo = '' }) {
  const kurz = nactiModuly();
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const p = pisma();
  const f = {
    serif: await doc.embedFont(p.serif, { subset: true }),
    serifTucne: await doc.embedFont(p.serifTucne, { subset: true }),
    serifKurziva: await doc.embedFont(p.serifKurziva, { subset: true }),
    sans: await doc.embedFont(p.sans, { subset: true }),
    sansTucne: await doc.embedFont(p.sansTucne, { subset: true }),
  };
  const page = doc.addPage([A4_SIRKA, A4_VYSKA]);
  const den = new Date(`${datum}T12:00:00Z`);
  const finalni = druh === 'kurz';
  const hotove = kurz.filter(m => hotoveIds.includes(m.id));
  const zbyvajici = kurz.filter(m => !hotoveIds.includes(m.id));
  const tentoModul = kurz.find(m => m.id === modul) || null;

  doc.setTitle(finalni ? `Certifikát o absolvování kurzu · ${jmeno}` : `Průběžné osvědčení · modul ${tentoModul?.cislo} · ${jmeno}`);
  doc.setAuthor(`${VYDAVATEL}, Skóre zdravotnictví`);
  doc.setSubject('Kurz Jak funguje české zdravotnictví (skorezdravotnictvi.cz/kurz)');
  doc.setCreator('skorezdravotnictvi.cz');
  doc.setProducer('skorezdravotnictvi.cz');
  doc.setLanguage('cs-CZ');
  doc.setCreationDate(den);
  doc.setModificationDate(den);

  // Finální certifikát má dvojitý rámeček, průběžné osvědčení jednoduchý.
  ramecek(page, finalni);
  const maxSirkaJmena = 650;
  // E-mail sází Inter (podmnožina latinky); adresu s jinými znaky převezme serif.
  const pismoEmailu = emailJdeVysazetSans(email) ? f.sans : f.serif;

  if (finalni) {
    hlavickaZnacky(page, f, 516);
    stred(page, 'Certifikát o absolvování kurzu', { font: f.serifTucne, size: 31, y: 430 });
    stred(page, 'Jak funguje české zdravotnictví', { font: f.serifKurziva, size: 17, y: 404, color: BARVY.tlumena });
    ozdoba(page, 384);
    stred(page, 'TÍMTO POTVRZUJEME, ŽE', { font: f.sans, size: 7.6, y: 358, prostrkani: 1.8, color: BARVY.tlumena });
    const vel = velikostNaSirku(jmeno, f.serifTucne, 42, maxSirkaJmena, 14);
    stred(page, jmeno, { font: f.serifTucne, size: vel, y: 318 });
    stred(page, email, { font: pismoEmailu, size: 8.6, y: 298, color: BARVY.tlumena, prostrkani: 0.3 });
    stred(page, 'úspěšně dokončil(a) všech osm modulů kurzu a složil(a) závěrečné kvízy', { font: f.serif, size: 13, y: 270 });
    pruhModulu(page, f, { y: 238, moduly: kurz, hotove: hotoveIds, osa: true });
    blokPodpisu(page, f, { cx: 200, y: 112, text: `Dokončeno ${datumCesky(datum)}`, popisek: 'DATUM' });
    blokPodpisu(page, f, { cx: A4_SIRKA - 200, y: 112, text: `${VYDAVATEL}, vydavatel`, popisek: 'SKÓRE ZDRAVOTNICTVÍ' });
    pecet(page, f, A4_SIRKA / 2, 118, `${hotove.length}/${kurz.length}`, 'MODULŮ');
    paticka(page, f, cislo, 'Neakreditovaný vzdělávací kurz. Certifikát potvrzuje složení kvízů všech modulů na skorezdravotnictvi.cz/kurz.');
  } else {
    hlavickaZnacky(page, f, 516);
    stred(page, 'PRŮBĚŽNÉ OSVĚDČENÍ', { font: f.sansTucne, size: 9, y: 438, prostrkani: 3.2, color: BARVY.inkoust });
    stred(page, 'Kurz Jak funguje české zdravotnictví', { font: f.serifKurziva, size: 14, y: 418, color: BARVY.tlumena });
    const nadpis = `Modul ${tentoModul.cislo}: ${tentoModul.nazev}`;
    stred(page, nadpis, { font: f.serifTucne, size: velikostNaSirku(nadpis, f.serifTucne, 29, 660, 16), y: 378 });
    ozdoba(page, 358);
    stred(page, 'SLOŽIL(A)', { font: f.sans, size: 7.6, y: 334, prostrkani: 1.8, color: BARVY.tlumena });
    stred(page, jmeno, { font: f.serifTucne, size: velikostNaSirku(jmeno, f.serifTucne, 26, maxSirkaJmena, 12), y: 302 });
    stred(page, email, { font: pismoEmailu, size: 8.6, y: 284, color: BARVY.tlumena, prostrkani: 0.3 });
    pruhModulu(page, f, { y: 248, moduly: kurz, hotove: hotoveIds, vyrazny: tentoModul.id });
    const veta = zbyvajici.length
      ? `Hotovo ${hotove.length} z ${kurz.length} modulů. Do certifikátu kurzu ${zbyvaModulu(zbyvajici.length)}.`
      : `Hotovo ${hotove.length} z ${kurz.length} modulů. Kurz je dokončený.`;
    stred(page, veta, { font: f.serif, size: 13, y: 176 });
    if (zbyvajici.length) {
      const seznam = `Zbývá: ${zbyvajici.map(m => `${m.cislo}. ${m.nazev}`).join(' · ')}`;
      stred(page, seznam, { font: f.sans, size: velikostNaSirku(seznam, f.sans, 7.6, 700, 6.2), y: 159, color: BARVY.tlumena });
    }
    blokPodpisu(page, f, { cx: 200, y: 98, text: `Složeno ${datumCesky(datum)}`, popisek: 'DATUM' });
    blokPodpisu(page, f, { cx: A4_SIRKA - 200, y: 98, text: `${VYDAVATEL}, vydavatel`, popisek: 'SKÓRE ZDRAVOTNICTVÍ' });
    cifernikPostupu(page, f, A4_SIRKA / 2, 102, kurz, hotove.map(m => m.id));
    paticka(page, f, cislo, `Průběžné osvědčení o složení kvízu modulu ${tentoModul.cislo}. Neakreditovaný vzdělávací kurz na skorezdravotnictvi.cz/kurz.`);
  }

  return doc.save({ useObjectStreams: true });
}
