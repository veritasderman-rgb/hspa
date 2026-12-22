// Krizový štáb: poradci a jejich brífinky. Čisté funkce bez DOM.
//
// Každé kolo dostane hráč od pěti poradců krátký brífink složený ze stavu hry:
// věta o stavu v jejich oboru, reakce na poslední rozhodnutí, událost nebo na
// kolegu a doporučení. Věty se berou z banky v data/kurz-stab-brifinky.json
// a během jedné hry se žádná nezopakuje. Čísla se do vět nevkládají, stojí
// v samostatném datovém řádku; díky tomu jde banku namluvit předem.
//
// Poradci se během hry mění: rezignace po opakovaně nevyslyšené radě,
// odvolání po propadu důvěry nebo po přetížení nemocnic, jinak jedna
// plánovaná rotace. Každá role se mění nejvýš jednou.

import { vytvorRng, scenarPodleId, opatreniScenare, lzeZapnout, incidence } from './kurz-stab-jadro.js';

/** Závažnost košů: 0 nejlepší, 4 nejhorší. */
export const ZAVAZNOST = {
  epi: { klid: 0, pokles: 1, plato: 2, rust: 3, rust_rychly: 4 },
  nemocnice: { volno: 0, plni_se: 1, napjato: 2, na_hrane: 3, pretizeno: 4 },
  ekonomika: { bez_zateze: 0, mirna: 1, nemocnost: 2, citelna: 3, tezka: 4 },
  komunikace: { vysoka: 0, drzi: 1, klesa: 2, nizka: 3, kolaps: 4 },
  logistika: { v_pohode: 0, na_kapacite: 1, nestiha: 2, testy: 3, zahlcena: 4 },
};

/** Od jaké závažnosti osoba tlačí na přidání a do jaké je ochotná ubírat. */
const POVAHA = {
  alma: { pridatOd: 2, ubratDo: 0 }, kvido: { pridatOd: 3, ubratDo: 1 },
  oto: { pridatOd: 1, ubratDo: 0 }, dora: { pridatOd: 2, ubratDo: 0 },
  ema: { ubratOd: 3, nejdrivKompenzace: true }, leo: { ubratOd: 3, nejdrivKompenzace: false },
  viki: { ubratOd: 3 }, max: { ubratOd: 2 },
  bruno: { pridatOd: 1, ubratDo: 0 }, ria: { pridatOd: 1, ubratDo: 0 },
};

const UROVEN = { mz: 0, vlada: 1 };
const posledni = stav => stav.historie[stav.historie.length - 1] || null;

/** Do kterého koše patří stav hry z pohledu dané role. */
export function kosRole(roleId, stav, scenar) {
  const h = posledni(stav);
  if (roleId === 'epi') {
    if (!h) return 'klid';
    const inc = incidence(stav, scenar);
    const prah = scenar.pravidla.rozumna.incidence[0];
    if (inc < prah * 0.5 || (inc < prah && h.rust < 0.6)) return 'klid';
    if (h.rust > 0.6) return 'rust_rychly';
    if (h.rust > 0.1) return 'rust';
    if (h.rust >= -0.1) return 'plato';
    return 'pokles';
  }
  if (roleId === 'nemocnice') {
    if (!h) return 'volno';
    if (h.dniPretizeni > 0) return 'pretizeno';
    if (h.obsazenost >= 0.9) return 'na_hrane';
    if (h.obsazenost >= 0.6) return 'napjato';
    if (h.obsazenost >= 0.25) return 'plni_se';
    return 'volno';
  }
  if (roleId === 'ekonomika') {
    if (!h) return 'bez_zateze';
    const pasma = scenar.pravidla.ekonomika.pasma; // [vysoká, střední, nízká] za celou hru
    const zaKolo = h.cenaOpatreni * 12;
    if (h.cenaEkonomika - h.cenaOpatreni > h.cenaOpatreni && h.nemocnost > 0.01) return 'nemocnost';
    if (zaKolo >= pasma[0]) return 'tezka';
    if (zaKolo >= pasma[1]) return 'citelna';
    if (zaKolo >= pasma[2] * 0.25) return 'mirna';
    return 'bez_zateze';
  }
  if (roleId === 'komunikace') {
    const d = stav.duvera;
    if (d >= 65) return 'vysoka';
    if (d >= 50) return 'drzi';
    if (d >= 35) return 'klesa';
    if (d >= 20) return 'nizka';
    return 'kolaps';
  }
  if (roleId === 'logistika') {
    if (!h) return 'v_pohode';
    if (h.nasyceneTesty >= 3) return 'testy';
    if (h.trasovaniStiha >= 0.98) return 'v_pohode';
    if (h.trasovaniStiha >= 0.75) return 'na_kapacite';
    if (h.trasovaniStiha >= 0.3) return 'nestiha';
    return 'zahlcena';
  }
  throw new Error(`Neznámá role: ${roleId}`);
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h | 0;
}

/** Založí štáb: kdo začíná v které roli a kdy přijde plánovaná rotace. */
export function novyStab(brif, seed) {
  const rng = vytvorRng(seed ^ 0x5bd1e995);
  const sestava = {};
  for (const r of brif.role) {
    const lide = brif.osoby.filter(o => o.role === r.id);
    sestava[r.id] = lide[Math.floor(rng.dalsi() * lide.length)].id;
  }
  const [od, po] = brif.pravidla.rotaceKolo;
  return {
    seed,
    sestava,
    nastup: {},
    pouzite: [],
    ignorovano: Object.fromEntries(brif.role.map(r => [r.id, 0])),
    ohlas: {},
    vymeny: [],
    rotace: { role: brif.role[Math.floor(rng.dalsi() * brif.role.length)].id, kolo: od + Math.floor(rng.dalsi() * (po - od + 1)) },
  };
}

const osobaPodleId = (brif, id) => brif.osoby.find(o => o.id === id);

/**
 * Výměny před brífinkem kola `kolo` (kolo, o kterém hráč teprve rozhodne).
 * Nejvýš jedna výměna za kolo, každá role nejvýš jednou za hru.
 */
export function vymenyKola(stab, stav, brif) {
  const kolo = stav.kolo + 1;
  const p = brif.pravidla;
  const uz = new Set(stab.vymeny.map(v => v.role));
  if (kolo <= p.bezVymenyDoKola || stab.vymeny.length >= p.maxVymen || stav.konec) return { stab, vymena: null };
  let role = null, duvod = null;
  const rezignujici = brif.role.find(r => !uz.has(r.id) && stab.ignorovano[r.id] >= p.rezignacePo);
  const h = stav.historie;
  if (rezignujici) { role = rezignujici.id; duvod = 'rezignace'; }
  else if (!uz.has('komunikace') && stav.duvera < p.duveraOdvolani) { role = 'komunikace'; duvod = 'odvolani_duvera'; }
  else if (!uz.has('nemocnice') && h.length >= p.pretizeniOdvolani && h.slice(-p.pretizeniOdvolani).every(x => x.dniPretizeni > 0)) { role = 'nemocnice'; duvod = 'odvolani_nemocnice'; }
  else if (stab.vymeny.length === 0 && kolo >= stab.rotace.kolo) { role = stab.rotace.role; duvod = 'rotace'; }
  if (!role) return { stab, vymena: null };
  const stary = stab.sestava[role];
  const novy = brif.osoby.find(o => o.role === role && o.id !== stary).id;
  const vymena = { kolo, role, stary, novy, duvod };
  return {
    stab: {
      ...stab,
      sestava: { ...stab.sestava, [role]: novy },
      nastup: { ...stab.nastup, [role]: kolo },
      ignorovano: { ...stab.ignorovano, [role]: 0 },
      ohlas: { ...stab.ohlas, [role]: null },
      vymeny: [...stab.vymeny, vymena],
    },
    vymena,
  };
}

/** Text oznámení o výměně. */
export function textVymeny(vymena, brif) {
  const s = osobaPodleId(brif, vymena.stary), n = osobaPodleId(brif, vymena.novy);
  const v = brif.vymeny[vymena.duvod];
  const sablona = s.pohlavi === 'Z' && v.textZ ? v.textZ : v.text;
  const dopln = t => t.replaceAll('{stary}', s.jmeno).replaceAll('{novy}', n.jmeno);
  return { titulek: dopln(v.titulek), text: dopln(sablona) };
}

/**
 * Co osoba v tomto stavu doporučuje: { typ: 'pridat' | 'ubrat' | 'drzet', opatreni }.
 * U opatření vlády a zákona znamená „přidat“ navrhnout nouzový stav nebo zákon.
 */
export function doporuceni(osoba, stav, data) {
  const scenar = scenarPodleId(data, stav.scenarId);
  const katalog = opatreniScenare(data, scenar);
  const podleId = new Map(katalog.map(o => [o.id, o]));
  const aktivni = Object.keys(stav.aktivni);
  const pov = POVAHA[osoba.id];
  const zav = r => ZAVAZNOST[r][kosRole(r, stav, scenar)];
  const sev = zav(osoba.role);
  const volne = id => {
    const o = podleId.get(id);
    if (!o || aktivni.includes(id)) return false;
    if (o.kdo === 'zakon') return !stav.zakony[id];
    if (o.nahrazuje === undefined && katalog.some(x => x.nahrazuje === id && aktivni.includes(x.id))) return false;
    return lzeZapnout(stav, o).duvod !== 'soud';
  };
  const prvniVolne = () => Object.keys(osoba.vety.pridat).find(volne) || null;
  // Když osoba vyčerpá vlastní repertoár, ukáže na další stupeň plošných opatření.
  const dalsiStupen = () => katalog.filter(o => (o.kdo === 'mz' || o.kdo === 'vlada') && volne(o.id)).sort((a, b) => (a.stupen || 9) - (b.stupen || 9) || UROVEN[a.kdo] - UROVEN[b.kdo])[0]?.id || null;
  const brzda = () => { const v = prvniVolne(); if (v) return pridat(v); const d = dalsiStupen(); return d ? { typ: 'pridat', opatreni: d, dalsi: true } : { typ: 'drzet', opatreni: null }; };
  const drahe = (klic) => aktivni
    .map(id => podleId.get(id))
    .filter(o => o && o.kdo !== 'zakon' && o.kdo !== 'bez' && (o[klic] || 0) > 0 && stav.aktivni[o.id] >= 2)
    .sort((a, b) => (b[klic] || 0) - (a[klic] || 0))[0] || null;
  const pridat = id => (id ? { typ: 'pridat', opatreni: id } : { typ: 'drzet', opatreni: null });
  const ubrat = o => (o ? { typ: 'ubrat', opatreni: o.id } : { typ: 'drzet', opatreni: null });

  if (osoba.role === 'ekonomika') {
    if (sev >= pov.ubratOd) {
      if (pov.nejdrivKompenzace && volne('zk_kompenzace')) return pridat('zk_kompenzace');
      const d = drahe('cenaEkonomika');
      if (d && zav('nemocnice') <= 2) return ubrat(d);
      if (volne('zk_kompenzace')) return pridat('zk_kompenzace');
      return ubrat(d);
    }
    if (sev === 2 || zav('epi') >= 3) return zav('epi') >= 4 || zav('nemocnice') >= 3 ? brzda() : pridat(prvniVolne());
    return { typ: 'drzet', opatreni: null };
  }
  if (osoba.role === 'komunikace') {
    if (sev >= pov.ubratOd) {
      if (volne('bz_kampan')) return pridat('bz_kampan');
      if (volne('zk_kompenzace') && osoba.vety.pridat.zk_kompenzace) return pridat('zk_kompenzace');
      const d = drahe('cenaDuvera');
      if (d && zav('nemocnice') <= 2) return ubrat(d);
      return { typ: 'drzet', opatreni: null };
    }
    if (volne('bz_kampan') && osoba.vety.pridat.bz_kampan) return pridat('bz_kampan');
    if (zav('epi') >= 3 || zav('nemocnice') >= 2) return zav('nemocnice') >= 3 ? brzda() : pridat(prvniVolne());
    return { typ: 'drzet', opatreni: null };
  }
  // epidemiologie, nemocnice, logistika: brzdí nákazu nebo přidávají kapacitu
  if (sev >= pov.pridatOd) return brzda();
  if (sev <= pov.ubratDo) {
    if (osoba.role === 'nemocnice') return ubrat(aktivni.includes('mz_luzka') && stav.aktivni.mz_luzka >= 2 ? podleId.get('mz_luzka') : null);
    if (osoba.role === 'epi' && zav('nemocnice') <= 1) return ubrat(drahe('cenaDuvera'));
  }
  return { typ: 'drzet', opatreni: null };
}

/** Vyhověl hráč doporučení? null = doporučení bylo „držet“. */
export function vyhovel(dop, rozhodnuti, data) {
  if (!dop || dop.typ === 'drzet' || !dop.opatreni) return null;
  const o = data.opatreni.find(x => x.id === dop.opatreni);
  const vyber = rozhodnuti.opatreni || [];
  if (dop.typ === 'ubrat') return !vyber.includes(dop.opatreni);
  if (o.kdo === 'zakon') return (rozhodnuti.zakony || []).includes(o.id);
  if (o.kdo === 'vlada') return vyber.includes(o.id) || !!rozhodnuti.nouzovyStav;
  return vyber.includes(o.id);
}

/**
 * Zapíše do štábu, jak hráč naložil s radami (pro reakce v dalším kole
 * a pro počítadlo nevyslyšených rad).
 */
export function zapisRozhodnuti(stab, karty, rozhodnuti, stavPred, data) {
  const ignorovano = { ...stab.ignorovano };
  const ohlas = {};
  const pred = new Set(Object.keys(stavPred.aktivni));
  const ted = new Set(rozhodnuti.opatreni || []);
  const omezujici = id => (data.opatreni.find(o => o.id === id)?.cenaDuvera || 0) > 0;
  const pridano = [...ted].some(id => !pred.has(id) && omezujici(id));
  const ubrano = [...pred].some(id => !ted.has(id) && omezujici(id));
  for (const k of karty) {
    const v = vyhovel(k.doporuceni, rozhodnuti, data);
    if (v === true) { ignorovano[k.role] = 0; ohlas[k.role] = 'poslechl'; }
    else if (v === false) { ignorovano[k.role] += 1; ohlas[k.role] = 'neposlechl'; }
    else ohlas[k.role] = pridano ? 'zprisnil' : ubrano ? 'uvolnil' : null;
  }
  return { ...stab, ignorovano, ohlas };
}

const cislo = (n, des = 0) => n.toLocaleString('cs-CZ', { maximumFractionDigits: des, minimumFractionDigits: des });
const procenta = (x, znamenko = false) => `${znamenko && x > 0 ? '+' : ''}${cislo(Math.round(x * 100))} %`.replace('-', '−');

/**
 * Pohnulo se od minulého kola číslo, které poradce ukazuje v datovém řádku?
 * Měří se to, co hráč vidí (zaokrouhlení jako v datovyRadek), ne vnitřní stav modelu.
 * Slouží jen k výběru věty: po pohybu nesmí zaznít obecná věta „beze změny“.
 */
export function pohnuloSe(roleId, stav) {
  const h = posledni(stav);
  if (!h) return false;
  const p = stav.historie[stav.historie.length - 2] || null;
  const pct = x => Math.round(x * 100);
  if (roleId === 'epi') return pct(h.rust) !== 0;
  if (roleId === 'komunikace') return Math.abs(h.zmenaDuvery) >= 0.05;
  if (!p) return true;
  if (roleId === 'nemocnice') return pct(h.obsazenost) !== pct(p.obsazenost) || Math.round(h.luzka) !== Math.round(p.luzka);
  if (roleId === 'ekonomika') return pct(h.cenaEkonomika) !== pct(p.cenaEkonomika);
  if (roleId === 'logistika') return pct(h.trasovaniStiha) !== pct(p.trasovaniStiha) || h.nasyceneTesty !== p.nasyceneTesty;
  throw new Error(`Neznámá role: ${roleId}`);
}

/** Datový řádek ke kartě poradce. Čísla se neříkají nahlas, jen se ukazují. */
export function datovyRadek(roleId, stav, scenar) {
  const h = posledni(stav);
  if (!h) {
    const m = scenar.model;
    return {
      epi: `Na začátku asi ${cislo(m.demographics.initialInfectious)} nakažených, hlášeno zatím nic.`,
      nemocnice: `Pro nakažené je připraveno ${cislo(m.luzka)} lůžek.`,
      ekonomika: 'Žádné opatření neplatí.',
      komunikace: `Důvěra ${cislo(Math.round(stav.duvera))} ze 100.`,
      logistika: `Trasování zvládne ${cislo(m.trasovaniKapacita)} případů denně, testů je ${cislo(m.testyKapacita)} denně.`,
    }[roleId];
  }
  if (roleId === 'epi') return `Hlášeno ${cislo(Math.round(h.hlaseno))} případů za 14 dní (${procenta(h.rust, true)}), reprodukční číslo asi ${cislo(h.Reff, 1)}.`;
  if (roleId === 'nemocnice') return `Obsazeno ${cislo(Math.round(h.luzka))} z ${cislo(Math.round(h.kapacita))} lůžek (${procenta(h.obsazenost)}), za 14 dní ${cislo(Math.round(h.umrti))} úmrtí.`;
  if (roleId === 'ekonomika') return `Ztráta výkonu za kolo ${cislo(h.cenaEkonomika, 2)} %, od začátku ${cislo(h.ekonomika, 1)} %.`;
  if (roleId === 'komunikace') return `Důvěra ${cislo(Math.round(h.duvera))} ze 100 (${h.zmenaDuvery > 0 ? '+' : ''}${cislo(h.zmenaDuvery, 1)}).`.replace('-', '−');
  return `Trasování stíhá ${procenta(h.trasovaniStiha)} případů; testy na stropu ${h.nasyceneTesty} dní ze 14.`;
}

const SPORY = { epi: ['ekonomika', 'komunikace'], nemocnice: ['ekonomika', 'komunikace'], ekonomika: ['epi', 'nemocnice'], komunikace: ['epi', 'nemocnice'], logistika: ['epi', 'ekonomika'] };
const UDALOSTI_VET = { varianta: 'varianta', vypadek_personalu: 'vypadek_personalu', soud: 'soud', vlada_vyhlasila: 'nouzovy' };

/**
 * Sestaví brífinky pro kolo, o kterém hráč právě rozhoduje.
 * Vrací { stab, karty }; karta = { role, osoba, vety: [{ id, text, druh }], data, doporuceni }.
 * Štáb na vstupu se nemění. Použité věty se zapisují do stab.pouzite.
 */
export function brifinky(stab, stav, data, brif) {
  const scenar = scenarPodleId(data, stav.scenarId);
  const kolo = stav.kolo + 1;
  const pouzite = new Set(stab.pouzite);
  const h = posledni(stav);
  const dop = {};
  for (const r of brif.role) dop[r.id] = doporuceni(osobaPodleId(brif, stab.sestava[r.id]), stav, data);
  const karty = [];
  for (const r of brif.role) {
    const osoba = osobaPodleId(brif, stab.sestava[r.id]);
    const rng = vytvorRng(stab.seed ^ hash(`${osoba.id}:${kolo}`));
    const vety = [];
    const vezmi = (druh, cesta, kandidati, jenIndexy = null) => {
      const volne = kandidati.map((text, i) => ({ i, id: `${osoba.id}/${cesta}${kandidati.length > 1 ? `/${i}` : ''}`, text }))
        .filter(v => !pouzite.has(v.id) && (!jenIndexy || jenIndexy.includes(v.i)))
        .map(({ id, text }) => ({ id, text }));
      if (!volne.length) return false;
      const v = volne[Math.floor(rng.dalsi() * volne.length)];
      pouzite.add(v.id);
      vety.push({ ...v, druh });
      return true;
    };
    const jedna = (druh, cesta, text) => (text ? vezmi(druh, cesta, [text]) : false);
    const kos = kosRole(r.id, stav, scenar);

    // 1. úvod, nástup nebo věta o stavu
    if (kolo === 1) jedna('uvod', 'uvod', osoba.vety.uvod);
    else {
      if (stab.nastup[r.id] === kolo) jedna('nastup', 'nastup', osoba.vety.nastup);
      if (!vezmi('stav', `stav/${kos}`, osoba.vety.stav[kos])) {
        // Koš je vyčerpaný. Když se číslo v datovém řádku pohnulo, nesmí zaznít „beze změny“:
        // nejdřív věta o pohybu uvnitř pásma, pak jen ty obecné věty, které o změně nic netvrdí.
        if (pohnuloSe(r.id, stav)) vezmi('pohyb', 'pohyb', osoba.vety.pohyb || []) || vezmi('obecne', 'obecne', osoba.vety.obecne, osoba.vety.obecne_vzdy || []);
        else vezmi('obecne', 'obecne', osoba.vety.obecne);
      }
    }
    // 2. reakce: událost, hráčovo rozhodnutí, nebo spor s kolegou (nejvýš jedna)
    if (kolo > 1 && stab.nastup[r.id] !== kolo) {
      const ud = (h?.udalosti || []).map(u => UDALOSTI_VET[u.id]).find(k => k && osoba.vety.udalost[k] && !pouzite.has(`${osoba.id}/udalost/${k}`));
      const ohlas = stab.ohlas[r.id];
      const vSporu = SPORY[r.id].some(jiny => dop[jiny].typ !== 'drzet' && dop[r.id].typ !== 'drzet' && dop[jiny].typ !== dop[r.id].typ);
      if (ud) jedna('udalost', `udalost/${ud}`, osoba.vety.udalost[ud]);
      else if (ohlas && (ohlas === 'poslechl' || ohlas === 'neposlechl' || rng.dalsi() < 0.6) && vezmi('reakce', `reakce/${ohlas}`, osoba.vety.reakce[ohlas])) { /* hotovo */ }
      else if (vSporu && rng.dalsi() < 0.7) vezmi('spor', 'spor', osoba.vety.spor);
    }
    // 3. doporučení
    const d = dop[r.id];
    if (d.typ === 'pridat' && d.dalsi) vezmi('doporuceni', 'dalsi', osoba.vety.dalsi);
    else if (d.typ === 'pridat') vezmi('doporuceni', `pridat/${d.opatreni}`, osoba.vety.pridat[d.opatreni]);
    else vezmi('doporuceni', d.typ, osoba.vety[d.typ]);

    karty.push({ role: r.id, roleNazev: r.nazev, osoba: osoba.id, jmeno: osoba.jmeno, povaha: osoba.povaha, kos, vety, data: datovyRadek(r.id, stav, scenar), doporuceni: d, novy: stab.nastup[r.id] === kolo });
  }
  return { stab: { ...stab, pouzite: [...pouzite] }, karty };
}

/** Obecné věty, které tvrdí, že se od minula nic nezměnilo. Po pohybu čísla nesmějí zaznít. */
export const BEZE_ZMENY = /beze změny|nezměnil|nepohnul|nic nového|stejn[ýáéí]|stejně jako|totéž|trvá|se nemění|platí ten|ten minulý platí|platí ta |tam, kde byl|nic, co by měnilo|co jsem říkala minule|bez nových poznatků|nemám důvod plán|nálada drží|jedou jako minule|služby drží|jak sloužili/i;

/** Všechny věty banky s id (pro namluvení a pro testy). */
export function vsechnyVety(brif) {
  const out = [];
  for (const o of brif.osoby) {
    const pridej = (cesta, texty) => texty.forEach((text, i) => out.push({ id: `${o.id}/${cesta}${texty.length > 1 ? `/${i}` : ''}`, osoba: o.id, text }));
    pridej('uvod', [o.vety.uvod]);
    pridej('nastup', [o.vety.nastup]);
    for (const [k, t] of Object.entries(o.vety.stav)) pridej(`stav/${k}`, t);
    pridej('obecne', o.vety.obecne);
    pridej('pohyb', o.vety.pohyb || []);
    for (const [k, t] of Object.entries(o.vety.reakce)) pridej(`reakce/${k}`, t);
    pridej('spor', o.vety.spor);
    for (const [k, t] of Object.entries(o.vety.udalost)) pridej(`udalost/${k}`, [t]);
    for (const [k, t] of Object.entries(o.vety.pridat)) pridej(`pridat/${k}`, t);
    pridej('ubrat', o.vety.ubrat);
    pridej('drzet', o.vety.drzet);
    pridej('dalsi', o.vety.dalsi);
  }
  return out;
}

/** Kontrola banky: úplnost košů, délky, duplicity, jména bez titulů. */
export function validujBrifinky(brif, data) {
  const chyby = [];
  const ids = new Set(data.opatreni.map(o => o.id));
  for (const r of brif.role) {
    const lide = brif.osoby.filter(o => o.role === r.id);
    if (lide.length < 2) chyby.push(`role ${r.id}: méně než dvě osoby`);
    for (const o of lide) {
      if (!POVAHA[o.id]) chyby.push(`${o.id}: chybí povaha v kódu`);
      for (const k of r.kose) if ((o.vety.stav[k] || []).length < 3) chyby.push(`${o.id}: koš ${k} má méně než 3 věty`);
      for (const k of Object.keys(o.vety.stav)) if (!(k in ZAVAZNOST[r.id])) chyby.push(`${o.id}: neznámý koš ${k}`);
      if ((o.vety.dalsi || []).length < 2) chyby.push(`${o.id}: chybí věty pro další stupeň`);
      if (o.vety.obecne.length < 8) chyby.push(`${o.id}: méně než 8 obecných vět`);
      if ((o.vety.pohyb || []).length < 8) chyby.push(`${o.id}: méně než 8 vět pro pohyb čísla uvnitř pásma`);
      const vzdy = o.vety.obecne_vzdy || [];
      if (!vzdy.length || vzdy.some(i => !Number.isInteger(i) || i < 0 || i >= o.vety.obecne.length)) chyby.push(`${o.id}: obecne_vzdy musí být neprázdný seznam indexů obecných vět`);
      for (const i of vzdy) if (BEZE_ZMENY.test(o.vety.obecne[i] || '')) chyby.push(`${o.id}: obecná věta ${i} tvrdí, že se nic nezměnilo, a nesmí být v obecne_vzdy`);
      for (const t of o.vety.pohyb || []) if (/beze změny|nic nového|nezměnil[oa]? se nic|se nepohnul/i.test(t)) chyby.push(`${o.id}: věta o pohybu tvrdí, že se nic nezměnilo („${t}“)`);
      for (const k of ['poslechl', 'neposlechl', 'zprisnil', 'uvolnil']) if ((o.vety.reakce[k] || []).length < 2) chyby.push(`${o.id}: reakce ${k}`);
      for (const k of Object.values(UDALOSTI_VET)) if (!o.vety.udalost[k]) chyby.push(`${o.id}: chybí věta k události ${k}`);
      for (const id of Object.keys(o.vety.pridat)) if (!ids.has(id)) chyby.push(`${o.id}: doporučuje neznámé opatření ${id}`);
      for (const s of data.scenare) if (!Object.keys(o.vety.pridat).some(id => s.opatreni.includes(id))) chyby.push(`${o.id}: ve scénáři ${s.id} nemá co doporučit`);
      if (/(MUDr|Ing|JUDr|Mgr|Bc|PhDr|RNDr|doc|prof|gen)\./i.test(o.jmeno)) chyby.push(`${o.id}: jméno s titulem`);
    }
  }
  const texty = new Map();
  for (const v of vsechnyVety(brif)) {
    if (texty.has(v.text)) chyby.push(`duplicitní věta: ${v.id} a ${texty.get(v.text)}`);
    texty.set(v.text, v.id);
    if (v.text.length > 110) chyby.push(`${v.id}: věta delší než 110 znaků`);
    if (/\d/.test(v.text)) chyby.push(`${v.id}: věta obsahuje číslici (čísla patří do datového řádku)`);
    if (/covid/i.test(v.text)) chyby.push(`${v.id}: zmiňuje skutečnou nemoc`);
  }
  return chyby;
}
