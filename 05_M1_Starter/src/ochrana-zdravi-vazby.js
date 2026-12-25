// Propojení stránky Ochrana veřejného zdraví se zbytkem webu: pruh „Kam dál“ pod sekcemi
// (lekce kurzu, indikátory, články, stránky) a 3D město jako rozcestník k datům stránky.
// Data: data/ochrana-zdravi-vazby.json. Čisté funkce se exportují pro testy; článek se do
// pruhu dostane sám, jakmile má v data/articles.json indikátor sekce v linked_indicators.

import { escapeHtml, formatNumberCz, isArticleVisible } from './page-shared.js';

const esc = escapeHtml;
const MAX_CLANKU = 3;
const MAX_INDIKATORU = 6;

export const adresaLekce = (modul, lekce) => `kurz.html?m=${encodeURIComponent(modul)}&k=l${lekce}`;

/** {id} → hodnota, {id:rok} → rok. Chybí-li indikátor, vrací null (budova pak ukáže popis z kurzu). */
export function dosadCisla(text, indikatory) {
  let chybi = false;
  const out = String(text).replace(/\{([a-z0-9_]+)(:rok)?\}/g, (_, id, rok) => {
    const i = indikatory[id];
    if (!i || i.value == null) { chybi = true; return ''; }
    return rok ? String(i.year) : formatNumberCz(i.value, { minDecimals: 0, maxDecimals: 1 });
  });
  return chybi ? null : out;
}

/** Nejnovější viditelné články, které se opírají o některý z indikátorů sekce. */
export function clankySekce(ids, clanky, now = new Date(), max = MAX_CLANKU) {
  const s = new Set(ids);
  return (clanky || [])
    .filter(a => isArticleVisible(a, now) && (a.linked_indicators || []).some(i => s.has(i)))
    .map(a => ({ a, shoda: (a.linked_indicators || []).filter(i => s.has(i)).length }))
    .sort((x, y) => y.shoda - x.shoda || String(y.a.date).localeCompare(String(x.a.date)))
    .slice(0, max)
    .map(x => x.a);
}

export function kamDalHtml(sekce, { indikatory = {}, clanky = [], moduly = [], now } = {}) {
  const skupina = (nadpis, polozky) => (polozky.length
    ? `<div class="oz-kd-skupina"><h4>${nadpis}</h4><ul>${polozky.map(p => `<li><a href="${esc(p.href)}">${esc(p.text)}</a></li>`).join('')}</ul></div>` : '');
  const lekce = (sekce.lekce || []).map(([m, l]) => {
    const modul = moduly.find(x => x.id === m);
    const nadpis = modul?.lekce?.[l - 1]?.nadpis;
    return nadpis ? { href: adresaLekce(m, l), text: nadpis } : null;
  }).filter(Boolean);
  const ind = (sekce.indikatory || []).filter(id => indikatory[id]).slice(0, MAX_INDIKATORU)
    .map(id => ({ href: `indicator.html?id=${encodeURIComponent(id)}`, text: indikatory[id].name }));
  const cl = clankySekce(sekce.indikatory || [], clanky, now).map(a => ({ href: a.slug, text: a.title }));
  const st = (sekce.stranky || []).map(([href, text]) => ({ href, text }));
  const telo = skupina('Vysvětlí kurz', lekce) + skupina('Indikátory', ind) + skupina('Psali jsme', cl) + skupina('Na webu', st);
  return telo ? `<nav class="oz-kamdal" aria-label="Kam dál"><p class="oz-kd-h">Kam dál</p><div class="oz-kd-mrizka">${telo}</div></nav>` : '';
}

/** Město z kurzu (tvary a pozice budov) s texty a cíli téhle stránky. */
export function mestoHygieny(kurzMesto, vazby, indikatory, nazvySekci) {
  const m = vazby.mesto;
  const budovy = (kurzMesto?.budovy || []).filter(b => m.budovy[b.id]).map((b) => {
    const v = m.budovy[b.id];
    const popis = dosadCisla(v.popis, indikatory);
    const nazevSekce = nazvySekci[v.sekce] || 'data';
    return {
      id: b.id, typ: b.typ, pozice: b.pozice, otoceni: b.otoceni,
      nazev: v.nazev || b.nazev,
      popis: popis ?? b.popis,
      znacka: nazevSekce,
      kicker: nazevSekce,
      cil: { href: `#${v.sekce}`, text: `Ukázat data: ${nazevSekce}` },
    };
  });
  return { titul: m.titul, popis: m.popis, budovy };
}

/** Kontrola dat proti zbytku webu; prázdné pole = v pořádku. */
export function validujVazby(vazby, { indikatory, moduly, kurzMesto, sekceNaStrance, existujeStranka }) {
  const chyby = [];
  for (const [id, s] of Object.entries(vazby.sekce || {})) {
    if (!sekceNaStrance.has(id)) chyby.push(`sekce ${id} na stránce není`);
    for (const [m, l] of s.lekce || []) if (!moduly.find(x => x.id === m)?.lekce?.[l - 1]) chyby.push(`sekce ${id}: lekce ${m} ${l} neexistuje`);
    for (const i of s.indikatory || []) if (!indikatory[i]) chyby.push(`sekce ${id}: indikátor ${i} neexistuje`);
    for (const [href] of s.stranky || []) if (!existujeStranka(href)) chyby.push(`sekce ${id}: stránka ${href} neexistuje`);
  }
  const znam = new Set((kurzMesto.budovy || []).map(b => b.id));
  for (const [id, b] of Object.entries(vazby.mesto?.budovy || {})) {
    if (!znam.has(id)) chyby.push(`budova ${id} v městě kurzu není`);
    if (!sekceNaStrance.has(b.sekce)) chyby.push(`budova ${id}: sekce ${b.sekce} na stránce není`);
    if (dosadCisla(b.popis, indikatory) == null) chyby.push(`budova ${id}: popis odkazuje na neexistující indikátor`);
    const bez = b.popis.replace(/\{[^}]+\}/g, '').replace(/100 000|55 decibelů/g, '');
    if (/\d/.test(bez)) chyby.push(`budova ${id}: naměřené číslo patří do {indikatoru}, ne do textu`);
  }
  return chyby;
}

/** Zapojí pruhy a město do hotové stránky. Doplněk: jeho selhání nesmí shodit data stránky. */
export async function zapojVazby({ indikatory }) {
  const nacti = u => fetch(u).then(r => (r.ok ? r.json() : Promise.reject(new Error(`${u} HTTP ${r.status}`))));
  const [vazby, clanky, kurz, kurzMesto] = await Promise.all([
    nacti('data/ochrana-zdravi-vazby.json'),
    nacti('data/articles.json').catch(() => ({ articles: [] })),
    nacti('data/kurz.json').catch(() => ({ moduly: [] })),
    nacti('data/kurz-mesto.json').catch(() => null),
  ]);
  const ctx = { indikatory, clanky: clanky.articles || [], moduly: kurz.moduly || [] };
  for (const [id, s] of Object.entries(vazby.sekce)) {
    document.getElementById(id)?.insertAdjacentHTML('beforeend', kamDalHtml(s, ctx));
  }
  const host = document.getElementById('ozMesto');
  if (!host || !kurzMesto) return;
  const nazvy = Object.fromEntries([...document.querySelectorAll('.oz-section[id]')].map(s => [s.id, s.querySelector('h2')?.textContent.trim() || '']));
  const { mestoHtml, wireMesto } = await import('./kurz-mesto.js');
  const mesto = mestoHygieny(kurzMesto, vazby, indikatory, nazvy);
  host.innerHTML = mestoHtml(mesto, { napoveda: 'Vyberte budovu ve městě nebo v seznamu.' });
  host.closest('.oz-section').hidden = false;
  wireMesto(host.querySelector('[data-mesto]'), mesto);
}
