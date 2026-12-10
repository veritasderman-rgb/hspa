// Stránka přepisu jednoho čísla Týdenního monitoringu zdravotních hrozeb MZd
// (zprava-mzd-*.html, generuje scripts/build-zpravy-mzd.js). Obsah je statický
// a čitelný i bez skriptu; tady se dokreslí navigace, datum a patička a rozhýbou
// se čísla a grafy, když na ně čtenář dojede.
import './analytics.js';
import { renderModuleNav, renderMastheadDate, renderFooter, injectScrollToTop } from './page-shared.js';

const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

/** Hodnota počítadla v čase t (0–1): rychle na začátku, pomalu u cíle. */
export function countAt(cil, t) {
  const k = Math.min(1, Math.max(0, t));
  return Math.round(cil * (1 - Math.pow(1 - k, 3)));
}

function rozpocitat(el) {
  const cil = Number(el.dataset.count);
  const konec = el.textContent;
  if (!Number.isFinite(cil)) return;
  const t0 = performance.now();
  const krok = (now) => {
    const t = (now - t0) / 1100;
    if (t >= 1) { el.textContent = konec; return; }
    el.textContent = fmt(countAt(cil, t));
    requestAnimationFrame(krok);
  };
  requestAnimationFrame(krok);
}

export function initAnimace(root = document) {
  const klid = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (klid || typeof IntersectionObserver === 'undefined') return;
  const prepis = root.querySelector('.oz-zp-prepis');
  if (!prepis) return;
  prepis.classList.add('oz-zp-anim');
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      e.target.classList.add('is-in');
      e.target.querySelectorAll('[data-count]').forEach(rozpocitat);
    }
  }, { threshold: 0.35 });
  prepis.querySelectorAll('.oz-zp-kpi, .oz-zp-graf, .oz-zp-vyvoj').forEach(el => io.observe(el));
}

if (typeof window !== 'undefined') {
  renderModuleNav('ochrana-zdravi');
  renderMastheadDate();
  renderFooter();
  injectScrollToTop();
  initAnimace();
}
