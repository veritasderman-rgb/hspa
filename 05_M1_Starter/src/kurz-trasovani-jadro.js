// Jádro hry „Trasování v městečku“ (kurz-trasovani.html): případ ze seedu, šíření po dnech,
// tahy hráče, bodování a vzorový řešitel. Jen čisté funkce, bez DOM a bez Math.random.
// Nemoc, město i lidé jsou smyšlení; model je zjednodušený a slouží jen k výuce.
//
// Stav hry vzniká přehráním tahů: hra(data, { seed, uroven, tahy }) dá vždy totéž.
// `hra.vi` je to, co ví hráč (a jediné, co smí číst řešitel), `hra.skryte` je skutečnost.

/** Kolik dní se hraje a co stojí hodiny týmu. Jiný rozpočet ve hře není. */
export const DNI_HRY = 8;
export const CENA = Object.freeze({ rozhovor: 2, seznam: 2, telefon: 1, test: 1, karantena: 1, izolace: 1 });
/** Vlastnosti smyšlené nemoci (dny). */
export const NEMOC = Object.freeze({ inkubaceOd: 2, inkubaceDo: 4, nakazlivaPred: 1, nakazlivaPo: 5, testOd: 2, testDo: 7, karantena: 5 });
/** Body za jednotlivé části, dohromady 100. */
export const VAHY = Object.freeze({ prenosy: 40, dohledani: 20, udalost: 15, zdroj: 10, primerenost: 15 });
/** Podíl odvratitelných nákaz, od kterého je za zastavené přenosy plný počet. */
export const PLNY_PODIL = 0.8;

const DNY = ['pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota', 'neděle'];
const DNY_KR = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];

/** Hash více hodnot na číslo 0 ≤ u < 1 (FNV-1a a promíchání). Stejný vstup = stejné číslo. */
export function nahoda(...casti) {
  let h = 2166136261;
  const s = casti.join('|');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Den v týdnu pro den případu (den 0 = den hromadné akce). */
export const vTydnu = (pripad, den) => (((pripad.zaklad + den) % 7) + 7) % 7;
export const jmenoDne = (pripad, den) => DNY[vTydnu(pripad, den)];
/** Datum případu ve tvaru „so 10. 10.“; počítá se od smyšleného října, rok se neuvádí. */
export function datum(pripad, den) {
  const d = 10 + den;
  return `${DNY_KR[vTydnu(pripad, den)]} ${d}. 10.`;
}

const vek = o => (o.vek < 18 ? 'dite' : o.vek >= 63 ? 'senior' : 'dospely');

/** Vážený výběr n lidí na akci; kdo jde, táhne s sebou domácnost. */
function vyberUcastniky(data, akce, seed, n, povinny = null) {
  const skore = data.obyvatele.map((o) => {
    const w = akce.ucast[vek(o)] || 0;
    const domu = nahoda(seed, akce.id, 'dum', o.domov);
    const u = 0.45 * domu + 0.55 * nahoda(seed, akce.id, 'jde', o.id);
    return { id: o.id, s: o.id === povinny ? 9 : w > 0 ? u * (0.4 + w) : -1 };
  }).filter(x => x.s >= 0);
  return skore.sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : 1)).slice(0, n).map(x => x.id);
}

/** Vlastnosti nákazy u člověka (nezávislé na tom, kdo ho nakazil). */
function vlastnosti(pripad, id) {
  const { seed, u } = pripad;
  const inkubace = NEMOC.inkubaceOd + Math.floor(nahoda(seed, id, 'ink') * (NEMOC.inkubaceDo - NEMOC.inkubaceOd + 1));
  const bez = nahoda(seed, id, 'bez') < u.bezPriznaku;
  const prechodi = bez || nahoda(seed, id, 'pre') < u.prechodi;
  const f = nahoda(seed, id, 'sila');
  const sila = f < 0.45 ? 0.6 : f < 0.85 ? 1.2 : 2.2;
  const zpozdeni = u.zpozdeni[0] + Math.floor(nahoda(seed, id, 'zpo') * (u.zpozdeni[1] - u.zpozdeni[0] + 1));
  return { inkubace, bez, prechodi, sila, zpozdeni };
}

/**
 * Setkání jednoho dne podle rozvrhu města (bez ohledu na nemoci a opatření):
 * { klic, den, id, misto, nazev, typ, p, cas, lide }.
 */
export function rozvrh(data, pripad, den) {
  const t = vTydnu(pripad, den);
  const ven = [];
  const domy = new Map();
  for (const o of data.obyvatele) (domy.get(o.domov) || domy.set(o.domov, []).get(o.domov)).push(o.id);
  for (const [dum, lide] of domy) ven.push({ id: `doma-${dum}`, misto: dum.split(':')[0], nazev: 'doma', typ: 'domov', p: 0.24, cas: 'vecer', lide });
  for (const s of data.skupiny) {
    if (!s.dny.includes(t)) continue;
    const lide = data.obyvatele.filter(o => o.skupiny.includes(s.id)).map(o => o.id);
    if (lide.length) ven.push({ ...s, lide });
  }
  // Nákupy: každý den jde část dospělých do obchodu. Jména si nikdo nepamatuje.
  if (t !== 6) {
    const lide = data.obyvatele.filter(o => o.vek >= 16 && !o.skupiny.includes('obchod') && nahoda(pripad.seed, 'nakup', den, o.id) < 0.22).map(o => o.id);
    if (lide.length > 1) ven.push({ id: 'nakup', misto: 'obchod', nazev: 'nákup', typ: 'anonym', p: 0.02, cas: 'den', lide });
  }
  for (const a of pripad.akce) {
    if (a.den !== den) continue;
    ven.push({ id: a.id, misto: a.misto, nazev: a.nazev, typ: 'akce', p: 0.05, cas: 'vecer', lide: a.lide });
  }
  return ven.map(s => ({ klic: `${den}|${s.id}`, den, id: s.id, misto: s.misto, nazev: s.nazev, typ: s.typ, p: s.p, cas: s.cas, lide: s.lide }));
}

// ---------- šíření ----------

const priznakyOd = n => (n.bez ? null : n.den + n.inkubace);
const stred = n => n.den + n.inkubace;
/** Jak moc je nakažený nakažlivý v daný den (0 až 1). */
function nakazlivost(n, den) {
  const r = den - stred(n);
  if (r < -NEMOC.nakazlivaPred || r > NEMOC.nakazlivaPo) return 0;
  return (r <= 2 ? 1 : 0.5) * (n.bez ? 0.6 : 1);
}

/** Opatření platné v daný den, nebo null. */
const opatreniDne = (skryte, id, den) => {
  const o = skryte.opatreni.get(id);
  return o && den >= o.od && den <= o.do ? o.typ : null;
};

/** Jede den: kdo kde opravdu byl a koho nakazil. Mění skryte. */
function probehniDen(data, pripad, skryte, den) {
  const { nakazeni, historie } = skryte;
  const nove = [];
  const doma = (id) => {
    if (opatreniDne(skryte, id, den)) return true;
    const n = nakazeni.get(id);
    const p = n && priznakyOd(n);
    return !!n && !n.prechodi && p !== null && den > p && den <= p + NEMOC.nakazlivaPo + 1;
  };
  for (const s of rozvrh(data, pripad, den)) {
    const lide = s.typ === 'domov' ? s.lide : s.lide.filter(id => !doma(id));
    if (lide.length < 1) continue;
    historie.set(s.klic, { ...s, lide });
    for (const a of lide) {
      const n = nakazeni.get(a);
      if (!n) continue;
      const v = nakazlivost(n, den);
      if (!v) continue;
      for (const b of lide) {
        if (a === b || nakazeni.has(b)) continue;
        let p = s.p * v * n.sila;
        if (s.typ === 'domov' && (opatreniDne(skryte, a, den) === 'izolace' || opatreniDne(skryte, b, den) === 'izolace')) p *= 0.12;
        const jeAkce = s.klic === pripad.udalost && a === pripad.zdroj;
        if (jeAkce) p = pripad.silaAkce;
        else if (a === pripad.zdroj) p *= 0.35; // mimo akci se zdroj stýkal s lidmi málo
        if (nahoda(pripad.seed, 'prenos', a, b, s.klic) < Math.min(0.9, p)) nove.push({ b, a, s });
      }
    }
  }
  for (const { b, a, s } of nove) if (!nakazeni.has(b)) nakazeni.set(b, { id: b, den, od: a, misto: s.misto, setkani: s.klic, ...vlastnosti(pripad, b) });
}

const novySkryty = () => ({ nakazeni: new Map(), historie: new Map(), opatreni: new Map() });

function zacatekSireni(data, pripad) {
  const skryte = novySkryty();
  const v = vlastnosti(pripad, pripad.zdroj);
  skryte.nakazeni.set(pripad.zdroj, { id: pripad.zdroj, den: pripad.zdrojDen, od: null, misto: 'cesta', setkani: null, ...v, inkubace: pripad.zdrojInkubace, bez: false, prechodi: true });
  for (let d = pripad.prvni; d < pripad.start; d++) probehniDen(data, pripad, skryte, d);
  return skryte;
}

/** Den, kdy se o nemocném dozví hygiena sama od sebe (hlášení lékaře), nebo null. */
export const denHlaseni = n => (n.bez || n.prechodi ? null : stred(n) + n.zpozdeni);

// ---------- případ ----------

/** Sestaví jednoho kandidáta na případ; null, když nevyhovuje. */
function kandidat(data, seed, uroven, pokus) {
  const u = data.urovne.find(x => x.id === uroven) || data.urovne[0];
  const s = `${seed}/${uroven}/${pokus}`;
  const hlavni = data.akce[Math.floor(nahoda(s, 'akce') * data.akce.length)];
  const zaklad = hlavni.den;
  const jdou = vyberUcastniky(data, hlavni, s, hlavni.lide);
  const mozne = jdou.filter(id => data.obyvatele.find(o => o.id === id).vek >= 16);
  if (!mozne.length) return null;
  const zdroj = mozne[Math.floor(nahoda(s, 'zdroj') * mozne.length)];
  const akce = [{ id: hlavni.id, misto: hlavni.misto, nazev: hlavni.nazev, den: 0, lide: jdou }];
  // falešná stopa: jiná akce den před až dva dny po té hlavní
  const jine = data.akce.filter(a => a.id !== hlavni.id && a.misto !== hlavni.misto)
    .map(a => ({ a, d: [-1, 1, 2].find(d => (((zaklad + d) % 7) + 7) % 7 === a.den) })).filter(x => x.d !== undefined);
  if (!jine.length) return null;
  const f = jine[Math.floor(nahoda(s, 'jina') * jine.length)];
  akce.push({ id: f.a.id, misto: f.a.misto, nazev: f.a.nazev, den: f.d, lide: vyberUcastniky(data, f.a, s, 9).filter(id => id !== zdroj) });
  const pripad = {
    seed: s, uroven: u.id, u, zaklad, akce, udalost: `0|${hlavni.id}`, zdroj, silaAkce: 0.5,
    zdrojDen: -4, zdrojInkubace: 3 + (nahoda(s, 'zi') < 0.5 ? 1 : 0), prvni: -2, start: 5,
  };
  // dva lidé s obyčejnou rýmou: mají příznaky, ale nakažení nejsou
  const zdravi = data.obyvatele.map(o => o.id).filter(id => id !== zdroj);
  const r1 = jdou.filter(id => id !== zdroj);
  pripad.ryma = [...new Set([r1[Math.floor(nahoda(s, 'r1') * r1.length)], zdravi[Math.floor(nahoda(s, 'r2') * zdravi.length)]])]
    .map((id, i) => ({ id, den: 1 + Math.floor(nahoda(s, 'rd', i) * 4) }));
  return pripad;
}

function prubehBezZasahu(data, pripad) {
  const sk = zacatekSireni(data, pripad);
  const start = sk.nakazeni.size;
  for (let d = pripad.start; d < pripad.start + DNI_HRY; d++) probehniDen(data, pripad, sk, d);
  return { start, konec: sk.nakazeni.size, nakazeni: sk.nakazeni };
}

const pametPripadu = new Map();

/**
 * Případ ze seedu a obtížnosti. Zkouší kandidáty, dokud nenajde takový, který má jasnou
 * společnou událost, umí se rozrůst a vzorový řešitel v něm dostane aspoň 90 bodů.
 */
export function novyPripad(data, seed, uroven = 'stredni', { hledej = false } = {}) {
  const klic = `${seed}|${uroven}`;
  const uz = pametPripadu.get(klic);
  if (uz && uz.data === data && !hledej) return uz.pripad;
  // ověřené případy mají číslo pokusu uložené v datech, takže se nic nehledá
  const znamy = hledej ? undefined : data.overene?.[uroven]?.[Number(seed) - 1];
  for (let pokus = znamy ?? 0; pokus < 900; pokus++) {
    const p = kandidat(data, String(seed), uroven, pokus);
    if (!p) continue;
    // hra začíná dnem, kdy jsou hlášení aspoň dva nemocní z akce
    const zk = zacatekSireni(data, p);
    const zAkce = [...zk.nakazeni.values()].filter(n => n.setkani === p.udalost);
    if (zAkce.length < 5 || zAkce.length > 9) continue;
    const hlaseni = zAkce.map(denHlaseni).filter(d => d !== null).sort((a, b) => a - b);
    if (hlaseni.length < 3) continue;
    p.start = Math.max(3, hlaseni[1]);
    if (p.start > 5) continue;
    const zaklad = prubehBezZasahu(data, p);
    if (zaklad.konec < 20 || zaklad.konec > 35 || zaklad.konec - zaklad.start < 9) continue;
    const zdrojN = zaklad.nakazeni.get(p.zdroj);
    if ([...zaklad.nakazeni.values()].some(n => n.id !== p.zdroj && stred(n) <= stred(zdrojN))) continue;
    if (p.ryma.some(r => zaklad.nakazeni.has(r.id) && zaklad.nakazeni.get(r.id).den < 1)) continue;
    p.bezZasahu = { start: zaklad.start, konec: zaklad.konec };
    const vzor = vzoroveReseni(data, p);
    if (vzor.body.celkem < 90) continue;
    p.vzor = { body: vzor.body, tahy: vzor.tahy, nakazenych: vzor.nakazenych };
    p.pokus = pokus;
    pametPripadu.set(klic, { data, pripad: p });
    if (pametPripadu.size > 24) pametPripadu.delete(pametPripadu.keys().next().value);
    return p;
  }
  throw new Error(`pro seed ${seed} (${uroven}) se nenašel vyhovující případ`);
}

// ---------- hra ----------

const novyClovek = () => ({ znamy: false, volano: null, rozhovor: null, testy: [], potvrzen: null, zpusob: null, priznaky: null, opatreni: null, historie: [] });

/** Nová hra nad případem: ráno prvního dne s prvními hlášeními. */
export function novaHra(data, pripad) {
  const h = {
    pripad, den: pripad.start, konec: false, hodiny: pripad.u.hodiny, tahy: [],
    vi: { lide: {}, setkani: {}, udalost: null, zdroj: null, zpravy: [], start: pripad.start, uroven: pripad.uroven },
    skryte: zacatekSireni(data, pripad),
  };
  rano(data, h);
  return h;
}

const clovek = (h, id) => (h.vi.lide[id] ||= novyClovek());
export const zaznam = (h, id) => h.vi.lide[id] || novyClovek();
/** Pořadové číslo dne hry (1 až DNI_HRY). */
export const poradiDne = h => h.den - h.pripad.start + 1;

function potvrd(h, id, zpusob) {
  const c = clovek(h, id);
  if (c.potvrzen !== null) return false;
  c.znamy = true; c.potvrzen = h.den; c.zpusob = zpusob;
  const n = h.skryte.nakazeni.get(id);
  if (n) c.priznaky = priznakyOd(n) !== null && priznakyOd(n) <= h.den ? priznakyOd(n) : c.priznaky;
  return true;
}

/** Ranní zprávy: hlášení lékařů, výsledky testů, příznaky u lidí v karanténě, konce opatření. */
function rano(data, h) {
  const zpravy = [];
  const d = h.den;
  for (const n of h.skryte.nakazeni.values()) {
    const c = h.vi.lide[n.id];
    const hl = denHlaseni(n);
    if (hl !== null && hl <= d && (!c || c.potvrzen === null)) { potvrd(h, n.id, 'hlaseni'); zpravy.push({ typ: 'hlaseni', id: n.id }); }
  }
  for (const [id, c] of Object.entries(h.vi.lide)) {
    const n = h.skryte.nakazeni.get(id);
    for (const t of c.testy) {
      if (t.vysledek !== null || t.den >= d) continue;
      t.vysledek = !!n && t.den - n.den >= NEMOC.testOd && t.den - stred(n) <= NEMOC.testDo;
      if (t.vysledek) potvrd(h, id, 'test');
      zpravy.push({ typ: t.vysledek ? 'pozitivni' : 'negativni', id });
    }
    const o = c.opatreni;
    // dohled nad karanténou: kdo onemocní, přejde do izolace sám, bez další práce týmu
    if (o && o.typ === 'karantena' && n && priznakyOd(n) !== null && priznakyOd(n) < d && d <= priznakyOd(n) + NEMOC.nakazlivaPo + 1 && d <= o.do + 1) {
      potvrd(h, id, 'dohled');
      nastavOpatreni(h, id, 'izolace', priznakyOd(n) + NEMOC.nakazlivaPo);
      zpravy.push({ typ: 'dohled', id });
    } else if (o && o.do < d) {
      c.opatreni = null;
      zpravy.push({ typ: 'konec', id });
    }
  }
  h.vi.zpravy = zpravy;
}

function nastavOpatreni(h, id, typ, doDne) {
  const o = { typ, od: h.den, do: Math.max(h.den, doDne) };
  const c = clovek(h, id);
  c.opatreni = o;
  c.historie.push({ ...o });
  h.skryte.opatreni.set(id, o);
}

const jePripad = c => c.potvrzen !== null || c.priznaky !== null;
/** Je člověk podle toho, co víme, potvrzený nebo podezřelý (má příznaky a test je nevyvrátil)? */
export function jeNemocny(c) {
  if (c.potvrzen !== null) return true;
  if (c.priznaky === null) return false;
  // negativní test podezření vyvrátí, jen když byl odebraný v době, kdy by nákazu ukázal
  return !c.testy.some(t => t.vysledek === false && t.den >= c.priznaky && t.den <= c.priznaky + NEMOC.nakazlivaPo);
}
/** Je opatření v platnosti? */
export const vOpatreni = (h, id) => { const o = zaznam(h, id).opatreni; return o && h.den <= o.do ? o.typ : null; };

/** Den prvních příznaků, nebo odhad podle dne potvrzení. */
const nastup = c => c.priznaky ?? c.potvrzen;

/** Okna z rozhovoru: kdy se nemocný mohl nakazit a odkdy mohl nakazit jiné. */
export function okna(c) {
  const n = nastup(c);
  return { zpetOd: n - NEMOC.inkubaceDo, zpetDo: n - NEMOC.inkubaceOd, dopreduOd: n - NEMOC.nakazlivaPred, dopreduDo: n + NEMOC.nakazlivaPo };
}

/** Pro setkání, o kterém víme: kteří známí nemocní na něm byli a sedí jim zpětné nebo dopředné okno. */
export function stopaSetkani(vi, s) {
  const zpet = [], dopredu = [];
  for (const id of s.znami) {
    const c = vi.lide[id];
    if (!c || !jeNemocny(c)) continue;
    const o = okna(c);
    if (s.den >= o.zpetOd && s.den <= o.zpetDo) zpet.push(id);
    if (s.den >= o.dopreduOd && s.den <= o.dopreduDo) dopredu.push(id);
  }
  return { zpet, dopredu };
}

/** Proč je člověk v ohrožení: setkání s nemocným v době nakažlivosti nebo společná událost. */
export function duvodyKontaktu(vi, id) {
  const ven = [];
  for (const s of Object.values(vi.setkani)) {
    if (s.typ === 'anonym' || !s.znami.includes(id)) continue;
    const { zpet, dopredu } = stopaSetkani(vi, s);
    const s1 = dopredu.filter(x => x !== id);
    if (s1.length) ven.push({ klic: s.klic, smer: 'dopredu', s: s1, den: s.den });
    else if (s.typ !== 'domov' && zpet.filter(x => x !== id).length >= 2) ven.push({ klic: s.klic, smer: 'zpet', s: zpet.filter(x => x !== id), den: s.den });
  }
  return ven;
}

/**
 * Smí hygiena tenhle krok udělat? Vrací null (ano), nebo větu, proč ne.
 * Meze jsou z lekce „Praktik a dětský lékař“ (modul verejne-zdravi): povinnosti má nemocný a člověk podezřelý z nákazy.
 */
export function procNe(h, tah) {
  const { typ, id } = tah;
  if (h.konec) return 'Šetření je uzavřené.';
  if (typ === 'den' || typ === 'uzavrit') return null;
  if (typ === 'udalost') return tah.klic === null || h.vi.setkani[tah.klic] ? null : 'O tomhle setkání zatím nevíte.';
  if (typ === 'zdroj') return id === null || h.vi.lide[id]?.znamy ? null : 'O tomhle člověku zatím nic nevíte.';
  if (!Object.hasOwn(CENA, typ)) return 'Neznámý krok.';
  if (typ === 'seznam') {
    const s = h.vi.setkani[tah.klic];
    if (!s) return 'O tomhle setkání zatím nevíte.';
    if (s.typ === 'anonym') return 'Seznam lidí tu nikdo nevede.';
    if (s.uplny) return 'Úplný seznam už máte.';
  } else {
    const c = h.vi.lide[id];
    if (!c?.znamy) return 'O tomhle člověku zatím nevíte, že by s ohniskem souvisel.';
    const op = vOpatreni(h, id);
    if (typ === 'telefon' && (c.volano === h.den || c.potvrzen !== null)) return c.potvrzen !== null ? 'Nákaza je potvrzená, veďte s ním rozhovor.' : 'Dnes už jste mu volali.';
    if (typ === 'rozhovor' && !jePripad(c)) return 'Rozhovor o pohybu vedete s nemocným nebo podezřelým. Tenhle člověk zatím příznaky nehlásil.';
    if (typ === 'rozhovor' && c.rozhovor !== null) return 'Rozhovor už máte.';
    if (typ === 'test' && c.potvrzen !== null) return 'Nákaza už je potvrzená.';
    if (typ === 'test' && c.testy.some(t => t.vysledek === null)) return 'Vzorek už je v laboratoři.';
    if (typ === 'izolace') {
      if (!jeNemocny(c)) return 'Do izolace patří nemocný nebo člověk s příznaky. U zdravého kontaktu jde o karanténu.';
      if (op === 'izolace') return 'V izolaci už je.';
      if (h.den > okna(c).dopreduDo) return 'Od prvních příznaků uplynulo víc než 5 dní, podle modelu už nakažlivý není.';
    }
    if (typ === 'karantena') {
      if (op) return 'Opatření už platí.';
      if (jeNemocny(c)) return 'Nemocný patří do izolace, ne do karantény.';
      if (!duvodyKontaktu(h.vi, id).length) return 'Nevíte o jeho styku s nemocným v době nakažlivosti. Karanténu bez důvodu nařídit nejde.';
    }
  }
  if (h.hodiny < CENA[typ]) return `Na dnešek už nezbývá dost hodin (potřeba ${CENA[typ]}, máte ${h.hodiny}).`;
  return null;
}

/** Zapíše setkání do toho, co hráč ví. */
function odkryj(h, s, znami, uplny, kdo) {
  const z = (h.vi.setkani[s.klic] ||= { klic: s.klic, den: s.den, id: s.id, misto: s.misto, nazev: s.nazev, typ: s.typ, znami: [], uplny: false, zminili: [] });
  for (const id of znami) { if (!z.znami.includes(id)) z.znami.push(id); clovek(h, id).znamy = true; }
  if (uplny) z.uplny = true;
  if (kdo && !z.zminili.includes(kdo)) z.zminili.push(kdo);
}

/** Koho si dotázaný ze setkání vybaví: z malého kolektivu všechny, z velké akce jen část. */
function pamatujeSi(data, h, id, s) {
  if (s.typ === 'anonym') return s.id === 'autobus' && s.lide.includes('karel') ? [id, 'karel'] : [id];
  if (s.typ !== 'akce') return s.lide;
  const ja = data.obyvatele.find(o => o.id === id);
  return s.lide.filter((x) => {
    const on = data.obyvatele.find(o => o.id === x);
    return x === id || on.domov === ja.domov || on.skupiny.some(k => ja.skupiny.includes(k)) || nahoda(h.pripad.seed, 'pamet', id, x) < 0.2;
  });
}

const RYMA_DNI = 6;

/** Provede tah. Neplatný tah hru nezmění a vrátí { chyba }. Mění h (pro neměnnost přehrajte tahy). */
export function proved(data, h, tah) {
  const chyba = procNe(h, tah);
  if (chyba) return { chyba };
  const { typ, id } = tah;
  h.tahy.push(tah);
  if (typ === 'den') { ukonciDen(data, h); return { ok: true }; }
  if (typ === 'uzavrit') { while (!h.konec) ukonciDen(data, h); return { ok: true }; }
  if (typ === 'udalost') { h.vi.udalost = tah.klic; return { ok: true }; }
  if (typ === 'zdroj') { h.vi.zdroj = id; return { ok: true }; }
  h.hodiny -= CENA[typ];
  if (typ === 'seznam') {
    const s = h.skryte.historie.get(tah.klic);
    odkryj(h, s, s.lide, true, null);
    return { ok: true };
  }
  const c = clovek(h, id);
  const n = h.skryte.nakazeni.get(id);
  if (typ === 'telefon') {
    c.volano = h.den;
    const p = n && priznakyOd(n);
    const r = h.pripad.ryma.find(x => x.id === id);
    if (n && p !== null && p <= h.den) c.priznaky = p;
    else if (r && r.den <= h.den && h.den <= r.den + RYMA_DNI) c.priznaky = r.den;
  } else if (typ === 'rozhovor') {
    c.rozhovor = h.den;
    const o = okna(c);
    for (const s of h.skryte.historie.values()) {
      if (!s.lide.includes(id) || s.den < o.zpetOd || s.den > Math.max(o.dopreduDo, o.zpetDo)) continue;
      if (s.typ === 'domov' && s.lide.length < 2) continue;
      if (s.id === 'knihovna') continue;
      odkryj(h, s, pamatujeSi(data, h, id, s), s.typ !== 'akce' && s.typ !== 'anonym', id);
    }
  } else if (typ === 'test') c.testy.push({ den: h.den, vysledek: null });
  else if (typ === 'izolace' || typ === 'karantena') {
    h.skryte.oduvodneno ||= [];
    h.skryte.oduvodneno.push({ id, ano: bylVOhrozeni(h, id) });
    nastavOpatreni(h, id, typ, typ === 'izolace' ? okna(c).dopreduDo : h.den + NEMOC.karantena - 1);
  }
  return { ok: true };
}

/** Skutečnost: byl člověk nakažený, nebo se v posledních pěti dnech s nakažlivým opravdu potkal? */
function bylVOhrozeni(h, id) {
  if (h.skryte.nakazeni.has(id)) return true;
  for (const s of h.skryte.historie.values()) {
    if (s.typ === 'anonym' || !s.lide.includes(id) || s.den < h.den - NEMOC.karantena - 1) continue;
    if (s.lide.some(x => x !== id && h.skryte.nakazeni.has(x) && nakazlivost(h.skryte.nakazeni.get(x), s.den) > 0)) return true;
  }
  // stejné domácnosti hrozí nákaza i dnes
  return false;
}

function ukonciDen(data, h) {
  probehniDen(data, h.pripad, h.skryte, h.den);
  h.den += 1;
  h.hodiny = h.pripad.u.hodiny;
  rano(data, h);
  if (h.den >= h.pripad.start + DNI_HRY) { h.konec = true; h.hodiny = 0; }
}

/** Celá hra ze zápisu tahů; neplatné tahy se přeskočí. */
export function prehraj(data, { seed, uroven, tahy = [] }) {
  const h = novaHra(data, novyPripad(data, seed, uroven));
  for (const t of tahy) proved(data, h, t);
  return h;
}

// ---------- bodování ----------

/** Body za hru; volá se po jejím konci (dřív dává průběžný odhad). */
export function obodovat(h) {
  const { nakazeni } = h.skryte;
  const { start, konec } = h.pripad.bezZasahu;
  const odvratitelne = Math.max(1, konec - start);
  const odvraceno = Math.max(0, konec - nakazeni.size);
  const podil = h.konec ? odvraceno / odvratitelne : 0;
  let nalezeno = 0;
  const vsichni = [...nakazeni.values()];
  for (const n of vsichni) {
    const c = h.vi.lide[n.id];
    if (!c) continue;
    // plný bod za člověka, ke kterému se tým dostal vlastní prací, půl za pouhé hlášení
    if (c.historie.length || c.zpusob === 'test' || c.rozhovor !== null || c.volano !== null) nalezeno += 1;
    else if (c.potvrzen !== null) nalezeno += 0.5;
  }
  const op = h.skryte.oduvodneno || [];
  const prim = op.length ? op.filter(x => x.ano).length / op.length : 0;
  const casti = {
    prenosy: VAHY.prenosy * Math.min(1, podil / PLNY_PODIL),
    dohledani: VAHY.dohledani * Math.min(1, nalezeno / vsichni.length / 0.9),
    udalost: h.vi.udalost === h.pripad.udalost ? VAHY.udalost : 0,
    zdroj: h.vi.zdroj === h.pripad.zdroj ? VAHY.zdroj : 0,
    primerenost: VAHY.primerenost * Math.min(1, prim / 0.95) * Math.min(1, op.length / 5),
  };
  for (const k of Object.keys(casti)) casti[k] = Math.round(casti[k]);
  return {
    ...casti, celkem: Object.values(casti).reduce((a, b) => a + b, 0),
    fakta: { nakazenych: vsichni.length, bezZasahu: konec, naZacatku: start, odvraceno, opatreni: op.length, zbytecna: op.filter(x => !x.ano).length },
  };
}

/** Slovní hodnocení podle bodů. */
export function hodnoceni(body) {
  if (body >= 90) return 'Ohnisko pod kontrolou';
  if (body >= 70) return 'Dobrá práce v terénu';
  if (body >= 45) return 'Nákaza byla o krok napřed';
  return 'Ohnisko si dělalo, co chtělo';
}

// ---------- vzorový řešitel ----------

/** Odhad rizika člověka z toho, co hráč ví. */
function riziko(vi, id, den) {
  let zdravo = 1;
  const typP = { domov: 0.24, skola: 0.12, prace: 0.11, konicek: 0.16, akce: 0.08 };
  for (const s of Object.values(vi.setkani)) {
    if (s.typ === 'anonym' || !s.znami.includes(id) || s.den < den - NEMOC.karantena - 1) continue;
    const { zpet, dopredu } = stopaSetkani(vi, s);
    for (const x of dopredu) if (x !== id) zdravo *= 1 - typP[s.typ];
    if (s.typ === 'akce' && zpet.filter(x => x !== id).length >= 2) zdravo *= 0.55;
  }
  return 1 - zdravo;
}

/** Která známá událost nejlíp vysvětluje nemocné: nejvíc lidí, kterým sedí zpětné okno. */
export function nejlepsiUdalost(vi) {
  let nej = null;
  for (const s of Object.values(vi.setkani)) {
    if (s.typ === 'domov' || s.typ === 'anonym') continue;
    const n = stopaSetkani(vi, s).zpet.length + (s.typ === 'akce' ? 0.5 : 0);
    if (n >= 2 && (!nej || n > nej.n)) nej = { klic: s.klic, n };
  }
  return nej;
}

/** Známá setkání seřazená podle toho, kolika nemocným sedí zpětné okno. */
export function spolecneUdalosti(vi) {
  return Object.values(vi.setkani).filter(s => s.typ !== 'domov' && s.typ !== 'anonym')
    .map(s => ({ klic: s.klic, misto: s.misto, den: s.den, zpet: stopaSetkani(vi, s).zpet.length, akce: s.typ === 'akce' }))
    .sort((a, b) => b.zpet - a.zpet || Number(b.akce) - Number(a.akce) || b.den - a.den);
}

/** Klíč setkání „den|id“ zpátky na akci případu. */
export const rozlozKlic = (klic, pripad) => pripad.akce.find(a => `${a.den}|${a.id}` === klic);

/** Kdo mohl nákazu na akci přinést: nejdřívější příznaky mezi účastníky, nejpozději den po akci. */
export function nejlepsiZdroj(vi) {
  const s = vi.udalost && vi.setkani[vi.udalost];
  if (!s) return null;
  let nej = null;
  for (const id of s.znami) {
    const c = vi.lide[id];
    if (!c || !jeNemocny(c) || c.priznaky === null || c.priznaky > s.den + 1) continue;
    if (!nej || c.priznaky < nej.p) nej = { id, p: c.priznaky };
  }
  return nej ? nej.id : null;
}

/**
 * Další tah vzorového řešitele. Čte jen `h.vi`, den a hodiny, tedy totéž co hráč.
 * `styl` mění pořadí priorit; vzoroveReseni vyzkouší několik stylů a vezme nejlepší.
 */
export function dalsiTah(h, styl = {}) {
  const { prahKarantena = 0.1, volatDriv = false, testovat = true, rozhovoryDriv = true } = styl;
  const { vi, den } = h;
  const smi = t => procNe(h, t) === null;
  const u = nejlepsiUdalost(vi);
  if (u && vi.udalost !== u.klic && (!vi.udalost || stopaSetkani(vi, vi.setkani[vi.udalost]).zpet.length < Math.floor(u.n))) return { typ: 'udalost', klic: u.klic, proc: 'Této události sedí zpětné okno nejvíc nemocným.' };
  const z = nejlepsiZdroj(vi);
  if (z && vi.zdroj !== z) return { typ: 'zdroj', id: z, proc: 'Z účastníků měl příznaky nejdřív.' };
  const lide = Object.entries(vi.lide).filter(([, c]) => c.znamy);
  const nemocni = lide.filter(([, c]) => jeNemocny(c)).sort((a, b) => nastup(b[1]) - nastup(a[1]));
  for (const [id] of nemocni) { const t = { typ: 'izolace', id }; if (smi(t)) return { ...t, proc: 'Je nemocný a ještě může nakazit další.' }; }
  const rozhovory = nemocni.filter(([, c]) => c.rozhovor === null && (!u || den - nastup(c) <= 4)).map(([id]) => ({ typ: 'rozhovor', id, proc: 'Rozhovor ukáže, kde se nakazil a koho mohl nakazit.' }));
  const seznam = u && vi.setkani[u.klic].typ === 'akce' && !vi.setkani[u.klic].uplny ? { typ: 'seznam', klic: u.klic, proc: 'Víc nemocných má společnou událost, seznam odkryje další účastníky.' } : null;
  if (!u || rozhovoryDriv) for (const t of rozhovory.slice(0, u ? 2 : 9)) if (smi(t)) return t;
  if (seznam && smi(seznam)) return seznam;
  const kontakty = lide.filter(([id, c]) => !jeNemocny(c) && !vOpatreni(h, id)).map(([id]) => ({ id, r: riziko(vi, id, den) })).sort((a, b) => b.r - a.r || (a.id < b.id ? -1 : 1));
  const volani = () => {
    for (const { id, r } of kontakty) if (r > 0.02 && vi.lide[id].volano === null && smi({ typ: 'telefon', id })) return { typ: 'telefon', id, proc: 'Telefonát ukáže, jestli už má příznaky.' };
    return null;
  };
  // zdroj: účastníci akce, kterým jsme ještě nevolali
  const hledejZdroj = () => {
    if (vi.zdroj || !vi.udalost || !vi.setkani[vi.udalost]?.uplny) return null;
    for (const id of vi.setkani[vi.udalost].znami) if (vi.lide[id].volano === null && smi({ typ: 'telefon', id })) return { typ: 'telefon', id, proc: 'Zpětně: kdo z účastníků byl nemocný už před akcí?' };
    return null;
  };
  if (volatDriv) { const t = hledejZdroj(); if (t) return t; }
  for (const { id, r } of kontakty) if (r >= prahKarantena && smi({ typ: 'karantena', id })) return { typ: 'karantena', id, proc: 'Byl v rizikovém styku s nemocným, doma už nikoho dalšího nepotká.' };
  for (const t of rozhovory) if (smi(t)) return t;
  { const t = hledejZdroj(); if (t) return t; }
  // test lidí v karanténě, kteří mají doma další
  if (testovat) {
    for (const [id, c] of lide) {
      if (c.potvrzen !== null || c.testy.some(t => t.den >= den - 1)) continue;
      const podezrely = jeNemocny(c);
      const r = riziko(vi, id, den);
      const posledni = Math.max(-9, ...duvodyKontaktu(vi, id).map(x => x.den));
      if ((podezrely || (r > 0.2 && den - posledni >= 2)) && smi({ typ: 'test', id })) return { typ: 'test', id, proc: 'Test rozhodne, jestli hlídat i jeho kontakty.' };
    }
  }
  return volani();
}

const STYLY = [{}, { volatDriv: true }, { prahKarantena: 0.05 }, { prahKarantena: 0.17, volatDriv: true }, { rozhovoryDriv: false }, { rozhovoryDriv: false, volatDriv: true }];

/** Odehraje případ vzorovým řešitelem; vrátí nejlepší z několika stylů. */
export function vzoroveReseni(data, pripad, styly = STYLY) {
  let nej = null;
  for (const styl of styly) {
    const h = novaHra(data, pripad);
    let pojistka = 0;
    while (!h.konec && pojistka++ < 400) {
      const t = dalsiTah(h, styl) || { typ: 'den' };
      if (proved(data, h, t).chyba) proved(data, h, { typ: 'den' });
    }
    const body = obodovat(h);
    if (!nej || body.celkem > nej.body.celkem) nej = { body, tahy: h.tahy, nakazenych: h.skryte.nakazeni.size };
    if (nej.body.celkem >= 97) break;
  }
  return nej;
}

/** Všechny kroky, které jsou teď dovolené (pro náhodnou hru a testy). */
export function dovoleneTahy(h) {
  const ven = [];
  const zkus = (t) => { if (procNe(h, t) === null) ven.push(t); };
  for (const [id, c] of Object.entries(h.vi.lide)) {
    if (!c.znamy) continue;
    for (const typ of ['telefon', 'rozhovor', 'test', 'karantena', 'izolace']) zkus({ typ, id });
    zkus({ typ: 'zdroj', id });
  }
  for (const klic of Object.keys(h.vi.setkani)) { zkus({ typ: 'seznam', klic }); zkus({ typ: 'udalost', klic }); }
  return ven;
}

/** Náhodná hra: každý den utrácí hodiny za náhodné dovolené kroky. */
export function nahodnaHra(data, pripad, klic = 0) {
  const h = novaHra(data, pripad);
  let i = 0;
  while (!h.konec && i < 600) {
    const t = dovoleneTahy(h).filter(x => CENA[x.typ] || nahoda(klic, 'volba', i, x.typ) < 0.1);
    i += 1;
    if (h.hodiny < 1 || !t.length) { proved(data, h, { typ: 'den' }); continue; }
    proved(data, h, t[Math.floor(nahoda(klic, 'tah', i) * t.length)]);
  }
  return { body: obodovat(h), nakazenych: h.skryte.nakazeni.size };
}

// ---------- závěr ----------

/** Epidemická křivka podle dne prvních příznaků: skutečnost, co víme, a jak by to šlo bez zásahu. */
export function krivka(data, h) {
  const bez = prubehBezZasahu(data, h.pripad).nakazeni;
  const od = -1, po = h.pripad.start + DNI_HRY;
  const dny = [];
  for (let d = od; d <= po; d++) dny.push({ den: d, skutecne: 0, znami: 0, bez: 0, hlaseno: 0 });
  const na = d => dny[Math.min(dny.length - 1, Math.max(0, d - od))];
  for (const n of h.skryte.nakazeni.values()) {
    na(stred(n)).skutecne += 1;
    const c = h.vi.lide[n.id];
    if (c && c.potvrzen !== null) na(c.potvrzen).hlaseno += 1;
  }
  for (const n of bez.values()) na(stred(n)).bez += 1;
  for (const c of Object.values(h.vi.lide)) if (jeNemocny(c) && c.priznaky !== null) na(c.priznaky).znami += 1;
  return dny;
}

/** Křivka jen z toho, co hráč ví (nástěnka během hry). */
export function krivkaZnama(h) {
  const dny = [];
  for (let d = -1; d <= h.den; d++) dny.push({ den: d, znami: 0 });
  for (const c of Object.values(h.vi.lide)) if (jeNemocny(c)) { const d = nastup(c); if (dny[d + 1]) dny[d + 1].znami += 1; }
  return dny;
}

/** Strom skutečných přenosů: kořen a děti seřazené podle dne nákazy. */
export function stromPrenosu(h) {
  const uzly = new Map([...h.skryte.nakazeni.values()].map(n => [n.id, { id: n.id, den: n.den, misto: n.misto, naAkci: n.setkani === h.pripad.udalost, deti: [] }]));
  for (const n of h.skryte.nakazeni.values()) if (n.od) uzly.get(n.od).deti.push(uzly.get(n.id));
  for (const u of uzly.values()) u.deti.sort((a, b) => a.den - b.den);
  return uzly.get(h.pripad.zdroj);
}

/** Kontrola tvaru dat (data/kurz-trasovani.json); vrací pole chyb. */
export function validujTrasovani(data) {
  const chyby = [];
  const mista = new Map((data?.mista || []).map(m => [m.id, m]));
  if (!data?.smyslene) chyby.push('data musí být označená jako smyšlená');
  if (mista.size !== (data?.mista || []).length) chyby.push('id místa se opakuje');
  const lide = new Set(), jmena = new Set();
  const skupiny = new Set((data?.skupiny || []).map(s => s.id));
  for (const o of data?.obyvatele || []) {
    if (lide.has(o.id) || jmena.has(o.jmeno)) chyby.push(`${o.id}: obyvatel se opakuje`);
    lide.add(o.id); jmena.add(o.jmeno);
    if (!mista.has(o.domov.split(':')[0])) chyby.push(`${o.id}: neznámý domov ${o.domov}`);
    for (const s of o.skupiny) if (!skupiny.has(s)) chyby.push(`${o.id}: neznámá skupina ${s}`);
    if (!o.rec || !o.cinnost || !o.vzhled) chyby.push(`${o.id}: chybí řeč, činnost nebo vzhled`);
  }
  if (lide.size < 25 || lide.size > 45) chyby.push(`obyvatel má být 25 až 45, je ${lide.size}`);
  for (const s of [...(data?.skupiny || []), ...(data?.akce || [])]) if (!mista.has(s.misto)) chyby.push(`${s.id}: neznámé místo ${s.misto}`);
  const m = [...mista.values()];
  m.forEach((a, i) => m.slice(i + 1).forEach((b) => {
    const w = ((a.sirka || 1) + (b.sirka || 1)) * 1.15;
    if (Math.abs(a.pozice[0] - b.pozice[0]) < w - 0.01 && Math.abs(a.pozice[1] - b.pozice[1]) < 2.4) chyby.push(`místa ${a.id} a ${b.id} se překrývají`);
  }));
  return chyby;
}
