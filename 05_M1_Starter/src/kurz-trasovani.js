// Hra „Trasování v městečku“ pro kurz (kurz-trasovani.html, laboratoř k lekci o ohnisku).
// Rozhraní: panel se seznamy je plnohodnotné ovládání (klávesnice, čtečka, mobil), 3D město
// (src/kurz-trasovani-scena.js, líně) nebo 2D mapa (src/kurz-trasovani-mapa.js) ukazují totéž.
// Pravidla, šíření, bodování a řešitel: src/kurz-trasovani-jadro.js. Data: data/kurz-trasovani.json.
// Stav se ukládá jen do localStorage. Hra nepodmiňuje certifikát.

import { escapeHtml as e } from './kurz-engine.js';
import * as J from './kurz-trasovani-jadro.js';
import { spustMapu, ikona } from './kurz-trasovani-mapa.js';

export const KLIC_TRASOVANI = 'hspa-kurz-trasovani';
/** Lekce, na které závěr odkazuje; nadpis hlídá test, aby odkaz po změně kurzu nevedl jinam. */
export const LEKCE = Object.freeze({
  ohnisko: { modul: 'epidemiologie-nakazy', lekce: 3, nadpis: 'Ohnisko krok za krokem' },
  sireni: { modul: 'epidemiologie-nakazy', lekce: 4, nadpis: 'Jak se nákaza šíří a proč čísla zaostávají za skutečností' },
  pravomoci: { modul: 'verejne-zdravi', lekce: 2, nadpis: 'Praktik a dětský lékař: co hlásit, co nařídit a kdo je kontroluje' },
});
const odkazLekce = (k, predpona = 'Lekce ') => `<a href="kurz.html?m=${LEKCE[k].modul}&amp;k=l${LEKCE[k].lekce}">${predpona}${e(LEKCE[k].nadpis)} →</a>`;
export const POZNAMKA = 'Zjednodušený model. Nemoc, město i jeho obyvatelé jsou smyšlení, čísla neodpovídají žádné skutečné nákaze.';

/** Ženské jméno podle příjmení zakončeného na -á (Hoblíková, Křídová). */
export const jeZena = jmeno => /á$/.test(String(jmeno || '').trim());
/** 1 den, 2 dny, 5 dní */
export const sklon = (n, [a, b, c]) => `${n} ${n === 1 ? a : n >= 2 && n <= 4 ? b : c}`;
/** Datum končí tečkou; na konci věty nesmí být dvě. */
const jednaTecka = t => t.replace(/\.\.(?!\.)/g, '.');
const lidi = n => sklon(n, ['člověk', 'lidé', 'lidí']);
const NAZEV_STAVU = { nemocny: 'nemocný nebo s příznaky', izolace: 'v izolaci', karantena: 'v karanténě', test: 'čeká na výsledek testu', kontakt: 'kontakt', zdravy: 'test negativní' };
const NAZEV_TAHU = { rozhovor: 'Rozhovor', seznam: 'Vyžádat seznam', telefon: 'Zavolat', test: 'Test', karantena: 'Karanténa', izolace: 'Izolace' };

// ---------- čisté funkce rozhraní ----------

/** Stav obyvatele z pohledu hráče: klíč ikony, nebo null pro toho, o kom nic nevíme. */
export function stavCloveka(h, id) {
  const c = h.vi.lide[id];
  if (!c?.znamy) return null;
  const o = J.vOpatreni(h, id);
  if (o) return o;
  if (J.jeNemocny(c)) return 'nemocny';
  if (c.testy.some(t => t.vysledek === null)) return 'test';
  if (c.testy.some(t => t.vysledek === false)) return 'zdravy';
  return 'kontakt';
}

/** Kde obyvatel ve městě stojí: známí doma, ostatní přes den tam, kam chodí. */
export function kdeJe(data, h, o) {
  const doma = o.domov.split(':')[0];
  if (h.vi.lide[o.id]?.znamy) return doma;
  const t = J.vTydnu(h.pripad, h.den);
  const s = data.skupiny.find(q => q.cas === 'den' && q.dny.includes(t) && o.skupiny.includes(q.id));
  return s ? s.misto : doma;
}

/** Co má ukázat scéna nebo mapa. vyber = { typ: 'clovek' | 'misto', id } nebo null. */
export function pohledSceny(data, h, vyber) {
  const lide = {}, mista = {}, cary = [];
  for (const o of data.obyvatele) {
    const stav = stavCloveka(h, o.id);
    lide[o.id] = { kde: kdeJe(data, h, o), stav, uvnitr: ['nemocny', 'izolace', 'karantena'].includes(stav), vybrany: vyber?.typ === 'clovek' && vyber.id === o.id };
  }
  let vybrane = vyber?.typ === 'misto' ? vyber.id : null;
  if (vyber?.typ === 'clovek') {
    const o = data.obyvatele.find(q => q.id === vyber.id), dum = o.domov.split(':')[0];
    vybrane = dum;
    const c = h.vi.lide[vyber.id];
    if (c?.rozhovor !== null && c) {
      const w = J.okna(c);
      for (const s of Object.values(h.vi.setkani)) {
        if (!s.zminili.includes(vyber.id) || s.misto === dum) continue;
        const smer = s.den >= w.dopreduOd ? 'dopredu' : s.den >= w.zpetOd && s.den <= w.zpetDo ? 'zpet' : null;
        if (!smer) continue;
        if (mista[s.misto]?.smer !== 'zpet') mista[s.misto] = { smer };
        if (!cary.some(q => q.do === s.misto && q.smer === smer)) cary.push({ z: dum, do: s.misto, smer });
      }
      // s čarami je lepší vidět celé město než jeden dům
      if (cary.length) vybrane = null;
      mista[dum] ||= { znak: '⌂ ' };
    }
  } else if (!vyber) {
    for (const s of J.spolecneUdalosti(h.vi).slice(0, 3)) if (s.zpet >= 2) mista[s.misto] ||= { smer: 'zpet', pocet: s.zpet };
  }
  return { lide, mista, cary, vybrane };
}

/** Odpověď do telefonu. Bez rodů, aby seděla každému. */
export function odpovedTelefon(data, h, id) {
  const o = data.obyvatele.find(q => q.id === id), c = h.vi.lide[id];
  const vyber = (pole, klic) => pole[Math.floor(J.nahoda(h.pripad.seed, id, klic) * pole.length)];
  if (c.priznaky !== null) {
    const kdy = J.datum(h.pripad, c.priznaky);
    return jednaTecka(`${o.rec} ${vyber([`Příznaky? Ano, od ${kdy}. Teplota a kašel.`, `Od ${kdy} mě škrábe v krku a bolí celé tělo.`, `Začalo to ${kdy}. Hlava, zimnice, pak kašel. K lékaři se mi kvůli tomu nechtělo.`], 'tel')}`);
  }
  return `${o.rec} ${vyber(['Teď mi nic není, teplota normální.', 'Žádné potíže, cítím se dobře.', 'Ne, nemoc na sobě nepozoruju. Mám se něčeho obávat?'], 'tel')}`;
}

const smerSetkani = (c, s) => { const w = J.okna(c); return s.den >= w.dopreduOd ? 'dopredu' : s.den >= w.zpetOd && s.den <= w.zpetDo ? 'zpet' : null; };

export function trasovaniHtml() {
  return `
    <section class="ktr" data-ktr aria-label="Trasování v městečku">
      <div class="ktr-lista" data-lista hidden></div>
      <div class="ktr-telo">
        <div class="ktr-scena" data-scena>
          <canvas class="ktr-platno" data-platno aria-hidden="true"></canvas>
          <div class="ktr-obal-mapy" data-mapa hidden></div>
          <div class="ktr-stitky" data-stitky aria-hidden="true"></div>
          <p class="ktr-nacitani" data-nacitani>Stavím město…</p>
          <div class="ktr-kamera" data-ovladani hidden>
            <button type="button" data-kamera="celek" aria-label="Celé město" title="Celé město">⌂</button>
            <button type="button" data-kamera="minus" aria-label="Oddálit" title="Oddálit">−</button>
            <button type="button" data-kamera="plus" aria-label="Přiblížit" title="Přiblížit">+</button>
            <button type="button" data-kamera="vlevo" aria-label="Otočit město doleva" title="Otočit doleva">↺</button>
            <button type="button" data-kamera="vpravo" aria-label="Otočit město doprava" title="Otočit doprava">↻</button>
          </div>
          <button type="button" class="ktr-prepinac" data-prepni hidden></button>
          <p class="ktr-noc" data-noc role="status" hidden></p>
        </div>
        <div class="ktr-panel" data-panel></div>
      </div>
      <div class="ktr-zaver" data-zaver hidden></div>
      <p class="ktr-poznamka">${e(POZNAMKA)} Postup se ukládá jen ve vašem prohlížeči a na certifikát nemá vliv.</p>
      <p class="ktr-hlaseni" role="status" aria-live="polite" data-hlaseni></p>
    </section>`;
}

// ---------- grafy ----------

/** Sloupce po dnech; vrstvy = [{ klic, trida, popis, obrys }]. První vrstva se kreslí vzadu. */
function krivkaSvg(pripad, dny, vrstvy, popis, sirka = 520) {
  const V = 190, L = 28, D = 44, max = Math.max(4, ...dny.flatMap(d => vrstvy.map(v => d[v.klic]))), kx = (sirka - L - 6) / dny.length, ky = (V - D - 12) / max;
  const krokY = max > 8 ? 4 : 2, kazdy = kx < 30 ? 2 : 1;
  const c = [];
  for (let y = 0; y <= max; y += krokY) c.push(`<line x1="${L}" x2="${sirka - 6}" y1="${V - D - y * ky}" y2="${V - D - y * ky}" class="ktr-g-mriz"/><text x="${L - 6}" y="${V - D - y * ky + 4}" text-anchor="end">${y}</text>`);
  dny.forEach((d, i) => {
    const x = L + i * kx;
    vrstvy.forEach((v, k) => { if (d[v.klic]) { const w = v.obrys ? kx - 4 : (kx - 10); c.push(`<rect x="${x + (kx - w) / 2}" y="${V - D - d[v.klic] * ky}" width="${w}" height="${d[v.klic] * ky}" class="${v.trida}"/>`); } void k; });
    if (i % kazdy === 0) { const [a, b] = J.datum(pripad, d.den).split(' '); c.push(`<text x="${x + kx / 2}" y="${V - D + 15}" text-anchor="middle">${a}</text><text x="${x + kx / 2}" y="${V - D + 29}" text-anchor="middle">${b}</text>`); }
  });
  return `<figure class="ktr-graf"><svg viewBox="0 0 ${sirka} ${V}" role="img" aria-label="${e(popis)}">${c.join('')}</svg>
    <figcaption>${vrstvy.map(v => `<span class="ktr-klic"><i class="${v.trida}"></i>${e(v.popis)}</span>`).join('')}</figcaption></figure>`;
}

/** Strom přenosů jako vnořený seznam: čte se i čtečkou, větve kreslí CSS. */
function stromHtml(data, h, u, hloubka = 0) {
  const o = data.obyvatele.find(q => q.id === u.id), stav = h.vi.lide[u.id];
  const op = stav?.historie.length, vedeli = stav && (stav.potvrzen !== null || J.jeNemocny(stav) || op || h.vi.zdroj === u.id);
  const kde = hloubka === 0 ? 'nákazu přinesl odjinud' : `${J.datum(h.pripad, u.den)} · ${data.mista.find(m => m.id === u.misto)?.typ.match(/dum|bytovka/) ? 'doma' : e(data.mista.find(m => m.id === u.misto)?.kde || u.misto)}`;
  return `<li><span class="ktr-uzel${u.naAkci ? ' ktr-uzel--akce' : ''}${vedeli ? '' : ' ktr-uzel--skryty'}">${ikona(op ? stav.historie.at(-1).typ : vedeli ? 'nemocny' : 'kontakt', op ? 'pod opatřením' : vedeli ? 'víte o něm' : 'nevíte o něm')}<b>${e(o.jmeno)}</b> <small>${kde.replace('přinesl', jeZena(o.jmeno) ? 'přinesla' : 'přinesl')}${vedeli ? '' : ` · ${jeZena(o.jmeno) ? 'neodhalena' : 'neodhalen'}`}</small></span>${u.deti.length ? `<ul>${u.deti.map(d => stromHtml(data, h, d, hloubka + 1)).join('')}</ul>` : ''}</li>`;
}

// ---------- hra ----------

/**
 * Hlídač poslední volby světa (3D město, nebo mapa). Každá volba si vezme nový žeton;
 * práce, která mezitím čekala (dynamický import scény, stavba města), se po doběhnutí
 * zeptá `plati(žeton)` a když už hráč zvolil něco jiného, výsledek zahodí.
 */
export function strazVolby() {
  let posledni = 0;
  return { novy: () => ++posledni, plati: z => z === posledni };
}

export function wireTrasovani(prvek, { data = null, storage, drz3d = false, nactiScenu = () => import('./kurz-trasovani-scena.js') } = {}) {
  const koren = prvek?.matches?.('[data-ktr]') ? prvek : prvek?.querySelector?.('[data-ktr]');
  if (!koren || koren.dataset.zapojeno) return null;
  koren.dataset.zapojeno = '1';
  const $ = s => koren.querySelector(s);
  const panel = $('[data-panel]'), lista = $('[data-lista]'), scenaEl = $('[data-scena]'), zaver = $('[data-zaver]'), hlaseni = $('[data-hlaseni]');
  let uloz = storage;
  if (uloz === undefined) { try { uloz = window.localStorage; } catch { uloz = null; } }
  const klidne = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let pamet = {};
  try { pamet = JSON.parse(uloz?.getItem(KLIC_TRASOVANI) || '{}') || {}; } catch { pamet = {}; }
  const zapis = () => { try { uloz?.setItem(KLIC_TRASOVANI, JSON.stringify(pamet)); } catch { /* bez úložiště hra běží dál */ } };

  let h = null, vyber = null, zalozka = 'lide', rada = null, uroven = pamet.uroven || 'lehka', svet = null, zamceno = false, zprava = null, zruseno = false, ptaSe = false;
  const jmeno = id => data.obyvatele.find(o => o.id === id)?.jmeno || id;
  // Ženská příjmení ve Vymyšlově končí na -á (hlídá test), podle toho se skloňuje sloveso.
  const a = id => (jeZena(jmeno(id)) ? 'a' : '');
  const misto = id => data.mista.find(m => m.id === id);
  const dne = d => J.datum(h.pripad, d);

  // ---------- svět: 3D, nebo mapa ----------
  const jdeWebgl = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2')); } catch { return false; } };
  const naMisto = (id) => {
    if (!h || h.konec || zamceno) return;
    vyber = { typ: 'misto', id }; ukaz(true);
  };
  const volba = strazVolby();
  const doMapy = (duvod) => {
    volba.novy(); // rozdělané načítání 3D města tím přestává platit
    svet?.zrus();
    koren.dataset.svet = 'mapa'; if (duvod) koren.dataset.duvod = duvod;
    $('[data-platno]').hidden = true; $('[data-stitky]').hidden = true; $('[data-ovladani]').hidden = true; $('[data-nacitani]').hidden = true;
    svet = spustMapu(scenaEl, data, { naMisto });
    prepinac(); aktualizujSvet();
  };
  const prepinac = () => { const t = $('[data-prepni]'); t.hidden = !jdeWebgl(); t.textContent = koren.dataset.svet === 'mapa' ? '3D město' : 'Mapa'; };
  const do3d = async () => {
    const zeton = volba.novy();
    const aktualni = () => !zruseno && volba.plati(zeton);
    svet?.zrus(); svet = null;
    koren.dataset.svet = 'nacita';
    // ztracený kontext už plátno znovu nedá, proto vždy čerstvé
    const stare = $('[data-platno]'), nove = stare.cloneNode(false); nove.hidden = false; stare.replaceWith(nove);
    $('[data-stitky]').hidden = false; $('[data-nacitani]').hidden = false;
    try {
      const m = await nactiScenu();
      // Hráč mezitím přepnul zpět na mapu (nebo odešel): dokončený import nesmí novější volbu přebít.
      if (!aktualni()) return;
      const scena = await m.spustScenu(scenaEl, data, { pohyb: !klidne, naMisto, naChybu: () => { if (aktualni()) doMapy('chyba'); }, naPomale: drz3d ? null : () => setTimeout(() => { if (!aktualni() || koren.dataset.svet !== '3d' || zamceno) return; oznam('3D město je na tomhle zařízení pomalé, přepnuto na mapu. Zpátky se dostanete tlačítkem v rohu.'); doMapy('pomale'); if (h && !h.konec) ukaz(); }, 0) });
      // Stejná kontrola po stavbě města: zastaralou scénu uvolnit a nic nepřepisovat.
      if (!aktualni()) { scena?.zrus?.(); return; }
      svet = scena;
      koren.dataset.svet = '3d'; delete koren.dataset.duvod; $('[data-nacitani]').hidden = true; $('[data-ovladani]').hidden = false;
      prepinac(); aktualizujSvet();
    } catch (err) {
      if (!aktualni()) return;
      console.warn('[trasovani] 3D město se nenačetlo, zůstává mapa:', err?.message || err);
      doMapy('chyba');
    }
  };
  const aktualizujSvet = () => {
    if (!svet) return;
    if (!h) { svet.aktualizuj({ lide: Object.fromEntries(data.obyvatele.map(o => [o.id, { kde: (data.skupiny.find(s => s.cas === 'den' && o.skupiny.includes(s.id)) || { misto: o.domov.split(':')[0] }).misto, stav: null }])), mista: {}, cary: [], vybrane: null }); return; }
    if (h.konec) {
      const cary = [...h.skryte.nakazeni.values()].filter(n => n.od).map(n => ({ z: data.obyvatele.find(o => o.id === n.od).domov.split(':')[0], do: n.misto === 'cesta' ? null : data.obyvatele.find(o => o.id === n.id).domov.split(':')[0], smer: 'prenos' }));
      const p = pohledSceny(data, h, null);
      for (const [id, l] of Object.entries(p.lide)) { const n = h.skryte.nakazeni.has(id); l.stav = n ? (l.stav && l.stav !== 'kontakt' ? 'nemocny' : 'nemocny') : null; l.uvnitr = false; l.kde = data.obyvatele.find(o => o.id === id).domov.split(':')[0]; }
      svet.aktualizuj({ ...p, mista: { [J.rozlozKlic(h.pripad.udalost, h.pripad).misto]: { smer: 'zpet' } }, cary });
      return;
    }
    svet.aktualizuj(pohledSceny(data, h, vyber));
  };

  // ---------- kousky HTML ----------
  const tlacitko = (tah, { text = NAZEV_TAHU[tah.typ], male = false, hlavni = false } = {}) => {
    const proc = J.procNe(h, tah), cena = J.CENA[tah.typ];
    return `<button type="button" class="ktr-tah${male ? ' ktr-tah--maly' : ''}${hlavni ? ' ktr-tah--hlavni' : ''}" data-tah='${e(JSON.stringify(tah))}'${proc ? ` aria-disabled="true" data-proc="${e(proc)}" title="${e(proc)}"` : ''}>${e(text)}${cena ? ` <span class="ktr-cena">${cena} h</span>` : ''}</button>`;
  };
  const odkazClovek = id => `<button type="button" class="ktr-jmeno" data-clovek="${e(id)}">${ikona(stavCloveka(h, id) || '', NAZEV_STAVU[stavCloveka(h, id)] || '')}${e(jmeno(id))}</button>`;
  const popisek = (id) => { const o = data.obyvatele.find(q => q.id === id); return `${sklon(o.vek, ['rok', 'roky', 'let'])}, ${o.cinnost}`; };
  const proc = (id) => {
    const c = h.vi.lide[id];
    if (J.jeNemocny(c)) {
      const jak = { hlaseni: 'hlášení lékaře', test: 'pozitivní test', dohled: 'onemocnění v karanténě' }[c.zpusob];
      return `${c.priznaky !== null ? `příznaky od ${dne(c.priznaky)}` : 'bez příznaků'} · ${jak || 'podezření z telefonátu'}`;
    }
    const d = J.duvodyKontaktu(h.vi, id);
    const neg = c.testy.filter(t => t.vysledek === false).at(-1);
    const casti = [];
    if (d.length) { const p = d.sort((a, b) => b.den - a.den)[0], s = h.vi.setkani[p.klic]; casti.push(p.smer === 'zpet' ? `${s.nazev} ${dne(s.den)}, společná s ${p.s.length} nemocnými` : `${s.typ === 'domov' ? 'společná domácnost' : s.nazev} ${dne(s.den)}: ${p.s.slice(0, 2).map(jmeno).join(', ')}${p.s.length > 2 ? ` a další ${p.s.length - 2}` : ''}`); } else casti.push('zatím bez rizikového styku');
    if (neg) casti.push(`negativní test z ${dne(neg.den)}`); else if (c.volano !== null) casti.push(`po telefonu ${dne(c.volano)} bez potíží`);
    return casti.join(' · ');
  };
  const radek = (id, tahy) => `<li class="ktr-radek${vyber?.typ === 'clovek' && vyber.id === id ? ' ktr-radek--vybrany' : ''}">
      <div class="ktr-radek-hlava">${odkazClovek(id)}<small>${e(popisek(id))}</small></div>
      <p>${e(proc(id))}</p>
      <div class="ktr-tahy">${tahy.map(t => tlacitko({ typ: t, id }, { male: true })).join('')}</div></li>`;

  const listaHtml = () => {
    const cely = h.pripad.u.hodiny, den = J.poradiDne(h);
    return `<div class="ktr-den"><b>Den ${Math.min(den, J.DNI_HRY)} <span>z ${J.DNI_HRY}</span></b><small>${e(J.jmenoDne(h.pripad, h.den))} ${e(dne(h.den).split(' ').slice(1).join(' '))}</small></div>
      <div class="ktr-hodiny" role="img" aria-label="Zbývá ${h.hodiny} z ${cely} hodin týmu"><span class="ktr-hodiny-cisla"><b>${h.hodiny}</b> z ${cely} h týmu</span><span class="ktr-dilky" aria-hidden="true">${Array.from({ length: cely }, (_, i) => `<i${i < h.hodiny ? ' class="plny"' : ''}></i>`).join('')}</span></div>
      <button type="button" class="ktr-poradit" data-porad>Poradit</button>
      <button type="button" class="ktr-konec-dne" data-konec-dne>${den >= J.DNI_HRY ? 'Uzavřít šetření' : 'Ukončit den'} →</button>`;
  };

  const ranoHtml = () => {
    const z = h.vi.zpravy; if (!z.length) return '<div class="ktr-rano"><h3>Ráno</h3><p>Dnes žádné nové hlášení ani výsledky.</p></div>';
    const t = { hlaseni: 'Lékař hlásí nemocného', pozitivni: 'Test pozitivní', negativni: 'Test negativní', dohled: 'Nemoc propukla v karanténě, přechod do izolace', konec: 'Opatření skončilo' };
    return `<div class="ktr-rano"><h3>Ráno na stanici</h3><ul>${z.map(x => `<li>${ikona({ hlaseni: 'nemocny', pozitivni: 'nemocny', negativni: 'zdravy', dohled: 'izolace', konec: 'kontakt' }[x.typ])}<span>${t[x.typ]}: <button type="button" class="ktr-jmeno" data-clovek="${x.id}">${e(jmeno(x.id))}</button></span></li>`).join('')}</ul></div>`;
  };

  const lideHtml = () => {
    const vse = Object.entries(h.vi.lide).filter(([, c]) => c.znamy);
    const nem = vse.filter(([, c]) => J.jeNemocny(c)).sort((a, b) => (a[1].rozhovor === null ? 0 : 1) - (b[1].rozhovor === null ? 0 : 1) || (b[1].priznaky ?? b[1].potvrzen) - (a[1].priznaky ?? a[1].potvrzen));
    const ost = vse.filter(([, c]) => !J.jeNemocny(c));
    const kar = ost.filter(([id]) => J.vOpatreni(h, id));
    const vaha = id => J.duvodyKontaktu(h.vi, id).reduce((a, d) => a + (d.smer === 'zpet' ? 2 : d.s.length) * (h.den - d.den <= 5 ? 1 : 0.2), 0);
    const kon = ost.filter(([id]) => !J.vOpatreni(h, id)).map(([id]) => [id, vaha(id)]).sort((a, b) => b[1] - a[1] || jmeno(a[0]).localeCompare(jmeno(b[0]), 'cs'));
    const rizik = kon.filter(k => k[1] >= 0.9), zbytek = kon.filter(k => k[1] < 0.9);
    const cast = (klic, nadpis, pole, tahy, otevreno, prazdne) => (pole.length || prazdne ? `<details class="ktr-cast" data-cast="${klic}"${(sbalene[klic] ?? otevreno) ? ' open' : ''}><summary>${nadpis} <span>${pole.length}</span></summary>${pole.length ? `<ul class="ktr-seznam">${pole.map(([id]) => radek(id, tahy)).join('')}</ul>` : `<p class="ktr-prazdno">${prazdne}</p>`}</details>` : '');
    return ranoHtml()
      + cast('nemocni', 'Nemocní a podezřelí', nem, ['rozhovor', 'izolace'], true)
      + cast('kontakty', 'Kontakty v riziku', rizik, ['telefon', 'test', 'karantena'], true, 'Zatím žádné. Začněte rozhovorem s nemocným: ukáže, kde byl a s kým.')
      + cast('karantena', 'V karanténě', kar, ['telefon', 'test'], false)
      + cast('ostatni', 'Ostatní známí', zbytek, ['telefon', 'test', 'karantena'], false);
  };

  const setkaniLi = (s, c) => {
    const st = J.stopaSetkani(h.vi, s), dalsi = st.zpet.length;
    return `<li><button type="button" class="ktr-misto" data-misto-odkaz="${e(s.misto)}"><b>${e(s.typ === 'domov' ? 'doma' : s.nazev)}</b> <small>${e(dne(s.den))}${s.typ === 'domov' ? '' : ` · ${e(misto(s.misto).kde)}`}</small></button>${c && smerSetkani(c, s) === 'zpet' && dalsi >= 2 && s.typ !== 'domov' ? `<em>sedí ${dalsi} nemocným</em>` : ''}<p>${s.typ === 'anonym' ? 'Kdo tam byl, si nikdo nepamatuje.' : `${s.znami.filter(x => !c || h.vi.lide[x] !== c).slice(0, 7).map(jmeno).map(e).join(', ') || 'nikdo další'}${s.znami.length > 8 ? ` a další ${s.znami.length - 8}` : ''}${s.typ === 'akce' && !s.uplny ? ' <i>(a další, které si nevybavuje)</i>' : ''}`}</p></li>`;
  };
  /** Setkání sloučená: stejná skupina ve víc dnech = jeden řádek s posledním dnem. */
  const sloucene = (pole) => {
    const m = new Map();
    for (const s of pole.sort((a, b) => a.den - b.den)) { const p = m.get(s.id); m.set(s.id, p ? { s, dny: [...p.dny, s.den] } : { s, dny: [s.den] }); }
    return [...m.values()].sort((a, b) => (a.s.typ === 'akce' ? 0 : a.s.typ === 'domov' ? 2 : 1) - (b.s.typ === 'akce' ? 0 : b.s.typ === 'domov' ? 2 : 1) || a.s.den - b.s.den);
  };

  const clovekHtml = (id) => {
    const o = data.obyvatele.find(q => q.id === id), c = J.zaznam(h, id), stav = stavCloveka(h, id);
    const hlava = `<button type="button" class="ktr-zpet" data-zavri>← Zpět na seznam</button>
      <h3 class="ktr-kdo" tabindex="-1" data-nadpis>${stav ? ikona(stav) : ''}${e(o.jmeno)}</h3><p class="ktr-kdo-popis">${e(popisek(id))} · ${e(stav ? NAZEV_STAVU[stav] : 'zatím bez souvislosti s ohniskem')}</p>`;
    if (!c.znamy) return `${hlava}<p>O tomhle člověku zatím nevíte nic, co by ho s ohniskem spojovalo. Objeví se, až ho zmíní nemocný nebo seznam účastníků.</p>`;
    const nem = J.jeNemocny(c);
    const op = J.vOpatreni(h, id);
    const rec = c.rozhovor !== null ? o.rec : c.volano !== null ? odpovedTelefon(data, h, id) : null;
    const tahy = nem ? ['rozhovor', 'izolace', ...(c.potvrzen === null ? ['test'] : [])] : ['telefon', 'test', 'karantena', ...(c.priznaky !== null ? ['rozhovor'] : [])];
    const fakta = [`<li>${e(proc(id))}</li>`];
    if (op) fakta.push(`<li>${op === 'izolace' ? 'Izolace' : 'Karanténa'} do ${e(dne(c.opatreni.do))}</li>`);
    for (const t of c.testy) fakta.push(`<li>Test z ${e(dne(t.den))}: ${t.vysledek === null ? 'výsledek zítra ráno' : t.vysledek ? '<b>pozitivní</b>' : 'negativní. Den po nákaze by ji test ještě neukázal, dlouho po nemoci už taky ne.'}</li>`);
    let okna = '';
    if (c.rozhovor !== null) {
      const w = J.okna(c), mo = Object.values(h.vi.setkani).filter(s => s.znami.includes(id));
      const zp = sloucene(mo.filter(s => smerSetkani(c, s) === 'zpet')), dop = sloucene(mo.filter(s => smerSetkani(c, s) === 'dopredu'));
      const li = pole => pole.map(({ s, dny }) => setkaniLi(s, c).replace(`${e(dne(s.den))}`, dny.length > 1 ? `${e(dne(dny[0]))} až ${e(dne(s.den))}` : e(dne(s.den)))).join('') || `<li><p>Nic, co by si vybavil${a(id)}.</p></li>`;
      okna = `<div class="ktr-okna"><section class="ktr-okno ktr-okno--zpet"><h4>◀ Zpět: kde se nakazil${a(id)}</h4><p>${e(dne(w.zpetOd))} až ${e(dne(w.zpetDo))}, tedy 4 až 2 dny před příznaky</p><ul>${li(zp)}</ul></section>
        <section class="ktr-okno ktr-okno--dopredu"><h4>▶ Dopředu: koho nakazil${a(id)}</h4><p>od ${e(dne(w.dopreduOd))}, den před příznaky</p><ul>${li(dop)}</ul></section></div>`;
    } else if (nem) okna = '<p class="ktr-tip">Rozhovor rozdělí jeho pohyb na dvě okna: kde se mohl nakazit a koho mohl nakazit.</p>';
    return `${hlava}${rec ? `<blockquote class="ktr-rec">„${e(rec)}“</blockquote>` : ''}<ul class="ktr-fakta">${fakta.join('')}</ul><div class="ktr-tahy">${tahy.map((t, i) => tlacitko({ typ: t, id }, { hlavni: i === 0 })).join('')}</div>${okna}`;
  };

  const mistoHtml = (id) => {
    const m = misto(id), set = Object.values(h.vi.setkani).filter(s => s.misto === id && s.typ !== 'domov').sort((a, b) => b.den - a.den);
    const bydli = data.obyvatele.filter(o => o.domov.split(':')[0] === id);
    const chodi = data.obyvatele.filter(o => !bydli.length && data.skupiny.some(s => s.misto === id && s.cas === 'den' && s.typ !== 'anonym' && o.skupiny.includes(s.id)));
    const zn = p => p.map(o => (h.vi.lide[o.id]?.znamy ? odkazClovek(o.id) : `<button type="button" class="ktr-jmeno ktr-jmeno--neznamy" data-clovek="${o.id}">${e(o.jmeno)}</button>`)).join('');
    return `<button type="button" class="ktr-zpet" data-zavri>← Zpět na seznam</button><h3 class="ktr-kdo" tabindex="-1" data-nadpis>${e(m.nazev)}</h3><p class="ktr-kdo-popis">${e(m.popis)}</p>
      ${bydli.length ? `<h4>Bydlí tu</h4><div class="ktr-lidi">${zn(bydli)}</div>` : ''}${chodi.length ? `<h4>Pracuje nebo se tu učí</h4><div class="ktr-lidi">${zn(chodi)}</div>` : ''}
      ${!bydli.length ? (set.length ? `<h4>Co víte z rozhovorů</h4>${set.map(setkaniKarta).join('')}` : '<p class="ktr-tip">Zatím to tu nikdo z nemocných nezmínil.</p>') : ''}`;
  };
  const setkaniKarta = (s) => {
    const st = J.stopaSetkani(h.vi, s), je = h.vi.udalost === s.klic;
    return `<div class="ktr-karta${je ? ' ktr-karta--oznacena' : ''}"><p><b>${e(s.nazev)}</b> · ${e(dne(s.den))} · ${e(misto(s.misto).kde)}</p>
      <p class="ktr-stopy"><span class="ktr-stopa ktr-stopa--zpet">◀ zpět sedí ${sklon(st.zpet.length, ['nemocnému', 'nemocným', 'nemocným'])}</span><span class="ktr-stopa ktr-stopa--dopredu">▶ známých nakažlivých tu bylo ${st.dopredu.length}</span></p>
      ${s.typ === 'anonym' ? '<p>Seznam lidí tu nikdo nevede.</p>' : `<div class="ktr-lidi">${s.znami.map(odkazClovek).join('')}</div><p class="ktr-male">${s.uplny ? 'Seznam je úplný.' : 'Známe jen ty, které si někdo vybavil.'}</p>
      <div class="ktr-tahy">${s.uplny ? '' : tlacitko({ typ: 'seznam', klic: s.klic }, { male: true, text: 'Vyžádat úplný seznam' })}<button type="button" class="ktr-tah ktr-tah--maly" data-tah='${e(JSON.stringify({ typ: 'udalost', klic: je ? null : s.klic }))}' aria-pressed="${je}">${je ? '✓ Společná událost' : 'Tady to začalo'}</button></div>`}</div>`;
  };

  const nastenkaHtml = () => {
    const vsechny = J.spolecneUdalosti(h.vi), silne = vsechny.filter(s => s.zpet >= 2 || s.klic === h.vi.udalost);
    const u = (silne.length ? silne : vsechny.filter(s => s.zpet === 1)).slice(0, 4);
    const ud = h.vi.udalost && h.vi.setkani[h.vi.udalost];
    const kand = ud ? ud.znami.filter(id => J.jeNemocny(h.vi.lide[id])).sort((a, b) => (h.vi.lide[a].priznaky ?? 99) - (h.vi.lide[b].priznaky ?? 99)) : [];
    return `<h3 class="ktr-kdo" tabindex="-1" data-nadpis>Nástěnka</h3><h4>Křivka podle prvních příznaků</h4>${krivkaSvg(h.pripad, J.krivkaZnama(h), [{ klic: 'znami', trida: 'ktr-g-znami', popis: 'nemocní, o kterých víte' }], 'Počet známých nemocných podle dne prvních příznaků', 380)}
      <h4>1. Kde to začalo?</h4><p class="ktr-male">Setkání seřazená podle toho, kolika nemocným sedí jejich zpětné okno. Vyberte jedno, volbu můžete měnit do konce.</p>
      ${u.length ? u.map(s => setkaniKarta(h.vi.setkani[s.klic])).join('') : '<p class="ktr-tip">Veďte rozhovory. Společné místo se ukáže, až budou aspoň dva.</p>'}
      <h4>2. Kdo tam nákazu přinesl?</h4>${!ud ? '<p class="ktr-male">Nejdřív označte událost.</p>' : `<p class="ktr-male">Hledejte účastníka, který měl příznaky nejpozději den po akci, dřív než ostatní. K lékaři jít nemusel, poznáte ho po telefonu.</p><div class="ktr-lidi ktr-volby">${kand.map(id => `<button type="button" class="ktr-volba" aria-pressed="${h.vi.zdroj === id}" data-tah='${e(JSON.stringify({ typ: 'zdroj', id: h.vi.zdroj === id ? null : id }))}'>${e(jmeno(id))} <small>${h.vi.lide[id].priznaky !== null ? `od ${e(dne(h.vi.lide[id].priznaky))}` : 'bez příznaků'}</small></button>`).join('') || '<p class="ktr-male">Mezi účastníky zatím neznáte žádného nemocného.</p>'}</div>`}`;
  };

  const mistaHtml = () => {
    const kl = data.mista.filter(m => m.typ !== 'dum'), po = {};
    for (const s of Object.values(h.vi.setkani)) if (s.typ !== 'domov') (po[s.misto] ||= []).push(s);
    const r = m => { const n = po[m.id]?.length || 0, z = Math.max(0, ...(po[m.id] || []).map(s => J.stopaSetkani(h.vi, s).zpet.length)); return `<li><button type="button" class="ktr-misto-radek" data-misto-odkaz="${m.id}"><b>${e(m.nazev)}</b><small>${n ? `${sklon(n, ['setkání', 'setkání', 'setkání'])}${z >= 2 ? ` · ◀ sedí ${z} nemocným` : ''}` : 'nic zmíněného'}</small></button></li>`; };
    return `<h3 class="ktr-kdo" tabindex="-1" data-nadpis>Místa</h3><ul class="ktr-mista">${kl.sort((a, b) => (po[b.id]?.length || 0) - (po[a.id]?.length || 0)).map(r).join('')}</ul><h4>Domácnosti</h4><ul class="ktr-mista">${data.mista.filter(m => m.typ === 'dum').map(m => `<li><button type="button" class="ktr-misto-radek" data-misto-odkaz="${m.id}"><b>${e(m.nazev.replace('Dům: ', ''))}</b></button></li>`).join('')}</ul>`;
  };

  const sbalene = {};
  const ZAL = [['lide', 'Lidé'], ['mista', 'Místa'], ['nastenka', 'Nástěnka']];
  const panelHtml = () => {
    const obsah = vyber?.typ === 'clovek' ? clovekHtml(vyber.id) : vyber?.typ === 'misto' ? mistoHtml(vyber.id) : zalozka === 'lide' ? lideHtml() : zalozka === 'mista' ? mistaHtml() : nastenkaHtml();
    const hotovo = (h.vi.udalost ? 1 : 0) + (h.vi.zdroj ? 1 : 0);
    return `<div class="ktr-zalozky" role="group" aria-label="Co má panel ukazovat">${ZAL.map(([k, n]) => `<button type="button" aria-pressed="${zalozka === k && !vyber}" data-zalozka="${k}">${n}${k === 'nastenka' ? ` <span>${hotovo}/2</span>` : ''}</button>`).join('')}</div>
      ${ptaSe ? `<div class="ktr-rada" role="alert"><p>Než šetření uzavřete: na nástěnce ještě ${!h.vi.udalost ? 'není označené, kde to začalo' : 'chybí, kdo nákazu přinesl'}.</p><div class="ktr-tahy"><button type="button" class="ktr-tah ktr-tah--hlavni" data-na-nastenku>Doplnit</button><button type="button" class="ktr-tah" data-konec-dne="ano">Uzavřít bez toho</button></div></div>` : ''}
      ${rada ? `<div class="ktr-rada"><p><b>Rada:</b> ${rada.tah ? `${e(NAZEV_TAHU[rada.tah.typ] || (rada.tah.typ === 'udalost' ? 'Označte, kde to začalo' : 'Označte, kdo nákazu přinesl'))}: <b>${e(rada.tah.id ? jmeno(rada.tah.id) : h.vi.setkani[rada.tah.klic].nazev)}</b>. ${e(rada.tah.proc)}` : e(rada.text)}</p><div class="ktr-tahy">${rada.tah ? `<button type="button" class="ktr-tah ktr-tah--hlavni" data-tah='${e(JSON.stringify({ typ: rada.tah.typ, ...(rada.tah.id ? { id: rada.tah.id } : { klic: rada.tah.klic }) }))}'>Udělat</button>` : ''}<button type="button" class="ktr-tah" data-radu-zavri>Zavřít</button></div></div>` : ''}
      ${zprava ? `<p class="ktr-zprava ktr-zprava--${zprava.typ}">${e(zprava.text)}</p>` : ''}
      <div class="ktr-obsah">${obsah}</div>
      <details class="ktr-legenda"><summary>Co znamenají značky</summary><ul>${Object.entries(NAZEV_STAVU).map(([k, n]) => `<li>${ikona(k)}${e(n)}</li>`).join('')}<li><span class="ktr-stopa ktr-stopa--zpet">◀</span> zpět: kde se mohl nakazit</li><li><span class="ktr-stopa ktr-stopa--dopredu">▶</span> dopředu: koho mohl nakazit</li></ul></details>`;
  };

  /** Překreslí panel a svět; fokus drží na stejném prvku, při změně obrazovky jde na nadpis. */
  const ukaz = (novyObraz = false) => {
    if (!h) { uvod(); return; }
    if (h.konec) { konecHry(); return; }
    const akt = panel.contains(document.activeElement) ? document.activeElement : null;
    const klic = akt && ['data-tah', 'data-clovek', 'data-zalozka', 'data-misto-odkaz'].map(a => (akt.hasAttribute(a) ? `[${a}="${CSS.escape(akt.getAttribute(a))}"]` : null)).find(Boolean);
    const posun = panel.scrollTop;
    lista.hidden = false; lista.innerHTML = listaHtml();
    panel.innerHTML = panelHtml();
    if (novyObraz) { panel.scrollTop = 0; if (panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: 'start' }); panel.querySelector('[data-nadpis]')?.focus({ preventScroll: true }); } else { panel.scrollTop = posun; if (klic) panel.querySelector(klic)?.focus({ preventScroll: true }); }
    aktualizujSvet();
  };
  const oznam = (surovy, typ = 'info') => { const text = jednaTecka(surovy); zprava = { text, typ }; hlaseni.textContent = text; };

  const ulozHru = () => { pamet.uroven = uroven; pamet.hra = h ? { seed: h.seed, uroven: h.pripad.uroven, tahy: h.tahy, rad: h.rad || 0 } : null; zapis(); };

  // ---------- úvod ----------
  function uvod() {
    lista.hidden = true; zaver.hidden = true; koren.dataset.faze = 'uvod';
    const ma = pamet.hra && !pamet.hra.konec;
    panel.innerHTML = `<div class="ktr-uvod"><p class="ktr-stitek-hry">Laboratoř kurzu · asi 20 minut · nepovinná</p>
      <h2 tabindex="-1" data-nadpis>Ohnisko ve Vymyšlově</h2>
      <p>Jste epidemiolog krajské hygienické stanice. Lékaři ohlásili první případy nemoci, kterou si pro tuhle hru vymýšlíme: <b>vymyšlovské horečky</b>. Ve městě žije ${data.obyvatele.length} lidí a nákaza už pár dní chodí mezi nimi.</p>
      <ol><li><b>Ptejte se nemocných.</b> Rozhovor ukáže zpětně, kde se mohli nakazit, a dopředu, koho mohli nakazit sami.</li>
      <li><b>Najděte společnou událost.</b> Její seznam účastníků odkryje lidi, o kterých lékaři ještě nevědí.</li>
      <li><b>Rozhodujte.</b> Nemocný patří do izolace, jeho kontakt do karantény. Bez důvodu nařídit nejde nic.</li></ol>
      <p>Každý den máte jen omezený počet hodin týmu. Hraje se ${J.DNI_HRY} dní.</p>
      <fieldset class="ktr-urovne"><legend>Obtížnost</legend>${data.urovne.map(u => `<label><input type="radio" name="ktr-uroven" value="${u.id}"${u.id === uroven ? ' checked' : ''}><span><b>${e(u.nazev)}</b><small>${e(u.popis)}${pamet.nejlepsi?.[u.id] ? ` Zatím nejvíc ${pamet.nejlepsi[u.id]} bodů.` : ''}</small></span></label>`).join('')}</fieldset>
      <div class="ktr-tahy">${ma ? '<button type="button" class="ktr-tah ktr-tah--hlavni" data-pokracuj>Pokračovat v rozehrané hře</button>' : ''}<button type="button" class="ktr-tah${ma ? '' : ' ktr-tah--hlavni'}" data-zacni>${ma ? 'Nový případ' : 'Přijmout případ'}</button></div>
      <details class="ktr-legenda"><summary>Jak se nemoc v téhle hře chová</summary><ul><li>Od nákazy k příznakům uplynou 2 až 4 dny.</li><li>Člověk nakažuje od dne před příznaky do pátého dne po nich.</li><li>Lékař nemocného ohlásí den nebo dva po začátku příznaků. Část lidí nemoc přechází a k lékaři nejde.</li><li>Test nákazu ukáže nejdřív druhý den po ní a nejpozději týden po příznacích, výsledek je ráno.</li><li>Dva obyvatelé mají jen obyčejnou rýmu.</li></ul></details></div>`;
    aktualizujSvet();
  }

  const zacni = (seed) => {
    const pocet = data.overene?.[uroven]?.length || 60, hrane = pamet.odehrane?.[uroven] || [];
    if (!seed) { const volne = Array.from({ length: pocet }, (_, i) => i + 1).filter(s => !hrane.includes(s)); const z = volne.length ? volne : Array.from({ length: pocet }, (_, i) => i + 1); seed = z[Math.floor(Math.random() * z.length)]; }
    h = J.novaHra(data, J.novyPripad(data, seed, uroven)); h.seed = seed; h.rad = 0;
    (pamet.odehrane ||= {})[uroven] = [...hrane.filter(s => s !== seed), seed].slice(-Math.floor(pocet * 0.8));
    koren.dataset.faze = 'hra'; zaver.hidden = true; vyber = null; zalozka = 'lide'; rada = null; zprava = null; ptaSe = false;
    ulozHru(); ukaz(true);
    lista.scrollIntoView?.({ block: 'nearest' });
  };

  const provedTah = (tah) => {
    if (zamceno) return;
    const r = J.proved(data, h, tah);
    if (r.chyba) { oznam(r.chyba, 'chyba'); ukaz(); return; }
    rada = null; ptaSe = false;
    const kdo = tah.id && jmeno(tah.id), c = tah.id && h.vi.lide[tah.id];
    let novy = false;
    if (tah.typ === 'telefon') { oznam(c.priznaky !== null ? `${kdo}: příznaky od ${dne(c.priznaky)}. Můžete nařídit izolaci a vést rozhovor.` : `${kdo}: bez příznaků.`, c.priznaky !== null ? 'pozor' : 'info'); if (vyber?.typ !== 'misto') { vyber = { typ: 'clovek', id: tah.id }; novy = true; } }
    else if (tah.typ === 'rozhovor') { const n = Object.values(h.vi.setkani).filter(s => s.zminili.includes(tah.id)).length; oznam(`${kdo}: rozhovor hotov, ${sklon(n, ['setkání', 'setkání', 'setkání'])} na mapě.`); vyber = { typ: 'clovek', id: tah.id }; novy = true; }
    else if (tah.typ === 'seznam') oznam(`${h.vi.setkani[tah.klic].nazev}: seznam má ${sklon(h.vi.setkani[tah.klic].znami.length, ['jméno', 'jména', 'jmen'])}.`);
    else if (tah.typ === 'test') oznam(`${kdo}: vzorek je v laboratoři, výsledek ráno.`);
    else if (tah.typ === 'izolace') oznam(`${kdo}: izolace do ${dne(c.opatreni.do)}.`);
    else if (tah.typ === 'karantena') oznam(`${kdo}: karanténa do ${dne(c.opatreni.do)}. Tým bude sledovat příznaky.`);
    else if (tah.typ === 'udalost') oznam(tah.klic ? `Označeno: začalo to na akci ${h.vi.setkani[tah.klic].nazev}.` : 'Označení události je zrušené.');
    else if (tah.typ === 'zdroj') oznam(tah.id ? `Označeno: nákazu přinesl${a(tah.id)} ${kdo}.` : 'Označení zdroje je zrušené.');
    ulozHru(); ukaz(novy);
  };

  const konecDne = async (potvrzeno) => {
    if (zamceno) return;
    if (J.poradiDne(h) >= J.DNI_HRY && !potvrzeno && (!h.vi.udalost || !h.vi.zdroj)) { ptaSe = true; vyber = null; ukaz(true); panel.querySelector('[data-na-nastenku]')?.focus(); return; }
    zamceno = true; rada = null; zprava = null; ptaSe = false; vyber = null; zalozka = 'lide';
    koren.dataset.zamceno = '1';
    const noc = $('[data-noc]');
    noc.textContent = `${J.jmenoDne(h.pripad, h.den)}: lidé jdou po svém…`; noc.hidden = false;
    // Trasy ukazují rozvrh města, ne to, kdo koho nakazil: to hráč nevidí.
    const rozvrh = J.rozvrh(data, h.pripad, h.den), mistaDne = {};
    for (const o of data.obyvatele) {
      const doma = o.domov.split(':')[0], drzi = J.vOpatreni(h, o.id) || (h.vi.lide[o.id] && J.jeNemocny(h.vi.lide[o.id]));
      const kde = cas => (drzi ? null : rozvrh.find(s => s.cas === cas && s.typ !== 'domov' && s.lide.includes(o.id))?.misto) || doma;
      mistaDne[o.id] = [kdeJe(data, h, o), kde('den'), kde('vecer'), doma];
    }
    if (svet && !klidne) await svet.den(mistaDne);
    if (zruseno) return;
    J.proved(data, h, { typ: 'den' });
    noc.hidden = true; zamceno = false; delete koren.dataset.zamceno;
    const z = h.vi.zpravy;
    hlaseni.textContent = h.konec ? 'Šetření skončilo.' : `Den ${J.poradiDne(h)}. ${z.length ? sklon(z.length, ['nová zpráva', 'nové zprávy', 'nových zpráv']) : 'Žádné nové zprávy'}.`;
    ulozHru(); ukaz(true);
  };

  // ---------- závěr ----------
  function konecHry() {
    const b = J.obodovat(h), f = b.fakta, v = h.pripad.vzor, ur = h.pripad.uroven, poprve = koren.dataset.faze !== 'konec';
    koren.dataset.faze = 'konec'; lista.hidden = true;
    if (!pamet.nejlepsi?.[ur] || pamet.nejlepsi[ur] < b.celkem) (pamet.nejlepsi ||= {})[ur] = b.celkem;
    if (pamet.hra) pamet.hra.konec = true;
    zapis();
    const ud = h.pripad.akce[0], prim = f.opatreni - f.zbytecna;
    const naAkci = [...h.skryte.nakazeni.values()].filter(n => n.setkani === h.pripad.udalost).length;
    const radky = [
      ['prenosy', 'Zastavené přenosy', `Bez zásahu by se nakazilo ${f.bezZasahu} lidí, u vás ${f.nakazenych}. Když jste přišli, bylo nakažených už ${f.naZacatku}.`],
      ['dohledani', 'Dohledaní nakažení', 'Kolik z nakažených našel váš tým dřív, než je stihl ohlásit lékař, nebo k nim aspoň přišel s opatřením.'],
      ['udalost', 'Společná událost', b.udalost ? `Správně: ${ud.nazev}, ${dne(0)}. Nakazilo se na ní ${lidi(naAkci)}.` : `Začalo to jinde: ${ud.nazev}, ${dne(0)}. Nakazilo se na ní ${lidi(naAkci)}.`],
      ['zdroj', 'Kdo nákazu přinesl', b.zdroj ? `Správně: ${jmeno(h.pripad.zdroj)}. Nemoc si ${jeZena(jmeno(h.pripad.zdroj)) ? 'vyzvedla na cestě mimo město a přešla' : 'vyzvedl na cestě mimo město a přešel'} ji.` : `${jeZena(jmeno(h.pripad.zdroj)) ? 'Byla' : 'Byl'} to ${jmeno(h.pripad.zdroj)}. Nemoc přechodil${a(h.pripad.zdroj)}, proto lékař nic nehlásil.`],
      ['primerenost', 'Přiměřenost opatření', f.opatreni ? `${prim} z ${f.opatreni} opatření se týkalo lidí, kteří byli nakažení nebo se s nakažlivým opravdu potkali.` : 'Nenařídili jste žádné opatření.'],
    ];
    const kr = J.krivka(data, h);
    const zpozd = [...h.skryte.nakazeni.values()].map(n => (h.vi.lide[n.id]?.potvrzen ?? null) !== null ? h.vi.lide[n.id].potvrzen - n.den : null).filter(x => x !== null);
    const prum = zpozd.length ? (zpozd.reduce((a, x) => a + x, 0) / zpozd.length).toFixed(1).replace('.', ',') : null;
    const prvniSeznam = h.vi.setkani[h.pripad.udalost]?.uplny;
    panel.innerHTML = `<div class="ktr-vysledek"><p class="ktr-stitek-hry">Šetření uzavřeno · ${e(h.pripad.u.nazev)} · případ ${e(String(h.seed ?? ''))}</p><h2 tabindex="-1" data-nadpis>${e(J.hodnoceni(b.celkem))}</h2>
      <p class="ktr-body"><b>${b.celkem}</b> ze 100 bodů${h.rad ? ` <small>s ${h.rad === 1 ? 'jednou radou' : `${h.rad} radami`}</small>` : ''}</p>
      <ul class="ktr-casti">${radky.map(([k, n, t]) => `<li><div><b>${n}</b><span>${b[k]} / ${J.VAHY[k]}</span></div><i class="ktr-pruh"><i style="width:${(b[k] / J.VAHY[k]) * 100}%"></i></i><p>${e(jednaTecka(t))}</p></li>`).join('')}</ul>
      <p>Vzorové řešení s týmiž hodinami má ${v.body.celkem} bodů a ${v.nakazenych} nakažených. Vidělo jen to, co vy.</p>
      <div class="ktr-tahy"><button type="button" class="ktr-tah ktr-tah--hlavni" data-znovu>Nový případ</button><button type="button" class="ktr-tah" data-stejny>Zkusit tenhle znovu</button></div></div>`;
    zaver.hidden = false;
    zaver.innerHTML = `<h2>Co se ve Vymyšlově opravdu stalo</h2>
      <div class="ktr-dvoje"><section><h3>Křivka ohniska</h3>${krivkaSvg(h.pripad, kr, [{ klic: 'bez', trida: 'ktr-g-bez', popis: 'bez zásahu', obrys: true }, { klic: 'skutecne', trida: 'ktr-g-skut', popis: 've vaší hře' }], 'Nakažení podle dne, kdy se u nich nemoc projevila: bez zásahu a ve vaší hře')}<p class="ktr-male">Nakažení podle dne, kdy se nemoc projevila nebo by se projevila.</p></section>
      <section><h3>Kdy jste se o nich dozvěděli</h3>${krivkaSvg(h.pripad, kr, [{ klic: 'skutecne', trida: 'ktr-g-bez', popis: 'projevila se nemoc', obrys: true }, { klic: 'hlaseno', trida: 'ktr-g-hlas', popis: 'potvrzeno u vás na stole' }], 'Srovnání dne, kdy se nemoc projevila, a dne, kdy byl případ potvrzen')}<p class="ktr-male">${prum ? `Od nákazy k potvrzení uplynulo v průměru ${prum} dne.` : 'Žádný případ nebyl potvrzen.'}</p></section></div>
      <details class="ktr-strom-obal" open><summary>Strom přenosů: kdo koho nakazil</summary><ul class="ktr-strom">${stromHtml(data, h, J.stromPrenosu(h))}</ul><p class="ktr-male">Modře lidé nakažení na společné události, tečkovaně ti, o kterých jste se nedozvěděli.</p></details>
      <h2>Co jste dělali, slovy lekce</h2>
      <div class="ktr-vyklad"><section><h3>Zpět a dopředu</h3><p>Příručka epidemiologa rozlišuje dohledávání kontaktů dopředné, které hledá, koho nemocný mohl nakazit, a zpětné, které hledá, kdo nakazil jeho. V tomhle případu vedla zpětná okna k jedné akci, na které se od jednoho člověka nakazilo ${lidi(naAkci)}. ${prvniSeznam ? 'Úplný seznam účastníků jste si vyžádali.' : 'Úplný seznam účastníků jste si nevyžádali, část lidí tak zůstala mimo váš dohled.'}</p><p>${odkazLekce('ohnisko')}</p></section>
      <section><h3>Proč rozhoduje čas</h3><p>Růst nákazy je násobný a v téhle hře lidé nakažují už den před příznaky. Kdo je v karanténě včas, nepředá nemoc nikomu mimo domácnost, i kdyby už nakažený byl. Opatření se proto podle lekce zavádějí, jakmile je zdroj a cesta přenosu známa, a ne až po dokončení celého šetření.</p><p>${odkazLekce('sireni')}</p></section>
      <section><h3>Proč čísla zaostávají</h3><p>Mezi nákazou a číslem v tabulce leží inkubační doba, návštěva lékaře, laboratorní potvrzení a hlášení. ${prum ? `U vás to dělalo v průměru ${prum} dne.` : ''} Kdo k lékaři nejde, v hlášení chybí úplně, dokud ho někdo nenajde mezi kontakty.</p><p>${odkazLekce('sireni', 'Tatáž lekce: ')}</p></section>
      <section><h3>Co hygiena smí</h3><p>Povinnost podrobit se izolaci, vyšetření a karanténním opatřením má podle zákona nemocný a člověk podezřelý z nákazy. O opatřeních v ohnisku rozhoduje hygienická stanice, protiepidemické opatření může nařídit i poskytovatel, který nákazu zjistil. Proto hra karanténu bez známého styku odmítá.</p><p>${odkazLekce('pravomoci')}</p></section></div>
      <details class="ktr-legenda"><summary>Jak začal vzorový tým</summary><ol class="ktr-vzor">${vzorKroky(v.tahy)}</ol></details>`;
    if (poprve) { panel.scrollTop = 0; panel.querySelector('[data-nadpis]')?.focus({ preventScroll: true }); koren.scrollIntoView?.({ block: 'start', behavior: klidne ? 'auto' : 'smooth' }); }
    aktualizujSvet();
  }
  const vzorKroky = (tahy) => {
    let den = 1; const ven = [];
    for (const t of tahy) { if (t.typ === 'den') { den += 1; if (den > 2) break; continue; } const [, sid] = (t.klic || '').split('|'); const kdo = t.id ? jmeno(t.id) : [...data.akce, ...data.skupiny].find(s => s.id === sid)?.nazev || ''; ven.push(`<li>Den ${den}: ${e((NAZEV_TAHU[t.typ] || (t.typ === 'udalost' ? 'Označena událost' : 'Označen zdroj')).toLowerCase())} · ${e(kdo)}</li>`); }
    return ven.join('');
  };

  // ---------- události ----------
  koren.addEventListener('toggle', (ev) => { const c = ev.target?.dataset?.cast; if (c) sbalene[c] = ev.target.open; }, true);
  koren.addEventListener('change', (ev) => { if (ev.target.name === 'ktr-uroven') { uroven = ev.target.value; pamet.uroven = uroven; zapis(); } });
  koren.addEventListener('click', (ev) => {
    const t = ev.target.closest('button'); if (!t || !koren.contains(t)) return;
    const d = t.dataset;
    if (d.kamera) { svet?.kamera(d.kamera); return; }
    if ('prepni' in d) { if (koren.dataset.svet === 'mapa') { pamet.mapa = false; do3d(); } else { pamet.mapa = true; doMapy(); } zapis(); return; }
    if (zamceno) return;
    if ('zacni' in d || 'znovu' in d) { if ('znovu' in d) { h = null; pamet.hra = null; zapis(); uvod(); panel.querySelector('[data-nadpis]')?.focus({ preventScroll: true }); koren.scrollIntoView?.({ block: 'start' }); } else zacni(); return; }
    if ('stejny' in d) { uroven = h.pripad.uroven; zacni(h.seed); koren.scrollIntoView?.({ block: 'start' }); return; }
    if ('pokracuj' in d) { obnov(); return; }
    if (!h) return;
    if (t.getAttribute('aria-disabled') === 'true') { oznam(d.proc, 'chyba'); ukaz(); return; }
    if (d.tah) { provedTah(JSON.parse(d.tah)); return; }
    if (d.zalozka) { zalozka = d.zalozka; vyber = null; zprava = null; ukaz(true); return; }
    if (d.clovek) { vyber = { typ: 'clovek', id: d.clovek }; zprava = null; ukaz(true); return; }
    if (d.mistoOdkaz) { vyber = { typ: 'misto', id: d.mistoOdkaz }; zprava = null; ukaz(true); return; }
    if ('zavri' in d) { vyber = null; ukaz(true); return; }
    if ('naNastenku' in d) { ptaSe = false; zalozka = 'nastenka'; vyber = null; ukaz(true); return; }
    if ('raduZavri' in d) { rada = null; ukaz(); return; }
    if ('porad' in d) { const r = J.dalsiTah(h); h.rad = (h.rad || 0) + 1; rada = r ? { tah: r } : { text: 'Dnes už nic důležitého nezbývá, ukončete den.' }; ulozHru(); hlaseni.textContent = 'Rada je v panelu.'; ukaz(); panel.querySelector('.ktr-rada')?.scrollIntoView({ block: 'nearest' }); return; }
    if ('konecDne' in d) konecDne(d.konecDne === 'ano');
  });
  const obnov = () => {
    const p = pamet.hra;
    try { h = J.prehraj(data, p); h.seed = p.seed; h.rad = p.rad || 0; uroven = p.uroven; koren.dataset.faze = 'hra'; } catch { h = null; pamet.hra = null; zapis(); }
    ukaz(true);
  };

  let pozor = null;
  const start = async () => {
    if (!data) {
      const r = await fetch('data/kurz-trasovani.json');
      if (!r.ok) throw new Error(`data/kurz-trasovani.json: HTTP ${r.status}`);
      data = await r.json();
    }
    uvod();
    if (pamet.mapa || !jdeWebgl()) { doMapy(pamet.mapa ? 'volba' : 'webgl'); return; }
    let nacteno = false;
    pozor = new IntersectionObserver((z) => { const v = z.some(q => q.isIntersecting); if (v && !nacteno) { nacteno = true; do3d(); } svet?.viditelnost(v); }, { rootMargin: '150px' });
    pozor.observe(scenaEl);
  };
  const pripraveno = start().catch((err) => { console.error(err); panel.innerHTML = '<p class="kur-chyba">Hru se nepodařilo načíst. Zkuste stránku obnovit.</p>'; });
  const zrus = () => { zruseno = true; pozor?.disconnect(); svet?.zrus(); svet = null; };
  window.addEventListener('pagehide', (ev) => { if (!ev.persisted) zrus(); }, { once: true });
  return { pripraveno, zrus, stav: () => ({ hra: h, svet: svet?.stav?.() ?? null, zamceno }) };
}
