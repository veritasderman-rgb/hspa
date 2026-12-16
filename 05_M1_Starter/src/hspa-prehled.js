// Frontend logika pro hspa-prehled.html.
// Načítá indicators.json + dimensions.json a renderuje 6 HSPA dimenzí
// s dílčími skóre, popisem a počtem indikátorů.

import './analytics.js';
import { OECD_DOMAIN_TARGETS, computeGapCoverage } from './hspa-coverage.js';
import { renderModuleNav, renderMastheadDate, escapeHtml, renderErrorState } from './page-shared.js';

async function init() {
  if (typeof window === 'undefined') return;
  renderModuleNav('hspa-prehled');
  renderMastheadDate();

  try {
    const [indRes, dimRes] = await Promise.all([
      fetch('data/indicators.json').then(r => { if (!r.ok) throw new Error('indicators.json HTTP ' + r.status); return r.json(); }),
      fetch('data/dimensions.json').then(r => { if (!r.ok) throw new Error('dimensions.json HTTP ' + r.status); return r.json(); }),
    ]);
    const indicators = indRes.indicators ?? [];
    const dimensions = dimRes.dimensions ?? [];
    renderDimensions(indicators, dimensions);
    renderGapSection(indicators);
  } catch (err) {
    console.error('hspa-prehled load failed:', err);
    const grid = document.getElementById('hspaDimsGrid');
    if (grid) grid.innerHTML = renderErrorState('Nepodařilo se načíst přehled HSPA.', err);
  }
}

function renderGapSection(indicators) {
  const haveEl = document.getElementById('hspaGapHaveCount');
  const missingEl = document.getElementById('hspaGapMissingCount');
  const tbody = document.getElementById('hspaGapTableBody');
  if (!haveEl || !tbody) return;

  // Pokrytí počítá čistá funkce computeGapCoverage (src/hspa-coverage.js):
  // jen indikátory rámce (framework === 'hspa'), každá doména nejvýš do výše
  // svého cíle; přebytek se ukazuje zvlášť jako „nad rámec“.
  const cov = computeGapCoverage(indicators);

  haveEl.textContent = String(cov.covered);
  if (missingEl) missingEl.textContent = String(cov.missing);

  const monitoringEl = document.getElementById('hspaGapMonitoringCount');
  if (monitoringEl) monitoringEl.textContent = String(cov.monitoringCount);
  const surplusEl = document.getElementById('hspaGapSurplus');
  if (surplusEl) {
    surplusEl.textContent = cov.surplus > 0
      ? ` (a dalších ${cov.surplus} indikátorů rámce nad rámec cílových počtů domén)`
      : '';
  }
  const missingClause = document.getElementById('hspaGapMissingClause');
  if (missingClause) missingClause.style.display = cov.missing > 0 ? '' : 'none';

  tbody.innerHTML = cov.rows.map(r => {
    const barClass = r.pct >= 80 ? 'good' : r.pct >= 40 ? 'warn' : 'bad';
    const extra = r.surplus > 0 ? ` <span class="hspa-gap-extra">+${r.surplus} nad rámec</span>` : '';
    return `
      <tr>
        <td>${escapeHtml(r.name)}</td>
        <td class="num">${r.target}</td>
        <td class="num">${r.covered}${extra}</td>
        <td class="num">
          <span class="hspa-gap-bar hspa-gap-bar-${barClass}" style="width:${r.pct}%"></span>
          <span class="hspa-gap-pct">${r.pct} %</span>
        </td>
      </tr>`;
  }).join('');
}

function renderDimensions(indicators, dimensions) {
  const grid = document.getElementById('hspaDimsGrid');
  if (!grid) return;

  const byDim = {};
  for (const ind of indicators) {
    const d = ind.dimension || 'other';
    if (!byDim[d]) byDim[d] = { total: 0, good: 0, warn: 0, bad: 0 };
    byDim[d].total++;
    byDim[d][ind.signal] = (byDim[d][ind.signal] || 0) + 1;
  }

  grid.innerHTML = dimensions.map((d, i) => {
    const stats = byDim[d.id] || { total: 0, good: 0, warn: 0, bad: 0 };
    const scoreable = (stats.good || 0) + (stats.warn || 0) + (stats.bad || 0);
    const score = scoreable > 0 ? Math.round((stats.good * 100 + stats.warn * 50) / scoreable) : null;
    const num = String(i + 1).padStart(2, '0');
    return `
      <article class="hspa-dim-card" style="--dim-color:${d.color}">
        <div class="hspa-dim-card-num">${num}</div>
        <h4 class="hspa-dim-card-title">${escapeHtml(d.label)}</h4>
        <p class="hspa-dim-card-desc">${escapeHtml(d.description)}</p>
        <div class="hspa-dim-card-foot">
          <div class="hspa-dim-card-score">${score != null ? score : '—'}<span class="hspa-dim-card-score-unit">/100</span></div>
          <div class="hspa-dim-card-meta">${stats.total} ukazatel${stats.total === 1 ? '' : (stats.total < 5 ? 'y' : 'ů')} · ${stats.good} dobré · ${stats.bad} kritické</div>
        </div>
        <a class="hspa-dim-card-link" href="stav.html#dim=${encodeURIComponent(d.id)}">Otevřít ukazatele →</a>
      </article>
    `;
  }).join('');
}

if (typeof window !== 'undefined') init();
