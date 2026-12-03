// Hlasy ze zdravotnictví — třetí část stránky barometr.html.
// Čte data/hlasy.json (osoby, zdroje, záznamy), data/indicators.json (živé
// hodnoty indikátorů k tématu) a data/articles.json (jen vydané články).
// Schéma a pravidla: docs/metodika-barometr.md § 8, ingest/validate-hlasy.js.

import { escapeHtml, isArticleVisible } from './page-shared.js';
import { VERDIKT_LABELS } from './barometr.js';

export const KATEGORIE_LABELS = {
  stat: 'Stát',
  pojistovna: 'Pojišťovny',
  komora: 'Komory',
  odborna_spolecnost: 'Odborné společnosti',
  odbory: 'Odbory',
  poskytovatele: 'Poskytovatelé',
  pacienti: 'Pacienti',
  prumysl: 'Průmysl',
  media: 'Komentátoři',
};

// ── Čistá logika (testovatelná bez DOM) ────────────────────────────────────

/** Záznamy od nejnovějšího; při shodě data podle id. */
export function sortZaznamy(zaznamy) {
  return [...(zaznamy ?? [])].sort((a, b) => String(b.kdy).localeCompare(String(a.kdy)) || String(a.id).localeCompare(String(b.id)));
}

/** Články, na které smí záznam odkázat: jen existující a už vydané. */
export function visibleArticles(ids, articlesById, now = new Date()) {
  return (ids ?? []).map(id => articlesById.get(id)).filter(a => a && isArticleVisible(a, now));
}

/** Souhrn pro hlavičku sekce. */
export function computeHlasyStats(data) {
  const zaznamy = data?.zaznamy ?? [];
  const zdroje = data?.zdroje ?? [];
  return {
    zaznamu: zaznamy.length,
    overeno: zaznamy.filter(z => z.stav === 'overeno').length,
    osob: new Set(zaznamy.map(z => z.osoba)).size,
    zdrojuAuto: zdroje.filter(z => z.rezim === 'auto').length,
    zdrojuRucni: zdroje.filter(z => z.rezim === 'rucni').length,
  };
}

function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : (iso ?? '');
}

function fmtValue(ind) {
  if (typeof ind?.value !== 'number') return '';
  const v = ind.value.toLocaleString('cs-CZ', { maximumFractionDigits: 2 });
  return ` · ${v}${ind.unit ? ` ${ind.unit}` : ''}${ind.year ? ` (${ind.year})` : ''}`;
}

// ── Render ─────────────────────────────────────────────────────────────────

export function renderZaznam(z, { osobyById, indicatorsById, articlesById, now }) {
  const osoba = osobyById.get(z.osoba) ?? {};
  const kdo = [osoba.jmeno, [osoba.funkce, osoba.instituce].filter(Boolean).join(', ')].filter(Boolean).map(escapeHtml).join(' · ');
  const badge = z.stav === 'overeno'
    ? (VERDIKT_LABELS[z.verdikt] ?? { label: z.verdikt, cls: 'bar-badge-neutral' })
    : { label: 'Téma a data', cls: 'bar-badge-neutral' };
  const indChips = (z.linked_indicators ?? []).map(id => {
    const ind = indicatorsById.get(id);
    return `<a class="bar-chip" href="indikator-${encodeURIComponent(id)}.html">${escapeHtml(ind?.name ?? id)}${escapeHtml(fmtValue(ind))}</a>`;
  });
  const artChips = visibleArticles(z.linked_articles, articlesById, now).map(a =>
    `<a class="bar-chip" href="${escapeHtml(a.slug)}">${escapeHtml(a.title)}</a>`);
  const srcChips = (z.zdroje ?? []).filter(s => s?.url).map(s =>
    `<a class="bar-chip bar-chip-src" href="${escapeHtml(s.url)}"${/^https?:/.test(s.url) ? ' target="_blank" rel="noopener"' : ''}>${escapeHtml(s.nazev ?? s.url)}</a>`);
  const chips = [...indChips, ...artChips, ...srcChips];

  return `
    <article class="bar-statement" data-stav="${escapeHtml(z.stav)}">
      <div class="bar-commit-head">
        <span class="bar-badge ${badge.cls}">${escapeHtml(badge.label)}</span>
      </div>
      <blockquote class="bar-vyrok">
        <a href="${escapeHtml(z.kde.url)}" target="_blank" rel="noopener">${escapeHtml(z.titulek)} ↗</a>
        <cite class="bar-cite">— ${kdo} · ${escapeHtml(fmtDate(z.kdy))} · ${escapeHtml(z.kde.nazev)}</cite>
      </blockquote>
      <div class="bar-interpretace">
        <span class="bar-label">O čem text je</span>
        <p>${escapeHtml(z.tema)}</p>
        ${z.citace ? `<p>„${escapeHtml(z.citace)}“</p>` : ''}
      </div>
      ${z.stav === 'overeno' ? `
      <div class="bar-interpretace">
        <span class="bar-label">Ověřované tvrzení</span>
        <p>${escapeHtml(z.tvrzeni)}</p>
        <span class="bar-label">Zdůvodnění verdiktu</span>
        <p>${escapeHtml(z.verdikt_zduvodneni)}</p>
      </div>` : ''}
      ${chips.length ? `<div class="bar-chip-row">${chips.join('')}</div>` : ''}
    </article>`;
}

function plural(n, one, few, many) {
  return n === 1 ? one : (n >= 2 && n <= 4 ? few : many);
}

async function init() {
  const wrap = document.getElementById('hlasyList');
  if (!wrap) return;
  const empty = document.getElementById('hlasyEmpty');
  const badge = document.getElementById('hlasyCount');
  const zdrojeEl = document.getElementById('hlasyZdroje');
  try {
    const [hRes, iRes, aRes] = await Promise.all([
      fetch('data/hlasy.json'),
      fetch('data/indicators.json').catch(() => null),
      fetch('data/articles.json').catch(() => null),
    ]);
    if (!hRes.ok) throw new Error(`HTTP ${hRes.status}`);
    const data = await hRes.json();
    const ind = iRes?.ok ? await iRes.json() : { indicators: [] };
    const art = aRes?.ok ? await aRes.json() : { articles: [] };
    const ctx = {
      osobyById: new Map((data.osoby ?? []).map(o => [o.id, o])),
      indicatorsById: new Map((ind.indicators ?? []).map(i => [i.id, i])),
      articlesById: new Map((art.articles ?? []).map(a => [a.id, a])),
      now: new Date(),
    };
    const zaznamy = sortZaznamy(data.zaznamy);
    const stats = computeHlasyStats(data);
    if (badge) badge.textContent = `${stats.zaznamu} ${plural(stats.zaznamu, 'text', 'texty', 'textů')}`;
    if (zdrojeEl) zdrojeEl.textContent = `Automat sleduje ${stats.zdrojuAuto} ${plural(stats.zdrojuAuto, 'veřejný kanál', 'veřejné kanály', 'veřejných kanálů')}. Dalších ${stats.zdrojuRucni} ${plural(stats.zdrojuRucni, 'zdroj', 'zdroje', 'zdrojů')} strojové čtení nedovoluje, texty z nich zařazuje redakce ručně.`;
    if (!zaznamy.length) { if (empty) empty.classList.remove('hidden'); return; }
    wrap.innerHTML = zaznamy.map(z => renderZaznam(z, ctx)).join('');
  } catch (err) {
    console.error('hlasy load failed:', err);
    if (empty) { empty.textContent = 'Hlasy ze zdravotnictví se nepodařilo načíst.'; empty.classList.remove('hidden'); }
  }
}

if (typeof window !== 'undefined') init();
