// Klikací mapa (schéma) pro kurz: řádky uzlů shora dolů, šipky mezi nimi,
// po kliknutí na uzel krátké vysvětlení a odkaz na lekci nebo modul.
// Uzly jsou tlačítka v HTML (čitelné i na mobilu), šipky dokresluje SVG
// podle skutečné polohy uzlů (wireMapa, překreslí se při změně šířky).
// Data map modulů: data/kurz-mapy.json, kontrola validujMapu v kurz-engine.js.

import { escapeHtml } from './kurz-engine.js';

/**
 * mapa: { titul, popis, radky: [{ stitek?, uzly: [id] }], hrany: [{ z, do, popis? }],
 *         uzly: { id: { nazev, hodnota?, znacka?, skupina?, popis, cil?: { href, krok?, text } } } }
 * volby.zvyraznit = skupina (např. číslo lekce), jejíž uzly se zvýrazní jako „tady jste“.
 */
export function mapaHtml(mapa, { zvyraznit = null, napoveda = 'Klikněte na kterýkoli prvek obrázku.' } = {}) {
  const uzel = (id) => {
    const u = mapa.uzly[id];
    if (!u) return '';
    const tady = zvyraznit !== null && u.skupina === zvyraznit;
    return `<button type="button" class="kur-mapa-uzel${tady ? ' kur-mapa-uzel--tady' : ''}${u.hotovo ? ' kur-mapa-uzel--hotovo' : ''}" data-uzel="${escapeHtml(id)}" aria-pressed="false">
        ${u.znacka ? `<span class="kur-mapa-znacka">${escapeHtml(u.znacka)}${u.hotovo ? ' ✓' : ''}</span>` : ''}
        ${u.hodnota ? `<span class="kur-mapa-hodnota">${escapeHtml(u.hodnota)}</span>` : ''}
        <span class="kur-mapa-nazev">${escapeHtml(u.nazev)}</span>
      </button>`;
  };
  return `<figure class="kur-mapa" data-mapa>
      <figcaption class="kur-mapa-hlava"><strong>${escapeHtml(mapa.titul)}</strong>${mapa.popis ? ` <span>${escapeHtml(mapa.popis)}</span>` : ''}</figcaption>
      <div class="kur-mapa-plocha" data-plocha>
        <svg class="kur-mapa-hrany" data-hrany aria-hidden="true" focusable="false"></svg>
        ${mapa.radky.map(r => `
        <div class="kur-mapa-radek">
          ${r.stitek ? `<p class="kur-mapa-stitek">${escapeHtml(r.stitek)}</p>` : ''}
          <div class="kur-mapa-uzly">${r.uzly.map(uzel).join('')}</div>
        </div>`).join('')}
      </div>
      <div class="kur-mapa-detail" data-detail aria-live="polite"><p class="kur-mapa-napoveda">${escapeHtml(napoveda)}</p></div>
    </figure>`;
}

function detailHtml(u) {
  const cil = u.cil
    ? `<p class="kur-mapa-cil"><a class="kur-tlacitko kur-tlacitko--odkaz" href="${escapeHtml(u.cil.href)}"${u.cil.krok ? ` data-krok="${escapeHtml(u.cil.krok)}"` : ''}>${escapeHtml(u.cil.text)} →</a></p>`
    : '';
  return `${u.kicker ? `<p class="kur-mapa-kicker">${escapeHtml(u.kicker)}</p>` : ''}
    <p class="kur-mapa-detail-nazev">${escapeHtml(u.nazev)}${u.hodnota ? ` <span>· ${escapeHtml(u.hodnota)}</span>` : ''}</p>
    <p class="kur-mapa-detail-popis">${escapeHtml(u.popis || '')}</p>${cil}`;
}

const NS = 'http://www.w3.org/2000/svg';

function kresliHrany(figura, mapa) {
  const plocha = figura.querySelector('[data-plocha]');
  const svg = figura.querySelector('[data-hrany]');
  const p = plocha.getBoundingClientRect();
  if (!p.width || !p.height) return;
  svg.setAttribute('width', p.width);
  svg.setAttribute('height', p.height);
  svg.setAttribute('viewBox', `0 0 ${p.width} ${p.height}`);
  const idSipky = `kurSipka-${figura.dataset.mapaId}`;
  svg.innerHTML = `<defs><marker id="${idSipky}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1 L9 5 L0 9 z" class="kur-mapa-hrot"/></marker></defs>`;
  const obdelnik = (id) => {
    const el = figura.querySelector(`[data-uzel="${CSS.escape(id)}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { l: r.left - p.left, t: r.top - p.top, r: r.right - p.left, b: r.bottom - p.top, cx: r.left - p.left + r.width / 2, cy: r.top - p.top + r.height / 2 };
  };
  let poradiHrany = 0;
  for (const h of mapa.hrany || []) {
    // Popisky se střídavě posouvají po šipce, aby se u sbíhajících šipek nepřekryly.
    const kde = 0.3 + (poradiHrany++ % 2) * 0.28;
    const a = obdelnik(h.z);
    const b = obdelnik(h.do);
    if (!a || !b) continue;
    let x1, y1, x2, y2;
    const stejnyRadek = Math.abs(a.cy - b.cy) < Math.min(a.b - a.t, b.b - b.t) / 2;
    if (stejnyRadek) {
      y1 = y2 = (Math.max(a.t, b.t) + Math.min(a.b, b.b)) / 2;
      if (a.cx < b.cx) { x1 = a.r + 2; x2 = b.l - 3; } else { x1 = a.l - 2; x2 = b.r + 3; }
    } else {
      // Konce šipky se posunou k sobě, aby víc šipek z jednoho uzlu nesplynulo.
      const posun = Math.max(-0.32, Math.min(0.32, (b.cx - a.cx) / Math.max(1, p.width))) ;
      x1 = a.cx + posun * (a.r - a.l);
      x2 = b.cx - posun * (b.r - b.l);
      if (a.cy < b.cy) { y1 = a.b + 2; y2 = b.t - 3; } else { y1 = a.t - 2; y2 = b.b + 3; }
    }
    const cara = document.createElementNS(NS, 'line');
    cara.setAttribute('x1', x1); cara.setAttribute('y1', y1); cara.setAttribute('x2', x2); cara.setAttribute('y2', y2);
    cara.setAttribute('class', 'kur-mapa-cara');
    cara.setAttribute('marker-end', `url(#${idSipky})`);
    cara.dataset.z = h.z; cara.dataset.do = h.do;
    svg.appendChild(cara);
    const delka = Math.hypot(x2 - x1, y2 - y1);
    if (h.popis && delka > (stejnyRadek ? 70 : 26)) {
      const text = document.createElementNS(NS, 'text');
      text.setAttribute('x', stejnyRadek ? (x1 + x2) / 2 : x1 + (x2 - x1) * kde);
      text.setAttribute('y', stejnyRadek ? y1 - 6 : y1 + (y2 - y1) * kde + 4);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('class', 'kur-mapa-popisek');
      text.textContent = h.popis;
      svg.appendChild(text);
    }
  }
}

let poradi = 0;

/** Oživí mapu vykreslenou přes mapaHtml: šipky, výběr uzlu, detail. */
export function wireMapa(figura, mapa, { vyber = null } = {}) {
  if (!figura) return;
  figura.dataset.mapaId = String(++poradi);
  const detail = figura.querySelector('[data-detail]');
  const zvol = (id) => {
    const u = mapa.uzly[id];
    if (!u) return;
    figura.querySelectorAll('[data-uzel]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.uzel === id)));
    figura.querySelectorAll('.kur-mapa-cara').forEach(c => c.classList.toggle('kur-mapa-cara--aktivni', c.dataset.z === id || c.dataset.do === id));
    figura.dataset.vybrano = id;
    detail.innerHTML = detailHtml(u);
  };
  figura.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-uzel]');
    if (b) zvol(b.dataset.uzel);
  });
  const prekresli = () => {
    kresliHrany(figura, mapa);
    if (figura.dataset.vybrano) zvol(figura.dataset.vybrano);
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(prekresli).observe(figura.querySelector('[data-plocha]'));
  else window.addEventListener('resize', prekresli);
  prekresli();
  if (vyber) zvol(vyber);
}
