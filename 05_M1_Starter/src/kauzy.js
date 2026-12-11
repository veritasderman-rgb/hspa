// Kauzovník (kauzy.html): načte data/kauzy.json, vykreslí histogram, čísla,
// filtry a karty kauz. Stav filtru drží v URL (?q=&kat=&dek=&stav=&zav=&razeni=),
// otevřená kauza je v hashi (#slug). Čisté funkce jsou v src/kauzy-engine.js.

import './analytics.js';
import { renderModuleNav, renderMastheadDate, renderFooter, renderRelatedTools, escapeHtml, renderErrorState } from './page-shared.js';
import { KATEGORIE, filtrujKauzy, histogram, souhrn, renderKarta } from './kauzy-engine.js';

const $ = id => document.getElementById(id);
const stav = { q: '', kat: new Set(), dek: '', stav: '', zav: '', razeni: 'chrono' };
let data = null;
let nazvy = new Map();
let tagNazvy = new Map();

function nactiZUrl() {
  const p = new URLSearchParams(location.search);
  stav.q = p.get('q') ?? '';
  stav.kat = new Set((p.get('kat') ?? '').split(',').filter(k => KATEGORIE[k]));
  stav.dek = p.get('dek') ?? '';
  stav.stav = p.get('stav') ?? '';
  stav.zav = p.get('zav') ?? '';
  stav.razeni = p.get('razeni') ?? 'chrono';
}

function zapisDoUrl() {
  const p = new URLSearchParams();
  if (stav.q) p.set('q', stav.q);
  if (stav.kat.size) p.set('kat', [...stav.kat].join(','));
  for (const k of ['dek', 'stav', 'zav']) if (stav[k]) p.set(k, stav[k]);
  if (stav.razeni !== 'chrono') p.set('razeni', stav.razeni);
  const qs = p.toString();
  history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`);
}

function renderHisto(kauzy) {
  const el = $('kzHisto');
  if (!el) return;
  const roky = histogram(kauzy);
  const max = Math.max(...roky.map(r => r.n), 1);
  el.innerHTML = `<div class="kz-histo-sloupy">${roky.map(r => `<button type="button" class="kz-histo-s${r.n ? '' : ' prazdny'}" data-rok="${r.rok}" style="--h:${(r.n / max * 100).toFixed(1)}%" title="${r.rok}: ${r.n} ${r.n === 1 ? 'kauza' : r.n < 5 && r.n > 0 ? 'kauzy' : 'kauz'}" aria-label="${r.rok}: ${r.n}"${r.n ? '' : ' tabindex="-1"'}></button>`).join('')}</div>
    <div class="kz-histo-osa"><span>1990</span><span>2000</span><span>2010</span><span>2020</span><span>2026</span></div>`;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-rok]');
    if (!b || b.classList.contains('prazdny')) return;
    const rok = Number(b.dataset.rok);
    const prvni = filtrujKauzy(data.kauzy, { razeni: 'chrono' }).find(k => Math.max(k.rok_od ?? 1990, 1990) >= rok);
    if (prvni) otevri(prvni.id);
  });
}

function renderCisla(kauzy) {
  const s = souhrn(kauzy);
  for (const [k, v] of Object.entries({ celkem: s.celkem, uzavreno: s.uzavreno, bezi: s.bezi + s.castecne, netrestni: s.netrestni })) {
    const dd = document.querySelector(`[data-kz="${k}"]`);
    if (dd) dd.textContent = String(v);
  }
}

function renderChipy(kauzy) {
  const el = $('kzKat');
  const pocty = new Map();
  for (const k of kauzy) pocty.set(k.kategorie, (pocty.get(k.kategorie) ?? 0) + 1);
  el.innerHTML = Object.entries(KATEGORIE).filter(([id]) => pocty.has(id)).map(([id, nazev]) =>
    `<button type="button" class="kz-chip" data-kat="${id}" aria-pressed="${stav.kat.has(id)}">${escapeHtml(nazev)} <span>${pocty.get(id)}</span></button>`).join('');
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-kat]');
    if (!b) return;
    const id = b.dataset.kat;
    if (stav.kat.has(id)) stav.kat.delete(id); else stav.kat.add(id);
    b.setAttribute('aria-pressed', String(stav.kat.has(id)));
    obnov();
  });
}

function sklonuj(n) {
  if (n === 1) return 'kauza';
  if (n >= 2 && n <= 4) return 'kauzy';
  return 'kauz';
}

function renderSeznam() {
  const vysledek = filtrujKauzy(data.kauzy, stav);
  const el = $('kzList');
  $('kzPocet').textContent = vysledek.length === data.kauzy.length
    ? `Zobrazeno všech ${vysledek.length} kauz.`
    : `Zobrazeno ${vysledek.length} ${sklonuj(vysledek.length)} z ${data.kauzy.length}.`;
  if (!vysledek.length) {
    el.innerHTML = '<p class="kz-nic">Filtru neodpovídá žádná kauza. Zkuste ubrat podmínky.</p>';
    return;
  }
  const otevrena = decodeURIComponent(location.hash.slice(1));
  let posledniDek = null;
  const casti = [];
  const chrono = stav.razeni !== 'zavaznost';
  for (const k of vysledek) {
    const dek = Math.min(Math.floor(Math.max(k.rok_od ?? 1990, 1990) / 10) * 10, 2020);
    if (chrono && dek !== posledniDek) {
      casti.push(`<h3 class="kz-dekada">${dek === 1990 ? '90. léta' : dek === 2020 ? '2020–2026' : `${dek}–${dek + 9}`}</h3>`);
      posledniDek = dek;
    }
    casti.push(renderKarta(k, { esc: escapeHtml, nazvy, tagNazvy, otevrena: k.id === otevrena }));
  }
  el.innerHTML = casti.join('');
}

function renderVyrazeno() {
  const el = $('kzVyrazeno');
  const pol = data.vyrazeno?.polozky ?? [];
  el.innerHTML = pol.map(p => `<li><strong>${escapeHtml(p.tema)}</strong><span>${escapeHtml(p.duvod)}</span></li>`).join('');
}

function obnov() {
  zapisDoUrl();
  renderSeznam();
}

function otevri(id, scroll = true) {
  if (!data.kauzy.some(k => k.id === id)) return;
  let det = document.getElementById(id);
  if (!det) {
    // Kauza je odfiltrovaná — zrušíme filtr, ať se dá otevřít.
    Object.assign(stav, { q: '', kat: new Set(), dek: '', stav: '', zav: '' });
    syncOvladace();
    obnov();
    det = document.getElementById(id);
  }
  if (!det) return;
  det.open = true;
  history.replaceState(null, '', `${location.pathname}${location.search}#${id}`);
  if (scroll) det.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

function syncOvladace() {
  $('kzQ').value = stav.q;
  $('kzDek').value = stav.dek;
  $('kzStav').value = stav.stav;
  $('kzZav').value = stav.zav;
  $('kzRazeni').value = stav.razeni;
  document.querySelectorAll('.kz-chip').forEach(b => b.setAttribute('aria-pressed', String(stav.kat.has(b.dataset.kat))));
}

function zapojOvladace() {
  let t;
  $('kzQ').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { stav.q = e.target.value; obnov(); }, 180); });
  for (const [id, klic] of [['kzDek', 'dek'], ['kzStav', 'stav'], ['kzZav', 'zav'], ['kzRazeni', 'razeni']]) {
    $(id).addEventListener('change', e => { stav[klic] = e.target.value; obnov(); });
  }
  $('kzList').addEventListener('click', async e => {
    const souv = e.target.closest('[data-kz-otevri]');
    if (souv) { e.preventDefault(); otevri(souv.dataset.kzOtevri); return; }
    const kop = e.target.closest('[data-kz-kopiruj]');
    if (kop) {
      const url = `${location.origin}${location.pathname}#${kop.dataset.kzKopiruj}`;
      try { await navigator.clipboard.writeText(url); kop.textContent = 'Odkaz zkopírován'; }
      catch { kop.textContent = url; }
      setTimeout(() => { kop.textContent = 'Odkaz na kauzu'; }, 2500);
    }
  });
  $('kzList').addEventListener('toggle', e => {
    const d = e.target;
    if (d.matches?.('details.kz-karta') && d.open) history.replaceState(null, '', `${location.pathname}${location.search}#${d.id}`);
  }, true);
  window.addEventListener('hashchange', () => { const id = decodeURIComponent(location.hash.slice(1)); if (id) otevri(id); });
}

async function init() {
  renderModuleNav();
  renderMastheadDate();
  renderFooter();
  renderRelatedTools('kauzy');
  nactiZUrl();
  try {
    const [res, tagy] = await Promise.all([fetch('data/kauzy.json'), fetch('data/hlasy-tagy.json').catch(() => null)]);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
    const t = tagy?.ok ? await tagy.json() : null;
    tagNazvy = new Map((t?.tagy ?? []).map(x => [x.id, x.nazev]));
  } catch (err) {
    $('kzList').innerHTML = renderErrorState('Kauzovník se nepodařilo načíst.', err);
    return;
  }
  nazvy = new Map(data.kauzy.map(k => [k.id, k.nazev]));
  renderHisto(data.kauzy);
  renderCisla(data.kauzy);
  renderChipy(data.kauzy);
  renderVyrazeno();
  syncOvladace();
  zapojOvladace();
  renderSeznam();
  const id = decodeURIComponent(location.hash.slice(1));
  if (id) otevri(id);
}

init();
