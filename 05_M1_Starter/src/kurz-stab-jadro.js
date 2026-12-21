// Krizový štáb: simulační jádro a pravidla hry. Čisté funkce bez DOM a bez
// závislostí, stav hry je obyčejný objekt (jde uložit jako JSON).
//
// Část 1 je převod deterministického SEIR jádra z výukové aplikace vydavatele
// (Tapír, simulation-core: models/seir.ts, health-capacity.ts, npi-engine.ts,
// calibration/ngm.ts, stochastic.ts). Shodu s originálem hlídá
// tests/kurz-stab.test.js proti tests/fixtures/kurz-stab-tapir.json.
//
// Část 2 jsou pravidla hry. V Tapíru ležela polovina z nich ve skladu rozhraní
// a nebyla testovaná ani seedovaná; tady jsou všechna v čistých funkcích:
// důvěra, kapacita lůžek, kdo smí co nařídit, schvalování vládou a Sněmovnou,
// události. Náhoda se losuje jen jednou, při založení hry ze seedu.
//
// Model je zjednodušený. Nepopisuje skutečnou epidemii a není návodem.

export const POCET_VEKOVYCH = 3; // děti, dospělí, senioři
export const POCET_STRAT = 6;    // věk × (běžné riziko, vyšší riziko)
export const POCET_KOL = 12;
export const DNI_V_KOLE = 14;
export const VERZE_STAVU = 1;

/* =====================================================================
 * 1. Převzaté jádro (Tapír)
 * ===================================================================== */

const VRSTVY = ['home', 'school', 'work', 'community'];
const vekStrata = i => Math.floor(i / 2);

/** Sečte čtyři vrstvy kontaktů (domov, škola, práce, komunita) do jedné matice. */
export function sectiMatice(cm) {
  const m = Array.from({ length: POCET_VEKOVYCH }, () => new Array(POCET_VEKOVYCH).fill(0));
  for (const k of VRSTVY) {
    for (let i = 0; i < POCET_VEKOVYCH; i++) for (let j = 0; j < POCET_VEKOVYCH; j++) m[i][j] += cm[k][i][j];
  }
  return m;
}

/** Největší vlastní číslo nezáporné matice mocninnou metodou. */
export function spektralniPolomer(matice, maxIter = 1000, tol = 1e-10) {
  const n = matice.length;
  const v = new Array(n).fill(1 / Math.sqrt(n));
  let vlastni = 0;
  for (let it = 0; it < maxIter; it++) {
    const w = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) w[i] += matice[i][j] * v[j];
    const norma = Math.sqrt(w.reduce((s, x) => s + x * x, 0));
    if (norma === 0) return 0;
    for (let i = 0; i < n; i++) v[i] = w[i] / norma;
    if (Math.abs(norma - vlastni) < tol) return norma;
    vlastni = norma;
  }
  return vlastni;
}

function populaceVeku(demografie) {
  return demografie.ageFractions.map(f => f * demografie.totalPopulation);
}

/** β tak, aby R0 = β · doba infekčnosti · ρ(M), kde M_ij = C_ij · N_i / N_j. */
export function kalibrujBetu(R0, infekcniDoba, matice, demografie) {
  const N = populaceVeku(demografie);
  const M = matice.map((r, i) => r.map((c, j) => (N[j] > 0 ? c * N[i] / N[j] : 0)));
  const rho = spektralniPolomer(M);
  if (rho === 0 || infekcniDoba === 0) throw new Error('β nejde kalibrovat: nulový spektrální poloměr nebo doba infekčnosti.');
  return R0 / (infekcniDoba * rho);
}

/** Efektivní reprodukční číslo při daném počtu vnímavých. */
export function spocitejReff(beta, infekcniDoba, matice, vnimavi, populace) {
  const M = matice.map((r, i) => r.map((c, j) => (populace[j] > 0 ? c * vnimavi[i] / populace[j] : 0)));
  return beta * infekcniDoba * spektralniPolomer(M);
}

/** Rozdělí populaci do šesti strat a nasadí první nakažené. */
export function pocatecniPopulace(scenar) {
  const d = scenar.demographics;
  const strata = [];
  for (let i = 0; i < POCET_STRAT; i++) {
    const vek = vekStrata(i);
    const rizik = d.riskFractions[vek];
    const S = d.totalPopulation * d.ageFractions[vek] * (i % 2 === 1 ? rizik : 1 - rizik);
    strata.push({ S, E: 0, I: 0, R: 0, V: 0, H: 0, ICU: 0, D: 0 });
  }
  const celkem = strata.reduce((s, x) => s + x.S, 0);
  let zbyva = d.initialInfectious;
  for (let i = 0; i < POCET_STRAT; i++) {
    const podil = Math.round(d.initialInfectious * (strata[i].S / celkem));
    const nasazeno = Math.min(podil, zbyva, strata[i].S);
    strata[i].I = nasazeno;
    strata[i].S -= nasazeno;
    zbyva -= nasazeno;
  }
  if (zbyva > 0 && strata[0].S >= zbyva) { strata[0].I += zbyva; strata[0].S -= zbyva; }
  return { strata, day: 0 };
}

function poVeku(strata, f) {
  const v = new Array(POCET_VEKOVYCH).fill(0);
  for (let i = 0; i < POCET_STRAT; i++) v[vekStrata(i)] += f(strata[i]);
  return v;
}

/** Síla infekce podle věku: λ_i = β Σ_j C_ij I_j / N_j. */
export function silaInfekce(strata, beta, matice) {
  const I = poVeku(strata, s => s.I);
  const N = poVeku(strata, s => s.S + s.E + s.I + s.R + (s.V || 0));
  const lambda = new Array(POCET_VEKOVYCH).fill(0);
  for (let i = 0; i < POCET_VEKOVYCH; i++) {
    for (let j = 0; j < POCET_VEKOVYCH; j++) if (N[j] > 0) lambda[i] += beta * matice[i][j] * I[j] / N[j];
  }
  return lambda;
}

/**
 * Jeden den přenosu S → E → I → R. Vrací nové počty a kolik lidí v každém
 * stratu ten den přešlo z E do I (to je „nová nákaza“ pro další výpočty).
 */
export function krokPrenosu(strata, lambda, sigma, gamma) {
  const nove = [];
  const novyI = new Array(POCET_STRAT).fill(0);
  for (let i = 0; i < POCET_STRAT; i++) {
    const s = strata[i];
    const eNew = Math.min(lambda[vekStrata(i)] * s.S, s.S);
    const iNew = Math.min(sigma * s.E, s.E);
    const rNew = Math.min(gamma * s.I, s.I);
    novyI[i] = iNew;
    nove.push({
      ...s,
      S: Math.max(0, s.S - eNew),
      E: Math.max(0, s.E + eNew - iNew),
      I: Math.max(0, s.I + iNew - rNew),
      R: s.R + rNew,
    });
  }
  return { strata: nove, novyI };
}

/** Lůžka a úmrtí po vzoru Tapíra (health-capacity.ts), jen pro kontrolu shody. */
function zdraviTapir(novyI, strata, parametry, kapacita) {
  const hosp = [], jip = [], umrti = [];
  let H = 0, J = 0;
  for (let i = 0; i < POCET_STRAT; i++) {
    hosp[i] = novyI[i] * parametry[i].hospRate;
    jip[i] = hosp[i] * parametry[i].icuRate;
    umrti[i] = novyI[i] * parametry[i].ifr;
    H += strata[i].H + hosp[i];
    J += strata[i].ICU + jip[i];
  }
  let navic = 0;
  if (H > kapacita.hospitalBeds) navic += (H - kapacita.hospitalBeds) * ((kapacita.excessMortalityRate || 0.1) / 10);
  if (J > kapacita.icuBeds) navic += (J - kapacita.icuBeds) * (0.7 / 14);
  return { hosp, jip, umrti, navic };
}

/** Jeden den modelu přesně podle Tapíra (stepSEIR). */
export function krokSEIR(stav, scenar, beta, matice) {
  const e = scenar.epiConfig;
  const lambda = silaInfekce(stav.strata, beta, matice);
  const { strata, novyI } = krokPrenosu(stav.strata, lambda, 1 / e.latentPeriod, 1 / e.infectiousPeriod);
  const celkemNovych = novyI.reduce((a, b) => a + b, 0);
  const z = zdraviTapir(novyI, stav.strata, e.stratumParams, scenar.healthCapacity);
  for (let i = 0; i < POCET_STRAT; i++) {
    strata[i].H = Math.max(0, strata[i].H + z.hosp[i] - strata[i].H * 0.1);
    strata[i].ICU = Math.max(0, strata[i].ICU + z.jip[i] - strata[i].ICU * 0.07);
    strata[i].D += z.umrti[i];
  }
  if (z.navic > 0) {
    for (let i = 0; i < POCET_STRAT; i++) strata[i].D += z.navic * (strata[i].I / Math.max(1, celkemNovych));
  }
  const Reff = spocitejReff(beta, e.infectiousPeriod, matice, poVeku(strata, s => s.S), poVeku(strata, s => s.S + s.E + s.I + s.R + (s.V || 0)));
  return {
    stav: { strata, day: stav.day + 1 },
    metriky: { den: stav.day + 1, Reff, newInfections: celkemNovych, newDeaths: z.umrti.reduce((a, b) => a + b, 0) + z.navic, excessDeaths: z.navic },
  };
}

/** Opatření po vzoru Tapíra (npi-engine.ts, bez vlivu sociálního kapitálu). */
export function uplatniNPI(npis, den, cm) {
  let betaNasobek = 1;
  let akt = { ...cm };
  for (const n of npis || []) {
    if (den < n.startDay || den > n.endDay) continue;
    const c = n.compliance;
    const dodrzovani = c.model === 'exponential_decay' ? c.initial * Math.exp(-(c.decayRate ?? 0) * (den - n.startDay)) : c.initial;
    const ucinek = 1 - (1 - n.value) * dodrzovani;
    if (n.type === 'beta_multiplier') betaNasobek *= ucinek;
    else if (n.type === 'contact_sub_matrix_modifier' && n.targetSubMatrix) {
      akt = { ...akt, [n.targetSubMatrix]: akt[n.targetSubMatrix].map(r => r.map(v => v * ucinek)) };
    }
  }
  return { matice: sectiMatice(akt), betaNasobek };
}

/** Celý deterministický běh podle Tapíra (runSEIR). */
export function simulujSEIR(scenar) {
  const beta = kalibrujBetu(scenar.epiConfig.R0, scenar.epiConfig.infectiousPeriod, sectiMatice(scenar.contactMatrix), scenar.demographics);
  let stav = pocatecniPopulace(scenar);
  const stavy = [stav];
  const metriky = [];
  for (let den = 0; den < scenar.days; den++) {
    const npi = uplatniNPI(scenar.npis, den, scenar.contactMatrix);
    const k = krokSEIR(stav, scenar, beta * npi.betaNasobek, npi.matice);
    stav = k.stav;
    stavy.push(stav);
    metriky.push(k.metriky);
  }
  return { beta, stavy, metriky };
}

/** Mulberry32 se stavem, který jde uložit (Tapír, stochastic.ts). */
export function vytvorRng(seed) {
  let s = seed | 0;
  return {
    dalsi() {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    stav: () => s,
  };
}

/* =====================================================================
 * 2. Pravidla hry
 * ===================================================================== */

const omez = (x, a, b) => Math.max(a, Math.min(b, x));
const soucet = a => a.reduce((x, y) => x + y, 0);
const nuly = () => new Array(POCET_STRAT).fill(0);

/** Úrovně pravomoci v pořadí, v jakém je hra ukazuje. */
export const UROVNE = ['bez', 'khs', 'mz', 'vlada', 'zakon'];

export function scenarPodleId(data, id) {
  const s = data.scenare.find(x => x.id === id);
  if (!s) throw new Error(`Neznámý scénář: ${id}`);
  return s;
}

/** Opatření dostupná ve scénáři, v pořadí z dat. */
export function opatreniScenare(data, scenar) {
  return data.opatreni.filter(o => scenar.opatreni.includes(o.id));
}

function losujCele(rng, od, po) {
  return od + Math.floor(rng.dalsi() * (po - od + 1));
}

/** Založí hru. Všechna náhoda (načasování událostí) se rozhodne tady. */
export function novaHra(data, scenarId, seed) {
  const scenar = scenarPodleId(data, scenarId);
  const rng = vytvorRng(seed);
  const m = scenar.model;
  const beta = kalibrujBetu(m.epiConfig.R0, m.epiConfig.infectiousPeriod, sectiMatice(m.contactMatrix), m.demographics);
  const pop = pocatecniPopulace(m);
  // Počáteční imunita (chřipka): část lidí je chráněna z minulých sezon.
  const imunita = m.pocatecniImunita || [0, 0, 0];
  for (let i = 0; i < POCET_STRAT; i++) {
    const presun = pop.strata[i].S * (imunita[vekStrata(i)] || 0);
    pop.strata[i].S -= presun;
    pop.strata[i].R += presun;
  }
  const plan = {};
  for (const u of scenar.udalosti || []) {
    if (u.kolo) plan[u.id] = losujCele(rng, u.kolo[0], u.kolo[1]);
  }
  return {
    verze: VERZE_STAVU,
    scenarId,
    seed,
    kolo: 0,
    den: 0,
    beta,
    strata: pop.strata.map(s => ({ S: s.S, E: s.E, I: s.I, R: s.R, D: 0 })),
    luzka: nuly(),
    fronty: {
      hosp: Array.from({ length: m.zpozdeni.hospitalizace }, nuly),
      umrti: Array.from({ length: m.zpozdeni.umrti }, nuly),
      hlaseni: new Array(m.zpozdeni.hlaseni).fill(0),
    },
    posledniUmrti: new Array(7).fill(0),
    duvera: scenar.pravidla.duveraStart,
    ekonomika: 0,
    aktivni: {},
    nouzovyStav: null,
    zakony: {},
    varianta: 1,
    vypadek: null,
    zruseno: {},
    plan,
    probehlo: [],
    ockovanoStrata: nuly(),
    kumul: { nakazeno: 0, hlaseno: 0, umrti: 0, umrtiNavic: 0, hospitalizace: 0, neosetreno: 0, ockovano: 0 },
    historie: [],
    konec: false,
  };
}

function efekty(o) {
  return o.efekty || [];
}

/** Kapacita lůžek po započtení výpadku personálu a aktivních opatření. */
export function kapacitaLuzek(stav, scenar, data, aktivniIds, kolo) {
  let k = scenar.model.luzka;
  let chraniPersonal = false;
  for (const o of data.opatreni) {
    if (!aktivniIds.includes(o.id)) continue;
    for (const e of efekty(o)) {
      if (e.typ === 'luzka') k *= e.nasobek;
      if (e.typ === 'personal') chraniPersonal = true;
    }
  }
  if (stav.vypadek && stav.vypadek.doKola >= kolo && !chraniPersonal) k *= 1 - stav.vypadek.podil;
  return k;
}

/**
 * Jak moc lidé opatření dodržují (0 až 1). Klesá s důvěrou a s dobou, po
 * kterou opatření platí. Doporučení se dodržují méně než nařízení.
 */
export function soulad(duvera, kolAktivni, opatreni, pravidla) {
  const zaklad = omez(pravidla.souladMin + (1 - pravidla.souladMin) * (duvera / 100), 0, 1);
  const unava = Math.exp(-(opatreni.unava ?? pravidla.unava) * Math.max(0, kolAktivni - 1));
  const dobrovolne = opatreni.dobrovolne ? pravidla.souladDoporuceni : 1;
  return zaklad * unava * dobrovolne;
}

/** Podíl případů, které jsou ještě soustředěné v jednom kraji (1 = všechny). */
export function lokalizace(stav, pravidla) {
  return omez(1 - stav.kumul.nakazeno / pravidla.prahLokalizace, pravidla.lokalizaceMin, 1);
}

/**
 * Smí hráč opatření v příštím kole zapnout? Vrací { lze, duvod }.
 * Pravidla odpovídají dělbě pravomocí v datech (pole kdo):
 *   bez   – doporučení a organizace práce, žádný právní akt
 *   khs   – krajská hygienická stanice na svém území
 *   mz    – ministerstvo zdravotnictví celostátně
 *   vlada – krizové opatření vlády, jen za nouzového stavu
 *   zakon – účinný až po schválení Parlamentem
 */
export function lzeZapnout(stav, opatreni) {
  if (stav.zruseno[opatreni.id] >= stav.kolo + 1) return { lze: false, duvod: 'soud' };
  if (opatreni.kdo === 'vlada' && !stav.nouzovyStav) return { lze: false, duvod: 'nouzovy-stav' };
  if (opatreni.kdo === 'zakon') {
    const z = stav.zakony[opatreni.id];
    if (!z) return { lze: false, duvod: 'zakon-nenavrzen' };
    if (!z.ucinny) return { lze: false, duvod: 'zakon-ceka' };
  }
  return { lze: true, duvod: '' };
}

/** Hlášené případy za posledních 14 dní na 100 tisíc obyvatel. */
export function incidence(stav, scenar) {
  const h = stav.historie[stav.historie.length - 1];
  return h ? h.hlaseno / scenar.model.demographics.totalPopulation * 100000 : 0;
}

/**
 * Vyhlásí vláda na návrh nouzový stav? Herní pravidlo: vláda chce vidět
 * důvod. Stačí jedna z podmínek: lůžka se plní, hlášené případy jsou vysoko
 * a rostou, nebo přibývá úmrtí.
 */
export function vladaVyhlasi(stav, scenar) {
  const p = scenar.pravidla.nouzovyStav;
  const h = stav.historie[stav.historie.length - 1];
  if (!h) return { ano: false, duvod: 'zadna-data' };
  if (h.obsazenost >= p.obsazenost) return { ano: true, duvod: 'luzka' };
  if (incidence(stav, scenar) >= p.incidence && h.rust > 0) return { ano: true, duvod: 'pripady' };
  if (h.umrti >= p.umrtiKola) return { ano: true, duvod: 'umrti' };
  return { ano: false, duvod: 'bez-duvodu' };
}

/**
 * Dá Sněmovna souhlas s prodloužením nouzového stavu? Herní pravidlo:
 * souhlasí, když je důvěra dost vysoko, nebo když jsou nemocnice na hraně.
 */
export function snemovnaProdlouzi(stav, scenar) {
  const p = scenar.pravidla.nouzovyStav;
  const h = stav.historie[stav.historie.length - 1];
  if (stav.duvera >= p.duveraSnemovna) return { ano: true, duvod: 'duvera' };
  if (h && h.obsazenost >= p.obsazenostSnemovna) return { ano: true, duvod: 'luzka' };
  return { ano: false, duvod: 'nizka-duvera' };
}

/**
 * Změna důvěry za jedno kolo. Vrací celkovou změnu a složky pro vysvětlení.
 * Omezení stojí důvěru méně, když je hrozba vidět (plná lůžka), a víc, když
 * je klid. Úmrtí a přetížené nemocnice důvěru berou vždy.
 */
export function zmenaDuvery({ duvera, aktivni, opatreni, kolAktivni, obsaz, umrtiKola, pretizeno, rust = 0, kompenzace, pravidla, protest }) {
  const p = pravidla.duvera;
  const slozky = [];
  const viditelnost = omez(obsaz / p.obsazViditelna, 0, 1);
  let cena = 0;
  let otevrenost = 0;
  let omezujici = 0;
  for (const o of opatreni) {
    if (!aktivni.includes(o.id)) continue;
    const c = o.cenaDuvera || 0;
    if (c < 0) { otevrenost += -c; continue; }
    if (c === 0) continue;
    const mistni = o.kdo === 'khs' ? p.podilKraje : 1;
    if (o.kdo !== 'khs') omezujici++;
    const unava = 1 + p.rustUnavy * Math.max(0, (kolAktivni[o.id] || 1) - 1);
    cena += c * mistni * unava;
  }
  cena *= 1 - p.slevaViditelnost * viditelnost;
  if (kompenzace) cena *= 1 - p.slevaKompenzace;
  if (cena > 0) slozky.push({ id: 'omezeni', hodnota: -cena });
  if (otevrenost > 0) slozky.push({ id: 'otevrenost', hodnota: otevrenost });
  const zaUmrti = Math.min(p.umrtiMax, umrtiKola / p.umrtiNaBod);
  if (zaUmrti >= 0.05) slozky.push({ id: 'umrti', hodnota: -zaUmrti });
  if (pretizeno) slozky.push({ id: 'pretizeni', hodnota: -p.pretizeni });
  if (protest) slozky.push({ id: 'protest', hodnota: -p.protest });
  if (omezujici === 0 && duvera < pravidla.duveraStart) slozky.push({ id: 'klid', hodnota: Math.min(p.obnova, pravidla.duveraStart - duvera) });
  // Zbytečná omezení: platí víc plošných opatření, lůžka jsou prázdná,
  // skoro nikdo neumírá a hlášené případy nerostou.
  if (omezujici >= 3 && obsaz < p.klidObsaz && umrtiKola < p.klidUmrti && rust <= 0) slozky.push({ id: 'zbytecne', hodnota: -p.zbytecne });
  return { delta: soucet(slozky.map(s => s.hodnota)), slozky };
}

/** Sestaví účinky aktivních opatření pro jeden den. */
function ucinkyDne(stav, scenar, data, aktivniIds, kolAktivni, denVKole, lok, protest) {
  const p = scenar.pravidla;
  const cm = {};
  for (const k of VRSTVY) cm[k] = scenar.model.contactMatrix[k].map(r => r.slice());
  let betaNasobek = 1;
  let trasovaniUcinek = 0;
  let kapacitaTrasovani = scenar.model.trasovaniKapacita;
  let kapacitaTestu = scenar.model.testyKapacita;
  let detekce = scenar.model.detekce;
  const ockovani = [];
  const prekryto = new Set();
  for (const o of data.opatreni) if (aktivniIds.includes(o.id) && o.nahrazuje) prekryto.add(o.nahrazuje);
  for (const o of data.opatreni) {
    if (!aktivniIds.includes(o.id)) continue;
    if (prekryto.has(o.id)) continue; // krajské opatření překryté celostátním
    const kol = kolAktivni[o.id] || 1;
    if (kol === 1 && denVKole < (o.nabeh || 0)) continue;
    let s = soulad(stav.duvera, kol, o, p);
    if (protest) s *= 1 - p.protestSoulad;
    const mistni = o.kdo === 'khs' ? lok : 1;
    for (const e of efekty(o)) {
      const sila = s * mistni;
      if (e.typ === 'kontakt') {
        const u = 1 - (1 - e.hodnota) * sila;
        cm[e.vrstva] = cm[e.vrstva].map(r => r.map(v => v * u));
      } else if (e.typ === 'seniori') {
        const u = 1 - (1 - e.hodnota) * sila;
        cm[e.vrstva] = cm[e.vrstva].map((r, i) => r.map((v, j) => (i === 2 || j === 2 ? v * u : v)));
      } else if (e.typ === 'beta') {
        betaNasobek *= 1 - (1 - e.hodnota) * sila;
      } else if (e.typ === 'trasovani') {
        trasovaniUcinek += e.ucinek * mistni;
      } else if (e.typ === 'trasovaniKapacita') {
        kapacitaTrasovani *= e.nasobek;
      } else if (e.typ === 'testy') {
        kapacitaTestu *= e.nasobek;
        detekce += e.detekce || 0;
      } else if (e.typ === 'ockovani') {
        ockovani.push(e);
      }
    }
  }
  return { matice: sectiMatice(cm), betaNasobek, trasovaniUcinek, kapacitaTrasovani, kapacitaTestu, detekce: Math.min(detekce, 0.75), ockovani };
}

/**
 * Odehraje jedno kolo (14 dní).
 * rozhodnuti = { opatreni: [id…], nouzovyStav: bool, zakony: [id…] }
 * Vrací { stav, hlaseni }. Vstupní stav se nemění.
 */
export function odehrajKolo(vstup, data, rozhodnuti) {
  if (vstup.konec) throw new Error('Hra už skončila.');
  const stav = JSON.parse(JSON.stringify(vstup));
  const scenar = scenarPodleId(data, stav.scenarId);
  const m = scenar.model;
  const p = scenar.pravidla;
  const e = m.epiConfig;
  const kolo = stav.kolo + 1;
  const udalosti = [];
  const katalog = opatreniScenare(data, scenar);
  const podleId = new Map(katalog.map(o => [o.id, o]));
  const posledni = stav.historie[stav.historie.length - 1];

  /* --- politika: nouzový stav a zákony --- */
  if (stav.nouzovyStav && stav.nouzovyStav.doKola < kolo) {
    const chceDal = (rozhodnuti.opatreni || []).some(id => podleId.get(id)?.kdo === 'vlada') || !!rozhodnuti.nouzovyStav;
    const s = chceDal ? snemovnaProdlouzi(stav, scenar) : { ano: false, duvod: 'nezadano' };
    if (s.ano) {
      stav.nouzovyStav = { odKola: stav.nouzovyStav.odKola, doKola: kolo + p.nouzovyStav.kol - 1, prodlouzeni: stav.nouzovyStav.prodlouzeni + 1 };
      udalosti.push({ id: 'snemovna_prodlouzila', duvod: s.duvod });
    } else {
      stav.nouzovyStav = null;
      udalosti.push({ id: chceDal ? 'snemovna_odmitla' : 'nouzovy_stav_skoncil', duvod: s.duvod });
    }
  } else if (!stav.nouzovyStav && rozhodnuti.nouzovyStav && katalog.some(o => o.kdo === 'vlada')) {
    const v = vladaVyhlasi(stav, scenar);
    if (v.ano) {
      stav.nouzovyStav = { odKola: kolo, doKola: kolo + p.nouzovyStav.kol - 1, prodlouzeni: 0 };
      udalosti.push({ id: 'vlada_vyhlasila', duvod: v.duvod });
    } else {
      udalosti.push({ id: 'vlada_odmitla', duvod: v.duvod });
      stav.duvera = omez(stav.duvera - p.nouzovyStav.cenaOdmitnuti, 0, 100);
    }
  }
  for (const id of rozhodnuti.zakony || []) {
    const o = podleId.get(id);
    if (o && o.kdo === 'zakon' && !stav.zakony[id]) {
      stav.zakony[id] = { navrzen: kolo, ucinny: false };
      udalosti.push({ id: 'zakon_navrzen', opatreni: id });
    }
  }
  for (const [id, z] of Object.entries(stav.zakony)) {
    if (!z.ucinny && kolo - z.navrzen >= p.zakonKol) {
      z.ucinny = true;
      z.odKola = kolo;
      udalosti.push({ id: 'zakon_schvalen', opatreni: id });
    }
  }

  /* --- která opatření v tomto kole opravdu platí --- */
  const aktivniIds = [];
  const odmitnuta = [];
  for (const id of new Set(rozhodnuti.opatreni || [])) {
    const o = podleId.get(id);
    if (!o || o.kdo === 'zakon') continue;
    const l = lzeZapnout(stav, o);
    if (l.lze) aktivniIds.push(id);
    else odmitnuta.push({ id, duvod: l.duvod });
  }
  // Schválený zákon platí sám, hráč ho nezapíná.
  for (const [id, z] of Object.entries(stav.zakony)) if (z.ucinny) aktivniIds.push(id);
  // Krajské opatření, které překrývá celostátní téhož druhu, se nepočítá dvakrát.
  for (const id of aktivniIds.slice()) {
    const cil = podleId.get(id).nahrazuje;
    if (cil && aktivniIds.includes(cil)) {
      aktivniIds.splice(aktivniIds.indexOf(cil), 1);
      odmitnuta.push({ id: cil, duvod: 'prekryto' });
    }
  }

  /* --- události --- */
  for (const u of scenar.udalosti || []) {
    if (stav.probehlo.includes(u.id)) continue;
    if (u.kdyz === 'soud') {
      const klid = !!posledni && posledni.obsazenost < u.obsazenost && posledni.rust <= 0;
      const kandidati = klid ? katalog.filter(o => o.kdo === 'mz' && o.prisne && (vstup.aktivni[o.id] || 0) >= u.kol && aktivniIds.includes(o.id)) : [];
      if (!kandidati.length) continue;
      const cil = kandidati.sort((a, b) => (b.cenaDuvera || 0) - (a.cenaDuvera || 0))[0];
      stav.zruseno[cil.id] = kolo + 1;
      aktivniIds.splice(aktivniIds.indexOf(cil.id), 1);
      udalosti.push({ id: u.id, opatreni: cil.id });
      stav.probehlo.push(u.id);
      stav.duvera = omez(stav.duvera - (u.duvera || 0), 0, 100);
      continue;
    }
    let nastane = false;
    if (u.kolo) nastane = stav.plan[u.id] === kolo;
    if (u.kdyz === 'obsazenost') nastane = !!posledni && posledni.obsazenost >= u.prah;
    if (u.kdyz === 'duvera') nastane = stav.duvera < u.prah && aktivniIds.filter(id => podleId.get(id).prisne).length >= 2;
    if (u.jenBez && aktivniIds.includes(u.jenBez)) nastane = false;
    if (!nastane) continue;
    stav.probehlo.push(u.id);
    udalosti.push({ id: u.id });
    if (u.typ === 'varianta') stav.varianta *= u.nasobek;
    if (u.typ === 'vypadek') stav.vypadek = { doKola: kolo + u.kol - 1, podil: u.podil };
    if (u.typ === 'ohnisko') {
      for (const i of u.strata) {
        const n = Math.min(stav.strata[i].S, u.pocet / u.strata.length);
        stav.strata[i].S -= n;
        stav.strata[i].E += n;
      }
    }
    if (u.duvera) stav.duvera = omez(stav.duvera - u.duvera, 0, 100);
  }
  const protest = udalosti.some(u => u.id === 'protest');

  const kolAktivni = {};
  for (const id of aktivniIds) kolAktivni[id] = (vstup.aktivni[id] || 0) + 1;
  stav.aktivni = kolAktivni;

  /* --- 14 dní epidemie --- */
  const sigma = 1 / e.latentPeriod;
  const gamma = 1 / e.infectiousPeriod;
  const kap = kapacitaLuzek(stav, scenar, data, aktivniIds, kolo);
  const N = m.demographics.totalPopulation;
  const sber = { nakazeno: 0, hlaseno: 0, umrti: 0, umrtiNavic: 0, hospitalizace: 0, neosetreno: 0, vrcholLuzek: 0, dniPretizeni: 0, nasyceneTesty: 0, trasovaniStiha: 0, ockovano: 0, denne: [] };
  let Reff = 0;
  for (let d = 0; d < DNI_V_KOLE; d++) {
    const lok = lokalizace(stav, p);
    const u = ucinkyDne(stav, scenar, data, aktivniIds, kolAktivni, d, lok, protest);
    // Trasování účinkuje jen do své kapacity a jen na zachycené případy.
    const hlasenoVcera = stav.fronty.hlaseni[0] * u.detekce;
    const stiha = omez(u.kapacitaTrasovani / Math.max(1, hlasenoVcera), 0, 1);
    const trasovani = 1 - (m.trasovaniZaklad + u.trasovaniUcinek) * stiha * omez(u.detekce / 0.5, 0.4, 1);
    // Lidé se při vysokých počtech úmrtí chrání sami, i bez nařízení.
    const opatrnost = 1 - p.opatrnost.max * omez(soucet(stav.posledniUmrti) / p.opatrnost.umrtiTydne, 0, 1);
    const beta = stav.beta * stav.varianta * u.betaNasobek * trasovani * opatrnost;

    // Očkování (jen scénáře, které ho mají): část vnímavých získá ochranu.
    for (const o of u.ockovani) {
      for (const i of o.strata) {
        const s = stav.strata[i];
        const cil = (s.S + s.E + s.I + s.R) * o.strop;
        const hotovo = stav.ockovanoStrata[i];
        const davek = Math.min(o.denne / o.strata.length, Math.max(0, cil - hotovo));
        const chraneno = Math.min(s.S, davek * o.ucinnost * (s.S / Math.max(1, s.S + s.R)));
        s.S -= chraneno;
        s.R += chraneno;
        stav.ockovanoStrata[i] = hotovo + davek;
        sber.ockovano += davek;
      }
    }

    const lambda = silaInfekce(stav.strata, beta, u.matice);
    const prenos = krokPrenosu(stav.strata, lambda, sigma, gamma);
    const novyI = prenos.novyI;
    stav.strata = prenos.strata;
    const noveCelkem = soucet(novyI);

    // Fronty zpoždění: nákaza → příjem do nemocnice → úmrtí → hlášení.
    stav.fronty.hosp.push(novyI);
    stav.fronty.umrti.push(novyI);
    stav.fronty.hlaseni.push(noveCelkem);
    const kHosp = stav.fronty.hosp.shift();
    const kUmrti = stav.fronty.umrti.shift();
    const kHlaseni = stav.fronty.hlaseni.shift();

    // Lůžka: propuštění, pak příjem do volné kapacity.
    for (let i = 0; i < POCET_STRAT; i++) stav.luzka[i] -= stav.luzka[i] / m.dobaHospitalizace;
    const prijmy = kHosp.map((x, i) => x * e.stratumParams[i].hospRate);
    const chce = soucet(prijmy);
    const volno = Math.max(0, kap - soucet(stav.luzka));
    const podilPrijatych = chce > 0 ? Math.min(1, volno / chce) : 1;
    let umrtiDne = 0;
    let navicDne = 0;
    for (let i = 0; i < POCET_STRAT; i++) {
      const par = e.stratumParams[i];
      const prijato = prijmy[i] * podilPrijatych;
      const neosetreno = prijmy[i] - prijato;
      stav.luzka[i] += prijato;
      // Kdo potřebuje lůžko a nedostane ho, má vyšší smrtnost. Přirážka se
      // odvozuje od smrtnosti hospitalizovaných v téže skupině, takže nadměrná
      // úmrtí dopadají hlavně na seniory, ne plošně na všechny věky.
      const smrtnostHosp = par.hospRate > 0 ? par.ifr / par.hospRate : 0;
      const navic = neosetreno * Math.min(p.bezLuzkaMax, smrtnostHosp * p.bezLuzkaNasobek);
      const zaklad = kUmrti[i] * par.ifr;
      const mrtvi = Math.min(zaklad + navic, Math.max(0, stav.strata[i].R - stav.strata[i].D));
      stav.strata[i].D += mrtvi;
      umrtiDne += mrtvi;
      navicDne += Math.max(0, mrtvi - zaklad);
      sber.neosetreno += neosetreno;
    }
    sber.hospitalizace += chce;

    // Hlášení: jen část nákaz se zachytí a testy mají strop.
    const stropTestu = u.kapacitaTestu * m.maxPozitivita;
    const zachyceno = kHlaseni * u.detekce;
    const hlaseno = Math.min(zachyceno, stropTestu);
    if (zachyceno > stropTestu) sber.nasyceneTesty++;
    sber.trasovaniStiha += stiha;

    stav.posledniUmrti.push(umrtiDne);
    stav.posledniUmrti.shift();
    stav.kumul.nakazeno += noveCelkem;
    stav.den++;
    sber.nakazeno += noveCelkem;
    sber.hlaseno += hlaseno;
    sber.umrti += umrtiDne;
    sber.umrtiNavic += navicDne;
    sber.vrcholLuzek = Math.max(sber.vrcholLuzek, soucet(stav.luzka));
    if (chce > 0 && podilPrijatych < 0.999) sber.dniPretizeni++;
    sber.denne.push({ den: stav.den, hlaseno: Math.round(hlaseno), luzka: Math.round(soucet(stav.luzka)), umrti: Math.round(umrtiDne * 10) / 10 });
    if (d === DNI_V_KOLE - 1) {
      Reff = spocitejReff(beta, e.infectiousPeriod, u.matice, poVeku(stav.strata, s => s.S), poVeku(stav.strata, s => s.S + s.E + s.I + s.R));
    }
  }

  /* --- účty kola --- */
  const rust = posledni && posledni.hlaseno > 0 ? sber.hlaseno / posledni.hlaseno - 1 : (sber.hlaseno > 0 ? 1 : 0);
  const obsaz = soucet(stav.luzka) / kap;
  const lok = lokalizace(stav, p);
  const kompenzace = aktivniIds.some(id => efekty(podleId.get(id)).some(x => x.typ === 'kompenzace'));
  const dz = zmenaDuvery({
    duvera: stav.duvera, aktivni: aktivniIds, opatreni: katalog, kolAktivni, obsaz: Math.max(obsaz, sber.vrcholLuzek / kap),
    umrtiKola: sber.umrti, pretizeno: sber.dniPretizeni > 0, rust, kompenzace, pravidla: p, protest,
  });
  stav.duvera = omez(stav.duvera + dz.delta, 0, 100);

  let cenaEkon = 0;
  for (const id of aktivniIds) {
    const o = podleId.get(id);
    const mistni = o.kdo === 'khs' ? p.duvera.podilKraje : 1;
    cenaEkon += (o.cenaEkonomika || 0) * mistni;
  }
  if (kompenzace) cenaEkon *= 1 - p.ekonomika.slevaKompenzace;
  // Nemocní chybějí v práci, i když žádné opatření neplatí.
  const nemocnost = soucet(stav.strata.slice(2, 4).map(s => s.I + s.E)) / (N * m.demographics.ageFractions[1]);
  const cenaNemoc = nemocnost * p.ekonomika.nemocnost;
  stav.ekonomika += cenaEkon + cenaNemoc;

  stav.kumul.hlaseno += sber.hlaseno;
  stav.kumul.umrti += sber.umrti;
  stav.kumul.umrtiNavic += sber.umrtiNavic;
  stav.kumul.hospitalizace += sber.hospitalizace;
  stav.kumul.neosetreno += sber.neosetreno;
  stav.kumul.ockovano += sber.ockovano;
  stav.kolo = kolo;
  if (stav.vypadek && stav.vypadek.doKola <= kolo) stav.vypadek = null;

  const zaznam = {
    kolo,
    hlaseno: sber.hlaseno,
    nakazeno: sber.nakazeno,
    umrti: sber.umrti,
    umrtiNavic: sber.umrtiNavic,
    luzka: soucet(stav.luzka),
    vrcholLuzek: sber.vrcholLuzek,
    kapacita: kap,
    obsazenost: obsaz,
    dniPretizeni: sber.dniPretizeni,
    rust,
    Reff,
    duvera: stav.duvera,
    zmenaDuvery: dz.delta,
    slozkyDuvery: dz.slozky,
    ekonomika: stav.ekonomika,
    cenaEkonomika: cenaEkon + cenaNemoc,
    cenaOpatreni: cenaEkon,
    nemocnost,
    nasyceneTesty: sber.nasyceneTesty,
    trasovaniStiha: sber.trasovaniStiha / DNI_V_KOLE,
    lokalizace: lok,
    opatreni: aktivniIds.slice(),
    odmitnuta,
    udalosti,
    nouzovyStav: !!stav.nouzovyStav,
    denne: sber.denne,
  };
  stav.historie.push(zaznam);
  if (kolo >= POCET_KOL) stav.konec = true;
  return { stav, hlaseni: zaznam };
}

/** Odehraje celou hru podle funkce strategie(stav, data) → rozhodnuti. */
export function simulujStrategii(data, scenarId, seed, strategie) {
  let stav = novaHra(data, scenarId, seed);
  while (!stav.konec) stav = odehrajKolo(stav, data, strategie(stav, data)).stav;
  return stav;
}

/** Souhrn hry: úmrtí podle věku, nakažení, lůžka, důvěra, ekonomika. */
export function souhrnHry(stav, data) {
  const scenar = scenarPodleId(data, stav.scenarId);
  const N = scenar.model.demographics.totalPopulation;
  const umrtiVek = poVeku(stav.strata, s => s.D);
  return {
    kol: stav.kolo,
    nakazeno: stav.kumul.nakazeno,
    podilNakazenych: stav.kumul.nakazeno / N,
    hlaseno: stav.kumul.hlaseno,
    umrti: stav.kumul.umrti,
    umrtiNa100k: stav.kumul.umrti / N * 100000,
    umrtiNavic: stav.kumul.umrtiNavic,
    umrtiDeti: umrtiVek[0],
    umrtiDospeli: umrtiVek[1],
    umrtiSeniori: umrtiVek[2],
    hospitalizace: stav.kumul.hospitalizace,
    neosetreno: stav.kumul.neosetreno,
    kolPretizeni: stav.historie.filter(h => h.dniPretizeni > 0).length,
    vrcholObsazenosti: Math.max(0, ...stav.historie.map(h => h.vrcholLuzek / h.kapacita)),
    duvera: stav.duvera,
    nejnizsiDuvera: Math.min(scenar.pravidla.duveraStart, ...stav.historie.map(h => h.duvera)),
    ekonomika: stav.ekonomika,
  };
}

/* ---------- Vzorové strategie (testy vyvážení a srovnání na konci hry) ---------- */

export const STRATEGIE = {
  /** Žádné opatření, žádná žádost. */
  nic: () => ({ opatreni: [], nouzovyStav: false, zakony: [] }),

  /** Všechno, co jde, od prvního kola do konce. */
  maximalni: (stav, data) => {
    const k = opatreniScenare(data, scenarPodleId(data, stav.scenarId));
    return { opatreni: k.filter(o => o.kdo !== 'zakon').map(o => o.id), nouzovyStav: true, zakony: k.filter(o => o.kdo === 'zakon').map(o => o.id) };
  },

  /**
   * Rozumná hra: od začátku otevřenost, testy a trasování, v kraji zásah
   * v ohnisku; plošná opatření po stupních podle toho, jak se plní lůžka
   * a rostou hlášené případy, a uvolnění, když tlak povolí.
   */
  rozumna: (stav, data) => {
    const scenar = scenarPodleId(data, stav.scenarId);
    const k = opatreniScenare(data, scenar);
    const h = stav.historie[stav.historie.length - 1];
    const obs = h ? h.obsazenost : 0;
    const roste = h ? h.rust > 0.1 : true;
    const inc = incidence(stav, scenar);
    const pr = scenar.pravidla.rozumna;
    const vyber = new Set((pr.zaklad || []).filter(id => k.some(o => o.id === id)));
    const stupenO = o => pr.stupne?.[o.id] ?? o.stupen ?? 9;
    let stupen = 0;
    if (obs >= pr.obsazenost[0] || inc >= pr.incidence[0]) stupen = 1;
    if (obs >= pr.obsazenost[1] || (inc >= pr.incidence[1] && roste)) stupen = 2;
    if (obs >= pr.obsazenost[2] || (inc >= pr.incidence[2] && roste)) stupen = 3;
    // Neuvolňovat skokem: dokud případy neklesají, drží se dosavadní stupeň.
    const mz = k.filter(o => o.kdo === 'mz' && stupenO(o) > 0);
    const minule = h ? Math.max(0, ...mz.filter(o => h.opatreni.includes(o.id)).map(stupenO)) : 0;
    if (h && h.rust > -0.1) stupen = Math.max(stupen, minule);
    // Když stávající stupeň růst nezastavil, přidává se další.
    if (h && minule >= 1 && stupen === minule && h.rust > pr.eskalace && inc >= pr.incidence[0]) stupen = Math.min(3, minule + 1);
    else if (minule > stupen) stupen = minule - 1;
    for (const o of mz) if (stupenO(o) <= stupen) vyber.add(o.id);
    const nouze = stupen >= 3 && obs >= pr.nouze;
    if (stav.nouzovyStav || nouze) for (const o of k) if (o.kdo === 'vlada' && (stav.nouzovyStav ? obs >= pr.obsazenost[1] : true)) vyber.add(o.id);
    const zakony = stupen >= 2 ? k.filter(o => o.kdo === 'zakon').map(o => o.id) : [];
    return { opatreni: [...vyber], nouzovyStav: nouze, zakony };
  },
};

/** Tři vzorové hry se stejným seedem, pro srovnání na konci. */
export function srovnani(data, scenarId, seed) {
  const v = {};
  for (const [id, s] of Object.entries(STRATEGIE)) v[id] = souhrnHry(simulujStrategii(data, scenarId, seed, s), data);
  return v;
}

/** Známky čtyř os závěrečného vyhodnocení (0 nejhorší, 3 nejlepší). */
export function znamky(souhrn, ref, scenar) {
  const pasmo = (x, hranice) => hranice.filter(h => x <= h).length;
  const rozpeti = Math.max(1, ref.nic.umrti - ref.rozumna.umrti);
  return {
    zdravi: pasmo((souhrn.umrti - ref.rozumna.umrti) / rozpeti, [0.75, 0.35, 0.1]),
    nemocnice: pasmo(souhrn.kolPretizeni, [4, 2, 0]),
    duvera: 3 - pasmo(souhrn.duvera, [29.999, 44.999, 59.999]),
    ekonomika: pasmo(souhrn.ekonomika, scenar.pravidla.ekonomika.pasma),
  };
}

/**
 * Kontrola dat hry. Vrací pole chyb (prázdné = v pořádku).
 * Hlídá hlavně právní část: každé opatření s právním aktem musí mít zdroj
 * a zdroj musí být v seznamu ověřených předpisů.
 */
export function validujData(data) {
  const chyby = [];
  const zdroje = new Set((data.pravo?.zdroje || []).map(z => z.id));
  for (const z of data.pravo?.zdroje || []) {
    for (const k of ['id', 'predpis', 'zneni', 'url', 'overeno', 'citace']) if (!z[k]) chyby.push(`zdroj ${z.id || '?'}: chybí ${k}`);
    if (z.url && !/^https:\/\/www\.zakonyprolidi\.cz\/cs\//.test(z.url)) chyby.push(`zdroj ${z.id}: url nevede na zakonyprolidi.cz`);
  }
  const ids = new Set();
  for (const o of data.opatreni || []) {
    if (ids.has(o.id)) chyby.push(`opatření ${o.id}: duplicitní id`);
    ids.add(o.id);
    if (!UROVNE.includes(o.kdo)) chyby.push(`opatření ${o.id}: neznámá úroveň ${o.kdo}`);
    if (!o.nazev || !o.popis) chyby.push(`opatření ${o.id}: chybí název nebo popis`);
    if (o.kdo !== 'bez') {
      if (!o.pravo?.text) chyby.push(`opatření ${o.id}: chybí právní základ`);
      if (!o.pravo?.zdroje?.length) chyby.push(`opatření ${o.id}: chybí odkaz na zdroj`);
    }
    for (const z of o.pravo?.zdroje || []) if (!zdroje.has(z)) chyby.push(`opatření ${o.id}: neznámý zdroj ${z}`);
    if (o.nahrazuje && !(data.opatreni || []).some(x => x.id === o.nahrazuje)) chyby.push(`opatření ${o.id}: nahrazuje neznámé ${o.nahrazuje}`);
  }
  for (const s of data.scenare || []) {
    for (const id of s.opatreni || []) if (!ids.has(id)) chyby.push(`scénář ${s.id}: neznámé opatření ${id}`);
    if (!s.kalibrace?.zdroje?.length) chyby.push(`scénář ${s.id}: chybí kalibrace se zdrojem`);
    if (!s.upozorneni) chyby.push(`scénář ${s.id}: chybí upozornění`);
    const f = s.model?.demographics?.ageFractions || [];
    if (Math.abs(soucet(f) - 1) > 1e-9) chyby.push(`scénář ${s.id}: věkové podíly nedávají 1`);
    if ((s.model?.epiConfig?.stratumParams || []).length !== POCET_STRAT) chyby.push(`scénář ${s.id}: parametry strat`);
  }
  for (const t of data.pravo?.tvrzeni || []) {
    if (!t.text || !t.zdroje?.length) chyby.push(`tvrzení ${t.id}: chybí text nebo zdroj`);
    for (const z of t.zdroje || []) if (!zdroje.has(z)) chyby.push(`tvrzení ${t.id}: neznámý zdroj ${z}`);
  }
  return chyby;
}
