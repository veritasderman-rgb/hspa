// Laboratoře kurzu: vstupní bod pro lekci i pro samostatnou stránku
// kurz-laborator.html. Lekce vloží labHtml(id) (jen krátký blok s tlačítkem)
// a zavolá wireLab(prvek, id). Kód laboratoře, její data a styly se načtou
// až po kliknutí, lekce bez laboratoře tedy nic navíc nestahuje.
// Data: data/kurz-laboratore.json. Čisté funkce: src/kurz-lab-engine.js.
// Postup se ukládá jen do localStorage a nepodmiňuje certifikát.
//
// Zapojení do lekce: src/kurz.js načte tento soubor dynamicky s prvním otevřeným modulem
// (úvodní stránka kurzu ho nestahuje), za text lekce vloží labHtml(id) pro každou laboratoř
// z labyLekce(modul, lekce) a po vykreslení zavolá wireLab.
// Ke které lekci laboratoř patří, říká LABORATORE v src/kurz-lab-engine.js.

import { escapeHtml } from './kurz-engine.js';
import { LABORATORE } from './kurz-lab-engine.js';
import { STAB } from './kurz-stab-registrace.js';

const MODULY = {
  'kurz-lab-sireni': () => import('./kurz-lab-sireni.js'),
  'kurz-lab-ohnisko': () => import('./kurz-lab-ohnisko.js'),
  [STAB.id]: STAB.nacti,
};

let data = null;
function nactiData() {
  if (!data) {
    data = fetch('data/kurz-laboratore.json').then((r) => {
      if (!r.ok) throw new Error(`data/kurz-laboratore.json: HTTP ${r.status}`);
      return r.json();
    }).catch((e) => { data = null; throw e; });
  }
  return data;
}

function pripojStyly() {
  if (document.querySelector('link[data-kurz-lab-css]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'src/kurz-lab.css';
  l.dataset.kurzLabCss = '1';
  document.head.appendChild(l);
}

/** Blok „Laboratoř“ pod textem lekce. Neznámé id vrací prázdný řetězec. */
export function labHtml(id) {
  const l = LABORATORE[id];
  if (!l) return '';
  const i = escapeHtml(id);
  if (l.stranka) {
    return `
    <section class="kur-lab" data-lab="${i}" aria-labelledby="${i}-nadpis">
      <p class="kur-lab-stitek">Laboratoř · asi ${l.minut} minut · nepovinná</p>
      <h3 class="kur-lab-nadpis" id="${i}-nadpis">${escapeHtml(l.nazev)}</h3>
      <p class="kur-lab-popis">${escapeHtml(l.popis)}</p>
      <p class="kur-lab-start"><a class="kur-tlacitko kur-tlacitko--odkaz" href="${escapeHtml(l.stranka)}" target="_blank" rel="noopener">Otevřít hru<span class="kur-sr"> ${escapeHtml(l.nazev)} (nová záložka)</span> →</a>
        <span class="kur-lab-pozn">Otevře se v nové záložce, potřebuje širší obrazovku. Postup se ukládá jen ve vašem prohlížeči. Na certifikát nemá vliv.</span></p>
    </section>`;
  }
  return `
    <section class="kur-lab" data-lab="${i}" aria-labelledby="${i}-nadpis">
      <p class="kur-lab-stitek">Laboratoř · asi ${l.minut} minut · nepovinná</p>
      <h3 class="kur-lab-nadpis" id="${i}-nadpis" tabindex="-1">${escapeHtml(l.nazev)}</h3>
      <div data-lab-uvod>
        <p class="kur-lab-popis">${escapeHtml(l.popis)}</p>
        <p class="kur-lab-start"><button type="button" class="kur-tlacitko" data-lab-start>Otevřít laboratoř</button>
          <span class="kur-lab-pozn">Postup se ukládá jen ve vašem prohlížeči. Na certifikát nemá vliv.</span></p>
        <p class="kur-chyba" role="alert" data-lab-chyba></p>
      </div>
      <div class="kur-lab-plocha" data-lab-plocha hidden></div>
    </section>`;
}

/**
 * Oživí blok vložený přes labHtml. `prvek` je blok sám nebo jeho předek.
 * Volby: `hned` = otevřít bez kliknutí (samostatná stránka), `storage` = úložiště
 * (výchozí localStorage; null = nic neukládat).
 */
export function wireLab(prvek, id, { hned = false, storage } = {}) {
  const blok = prvek?.matches?.(`[data-lab="${id}"]`) ? prvek : prvek?.querySelector?.(`[data-lab="${id}"]`);
  if (!blok || !MODULY[id] || blok.dataset.labZapojeno) return;
  blok.dataset.labZapojeno = '1';
  pripojStyly();
  const tlacitko = blok.querySelector('[data-lab-start]');
  const chyba = blok.querySelector('[data-lab-chyba]');
  const otevri = async () => {
    tlacitko.disabled = true;
    tlacitko.textContent = 'Načítám…';
    chyba.textContent = '';
    try {
      const [d, m] = await Promise.all([nactiData(), MODULY[id]()]);
      const lab = d?.laboratore?.[id];
      if (!lab) throw new Error(`laboratoř ${id} v datech chybí`);
      blok.querySelector('[data-lab-uvod]').hidden = true;
      const plocha = blok.querySelector('[data-lab-plocha]');
      plocha.hidden = false;
      await m.spust(plocha, lab, { id, storage });
      if (!hned) blok.querySelector('.kur-lab-nadpis').focus({ preventScroll: true });
    } catch (e) {
      console.error(e);
      blok.querySelector('[data-lab-uvod]').hidden = false;
      blok.querySelector('[data-lab-plocha]').hidden = true;
      tlacitko.disabled = false;
      tlacitko.textContent = 'Otevřít laboratoř';
      chyba.textContent = 'Laboratoř se nepodařilo načíst. Zkuste to znovu.';
    }
  };
  tlacitko.addEventListener('click', otevri);
  if (hned) otevri();
}
