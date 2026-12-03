// Stránka hlasy.html — „Zdravotnictví dnes“: denní přehled titulků (data/hlasy-debaty.json)
// a Hlasy ze zdravotnictví (texty, ke kterým máme data).
// Čte data/hlasy.json (osoby, zdroje, záznamy), data/indicators.json (živé
// hodnoty indikátorů k tématu) a data/articles.json (jen vydané články).
// Schéma a pravidla: docs/metodika-barometr.md § 8, ingest/validate-hlasy.js.

import { escapeHtml, isArticleVisible, renderModuleNav, renderMastheadDate, renderRelatedTools } from './page-shared.js';

// Stejné popisky verdiktů jako v Ověřovně (src/barometr.js). Kopie, ne import:
// barometr.js při načtení spouští vlastní init stránky Barometr.
const VERDIKT_LABELS = {
  sedi_s_daty:        { label: 'Sedí s daty',        cls: 'bar-badge-good' },
  nesedi:             { label: 'Nesedí s daty',      cls: 'bar-badge-bad' },
  zavadejici_kontext: { label: 'Zavádějící kontext', cls: 'bar-badge-warn' },
  neoveritelne:       { label: 'Neověřitelné',       cls: 'bar-badge-neutral' },
};

// Témata přehledu: popisek a vlastní piktogram (cizí obrázky nepřebíráme).
export const TEMA_LABELS = {
  legislativa:      { label: 'Zákony a vláda',  ikona: '§' },
  penize:           { label: 'Peníze',          ikona: 'Kč' },
  personal:         { label: 'Lidé v systému',  ikona: '☤' },
  leky:             { label: 'Léky a očkování', ikona: '℞' },
  prevence:         { label: 'Prevence',        ikona: '✓' },
  nemocnice:        { label: 'Péče a nemocnice', ikona: 'H' },
  dusevni:          { label: 'Duševní zdraví',  ikona: 'Ψ' },
  digitalizace:     { label: 'Digitalizace',    ikona: '⌘' },
  'verejne-zdravi': { label: 'Veřejné zdraví',  ikona: '◎' },
  ostatni:          { label: 'Ostatní',         ikona: '·' },
};

export const TOP_N = 7;
export const STRANKA = 40;

/** Datum o `dny` dřív než `today` (YYYY-MM-DD, UTC). */
export function denPred(today, dny) {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dny);
  return d.toISOString().slice(0, 10);
}

/** Položky za posledních `dny` dní včetně dneška; 0 = celý archiv. Budoucí data ven. */
export function vObdobi(polozky, dny, today) {
  const od = dny > 0 ? denPred(today, dny - 1) : '';
  return (polozky ?? []).filter(p => p.kdy <= today && p.kdy >= od);
}

/** Nejdůležitější: podle váhy, pak novější; nejvýš dvě z jednoho zdroje. */
export function nejdulezitejsi(polozky, n = TOP_N) {
  const pocet = new Map();
  const out = [];
  for (const p of [...polozky].sort((a, b) => (b.vaha ?? 0) - (a.vaha ?? 0) || b.kdy.localeCompare(a.kdy) || a.url.localeCompare(b.url))) {
    if ((p.vaha ?? 0) <= 0) break;
    const c = pocet.get(p.zdroj) ?? 0;
    if (c >= 2) continue;
    pocet.set(p.zdroj, c + 1);
    out.push(p);
    if (out.length >= n) break;
  }
  return out;
}

/** Počty položek podle tématu, od nejčastějšího. */
export function pocetTemat(polozky) {
  const m = new Map();
  for (const p of polozky) m.set(p.tema, (m.get(p.tema) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function renderPolozka(p, { zdrojeById, osobyById }, velka = false) {
  const t = TEMA_LABELS[p.tema] ?? TEMA_LABELS.ostatni;
  const z = zdrojeById.get(p.zdroj);
  const kdo = (p.osoby ?? []).map(id => osobyById.get(id)?.jmeno).filter(Boolean);
  const meta = [fmtDate(p.kdy), z?.nazev ?? p.zdroj, z?.druh === 'podcast' ? 'podcast' : '', ...kdo].filter(Boolean).map(escapeHtml).join(' · ');
  return `<${velka ? 'article' : 'li'} class="hl-item${velka ? ' hl-item-top' : ''}" data-tema="${escapeHtml(p.tema)}">
      <span class="hl-ikona" aria-hidden="true">${escapeHtml(t.ikona)}</span>
      <div class="hl-body">
        <span class="hl-tema">${escapeHtml(t.label)}</span>
        <a class="hl-titulek" href="${escapeHtml(p.url)}" target="_blank" rel="noopener nofollow">${escapeHtml(p.titulek)} ↗</a>
        <span class="hl-meta">${meta}</span>
      </div>
    </${velka ? 'article' : 'li'}>`;
}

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

/** Odkaz na vystoupení poslance na plénu (stenozáznamy na Hlídači státu, nejnovější první). */
export function plenumUrl(jmeno) {
  return `https://www.hlidacstatu.cz/data/Hledat/stenozaznamy-psp?Q=${encodeURIComponent(`celeJmeno:"${jmeno}"`)}&order=${encodeURIComponent('datum desc')}`;
}

/** Řádek člena výboru: jméno, funkce, klub, profil na psp.cz, vystoupení na plénu. */
export function renderClenVyboru(o) {
  const meta = [o.funkce, o.klub].filter(Boolean).map(escapeHtml).join(' · ');
  return `<li class="hl-item"><div><strong>${escapeHtml(o.jmeno)}</strong> <span class="hl-meta">${meta}</span><br>
    <span class="hl-meta"><a href="${escapeHtml(o.psp_url)}" target="_blank" rel="noopener">profil na psp.cz</a> · <a href="${escapeHtml(plenumUrl(o.jmeno))}" target="_blank" rel="noopener">vystoupení na plénu</a></span></div></li>`;
}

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

async function initNoviny(hlasy) {
  const top = document.getElementById('hlTop');
  if (!top) return;
  const el = id => document.getElementById(id);
  const res = await fetch('data/hlasy-debaty.json');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const deb = await res.json();
  const ctx = {
    zdrojeById: new Map((hlasy.zdroje ?? []).map(z => [z.id, z])),
    osobyById: new Map((hlasy.osoby ?? []).map(o => [o.id, o])),
  };
  const vybor = (hlasy.osoby ?? []).filter(o => o.jmeno && o.psp_url);
  if (el('hlVybor')) {
    el('hlVybor').innerHTML = vybor.map(renderClenVyboru).join('');
    el('hlVyborSummary').textContent = `Zobrazit členy (${vybor.length})`;
  }
  const today = new Date().toISOString().slice(0, 10);
  const state = { dny: 2, tema: '', limit: STRANKA };
  const stav = el('hlStav');
  if (stav) stav.textContent = `Naposledy načteno ${fmtDate(String(deb.generated_at).slice(0, 10))}. V archivu je ${deb.polozky.length.toLocaleString('cs-CZ')} titulků.`;

  const draw = () => {
    const obd = vObdobi(deb.polozky, state.dny, today);
    top.innerHTML = nejdulezitejsi(obd).map(p => renderPolozka(p, ctx, true)).join('') || '<p class="leg-plan-lead">V tomto období nic výrazného.</p>';
    const kdo = obd.filter(p => p.osoby?.length).slice(0, 15);
    el('hlKdo').innerHTML = kdo.map(p => renderPolozka(p, ctx)).join('') || '<li class="hl-item"><span class="hl-meta">V tomto období nikoho ze seznamu titulky nejmenují.</span></li>';
    const temata = pocetTemat(obd);
    el('hlTemata').innerHTML = [['', obd.length], ...temata].map(([id, n]) =>
      `<button type="button" class="hl-tab" data-tema="${escapeHtml(id)}" aria-pressed="${state.tema === id}">${escapeHtml(id ? (TEMA_LABELS[id] ?? TEMA_LABELS.ostatni).label : 'Vše')} (${n})</button>`).join('');
    const vse = state.tema ? obd.filter(p => p.tema === state.tema) : obd;
    el('hlVse').innerHTML = vse.slice(0, state.limit).map(p => renderPolozka(p, ctx)).join('');
    el('hlDalsi').classList.toggle('hidden', vse.length <= state.limit);
    el('hlEmpty').classList.toggle('hidden', obd.length > 0);
  };

  document.querySelectorAll('.hl-tab[data-dny]').forEach(b => b.addEventListener('click', () => {
    state.dny = Number(b.dataset.dny); state.tema = ''; state.limit = STRANKA;
    document.querySelectorAll('.hl-tab[data-dny]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    draw();
  }));
  el('hlTemata').addEventListener('click', e => {
    const b = e.target.closest('[data-tema]');
    if (!b) return;
    state.tema = b.dataset.tema; state.limit = STRANKA; draw();
  });
  el('hlDalsi').addEventListener('click', () => { state.limit += STRANKA; draw(); });
  draw();
}

async function init() {
  renderModuleNav('hlasy');
  renderMastheadDate();
  renderRelatedTools('hlasy');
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
    initNoviny(data).catch(err => {
      console.error('hlasy-debaty load failed:', err);
      const e = document.getElementById('hlEmpty');
      if (e) { e.textContent = 'Přehled se nepodařilo načíst.'; e.classList.remove('hidden'); }
    });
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
