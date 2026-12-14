// Události pro titulní stranu Zdravotnictví dnes (hlasy.html).
//
// Jednotkou titulní strany není titulek, ale událost: titulky různých zdrojů o téže věci.
// Důležitost se čte hlavně z toho, kolik různých zdrojů o události píše; slova v titulku
// jen dolaďují. Všechno se počítá v prohlížeči z polí, která už v data/hlasy-debaty.json
// jsou (titulek, zdroj, kdy, tagy, osoby) — bez jazykového modelu a bez nového pole v datech.
// Metodika: docs/metodika-barometr.md § 8.15.
//
// Čisté funkce bez DOM; testy tests/hlasy-udalosti.test.js.

import { bezDiakritiky } from './hlasy-tagy.js';

// Slova, která o události nic neříkají (bez diakritiky). Kmen = prvních pět písmen.
const STOP = new Set(('ktery ktera ktere kterou kteri jeho jejich jsou jsme bude budou bylo byla byli jako nebo take taky '
  + 'jeste podle kvuli mezi proti proto protoze pokud kdyz tedy vsak pouze ktereho nove novy nova novou dalsi prvni '
  + 'letos loni roku roce rokem rok lety letech cesko ceska ceske cesku ceskem cesky lide lidi lidem hned neco nikdo nesmi musi muze mohou '
  + 'chce chteji rekl rekla uvedl uvedla tvrdi rika podivejte video foto rozhovor komentar glosa nazor anketa online zive '
  + 'pres vice mene nejvice stale znovu opet vubec uplne velmi kazdy kazda vsichni vsech sveho svou svuj svym tisic '
  + 'milionu miliard korun procent').split(' '));

/** Zdroje, které samy rozhodují nebo vyjednávají: jejich sdělení je primární zdroj události. */
export const INSTITUCE = new Set(['mz', 'sukl', 'vzp', 'zpmv', 'zp-skoda', 'szp', 'kancelar-zp', 'clk', 'clnk', 'spl', 'lok-scl', 'nrr']);

// Kdo jedná. „vlad“ jen ve tvarech slova vláda/vládní — „vládce Nikaraguy“ sem nepatří.
const AKTER = /(^|[^a-z])(ministr|ministerstv|vlad(a|y|e|u|ou|ni|nim|niho|nich)?(?![a-z])|premier|snemovn|senat(?![a-z])|senatu|poslan|pojistovn|sukl(?![a-z])|vzp(?![a-z])|hygienic|statni(ho)? ustav)/;
const ROZHODNUTI = /(^|[^a-z])(zakon|novel|vyhlask|schval|rozhod|zrus|rusit|rusen|zakaz|navrh|uhrad|rozpoc|pojistn|reform|dohodovaci|regul|narizeni)/;
const KRIZE = /(^|[^a-z])(vypad|kyber|odstav|nefunk|stavk|epidemi|nedostat|stazen|stahuj|havari|kolaps|uzavr|zavir|utok)/;
const KOMENTAR = /(^|[^a-z])(komentar|glosa|nazor)/;

/** Významová slova titulku jako kmeny (prvních pět písmen, bez diakritiky, bez čísel a stop slov). */
export function kmeny(titulek) {
  const out = new Set();
  for (const w of bezDiakritiky(titulek).split(/[^a-z0-9]+/)) {
    if (w.length < 4 || /^\d+$/.test(w) || STOP.has(w)) continue;
    const k = w.slice(0, 5);
    if (!STOP.has(k)) out.add(k);
  }
  return out;
}

const den = iso => Date.parse(`${iso}T00:00:00Z`) / 864e5;
const druhTagu = (slovnik, id) => slovnik?.byId?.get(id)?.druh;

/**
 * Spojí titulky do událostí. Dva titulky patří k sobě, když je dělí nejvýš `okno` dní a sdílejí
 * aspoň tři významová slova, nebo dvě slova a k tomu tag kauzy či instituce, nebo jmenují stejnou
 * osobu ze seznamu a mají společná aspoň dvě významová slova. Slova, která se v balíku
 * opakují příliš často (přes 3 % titulků, nejméně osmkrát), se nepočítají: „nemocnice“ dvě
 * zprávy nespojuje. Spojování je tranzitivní (A–B a B–C dají jednu událost).
 */
export function seskup(polozky, slovnik, { okno = 2 } = {}) {
  const P = (polozky ?? []).map(p => ({
    p,
    k: kmeny(p.titulek),
    spec: new Set((p.tagy ?? []).filter(id => ['kauza', 'instituce'].includes(druhTagu(slovnik, id)))),
    d: den(p.kdy),
    osoby: new Set(p.osoby ?? []),
  }));
  const df = new Map();
  for (const x of P) for (const k of x.k) df.set(k, (df.get(k) ?? 0) + 1);
  const caste = Math.max(8, Math.round(P.length * 0.03));
  for (const x of P) x.k = new Set([...x.k].filter(k => df.get(k) <= caste));

  const rodic = P.map((_, i) => i);
  const najdi = i => (rodic[i] === i ? i : (rodic[i] = najdi(rodic[i])));
  const spolecnych = (a, b) => { let n = 0; for (const k of a.k) if (b.k.has(k)) n++; return n; };
  for (let i = 0; i < P.length; i++) {
    for (let j = i + 1; j < P.length; j++) {
      if (Math.abs(P[i].d - P[j].d) > okno) continue;
      const s = spolecnych(P[i], P[j]);
      const tag = [...P[i].spec].some(t => P[j].spec.has(t));
      const osoba = [...P[i].osoby].some(o => P[j].osoby.has(o));
      if (s >= 3 || (s >= 2 && tag) || (s >= 2 && osoba)) rodic[najdi(i)] = najdi(j);
    }
  }
  const skupiny = new Map();
  P.forEach((x, i) => { const r = najdi(i); if (!skupiny.has(r)) skupiny.set(r, []); skupiny.get(r).push(x); });

  return [...skupiny.values()].map(clenove => {
    // Titulek události: ten, který má s ostatními nejvíc společného; souhrny dne („A | B | C“) až nakonec.
    const stred = x => clenove.reduce((n, y) => n + (y !== x && spolecnych(x, y) >= 2 ? 1 : 0), 0);
    const serazene = [...clenove].sort((a, b) =>
      (a.p.titulek.includes(' | ') ? 1 : 0) - (b.p.titulek.includes(' | ') ? 1 : 0)
      || stred(b) - stred(a) || b.p.kdy.localeCompare(a.p.kdy) || a.p.url.localeCompare(b.p.url));
    const cl = serazene.map(x => x.p);
    return {
      hlavni: cl[0],
      clenove: cl,
      zdroje: new Set(cl.map(p => p.zdroj)).size,
      kdy: cl.reduce((m, p) => (p.kdy > m ? p.kdy : m), cl[0].kdy),
    };
  });
}

/**
 * Skóre události a jeho zdůvodnění.
 *   pokrytí      +2 za každý další zdroj (nejvýš +8)
 *   kdo jedná    +2 ministerstvo, vláda, Sněmovna, pojišťovna, SÚKL nebo jmenovaná osoba ze seznamu
 *   co se děje   +2 rozhodnutí nebo zákon; +2 výpadek nebo krize (obojí dohromady nejvýš +3)
 *   návaznost    +1 patří ke sledované kauze
 *   prvotní zdroj +1 píše o tom víc zdrojů a jedním z nich je instituce, která o věci sama rozhoduje
 *   komentář     −1 když jde jen o komentáře
 * Brána: událost musí mít aspoň jeden věcný tag (jiný než záložní „různé“) a nesmí být úřední rutina.
 */
export function ohodnot(u, slovnik) {
  const texty = u.clenove.map(p => bezDiakritiky(p.titulek));
  const tagy = new Set(u.clenove.flatMap(p => p.tagy ?? []));
  const ruzne = slovnik?.zalozni?.ostatni;
  const vecne = [...tagy].some(id => id !== ruzne && !['rutina', 'forma'].includes(druhTagu(slovnik, id)));
  const rutina = [...tagy].some(id => druhTagu(slovnik, id) === 'rutina');
  if (!vecne || rutina) return { skore: 0, duvody: [] };

  const duvody = [];
  let skore = 0;
  if (u.zdroje > 1) { skore += 2 * Math.min(u.zdroje - 1, 4); duvody.push(`${u.zdroje} ${u.zdroje < 5 ? 'zdroje' : 'zdrojů'}`); }
  const rozh = texty.some(t => ROZHODNUTI.test(t));
  const krize = texty.some(t => KRIZE.test(t));
  if (rozh && krize) skore += 3; else if (rozh || krize) skore += 2;
  if (krize) duvody.push('výpadek nebo krize');
  if (rozh) duvody.push('rozhodnutí nebo zákon');
  if (texty.some(t => AKTER.test(t)) || u.clenove.some(p => p.osoby?.length)) { skore += 2; duvody.push('jedná stát nebo pojišťovna'); }
  if ([...tagy].some(id => druhTagu(slovnik, id) === 'kauza')) { skore += 1; duvody.push('sledovaná kauza'); }
  if (u.zdroje > 1 && u.clenove.some(p => INSTITUCE.has(p.zdroj))) { skore += 1; duvody.push('prvotní zdroj'); }
  const jenKomentare = u.clenove.every(p => KOMENTAR.test(bezDiakritiky(p.titulek)) || /nazory|komentare|blogy/.test(p.zdroj ?? '') || (p.tagy ?? []).includes('komentar'));
  if (jenKomentare && skore > 0) { skore -= 1; duvody.push('komentář'); }
  return { skore: Math.max(0, skore), duvody };
}

/** Nejnižší skóre, se kterým událost smí na titulní stranu: jeden zdroj potřebuje aspoň dva signály. */
export const MIN_SKORE = 3;

/** Události z balíku titulků, ohodnocené a seřazené: skóre, pak víc zdrojů, pak novější. */
export function udalosti(polozky, slovnik, opts) {
  return seskup(polozky, slovnik, opts)
    .map(u => ({ ...u, ...ohodnot(u, slovnik) }))
    .sort((a, b) => b.skore - a.skore || b.zdroje - a.zdroje || b.kdy.localeCompare(a.kdy) || b.clenove.length - a.clenove.length || a.hlavni.url.localeCompare(b.hlavni.url));
}
