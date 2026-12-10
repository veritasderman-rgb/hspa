// Čtené okruhy datové stránky (návrh: navrh-data.html).
//
// Okruh = otázka + úvod bez čísel + čtyři indikátory (data/okruhy.json).
// Všechna čísla, srovnání s průměrem EU/OECD i věta „kolik čísel vychází hůř“
// se počítají tady z data/indicators.json, takže text nezastará, když se
// kontrakt obnoví. Články pod okruhem se vybírají podle linked_indicators.
//
// Čisté funkce (okruhVerdikt, benchOf, sparkPath, clankyProOkruh) jsou
// exportované kvůli testům; render běží jen v prohlížeči.

import { isArticleVisible, escapeHtml, formatNumberCz } from './page-shared.js';

const SIGNAL_SLOVO = {
  good: 'lepší než průměr',
  warn: 'kolem průměru',
  bad: 'horší než průměr',
  neutral: 'bez hodnocení',
};

/** Benchmark indikátoru: přednost má OECD (stejně jako na kartách indikátorů), jinak EU. */
export function benchOf(ind) {
  const b = ind?.benchmark ?? {};
  if (b.oecd != null) return { label: 'OECD', value: b.oecd };
  if (b.eu != null) return { label: 'EU', value: b.eu };
  if (b.other != null) return { label: 'srovnání', value: b.other };
  return null;
}

/** Souhrn okruhu z platných signálů: { good, warn, bad, hodnocenych, veta }. */
export function okruhVerdikt(inds) {
  const c = { good: 0, warn: 0, bad: 0 };
  for (const i of inds) if (c[i?.signal] != null) c[i.signal] += 1;
  const hodnocenych = c.good + c.warn + c.bad;
  let veta = '';
  if (hodnocenych) {
    const cisel = (n) => (n === 1 ? 'jedno číslo' : n < 5 ? `${n} čísla` : `${n} čísel`);
    const casti = [];
    if (c.bad) casti.push(`${cisel(c.bad)} horší`);
    if (c.warn) casti.push(`${cisel(c.warn)} kolem průměru`);
    if (c.good) casti.push(`${cisel(c.good)} lepší`);
    veta = `Proti průměru EU nebo OECD: ${casti.join(', ')}.`;
  }
  return { ...c, hodnocenych, veta };
}

/** Body křivky trendu do SVG polyline (w × h), nebo '' když trend chybí. */
export function sparkPath(trend, w = 120, h = 30) {
  const pts = (trend ?? []).filter(p => Number.isFinite(p?.value));
  if (pts.length < 2) return '';
  const vals = pts.map(p => p.value);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || 1;
  return pts.map((p, i) => {
    const x = (i / (pts.length - 1)) * w;
    const y = h - 2 - ((p.value - min) / span) * (h - 4);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}

/** Nejnovější viditelné články, které se odkazují na některý indikátor okruhu. */
export function clankyProOkruh(okruh, articles, { limit = 3, now = new Date() } = {}) {
  const ids = new Set(okruh.indicator_ids ?? []);
  return (articles ?? [])
    .filter(a => a.kind !== 'manifest' && isArticleVisible(a, now))
    .filter(a => (a.linked_indicators ?? []).some(id => ids.has(id)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.number ?? 0) - (a.number ?? 0))
    .slice(0, limit);
}

const fmt = (v) => (Number.isFinite(Number(v)) ? formatNumberCz(Number(v), { maxDecimals: 1 }) : String(v ?? '—'));

function dlazdiceHtml(ind) {
  const b = benchOf(ind);
  const spark = sparkPath(ind.trend);
  const sig = SIGNAL_SLOVO[ind.signal] ? ind.signal : 'neutral';
  return `
      <a class="sd-tile sd-tile-${sig}" href="indikator-${encodeURIComponent(ind.id)}.html">
        <span class="sd-tile-name">${escapeHtml(ind.name)}</span>
        <span class="sd-tile-num">${escapeHtml(fmt(ind.value))}<span class="sd-tile-unit">${escapeHtml(ind.unit ?? '')}</span></span>
        ${spark ? `<svg class="sd-tile-spark" viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="${spark}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>` : '<span class="sd-tile-spark"></span>'}
        <span class="sd-tile-meta">${escapeHtml(String(ind.year ?? ''))}${b ? ` · ${escapeHtml(b.label)} ${escapeHtml(fmt(b.value))}` : ''}</span>
        <span class="sd-tile-sig"><span class="signal-dot ${sig}" aria-hidden="true"></span>${SIGNAL_SLOVO[sig]}</span>
      </a>`;
}

function okruhHtml(okruh, n, byId, articles) {
  const inds = (okruh.indicator_ids ?? []).map(id => byId.get(id)).filter(Boolean);
  const v = okruhVerdikt(inds);
  const clanky = clankyProOkruh(okruh, articles);
  return `
  <article class="sd-okruh" id="okruh-${escapeHtml(okruh.id)}">
    <header class="sd-okruh-head">
      <span class="sd-okruh-n" aria-hidden="true">${String(n).padStart(2, '0')}</span>
      <div>
        <h3 class="sd-okruh-q">${escapeHtml(okruh.otazka)}</h3>
        <p class="sd-okruh-uvod">${escapeHtml(okruh.uvod)}</p>
        ${v.veta ? `<p class="sd-okruh-verdikt">${escapeHtml(v.veta)}</p>` : ''}
      </div>
    </header>
    <div class="sd-tiles">${inds.map(dlazdiceHtml).join('')}
    </div>
    <footer class="sd-okruh-foot">
      ${clanky.length ? `<div class="sd-okruh-read">
        <h4 class="sd-okruh-read-h">Čtěte k tomu</h4>
        <ul>${clanky.map(a => `<li><a href="${escapeHtml(a.slug)}">${escapeHtml(a.title)}</a></li>`).join('')}</ul>
      </div>` : ''}
      ${(okruh.dal ?? []).length ? `<p class="sd-okruh-dal">${okruh.dal.map(d => `<a href="${escapeHtml(d.href)}">${escapeHtml(d.label)} →</a>`).join('')}</p>` : ''}
    </footer>
  </article>`;
}

async function init() {
  const list = document.getElementById('sdOkruhyList');
  if (!list) return;
  try {
    const [okr, ind, art] = await Promise.all([
      fetch('data/okruhy.json').then(r => r.json()),
      fetch('data/indicators.json').then(r => r.json()),
      fetch('data/articles.json').then(r => r.json()).catch(() => ({ articles: [] })),
    ]);
    const byId = new Map((ind.indicators ?? []).map(i => [i.id, i]));
    const okruhy = okr.okruhy ?? [];
    list.innerHTML = okruhy.map((o, i) => okruhHtml(o, i + 1, byId, art.articles ?? [])).join('');
    const toc = document.getElementById('sdToc');
    if (toc) {
      toc.innerHTML = okruhy.map((o, i) =>
        `<a href="#okruh-${escapeHtml(o.id)}"><span>${String(i + 1).padStart(2, '0')}</span>${escapeHtml(o.otazka)}</a>`).join('');
    }
  } catch (err) {
    console.error('[okruhy] načtení selhalo:', err);
    list.innerHTML = '<p class="sd-loading">Okruhy se nepodařilo načíst. Úplný přehled indikátorů je níže.</p>';
  }
}

if (typeof document !== 'undefined') init();
