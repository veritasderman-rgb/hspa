// Laboratoře kurzu: čisté funkce bez DOM (data/kurz-laboratore.json).
// Výpočet podílů nemocných v tabulce „kdo co jedl“, vyhodnocení úloh Laboratoře
// šíření, stav rozehrané Laboratoře ohniska, uložení do localStorage a validace dat.
// Rozhraní: src/kurz-lab.js (vstup), src/kurz-lab-sireni.js, src/kurz-lab-ohnisko.js.

import { escapeHtml, SOUSEDNI_ZDROJE } from './kurz-engine.js';
import { simuluj, efektivniR, prahImunity } from './kurz-lab-seir.js';
import { STAB } from './kurz-stab-registrace.js';

/** localStorage: { [id laboratoře]: stav }. Postup v laboratoři nepodmiňuje certifikát. */
export const KLIC_LAB = 'hspa-kurz-laboratore';

/**
 * Co o laboratoři potřebuje lekce dřív, než se načtou data (blok „Laboratoř“).
 * `vlastniData` = laboratoř má data a testy jinde (v data/kurz-laboratore.json jen prázdný záznam),
 * `stranka` = neběží v lekci, blok na ni jen odkáže.
 */
export const LABORATORE = Object.freeze({
  'kurz-lab-sireni': { modul: 'epidemiologie-nakazy', lekce: 4, nazev: 'Laboratoř šíření', popis: 'Tři posuvníky a jedna křivka: reprodukční číslo, podíl imunních a opatření. Tři krátké úlohy s okamžitou odpovědí.', minut: 5 },
  'kurz-lab-ohnisko': { modul: 'epidemiologie-nakazy', lekce: 3, nazev: 'Laboratoř ohniska', popis: 'Záhada z Oyster Bay, léto 1906: šest nemocných v jednom domě. Projdete kroky vyšetřování ohniska s dokumenty, křivkou a tabulkou, kdo co jedl.', minut: 15 },
  // Hra Trasování v městečku běží na samostatné stránce (3D město potřebuje šířku): blok v lekci je jen odkaz.
  'kurz-trasovani': { modul: 'epidemiologie-nakazy', lekce: 3, nazev: 'Trasování v městečku', popis: 'Hra na samostatné stránce: v městečku z modulu Ochrana veřejného zdraví vyšetříte ohnisko smyšlené nemoci. Ptáte se nemocných, hledáte společnou událost a rozhodujete, koho poslat do karantény.', minut: 20, stranka: 'kurz-trasovani.html', vlastniData: true },
  // Hra Krizový štáb: vlastní data a testy (příznak vlastniData), viz src/kurz-stab-registrace.js.
  [STAB.id]: Object.freeze({ ...STAB.meta }),
});

/** Id laboratoří, které patří k dané lekci modulu (lekce se čísluje od jedné). */
export function labyLekce(modulId, lekce) {
  return Object.entries(LABORATORE).filter(([, l]) => l.modul === modulId && l.lekce === lekce).map(([id]) => id);
}

const cs = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });
/** Celé číslo s českým oddělovačem tisíců. */
export const cele = v => cs.format(Math.round(v));
/** Desetinné číslo s čárkou. */
export const desetinne = (v, mist = 1) => v.toFixed(mist).replace('.', ',');
/** Podíl 0–1 jako procenta. */
// Nezlomitelná mezera: „14,0 %“ se nesmí rozdělit na konci řádku.
export const procenta = (v, mist = 0) => `${desetinne(v * 100, mist)}\u00a0%`;

/** Text s odkazy na zdroje laboratoře: [n] → odkaz na položku seznamu zdrojů. */
export function sOdkazy(text, labId, zdrojeIds) {
  const zname = zdrojeIds instanceof Set ? zdrojeIds : new Set(zdrojeIds || []);
  return escapeHtml(text).replace(/\[(\d+)\]/g, (cele, n) => (zname.has(Number(n))
    ? `<sup class="kur-refs"><a class="kur-ref" href="#${escapeHtml(labId)}-zdroj-${n}" aria-label="Zdroj ${n}">${n}</a></sup>`
    : cele)).replace(SOUSEDNI_ZDROJE, ', ');
}

/* ---------- uložení ---------- */

export function nactiLab(storage) {
  try {
    const o = JSON.parse(storage?.getItem(KLIC_LAB) || '{}');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch { return {}; }
}

/** Nový celkový stav s přepsaným stavem jedné laboratoře (vstup nemění). */
export function zapisLab(vse, id, stav) {
  return { ...(vse && typeof vse === 'object' ? vse : {}), [id]: stav };
}

/* ---------- Laboratoř šíření ---------- */

const mezi = (v, a, b) => Math.min(b, Math.max(a, v));

/** Výchozí nastavení posuvníků, nebo nastavení úlohy. */
export function vychoziNastaveni(lab, uloha) {
  const n = {};
  for (const [k, p] of Object.entries(lab.posuvniky)) n[k] = p.vychozi;
  return { ...n, ...(uloha?.nastaveni || {}) };
}

/** Ořízne nastavení do mezí posuvníků a zaokrouhlí na jejich krok. */
export function ocistiNastaveni(lab, n) {
  const cisty = {};
  for (const [k, p] of Object.entries(lab.posuvniky)) {
    const v = typeof n?.[k] === 'number' && Number.isFinite(n[k]) ? n[k] : p.vychozi;
    cisty[k] = Math.round(mezi(v, p.min, p.max) / p.krok) * p.krok;
    cisty[k] = Math.round(cisty[k] * 1000) / 1000;
  }
  return cisty;
}

/** Nastavení posuvníků (procenta) → parametry modelu (podíly). */
export function parametryModelu(lab, n) {
  const m = lab.model;
  return {
    populace: m.populace, nakazlivi0: m.nakazlivi0, latence: m.latence, nakazlivost: m.nakazlivost,
    dny: m.dny, krokuZaDen: m.krokuZaDen,
    r0: n.r0,
    imunni: n.imunni / 100,
    opatreni: n.sila > 0 ? { od: n.od, do: m.dny, sila: n.sila / 100 } : null,
  };
}

/**
 * Vyhodnotí úlohu pro dané nastavení. Vrací { stav, text, cast, hotovo }:
 * stav = 'ok' | 'malo' | 'moc' | 'mimo' | 'start', cast = splněná dílčí hodnota (jen u prahu),
 * hotovo = úloha splněna celá. `splneno` = dílčí hodnoty splněné dřív.
 */
export function vyhodnotUlohu(lab, uloha, nastaveni, splneno = []) {
  const n = nastaveni;
  const cil = uloha.cil;
  if (cil.typ === 'prah') {
    const hodnota = cil.hodnoty.find(h => Math.abs(h - n.r0) < 0.05);
    const zbyva = cil.hodnoty.filter(h => !splneno.includes(h));
    if (hodnota === undefined) {
      return { stav: 'mimo', text: `Nastavte R0 na ${cil.hodnoty.join(' nebo ')}.`, cast: null, hotovo: zbyva.length === 0 };
    }
    const r = efektivniR(n.r0, n.imunni / 100);
    const prah = prahImunity(n.r0);
    if (r > 1) {
      return { stav: 'malo', text: `Při ${desetinne(n.imunni)} % imunních je efektivní reprodukční číslo ${desetinne(r, 2)}. Případů přibývá, imunních je málo.`, cast: null, hotovo: zbyva.length === 0 };
    }
    if (n.imunni / 100 > prah + cil.tolerance) {
      return { stav: 'moc', text: `Případů nepřibývá (R = ${desetinne(r, 2)}), ale jste nad prahem. Ubírejte imunní, dokud R nepřekročí jednu, a vraťte se o krok zpět.`, cast: null, hotovo: zbyva.length === 0 };
    }
    const po = zbyva.filter(h => h !== hodnota);
    return {
      stav: 'ok',
      text: `Práh pro R0 = ${hodnota} je zhruba ${desetinne(prah * 100)} %: jedna minus jedna lomeno ${hodnota}.${po.length ? ` Teď zkuste R0 = ${po.join(' a ')}.` : ''}`,
      cast: hodnota,
      hotovo: po.length === 0,
    };
  }
  if (cil.typ === 'zpozdeni') {
    const ted = simuluj(parametryModelu(lab, n)).souhrn;
    const vrchol = s => `na vrcholu je ${cele(s.vrchol)} nakažlivých najednou, a to ${s.denVrcholu}. den`;
    if (n.od === cil.zaklad) {
      return { stav: 'start', text: `Opatření od ${cil.zaklad}. dne: ${vrchol(ted)}. Posuňte začátek na ${cil.pozdeji}. den.`, cast: null, hotovo: splneno.includes('hotovo') };
    }
    const zaklad = simuluj(parametryModelu(lab, { ...n, od: cil.zaklad })).souhrn;
    const pomer = ted.vrchol / zaklad.vrchol;
    const posun = ted.denVrcholu - zaklad.denVrcholu;
    const dost = n.od >= cil.pozdeji;
    return {
      stav: dost ? 'ok' : 'malo',
      text: `Opatření od ${n.od}. dne: ${vrchol(ted)}. Proti začátku ${cil.zaklad}. den je vrchol ${pomer >= 1 ? `${desetinne(pomer)}× vyšší` : `${desetinne(1 / pomer)}× nižší`}${posun ? ` a přijde o ${Math.abs(posun)} ${Math.abs(posun) === 1 ? 'den' : Math.abs(posun) < 5 ? 'dny' : 'dní'} ${posun > 0 ? 'později' : 'dřív'}` : ''}. Celkem se nakazí ${cele(ted.nakazeno)} lidí místo ${cele(zaklad.nakazeno)}.${dost ? '' : ` Posuňte začátek až na ${cil.pozdeji}. den.`}`,
      cast: dost ? 'hotovo' : null,
      hotovo: dost || splneno.includes('hotovo'),
    };
  }
  if (cil.typ === 'sila') {
    const vnimavi = 1 - n.imunni / 100;
    const r = efektivniR(n.r0, n.imunni / 100, n.sila / 100);
    const potreba = Math.max(0, 1 - 1 / (n.r0 * vnimavi));
    if (r > 1) {
      return { stav: 'malo', text: `S opatřením ${n.sila} % je efektivní reprodukční číslo ${desetinne(r, 2)}. Případů pořád přibývá.`, cast: null, hotovo: splneno.includes('hotovo') };
    }
    if (n.sila / 100 > potreba + cil.tolerance) {
      return { stav: 'moc', text: `Případů nepřibývá (R = ${desetinne(r, 2)}), ale opatření je silnější, než je nutné. Zkuste ubrat.`, cast: null, hotovo: splneno.includes('hotovo') };
    }
    return { stav: 'ok', text: `Stačí snížit přenos o ${n.sila} %: efektivní reprodukční číslo je ${desetinne(r, 2)}.`, cast: 'hotovo', hotovo: true };
  }
  return { stav: 'mimo', text: '', cast: null, hotovo: false };
}

/* ---------- Laboratoř ohniska ---------- */

/**
 * Podíl nemocných mezi těmi, kdo jídlo jedli, a těmi, kdo ho nejedli.
 * Vrací { jedli: { nemocni, celkem, podil }, nejedli: { … }, rozdil }.
 * Prázdná skupina má podil = null a rozdil = null (není s kým srovnávat).
 */
export function podilyJidla(osoby, jidloId) {
  const skupina = lide => {
    const nemocni = lide.filter(o => o.nemocny).length;
    return { nemocni, celkem: lide.length, podil: lide.length ? nemocni / lide.length : null };
  };
  const jedli = skupina(osoby.filter(o => (o.jedl || []).includes(jidloId)));
  const nejedli = skupina(osoby.filter(o => !(o.jedl || []).includes(jidloId)));
  return { jedli, nejedli, rozdil: jedli.podil === null || nejedli.podil === null ? null : jedli.podil - nejedli.podil };
}

/** Všechna rozhodnutí kroku: otázky a položky seznamu podezřelých. */
export function rozhodnutiKroku(krok) {
  return [
    ...(krok.vylouceni || []).map(v => ({ id: `v-${v.id}`, hodnoceno: true })),
    ...(krok.otazky || []).map(o => ({ id: o.id, hodnoceno: !o.bez_hodnoceni })),
  ];
}

export function prazdnyStavOhniska() {
  return { v: 1, krok: 0, odpovedi: {}, jidlo: null, dokonceno: null };
}

/** Uložený stav ohniska očištěný proti datům; vadná data = prázdný stav. */
export function ocistiStavOhniska(lab, s) {
  const p = prazdnyStavOhniska();
  if (!s || typeof s !== 'object' || s.v !== 1) return p;
  const zname = new Set(lab.kroky.flatMap(k => rozhodnutiKroku(k).map(r => r.id)));
  for (const [id, o] of Object.entries(s.odpovedi && typeof s.odpovedi === 'object' ? s.odpovedi : {})) {
    if (!zname.has(id) || !o || typeof o !== 'object') continue;
    p.odpovedi[id] = { prvni: o.prvni, posledni: o.posledni, hotovo: o.hotovo === true, napoprve: o.napoprve === true };
  }
  const jidla = (lab.kroky.find(k => k.tabulka)?.tabulka.jidla || []).map(j => j.id);
  p.jidlo = jidla.includes(s.jidlo) ? s.jidlo : null;
  p.dokonceno = typeof s.dokonceno === 'string' ? s.dokonceno : null;
  const max = odemcenyKrok(lab, p);
  p.krok = Number.isInteger(s.krok) ? mezi(s.krok, 0, max) : 0;
  return p;
}

/**
 * Zapíše odpověď (vstup nemění). `spravne` = zvolená možnost je správná; u otázky
 * bez hodnocení je hotovo po jakékoli volbě. První volba se pamatuje pro skóre.
 */
export function zapisOdpoved(stav, id, volba, spravne) {
  const pred = stav.odpovedi[id];
  if (pred?.hotovo && spravne !== null) return stav;
  const hotovo = spravne === null ? true : spravne === true;
  return {
    ...stav,
    odpovedi: {
      ...stav.odpovedi,
      [id]: { prvni: pred ? pred.prvni : volba, posledni: volba, hotovo, napoprve: pred ? pred.napoprve : spravne === true },
    },
  };
}

/** Krok je hotový, když jsou rozhodnutá všechna jeho rozhodnutí. */
export function krokHotov(krok, stav) {
  return rozhodnutiKroku(krok).every(r => stav.odpovedi[r.id]?.hotovo);
}

/** Index nejvyššího kroku, kam se smí (poslední index = shrnutí za kroky). */
export function odemcenyKrok(lab, stav) {
  let i = 0;
  while (i < lab.kroky.length && krokHotov(lab.kroky[i], stav)) i++;
  return i;
}

/** Skóre: kolik hodnocených rozhodnutí bylo správně napoprvé. */
export function skoreOhniska(lab, stav) {
  const hodnocena = lab.kroky.flatMap(k => rozhodnutiKroku(k)).filter(r => r.hodnoceno);
  return { napoprve: hodnocena.filter(r => stav.odpovedi[r.id]?.napoprve).length, celkem: hodnocena.length };
}

/* ---------- validace dat ---------- */

const jeText = (v, min = 1) => typeof v === 'string' && v.trim().length >= min;
const DEN = /^\d{4}-\d{2}-\d{2}$/;
// Rozhraní je česky a s diakritikou; v textech nemají být zbytky po strojovém převodu.
const ZAKAZANE = /\bTODO\b|\bXXX\b|lorem ipsum/i;

/** Vrátí seznam chyb v data/kurz-laboratore.json (prázdný = v pořádku). */
export function validujLaboratore(data) {
  const ch = [];
  const lab = data?.laboratore;
  if (!lab || typeof lab !== 'object') return ['chybí objekt laboratore'];
  for (const id of Object.keys(LABORATORE)) if (!lab[id]) ch.push(`chybí laboratoř ${id}`);
  for (const [id, l] of Object.entries(lab)) {
    const kde = t => ch.push(`${id}: ${t}`);
    if (!LABORATORE[id]) kde('není v seznamu LABORATORE (src/kurz-lab-engine.js)');
    else if (LABORATORE[id].vlastniData) {
      // Laboratoř s vlastními daty a vlastní validací (Krizový štáb): tady jen prázdný záznam.
      if (!l || typeof l !== 'object' || Array.isArray(l) || Object.keys(l).length) kde('laboratoř s vlastními daty má mít prázdný záznam {}');
      continue;
    } else {
      if (LABORATORE[id].nazev !== l.nazev) kde('název se liší od LABORATORE');
      if (LABORATORE[id].minut !== l.minut) kde('délka se liší od LABORATORE');
      if (LABORATORE[id].modul !== l.modul || LABORATORE[id].lekce !== l.lekce) kde('modul nebo lekce se liší od LABORATORE');
    }
    for (const k of ['nazev', 'podtitul', 'modul']) if (!jeText(l[k])) kde(`chybí ${k}`);
    if (!jeText(l.upozorneni, 60)) kde('chybí upozornění, co je ilustrace nebo cvičná část');
    if (!Number.isInteger(l.lekce) || l.lekce < 1) kde('lekce má být kladné celé číslo');
    const zdroje = new Set((l.zdroje || []).map(z => z.id));
    if (!zdroje.size) kde('chybí zdroje');
    for (const z of l.zdroje || []) if (!jeText(z.titul) || !/^https:\/\//.test(z.url || '')) kde(`zdroj ${z.id}: chybí titul nebo https odkaz`);
    const texty = [];
    const sber = o => {
      if (typeof o === 'string') texty.push(o);
      else if (Array.isArray(o)) o.forEach(sber);
      else if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => { if (k !== 'url') sber(v); });
    };
    sber(l);
    const citovane = new Set();
    for (const t of texty) {
      if (ZAKAZANE.test(t)) kde(`pracovní značka v textu: ${t.slice(0, 40)}`);
      for (const m of t.matchAll(/\[(\d+)\]/g)) {
        citovane.add(Number(m[1]));
        if (!zdroje.has(Number(m[1]))) kde(`odkaz na neexistující zdroj [${m[1]}]`);
      }
    }
    if (l.posuvniky) validujSireni(l, kde);
    if (l.kroky) {
      validujOhnisko(l, kde);
      for (const z of zdroje) if (!citovane.has(z)) kde(`zdroj ${z} není v textu citován`);
    }
    if (!l.posuvniky && !l.kroky) kde('neznámý druh laboratoře');
  }
  return ch;
}

function validujSireni(l, kde) {
  const m = l.model || {};
  for (const k of ['populace', 'nakazlivi0', 'latence', 'nakazlivost', 'dny', 'krokuZaDen']) if (!(m[k] > 0)) kde(`model.${k} má být kladné číslo`);
  if (!jeText(m.popis, 40)) kde('model.popis chybí');
  if (!/ilustrac/i.test(l.upozorneni) || !/předpověď/i.test(l.upozorneni)) kde('upozornění má říct, že model je ilustrace, ne předpověď');
  for (const k of ['r0', 'imunni', 'od', 'sila']) {
    const p = l.posuvniky?.[k];
    if (!p || !jeText(p.nazev) || !(p.max > p.min) || !(p.krok > 0) || !(p.vychozi >= p.min && p.vychozi <= p.max)) kde(`posuvník ${k} je neúplný`);
  }
  if ((l.ulohy || []).length !== 3) kde('mají být právě tři úlohy');
  const ids = new Set();
  for (const u of l.ulohy || []) {
    if (ids.has(u.id)) kde(`duplicitní úloha ${u.id}`);
    ids.add(u.id);
    for (const k of ['nazev', 'zadani', 'hotovo']) if (!jeText(u[k], 10)) kde(`úloha ${u.id}: chybí ${k}`);
    if (!['prah', 'zpozdeni', 'sila'].includes(u.cil?.typ)) kde(`úloha ${u.id}: neznámý cíl`);
    for (const z of u.zamceno || []) if (!l.posuvniky?.[z]) kde(`úloha ${u.id}: zamyká neznámý posuvník ${z}`);
    for (const [k, v] of Object.entries(u.nastaveni || {})) {
      const p = l.posuvniky?.[k];
      if (!p || !(v >= p.min && v <= p.max)) kde(`úloha ${u.id}: nastavení ${k} je mimo posuvník`);
    }
    // Úloha musí jít splnit jen posuvníky, které nejsou zamčené.
    const volne = Object.keys(l.posuvniky || {}).filter(k => !(u.zamceno || []).includes(k));
    const potreba = { prah: ['r0', 'imunni'], zpozdeni: ['od'], sila: ['sila'] }[u.cil?.typ] || [];
    for (const k of potreba) if (!volne.includes(k)) kde(`úloha ${u.id}: potřebný posuvník ${k} je zamčený`);
  }
}

function validujOhnisko(l, kde) {
  const idRozhodnuti = new Set();
  const idKroku = new Set();
  const vsechnyOtazky = new Set();
  for (const k of l.kroky) {
    const tady = t => kde(`krok ${k.id}: ${t}`);
    if (idKroku.has(k.id)) tady('duplicitní id');
    idKroku.add(k.id);
    for (const p of ['nazev', 'krok_lekce']) if (!jeText(k[p])) tady(`chybí ${p}`);
    const dokumenty = new Set((k.dokumenty || []).map(d => d.id));
    if (!dokumenty.size) tady('krok nemá dokument');
    for (const d of k.dokumenty || []) if (!jeText(d.nazev) || !(d.odstavce || []).length) tady(`dokument ${d.id} je prázdný`);
    if (!(k.otazky || []).length) tady('krok nemá otázku');
    for (const o of k.otazky || []) {
      if (idRozhodnuti.has(o.id)) tady(`duplicitní otázka ${o.id}`);
      idRozhodnuti.add(o.id); vsechnyOtazky.add(o.id);
      // Otázka se smí opírat jen o dokument téhož kroku: dřív byly otázky o krok
      // posunuté za dokumenty a odpověď prozradil text, který přišel s nimi.
      if (!dokumenty.has(o.opora)) tady(`otázka ${o.id} se neopírá o dokument téhož kroku`);
      if (!jeText(o.text, 10)) tady(`otázka ${o.id} nemá text`);
      const m = o.moznosti || [];
      if (m.length < 3) tady(`otázka ${o.id} má mít aspoň tři možnosti`);
      for (const x of m) if (!jeText(x.text) || !jeText(x.vysvetleni, 20)) tady(`otázka ${o.id}: možnost bez textu nebo vysvětlení`);
      const spravne = m.filter(x => x.spravne === true).length;
      if (o.bez_hodnoceni ? spravne !== 0 : spravne !== 1) tady(`otázka ${o.id}: ${o.bez_hodnoceni ? 'nemá mít správnou odpověď' : 'má mít právě jednu správnou odpověď'}`);
    }
    for (const p of k.prvky || []) {
      if (!['krivka', 'vylouceni', 'tabulka', 'domacnosti'].includes(p)) tady(`neznámý prvek ${p}`);
      if (p !== 'krivka' && !k[p]) tady(`prvek ${p} nemá data`);
    }
    for (const v of k.vylouceni || []) {
      if (!['vyloucit', 'proverit'].includes(v.verdikt)) tady(`podezřelý ${v.id}: neznámý verdikt`);
      if (!jeText(v.dukaz, 20) || !jeText(v.vysvetleni, 20)) tady(`podezřelý ${v.id}: chybí důkaz nebo vysvětlení`);
    }
    if (k.tabulka) {
      const t = k.tabulka;
      const jidla = new Set((t.jidla || []).map(j => j.id));
      const osoby = t.osoby || [];
      if (!/cvičn/i.test(t.poznamka || '')) tady('tabulka musí být označena jako cvičná');
      for (const o of osoby) for (const j of o.jedl || []) if (!jidla.has(j)) tady(`osoba ${o.id} jedla neznámé jídlo ${j}`);
      if (new Set(osoby.map(o => o.id)).size !== osoby.length) tady('duplicitní osoba v tabulce');
      // Počty v tabulce musí sedět s textem dokumentů („šest … z jedenácti“).
      if (osoby.length !== 11 || osoby.filter(o => o.nemocny).length !== 6) tady('tabulka má mít 11 osob, z toho 6 nemocných');
      // Otázka na jídlo musí mít mezi možnostmi jen jídla z tabulky a správná musí být ta s největším rozdílem.
      const poradi = [...jidla].map(j => ({ j, r: podilyJidla(osoby, j).rozdil })).filter(x => x.r !== null).sort((a, b) => b.r - a.r);
      const nej = (t.jidla || []).find(j => j.id === poradi[0]?.j);
      const otazka = (k.otazky || []).find(o => o.id === 'o-jidlo');
      const spravna = otazka?.moznosti.find(x => x.spravne);
      if (!nej || !spravna || !nej.nazev.startsWith(spravna.text)) tady('správná odpověď na otázku o jídle neodpovídá jídlu s největším rozdílem podílů');
      if (poradi.length > 1 && poradi[0].r - poradi[1].r < 0.3) tady('rozdíl mezi prvním a druhým jídlem je příliš malý, úloha by nebyla jednoznačná');
    }
  }
  const c = l.krivka;
  if (!c) kde('chybí krivka');
  else {
    for (const p of [...(c.pripady || []), ...(c.udalosti || [])]) if (!DEN.test(p.den) || p.den < c.od || p.den > c.do) kde(`křivka: den ${p.den} je mimo osu`);
    if ((c.pripady || []).reduce((s, p) => s + p.pocet, 0) !== 6) kde('křivka má mít šest případů');
    if ((c.pripady || []).some(p => !p.dolozeno) && !/cvičn/i.test(c.poznamka || '')) kde('křivka s nedoloženými dny musí být označena jako cvičná');
    if (c.okno && !vsechnyOtazky.has(c.okno.po_otazce)) kde('křivka: okno se váže na neexistující otázku');
  }
  if (!jeText(l.shrnuti?.nadpis) || (l.shrnuti?.body || []).length < 3 || !jeText(l.shrnuti?.cvicne, 20)) kde('shrnutí je neúplné');
}
