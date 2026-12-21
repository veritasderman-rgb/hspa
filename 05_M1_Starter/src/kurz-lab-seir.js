// Laboratoř šíření: holý model SEIR/SEIRV pro kurz (src/kurz-lab-sireni.js).
// Čisté funkce bez DOM a bez náhody. Jádro kroku je přeložené z výukové
// aplikace vydavatele (Nedovařený tapír, simulation-core/src/models/seir.ts
// a seirv.ts): stejný denní krok, stejné pořadí přechodů, stejné ořezání.
// Vypuštěno: věkové skupiny a kontaktní matice (zde jedna homogenní populace),
// nemocnice a úmrtí, náhodný režim, varianty, vyvanutí účinku vakcíny.
// Přidáno: počáteční podíl imunních a volitelně jemnější krok než jeden den.
// Shodu s původním jádrem hlídá tests/kurz-lab.test.js nad uloženými výstupy.
//
// Model je ilustrace mechanismu, ne předpověď: předpokládá, že se lidé
// potkávají náhodně a že imunita chrání úplně a trvale.

export const VYCHOZI = Object.freeze({
  populace: 100000,
  nakazlivi0: 10,
  r0: 2.5,
  latence: 2, // dny od nákazy do nakažlivosti
  nakazlivost: 3, // dny, po které člověk nakažlivý zůstává
  imunni: 0, // podíl populace imunní na začátku (0–1)
  dny: 365,
  krokuZaDen: 1, // 1 = denní krok jako v původním jádru
  opatreni: null, // { od, do, sila }: od dne `od` (včetně) do dne `do` (včetně) se přenos násobí (1 − sila)
  ockovani: null, // { podil, ucinnost }: podíl populace ve skupině V a snížení rizika nákazy (0–1)
});

const cislo = (v, vychozi) => (typeof v === 'number' && Number.isFinite(v) ? v : vychozi);
const mezi = (v, a, b) => Math.min(b, Math.max(a, v));

/** Doplní výchozí hodnoty a ořízne vstupy do smysluplných mezí. Nemění vstup. */
export function parametry(p = {}) {
  const populace = Math.max(1, cislo(p.populace, VYCHOZI.populace));
  const o = p.opatreni && typeof p.opatreni === 'object' ? p.opatreni : null;
  const v = p.ockovani && typeof p.ockovani === 'object' ? p.ockovani : null;
  return {
    populace,
    nakazlivi0: mezi(cislo(p.nakazlivi0, VYCHOZI.nakazlivi0), 0, populace),
    r0: Math.max(0, cislo(p.r0, VYCHOZI.r0)),
    latence: Math.max(0.01, cislo(p.latence, VYCHOZI.latence)),
    nakazlivost: Math.max(0.01, cislo(p.nakazlivost, VYCHOZI.nakazlivost)),
    imunni: mezi(cislo(p.imunni, VYCHOZI.imunni), 0, 1),
    dny: mezi(Math.round(cislo(p.dny, VYCHOZI.dny)), 1, 3650),
    krokuZaDen: mezi(Math.round(cislo(p.krokuZaDen, VYCHOZI.krokuZaDen)), 1, 48),
    opatreni: o ? {
      od: Math.max(0, Math.round(cislo(o.od, 0))),
      do: Math.max(0, Math.round(cislo(o.do, Number.MAX_SAFE_INTEGER))),
      sila: mezi(cislo(o.sila, 0), 0, 1),
    } : null,
    ockovani: v ? { podil: mezi(cislo(v.podil, 0), 0, 1), ucinnost: mezi(cislo(v.ucinnost, 0), 0, 1) } : null,
  };
}

/** Počáteční stav: nakažliví a imunní se odečtou od vnímavých, očkovaní jdou do V. */
export function pocatecniStav(p) {
  const q = parametry(p);
  const I = q.nakazlivi0;
  const R = Math.min(q.imunni * q.populace, q.populace - I);
  const zbyva = q.populace - I - R;
  const V = q.ockovani ? Math.min(q.ockovani.podil * q.populace, zbyva) : 0;
  return { S: zbyva - V, E: 0, I, R, V };
}

// Kolik lidí přejde při dané intenzitě z daného stavu; nikdy víc, než kolik jich tam je.
const prechod = (intenzita, pocet) => Math.min(intenzita * pocet, pocet);

/**
 * Jeden krok modelu o délce `dt` dne. `beta` je přenos na jednoho nakažlivého za den
 * (už po započtení opatření), `sigma` = 1/latence, `gamma` = 1/nakažlivost,
 * `ucinnost` = o kolik vakcína snižuje riziko nákazy u skupiny V.
 * Vrací nový stav a počty přechodů; vstup nemění.
 */
export function krokSEIR(stav, { beta, sigma, gamma, ucinnost = 0 }, dt = 1) {
  const N = stav.S + stav.E + stav.I + stav.R + stav.V;
  const silaInfekce = N > 0 ? beta * stav.I / N : 0;
  const zS = prechod(silaInfekce * dt, stav.S);
  const zV = prechod(silaInfekce * (1 - ucinnost) * dt, stav.V);
  const zE = prechod(sigma * dt, stav.E);
  const zI = prechod(gamma * dt, stav.I);
  return {
    stav: {
      S: Math.max(0, stav.S - zS),
      E: Math.max(0, stav.E + zS + zV - zE),
      I: Math.max(0, stav.I + zE - zI),
      R: stav.R + zI,
      V: Math.max(0, stav.V - zV),
    },
    exponovani: zS + zV,
    nakazlivi: zE,
    uzdraveni: zI,
  };
}

/** Čím se v daný den násobí přenos (1 = bez opatření). */
export function nasobekOpatreni(opatreni, den) {
  if (!opatreni || den < opatreni.od || den > opatreni.do) return 1;
  return 1 - opatreni.sila;
}

/**
 * Efektivní reprodukční číslo pro daný podíl chráněných a sílu opatření:
 * R0 × (1 − chránění) × (1 − síla). Platí pro model, kde se lidé mísí náhodně.
 */
export function efektivniR(r0, chraneni = 0, sila = 0) {
  return Math.max(0, r0) * (1 - mezi(chraneni, 0, 1)) * (1 - mezi(sila, 0, 1));
}

/** Práh kolektivní imunity 1 − 1/R0; pro R0 ≤ 1 nula (nákaza neroste ani bez imunity). */
export function prahImunity(r0) {
  return r0 > 1 ? 1 - 1 / r0 : 0;
}

/**
 * Konečná velikost epidemie v teorii (spojitý model, zanedbatelný počet prvních
 * nakažených): podíl celé populace z, který se nakazí, řeší z = s0·(1 − e^(−R0·z)),
 * kde s0 je podíl vnímavých na začátku. Pod prahem (R0·s0 ≤ 1) je nulová.
 */
export function konecnaVelikost(r0, s0 = 1) {
  if (!(r0 * s0 > 1)) return 0;
  let z = s0;
  for (let i = 0; i < 500; i++) {
    const dalsi = s0 * (1 - Math.exp(-r0 * z));
    if (Math.abs(dalsi - z) < 1e-13) return dalsi;
    z = dalsi;
  }
  return z;
}

/**
 * Celý běh. Vrací řadu po dnech (den 0 = počáteční stav) a souhrn.
 * `nove` = kolik lidí se ten den stalo nakažlivými (přechod E → I, stejně jako
 * `newInfections` v původním jádru), `reff` = R po kroku včetně opatření.
 */
export function simuluj(p = {}) {
  const q = parametry(p);
  const sigma = 1 / q.latence;
  const gamma = 1 / q.nakazlivost;
  const beta0 = q.r0 / q.nakazlivost;
  const ucinnost = q.ockovani ? q.ockovani.ucinnost : 0;
  const dt = 1 / q.krokuZaDen;
  let stav = pocatecniStav(q);
  const N = q.populace;
  const reff = (s, nasobek) => beta0 * nasobek * q.nakazlivost * (s.S + (1 - ucinnost) * s.V) / N;
  const rada = [{ den: 0, ...stav, nove: 0, nakazeno: 0, reff: reff(stav, nasobekOpatreni(q.opatreni, 0)) }];
  let nakazeno = 0;
  for (let den = 0; den < q.dny; den++) {
    const nasobek = nasobekOpatreni(q.opatreni, den);
    let nove = 0;
    for (let k = 0; k < q.krokuZaDen; k++) {
      const r = krokSEIR(stav, { beta: beta0 * nasobek, sigma, gamma, ucinnost }, dt);
      stav = r.stav;
      nove += r.nakazlivi;
      nakazeno += r.exponovani;
    }
    rada.push({ den: den + 1, ...stav, nove, nakazeno, reff: reff(stav, nasobek) });
  }
  return { parametry: q, rada, souhrn: souhrn(rada, q) };
}

/** Čísla pod grafem: vrchol, den vrcholu, celkem nakažených, R na začátku. */
export function souhrn(rada, q) {
  let vrchol = rada[0];
  for (const d of rada) if (d.I > vrchol.I) vrchol = d;
  const posledni = rada[rada.length - 1];
  // Nakažení během běhu (bez těch, kdo byli nakažliví už v den 0).
  const nakazeno = posledni.nakazeno;
  const chraneni0 = (rada[0].R + (q.ockovani ? q.ockovani.ucinnost * rada[0].V : 0)) / q.populace;
  return {
    vrchol: vrchol.I,
    vrcholPodil: vrchol.I / q.populace,
    denVrcholu: vrchol.den,
    nakazeno,
    nakazenoPodil: nakazeno / q.populace,
    rNaZacatku: efektivniR(q.r0, chraneni0, 0),
    rPoOpatreni: q.opatreni ? efektivniR(q.r0, chraneni0, q.opatreni.sila) : null,
    // Roste nákaza na začátku? Rozhoduje R na začátku, ne tvar křivky.
    roste: efektivniR(q.r0, chraneni0, q.opatreni && q.opatreni.od === 0 ? q.opatreni.sila : 0) > 1,
    dobehlo: posledni.E + posledni.I < 1,
  };
}
