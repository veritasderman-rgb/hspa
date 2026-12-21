// 2D mapa městečka hry Trasování: plnohodnotná náhrada 3D scény (bez WebGL, na přání hráče i při
// chybě) se stejným rozhraním jako src/kurz-trasovani-scena.js. Čisté funkce o místech a cestách
// používají obě verze.
import { escapeHtml } from './kurz-engine.js';

/** Kam si v místě stoupne k-tý z n lidí: uvnitř domu, nebo na předzahrádce. Vrací [x, z]. */
export function mistoV(data, id, k, n, uvnitr) {
  const m = data.mista.find(q => q.id === id);
  if (!m) return [0, 0];
  const siroke = (m.sirka || 1) === 2, volne = m.typ === 'hriste' || m.typ === 'park';
  const vRade = siroke ? 11 : 6;
  const rad = Math.floor(k / vRade), sl = k % vRade, vTeto = Math.min(vRade, n - rad * vRade);
  const krok = siroke ? 0.36 : uvnitr ? Math.min(0.3, 1.25 / Math.max(1, vTeto)) : 0.31;
  const x = m.pozice[0] + (sl - (vTeto - 1) / 2) * krok;
  if (uvnitr) return [x, m.pozice[1] - 0.12 - rad * 0.3 + (sl % 2) * 0.12];
  return [x, m.pozice[1] + (volne ? 0.1 + rad * 0.4 : 0.62 + rad * 0.3) + (sl % 2) * 0.1];
}

/** Cesta po ulicích z bodu a do bodu b: { body, delka }. */
export function cestaMezi(data, a, b, stejne = false) {
  if (stejne) return { body: [a, b], delka: Math.hypot(a[0] - b[0], a[1] - b[1]) };
  const ulice = z => data.ulice.z.reduce((n, u) => (u >= z - 0.2 && u - z < n - z ? u : n), data.ulice.z[data.ulice.z.length - 1]) + 0.42;
  const ua = ulice(a[1]), ub = ulice(b[1]);
  const body = [a, [a[0], ua]];
  if (ua !== ub) {
    const x = data.ulice.x.reduce((n, u) => (Math.abs(u - a[0]) + Math.abs(u - b[0]) < Math.abs(n - a[0]) + Math.abs(n - b[0]) ? u : n), 0) + 0.42;
    body.push([x, ua], [x, ub]);
  }
  body.push([b[0], ub], b);
  let delka = 0;
  for (let i = 1; i < body.length; i++) delka += Math.hypot(body[i][0] - body[i - 1][0], body[i][1] - body[i - 1][1]);
  return { body, delka };
}

/** Bod v podílu t (0 až 1) cesty: [x, z, natočení]. */
export function bodNaCeste({ body, delka }, t) {
  let zbyva = delka * Math.max(0, Math.min(1, t));
  for (let i = 1; i < body.length; i++) {
    const [ax, az] = body[i - 1], [bx, bz] = body[i], d = Math.hypot(bx - ax, bz - az);
    if (zbyva <= d || i === body.length - 1) { const u = d ? Math.min(1, zbyva / d) : 0; return [ax + (bx - ax) * u, az + (bz - az) * u, d > 0.01 ? Math.atan2(bx - ax, bz - az) : 0]; }
    zbyva -= d;
  }
  return [...body[0], 0];
}

/** Ikony stavů; každý má jiný tvar, takže se poznají i bez barev. Rozměr 16 × 16. */
export const IKONY = Object.freeze({
  nemocny: '<circle cx="8" cy="8" r="4.2" fill="var(--red)"/><g stroke="var(--red)" stroke-width="1.6" stroke-linecap="round"><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.5 1.5M11.5 11.5L13 13M13 3l-1.5 1.5M4.5 11.5L3 13"/></g>',
  izolace: '<rect x="2" y="1.5" width="12" height="13" rx="1.5" fill="var(--paper)" stroke="var(--red)" stroke-width="1.8"/><rect x="5.2" y="4" width="5.6" height="10.5" fill="#e0a02e"/><circle cx="9.3" cy="9.4" r=".9" fill="var(--ink)"/>',
  karantena: '<path d="M8 1.5L1.5 7.2V14.5h13V7.2z" fill="#e0a02e" stroke="var(--ink)" stroke-width="1.4" stroke-linejoin="round"/><rect x="6.3" y="9" width="3.4" height="5.5" fill="var(--ink)"/>',
  test: '<path d="M5.5 1.5h5M6.3 2v9.6a1.7 1.7 0 0 0 3.4 0V2" fill="var(--paper)" stroke="var(--ink)" stroke-width="1.5" stroke-linecap="round"/><path d="M6.8 7.5h2.4v4a1.2 1.2 0 0 1-2.4 0z" fill="#4c7f9f"/>',
  kontakt: '<path d="M8 1.5L14.5 8 8 14.5 1.5 8z" fill="#f3bd5b" stroke="var(--ink)" stroke-width="1.3" stroke-linejoin="round"/>',
  zdravy: '<path d="M2.5 8.5l3.8 3.8 7.2-8" fill="none" stroke="var(--good)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
});
export const ikona = (stav, popis = '') => (IKONY[stav] ? `<svg class="ktr-ikona" viewBox="0 0 16 16" width="16" height="16"${popis ? ` role="img" aria-label="${escapeHtml(popis)}"` : ' aria-hidden="true"'}>${IKONY[stav]}</svg>` : '');

const M = 40; // px na jednotku města

/** SVG mapy města. pohled má stejný tvar jako ve scéně. */
export function mapaSvg(data, pohled, { uzka = false } = {}) {
  const [W, H] = data.deska, X = x => (x + W / 2) * M, Y = z => (z + H / 2 + 0.05) * M;
  const c = [`<rect width="${W * M}" height="${H * M}" rx="14" class="ktr-m-trava"/>`];
  for (const z of data.ulice.z) c.push(`<rect x="0" y="${Y(z) - 14}" width="${W * M}" height="28" class="ktr-m-cesta"/>`);
  const od = data.ulice.z[0], po = data.ulice.z[data.ulice.z.length - 1];
  for (const x of data.ulice.x) c.push(`<rect x="${X(x) - 14}" y="${Y(od)}" width="28" height="${(po - od) * M}" class="ktr-m-cesta"/>`);
  for (const m of data.mista) {
    const w = ((m.sirka || 1) === 2 ? 4.6 : 2.15) * M, h = 1.35 * M, x = X(m.pozice[0]) - w / 2, y = Y(m.pozice[1]) - 1.15 * M;
    const i = pohled.mista[m.id], vyb = pohled.vybrane === m.id;
    const tr = ['ktr-m-misto', `ktr-m-misto--${m.typ === 'dum' || m.typ === 'bytovka' ? 'dum' : m.typ === 'park' || m.typ === 'hriste' ? 'venku' : 'verejne'}`, i?.smer ? `ktr-m-misto--${i.smer}` : '', vyb ? 'ktr-m-misto--vybrane' : ''].join(' ');
    const slova = m.nazev.replace('Dům: ', '').split(' ');
    const radky = m.sirka === 2 || m.nazev.length < 13 ? [slova.join(' ')] : [slova.slice(0, Math.ceil(slova.length / 2)).join(' '), slova.slice(Math.ceil(slova.length / 2)).join(' ')];
    c.push(`<g class="${tr}" data-misto="${m.id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>${m.typ === 'dum' ? `<path d="M${x - 3} ${y + 12}L${x + w / 2} ${y - 12}L${x + w + 3} ${y + 12}z" class="ktr-m-strecha"/>` : ''}${radky.filter(Boolean).map((r, k) => `<text x="${x + w / 2}" y="${y + (radky[1] ? 26 : 34) + k * 16}" text-anchor="middle">${escapeHtml(r)}</text>`).join('')}${i?.smer ? `<text class="ktr-m-smer" x="${x + 5}" y="${y + h - 6}">${i.smer === 'zpet' ? '◀' : '▶'}${i.pocet ? ` ${i.pocet}` : ''}</text>` : ''}</g>`);
  }
  for (const r of pohled.cary || []) {
    const a = data.mista.find(m => m.id === r.z), b = data.mista.find(m => m.id === r.do);
    if (!a || !b || a === b) continue;
    const ax = X(a.pozice[0]), ay = Y(a.pozice[1]) - 20, bx = X(b.pozice[0]), by = Y(b.pozice[1]) - 20;
    c.push(`<path class="ktr-m-cara ktr-m-cara--${r.smer}" d="M${ax} ${ay}Q${(ax + bx) / 2} ${Math.min(ay, by) - 50} ${bx} ${by}"/>`);
  }
  const vMiste = new Map();
  for (const o of data.obyvatele) { const l = pohled.lide[o.id]; if (l) (vMiste.get(l.kde) || vMiste.set(l.kde, []).get(l.kde)).push([o, l]); }
  for (const [id, l] of vMiste) l.sort((a, b) => (b[1].stav ? 1 : 0) - (a[1].stav ? 1 : 0)).forEach(([o, s], k) => {
    const [x, z] = mistoV(data, id, k, l.length, false), px = X(x), py = Y(z) - 6;
    c.push(`<g class="ktr-m-clovek${s.vybrany ? ' ktr-m-clovek--vybrany' : ''}"><title>${escapeHtml(o.jmeno)}</title><circle cx="${px}" cy="${py}" r="${uzka ? 5 : 4.5}" fill="${o.vzhled.saty}"/>${s.stav ? `<svg x="${px - 8}" y="${py - 22}" width="16" height="16" viewBox="0 0 16 16">${IKONY[s.stav]}</svg>` : ''}</g>`);
  });
  return `<svg class="ktr-mapa" viewBox="0 0 ${W * M} ${(H + 0.1) * M}" role="img" aria-label="Mapa městečka ${escapeHtml(data.mesto)}">${c.join('')}</svg>`;
}

/** 2D náhrada scény: stejné funkce jako spustScenu. */
export function spustMapu(plocha, data, { naMisto = () => {} } = {}) {
  const obal = plocha.querySelector('[data-mapa]');
  let pohled = { lide: {}, mista: {}, cary: [], vybrane: null };
  const kresli = () => { obal.innerHTML = mapaSvg(data, pohled, { uzka: plocha.clientWidth < 560 }); };
  /** Na úzkém displeji je mapa širší než okno: posune ji k vybranému nebo zvýrazněnému místu. */
  const ukazMisto = () => {
    const id = pohled.vybrane || Object.keys(pohled.mista).find(k => pohled.mista[k].smer);
    const el = id && obal.querySelector(`[data-misto="${id}"]`);
    if (!el || obal.scrollWidth <= obal.clientWidth + 4) return;
    const a = el.getBoundingClientRect(), b = obal.getBoundingClientRect();
    obal.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2;
    obal.scrollTop += a.top + a.height / 2 - b.top - b.height / 2;
  };
  const naKlik = (ev) => { const t = ev.target.closest('[data-misto]'); if (t) naMisto(t.dataset.misto); };
  obal.addEventListener('click', naKlik);
  obal.hidden = false;
  kresli();
  return {
    aktualizuj(p) { pohled = p; kresli(); ukazMisto(); },
    kamera() {}, den: async () => {}, viditelnost() {}, stav: () => ({ mapa: true }),
    zrus() { obal.removeEventListener('click', naKlik); obal.innerHTML = ''; obal.hidden = true; },
  };
}
