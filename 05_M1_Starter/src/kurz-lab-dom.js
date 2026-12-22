// Laboratoře kurzu: drobné pomůcky pro prohlížeč, společné oběma laboratořím.

import { escapeHtml } from './kurz-engine.js';
import { KLIC_LAB, nactiLab, zapisLab } from './kurz-lab-engine.js';

/** Úložiště prohlížeče, nebo null (soukromý režim, zakázané cookies). */
export function uloziste() {
  try { return window.localStorage; } catch { return null; }
}

export function nactiStav(storage, id) {
  return nactiLab(storage)[id] || null;
}

/** Uloží stav jedné laboratoře; když úložiště nejde použít, laboratoř běží dál bez paměti. */
export function ulozStav(storage, id, stav) {
  try { storage?.setItem(KLIC_LAB, JSON.stringify(zapisLab(nactiLab(storage), id, stav))); } catch { /* bez úložiště */ }
}

/**
 * Zavolá `kresli(sirka)` hned a pak při každé změně šířky prvku. Grafy se kreslí
 * v pixelech prvku, aby popisky zůstaly čitelné i na úzkém displeji.
 */
export function sledujSirku(prvek, kresli) {
  let posledni = -1;
  const krok = () => {
    const w = Math.round(prvek.clientWidth);
    if (w > 0 && w !== posledni) { posledni = w; kresli(w); }
  };
  krok();
  if (typeof ResizeObserver === 'function') new ResizeObserver(krok).observe(prvek);
  else window.addEventListener('resize', krok);
  return () => { posledni = -1; krok(); };
}

/** Rozbalovací seznam zdrojů laboratoře; kotvy odpovídají sOdkazy(). */
export function zdrojeHtml(labId, zdroje) {
  return `
    <details class="kur-lab-zdroje" data-lab-zdroje>
      <summary>Zdroje laboratoře (${zdroje.length})</summary>
      <ol>${zdroje.map(z => `<li id="${escapeHtml(labId)}-zdroj-${z.id}" value="${z.id}"><a href="${escapeHtml(z.url)}" target="_blank" rel="noopener">${escapeHtml(z.titul)}</a></li>`).join('')}</ol>
    </details>`;
}

/** Odkaz na zdroj nejdřív rozbalí seznam zdrojů, aby na něj prohlížeč mohl skočit. */
export function zapojZdroje(koren) {
  koren.addEventListener('click', (ev) => {
    if (!ev.target.closest?.('.kur-ref')) return;
    const d = koren.querySelector('[data-lab-zdroje]');
    if (d) d.open = true;
  });
}

/** Zkrácený pohyb: grafy a pruhy se nemají animovat. */
export function bezPohybu() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}
