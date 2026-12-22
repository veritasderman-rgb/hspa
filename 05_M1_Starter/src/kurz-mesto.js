// Klikací 3D město pro přehled modulu kurzu (modul „Ochrana veřejného zdraví“).
// Tady jsou jen čisté funkce a lehké oživení: kostra HTML se seznamem budov
// (funguje i bez WebGL), detail budovy, kontrola dat. Scéna sama je v
// src/kurz-mesto-scena.js a s knihovnou three.js (src/vendor/) se načte
// dynamickým importem, až když je město vidět.
// Data: data/kurz-mesto.json, kontrola validujMesto, testy tests/kurz-mesto.test.js.

import { escapeHtml, bezZnacek } from './kurz-engine.js';

/** Známé tvary budov (pole `typ`); každý má stavbu v src/kurz-mesto-scena.js. */
export const TYPY_BUDOV = Object.freeze({
  skola: 'škola s jídelnou',
  tovarna: 'firma nebo továrna',
  ordinace: 'ordinace praktického lékaře',
  'detska-ordinace': 'ordinace dětského lékaře',
  hygiena: 'krajská hygienická stanice',
  laborator: 'laboratoř zdravotního ústavu',
  vodarna: 'vodárna a vodojem',
  obchod: 'obchod s potravinami',
  hospoda: 'hospoda nebo trafika',
  domy: 'obytné domy',
  park: 'park',
});

/** Budovy stojí na desce −DESKA až +DESKA v obou osách; pozice [x, z] je střed parcely. */
export const DESKA = 5;
/** Nejmenší vzdálenost středů dvou budov, aby se stavby nepřekryly. */
export const ROZESTUP = 2;

/**
 * Kontrola tvaru dat bez ohledu na text modulu: typy polí, délky, známé tvary budov, pozice.
 * Vrací pole chyb (prázdné = v pořádku).
 */
export function validujTvarMesta(mesto) {
  if (!mesto || typeof mesto !== 'object') return ['město není objekt'];
  const chyby = [];
  const err = s => chyby.push(`${mesto.modul || '?'}: ${s}`);
  if (typeof mesto.modul !== 'string' || !/^[a-z0-9-]+$/.test(mesto.modul)) err('chybí pole modul');
  for (const k of ['titul', 'popis']) if (typeof mesto[k] !== 'string' || !mesto[k].trim()) err(`chybí ${k}`);
  if ((mesto.titul || '').length > 70) err('titul je delší než 70 znaků');
  if ((mesto.popis || '').length > 200) err('popis je delší než 200 znaků');
  if (mesto.zastupna !== undefined && typeof mesto.zastupna !== 'boolean') err('zastupna má být true nebo false');
  if (mesto.hra !== undefined) {
    // Odkaz pod městem na hru, která se v něm odehrává: jen místní stránka, žádná vnější adresa.
    const h = mesto.hra;
    if (!h || typeof h !== 'object') err('hra má být objekt');
    else {
      if (typeof h.nazev !== 'string' || !h.nazev.trim() || h.nazev.length > 40) err('hra: název 1 až 40 znaků');
      if (typeof h.popis !== 'string' || h.popis.length < 20 || h.popis.length > 160) err('hra: popis 20 až 160 znaků');
      if (typeof h.href !== 'string' || !/^[a-z0-9-]+\.html$/.test(h.href)) err('hra: href má být místní stránka (jmeno.html)');
    }
  }
  const budovy = Array.isArray(mesto.budovy) ? mesto.budovy : [];
  if (budovy.length < 6 || budovy.length > 14) err(`budov má být 6 až 14, je ${budovy.length}`);
  const videna = new Set();
  const stredy = [];
  for (const b of budovy) {
    const id = b?.id;
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id)) { err(`budova ${id}: id jen malá písmena, číslice a pomlčky`); continue; }
    if (videna.has(id)) err(`budova ${id}: id se opakuje`);
    videna.add(id);
    if (!Object.hasOwn(TYPY_BUDOV, b.typ)) err(`budova ${id}: neznámý typ ${b.typ}`);
    if (typeof b.nazev !== 'string' || !b.nazev.trim() || b.nazev.length > 30) err(`budova ${id}: název 1 až 30 znaků`);
    if (typeof b.popis !== 'string' || b.popis.length < 30 || b.popis.length > 240) err(`budova ${id}: popis 30 až 240 znaků`);
    if (!Number.isInteger(b.lekce) || b.lekce < 1) err(`budova ${id}: lekce má být celé číslo od 1`);
    if (typeof b.citace !== 'string') err(`budova ${id}: citace má být text`);
    if (b.dozor !== undefined && (typeof b.dozor !== 'string' || !b.dozor.trim() || b.dozor.length > 60)) err(`budova ${id}: dozor 1 až 60 znaků`);
    if (b.otoceni !== undefined && ![0, 90, 180, 270].includes(b.otoceni)) err(`budova ${id}: otoceni jen 0, 90, 180 nebo 270`);
    if (b.jinde !== undefined) {
      const j = b.jinde;
      if (!j || typeof j !== 'object' || typeof j.modul !== 'string' || !/^[a-z0-9-]+$/.test(j.modul) || j.modul === mesto.modul) err(`budova ${id}: jinde.modul má být id jiného modulu`);
      else {
        if (!Number.isInteger(j.lekce) || j.lekce < 1) err(`budova ${id}: jinde.lekce má být celé číslo od 1`);
        if (typeof j.popis !== 'string' || j.popis.length < 30 || j.popis.length > 240) err(`budova ${id}: jinde.popis 30 až 240 znaků`);
        if (typeof j.citace !== 'string') err(`budova ${id}: jinde.citace má být text`);
      }
    }
    const p = b.pozice;
    if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite) || p.some(v => Math.abs(v) > DESKA)) {
      err(`budova ${id}: pozice má být [x, z] v rozsahu ±${DESKA}`);
      continue;
    }
    for (const s of stredy) {
      if (Math.hypot(s.p[0] - p[0], s.p[1] - p[1]) < ROZESTUP) err(`budovy ${s.id} a ${id} stojí blíž než ${ROZESTUP}`);
    }
    stredy.push({ id, p });
  }
  return chyby;
}

/**
 * Plná kontrola proti modulu z data/kurz.json, stejně přísná jako validujMapu:
 * citace každé budovy je doslova v textu její lekce a každá lekce má aspoň jednu budovu.
 * Budova s polem `jinde` věcně patří do jiného modulu: její citace `jinde.citace` se hledá
 * v lekci cílového modulu (`moduly` = všechny moduly kurzu) a do pokrytí lekcí se nepočítá.
 * Zástupná data (`zastupna: true`) neprojdou nikdy: nesmějí se vydat.
 */
export function validujMesto(mesto, modul, moduly = []) {
  const chyby = validujTvarMesta(mesto);
  if (!mesto || typeof mesto !== 'object') return chyby;
  const err = s => chyby.push(`${mesto.modul || '?'}: ${s}`);
  if (mesto.zastupna) err('data jsou zástupná (zastupna: true), doplňte texty a citace z hotového modulu');
  if (!modul || mesto.modul !== modul.id) { err('pole modul nesedí'); return chyby; }
  const lekce = modul.lekce || [];
  const text = (m, i) => bezZnacek((m.lekce?.[i - 1]?.odstavce || []).join('\n'));
  const pokryte = new Set();
  for (const b of Array.isArray(mesto.budovy) ? mesto.budovy : []) {
    if (!b || typeof b.id !== 'string') continue;
    if (!Number.isInteger(b.lekce) || b.lekce < 1 || b.lekce > lekce.length) { err(`budova ${b.id}: lekce mimo rozsah`); continue; }
    if (typeof b.citace !== 'string' || b.citace.length < 20) err(`budova ${b.id}: citace aspoň 20 znaků`);
    else if (!text(modul, b.lekce).includes(b.citace)) err(`budova ${b.id}: citace není doslova v textu lekce ${b.lekce}`);
    if (!b.jinde) { pokryte.add(b.lekce); continue; }
    const cil = (moduly || []).find(m => m.id === b.jinde.modul);
    if (!cil) { err(`budova ${b.id}: jinde.modul ${b.jinde.modul} v kurzu není`); continue; }
    if (!Number.isInteger(b.jinde.lekce) || b.jinde.lekce < 1 || b.jinde.lekce > (cil.lekce || []).length) { err(`budova ${b.id}: jinde.lekce mimo rozsah modulu ${cil.id}`); continue; }
    if (typeof b.jinde.citace !== 'string' || b.jinde.citace.length < 20) err(`budova ${b.id}: jinde.citace aspoň 20 znaků`);
    else if (!text(cil, b.jinde.lekce).includes(b.jinde.citace)) err(`budova ${b.id}: jinde.citace není doslova v textu lekce ${b.jinde.lekce} modulu ${cil.id}`);
  }
  lekce.forEach((_, i) => { if (!pokryte.has(i + 1)) err(`lekce ${i + 1} nemá ve městě žádnou vlastní budovu`); });
  return chyby;
}

/**
 * Doplní budovám to, co je vidět v detailu (stejně jako mapaModulu v kurz.js u mapy):
 * číslo, štítek lekce, kicker a odkaz na lekci. Budovy s lekcí mimo modul vypustí.
 * Budova s polem `jinde` ukáže popis z něj a odkáže na lekci cílového modulu
 * (`moduly` = všechny moduly kurzu; `jeOtevreny(id)` říká, zda je cílový modul odemčený,
 * jinak odkaz vede na jeho přehled). Chybí-li cílový modul, zůstane budova u své lekce.
 */
export function mestoProModul(mesto, modul, moduly = [], jeOtevreny = () => true) {
  if (!mesto || !modul) return null;
  const budovy = [];
  for (const b of mesto.budovy || []) {
    const l = modul.lekce?.[b.lekce - 1];
    if (!l) continue;
    const cilM = b.jinde ? (moduly || []).find(m => m.id === b.jinde.modul) : null;
    const cilL = cilM?.lekce?.[b.jinde.lekce - 1];
    if (cilM && cilL) {
      const otevreny = jeOtevreny(cilM.id);
      budovy.push({
        ...b,
        popis: b.jinde.popis,
        znacka: `Modul ${cilM.cislo}`,
        kicker: `Modul ${cilM.cislo} · ${cilM.nazev} · lekce ${b.jinde.lekce}: ${cilL.nadpis}`,
        cil: { href: `kurz.html?m=${encodeURIComponent(cilM.id)}${otevreny ? `&k=l${b.jinde.lekce}` : ''}`, text: otevreny ? `Otevřít modul ${cilM.cislo}, lekci ${b.jinde.lekce}` : `Otevřít modul ${cilM.cislo}` },
      });
      continue;
    }
    budovy.push({
      ...b,
      znacka: `Lekce ${b.lekce}`,
      kicker: `Lekce ${b.lekce} · ${l.nadpis}`,
      cil: { href: `kurz.html?m=${encodeURIComponent(modul.id)}&k=l${b.lekce}`, krok: `l${b.lekce}`, text: `Otevřít lekci ${b.lekce}` },
    });
  }
  return { ...mesto, budovy };
}

/**
 * Kostra města: hlavička, místo pro scénu (zůstane skryté, dokud ho wireMesto nezapne),
 * panel detailu a číslovaný seznam budov jako tlačítka. Bez JavaScriptu scény je to
 * použitelný seznam; čísla v seznamu odpovídají číslům na štítcích ve scéně.
 */
export function mestoHtml(mesto, { napoveda = 'Vyberte budovu ve městě nebo v seznamu: ukáže, co se tam děje a kdo to dozoruje.' } = {}) {
  const budovy = mesto.budovy || [];
  return `<figure class="kur-mesto" data-mesto>
      <figcaption class="kur-mesto-hlava"><strong>${escapeHtml(mesto.titul)}</strong>${mesto.popis ? ` <span>${escapeHtml(mesto.popis)}</span>` : ''}</figcaption>
      <div class="kur-mesto-scena" data-scena hidden>
        <canvas class="kur-mesto-platno" data-platno aria-hidden="true"></canvas>
        <div class="kur-mesto-stitky" data-stitky aria-hidden="true"></div>
        <p class="kur-mesto-stav" data-stav-text>Načítám město…</p>
        <div class="kur-mesto-ovladani">
          <button type="button" class="kur-mesto-otoc" data-otoc="-1" aria-label="Otočit město doleva" title="Otočit doleva">↺</button>
          <button type="button" class="kur-mesto-otoc" data-otoc="1" aria-label="Otočit město doprava" title="Otočit doprava">↻</button>
        </div>
        <p class="kur-mesto-rada" aria-hidden="true">Tažením město otočíte</p>
      </div>
      <div class="kur-mesto-detail kur-mapa-detail" data-detail aria-live="polite"><p class="kur-mapa-napoveda">${escapeHtml(napoveda)}</p></div>
      <ol class="kur-mesto-seznam" data-seznam aria-label="Budovy ve městě">
        ${budovy.map((b, i) => `<li><button type="button" class="kur-mesto-budova" data-budova="${escapeHtml(b.id)}" aria-pressed="false"><span class="kur-mesto-cislo" aria-hidden="true">${i + 1}</span><span class="kur-mesto-nazev">${escapeHtml(b.nazev)}</span>${b.znacka ? `<span class="kur-mesto-znacka">${escapeHtml(b.znacka)}</span>` : ''}</button></li>`).join('\n        ')}
      </ol>${mesto.hra ? `
      <p class="kur-mesto-hra"><span>${escapeHtml(mesto.hra.popis)}</span> <a href="${escapeHtml(mesto.hra.href)}" target="_blank" rel="noopener">${escapeHtml(mesto.hra.nazev)}<span class="kur-sr"> (hra, nová záložka)</span> →</a> <small>Nepovinné, na certifikát nemá vliv.</small></p>` : ''}
    </figure>`;
}

/** Detail vybrané budovy; stejné třídy a stejný odkaz `a[data-krok]` jako u mapy modulu. */
export function detailBudovyHtml(b) {
  const cil = b.cil
    ? `<p class="kur-mapa-cil"><a class="kur-tlacitko kur-tlacitko--odkaz" href="${escapeHtml(b.cil.href)}"${b.cil.krok ? ` data-krok="${escapeHtml(b.cil.krok)}"` : ''}>${escapeHtml(b.cil.text)} →</a></p>`
    : '';
  return `${b.kicker ? `<p class="kur-mapa-kicker">${escapeHtml(b.kicker)}</p>` : ''}
    <p class="kur-mapa-detail-nazev">${escapeHtml(b.nazev)}</p>
    <p class="kur-mapa-detail-popis">${escapeHtml(b.popis || '')}</p>
    ${b.dozor ? `<p class="kur-mesto-dozor"><span>Kdo to dozoruje</span> ${escapeHtml(b.dozor)}</p>` : ''}${cil}`;
}

/**
 * Barva z CSS (hex, rgb(), rgba()) jako [r, g, b, a] v rozsahu 0–1. Neznámý zápis vrací null.
 */
export function barvaZTextu(text) {
  const s = String(text || '').trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = i => parseInt(h.slice(i, i + 2), 16) / 255;
    return [n(0), n(2), n(4), h.length === 8 ? n(6) : 1];
  }
  m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const c = m[1].split(/[\s,/]+/).filter(Boolean).map(v => (v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v)));
    if (c.length < 3 || c.slice(0, 3).some(Number.isNaN)) return null;
    const a = c.length > 3 && !Number.isNaN(c[3]) ? c[3] : 1;
    return [c[0] / 255, c[1] / 255, c[2] / 255, Math.max(0, Math.min(1, a))];
  }
  return null;
}

/** Smíchá dvě barvy [r, g, b] v poměru t (0 = první, 1 = druhá). */
export function smichej(a, b, t) {
  return [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);
}

const prekryv = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

/**
 * Rozmístí štítky nad scénou, aby se nepřekrývaly. Vstup: kotvy (x, y = spodní střed štítku),
 * šířka a výška plného štítku a velikost kolečka s číslem. Štítek, který se nevejde ani
 * o řádek výš, se sbalí na číslo. Přednost má vybraná budova, pak budovy blíž k divákovi
 * (níž na plátně). Vrací { id: { x, y, plny } }.
 */
export function rozmistiStitky(polozky, { sirka, vyska, okraj = 4, mezera = 3 } = {}) {
  const poradi = [...polozky].sort((a, b) => (b.prednost ? 1 : 0) - (a.prednost ? 1 : 0) || b.y - a.y);
  const polozene = [];
  const vysledek = {};
  const obdelnik = (cx, y, w, h) => {
    const l = Math.max(okraj, Math.min(sirka - okraj - w, cx - w / 2));
    const b = Math.max(h + okraj, Math.min(vyska - okraj, y));
    return { l, r: l + w, t: b - h, b };
  };
  const volno = r => !polozene.some(p => prekryv({ l: r.l - mezera, r: r.r + mezera, t: r.t - mezera, b: r.b + mezera }, p));
  for (const p of poradi) {
    let r = null;
    let plny = false;
    if (!p.jenCislo) {
      for (const dy of [0, -(p.h + mezera)]) {
        const k = obdelnik(p.x, p.y + dy, p.w, p.h);
        if (p.prednost || volno(k)) { r = k; plny = true; break; }
      }
    }
    if (!r) {
      const s = p.c + mezera;
      r = obdelnik(p.x, p.y, p.c, p.c);
      for (const [dx, dy] of [[0, 0], [0, -s], [-s, 0], [s, 0], [-s, -s], [s, -s], [0, -2 * s]]) {
        const k = obdelnik(p.x + dx, p.y + dy, p.c, p.c);
        if (volno(k)) { r = k; break; }
      }
    }
    polozene.push(r);
    vysledek[p.id] = { x: (r.l + r.r) / 2, y: r.b, plny };
  }
  return vysledek;
}

/** Umí prohlížeč WebGL? (Bez něj zůstane jen seznam budov.) */
function umiWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

/**
 * Oživí město vykreslené přes mestoHtml. Seznam a detail fungují hned; scéna se načte líně,
 * až když je figura vidět. volby.vyber = id budovy vybrané předem, volby.scena = false scénu
 * vypne (jen seznam), volby.nactiScenu = vlastní zavaděč modulu scény (pro testy).
 * Vrací { zvol(id), zrus() }.
 */
export function wireMesto(figura, mesto, { vyber = null, scena = true, nactiScenu = () => import('./kurz-mesto-scena.js') } = {}) {
  if (!figura) return null;
  const budovy = mesto.budovy || [];
  const podleId = new Map(budovy.map(b => [b.id, b]));
  const detail = figura.querySelector('[data-detail]');
  const plocha = figura.querySelector('[data-scena]');
  let beh = null;       // běžící scéna (objekt z kurz-mesto-scena.js)
  let zruseno = false;
  const klidne = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const uklid = [];

  const zvol = (id, { zdroj = 'seznam', rucne = false } = {}) => {
    const b = podleId.get(id);
    if (!b) return;
    figura.querySelectorAll('[data-budova]').forEach(t => t.setAttribute('aria-pressed', String(t.dataset.budova === id)));
    figura.dataset.vybrano = id;
    detail.innerHTML = detailBudovyHtml(b);
    beh?.vyber(id, { natoc: zdroj === 'seznam' });
    // Detail je hned pod scénou; po výběru ze seznamu (níž na stránce) se k němu stránka vrátí.
    if (zdroj === 'seznam' && rucne && typeof detail.getBoundingClientRect === 'function') {
      const r = detail.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) (beh ? plocha : detail).scrollIntoView({ block: 'nearest', behavior: klidne ? 'auto' : 'smooth' });
    }
  };
  const naKlik = (ev) => {
    const t = ev.target.closest('[data-budova]');
    if (t && figura.contains(t)) zvol(t.dataset.budova, { zdroj: 'seznam', rucne: true });
  };
  figura.addEventListener('click', naKlik);
  uklid.push(() => figura.removeEventListener('click', naKlik));

  const bez3d = (duvod) => {
    figura.dataset.stav = 'bez3d';
    if (duvod) figura.dataset.duvod = duvod;
    if (plocha) plocha.hidden = true;
  };
  const zrus = () => {
    if (zruseno) return;
    zruseno = true;
    uklid.splice(0).forEach(f => { try { f(); } catch { /* úklid nesmí spadnout */ } });
    try { beh?.zrus(); } catch { /* scéna už je pryč */ }
    beh = null;
  };

  if (!scena || !plocha || typeof window === 'undefined' || typeof IntersectionObserver !== 'function' || !umiWebGL()) {
    bez3d(scena ? 'webgl' : 'vypnuto');
  } else {
    figura.dataset.stav = 'ceka';
    plocha.hidden = false;
    const pohyb = !klidne;
    let nacita = false;
    const pozor = new IntersectionObserver((zaznamy) => {
      const vidim = zaznamy.some(z => z.isIntersecting);
      if (beh) { beh.viditelnost(vidim); return; }
      if (!vidim || nacita || zruseno) return;
      nacita = true;
      figura.dataset.stav = 'nacita';
      nactiScenu()
        .then(m => m.spustMesto(figura, { ...mesto, budovy }, { pohyb, naVyber: id => zvol(id, { zdroj: 'scena' }), naChybu: () => { zrus(); bez3d('chyba'); } }))
        .then((b) => {
          if (zruseno || !figura.isConnected) { b.zrus(); return; }
          beh = b;
          figura.dataset.stav = 'bezi';
          if (figura.dataset.vybrano) beh.vyber(figura.dataset.vybrano, { natoc: true, hned: true });
        })
        .catch((e) => {
          console.warn('[kurz-mesto] scéna se nenačetla, zůstává seznam budov:', e?.message || e);
          bez3d('chyba');
        });
    }, { rootMargin: '120px' });
    pozor.observe(figura);
    uklid.push(() => pozor.disconnect());
    // Když stránka figuru vyhodí z DOM (překreslení kurzu), scéna po sobě uklidí.
    if (typeof MutationObserver === 'function') {
      const hlidac = new MutationObserver(() => { if (!figura.isConnected) zrus(); });
      hlidac.observe(document.body, { childList: true, subtree: true });
      uklid.push(() => hlidac.disconnect());
    }
    const odchod = () => zrus();
    window.addEventListener('pagehide', odchod, { once: true });
    uklid.push(() => window.removeEventListener('pagehide', odchod));
  }

  if (vyber) zvol(vyber);
  return { zvol: id => zvol(id), zrus };
}
