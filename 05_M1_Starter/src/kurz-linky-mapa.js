// Mapa kurzu jako plán linek (úvodní stránka kurz.html): šest skupin MAPA_KURZU = šest linek,
// modul = stanice, dvojitá čára = návaznost mezi linkami, dole trasa právě rozdělaným modulem.
// Jedny a tytéž odkazy: na široké obrazovce leží na plánu podle POLOHY, na úzké
// se pod sebe skládají linka po lince (jen CSS, src/kurz-linky-mapa.css).
// Klepnutí na stanici otevře modul v nové záložce, „Pokračovat“ zůstává ve stejné.

import { MAPA_KURZU, escapeHtml, jeHotovo, jeOdemceno, nezlom } from './kurz-engine.js';

/** Barvy linek = barvy šesti dimenzí HSPA z manuálu značky, v pořadí MAPA_KURZU.radky. */
export const BARVY_LINEK = ['#2c5a8a', '#9c3450', '#2f6d4f', '#88531f', '#2c7a87', '#5f4a8c'];

/** Rozměr plánu, ke kterému se vztahují POLOHY, TRASY i SPOJKY. */
export const PLAN = { sirka: 1184, vyska: 640 };

/** Střed stanice na plánu. */
export const POLOHY = {
  penize: [60, 78], 'kdo-rozhoduje': [290, 78], uhrady: [520, 78],
  'leky-technologie': [750, 78], 'sit-dostupnost': [520, 228], 'primarni-pece-prevence': [290, 228],
  'verejne-zdravi': [60, 378], 'prevence-mimo-ordinaci': [290, 378], 'determinanty-zdravi': [520, 378],
  'epidemiologie-nakazy': [60, 528], 'epidemiologie-cisla': [520, 528], 'mereni-vykonu': [750, 378],
  'jak-vznika-zmena': [750, 228], 'kvalita-bezpeci': [750, 528],
  'stret-zajmu': [980, 228], inovace: [980, 528],
};

/** Trasa a štítek každé linky, pořadí stanic po trase. */
export const TRASY = [
  { d: 'M60 78H520', stitek: [40, 18], stanice: ['penize', 'kdo-rozhoduje', 'uhrady'] },
  { d: 'M750 78L600 228H290', stitek: [774, 26], stanice: ['leky-technologie', 'sit-dostupnost', 'primarni-pece-prevence'] },
  { d: 'M60 378H520', stitek: [40, 318], stanice: ['verejne-zdravi', 'prevence-mimo-ordinaci', 'determinanty-zdravi'] },
  { d: 'M60 528H600L750 378', stitek: [88, 482], stanice: ['epidemiologie-nakazy', 'epidemiologie-cisla', 'mereni-vykonu'] },
  { d: 'M750 228L704 274V482L750 528', stitek: [730, 168], stanice: ['jak-vznika-zmena', 'kvalita-bezpeci'] },
  { d: 'M980 228V528', stitek: [960, 168], stanice: ['stret-zajmu', 'inovace'] },
];

/** Přestupy mezi linkami. Každý musí být návazností v MAPA_KURZU (hlídá test). */
export const SPOJKY = [
  ['uhrady', 'leky-technologie'], ['uhrady', 'sit-dostupnost'],
  ['primarni-pece-prevence', 'prevence-mimo-ordinaci'], ['verejne-zdravi', 'epidemiologie-nakazy'],
  ['determinanty-zdravi', 'epidemiologie-cisla'], ['mereni-vykonu', 'jak-vznika-zmena'],
  ['jak-vznika-zmena', 'stret-zajmu'], ['kvalita-bezpeci', 'inovace'],
];

const pct = (n, celek) => `${+(n / celek * 100).toFixed(3)}%`;
// Jednopísmenná předložka nesmí zůstat na konci řádku („od nápadu k“ | „úhradě“).
const nazevHtml = s => nezlom(escapeHtml(s)).replace(/ ([ksvzouaiKSVZOUAI]) /g, ' $1\u00a0');
const lekci = n => `${n} ${n === 1 ? 'lekce' : n < 5 ? 'lekce' : 'lekcí'}`;
const hrefModulu = (id, krok) => `kurz.html?m=${encodeURIComponent(id)}${krok ? `&amp;k=${encodeURIComponent(krok)}` : ''}`;

/** Pořadová čísla lekcí modulu, které čtenář otevřel (kroky „l1“, „l2“…). */
export function videneLekce(modul, stavKroku) {
  const videne = new Set(Array.isArray(stavKroku?.videne) ? stavKroku.videne : []);
  return modul.lekce.map((_, i) => i + 1).filter(n => videne.has(`l${n}`));
}

function planSvg() {
  const spojky = SPOJKY.map(([a, b]) => `M${POLOHY[a].join(' ')}L${POLOHY[b].join(' ')}`).join('');
  return `<svg class="kur-linky-plan" viewBox="0 0 ${PLAN.sirka} ${PLAN.vyska}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path class="kur-linky-spojka" d="${spojky}"/><path class="kur-linky-spojka kur-linky-spojka--vnitrek" d="${spojky}"/>
      ${TRASY.map((t, i) => `<path class="kur-linky-trasa" style="--linka:${BARVY_LINEK[i]}" d="${t.d}"/>`).join('')}
    </svg>`;
}

/** Pruh pod plánem: zastávky rozdělaného modulu a jediné hlavní tlačítko. */
function trasaHtml(m, stavKroku, pokracovat) {
  const videne = videneLekce(m, stavKroku);
  const tady = Number(/^l(\d+)$/.exec(pokracovat?.krok || '')?.[1]) || (pokracovat ? 0 : 1);
  const zastavky = m.lekce.map((l, i) => {
    const n = i + 1;
    const stav = n === tady ? 'tady' : videne.includes(n) ? 'hotovo' : 'dal';
    return `<li class="kur-linky-zastavka kur-linky-zastavka--${stav}"${n === tady ? ' aria-current="step"' : ''}><a href="${hrefModulu(m.id, `l${n}`)}">
          <span class="kur-linky-bod" aria-hidden="true"></span><span>${nazevHtml(l.nadpis)}${stav === 'hotovo' ? '<span class="kur-linky-skryte"> (otevřeno)</span>' : ''}</span></a></li>`;
  }).join('');
  return `<section class="kur-linky-trasou" aria-labelledby="kurLinkyTrasa">
      <h2 class="kur-linky-trasa-nadpis" id="kurLinkyTrasa">${pokracovat ? 'Tady jste skončili' : 'Tady se začíná'}: ${escapeHtml(m.nazev)}</h2>
      <ol class="kur-linky-zastavky">${zastavky}</ol>
      <a class="kur-linky-jet" href="${hrefModulu(m.id, pokracovat?.krok || 'l1')}">${pokracovat ? 'Pokračovat' : 'Začít první lekcí'}</a>
    </section>`;
}

/**
 * Celá sekce. postup = výsledky kvízů (nactiPostup), kroky = otevřené kroky (nactiKroky),
 * pokracovat = { modul, krok, nazev } posledního rozdělaného místa, nebo null.
 */
export function linkyHtml({ moduly, postup = {}, kroky = {}, odemceno = false, pokracovat = null }) {
  const podle = new Map(moduly.map((m, i) => [m.id, { m, i }]));
  const cil = podle.has(pokracovat?.modul) ? pokracovat : null;
  const stanice = (id, k) => {
    const z = podle.get(id);
    if (!z) return '';
    const { m, i } = z;
    const hotovo = jeHotovo(postup, m);
    const tady = cil?.modul === id;
    const videne = videneLekce(m, kroky?.[id]).length;
    const stav = hotovo ? 'Hotovo' : videne ? `Otevřené ${videne} z ${lekci(m.lekce.length).replace('lekce', 'lekcí')}` : lekci(m.lekce.length);
    const zamek = !jeOdemceno(i, odemceno);
    const [x, y] = POLOHY[id] || [0, 0];
    return `<li class="kur-linky-stanice${hotovo ? ' kur-linky-stanice--hotovo' : ''}${tady ? ' kur-linky-stanice--tady' : ''}" style="--x:${pct(x, PLAN.sirka)};--y:${pct(y, PLAN.vyska)}${x === 520 && y > 200 && y < 400 ? ';--w:184px' : ''}">
          <a href="${hrefModulu(id)}" target="_blank" rel="noopener" data-stanice="${escapeHtml(id)}" data-popis="${escapeHtml(m.podtitul)}">
            <span class="kur-linky-cislo"><span class="kur-linky-skryte">Modul </span>${m.cislo}</span>
            <span class="kur-linky-popis"><span class="kur-linky-nazev">${nazevHtml(m.nazev)}</span>
            <span class="kur-linky-stav">${tady ? 'Jste tady. ' : ''}${stav}${zamek ? ', odemkne se e-mailem' : ''}</span></span><span class="kur-linky-skryte"> (otevře se v nové záložce)</span>
          </a></li>`;
  };
  const linky = TRASY.map((t, i) => {
    const [x, y] = t.stitek;
    return `<li class="kur-linky-linka" style="--linka:${BARVY_LINEK[i]};--x:${pct(x, PLAN.sirka)};--y:${pct(y, PLAN.vyska)}">
        <h3 class="kur-linky-stitek">${escapeHtml(MAPA_KURZU.radky[i].stitek)}</h3>
        <ol class="kur-linky-stanice-seznam">${t.stanice.map(stanice).join('')}</ol>
      </li>`;
  }).join('');
  const hotovych = moduly.filter(m => jeHotovo(postup, m)).length;
  const rozdelany = podle.get(cil?.modul)?.m || moduly[0];
  const vychozi = 'Dvojitá čára je přestup: moduly na sebe navazují.';
  return `<div class="kur-linky-mapa" data-linky>
    ${trasaHtml(rozdelany, kroky?.[rozdelany.id], cil)}
    <nav class="kur-linky-ram" aria-label="Mapa kurzu">
      <div class="kur-linky-hlava"><h2 class="kur-linky-nadpis">Mapa kurzu</h2>
        <p class="kur-linky-postup">Hotové ${hotovych} z ${moduly.length} modulů <span class="kur-linky-meridlo" aria-hidden="true"><span style="width:${pct(hotovych, moduly.length)}"></span></span></p></div>
      <div class="kur-linky-plocha">${planSvg()}<ol class="kur-linky-seznam">${linky}</ol></div>
      <p class="kur-linky-detail" data-linky-detail data-vychozi="${vychozi}">${vychozi}</p>
    </nav>
  </div>`;
}

/** Najetí myší nebo fokus na stanici ukáže pod plánem, o čem modul je. */
export function wireLinky(koren) {
  const el = koren?.matches?.('[data-linky]') ? koren : koren?.querySelector?.('[data-linky]');
  const detail = el?.querySelector('[data-linky-detail]');
  if (!detail) return;
  const ukaz = (a) => { detail.textContent = a ? a.dataset.popis : detail.dataset.vychozi; };
  el.querySelectorAll('[data-stanice]').forEach((a) => {
    a.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') ukaz(a); });
    a.addEventListener('focus', () => ukaz(a));
  });
}
