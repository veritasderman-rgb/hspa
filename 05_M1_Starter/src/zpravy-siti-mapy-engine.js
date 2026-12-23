// Mapy sítě pojišťoven: čisté výpočty nad data/pojistovny-zpravy-siti.json (bez DOM, testované).
//
// Co se smí a nesmí (docs/decisions-log.md 30. 11. a 23. 12. 2026):
//  - Pojištěnci se mezi pojišťovnami SČÍTAJÍ (každý člověk má jednu), pracoviště ani úvazky ne.
//  - Zájem o smlouvu se mezi pojišťovnami neporovnává jako míra; porovnává se území s územím.
//  - Poměr vlastní sítě a vlastních pojištěnců se používá jen uvnitř jedné pojišťovny jako pořadí území
//    (souvislostSeSiti), nikdy k porovnání pojišťoven ani jako kapacita péče.

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const ZAKLAD = { orp: '014', okres: '103', kraj: '104' }; // obory, kde VZP uvádí všechny pojištěnce, ne jen skupinu
const median = (a) => { const s = [...a].sort((x, y) => x - y); const i = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2) : null; };

export const oborById = (d, id) => d.obory.find((o) => o.id === id) || d.obory[0];

/** Pojištěnci po území a pojišťovně: { orp|okres|kraj: Map(území → { zp: {kód: počet}, celkem }) }. */
export function pojistenci(d) {
  const out = {};
  for (const [uroven, id] of Object.entries(ZAKLAD)) {
    out[uroven] = new Map(oborById(d, id).uzemi.map((r) => {
      const zp = Object.fromEntries(d.zp_s_daty.map((k) => [k, r[k]?.[2] || 0]));
      return [r.u, { zp, celkem: Object.values(zp).reduce((s, x) => s + x, 0), k: r.k || r.u }];
    }));
  }
  return out;
}

/**
 * Podíl lidí, jejichž pojišťovna v území hlásí zájem o novou smlouvu v oboru.
 * `neuvadi` = pojišťovny, které obor slučují s jiným; jejich pojištěnci zůstávají ve jmenovateli.
 */
export function podilHledajicich(d, oborId, poj = pojistenci(d)) {
  const o = oborById(d, oborId);
  let lidi = 0; let vsichni = 0;
  const uzemi = o.uzemi.map((r) => {
    const p = poj[o.uroven].get(r.u);
    const kdo = d.zp_s_daty.filter((k) => r[k]?.[3] === 1);
    const s = kdo.reduce((a, k) => a + p.zp[k], 0);
    lidi += s; vsichni += p.celkem;
    return { u: r.u, k: r.k || r.u, v: p.celkem ? (s / p.celkem) * 100 : null, lidi: s, celkem: p.celkem, kdo };
  });
  return { obor: o, uzemi, cr: (lidi / vsichni) * 100, lidi, neuvadi: d.zp_s_daty.filter((k) => !o.zajem_zp.includes(k)) };
}

/** U kolika oborů pojišťovna označila všechna území, žádné, nebo jen některá. */
export function plosnost(d) {
  return Object.fromEntries(d.zp_s_daty.map((k) => {
    const c = { vse: 0, nic: 0, rozlisuje: 0, celkem: 0 };
    for (const o of d.obory) {
      if (!o.zajem_zp.includes(k)) continue;
      const n = o.uzemi.filter((r) => r[k]?.[3] === 1).length;
      c.celkem += 1;
      c[n === 0 ? 'nic' : n === o.uzemi.length ? 'vse' : 'rozlisuje'] += 1;
    }
    return [k, c];
  }));
}

/** Podíl území se zájmem u každé pojišťovny v jednom oboru. */
const sazby = (o) => o.zajem_zp.map((k) => o.uzemi.filter((r) => r[k]?.[3] === 1).length / o.uzemi.length);

/** Rozdělení součtu nezávislých hlasů s danými pravděpodobnostmi. */
export function rozdeleniHlasu(p) {
  return p.reduce((dist, q) => Array.from({ length: dist.length + 1 }, (_, i) => (dist[i] || 0) * (1 - q) + (i ? dist[i - 1] * q : 0)), [1]);
}

/**
 * Shoda pojišťoven proti náhodě. Kdyby každá pojišťovna rozmístila stejný počet značek v oboru náhodně,
 * vyšlo by `ocekavano[i]` dvojic obor × území s i hlasy; `skutecne[i]` je, kolik jich je.
 */
export function shodaProtiNahode(d) {
  const skutecne = Array(8).fill(0); const ocekavano = Array(8).fill(0);
  for (const o of d.obory) {
    rozdeleniHlasu(sazby(o)).forEach((x, i) => { ocekavano[i] += x * o.uzemi.length; });
    for (const r of o.uzemi) skutecne[r.z] += 1;
  }
  return { skutecne, ocekavano };
}

/**
 * Přebytek hlasů: o kolik víc (míň) hlasů území dostalo, než by odpovídalo zvyku pojišťoven v oborech
 * dané úrovně. Kdo označí všechno nebo nic, území od sebe neodliší a do výsledku nepřispěje.
 */
export function prebytekHlasu(d, uroven = 'okres') {
  const m = new Map(); let oboru = 0;
  for (const o of d.obory.filter((x) => x.uroven === uroven)) {
    oboru += 1;
    const e = sazby(o).reduce((s, x) => s + x, 0);
    for (const r of o.uzemi) { const c = m.get(r.u) || { u: r.u, k: r.k || r.u, v: 0, hlasu: 0 }; c.v += r.z - e; c.hlasu += r.z; m.set(r.u, c); }
  }
  return { oboru, uzemi: [...m.values()].map((x) => ({ ...x, v: Math.round(x.v * 10) / 10 })) };
}

const poradi = (v) => {
  const ix = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]);
  const r = Array(v.length);
  for (let i = 0; i < ix.length;) { let j = i; while (j + 1 < ix.length && ix[j + 1][0] === ix[i][0]) j += 1; for (let q = i; q <= j; q += 1) r[ix[q][1]] = (i + j) / 2; i = j + 1; }
  return r;
};
/** Spearmanova korelace; null, když jedna z řad nemá rozptyl. */
export function spearman(a, b) {
  const [x, y] = [poradi(a), poradi(b)];
  const m = (x.length - 1) / 2;
  let xy = 0; let xx = 0; let yy = 0;
  x.forEach((v, i) => { xy += (v - m) * (y[i] - m); xx += (v - m) ** 2; yy += (y[i] - m) ** 2; });
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}

/**
 * Hledá pojišťovna víc tam, kde má řidší síť? Medián korelací přes obory po ORP a okresech, ve kterých
 * území rozlišuje. `vlastni` = pracoviště na její vlastní pojištěnce, `obyvatele` = pracoviště na všechny
 * pojištěnce v území. Kladné = ano, kolem nuly = z její sítě to nevyplývá.
 */
export function souvislostSeSiti(d, poj = pojistenci(d), minPoj = 100, minOboru = 5) {
  return d.zp_s_daty.map((k) => {
    const v = { vlastni: [], obyvatele: [] };
    for (const o of d.obory) {
      if (o.uroven === 'kraj' || !o.zajem_zp.includes(k)) continue;
      const r = o.uzemi.filter((x) => isNum(x[k]?.[3]) && x[k][2] >= minPoj);
      if (r.length < 30) continue;
      const z = r.map((x) => x[k][3]);
      const c = [r.map((x) => x[k][0] / x[k][2]), r.map((x) => x[k][0] / poj[o.uroven].get(x.u).celkem)].map((h) => spearman(h, z));
      if (c[0] != null && c[1] != null) { v.vlastni.push(-c[0]); v.obyvatele.push(-c[1]); }
    }
    const oboru = v.vlastni.length;
    const m = (a) => (oboru >= minOboru ? Math.round(median(a) * 100) / 100 : null);
    return { kod: k, vlastni: m(v.vlastni), obyvatele: m(v.obyvatele), oboru };
  });
}

/** „1“ → {n:1}, „2 a více“ → {n:2, aspon:true}. */
export function potrebaCislo(t) {
  const m = /^(\d+(?:[.,]\d+)?)(\s+a\s+více)?$/.exec(String(t ?? '').trim());
  return m ? { n: Number(m[1].replace(',', '.')), aspon: Boolean(m[2]) } : null;
}

/** Úvazky, které podle zprávy chybějí VZP (jediná je vyčísluje). */
export function potrebaVzp(d, oborId) {
  const o = oborById(d, oborId);
  const uzemi = o.uzemi.map((r) => { const p = potrebaCislo(r['111']?.[4]); return { u: r.u, k: r.k || r.u, v: p ? p.n : 0, aspon: Boolean(p?.aspon) }; });
  return { obor: o, uzemi, celkem: uzemi.reduce((s, x) => s + x.v, 0) };
}
export const potrebaVzpCelkem = (d) => d.obory.map((o) => ({ id: o.id, nazev: o.nazev, v: potrebaVzp(d, o.id).celkem })).sort((a, b) => b.v - a.v);

/**
 * Nuly: jediné číslo o síti, které znamená totéž v každé jednotce (IČO, IČZ i IČP).
 * `nikdo` = dvojice obor × území, kde nemá smlouvu žádná pojišťovna; `zp[k]` = okres → v kolika okresních
 * oborech tam pojišťovna nemá nikoho, i když jiná ano.
 */
export function nuly(d) {
  const nikdo = []; const zp = Object.fromEntries(d.zp_s_daty.map((k) => [k, new Map()]));
  for (const o of d.obory) {
    for (const r of o.uzemi) {
      const v = o.uzemi_zp.filter((k) => r[k]).map((k) => [k, r[k][0]]);
      if (v.every(([, p]) => p === 0)) nikdo.push({ id: o.id, obor: o.nazev, uroven: o.uroven, u: r.u, z: r.z });
      else if (o.uroven === 'okres') for (const [k, p] of v) if (p === 0) zp[k].set(r.u, [...(zp[k].get(r.u) || []), o.nazev]);
    }
  }
  return { nikdo, zp };
}

/** Meziroční změna v území; `co` 0 = pracoviště, 1 = úvazky. Jen pojišťovny, které loňský stav uvádějí. */
export function zmena(d, mapy, oborId, zp, co = 1) {
  const o = oborById(d, oborId);
  const l = mapy.loni?.[o.id]?.[zp];
  if (!l) return null;
  const uzemi = o.uzemi.map((r) => { const [a, b] = [l[r.u]?.[co], r[zp]?.[co]]; return { u: r.u, k: r.k || r.u, v: isNum(a) && isNum(b) ? Math.round((b - a) * 100) / 100 : null, predtim: a, nyni: b }; });
  return { obor: o, uzemi, celkem: Math.round(uzemi.reduce((s, x) => s + (x.v || 0), 0) * 10) / 10 };
}

/** Průměrný věk nositelů výkonu a jeho souvislost s počtem pojišťoven, které v území hledají. */
export function vek(d, mapy, oborId) {
  const o = oborById(d, oborId);
  const m = mapy.vek?.obory?.[o.id];
  if (!m) return null;
  const uzemi = o.uzemi.map((r) => ({ u: r.u, k: r.k || r.u, v: m.uzemi[r.u]?.[0] ?? null, osob: m.uzemi[r.u]?.[1] ?? null, z: r.z }));
  const s = uzemi.filter((x) => x.v != null);
  const serazene = [...s].sort((a, b) => b.v - a.v);
  const ctvrt = Math.floor(s.length / 4);
  const prumer = (p) => p.reduce((a, x) => a + x.z, 0) / p.length;
  return {
    obor: o, cr: m.cr, pozn: m.pozn || '', potlaceno: m.potlaceno, uzemi, rho: s.length >= 30 ? spearman(s.map((x) => x.v), s.map((x) => x.z)) : null,
    ctvrtiny: s.length >= 30 ? { nejstarsi: prumer(serazene.slice(0, ctvrt)), nejmladsi: prumer(serazene.slice(-ctvrt)), n: ctvrt } : null,
  };
}

/** Nejsilnější pojišťovna v území a její podíl; nebo podíl jedné vybrané. */
export function kmen(d, uroven = 'orp', zp = null, poj = pojistenci(d)) {
  return [...poj[uroven]].map(([u, p]) => {
    const nej = zp || Object.entries(p.zp).sort((a, b) => b[1] - a[1])[0][0];
    return { u, k: p.k, zp: nej, v: p.celkem ? (p.zp[nej] / p.celkem) * 100 : null, celkem: p.celkem };
  });
}
