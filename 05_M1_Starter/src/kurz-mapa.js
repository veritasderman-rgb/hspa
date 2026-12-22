// Klikací mapa (schéma) pro kurz: řádky uzlů shora dolů, šipky mezi nimi,
// klepnutí na uzel otevře jeho lekci nebo modul v nové záložce, najetí myší nebo
// fokus ukáže pod mapou krátké vysvětlení. Uzly jsou odkazy v HTML (čitelné i na mobilu), šipky dokresluje SVG
// podle skutečné polohy uzlů (wireMapa, překreslí se při změně šířky).
// Data map modulů: data/kurz-mapy.json, kontrola validujMapu v kurz-engine.js.

import { escapeHtml } from './kurz-engine.js';

/**
 * mapa: { titul, popis, radky: [{ stitek?, uzly: [id] }], hrany: [{ z, do, popis? }],
 *         uzly: { id: { nazev, hodnota?, znacka?, skupina?, popis, cil?: { href, krok?, text }, souvisi?: [{ href, text }] } } }
 * volby.zvyraznit = skupina (např. číslo lekce), jejíž uzly se zvýrazní jako „tady jste“.
 */
export function mapaHtml(mapa, { zvyraznit = null, napoveda = 'Klepnutím na prvek otevřete lekci v nové záložce.' } = {}) {
  const uzel = (id) => {
    const u = mapa.uzly[id];
    if (!u) return '';
    const tady = zvyraznit !== null && u.skupina === zvyraznit;
    // Klepnutí na prvek otevře jeho lekci nebo modul rovnou v nové záložce. Prvky lekce, kterou
    // čtenář právě čte, nikam nevedou: jsou to tlačítka a ukážou jen vysvětlení pod mapou.
    const odkaz = u.cil && !tady;
    const znacka = odkaz
      ? `a href="${escapeHtml(u.cil.href)}" target="_blank" rel="noopener"`
      : 'button type="button" aria-pressed="false"';
    return `<${znacka} class="kur-mapa-uzel${tady ? ' kur-mapa-uzel--tady' : ''}${u.hotovo ? ' kur-mapa-uzel--hotovo' : ''}" data-uzel="${escapeHtml(id)}">
        ${u.znacka ? `<span class="kur-mapa-znacka">${escapeHtml(u.znacka)}${u.hotovo ? ' ✓' : ''}</span>` : ''}
        ${u.hodnota ? `<span class="kur-mapa-hodnota">${escapeHtml(u.hodnota)}</span>` : ''}
        <span class="kur-mapa-nazev">${escapeHtml(u.nazev)}</span>${odkaz ? '<span class="kur-mapa-nove"> (otevře se v nové záložce)</span>' : ''}
      </${odkaz ? 'a' : 'button'}>`;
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
  const souvisi = (u.souvisi || []).length
    ? `<p class="kur-mapa-souvisi">Souvisí také: ${u.souvisi.map(x => `<a href="${escapeHtml(x.href)}">${escapeHtml(x.text)}</a>`).join(', ')}</p>`
    : '';
  return `${u.kicker ? `<p class="kur-mapa-kicker">${escapeHtml(u.kicker)}</p>` : ''}
    <p class="kur-mapa-detail-nazev">${escapeHtml(u.nazev)}${u.hodnota ? ` <span>· ${escapeHtml(u.hodnota)}</span>` : ''}</p>
    <p class="kur-mapa-detail-popis">${escapeHtml(u.popis || '')}</p>${souvisi}${cil}`;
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
  const popisky = []; // obdélníky už umístěných popisků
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
    // Štítek řádku stojí nad uzly a šipku by zakryl: šipka, která by přes něj vedla,
    // končí nad ním a popisek dostane vedle sebe.
    let zkracena = false;
    let stitekRadku = null; // obdélník štítku dolního řádku (pro popisek šipky)
    if (!stejnyRadek) {
      const dolni = a.cy < b.cy ? h.do : h.z;
      const st = figura.querySelector(`[data-uzel="${CSS.escape(dolni)}"]`)?.closest('.kur-mapa-radek')?.querySelector('.kur-mapa-stitek');
      if (st) {
        const r = st.getBoundingClientRect();
        const S = { l: r.left - p.left - 4, r: r.right - p.left + 4, t: r.top - p.top, b: r.bottom - p.top };
        stitekRadku = S;
        const xV = y => x1 + (x2 - x1) * ((y - y1) / (y2 - y1 || 1));
        const xs = xV((S.t + S.b) / 2);
        if (xs > S.l && xs < S.r) {
          if (a.cy < b.cy) { const y = S.t - 4; x2 = xV(y); y2 = y; } else { const y = S.t - 4; x1 = xV(y); y1 = y; }
          zkracena = true;
        }
      }
    }
    const cara = document.createElementNS(NS, 'line');
    cara.setAttribute('x1', x1); cara.setAttribute('y1', y1); cara.setAttribute('x2', x2); cara.setAttribute('y2', y2);
    cara.setAttribute('class', 'kur-mapa-cara');
    cara.setAttribute('marker-end', `url(#${idSipky})`);
    cara.dataset.z = h.z; cara.dataset.do = h.do;
    svg.appendChild(cara);
    const delka = Math.hypot(x2 - x1, y2 - y1);
    if (h.popis && (zkracena ? delka > 8 : delka > (stejnyRadek ? 70 : 26))) {
      const text = document.createElementNS(NS, 'text');
      text.setAttribute('x', zkracena ? Math.max(x1, x2) + 7 : stejnyRadek ? (x1 + x2) / 2 : x1 + (x2 - x1) * kde);
      text.setAttribute('y', zkracena ? (y1 + y2) / 2 + 4 : stejnyRadek ? y1 - 6 : y1 + (y2 - y1) * kde + 4);
      text.setAttribute('text-anchor', zkracena ? 'start' : 'middle');
      text.setAttribute('class', 'kur-mapa-popisek');
      text.textContent = h.popis;
      svg.appendChild(text);
      // Popisek šipky nesmí ležet přes štítek řádku („hlásí případ“ × „ŠETŘENÍ A EVIDENCE“):
      // když se překrývají nebo skoro dotýkají, posune se nad štítek; kdyby tam nebylo místo, vedle něj.
      if (stitekRadku && !zkracena && typeof text.getBBox === 'function') {
        const bb = text.getBBox();
        const S = stitekRadku;
        if (bb.x < S.r && bb.x + bb.width > S.l && bb.y < S.b + 2 && bb.y + bb.height > S.t - 7) {
          const nahore = S.t - 11;
          if (nahore - bb.height > Math.min(y1, y2) + 4) text.setAttribute('y', nahore);
          else { text.setAttribute('x', S.r + 6); text.setAttribute('text-anchor', 'start'); }
        }
      }
      // Dva popisky se nesmějí překrýt: druhý se posune po své šipce, a když nikde není místo, vynechá se.
      if (typeof text.getBBox === 'function') {
        const koliduje = () => { const q = text.getBBox(); return popisky.some(o => q.x < o.x + o.width + 3 && q.x + q.width + 3 > o.x && q.y < o.y + o.height + 1 && q.y + q.height + 1 > o.y); };
        if (koliduje() && !stejnyRadek) {
          text.setAttribute('text-anchor', 'middle');
          for (const d of [0.5, 0.72, 0.22, 0.4, 0.64]) {
            text.setAttribute('x', x1 + (x2 - x1) * d);
            text.setAttribute('y', y1 + (y2 - y1) * d + 4);
            const q = text.getBBox();
            const pres = stitekRadku && q.x < stitekRadku.r && q.x + q.width > stitekRadku.l && q.y < stitekRadku.b && q.y + q.height > stitekRadku.t;
            if (!koliduje() && !pres) break;
          }
        }
        if (koliduje()) text.remove(); else popisky.push(text.getBBox());
      }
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
    figura.querySelectorAll('[data-uzel]').forEach((b) => {
      const vybrany = b.dataset.uzel === id;
      b.classList.toggle('kur-mapa-uzel--vybrano', vybrany);
      if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(vybrany));
    });
    figura.querySelectorAll('.kur-mapa-cara').forEach(c => c.classList.toggle('kur-mapa-cara--aktivni', c.dataset.z === id || c.dataset.do === id));
    figura.dataset.vybrano = id;
    detail.innerHTML = detailHtml(u);
  };
  figura.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-uzel]');
    if (b) zvol(b.dataset.uzel); // odkaz se zároveň otevře v nové záložce, vysvětlení tu zůstane
  });
  figura.querySelectorAll('[data-uzel]').forEach((b) => {
    b.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') zvol(b.dataset.uzel); });
    b.addEventListener('focus', () => zvol(b.dataset.uzel));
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
