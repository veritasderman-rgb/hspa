// Homepage (index.html): titulní strana z vlastních článků,
// telegraf z cizích titulků, číslo dne a sedm datových otázek.
//
// Čisté funkce jsou exportované kvůli testům (tests/okruhy.test.js):
//   seradClanky   — viditelné články od nejnovějšího (článek dne = první)
//   vyberTelegraf — nejvýraznější cizí titulky za poslední dny, jeden zdroj jen jednou
//   cisloDne      — indikátor dne: mění se s datem, stejný den vždy stejný

import './analytics.js';
import { renderFooter, renderModuleNav, renderMastheadDate, isArticleVisible, escapeHtml, formatNumberCz } from './page-shared.js';
import { newsletterBoxHtml, wireNewsletterBox } from './newsletter-box.js';
import { jeOdberatel } from './newsletter-popup.js';
import { NABIDKA } from './newsletter-signup.js';
import { benchOf, okruhVerdikt } from './stav-okruhy.js';

const DATA_PAGE = 'stav.html';
const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];

export function datumCz(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  return m ? `${Number(m[3])}. ${MESICE[Number(m[2]) - 1]} ${m[1]}` : '';
}

/** Viditelné články (bez manifestu) od nejnovějšího; při shodě data vyšší redakční číslo. */
export function seradClanky(articles, now = new Date()) {
  return (articles ?? [])
    .filter(a => a.kind !== 'manifest' && isArticleVisible(a, now))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (Number(b.number) || 0) - (Number(a.number) || 0));
}

/** Cizí titulky za posledních `dny` dní: podle váhy, pak novější; každý zdroj nejvýš jednou. */
export function vyberTelegraf(polozky, { today, dny = 3, n = 6 } = {}) {
  const od = new Date(`${today}T00:00:00Z`);
  od.setUTCDate(od.getUTCDate() - (dny - 1));
  const odIso = od.toISOString().slice(0, 10);
  const zdroje = new Set();
  const out = [];
  const serazene = (polozky ?? [])
    .filter(p => p.kdy <= today && p.kdy >= odIso && (p.vaha ?? 0) > 0)
    .sort((a, b) => (b.vaha ?? 0) - (a.vaha ?? 0) || b.kdy.localeCompare(a.kdy) || a.url.localeCompare(b.url));
  for (const p of serazene) {
    if (zdroje.has(p.zdroj)) continue;
    zdroje.add(p.zdroj);
    out.push(p);
    if (out.length >= n) break;
  }
  return out;
}

/**
 * Indikátor dne: jen ověřené ukazatele se srovnáním a jasným signálem.
 * Pořadí je dané ID, index dnem v roce — stejný den ukáže všem totéž číslo.
 */
export function cisloDne(indicators, today) {
  const kandidati = (indicators ?? [])
    .filter(i => i.verification_status === 'verified' && benchOf(i) && (i.signal === 'good' || i.signal === 'bad'))
    .sort((a, b) => a.id.localeCompare(b.id));
  if (!kandidati.length) return null;
  const d = new Date(`${today}T00:00:00Z`);
  const denVRoce = Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000);
  return kandidati[denVRoce % kandidati.length];
}

const fmt = (v) => (Number.isFinite(Number(v)) ? formatNumberCz(Number(v), { maxDecimals: 1 }) : String(v ?? '—'));
/**
 * Graf k článku dne z jeho cover_viz (sloupcové srovnání nebo velké číslo).
 * Jiný typ nebo žádná data → prázdný řetězec a perex zabere celou šířku.
 */
export function leadVizHtml(viz) {
  if (!viz) return '';
  if (viz.type === 'bar-compare' && Array.isArray(viz.rows) && viz.rows.length) {
    const max = Number(viz.max) || Math.max(...viz.rows.map(r => Number(r.value) || 0)) || 1;
    return `<figure class="hn-viz">
          <figcaption class="hn-viz-h">${escapeHtml(viz.title ?? '')}</figcaption>
          <ul class="hn-viz-rows">${viz.rows.slice(0, 6).map(r => `
            <li${r.highlight ? ' class="is-hl"' : ''}><span class="hn-viz-l">${escapeHtml(r.label)}</span>
              <span class="hn-viz-bar"><span style="width:${Math.max(2, Math.min(100, (Number(r.value) / max) * 100)).toFixed(1)}%"></span></span>
              <span class="hn-viz-v">${escapeHtml(fmt(r.value))}${viz.unit ? ` ${escapeHtml(viz.unit)}` : ''}</span></li>`).join('')}
          </ul>
        </figure>`;
  }
  if (viz.type === 'big-number' && viz.number) {
    return `<figure class="hn-viz hn-viz-big">
          <figcaption class="hn-viz-h">${escapeHtml(viz.title ?? '')}</figcaption>
          <p class="hn-viz-n">${escapeHtml(viz.number)}<span>${escapeHtml(viz.unit ?? '')}</span></p>
          ${viz.label ? `<p class="hn-viz-l">${escapeHtml(viz.label)}</p>` : ''}
        </figure>`;
  }
  return '';
}

function renderLead(a) {
  const el = document.getElementById('hnLead');
  if (!el || !a) return;
  const viz = leadVizHtml(a.cover_viz);
  el.innerHTML = `
      <div class="ed-kicker">Článek dne · ${escapeHtml(a.tag ?? '')}</div>
      <h1 class="ed-hero-headline hn-lead-h" id="hnLeadH"><a href="${escapeHtml(a.slug)}">${escapeHtml(a.title)}</a></h1>
      <div class="hn-lead-body${viz ? ' has-viz' : ''}">
        <div>
          <p class="hn-lead-perex">${escapeHtml(a.perex ?? '')}</p>
          <p class="hn-lead-meta">${escapeHtml(datumCz(a.date))} · <a href="${escapeHtml(a.slug)}">Číst článek →</a></p>
        </div>
        ${viz}
      </div>`;
}

/**
 * Kolik článků se vejde vedle hlavního: výška hlavního článku dělená
 * průměrnou výškou jedné položky seznamu, zaokrouhleno (raději o kus delší
 * sloupec než prázdné místo), v mezích min–max.
 */
export function pocetVedle(vyskaHlavniho, vyskaSeznamu, pocet, { min = 4, max = 8 } = {}) {
  if (!(vyskaHlavniho > 0) || !(vyskaSeznamu > 0) || !(pocet > 0)) return Math.min(max, Math.max(min, pocet || min));
  return Math.min(max, Math.max(min, Math.round(vyskaHlavniho / (vyskaSeznamu / pocet))));
}

function renderNext(list) {
  const el = document.getElementById('hnNext');
  if (!el) return;
  el.innerHTML = list.map(a => `
      <li><a href="${escapeHtml(a.slug)}">
        <span class="hn-next-tag">${escapeHtml(a.tag ?? '')}</span>
        <span class="hn-next-t">${escapeHtml(a.title)}</span>
        <span class="hn-next-d">${escapeHtml(datumCz(a.date))}</span>
      </a></li>`).join('');
}

function renderMore(list) {
  // #homeArticlesGrid: v HTML jsou zapečené statické karty (scripts/prerender-homepage.js),
  // tady je nahradí texty, které nejsou nahoře.
  const el = document.getElementById('homeArticlesGrid');
  if (!el) return;
  el.className = 'hn-more-list';
  el.innerHTML = list.map(a => `
      <li><a href="${escapeHtml(a.slug)}">
        <span class="hn-next-tag">${escapeHtml(a.tag ?? '')} · ${escapeHtml(datumCz(a.date))}</span>
        <span class="hn-more-t">${escapeHtml(a.title)}</span>
        <span class="hn-more-p">${escapeHtml(a.perex ?? '')}</span>
      </a></li>`).join('');
}

function renderTelegraf(polozky, zdrojeById) {
  const el = document.getElementById('hnTelegraf');
  if (!el) return;
  if (!polozky.length) { el.closest('.hn-telegraf')?.setAttribute('hidden', ''); return; }
  el.innerHTML = polozky.map(p => `
      <li><span class="hn-tel-src">${escapeHtml(zdrojeById.get(p.zdroj)?.nazev ?? p.zdroj)}</span>
        <a href="${escapeHtml(p.url)}" target="_blank" rel="noopener">${escapeHtml(p.titulek)}<span class="sr-only"> (otevře se v nové záložce)</span></a></li>`).join('');
}

function renderCislo(ind) {
  const el = document.getElementById('hnCislo');
  if (!el || !ind) return;
  const b = benchOf(ind);
  el.href = `indikator-${encodeURIComponent(ind.id)}.html`;
  el.classList.add(`hn-cislo-${ind.signal}`);
  el.innerHTML = `
        <span class="hn-cislo-k">Číslo dne</span>
        <span class="hn-cislo-n">${escapeHtml(fmt(ind.value))}<span class="hn-cislo-u">${escapeHtml(ind.unit ?? '')}</span></span>
        <span class="hn-cislo-name">${escapeHtml(ind.name)}</span>
        <span class="hn-cislo-b">${escapeHtml(String(ind.year ?? ''))}${b ? ` · průměr ${escapeHtml(b.label)} ${escapeHtml(fmt(b.value))}` : ''} ·
          ${ind.signal === 'good' ? 'Česko je na tom lépe' : 'Česko je na tom hůř'}</span>
        <span class="hn-cislo-cta">Detail ukazatele →</span>`;
}

function renderOkruhy(okruhy, byId) {
  const el = document.getElementById('hnOkruhy');
  if (!el) return;
  el.innerHTML = okruhy.map(o => {
    const v = okruhVerdikt((o.indicator_ids ?? []).map(id => byId.get(id)).filter(Boolean));
    const tecky = ['bad', 'warn', 'good'].flatMap(s => Array.from({ length: v[s] }, () => `<span class="signal-dot ${s}"></span>`)).join('');
    const popis = [v.bad && `${v.bad} horší`, v.warn && `${v.warn} kolem průměru`, v.good && `${v.good} lepší`].filter(Boolean).join(', ');
    return `<li><a href="${DATA_PAGE}#okruh-${escapeHtml(o.id)}">
        <span class="hn-okruh-q">${escapeHtml(o.otazka)}</span>
        <span class="hn-okruh-s" ${popis ? `title="Proti průměru EU nebo OECD: ${escapeHtml(popis)}"` : ''}><span aria-hidden="true">${tecky}</span><span class="sr-only">${escapeHtml(popis)}</span></span>
      </a></li>`;
  }).join('');
}

async function renderRubriky(visible) {
  const el = document.getElementById('hnRubriky');
  if (!el) return;
  const data = await fetch('data/rubrics.json').then(r => r.json()).catch(() => null);
  if (!data) return;
  const counts = {};
  for (const a of visible) counts[a.rubric] = (counts[a.rubric] ?? 0) + 1;
  el.innerHTML = [...(data.rubrics ?? [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).map(r => `
      <a class="home-rubric-chip" href="rubrika.html?id=${encodeURIComponent(r.id)}">${escapeHtml(r.label)}<span class="home-rubric-count">${counts[r.id] ?? 0}</span></a>`).join('');
}

/** Nabídka newsletteru hned pod články dne; odběratel ji nevidí. */
function renderNewsletter() {
  const host = document.getElementById('hnNewsletter');
  if (!host || jeOdberatel()) return;
  host.innerHTML = newsletterBoxHtml({ id: 'nlHome', titulek: NABIDKA.titulek });
  wireNewsletterBox(host.querySelector('.nl-box'), 'home');
}

async function init() {
  renderModuleNav('home');
  renderMastheadDate();
  renderFooter();
  renderNewsletter();
  const json = (u, opts) => fetch(u, opts).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const [art, debaty, hlasy, ind, okr] = await Promise.all([
    // no-cache: prohlížeč se vždy zeptá, jestli nevyšel nový článek. Hlavička /data/*.json
    // mu jinak dovolí ukázat seznam starý až den (stale-while-revalidate).
    json('data/articles.json', { cache: 'no-cache' }), json('data/hlasy-debaty.json'), json('data/hlasy.json'),
    json('data/indicators.json'), json('data/okruhy.json'),
  ]);
  if (!art && !debaty && !ind) {
    // Nic se nenačetlo: stránka zůstává se statickým obsahem, řekneme to čtenáři.
    const host = document.querySelector('main') ?? document.body;
    host.insertAdjacentHTML('afterbegin', '<p class="home-stale-note" role="status" style="margin:.5rem auto;max-width:60rem;padding:.4rem .8rem;font-size:.85rem;opacity:.75">Aktuální data se nepodařilo načíst, obsah níže nemusí být nejnovější.</p>');
  }
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const clanky = seradClanky(art?.articles, now);
  renderLead(clanky[0]);
  // Vedle hlavního článku tolik dalších, aby sloupec nezůstal prázdný:
  // nejdřív pět, po změření výšek se počet dorovná (4–8).
  const rozloz = (n) => { renderNext(clanky.slice(1, 1 + n)); renderMore(clanky.slice(1 + n, 7 + n)); };
  rozloz(5);
  const dorovnej = () => {
    const lead = document.getElementById('hnLead');
    const next = document.getElementById('hnNext');
    if (!lead || !next || !next.children.length) return;
    const a = lead.getBoundingClientRect(), b = next.getBoundingClientRect();
    if (b.left < a.right - 1) return; // sloupce pod sebou (mobil): nic nedorovnávat
    // Mřížka sloupce roztahuje na výšku řádku, proto se měří obsah, ne box:
    // spodek posledního prvku hlavního článku a spodek poslední položky seznamu.
    const dno = (el) => el.lastElementChild?.getBoundingClientRect().bottom ?? el.getBoundingClientRect().bottom;
    const n = pocetVedle(dno(lead) - b.top, dno(next) - b.top, next.children.length);
    if (n !== next.children.length) rozloz(n);
  };
  requestAnimationFrame(dorovnej);
  document.fonts?.ready?.then(dorovnej).catch(() => {});
  renderRubriky(clanky);

  const zdrojeById = new Map((hlasy?.zdroje ?? []).map(z => [z.id, z]));
  renderTelegraf(vyberTelegraf(debaty?.polozky, { today }), zdrojeById);

  renderCislo(cisloDne(ind?.indicators, today));
  renderOkruhy(okr?.okruhy ?? [], new Map((ind?.indicators ?? []).map(i => [i.id, i])));
}

if (typeof document !== 'undefined') init();
