// Ochrana veřejného zdraví — jedna stránka nad data/ochrana-zdravi.json.
//
// Data staví ingest/build_ochrana_zdravi.js; stránka z nich za běhu kreslí
// všechna čísla (statický text v HTML žádná čísla neobsahuje, aby nezastaral).
// Grafy jsou ručně psané SVG bez knihoven. Šířkově závislé grafy se překreslují
// podle skutečné šířky kontejneru (ResizeObserver), aby popisky zůstaly čitelné
// i na mobilu; jednoduché pruhové grafy jsou HTML seznamy (`.oz-bars`).
//
// Čisté funkce (draw*, *Html, fmt*) nezávisí na DOMu a exportují se pro testy.

import './analytics.js';
import {
  renderModuleNav, renderMastheadDate, renderFooter, injectScrollToTop,
  escapeHtml, formatNumberCz, renderErrorState,
} from './page-shared.js';

import { zapojVazby } from './ochrana-zdravi-vazby.js';

const esc = escapeHtml;
const MINUS = '−';

// ───────────────────────── formátování ─────────────────────────

/** Číslo s pevným počtem desetinných míst, česky (mezera tisíců, čárka, skutečné minus). */
export function fmt(v, d = 0) {
  if (v == null || v === '' || !Number.isFinite(Number(v))) return '—';
  return formatNumberCz(Number(v), { minDecimals: d, maxDecimals: d }).replace('-', MINUS);
}

/** Počet desetinných míst podle velikosti (100+ → 0, 10+ → 1, jinak až 2). */
export function fmtAuto(v) {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  const a = Math.abs(Number(v));
  const d = a >= 100 ? 0 : a >= 10 ? 1 : 2;
  return formatNumberCz(Number(v), { minDecimals: 0, maxDecimals: d }).replace('-', MINUS);
}

export const fmtSigned = (v, d = 1) => (v == null ? '—' : `${v > 0 ? '+' : ''}${fmt(v, d)}`);

export function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : '';
}

/** „30. 11.–6. 12. 2026" */
export function fmtRange(od, do_) {
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(od || '');
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(do_ || '');
  if (!a || !b) return '';
  const left = a[1] === b[1] ? `${Number(a[3])}. ${Number(a[2])}.` : `${Number(a[3])}. ${Number(a[2])}. ${a[1]}`;
  return `${left}–${Number(b[3])}. ${Number(b[2])}. ${b[1]}`;
}

export const sezonaLabel = s => `${s}/${String((Number(s) + 1) % 100).padStart(2, '0')}`;

/** Index týdne v sezóně → číslo týdne roku (sezóna začíná 36. týdnem; i = 17 je 53. týden). */
export const weekOfIndex = i => (i <= 17 ? i + 36 : i - 17);
export const indexOfWeek = t => (t >= 36 ? t - 36 : t + 17);

const sentenceCase = s => {
  const t = String(s || '').trim().toLocaleLowerCase('cs');
  return t.charAt(0).toLocaleUpperCase('cs') + t.slice(1);
};

// ───────────────────────── společné pomůcky ─────────────────────────

const KRAJ_FALLBACK = {
  CZ010: 'Praha', CZ020: 'Středočeský', CZ031: 'Jihočeský', CZ032: 'Plzeňský', CZ041: 'Karlovarský',
  CZ042: 'Ústecký', CZ051: 'Liberecký', CZ052: 'Královéhradecký', CZ053: 'Pardubický', CZ063: 'Vysočina',
  CZ064: 'Jihomoravský', CZ071: 'Olomoucký', CZ072: 'Zlínský', CZ080: 'Moravskoslezský',
};
const KRAJ_ZKRATKA = {
  CZ010: 'PHA', CZ020: 'STČ', CZ031: 'JHČ', CZ032: 'PLK', CZ041: 'KVK', CZ042: 'ÚLK', CZ051: 'LBK',
  CZ052: 'HKK', CZ053: 'PAK', CZ063: 'VYS', CZ064: 'JHM', CZ071: 'OLK', CZ072: 'ZLK', CZ080: 'MSK',
};
const KODY = Object.keys(KRAJ_FALLBACK);

let KRAJ_NAMES = { ...KRAJ_FALLBACK };
const krajName = k => KRAJ_NAMES[k] || k;

/** Hezké kulaté kroky osy: vrací { max, ticks } tak, aby max ≥ vstup. */
export function niceTicks(max, target = 4) {
  if (!(max > 0)) return { max: 1, ticks: [0, 1] };
  const raw = max / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const ticks = [];
  for (let v = 0; v <= max + step * 0.999; v = Math.round((v + step) * 1e9) / 1e9) {
    ticks.push(v);
    if (v >= max) break;
  }
  return { max: ticks.at(-1), ticks };
}

const svgOpen = (w, h, label, extra = '') =>
  `<svg class="oz-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" focusable="false"${extra}>`;

const polyline = (pts, cls) =>
  `<polyline class="${cls}" points="${pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}" fill="none"/>`;

/** Vodorovný pruhový seznam (HTML, responzivní). rows: [{label, value, text?, cls?}] */
export function barList(rows, o = {}) {
  const vals = rows.map(r => r.value).filter(v => v != null && Number.isFinite(v));
  const max = o.max ?? Math.max(0, ...vals, o.marker?.value ?? 0);
  const mk = o.marker && max > 0 ? Math.min(100, (o.marker.value / max) * 100) : null;
  const li = rows.map(r => {
    const pct = max > 0 && r.value != null ? Math.max(0, Math.min(100, (r.value / max) * 100)) : 0;
    return `<li class="oz-bar-row${r.cls ? ` ${r.cls}` : ''}">`
      + `<span class="oz-bar-label">${esc(r.label)}</span>`
      + `<span class="oz-bar-track">${r.value == null ? '' : `<span class="oz-bar-fill" style="width:${pct.toFixed(1)}%"></span>`}`
      + `${mk != null ? `<span class="oz-bar-mark" style="left:${mk.toFixed(1)}%" aria-hidden="true"></span>` : ''}</span>`
      + `<span class="oz-bar-val">${esc(r.text ?? fmtAuto(r.value))}</span></li>`;
  }).join('');
  return `<ul class="oz-bars"${o.label ? ` aria-label="${esc(o.label)}"` : ''}>${li}</ul>`
    + (mk != null ? `<p class="oz-bar-legend"><span class="oz-bar-mark-key" aria-hidden="true"></span> ${esc(o.marker.label)}</p>` : '');
}

// Registr šířkově závislých grafů: každý se kreslí podle skutečné šířky hostitele.
const registry = new Set();

function mountChart(el, draw, after) {
  if (!el) return null;
  const rec = { el, draw, after, w: 0 };
  rec.render = (force = false) => {
    const w = Math.max(280, Math.round(el.clientWidth || 720));
    if (!force && rec.w && Math.abs(w - rec.w) < 6) return;
    rec.w = w;
    el.innerHTML = draw(w);
    if (after) after(el, w);
  };
  if (typeof ResizeObserver !== 'undefined') {
    rec.ro = new ResizeObserver(() => rec.render());
    rec.ro.observe(el);
  }
  rec.render(true);
  registry.add(rec);
  return rec;
}

/** Kurzor a tooltip nad SVG grafem (myš i klávesnice). */
function attachCursor(el, geo) {
  const svg = el.querySelector('svg');
  const line = svg?.querySelector('.oz-cursor');
  if (!svg || !line) return;
  el.classList.add('oz-chart-rel');
  const tipEl = document.createElement('div');
  tipEl.className = 'oz-tip';
  tipEl.hidden = true;
  el.appendChild(tipEl);
  let cur = geo.startI;
  const hide = () => { tipEl.hidden = true; line.setAttribute('visibility', 'hidden'); tipEl.removeAttribute('aria-live'); };
  const show = i => {
    i = Math.max(0, Math.min(geo.maxI, Math.round(i)));
    const html = geo.tip(i);
    if (!html) { hide(); return; }
    cur = i;
    const xv = geo.x(i);
    line.setAttribute('x1', xv); line.setAttribute('x2', xv); line.setAttribute('visibility', 'visible');
    tipEl.innerHTML = html;
    tipEl.hidden = false;
    const px = (xv / geo.w) * svg.clientWidth;
    const tw = tipEl.offsetWidth;
    let left = px + 12;
    if (left + tw > svg.clientWidth) left = px - tw - 12;
    tipEl.style.left = `${Math.max(0, left)}px`;
  };
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * geo.w;
    show(((vx - geo.left) / geo.plotW) * geo.maxI);
  });
  svg.addEventListener('pointerleave', hide);
  svg.addEventListener('focus', () => show(cur));
  svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', e => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[e.key];
    if (step != null) { e.preventDefault(); tipEl.setAttribute('aria-live', 'polite'); show(cur + step); }
    else if (e.key === 'Home') { e.preventDefault(); show(0); }
    else if (e.key === 'End') { e.preventDefault(); show(geo.maxI); }
    else if (e.key === 'Escape') hide();
  });
}

const sectionNote = (html, cls = '') => `<p class="oz-note${cls ? ` ${cls}` : ''}">${html}</p>`;
const h3 = (t, extra = '') => `<h3 class="oz-h3">${esc(t)}${extra}</h3>`;

// ───────────────────────── 1 · respirace ─────────────────────────

export const RESP_LABEL = { ari: 'ARI', ili: 'ILI' };
const RESP_DESC = {
  ari: 'ARI: akutní respirační infekce (nachlazení, chřipka a další infekce dýchacích cest), hlášené na 100 tisíc obyvatel za týden.',
  ili: 'ILI: chřipce podobná onemocnění (horečka a příznaky chřipky), hlášená na 100 tisíc obyvatel za týden.',
};

const PASMO_TEXT = {
  nad_p90: 'nad obvyklým pásmem',
  v_pasmu: 'v obvyklém pásmu',
  pod_p10: 'pod obvyklým pásmem',
};

/** Věta nad grafem generovaná z `vuci_obvyklemu`. */
export function respSentence(R, which) {
  const t = R.posledni_tyden;
  const v = R.vuci_obvyklemu;
  const head = `V týdnu ${t.tyden} (${fmtRange(t.od, t.do)}) bylo hlášeno <strong>${fmt(t.na100k)}</strong> případů ${RESP_LABEL[which]} na 100 tis. obyvatel.`;
  if (!v) return head;
  const pos = PASMO_TEXT[v.percentil_pasmo] || '';
  return `${head} To je <strong>${fmt(v.pomer, 2)}× obvyklé hodnoty</strong> pro tento týden (medián ${fmt(v.median)}), tedy <strong class="oz-pos oz-pos-${esc(v.percentil_pasmo)}">${esc(pos)}</strong> (${fmt(v.p10)}–${fmt(v.p90)}).`;
}

function respRefInfo(R, which) {
  const first = Math.min(...R.vrcholy.map(v => v.sezona));
  return `Obvyklé pásmo je rozpětí 10.–90. percentilu téhož týdne v ukončených sezónách od ${sezonaLabel(first)}, bez sezóny 2020/21 (covidová opatření). Čára uvnitř pásma je medián.`;
}

/** Hlavní graf sezóny. Vrací { html, geo } — geo slouží kurzoru. */
export function drawResp(R, w, which) {
  const small = w < 520;
  const H = small ? 270 : 330;
  const m = { l: w < 420 ? 40 : 50, r: 16, t: 16, b: 38 };
  const pw = w - m.l - m.r;
  const ph = H - m.t - m.b;
  const maxI = 52;
  const x = i => m.l + (i / maxI) * pw;
  const cur = R.aktualni || [];
  const prev = R.predchozi?.body || [];
  const band = [...R.pasmo].sort((a, b) => a.i - b.i);
  const maxVal = Math.max(1, ...band.map(p => p.p90), ...cur.map(p => p[1]), ...prev.map(p => p[1]));
  const T = niceTicks(maxVal * 1.04, 4);
  const y = v => m.t + ph - (v / T.max) * ph;

  const grid = T.ticks.map(t => `<line class="oz-grid" x1="${m.l}" x2="${w - m.r}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/>`
    + `<text class="oz-axis-text" x="${m.l - 6}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${fmt(t)}</text>`).join('');
  const weeks = small ? [36, 44, 52, 8, 16, 24, 32] : [36, 40, 44, 48, 52, 4, 8, 12, 16, 20, 24, 28, 32];
  const xt = weeks.map(t => {
    const i = indexOfWeek(t);
    return `<line class="oz-tick" x1="${x(i).toFixed(1)}" x2="${x(i).toFixed(1)}" y1="${m.t + ph}" y2="${m.t + ph + 4}"/>`
      + `<text class="oz-axis-text" x="${x(i).toFixed(1)}" y="${m.t + ph + 17}" text-anchor="middle">${t}</text>`;
  }).join('');

  const bandPts = [...band.map(p => [x(p.i), y(p.p90)]), ...band.slice().reverse().map(p => [x(p.i), y(p.p10)])];
  const bandPath = `<polygon class="oz-band" points="${bandPts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}"/>`;
  const med = polyline(band.map(p => [x(p.i), y(p.p50)]), 'oz-median');
  const prevLine = prev.length ? polyline([...prev].sort((a, b) => a[0] - b[0]).map(p => [x(p[0]), y(p[1])]), 'oz-line-prev') : '';
  const curSorted = [...cur].sort((a, b) => a[0] - b[0]);
  const curLine = curSorted.length ? polyline(curSorted.map(p => [x(p[0]), y(p[1])]), 'oz-line-cur') : '';
  const last = curSorted.at(-1);
  let endMark = '';
  if (last) {
    const lx = x(last[0]);
    const anchor = lx > w - 70 ? 'end' : 'middle';
    endMark = `<circle class="oz-dot-cur" cx="${lx.toFixed(1)}" cy="${y(last[1]).toFixed(1)}" r="4.5"/>`
      + `<text class="oz-end-label" x="${lx.toFixed(1)}" y="${(y(last[1]) - 10).toFixed(1)}" text-anchor="${anchor}">${fmt(last[1])}</text>`;
  }

  const curMap = new Map(cur);
  const prevMap = new Map(prev);
  const bandMap = new Map(band.map(p => [p.i, p]));
  const sez = sezonaLabel(R.aktualni_sezona);
  const psez = R.predchozi ? sezonaLabel(R.predchozi.sezona) : '';
  const tip = i => {
    const b = bandMap.get(i);
    const c = curMap.get(i);
    const p = prevMap.get(i);
    if (c == null && p == null && !b) return null;
    return `<strong>Týden ${weekOfIndex(i)}</strong>`
      + `<span class="oz-tip-row"><i class="oz-sw oz-sw-cur"></i>${esc(sez)}: <b>${c != null ? fmt(c) : '—'}</b></span>`
      + (R.predchozi ? `<span class="oz-tip-row"><i class="oz-sw oz-sw-prev"></i>${esc(psez)}: <b>${p != null ? fmt(p) : '—'}</b></span>` : '')
      + (b ? `<span class="oz-tip-row"><i class="oz-sw oz-sw-band"></i>obvykle: <b>${fmt(b.p50)}</b> (${fmt(b.p10)}–${fmt(b.p90)})</span>` : '');
  };
  const label = `Týdenní nemocnost ${RESP_LABEL[which]} na 100 tisíc obyvatel v sezóně ${sez} ve srovnání s předchozí sezónou a obvyklým pásmem. Šipkami vlevo a vpravo procházíte týdny.`;
  const html = `${svgOpen(w, H, label, ' tabindex="0"')}
    ${grid}${bandPath}${med}${prevLine}${curLine}${xt}${endMark}
    <text class="oz-axis-title" x="${m.l + pw / 2}" y="${H - 4}" text-anchor="middle">týden roku (sezóna začíná 36. týdnem)</text>
    <line class="oz-cursor" x1="0" x2="0" y1="${m.t}" y2="${m.t + ph}" visibility="hidden"/>
  </svg>`;
  return { html, geo: { w, left: m.l, plotW: pw, maxI, x, tip, startI: last ? last[0] : 0 } };
}

export function respTableHtml(R, which) {
  const cur = new Map(R.aktualni || []);
  const prev = new Map(R.predchozi?.body || []);
  const band = new Map(R.pasmo.map(p => [p.i, p]));
  const idx = [...new Set([...band.keys(), ...cur.keys(), ...prev.keys()])].sort((a, b) => a - b);
  const rows = idx.map(i => {
    const b = band.get(i);
    return `<tr><th scope="row">${weekOfIndex(i)}</th><td>${cur.has(i) ? fmt(cur.get(i)) : '—'}</td><td>${prev.has(i) ? fmt(prev.get(i)) : '—'}</td>`
      + `<td>${b ? fmt(b.p10) : '—'}</td><td>${b ? fmt(b.p50) : '—'}</td><td>${b ? fmt(b.p90) : '—'}</td></tr>`;
  }).join('');
  return `<details class="oz-datatable"><summary>Data grafu jako tabulka</summary>
    <div class="oz-table-wrap"><table class="oz-table oz-table-num">
      <caption class="oz-sr">Týdenní nemocnost ${RESP_LABEL[which]} na 100 tis. obyvatel</caption>
      <thead><tr><th scope="col">Týden</th><th scope="col">${esc(sezonaLabel(R.aktualni_sezona))}</th><th scope="col">${R.predchozi ? esc(sezonaLabel(R.predchozi.sezona)) : 'Předchozí'}</th><th scope="col">p10</th><th scope="col">Medián</th><th scope="col">p90</th></tr></thead>
      <tbody>${rows}</tbody></table></div></details>`;
}

export function respAgesHtml(R) {
  const t = R.posledni_tyden;
  const rows = (t.vekove_skupiny || []).map((lbl, i) => ({ label: lbl, value: t.vek?.[i] ?? null, text: fmt(t.vek?.[i]) }));
  return barList(rows, { marker: { value: t.na100k, label: `ČR celkem: ${fmt(t.na100k)}` }, label: 'Nemocnost podle věkových skupin' });
}

export function respKrajeHtml(R, which) {
  // Krajská vrstva ILI na geoportálu MZd má jiný jmenovatel než celostátní řada
  // (průměr krajů vážený obyvatelstvem vychází zhruba 7× výš než ČR), proto u ILI
  // ukazujeme jen poměr kraje k jeho vlastnímu obvyklému týdnu. U ARI úrovně sedí.
  const showAbs = which !== 'ili';
  const rows = KODY.map(k => ({ k, ...(R.kraje?.[k] || {}) })).filter(r => r.aktualne != null);
  rows.sort((a, b) => (b.pomer_k_medianu ?? -1) - (a.pomer_k_medianu ?? -1));
  const maxRatio = Math.max(2, ...rows.map(r => r.pomer_k_medianu || 0));
  const one = (1 / maxRatio) * 100;
  const body = rows.map(r => {
    const pct = r.pomer_k_medianu != null ? Math.min(100, (r.pomer_k_medianu / maxRatio) * 100) : 0;
    return `<tr><th scope="row">${esc(krajName(r.k))}</th>${showAbs ? `<td class="num">${fmt(r.aktualne)}</td><td class="num">${fmt(r.median_tydne)}</td>` : ''}`
      + `<td class="num oz-ratio"><span class="oz-mini" aria-hidden="true"><span class="oz-mini-fill${(r.pomer_k_medianu || 0) > 1 ? ' is-over' : ''}" style="width:${pct.toFixed(1)}%"></span><span class="oz-mini-mark" style="left:${one.toFixed(1)}%"></span></span>`
      + `<b>${r.pomer_k_medianu != null ? `${fmt(r.pomer_k_medianu, 2)}×` : '—'}</b></td></tr>`;
  }).join('');
  return `<div class="oz-table-wrap"><table class="oz-table">
    <caption class="oz-sr">Kraje podle poměru aktuální nemocnosti ${RESP_LABEL[which]} k obvyklému mediánu tohoto týdne</caption>
    <thead><tr><th scope="col">Kraj</th>${showAbs ? '<th scope="col" class="num">Teď<span class="oz-th-sub">na 100 tis.</span></th><th scope="col" class="num">Obvyklý medián týdne</th>' : ''}<th scope="col" class="num">Poměr k mediánu</th></tr></thead>
    <tbody>${body}</tbody></table></div>${showAbs ? '' : `<p class="oz-caption">U ILI ukazujeme jen poměr kraje k jeho obvyklé hodnotě v tomto týdnu. Krajská data ILI na geoportálu MZd mají jiný základ přepočtu než celostátní řada (průměr krajů vychází zhruba šestkrát až sedmkrát výš), takže se absolutní čísla krajů s celostátním údajem srovnávat nedají.</p>`}`;
}

/** Vrcholy sezón jako sloupce; sezóna 2020 šrafovaně, rozpracovaná sezóna čárkovaně. */
export function drawPeaks(R, w, which) {
  const H = w < 520 ? 210 : 240;
  const m = { l: 44, r: 10, t: 22, b: 30 };
  const pw = w - m.l - m.r;
  const ph = H - m.t - m.b;
  const all = R.vrcholy.filter(v => v.vrchol > 0).map(v => ({ ...v, state: v.sezona === 2020 ? 'covid' : 'ok' }));
  const curPeak = (R.aktualni || []).reduce((mx, p) => Math.max(mx, p[1]), 0);
  if (curPeak > 0) all.push({ sezona: R.aktualni_sezona, vrchol: curPeak, state: 'live' });
  const n = all.length;
  const T = niceTicks(Math.max(...all.map(v => v.vrchol)) * 1.05, 4);
  const y = v => m.t + ph - (v / T.max) * ph;
  const slot = pw / n;
  const bw = Math.max(4, slot * 0.7);
  const every = w < 420 ? 4 : w < 640 ? 3 : 2;
  const grid = T.ticks.map(t => `<line class="oz-grid" x1="${m.l}" x2="${w - m.r}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/>`
    + `<text class="oz-axis-text" x="${m.l - 6}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${fmt(t)}</text>`).join('');
  const maxV = Math.max(...all.filter(v => v.state !== 'live').map(v => v.vrchol));
  const bars = all.map((v, i) => {
    const bx = m.l + i * slot + (slot - bw) / 2;
    const by = y(v.vrchol);
    const cls = v.state === 'covid' ? 'oz-pk oz-pk-covid' : v.state === 'live' ? 'oz-pk oz-pk-live' : 'oz-pk';
    const tt = `Sezóna ${sezonaLabel(v.sezona)}: vrchol ${fmt(v.vrchol)}${v.state === 'covid' ? ' (covidová opatření)' : v.state === 'live' ? ' (zatím, sezóna probíhá)' : ''}`;
    let lab = '';
    const showLab = v.state !== 'ok' || v.vrchol === maxV;
    if (showLab) {
      const txt = v.state === 'covid' ? `${sezonaLabel(v.sezona)} covid` : v.state === 'live' ? 'teď' : fmt(v.vrchol);
      const anchor = bx + bw / 2 > w - 40 ? 'end' : 'middle';
      lab = `<text class="oz-end-label oz-small" x="${(bx + bw / 2).toFixed(1)}" y="${(by - 5).toFixed(1)}" text-anchor="${anchor}">${esc(txt)}</text>`;
    }
    const xl = (i % every === 0 || i === n - 1) && !(i === n - 2 && (n - 1) % every !== 0)
      ? `<text class="oz-axis-text" x="${(bx + bw / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle">${w < 420 ? `’${String(v.sezona).slice(2)}` : v.sezona}</text>` : '';
    return `<g><rect class="${cls}" x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${(m.t + ph - by).toFixed(1)}"><title>${esc(tt)}</title></rect>${lab}${xl}</g>`;
  }).join('');
  const label = `Vrcholy sezón ${RESP_LABEL[which]}: nejvyšší týdenní hodnota v každé sezóně od ${all[0].sezona}; sezóna 2020 vyznačena šrafováním, probíhající sezóna čárkovaně.`;
  return `${svgOpen(w, H, label)}
    <defs><pattern id="ozHatch${which}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" class="oz-hatch-bg"/><line x1="0" y1="0" x2="0" y2="5" class="oz-hatch-line"/></pattern></defs>
    ${grid}${bars}
  </svg>`.replace(/class="oz-pk oz-pk-covid"/g, `class="oz-pk oz-pk-covid" style="fill:url(#ozHatch${which})"`);
}

function respZeroSeasons(R) {
  return R.vrcholy.filter(v => !(v.vrchol > 0)).length;
}

function initRespirace(d) {
  const root = document.getElementById('ozRespirace');
  const st = { which: 'ari' };
  root.innerHTML = `
    <div class="oz-controls">
      <div class="oz-seg" role="group" aria-label="Ukazatel respirační nemocnosti">
        <button type="button" class="oz-seg-btn" data-which="ari" aria-pressed="true">ARI</button>
        <button type="button" class="oz-seg-btn" data-which="ili" aria-pressed="false">ILI</button>
      </div>
      <p class="oz-seg-desc" id="ozRespDesc"></p>
    </div>
    <p class="oz-lead" id="ozRespSentence" aria-live="polite"></p>
    <div class="oz-legend" aria-hidden="true" id="ozRespLegend"></div>
    <div class="oz-chart" id="ozRespChart"></div>
    <p class="oz-caption" id="ozRespRef"></p>
    <div id="ozRespTable"></div>
    <div class="oz-grid-2">
      <div><h3 class="oz-h3" id="ozRespAgeH"></h3><div id="ozRespAges"></div></div>
      <div><h3 class="oz-h3">Kraje podle poměru k obvyklému</h3><div id="ozRespKraje"></div></div>
    </div>
    <h3 class="oz-h3">Vrcholy sezón za celé sledované období</h3>
    <div class="oz-chart" id="ozRespPeaks"></div>
    <p class="oz-caption" id="ozRespPeaksCap"></p>`;

  let geo = null;
  const chart = mountChart(document.getElementById('ozRespChart'), w => {
    const r = drawResp(d.respirace[st.which], w, st.which);
    geo = r.geo;
    return r.html;
  }, el => attachCursor(el, geo));
  const peaks = mountChart(document.getElementById('ozRespPeaks'), w => drawPeaks(d.respirace[st.which], w, st.which));

  const apply = () => {
    const R = d.respirace[st.which];
    const t = R.posledni_tyden;
    document.getElementById('ozRespDesc').textContent = RESP_DESC[st.which];
    document.getElementById('ozRespSentence').innerHTML = respSentence(R, st.which);
    document.getElementById('ozRespLegend').innerHTML =
      `<span><i class="oz-sw oz-sw-cur"></i>Sezóna ${esc(sezonaLabel(R.aktualni_sezona))}</span>`
      + (R.predchozi ? `<span><i class="oz-sw oz-sw-prev"></i>Sezóna ${esc(sezonaLabel(R.predchozi.sezona))}</span>` : '')
      + '<span><i class="oz-sw oz-sw-band"></i>Obvyklé pásmo a medián</span>';
    document.getElementById('ozRespRef').textContent = respRefInfo(R, st.which);
    document.getElementById('ozRespTable').innerHTML = respTableHtml(R, st.which);
    document.getElementById('ozRespAgeH').textContent = `Podle věku, týden ${t.tyden} (na 100 tis. obyvatel)`;
    document.getElementById('ozRespAges').innerHTML = respAgesHtml(R);
    document.getElementById('ozRespKraje').innerHTML = respKrajeHtml(R, st.which);
    const zero = respZeroSeasons(R);
    document.getElementById('ozRespPeaksCap').textContent =
      `Vrchol sezóny je nejvyšší týdenní hodnota. Sezóna 2020/21 (šrafovaně) proběhla za covidových opatření, čárkovaný sloupec je zatím nejvyšší hodnota probíhající sezóny.${zero ? ` Sezóny bez hlášení (${zero}) nejsou zobrazeny.` : ''}`;
    root.querySelectorAll('.oz-seg-btn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.which === st.which)));
    chart.render(true);
    peaks.render(true);
  };
  root.querySelectorAll('.oz-seg-btn').forEach(b => b.addEventListener('click', () => { st.which = b.dataset.which; apply(); }));
  apply();
}

// ───────────────────────── 2 · infekce ─────────────────────────

export const DIAG_ORDER = ['A37', 'B05', 'B15', 'A02', 'A04', 'A84', 'A69', 'A32', 'A39', 'A48', 'J10', 'B26', 'A56', 'B01'];

const SZU_TABULKY = 'https://szu.gov.cz/publikace-szu/data/infekce-v-cr/';

const DIAG_NOTE = {
  A69: 'Kód A69 je třímístný a formálně zahrnuje i jiné spirochetové infekce. Podle ročních tabulek SZÚ ho ale skoro celý tvoří lymeská borelióza (A69.2).',
  A04: 'Kód A04 je třímístný: kromě kampylobakteriózy (A04.5) zahrnuje i jiné bakteriální střevní infekce, hlavně ty, které vyvolává Clostridioides difficile (A04.7). Rozpad po podkódech zveřejňuje SZÚ.',
  A48: 'Pod kódem A48 jsou sloučeny různé bakteriální nemoci. Většinu tvoří legionelóza (A48.1), její samostatné počty zveřejňuje SZÚ v ročních tabulkách.',
};

/** Věta o podílu hlášení z automatizovaného kanálu EWS v posledním roce (jen když je podíl aspoň pětina). */
export function ewsNote(diag) {
  const t = diag?.trend?.at(-1);
  if (!t?.ews || !t.pocet || t.ews / t.pocet < 0.2) return '';
  const prev = diag.trend.at(-2);
  // Závěr o nárůstu jen tam, kde počet opravdu vzrostl a bez EWS by nevzrostl o víc než polovinu toho.
  const rust = prev && t.pocet > prev.pocet;
  const zaver = rust && (t.pocet - t.ews - prev.pocet) < (t.pocet - prev.pocet) / 2
    ? ' Nárůst proti předchozímu roku proto ukazuje hlavně změnu hlášení, ne výskytu.'
    : ' Srovnání s předchozími roky je tím zkreslené.';
  return ` V roce ${t.year} přišlo ${fmt(t.ews)} z ${fmt(t.pocet)} hlášení novým automatizovaným kanálem EWS (hlásí přímo laboratoře a ordinace), který v dřívějších letech v datech není. Bez něj by jich bylo ${fmt(t.pocet - t.ews)}.${zaver}`;
}

export function ageSortKey(v) {
  const n = parseInt(String(v), 10);
  return Number.isFinite(n) ? n : 999;
}

/** Souvislá řada měsíčních počtů (chybějící měsíc = žádné hlášení). */
export function monthSeries(mesice, firstYear, lastMonth) {
  const map = new Map(mesice.map(m => [m.mesic, m.pocet]));
  const out = [];
  const [ly, lm] = lastMonth.split('-').map(Number);
  for (let y = firstYear; y <= ly; y++) {
    for (let mo = 1; mo <= 12; mo++) {
      if (y === ly && mo > lm) break;
      const key = `${y}-${String(mo).padStart(2, '0')}`;
      out.push({ mesic: key, pocet: map.get(key) ?? 0 });
    }
  }
  return out;
}

export function sparkline(series, { w = 240, h = 56 } = {}) {
  const max = Math.max(1, ...series.map(s => s.pocet));
  const n = series.length;
  const px = i => 2 + (i / Math.max(1, n - 1)) * (w - 4);
  const py = v => h - 4 - (v / max) * (h - 10);
  const pts = series.map((s, i) => [px(i), py(s.pocet)]);
  const line = pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${px(0).toFixed(1)},${h - 4} ${line} ${px(n - 1).toFixed(1)},${h - 4}`;
  const pk = series.reduce((b, s, i) => (s.pocet > series[b].pocet ? i : b), 0);
  const label = `Měsíční počty hlášení od ${series[0].mesic} do ${series.at(-1).mesic}; nejvíc v ${series[pk].mesic}: ${fmt(series[pk].pocet)}.`;
  return `<svg class="oz-spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" focusable="false">`
    + `<polygon class="oz-spark-area" points="${area}"/><polyline class="oz-spark-line" points="${line}" fill="none"/>`
    + `<circle class="oz-spark-dot" cx="${pts[pk][0].toFixed(1)}" cy="${pts[pk][1].toFixed(1)}" r="2.6"><title>${esc(`${series[pk].mesic}: ${fmt(series[pk].pocet)} hlášení`)}</title></circle></svg>`;
}

/** Rok, který výrazně vybočuje (nejméně dvojnásobek druhého nejvyššího). */
export function outlierYear(trend) {
  const s = [...trend].sort((a, b) => b.na100k - a.na100k);
  if (s.length < 3 || !(s[1].na100k > 0)) return null;
  return s[0].na100k >= 2 * s[1].na100k ? { ...s[0], second: s[1] } : null;
}

export function drawAnnual(diag, w, hl) {
  const tr = diag.trend;
  const H = 150;
  const m = { l: 8, r: 8, t: 20, b: 24 };
  const pw = w - m.l - m.r;
  const ph = H - m.t - m.b;
  const max = Math.max(...tr.map(t => t.na100k), 0.01);
  const slot = pw / tr.length;
  const bw = Math.min(46, slot * 0.64);
  const lastYear = tr.at(-1).year;
  const bars = tr.map((t, i) => {
    const bh = Math.max(t.na100k > 0 ? 1.5 : 0, (t.na100k / max) * ph);
    const bx = m.l + i * slot + (slot - bw) / 2;
    const by = m.t + ph - bh;
    const isHl = hl && t.year === hl.year;
    const cls = isHl ? 'oz-ab oz-ab-hl' : t.year === lastYear ? 'oz-ab oz-ab-last' : 'oz-ab';
    return `<g><rect class="${cls}" x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}"><title>${esc(`${t.year}: ${fmt(t.pocet)} případů, ${fmtAuto(t.na100k)} na 100 tis.`)}</title></rect>`
      + `<text class="oz-end-label${isHl ? ' oz-hl-text' : ''} oz-small" x="${(bx + bw / 2).toFixed(1)}" y="${(by - 5).toFixed(1)}" text-anchor="middle">${fmtAuto(t.na100k)}</text>`
      + `<text class="oz-axis-text" x="${(bx + bw / 2).toFixed(1)}" y="${H - 7}" text-anchor="middle">${w < 400 ? `’${String(t.year).slice(2)}` : t.year}</text></g>`;
  }).join('');
  return `${svgOpen(w, H, `Roční výskyt: ${tr.map(t => `${t.year} ${fmtAuto(t.na100k)}`).join(', ')} na 100 tisíc obyvatel`)}${bars}</svg>`;
}

function infDelta(trend, partialNote) {
  const a = trend.at(-1);
  const b = trend.at(-2);
  if (!b) return '';
  if (b.na100k === 0 && a.na100k === 0) return `<span class="oz-delta oz-delta-flat">beze změny oproti ${b.year}</span>`;
  if (b.na100k === 0) return `<span class="oz-delta"><span aria-hidden="true">▲</span> z nuly v ${b.year}</span>`;
  const pct = ((a.na100k - b.na100k) / b.na100k) * 100;
  if (Math.abs(pct) < 1) return `<span class="oz-delta oz-delta-flat"><span aria-hidden="true">≈</span> beze změny oproti ${b.year}</span>`;
  const up = pct > 0;
  return `<span class="oz-delta ${up ? 'oz-delta-up' : 'oz-delta-down'}"><span aria-hidden="true">${up ? '▲' : '▼'}</span> o ${fmt(Math.abs(pct), Math.abs(pct) < 10 ? 1 : 0)} % ${up ? 'více' : 'méně'} než v ${b.year}`
    + ` <span class="oz-delta-abs">(${fmtSigned(a.na100k - b.na100k, (d => d >= 10 ? 0 : d >= 1 ? 1 : 2)(Math.abs(a.na100k - b.na100k)))} na 100 tis.)</span>${partialNote || ''}</span>`;
}

export function infekceBody(code, diag, ctx) {
  const tr = diag.trend;
  const last = tr.at(-1);
  const out = outlierYear(tr);
  const rows = KODY.map(k => ({ label: krajName(k), value: diag.kraje?.[k]?.na100k ?? null })).sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  const ages = [...diag.vek].sort((a, b) => ageSortKey(a.vek) - ageSortKey(b.vek));
  const ageRows = ages.map(a => ({ label: a.vek, value: a.pocet, text: fmt(a.pocet), cls: code === 'A37' && /^0\b/.test(a.vek) ? 'oz-hl' : '' }));
  let callout = '';
  if (out) {
    callout += `<p class="oz-callout"><strong>Rok ${out.year} vybočuje:</strong> ${fmt(out.pocet)} hlášených případů, ${fmtAuto(out.na100k)} na 100 tis. obyvatel. To je ${fmt(out.na100k / out.second.na100k, out.na100k / out.second.na100k < 10 ? 1 : 0)}× víc než ve druhém nejvyšším roce (${out.second.year}).</p>`;
  }
  if (code === 'A37') {
    const inf = diag.vek.find(a => /^0\b/.test(a.vek));
    const total = diag.vek.reduce((s, a) => s + a.pocet, 0);
    if (inf) {
      callout += `<p class="oz-callout oz-callout-inf"><strong>Kojenci (věk 0 let):</strong> v roce ${last.year} bylo hlášeno ${fmt(inf.pocet)} případů${total ? `, tedy ${fmt((inf.pocet / total) * 100, 1)} % všech hlášených` : ''}. Právě kojenci jsou na dávivý kašel nejzranitelnější, protože ještě nejsou plně naočkovaní.</p>`;
    }
  }
  const ews = ewsNote(diag);
  const note = (DIAG_NOTE[code] || ews) ? `<p class="oz-note oz-note-s">${esc(DIAG_NOTE[code] || '')}${esc(ews)}</p>` : '';
  return `${callout}${note}
    <div class="oz-inf-cols">
      <section><h4 class="oz-h4">Roční vývoj (na 100 tis. obyvatel)</h4><div class="oz-chart" data-annual="${esc(code)}"></div></section>
      <section><h4 class="oz-h4">Kraje v roce ${last.year} (na 100 tis.)</h4>${barList(rows, { marker: { value: last.na100k, label: `ČR: ${fmtAuto(last.na100k)}` }, label: `Výskyt ${diag.nazev} podle krajů` })}</section>
      <section><h4 class="oz-h4">Věk v roce ${last.year} (počet případů)</h4>${barList(ageRows, { label: `Hlášené případy ${diag.nazev} podle věku` })}</section>
    </div>`;
}

export function infekceCard(code, diag, ctx) {
  const tr = diag.trend;
  const last = tr.at(-1);
  const series = monthSeries(diag.mesice, ctx.roky[0], ctx.lastMonth);
  const partial = ctx.partial ? ` <span class="oz-delta-abs">(rok zatím není úplný)</span>` : '';
  const open = code === 'A37' ? ' open' : '';
  return `<details class="oz-inf" data-diag="${esc(code)}"${open}>
    <summary>
      <span class="oz-inf-head"><span class="oz-inf-name">${esc(diag.nazev)}</span><span class="oz-inf-code" title="${esc(diag.mkn_nazev || '')}">${esc(code)}</span></span>
      <span class="oz-inf-big"><b>${fmtAuto(last.na100k)}</b> <small>na 100 tis. v roce ${last.year}</small></span>
      <span class="oz-inf-cnt">${fmt(last.pocet)} hlášených případů</span>
      ${infDelta(tr, partial)}
      ${sparkline(series)}
      <span class="oz-spark-axis" aria-hidden="true"><span>${ctx.roky[0]}</span><span>měsíční počty hlášení</span><span>${series.at(-1).mesic.slice(0, 4)}</span></span>
      <span class="oz-inf-more"><span class="oz-more-closed">Kraje a věk ▾</span><span class="oz-more-open">Sbalit ▴</span></span>
    </summary>
    <div class="oz-inf-body">${infekceBody(code, diag, ctx)}</div>
  </details>`;
}

function initInfekce(d) {
  const root = document.getElementById('ozInfekce');
  const I = d.infekce;
  const lastMonth = DIAG_ORDER.reduce((mx, c) => {
    const m = I.diag[c]?.mesice?.at(-1)?.mesic;
    return m && m > mx ? m : mx;
  }, '0000-00');
  const ctx = { roky: I.roky, lastMonth, posledniRok: I.posledni_rok, partial: lastMonth.slice(5) !== '12' };
  const codes = DIAG_ORDER.filter(c => I.diag[c]);
  // Diagnózy, u kterých aspoň pětina hlášení posledního roku přišla kanálem EWS
  const ewsDiag = codes.filter(c => ewsNote(I.diag[c]));
  root.innerHTML = `
    <div class="oz-inf-grid">${codes.map(c => infekceCard(c, I.diag[c], ctx)).join('')}</div>
    <div class="oz-note oz-note-block">
      <p><strong>Pozor na kódy.</strong> A69 a A04 jsou třímístné kódy mezinárodní klasifikace nemocí. A04 zahrnuje i jiné bakteriální střevní infekce než kampylobakteriózu, A48 vedle legionelózy i další bakteriální nemoci. A69 je podle tabulek SZÚ skoro celý lymeská borelióza. Rozpad po podkódech najdete v <a href="${SZU_TABULKY}" target="_blank" rel="noopener">ročních tabulkách SZÚ</a>.</p>
      ${ewsDiag.length ? `<p><strong>Pozor na skok v roce ${I.posledni_rok}.</strong> Od roku ${I.posledni_rok} do ISIN hlásí část případů automaticky laboratoře a ordinace (systém včasného varování EWS). U těchto nemocí tvoří nový kanál aspoň pětinu hlášení: ${ewsDiag.map(c => `${esc(I.diag[c].nazev)} (${fmt(I.diag[c].trend.at(-1).ews)} z ${fmt(I.diag[c].trend.at(-1).pocet)})`).join(', ')}. Meziroční srovnání je tím u nich zkreslené a srovnání krajů také, protože podíl automatických hlášení se mezi kraji liší.</p>` : ''}
      <p>Počty jsou podle kraje bydliště. ${ctx.partial ? `Poslední rok zatím není úplný (data do ${esc(lastMonth)}).` : ''} Měsíc bez záznamu v datech je v grafu nula.</p>
    </div>`;

  const hydrate = det => {
    const code = det.dataset.diag;
    const host = det.querySelector('[data-annual]');
    if (!host || host.dataset.mounted) return;
    host.dataset.mounted = '1';
    const diag = I.diag[code];
    mountChart(host, w => drawAnnual(diag, w, outlierYear(diag.trend)));
  };
  root.querySelectorAll('details.oz-inf').forEach(det => {
    det.addEventListener('toggle', () => { if (det.open) hydrate(det); });
    if (det.open) hydrate(det);
  });
}

// ───────────────────────── 3 · koupací vody ─────────────────────────

export const KOUPACI_LABEL = [
  { n: 1, txt: '1 · vhodná' },
  { n: 2, txt: '2 · vhodná (světlejší odstín)' },
  { n: 3, txt: '3 · zhoršená' },
  { n: 4, txt: '4 · nevhodná' },
  { n: 5, txt: '5 · zákaz koupání' },
];

export function drawKoupaci(K, w, mode) {
  const H = w < 520 ? 290 : 340;
  const m = { l: 46, r: 38, t: 14, b: 32 };
  const pw = w - m.l - m.r;
  const ph = H - m.t - m.b;
  const S = K.serie;
  const n = S.length;
  const pct = mode === 'pct';
  const maxL = pct ? 100 : Math.max(...S.map(s => s.hodnoceni));
  const TL = niceTicks(maxL * (pct ? 1 : 1.04), 4);
  const maxR = Math.max(...S.map(s => s.lokality_zakaz), 1);
  const TR = niceTicks(maxR * 1.1, 4);
  const yL = v => m.t + ph - (v / TL.max) * ph;
  const yR = v => m.t + ph - (v / TR.max) * ph;
  const slot = pw / n;
  const bw = Math.max(5, slot * 0.7);
  const every = w < 420 ? 4 : w < 640 ? 3 : 2;
  const grid = TL.ticks.map(t => `<line class="oz-grid" x1="${m.l}" x2="${w - m.r}" y1="${yL(t).toFixed(1)}" y2="${yL(t).toFixed(1)}"/>`
    + `<text class="oz-axis-text" x="${m.l - 6}" y="${(yL(t) + 4).toFixed(1)}" text-anchor="end">${fmt(t)}${pct ? ' %' : ''}</text>`).join('');
  const rAxis = TR.ticks.map(t => `<text class="oz-axis-text oz-axis-right" x="${w - m.r + 6}" y="${(yR(t) + 4).toFixed(1)}" text-anchor="start">${fmt(t)}</text>`).join('');
  const bars = S.map((s, i) => {
    const bx = m.l + i * slot + (slot - bw) / 2;
    const tot = s.hodnoceni || 1;
    let acc = 0;
    const segs = s.vysledky.map((v, k) => {
      const val = pct ? (v / tot) * 100 : v;
      const y0 = yL(acc + val);
      const hgt = yL(acc) - y0;
      acc += val;
      return hgt > 0 ? `<rect class="oz-k oz-k${k + 1}" x="${bx.toFixed(1)}" y="${y0.toFixed(1)}" width="${bw.toFixed(1)}" height="${hgt.toFixed(1)}"/>` : '';
    }).join('');
    const tt = `Sezóna ${s.rok}: ${fmt(s.hodnoceni)} hodnocení (${s.vysledky.map((v, k) => `stupeň ${k + 1}: ${fmt(v)}`).join(', ')}); lokalit se zákazem: ${s.lokality_zakaz}`;
    const xl = i % every === 0 || i === n - 1 ? `<text class="oz-axis-text" x="${(bx + bw / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle">${w < 420 ? `’${String(s.rok).slice(2)}` : s.rok}</text>` : '';
    return `<g><title>${esc(tt)}</title>${segs}${xl}</g>`;
  }).join('');
  const linePts = S.map((s, i) => [m.l + i * slot + slot / 2, yR(s.lokality_zakaz)]);
  const dots = linePts.map((p, i) => `<circle class="oz-ban-dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3"><title>${esc(`Sezóna ${S[i].rok}: ${S[i].lokality_zakaz} lokalit se zákazem`)}</title></circle>`).join('');
  const label = `Výsledky hodnocení koupacích vod po sezónách ${S[0].rok} až ${S.at(-1).rok}, ${pct ? 'podíl' : 'počet'} podle stupně 1 až 5, a počet lokalit se zákazem koupání.`;
  return `${svgOpen(w, H, label)}${grid}${bars}${polyline(linePts, 'oz-ban-line')}${dots}${rAxis}</svg>`;
}

export function koupaciProblemHtml(K) {
  const rows = K.problemove.map(p => `<tr><th scope="row">${esc(p.lokalita)}</th><td>${esc(krajName(p.kraj))}</td><td>${esc(p.typ || '')}</td>`
    + `<td class="num"><b>${fmt(p.sezony_se_zakazem)}</b></td><td class="num">${esc(p.posledni)}</td></tr>`).join('');
  return `<div class="oz-table-wrap"><table class="oz-table">
    <caption class="oz-sr">Lokality s nejvíce sezónami se zákazem koupání</caption>
    <thead><tr><th scope="col">Lokalita</th><th scope="col">Kraj</th><th scope="col">Typ</th><th scope="col" class="num">Sezón se zákazem</th><th scope="col" class="num">Naposledy</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

export function koupaciKrajeHtml(K) {
  const rows = KODY.map(k => ({ k, ...(K.kraje[k] || {}) })).filter(r => r.podil_nevhodna != null).sort((a, b) => b.podil_nevhodna - a.podil_nevhodna);
  const max = Math.max(...rows.map(r => r.podil_nevhodna), 1);
  const body = rows.map(r => `<tr><th scope="row">${esc(krajName(r.k))}</th>`
    + `<td class="num oz-ratio"><span class="oz-mini oz-mini-wide" aria-hidden="true"><span class="oz-mini-fill" style="width:${(r.podil_nevhodna / max * 100).toFixed(1)}%"></span></span><b>${fmt(r.podil_nevhodna, 1)} %</b></td>`
    + `<td class="num">${fmt(r.hodnoceni)}</td><td class="num">${fmt(r.lokality)}</td></tr>`).join('');
  const okno = K.okno_kraje;
  return `<div class="oz-table-wrap"><table class="oz-table">
    <caption class="oz-sr">Podíl hodnocení nevhodná nebo zákaz podle krajů, sezóny ${okno[0]} až ${okno.at(-1)}</caption>
    <thead><tr><th scope="col">Kraj</th><th scope="col" class="num">Hodnocení „nevhodná“ nebo „zákaz“</th><th scope="col" class="num">Hodnocení v oknu</th><th scope="col" class="num">Sledovaných lokalit</th></tr></thead>
    <tbody>${body}</tbody></table></div>
    <p class="oz-caption">Krajská čísla jsou za tři poslední sezóny dohromady (${okno[0]}–${okno.at(-1)}), protože v jednom kraji bývá jen málo lokalit. „Podíl“ je podíl rozborů, ne podíl lokalit.</p>`;
}

function initKoupaci(d) {
  const K = d.koupaci_vody;
  const root = document.getElementById('ozKoupaci');
  const last = K.serie.at(-1);
  root.innerHTML = `
    <div class="oz-controls">
      <div class="oz-seg" role="group" aria-label="Způsob zobrazení sloupců">
        <button type="button" class="oz-seg-btn" data-mode="abs" aria-pressed="true">Počty hodnocení</button>
        <button type="button" class="oz-seg-btn" data-mode="pct" aria-pressed="false">Podíly v %</button>
      </div>
    </div>
    <p class="oz-lead">V sezóně ${last.rok} bylo vyhodnoceno <strong>${fmt(last.hodnoceni)}</strong> rozborů, z toho ${fmt(last.vysledky[3] + last.vysledky[4])} s výsledkem nevhodná nebo zákaz (<strong>${fmt(last.podil_nevhodna, 1)} %</strong>). Zákaz koupání platil aspoň jednou na <strong>${fmt(last.lokality_zakaz)}</strong> lokalitách z ${fmt(last.lokality_hodnocene ?? K.lokality_celkem)}, které měly v sezóně aspoň jeden rozbor.</p>
    <div class="oz-legend" aria-label="Legenda stupňů hodnocení">
      ${KOUPACI_LABEL.map(l => `<span><i class="oz-sw oz-k oz-k${l.n}"></i>${esc(l.txt)}</span>`).join('')}
      <span><i class="oz-sw oz-sw-ban"></i>Lokality se zákazem (pravá osa)</span>
    </div>
    <div class="oz-chart" id="ozKoupaciChart"></div>
    <div class="oz-grid-2 oz-grid-wide-left">
      <div><h3 class="oz-h3">Opakovaně se zákazem</h3>${koupaciProblemHtml(K)}</div>
      <div><h3 class="oz-h3">Kraje</h3>${koupaciKrajeHtml(K)}</div>
    </div>
    <p class="oz-note">${K.serie[0].lokality_hodnocene && last.lokality_hodnocene ? `<strong>Starší sezóny nejsou plně srovnatelné.</strong> Geoportál má historii v podstatě jen pro lokality, které jsou v seznamu dnes, a jejich počet v datech roste: v sezóně ${K.serie[0].rok} má aspoň jeden rozbor ${fmt(K.serie[0].lokality_hodnocene)} lokalit, v sezóně ${last.rok} už ${fmt(last.lokality_hodnocene)}. Počet lokalit se zákazem proto srovnávejte s opatrností, podíl rozborů je spolehlivější. ` : ''}Tabulka vlevo řadí lokality podle počtu sezón, ve kterých platil zákaz aspoň jednou. Aktuální výsledky každé lokality na <a href="https://www.koupaci-vody.cz/" target="_blank" rel="noopener">www.koupaci-vody.cz</a>.</p>`;
  const st = { mode: 'abs' };
  const chart = mountChart(document.getElementById('ozKoupaciChart'), w => drawKoupaci(K, w, st.mode));
  root.querySelectorAll('.oz-seg-btn').forEach(b => b.addEventListener('click', () => {
    st.mode = b.dataset.mode;
    root.querySelectorAll('.oz-seg-btn').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.mode === st.mode)));
    chart.render(true);
  }));
}

// ───────────────────────── 4 · hluk ─────────────────────────

const HLUK_ZDROJ = { aglomerace: 'Aglomerace (všechny zdroje)', silnice: 'Hlavní silnice mimo aglomerace', zeleznice: 'Hlavní železnice mimo aglomerace' };

function kpi(value, label, sub = '') {
  return `<div class="oz-kpi"><div class="oz-kpi-v">${value}</div><div class="oz-kpi-l">${esc(label)}</div>${sub ? `<div class="oz-kpi-s">${sub}</div>` : ''}</div>`;
}

export function hlukHtml(H) {
  const cz = H.cz;
  const zdroje = Object.entries(cz.podle_zdroje).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: HLUK_ZDROJ[k] || k, value: v, text: `${fmt(v)} (${fmt((v / cz.ln55) * 100, 0)} %)` }));
  const kraje = KODY.map(k => ({ label: krajName(k), value: H.kraje[k]?.podil_ln55 ?? null, text: `${fmt(H.kraje[k]?.podil_ln55, 1)} %` })).sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  return `
    <div class="oz-kpis">
      ${kpi(`${fmt(cz.podil_ln55, 1)} %`, 'obyvatel spí v hluku 55 dB a víc (horní odhad)', `${fmt(cz.ln55)} lidí (noční ukazatel Ln, 22–6 h, ${H.kolo})`)}
      ${kpi(`${fmt(cz.podil_ldvn55, 1)} %`, 'obyvatel žije v hluku 55 dB a víc celodenně (horní odhad)', `${fmt(cz.ldvn55)} lidí (ukazatel Ldvn)`)}
      ${kpi(fmt(cz.skoly), 'školských zařízení v nočním hluku 55 dB a víc', '')}
      ${kpi(fmt(cz.zz), 'zdravotnických zařízení v nočním hluku 55 dB a víc', '')}
    </div>
    <div class="oz-grid-2">
      <div><h3 class="oz-h3">Kdo hluk způsobuje (lidé v nočním hluku 55 dB a víc)</h3>${barList(zdroje, { label: 'Zdroje nočního hluku' })}</div>
      <div><h3 class="oz-h3">Podíl obyvatel kraje v nočním hluku 55 dB a víc</h3>${barList(kraje, { marker: { value: cz.podil_ln55, label: `ČR: ${fmt(cz.podil_ln55, 1)} %` }, label: 'Podíl obyvatel v hluku podle krajů' })}</div>
    </div>
    <div class="oz-note oz-note-warn"><strong>Rozsah map je omezený.</strong> Strategické hlukové mapy pokrývají sedm aglomerací (Praha, Brno, Ostrava, Plzeň, Olomouc, Liberec a Ústí nad Labem s Teplicemi), kde počítají všechny zdroje včetně letišť a průmyslu, a mimo ně jen okolí hlavních silnic a hlavních železnic. Hluk z ostatních silnic a tratí v číslech není, takže na venkově je skutečná expozice vyšší. Praha vychází „hůř“ i proto, že je jako aglomerace mapována celá. <strong>Čísla jsou horní odhad:</strong> sčítáme lidi zasažené v aglomeracích, u silnic a u železnic, a kdo bydlí u silnice i u trati, je započten dvakrát. Hranice 55 dB není český hygienický limit, ale jedno z pětidecibelových pásem, ve kterých se počty zasažených vykazují podle evropské směrnice o hluku. Podíl je počet zasažených dělený počtem obyvatel kraje.</div>`;
}

// ───────────────────────── 5 · práce ─────────────────────────

const KAPITOLY = {
  I: 'Chemické látky', II: 'Fyzikální faktory', III: 'Nemoci dýchacích cest', IV: 'Kožní nemoci',
  V: 'Přenosné a parazitární', VI: 'Ostatní faktory',
};

export function drawOsoby(osoby, w) {
  const H = 190;
  const m = { l: 8, r: 8, t: 24, b: 24 };
  const pw = w - m.l - m.r;
  const ph = H - m.t - m.b;
  const max = Math.max(...osoby.map(o => o.value));
  const slot = pw / osoby.length;
  const bw = Math.min(54, slot * 0.64);
  const bars = osoby.map((o, i) => {
    const bh = (o.value / max) * ph;
    const bx = m.l + i * slot + (slot - bw) / 2;
    const by = m.t + ph - bh;
    return `<g><rect class="oz-ab${i === osoby.length - 1 ? ' oz-ab-last' : ''}" x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}"><title>${esc(`${o.year}: ${fmt(o.value)} osob`)}</title></rect>`
      + `<text class="oz-end-label oz-small" x="${(bx + bw / 2).toFixed(1)}" y="${(by - 5).toFixed(1)}" text-anchor="middle">${fmt(o.value / 1000, 0)} tis.</text>`
      + `<text class="oz-axis-text" x="${(bx + bw / 2).toFixed(1)}" y="${H - 7}" text-anchor="middle">${o.year}</text></g>`;
  }).join('');
  return `${svgOpen(w, H, `Počet lidí v rizikové práci: ${osoby.map(o => `${o.year} ${fmt(o.value)}`).join(', ')}`)}${bars}</svg>`;
}

export function faktorySpark(vals) {
  const w = 64; const h = 18;
  const max = Math.max(...vals, 1);
  const min = Math.min(...vals);
  const span = Math.max(1, max - min);
  const pts = vals.map((v, i) => `${(2 + (i / Math.max(1, vals.length - 1)) * (w - 4)).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`).join(' ');
  return `<svg class="oz-spark oz-spark-mini" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false"><polyline class="oz-spark-line" points="${pts}" fill="none"/></svg>`;
}

export function faktoryHtml(kapr) {
  const rows = kapr.faktory.filter(f => f.celkem.length);
  const max = Math.max(...rows.map(f => f.celkem.at(-1).value), 1);
  const y0 = rows[0].celkem[0].year;
  const y1 = rows[0].celkem.at(-1).year;
  const body = rows.map(f => {
    const a = f.celkem[0].value;
    const b = f.celkem.at(-1).value;
    const ch = a > 0 ? ((b - a) / a) * 100 : null;
    return `<tr><th scope="row">${esc(f.faktor)}</th>`
      + `<td class="num oz-ratio"><span class="oz-mini oz-mini-wide" aria-hidden="true"><span class="oz-mini-fill" style="width:${((b / max) * 100).toFixed(1)}%"></span></span><b>${fmt(b)}</b></td>`
      + `<td class="oz-spark-cell">${faktorySpark(f.celkem.map(p => p.value))}</td>`
      + `<td class="num">${ch == null ? '—' : `${fmtSigned(ch, Math.abs(ch) < 10 ? 1 : 0)} %`}</td></tr>`;
  }).join('');
  return `<div class="oz-table-wrap"><table class="oz-table">
    <caption class="oz-sr">Rizikové faktory podle počtu exponovaných osob v roce ${y1}</caption>
    <thead><tr><th scope="col">Faktor</th><th scope="col" class="num">Osob v ${y1}</th><th scope="col"><span class="oz-sr">Vývoj</span><span aria-hidden="true">${y0}–${y1}</span></th><th scope="col" class="num">Změna od ${y0}</th></tr></thead>
    <tbody>${body}</tbody></table></div>`;
}

const NACE_SKIP = new Set(['kod', 'nazev', 'Průměrný počet exponovaných osob celkem']);

export function naceHtml(kapr) {
  const rows = kapr.nace.map(r => {
    const celkem = r['Průměrný počet exponovaných osob celkem'] || 0;
    const top = Object.entries(r).filter(([k, v]) => !NACE_SKIP.has(k) && Number(v) > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return { kod: r.kod, nazev: sentenceCase(r.nazev), celkem, top };
  }).sort((a, b) => b.celkem - a.celkem);
  const max = Math.max(...rows.map(r => r.celkem), 1);
  const body = rows.map(r => `<tr><th scope="row"><span class="oz-nace-k">${esc(r.kod)}</span> ${esc(r.nazev)}</th>`
    + `<td class="num oz-ratio"><span class="oz-mini oz-mini-wide" aria-hidden="true"><span class="oz-mini-fill" style="width:${((r.celkem / max) * 100).toFixed(1)}%"></span></span><b>${fmt(r.celkem)}</b></td>`
    + `<td>${r.top.length ? r.top.map(([k, v]) => `<span class="oz-chip">${esc(k)} <b>${fmt(v)}</b></span>`).join(' ') : '—'}</td></tr>`).join('');
  return `<div class="oz-table-wrap oz-scroll-y"><table class="oz-table">
    <caption class="oz-sr">Odvětví NACE podle počtu exponovaných osob a tři nejčastější faktory</caption>
    <thead><tr><th scope="col">Odvětví (NACE)</th><th scope="col" class="num">Průměrný počet exponovaných osob</th><th scope="col">Tři nejčastější faktory (počet osob)</th></tr></thead>
    <tbody>${body}</tbody></table></div>`;
}

export function drawKapitola(kap, w, hl) {
  const H = 96;
  const m = { l: 6, r: 6, t: 8, b: 16 };
  const pts = kap.abs;
  const max = Math.max(...pts.map(p => p.value), 1);
  const x = i => m.l + (i / Math.max(1, pts.length - 1)) * (w - m.l - m.r);
  const y = v => H - m.b - (v / max) * (H - m.t - m.b);
  const line = polyline(pts.map((p, i) => [x(i), y(p.value)]), hl ? 'oz-line-cur' : 'oz-line-prev oz-line-dark');
  const area = `<polygon class="oz-spark-area" points="${m.l},${H - m.b} ${pts.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')} ${x(pts.length - 1).toFixed(1)},${H - m.b}"/>`;
  const lastP = pts.at(-1);
  return `<svg class="oz-svg" viewBox="0 0 ${w} ${H}" role="img" aria-label="${esc(`Kapitola ${kap.kapitola}: ${pts[0].year} ${fmt(pts[0].value)}, ${lastP.year} ${fmt(lastP.value)} případů, nejvíce ${fmt(max)}`)}" focusable="false">`
    + `${area}${line}<circle class="oz-dot-cur" cx="${x(pts.length - 1).toFixed(1)}" cy="${y(lastP.value).toFixed(1)}" r="3"/>`
    + `<text class="oz-axis-text" x="${m.l}" y="${H - 3}">${pts[0].year}</text><text class="oz-axis-text" x="${w - m.r}" y="${H - 3}" text-anchor="end">${lastP.year}</text></svg>`;
}

function initPrace(d) {
  const { kapr, nrnp } = d.prace;
  const root = document.getElementById('ozPrace');
  const o = kapr.osoby;
  const first = o[0];
  const lastO = o.at(-1);
  const ch = ((lastO.value - first.value) / first.value) * 100;
  // NRNP může chybět (výpadek zdroje bez předchozího snímku); KAPR se vykreslí i tak.
  const nrKraje = nrnp ? KODY.map(k => ({ label: krajName(k), value: nrnp.kraje[k]?.neinfekcni ?? null, text: fmt(nrnp.kraje[k]?.neinfekcni, 1) })).sort((a, b) => (b.value ?? -1) - (a.value ?? -1)) : [];
  const nrCz = nrnp?.neinfekcni_cz?.at(-1);
  root.innerHTML = `
    <h3 class="oz-h3">Kolik lidí pracuje v rizikové práci</h3>
    <p class="oz-lead"><strong>${fmt(lastO.value)}</strong> lidí v roce ${lastO.year} pracovalo v kategoriích prací 2R, 3 a 4 (${kapr.muzi != null ? `${fmt(kapr.muzi)} mužů a ${fmt(kapr.zeny)} žen` : 'muži a ženy'}). Od roku ${first.year} se počet změnil o ${fmtSigned(ch, 1)} %. O zařazení do kategorií 3 a 4 rozhoduje krajská hygienická stanice a každý člověk se počítá jednou, i když je vystaven více faktorům.</p>
    <div class="oz-chart" id="ozOsobyChart"></div>
    <h3 class="oz-h3">Čemu jsou vystaveni</h3>
    ${faktoryHtml(kapr)}
    <p class="oz-caption">Počty podle faktorů se překrývají: jeden člověk může být vystaven více faktorům, proto je nelze sčítat.</p>
    <h3 class="oz-h3">V kterých odvětvích</h3>
    ${naceHtml(kapr)}
    ${nrnp ? `    <h3 class="oz-h3">Nemoci z povolání</h3>
    <div class="oz-grid-2">
      <div>
        <h4 class="oz-h4">Neinfekční nemoci z povolání podle kraje, ${nrnp.posledni_rok}</h4>
        ${barList(nrKraje, { marker: nrCz ? { value: nrCz.value, label: `ČR (${nrCz.year}): ${fmt(nrCz.value, 1)}` } : null, label: 'Neinfekční nemoci z povolání podle krajů' })}
        <p class="oz-caption">Případy na 100 tis. pojištěnců. Kraj je místo vzniku nemoci, ne bydliště. Počty pojištěnců v krajích od roku 2024 nejsou dostupné a ÚZIS je odhaduje ze zaměstnanosti podle výběrového šetření pracovních sil, krajské hodnoty jsou proto méně přesné než celostátní.</p>
      </div>
      <div>
        <h4 class="oz-h4">Vývoj podle kapitol seznamu nemocí z povolání</h4>
        <div class="oz-kap-grid">
          ${nrnp.kapitoly.map(k => `<figure class="oz-kap${k.kapitola === 'V' ? ' oz-kap-v' : ''}"><figcaption><b>${esc(k.kapitola)}</b> ${esc(KAPITOLY[k.kapitola] || '')}<span class="oz-kap-last">${fmt(k.abs.at(-1)?.value)} v ${k.abs.at(-1)?.year}</span></figcaption><div class="oz-chart" data-kap="${esc(k.kapitola)}"></div></figure>`).join('')}
        </div>
        <p class="oz-caption">Počet hlášených případů ročně; každý graf má vlastní svislou osu. Kapitola V (přenosné a parazitární nemoci) je od roku 2021 zkreslená případy covidu-19, které se hlásí i zpětně; naprostá většina jich připadá na zdravotní a sociální péči.</p>
      </div>
    </div>` : ''}`;
  mountChart(document.getElementById('ozOsobyChart'), w => drawOsoby(o, w));
  if (nrnp) root.querySelectorAll('[data-kap]').forEach(el => {
    const kap = nrnp.kapitoly.find(k => k.kapitola === el.dataset.kap);
    if (kap?.abs?.length) mountChart(el, w => drawKapitola(kap, w, kap.kapitola === 'V'));
  });
}

// ───────────────────────── 6 · voda ─────────────────────────

export function vodaHtml(V) {
  const y = V.roky.at(-1);
  const py = V.roky.length > 1 ? V.roky.at(-2) : null;
  const build = (src, label) => {
    const rows = KODY.map(k => {
      const v = src[k]?.[y];
      const p = py ? src[k]?.[py] : null;
      const dlt = v != null && p != null ? v - p : null;
      return { k, v, text: `${fmt(v, 1)} %${dlt != null ? ` (${fmtSigned(dlt, 1)})` : ''}` };
    }).sort((a, b) => (a.v ?? 999) - (b.v ?? 999));
    return barList(rows.map(r => ({ label: krajName(r.k), value: r.v, text: r.text })), {
      max: 100, marker: src.CZ?.[y] != null ? { value: src.CZ[y], label: `ČR: ${fmt(src.CZ[y], 1)} %` } : null, label,
    });
  };
  return `
    <div class="oz-grid-2">
      <div><h3 class="oz-h3">Obyvatelé zásobovaní z veřejného vodovodu, ${esc(y)}</h3>${build(V.vodovod, 'Podíl obyvatel zásobovaných z vodovodu podle krajů')}</div>
      <div><h3 class="oz-h3">Obyvatelé napojení na kanalizaci s čistírnou (ČOV), ${esc(y)}</h3>${build(V.cov, 'Podíl obyvatel napojených na kanalizaci s ČOV podle krajů')}</div>
    </div>
    <p class="oz-caption">Kraje jsou řazeny od nejnižšího podílu. V závorce je změna proti roce ${esc(py || '')} v procentních bodech. Podíl obyvatel zásobovaných z vodovodu nic neříká o kvalitě vody, jen o tom, kolik lidí na vodovod dosáhne.</p>`;
}

// ───────────────────────── 7 · matice ─────────────────────────

const MATICE_SHORT = {
  klistova_encefalitida_kraje: 'Klíšťová encefalitida',
  hepatitida_a_incidence_kraje: 'Hepatitida A',
  salmoneloza_incidence_kraje: 'Salmonelóza',
  strevni_infekce_bakterialni_incidence_kraje: 'Bakteriální střevní infekce',
  lymeska_borelioza_incidence_kraje: 'Lymeská borelióza',
  koupaci_vody_nevhodna_podil_kraje: 'Koupací vody: nevhodná',
  hluk_noc_55db_podil_kraje: 'Noční hluk 55 dB+',
  vodovod_podil_obyvatel_kraje: 'Vodovod',
  cov_podil_obyvatel_kraje: 'Čistírny (ČOV)',
};

/** Pořadí, od kterého kraj počítáme do „horší třetiny" (shodně s build_ochrana_zdravi.js). */
export const horsiOd = z => Math.ceil((z * 2) / 3) + 1;

export function maticeHtml(M, sort) {
  const U = M.ukazatele;
  const ids = KODY.filter(k => M.kraje[k]);
  const cell = (k, u) => M.kraje[k].hodnoty[u.id];
  const keyOf = k => {
    if (sort.key === 'kraj') return M.kraje[k].nazev;
    if (sort.key === 'horsi') return M.kraje[k].horsi_tretina;
    return cell(k, { id: sort.key })?.poradi ?? 99;
  };
  const sorted = [...ids].sort((a, b) => {
    const ka = keyOf(a); const kb = keyOf(b);
    const c = typeof ka === 'string' ? ka.localeCompare(kb, 'cs') : ka - kb;
    return (sort.dir === 'desc' ? -c : c) || a.localeCompare(b);
  });
  const th = (key, label, sub = '', cls = '') => {
    const act = sort.key === key;
    return `<th scope="col" class="${cls}" aria-sort="${act ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}">`
      + `<button type="button" class="oz-sort" data-sort="${esc(key)}"><span>${esc(label)}</span>${sub ? `<span class="oz-th-sub">${esc(sub)}</span>` : ''}<span class="oz-sort-i" aria-hidden="true">${act ? (sort.dir === 'asc' ? '▲' : '▼') : ''}</span></button></th>`;
  };
  const head = th('kraj', 'Kraj') + U.map(u => th(u.id, MATICE_SHORT[u.id] || u.nazev, `${u.rok}`, 'oz-col')).join('') + th('horsi', 'V horší třetině', '', 'oz-col oz-col-sum');
  const body = sorted.map(k => {
    const tds = U.map(u => {
      const c = cell(k, u);
      if (!c) return '<td class="oz-m-na">—</td>';
      const t = c.z > 1 ? (c.poradi - 1) / (c.z - 1) : 0;
      return `<td class="oz-m" style="--t:${t.toFixed(3)}" title="${esc(`${krajName(k)}: ${fmtAuto(c.hodnota)} ${u.jednotka}; ${c.poradi}. z ${c.z}`)}"><span class="oz-m-v">${fmtAuto(c.hodnota)}</span><span class="oz-m-r">${c.poradi}.</span></td>`;
    }).join('');
    const hz = M.kraje[k];
    return `<tr><th scope="row">${esc(hz.nazev)}</th>${tds}<td class="oz-m-sum"><b>${hz.horsi_tretina}</b> z ${hz.ukazatelu}</td></tr>`;
  }).join('');
  return `<div class="oz-table-wrap oz-matice-wrap"><table class="oz-table oz-matice">
    <caption class="oz-sr">Kraje a jejich pořadí v jednotlivých ukazatelích; zelená je lepší pořadí, červená horší</caption>
    <thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function initMatice(d) {
  const M = d.matice;
  const root = document.getElementById('ozMatice');
  const zz = Math.max(14, ...Object.values(M.kraje).flatMap(k => Object.values(k.hodnoty).map(h => h.z)));
  const sort = { key: 'kraj', dir: 'asc' };
  root.innerHTML = `
    <div class="oz-matice-legend" aria-hidden="true"><span>nejlepší pořadí</span><i class="oz-grad"></i><span>nejhorší pořadí</span></div>
    <div id="ozMaticeTable"></div>
    <p class="oz-caption">Každá buňka ukazuje hodnotu a pořadí kraje (1. = nejlepší). Poslední sloupec počítá, v kolika ukazatelích je kraj mezi horšími třetinou krajů (pořadí ${horsiOd(zz)}. až ${zz}.). Kliknutím na záhlaví tabulku seřadíte.</p>
    <p class="oz-note"><strong>Tohle není složený index.</strong> Ukazatele mají různé jednotky (případy na 100 tis., procenta obyvatel, procenta rozborů) a nesouměřitelné riziko: jedna klíšťová encefalitida se nerovná jednomu procentu lidí napojených na čistírnu. Součet nebo průměr pořadí by vytvořil jedno hezké číslo, které neříká nic, a navíc by záviselo na tom, které ukazatele jsme do tabulky vybrali. Proto tu je jen pořadí v každém ukazateli zvlášť a prostý počet „horších třetin“. Malé rozdíly mezi sousedními pořadími mohou být šum, hlavně u vzácných nemocí.</p>`;
  const target = document.getElementById('ozMaticeTable');
  const render = () => {
    target.innerHTML = maticeHtml(M, sort);
    target.querySelectorAll('.oz-sort').forEach(b => b.addEventListener('click', () => {
      const key = b.dataset.sort;
      if (sort.key === key) sort.dir = sort.dir === 'asc' ? 'desc' : 'asc';
      else { sort.key = key; sort.dir = key === 'horsi' ? 'desc' : 'asc'; }
      render();
      target.querySelector(`.oz-sort[data-sort="${CSS.escape(key)}"]`)?.focus();
    }));
  };
  render();
}

// ───────────────────────── 8 · souvislosti ─────────────────────────

export const Q_SIG = 0.1;

export const cleanName = n => String(n || '').replace(/\s*\(kraj bydliště\)/, '').replace(/\s+na 100 tis\. obyvatel/, '').replace(/\s*\(SHM 2022\)/, '');

export function souvislostiBanner(S) {
  const top = S.pary.slice(0, 15);
  const sig = S.pary.filter(p => p.q < Q_SIG);
  const minQ = Math.min(...S.pary.map(p => p.q));
  if (!sig.length) {
    return `<div class="oz-verdict oz-verdict-none" role="note"><strong>Po korekci na mnohonásobné testování neobstojí žádná krajská souvislost.</strong>
      Testovali jsme ${fmt(S.testovano)} dvojic ukazatelů; i ta nejsilnější z nich má q-hodnotu ${fmt(minQ, 2)}, tedy jistě nad hranicí ${fmt(Q_SIG, 1)}. Při takovém množství testů by se podobně silné korelace objevily i náhodou.
      <br>Korelace přes ${top[0]?.n ?? 14} krajů navíc nejsou důkaz příčiny: hrozí ekologický klam (co platí pro kraje, nemusí platit pro lidi v nich) a společné příčiny, například chudoba, věk nebo urbanizace, které stojí za oběma ukazateli zároveň.</div>`;
  }
  return `<div class="oz-verdict oz-verdict-some" role="note"><strong>${fmt(sig.length)} ${sig.length === 1 ? 'dvojice obstála' : sig.length < 5 ? 'dvojice obstály' : 'dvojic obstálo'} po korekci na mnohonásobné testování</strong> (q &lt; ${fmt(Q_SIG, 1)}), z ${fmt(S.testovano)} testovaných.
    I tak jde o korelaci přes ${top[0]?.n ?? 14} krajů, ne o důkaz příčiny: hrozí ekologický klam a společné příčiny, například chudoba, věk nebo urbanizace.</div>`;
}

export function souvislostiTable(S, selected) {
  const top = S.pary.slice(0, 15);
  const body = top.map((p, i) => {
    const sig = p.q < Q_SIG;
    return `<tr class="${sig ? 'oz-sig' : 'oz-dim'}${i === selected ? ' is-selected' : ''}">`
      + `<th scope="row"><button type="button" class="oz-pair-btn" data-pair="${i}" aria-pressed="${i === selected}" title="${esc(`${p.a_nazev} × ${p.b_nazev}`)}">${esc(cleanName(p.a_nazev))} <span class="oz-x">×</span> ${esc(cleanName(p.b_nazev))}</button></th>`
      + `<td class="num">${fmt(p.rho, 2)}</td><td class="num">${fmt(p.p, 4)}</td><td class="num"><b>${fmt(p.q, 3)}</b></td></tr>`;
  }).join('');
  return `<div class="oz-table-wrap"><table class="oz-table oz-pairs">
    <caption class="oz-sr">Nejsilnější dvojice ukazatelů podle Spearmanova koeficientu</caption>
    <thead><tr><th scope="col">Dvojice ukazatelů (klikněte pro graf)</th><th scope="col" class="num">rho</th><th scope="col" class="num">p</th><th scope="col" class="num">q</th></tr></thead>
    <tbody>${body}</tbody></table></div>`;
}

/** Bodový graf jednoho páru; points: [{k, x, y}] */
export function drawScatter(pair, pts, w, units) {
  const H = w < 480 ? 300 : 340;
  const m = { l: 52, r: 16, t: 14, b: 44 };
  const pw = w - m.l - m.r;
  const ph = H - m.t - m.b;
  const ext = a => { const lo = Math.min(...a); const hi = Math.max(...a); const pad = (hi - lo || Math.abs(hi) || 1) * 0.08; return [lo - pad, hi + pad]; };
  const [x0, x1] = ext(pts.map(p => p.x));
  const [y0, y1] = ext(pts.map(p => p.y));
  const sx = v => m.l + ((v - x0) / (x1 - x0)) * pw;
  const sy = v => m.t + ph - ((v - y0) / (y1 - y0)) * ph;
  const tick = (lo, hi, n) => Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n);
  const dec = (lo, hi) => ((hi - lo) / 4 >= 10 ? 0 : (hi - lo) / 4 >= 1 ? 1 : 2);
  const dx = dec(x0, x1); const dy = dec(y0, y1);
  const grid = tick(y0, y1, 4).map(t => `<line class="oz-grid" x1="${m.l}" x2="${w - m.r}" y1="${sy(t).toFixed(1)}" y2="${sy(t).toFixed(1)}"/><text class="oz-axis-text" x="${m.l - 6}" y="${(sy(t) + 4).toFixed(1)}" text-anchor="end">${fmt(t, dy)}</text>`).join('')
    + tick(x0, x1, 4).map(t => `<line class="oz-tick" x1="${sx(t).toFixed(1)}" x2="${sx(t).toFixed(1)}" y1="${m.t + ph}" y2="${m.t + ph + 4}"/><text class="oz-axis-text" x="${sx(t).toFixed(1)}" y="${m.t + ph + 17}" text-anchor="middle">${fmt(t, dx)}</text>`).join('');
  const dots = pts.map(p => `<g><circle class="oz-sc-dot" cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="5"><title>${esc(`${krajName(p.k)}: ${fmtAuto(p.x)} / ${fmtAuto(p.y)}`)}</title></circle>`
    + `<text class="oz-sc-label" x="${(sx(p.x) + 7).toFixed(1)}" y="${(sy(p.y) + 4).toFixed(1)}">${esc(KRAJ_ZKRATKA[p.k] || p.k)}</text></g>`).join('');
  const ax = `${esc(cleanName(pair.a_nazev))}${units.a ? ` (${esc(units.a)})` : ''}`;
  const ay = `${esc(cleanName(pair.b_nazev))}${units.b ? ` (${esc(units.b)})` : ''}`;
  return `${svgOpen(w, H, `Bodový graf: ${cleanName(pair.a_nazev)} (vodorovně) a ${cleanName(pair.b_nazev)} (svisle), jeden bod je jeden kraj; Spearmanovo rho ${fmt(pair.rho, 2)}`)}
    ${grid}${dots}
    <text class="oz-axis-title" x="${m.l + pw / 2}" y="${H - 6}" text-anchor="middle">${trimLabel(ax, w < 480 ? 46 : 80)}</text>
    <text class="oz-axis-title" transform="translate(12 ${m.t + ph / 2}) rotate(-90)" text-anchor="middle">${trimLabel(ay, w < 480 ? 36 : 56)}</text>
  </svg>`;
}

const trimLabel = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function initSouvislosti(d) {
  const S = d.souvislosti;
  const root = document.getElementById('ozSouvislosti');
  const st = { sel: 0, regions: null, err: false };
  root.innerHTML = `
    <p class="oz-caption oz-method"><strong>Metoda.</strong> ${esc(S.metoda)} Otestováno bylo ${fmt(S.testovano)} dvojic, každá aspoň s jedním ukazatelem z této stránky.</p>
    ${souvislostiBanner(S)}
    <div class="oz-grid-2 oz-grid-wide-left">
      <div id="ozPairs"></div>
      <div>
        <h3 class="oz-h3" id="ozScatterH">Jeden bod je jeden kraj</h3>
        <p class="oz-caption" id="ozScatterInfo"></p>
        <div class="oz-chart" id="ozScatter"></div>
        <div id="ozScatterTable"></div>
      </div>
    </div>
    <p class="oz-caption">Zvýrazněné řádky mají q &lt; ${fmt(Q_SIG, 1)}, šedé jsou po korekci nerozlišitelné od náhody. Zobrazeno je ${fmt(Math.min(15, S.pary.length))} nejsilnějších dvojic podle |rho|. q-hodnota říká, jaký podíl takto označených nálezů by mohl být falešný.</p>`;
  const pairsEl = document.getElementById('ozPairs');
  let scatterRec = null;
  const getPts = pair => {
    if (!st.regions) return null;
    const A = st.regions.find(x => x.id === pair.a);
    const B = st.regions.find(x => x.id === pair.b);
    if (!A || !B) return null;
    const pts = KODY.map(k => ({ k, x: A.regions.find(r => r.code === k)?.value, y: B.regions.find(r => r.code === k)?.value })).filter(p => p.x != null && p.y != null);
    return { pts, units: { a: A.unit, b: B.unit }, A, B };
  };
  const renderRight = () => {
    const pair = S.pary[st.sel];
    const info = document.getElementById('ozScatterInfo');
    const tbl = document.getElementById('ozScatterTable');
    const host = document.getElementById('ozScatter');
    const g = getPts(pair);
    info.innerHTML = `<strong>${esc(cleanName(pair.a_nazev))}</strong> × <strong>${esc(cleanName(pair.b_nazev))}</strong>: Spearmanovo rho ${fmt(pair.rho, 2)}, p = ${fmt(pair.p, 4)}, q = ${fmt(pair.q, 3)}.`;
    if (!g) {
      host.innerHTML = st.err
        ? '<p class="oz-note">Data krajů pro graf se nepodařilo načíst.</p>'
        : '<p class="oz-loading">Načítám data krajů…</p>';
      tbl.innerHTML = '';
      scatterRec = null;
      return;
    }
    if (!scatterRec) {
      scatterRec = mountChart(host, w => { const gg = getPts(S.pary[st.sel]); return gg ? drawScatter(S.pary[st.sel], gg.pts, w, gg.units) : ''; });
    } else scatterRec.render(true);
    tbl.innerHTML = `<details class="oz-datatable"><summary>Data grafu jako tabulka</summary><div class="oz-table-wrap"><table class="oz-table oz-table-num">
      <thead><tr><th scope="col">Kraj</th><th scope="col">${esc(cleanName(pair.a_nazev))}</th><th scope="col">${esc(cleanName(pair.b_nazev))}</th></tr></thead>
      <tbody>${g.pts.map(p => `<tr><th scope="row">${esc(krajName(p.k))}</th><td>${fmtAuto(p.x)}</td><td>${fmtAuto(p.y)}</td></tr>`).join('')}</tbody></table></div></details>`;
  };
  const renderLeft = () => {
    pairsEl.innerHTML = souvislostiTable(S, st.sel);
    pairsEl.querySelectorAll('.oz-pair-btn').forEach(b => b.addEventListener('click', () => {
      st.sel = Number(b.dataset.pair);
      renderLeft();
      pairsEl.querySelector(`.oz-pair-btn[data-pair="${st.sel}"]`)?.focus();
      scatterRec = null;
      document.getElementById('ozScatter').innerHTML = '';
      renderRight();
    }));
  };
  renderLeft();
  renderRight();
  fetch('data/regions.json')
    .then(r => { if (!r.ok) throw new Error(`regions.json HTTP ${r.status}`); return r.json(); })
    .then(j => { st.regions = j.datasets || []; scatterRec = null; renderRight(); })
    .catch(() => { st.err = true; renderRight(); });
}

// ───────────────────────── 0 · co se děje (Týdenní monitoring MZd) ─────────────────────────

const fmtDen = (iso) => {
  const [y, m, d] = String(iso ?? '').split('-').map(Number);
  return Number.isFinite(d) ? `${d}. ${m}. ${y}` : '';
};

/** Okénko s posledním číslem bulletinu MZd a archivem starších čísel (data/zpravy-mzd.json). */
export function coSeDejeHtml(idx) {
  const cisla = idx?.cisla || [];
  if (!cisla.length) return '<p class="oz-caption">Zatím tu není žádné číslo bulletinu.</p>';
  const [z, ...starsi] = cisla;
  const rozbory = (r) => (r?.length
    ? `<p class="oz-cd-rozbor"><strong>Náš rozbor:</strong> ${r.map(a => `<a href="${esc(a.url)}">${esc(a.nazev)}</a>`).join(' · ')}</p>` : '');
  return `
    <article class="oz-cd-box" aria-labelledby="ozCdH">
      <p class="oz-cd-kicker">Týdenní monitoring zdravotních hrozeb · Ministerstvo zdravotnictví</p>
      <h3 class="oz-cd-h" id="ozCdH"><a href="${esc(z.prepis)}">${esc(z.tydny)}</a></h3>
      <p class="oz-cd-meta">Vydáno ${esc(fmtDen(z.vydano))}${z.obdobi ? ` · období ${esc(z.obdobi)}` : ''} · ${esc(String(z.stran))} stran</p>
      ${z.hlavni ? `<p class="oz-cd-hlavni"><span class="oz-cd-label">Hlavní téma</span> ${esc(z.hlavni)}</p>` : ''}
      <h4 class="oz-cd-h4">Témata čísla</h4>
      <ol class="oz-cd-temata">${z.temata.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
      <p class="oz-cd-odkazy">
        <a class="oz-zp-btn" href="${esc(z.prepis)}">Celý přepis</a>
        <a class="oz-zp-btn oz-zp-btn-2" href="${esc(z.pdf_url)}" target="_blank" rel="noopener">Originál PDF na mzd.gov.cz</a>
        <a class="oz-zp-btn oz-zp-btn-2" href="${esc(z.clanek_url)}" target="_blank" rel="noopener">Číslo na webu MZd</a>
      </p>
      ${rozbory(z.rozbory)}
      <p class="oz-cd-dik"><strong>Díky, ministerstvo.</strong> Bulletin každý týden připravuje Operační centrum pro mimořádné události
        ve veřejném zdraví Ministerstva zdravotnictví. Shrnuje, co se děje s infekcemi v Česku, v Evropě a ve světě, a říká, co to znamená pro nás.
        Text je jeho dílo. My ho jen přepisujeme z PDF, aby šel číst na mobilu, hledat a odkazovat na konkrétní stránku. Při jakémkoli rozdílu platí originál.</p>
    </article>
    ${starsi.length ? `<details class="oz-cd-archiv"><summary>Starší čísla (${starsi.length})</summary>
      <ul class="oz-cd-list">${starsi.map(c => `<li>
        <a href="${esc(c.prepis)}"><strong>${esc(c.tydny)}</strong></a>
        <span class="oz-cd-meta"> · vydáno ${esc(fmtDen(c.vydano))}</span>
        <span class="oz-cd-list-temata">${esc(c.temata.join(' · '))}</span>
        <span class="oz-cd-list-odkazy"><a href="${esc(c.pdf_url)}" target="_blank" rel="noopener">PDF</a> · <a href="${esc(c.clanek_url)}" target="_blank" rel="noopener">web MZd</a>${(c.rozbory || []).map(a => ` · <a href="${esc(a.url)}">náš rozbor</a>`).join('')}</span>
      </li>`).join('')}</ul></details>` : ''}
    <p class="oz-caption">Další pravidelné zprávy o infekcích:
      <a href="https://szu.gov.cz/zpravy-chripka-sars-cov-2-ari-ili/" target="_blank" rel="noopener">týdenní zprávy SZÚ o chřipce, covidu a ARI</a> ·
      <a href="https://szu.gov.cz/publikace-szu/data/infekce-v-cr/" target="_blank" rel="noopener">měsíční tabulky Infekce v ČR (SZÚ)</a> ·
      <a href="https://www.ecdc.europa.eu/en/publications-and-data/monitoring/weekly-threats-reports" target="_blank" rel="noopener">týdenní přehled hrozeb ECDC</a> ·
      <a href="${esc(idx.zdroj?.url || '')}" target="_blank" rel="noopener">všechna čísla bulletinu na mzd.gov.cz</a>.</p>`;
}

// ───────────────────────── 9 · chybí ─────────────────────────

export function chybiHtml(items) {
  return `<div class="oz-gaps">${items.map(c => `<article class="oz-gap">
    <h3 class="oz-gap-h">${esc(c.co)}</h3>
    <dl class="oz-gap-dl">
      <div><dt>Kdo to má</dt><dd>${esc(c.kdo)}</dd></div>
      <div><dt>Stav</dt><dd>${esc(c.stav)}</dd></div>
    </dl></article>`).join('')}</div>`;
}

// ───────────────────────── 10 · zdroje ─────────────────────────

export const KARTY = [
  'klistova_encefalitida', 'spalnicky', 'hepatitida_a_incidence', 'salmoneloza_incidence', 'strevni_infekce_bakterialni_incidence',
  'lymeska_borelioza_incidence', 'koupaci_vody_nevhodna_podil', 'koupaci_vody_zakazy', 'ari_sezonni_vrchol', 'chripka_ili_sezonni_vrchol',
  'hluk_noc_55db_podil', 'hluk_noc_skoly_zz', 'rizikova_prace_osoby', 'vodovod_podil_obyvatel', 'cov_podil_obyvatel', 'nemoci_z_povolani_neinfekcni',
];

export function zdrojeHtml(d, names) {
  const src = Object.values(d.zdroje || {}).map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></li>`).join('');
  const karty = KARTY.map(id => `<li><a href="indicator.html?id=${encodeURIComponent(id)}">${esc(names[id] || id)}</a></li>`).join('');
  const chyby = Array.isArray(d.chyby_zdroju) && d.chyby_zdroju.length
    ? `<div class="oz-note oz-note-warn"><strong>Při posledním sběru se nepodařilo načíst:</strong> ${d.chyby_zdroju.map(c => esc(typeof c === 'string' ? c : JSON.stringify(c))).join('; ')}. Příslušné části stránky ukazují poslední úspěšně načtená data.</div>`
    : '';
  return `
    <div class="oz-grid-2">
      <div><h3 class="oz-h3">Zdroje dat</h3><ul class="oz-list">${src}</ul></div>
      <div><h3 class="oz-h3">Metodické karty indikátorů</h3><ul class="oz-list oz-list-cols">${karty}</ul></div>
    </div>
    ${chyby}
    <h3 class="oz-h3">Limity, které je dobré mít na paměti</h3>
    <ul class="oz-list oz-limits">
      <li><strong>Hlášení není výskyt.</strong> Počet hlášených infekcí závisí na tom, kolik se testuje a jak důsledně se hlásí. Změna systému hlášení se v datech projeví jako skok.</li>
      <li><strong>Malá čísla.</strong> U vzácných nemocí a v malých krajích rozhodují jednotky případů. Meziroční kolísání tam nemusí nic znamenat.</li>
      <li><strong>Různé území.</strong> Infekce jsou podle bydliště, nemoci z povolání podle místa vzniku, hluk podle mapovaných území. Čísla z různých částí stránky nejsou přímo srovnatelná.</li>
      <li><strong>Kraje nejsou lidé.</strong> Srovnání čtrnácti krajů nedokazuje nic o příčinách ani o jednotlivcích.</li>
      <li><strong>Co tu chybí.</strong> Jakost pitné vody, výkon hygienického dozoru, legionely a kategorizace prací po krajích jsou v sekci o nezveřejňovaných datech.</li>
    </ul>
    <p class="oz-caption">Čísla na stránce se načítají ze souboru <code>data/ochrana-zdravi.json</code>, který ze zdrojů vytváří skript <code>ingest/build_ochrana_zdravi.js</code>.</p>`;
}

// ───────────────────────── start ─────────────────────────

function safe(name, fn) {
  try { fn(); } catch (e) {
    console.error(`ochrana-zdravi: ${name} selhalo`, e);
    const host = document.getElementById(name);
    if (host) host.innerHTML = renderErrorState('Tuto část se nepodařilo vykreslit.', e);
  }
}

async function init() {
  if (typeof window === 'undefined') return;
  renderModuleNav('ochrana-zdravi');
  renderMastheadDate();
  renderFooter();
  injectScrollToTop();
  // Okénko „Co se děje“ má vlastní data a nečeká na ochrana-zdravi.json.
  fetch('data/zpravy-mzd.json')
    .then(r => { if (!r.ok) throw new Error(`zpravy-mzd.json HTTP ${r.status}`); return r.json(); })
    .then(idx => safe('ozCoSeDeje', () => { document.getElementById('ozCoSeDeje').innerHTML = coSeDejeHtml(idx); }))
    .catch(err => {
      const host = document.getElementById('ozCoSeDeje');
      if (host) host.innerHTML = renderErrorState('Poslední zprávu MZd se nepodařilo načíst.', err);
    });
  try {
    const [res, indRes] = await Promise.all([
      fetch('data/ochrana-zdravi.json').then(r => { if (!r.ok) throw new Error(`ochrana-zdravi.json HTTP ${r.status}`); return r.json(); }),
      fetch('data/indicators.json').then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const d = res;
    if (d.matice?.kraje) {
      for (const [k, v] of Object.entries(d.matice.kraje)) if (v?.nazev) KRAJ_NAMES[k] = v.nazev;
    }
    const names = Object.fromEntries((indRes?.indicators || []).map(i => [i.id, i.name]));
    document.getElementById('ozUpdated').textContent = d.generated_at ? `Data aktualizována ${fmtDate(d.generated_at)}.` : '';
    if (d.respirace?.ari) safe('ozRespirace', () => initRespirace(d));
    if (d.infekce) safe('ozInfekce', () => initInfekce(d));
    if (d.koupaci_vody) safe('ozKoupaci', () => initKoupaci(d));
    if (d.hluk) safe('ozHluk', () => { document.getElementById('ozHluk').innerHTML = hlukHtml(d.hluk); });
    if (d.prace?.kapr) safe('ozPrace', () => initPrace(d));
    if (d.voda) safe('ozVoda', () => { document.getElementById('ozVoda').innerHTML = vodaHtml(d.voda); });
    if (d.matice) safe('ozMatice', () => initMatice(d));
    if (d.souvislosti) safe('ozSouvislosti', () => initSouvislosti(d));
    safe('ozChybi', () => { document.getElementById('ozChybi').innerHTML = chybiHtml(d.chybi || []); });
    safe('ozZdroje', () => { document.getElementById('ozZdroje').innerHTML = zdrojeHtml(d, names); });
    // Pruhy „Kam dál“ a město jsou doplněk: chyba v nich nesmí shodit data stránky.
    await zapojVazby({ indikatory: Object.fromEntries((indRes?.indicators || []).map(i => [i.id, i])) })
      .catch(e => console.warn('ochrana-zdravi: propojení se nenačetlo', e));
    // Kotva v URL: sekce se vykreslují asynchronně, proto po vykreslení doskrolovat.
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  } catch (err) {
    console.error('ochrana-zdravi load failed:', err);
    document.getElementById('ozError').innerHTML = renderErrorState('Nepodařilo se načíst data stránky.', err);
    document.querySelectorAll('.oz-loading').forEach(n => n.remove());
  }
}

if (typeof window !== 'undefined') init();
