// Obrázky v textu lekcí kurzu: grafy, schémata, organigramy a časové osy.
// grafikaHtml(obrazek) je čistá funkce (HTML a inline styly šířek, žádná knihovna,
// žádný canvas); wireGrafiky(koren) v prohlížeči dokreslí spojnice mezi uzly
// schémat a spustí decentní náběh pruhů. Data: data/kurz-grafiky.json,
// kontrola validujGrafiky v kurz-engine.js, vzhled .kur-graf* v kurz.css.
// Každý obrázek nese údaje i jako text (seznam, tabulka), kresba je aria-hidden.

import { escapeHtml, nezlom } from './kurz-engine.js';

// Text v obrázku: číslo se nesmí zalomit uprostřed ani před jednotkou („20 %“, „1 477 271“),
// znak paragrafu nesmí zůstat na konci řádku bez čísla.
const e = s => nezlom(escapeHtml(s)).replace(/§ (?=\d)/g, '§\u00a0');

const cislo = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const pct = (v, max) => (max > 0 ? Math.max(0, Math.min(100, (cislo(v) / max) * 100)) : 0);
const sirka = p => `${Math.round(p * 100) / 100}%`;
const pole = v => (Array.isArray(v) ? v : []);
const trida = (zaklad, o) => `${zaklad}${o?.hi ? ` ${zaklad}--hi` : ''}${o?.mute ? ` ${zaklad}--mute` : ''}`;
const poznamka = d => (d?.note ? `<p class="kur-graf-pozn">${e(d.note)}</p>` : '');

/* ---------- jednotlivé typy ---------- */

function sloupce(d) {
  const bars = pole(d.bars);
  const max = Math.max(0, ...bars.map(b => Math.abs(cislo(b.value))));
  return `<ul class="kur-graf-sloupce">${bars.map(b => {
    const inner = b.inner && typeof b.inner === 'object' ? b.inner : null;
    return `
    <li class="${trida('kur-graf-sloupec', b)}">
      <span class="kur-graf-sloupec-popis">${e(b.label)}</span>
      <span class="kur-graf-sloupec-hodnota">${e(b.text ?? '')}</span>
      <span class="kur-graf-drah" aria-hidden="true"><span class="kur-graf-pruh" data-rust style="width:${sirka(pct(Math.abs(cislo(b.value)), max))}"></span>${inner ? `<span class="kur-graf-pruh kur-graf-pruh--vnitrni" data-rust style="width:${sirka(pct(Math.abs(cislo(inner.value)), max))}"></span>` : ''}</span>
      ${inner ? `<span class="kur-graf-vnitrni"><span class="kur-graf-ctverec kur-graf-ctverec--vnitrni" aria-hidden="true"></span>${/^z toho\b/i.test(String(inner.label)) ? '' : 'z toho '}${e(inner.label)}: <strong>${e(inner.text ?? '')}</strong></span>` : ''}
    </li>`;
  }).join('')}</ul>${poznamka(d)}`;
}

function rozpad(d) {
  const total = d.total || {};
  const parts = pole(d.parts);
  const soucet = parts.reduce((s, p) => s + Math.abs(cislo(p.value)), 0);
  const celek = Math.max(Math.abs(cislo(total.value)), soucet);
  const zbytek = celek - soucet;
  let odstin = 0;
  const tridy = parts.map(p => (p.hi ? 'kur-graf-dil--hi' : `kur-graf-dil--o${odstin++ % 4}`));
  return `
    <p class="kur-graf-celek"><span>${e(total.label ?? '')}</span> <strong>${e(total.text ?? '')}</strong></p>
    <div class="kur-graf-rozpad" aria-hidden="true">${parts.map((p, i) => {
      const w = pct(Math.abs(cislo(p.value)), celek);
      return `<span class="kur-graf-dil ${tridy[i]}" data-rust style="width:${sirka(w)}">${w >= 7 ? i + 1 : ''}</span>`;
    }).join('')}${zbytek > 0 ? '<span class="kur-graf-dil kur-graf-dil--zbytek"></span>' : ''}</div>
    <ol class="kur-graf-legenda">${parts.map((p, i) => `
      <li class="kur-graf-legenda-radek${p.hi ? ' kur-graf-legenda-radek--hi' : ''}"><span class="kur-graf-ctverec ${tridy[i]}" aria-hidden="true">${i + 1}</span><span class="kur-graf-legenda-popis">${e(p.label)}</span><strong class="kur-graf-legenda-hodnota">${e(p.text ?? '')}</strong></li>`).join('')}${zbytek > 0 ? `
      <li class="kur-graf-legenda-radek kur-graf-legenda-radek--zbytek"><span class="kur-graf-ctverec kur-graf-dil--zbytek" aria-hidden="true"></span><span class="kur-graf-legenda-popis">${e(d.zbytek || 'ostatní')}</span></li>` : ''}
    </ol>${poznamka(d)}`;
}

// Úroveň uzlu v organigramu: výslovné `level`, jinak hloubka podle `parent`.
export function urovneOrganigramu(nodes) {
  const podleId = new Map(pole(nodes).map(n => [n.id, n]));
  const hloubka = (n, videno = new Set()) => {
    if (Number.isInteger(n.level) && n.level >= 0) return n.level;
    const r = n.parent !== undefined ? podleId.get(n.parent) : null;
    if (!r || videno.has(n.id)) return 0;
    videno.add(n.id);
    return hloubka(r, videno) + 1;
  };
  return new Map(pole(nodes).map(n => [n.id, hloubka(n)]));
}

function uzelHtml(n) {
  return `<div class="${trida('kur-graf-uzel', n)}" data-guzel="${e(n.id)}"><span class="kur-graf-uzel-nazev">${e(n.label)}</span>${n.sub ? `<span class="kur-graf-uzel-pod">${e(n.sub)}</span>` : ''}</div>`;
}

// Společná kostra pro `tok` a `organigram`: řádky uzlů, spojnice dokreslí wireGrafiky.
function schema(radky, hrany, nodes, druh) {
  const nazev = new Map(nodes.map(n => [n.id, n.label]));
  const platne = hrany.filter(h => nazev.has(h.z) && nazev.has(h.do));
  const hranyAttr = e(JSON.stringify(platne));
  const maxVRade = Math.max(1, ...radky.map(r => r.length));
  // Popsaná šipka mezi sousedy v jednom řádku potřebuje širší mezeru, jinak se popisek nevejde.
  const vRadeSPopisem = r => r.length <= 3 && platne.some(h => h.popis && r.some(n => n.id === h.z) && r.some(n => n.id === h.do));
  return `
    <div class="kur-graf-plocha kur-graf-plocha--${druh}${maxVRade > 3 ? ' kur-graf-plocha--husta' : ''}" data-gplocha data-ghrany="${hranyAttr}">
      <svg class="kur-graf-hrany" data-gsvg aria-hidden="true" focusable="false"></svg>
      ${radky.map(r => `<div class="kur-graf-radek${vRadeSPopisem(r) ? ` kur-graf-radek--popis${r.length <= 2 ? ' kur-graf-radek--dva' : ''}` : ''}">${r.map(uzelHtml).join('')}</div>`).join('')}
    </div>
    ${platne.length ? `<ul class="kur-graf-vazby kur-sr">${platne.map(h => `<li>${e(nazev.get(h.z))} → ${e(nazev.get(h.do))}${h.popis ? ` (${e(h.popis)})` : ''}</li>`).join('')}</ul>` : ''}`;
}

function tok(d) {
  // Ve videu teče tok zleva doprava (col); na stránce shora dolů, aby se vešel i na mobil:
  // sloupec z dat = řádek na stránce, pořadí v řádku podle `row`.
  const nodes = pole(d.nodes);
  const cols = [...new Set(nodes.map(n => cislo(n.col)))].sort((a, b) => a - b);
  const radky = cols.map(c => nodes.filter(n => cislo(n.col) === c).sort((a, b) => cislo(a.row) - cislo(b.row)));
  const hrany = pole(d.edges).map(h => ({ z: h.from, do: h.to, popis: h.label || '', carka: !!h.dash, sipka: true }));
  return schema(radky, hrany, nodes, 'tok');
}

function organigram(d) {
  const nodes = pole(d.nodes);
  const uroven = urovneOrganigramu(nodes);
  const max = Math.max(0, ...uroven.values());
  const radky = [];
  for (let l = 0; l <= max; l++) {
    const vRade = nodes.filter(n => uroven.get(n.id) === l);
    // Děti drží pořadí svých rodičů v řádku nad sebou, aby se spojnice nekřížily.
    const pred = radky[radky.length - 1] || [];
    const poradi = n => { const i = pred.findIndex(p => p.id === n.parent); return i < 0 ? pred.length : i; };
    radky.push(vRade.map((n, i) => ({ n, i })).sort((a, b) => poradi(a.n) - poradi(b.n) || a.i - b.i).map(x => x.n));
  }
  const strom = nodes.filter(n => n.parent !== undefined).map(n => ({ z: n.parent, do: n.id, popis: '', strom: true }));
  const mimo = pole(d.edges).map(h => ({ z: h.from, do: h.to, popis: h.label || '', carka: h.dash !== false, sipka: true }));
  return schema(radky.filter(r => r.length), [...strom, ...mimo], nodes, 'organigram');
}

// `svisle: true` = delší cesta (až 7 stanovišť) pod sebou i na počítači; `znacka` u stanoviště
// je štítek vpravo (lhůta, „Tady se můžete ozvat“), `note` poznámka pod cestou.
function cesta(d) {
  return `${d.token?.label ? `<p class="kur-graf-zeton"><span class="kur-graf-zeton-znak" aria-hidden="true"></span>Po cestě putuje: <strong>${e(d.token.label)}</strong></p>` : ''}
    <ol class="kur-graf-cesta${d.svisle ? ' kur-graf-cesta--svisle' : ''}">${pole(d.stops).map((s, i) => `
      <li class="${trida('kur-graf-stan', s)}"><span class="kur-graf-stan-cislo" aria-hidden="true">${i + 1}</span><span class="kur-graf-stan-nazev">${e(s.label)}</span>${s.sub ? `<span class="kur-graf-stan-pod">${e(s.sub)}</span>` : ''}${s.znacka ? `<span class="kur-graf-stan-znacka">${e(s.znacka)}</span>` : ''}</li>`).join('')}
    </ol>${poznamka(d)}`;
}

function osa(d) {
  return `<ol class="kur-graf-osa">${pole(d.points).map(p => `
      <li class="${trida('kur-graf-bod', p)}"><span class="kur-graf-bod-datum">${e(p.date)}</span><span class="kur-graf-bod-popis">${e(p.label)}</span></li>`).join('')}
    </ol>`;
}

/** Názvy barev semaforu A až E: text, který barvu nese i bez barvy (čtečky, tisk, barvoslepost). */
export const SEMAFOR = ['tmavě zelená', 'světle zelená', 'žlutá', 'oranžová', 'tmavě oranžová'];

function stupne(d) {
  const steps = pole(d.steps);
  const variant = ['schody', 'pyramida', 'skala'].includes(d.variant) ? d.variant : 'schody';
  const n = Math.max(1, steps.length);
  if (variant === 'skala') {
    const znak = (s, i) => e(s.tag || String(i + 1));
    // `ramp: "semafor"` = skutečné barvy značení potravin A až E. Jediná výjimka z pravidla
    // o barvách obrázků (docs/visual-components.md); barvu vždy říká i text v seznamu pod škálou.
    const semafor = d.ramp === 'semafor' && n === SEMAFOR.length;
    const poleTrida = i => (semafor ? `kur-graf-skala-pole--s${i}` : `kur-graf-skala-pole--${Math.min(4, Math.round((i / Math.max(1, n - 1)) * 4))}`);
    return `
    <div class="kur-graf-skala${semafor ? ' kur-graf-skala--semafor' : ''}" aria-hidden="true">${steps.map((s, i) => `<span class="${trida('kur-graf-skala-pole', s)} ${poleTrida(i)}">${znak(s, i)}</span>`).join('')}</div>
    <ol class="kur-graf-skala-popis">${steps.map((s, i) => `
      <li class="${trida('kur-graf-skala-radek', s)}"><span class="kur-graf-skala-znak${semafor ? ` kur-graf-skala-pole--s${i}` : ''}">${znak(s, i)}</span><span class="kur-graf-stupen-text"><span class="kur-graf-stupen-nazev">${e(s.label)}</span>${s.sub ? `<span class="kur-graf-stupen-pod">${e(s.sub)}</span>` : ''}${semafor ? `<span class="kur-graf-stupen-pod kur-graf-skala-barva">barva pole: ${SEMAFOR[i]}</span>` : ''}</span></li>`).join('')}
    </ol>`;
  }
  // Schody rostou zdola nahoru: první (nejnižší) stupeň leží dole, stejně jako ve videu.
  // V HTML zůstává pořadí od nejnižšího, otočí ho jen CSS (column-reverse).
  return `${variant === 'schody' ? '<p class="kur-graf-smer">Čtěte zdola nahoru <span aria-hidden="true">↑</span></p>' : ''}<ol class="kur-graf-stupne kur-graf-stupne--${variant}" style="--n:${n}">${steps.map((s, i) => `
      <li class="${trida('kur-graf-stupen', s)}" style="--i:${i}">${s.tag ? `<span class="kur-graf-stupen-znak">${e(s.tag)}</span>` : ''}<span class="kur-graf-stupen-text"><span class="kur-graf-stupen-nazev">${e(s.label)}</span>${s.sub ? `<span class="kur-graf-stupen-pod">${e(s.sub)}</span>` : ''}</span></li>`).join('')}
    </ol>`;
}

function vypocet(d) {
  return `<ol class="kur-graf-vypocet">${pole(d.lines).map(l => `
      <li class="kur-graf-vypocet-radek${l.result ? ' kur-graf-vypocet-radek--vysledek' : ''}"><span class="kur-graf-vypocet-text">${l.result ? '<span class="kur-sr">Výsledek: </span>' : ''}${e(l.text)}</span>${l.note ? `<span class="kur-graf-vypocet-pozn">${e(l.note)}</span>` : ''}</li>`).join('')}
    </ol>`;
}

function karty(d) {
  return `<ul class="kur-graf-karty">${pole(d.cards).map(c => `
      <li class="${trida('kur-graf-karta', c)}">${c.title ? `<span class="kur-graf-karta-nazev">${e(c.title)}</span>` : ''}${c.value ? `<span class="kur-graf-karta-hodnota">${e(c.value)}</span>` : ''}${c.text ? `<span class="kur-graf-karta-text">${e(c.text)}</span>` : ''}</li>`).join('')}
    </ul>${poznamka(d)}`;
}

// `mobil: "karty"` = na telefonu se každý řádek složí do karty (název a pod ním popsané buňky),
// protože čtyři sloupce textu se na 390 px nevejdou. Role drží význam tabulky i při display: block.
function tabulka(d, titulek) {
  const head = pole(d.head);
  const karty = d.mobil === 'karty' && head.length > 0;
  const r = jmeno => (karty ? ` role="${jmeno}"` : '');
  const popis = i => (karty && String(head[i] ?? '').trim() ? `<span class="kur-graf-bunka-popis" aria-hidden="true">${e(head[i])}</span>` : '');
  return `<div class="kur-graf-tabulka-obal"><table class="kur-graf-tabulka${karty ? ' kur-graf-tabulka--karty' : ''}"${r('table')}>
      <caption class="kur-sr">${e(titulek)}</caption>
      ${head.length ? `<thead${r('rowgroup')}><tr${r('row')}>${head.map(h => (String(h).trim() ? `<th scope="col"${r('columnheader')}>${e(h)}</th>` : `<td${r('cell')}></td>`)).join('')}</tr></thead>` : ''}
      <tbody${r('rowgroup')}>${pole(d.rows).map(radek => `<tr${r('row')}>${pole(radek).map((b, i) => (i === 0 ? `<th scope="row"${r('rowheader')}>${e(b)}</th>` : `<td${r('cell')}>${popis(i)}${e(b)}</td>`)).join('')}</tr>`).join('')}</tbody>
    </table></div>${poznamka(d)}`;
}

function cisloTyp(d) {
  return `<p class="kur-graf-cislo"><strong class="kur-graf-cislo-hodnota">${e(d.value)}</strong>${d.label ? `<span class="kur-graf-cislo-popis">${e(d.label)}</span>` : ''}</p>
    ${pole(d.items).length ? `<ul class="kur-graf-stitky">${pole(d.items).map(x => `<li>${e(x)}</li>`).join('')}</ul>` : ''}`;
}

const KRESLI = { sloupce, rozpad, tok, organigram, cesta, osa, stupne, vypocet, karty, tabulka, cislo: cisloTyp };
export const TYPY_GRAFIKY = Object.keys(KRESLI);

/**
 * obrazek: { typ, titulek, data, zdroj } → <figure class="kur-graf kur-graf--typ">.
 * Neznámý typ nebo chybějící data vrátí prázdný řetězec (lekce se vykreslí bez obrázku).
 */
export function grafikaHtml(obrazek) {
  const kresli = obrazek && KRESLI[obrazek.typ];
  if (!kresli || !obrazek.data || typeof obrazek.data !== 'object') return '';
  let telo;
  try { telo = kresli(obrazek.data, obrazek.titulek || ''); } catch { return ''; }
  return `<figure class="kur-graf kur-graf--${obrazek.typ}" data-graf>
      <figcaption class="kur-graf-popisek"><strong class="kur-graf-titulek">${e(obrazek.titulek || '')}</strong>${obrazek.zdroj ? `<span class="kur-graf-zdroj">Zdroj: ${e(obrazek.zdroj)}</span>` : ''}</figcaption>
      <div class="kur-graf-telo">${telo}</div>
    </figure>`;
}

/** Obrázky jedné lekce seskupené podle odstavce, za kterým stojí. */
export function grafikyLekce(obrazky, lekce) {
  const podle = new Map();
  for (const o of pole(obrazky)) {
    if (o.lekce !== lekce) continue;
    if (!podle.has(o.po_odstavci)) podle.set(o.po_odstavci, []);
    podle.get(o.po_odstavci).push(o);
  }
  return podle;
}

/* ---------- prohlížeč: spojnice a náběh ---------- */

const NS = 'http://www.w3.org/2000/svg';
let poradi = 0;

function kresliSpojnice(plocha) {
  const svg = plocha.querySelector('[data-gsvg]');
  let hrany = [];
  try { hrany = JSON.parse(plocha.dataset.ghrany || '[]'); } catch { hrany = []; }
  const p = plocha.getBoundingClientRect();
  if (!svg || !p.width || !p.height) return;
  svg.setAttribute('width', p.width);
  svg.setAttribute('height', p.height);
  svg.setAttribute('viewBox', `0 0 ${p.width} ${p.height}`);
  if (!plocha.dataset.gid) plocha.dataset.gid = String(++poradi);
  const idSipky = `kurGrafSipka-${plocha.dataset.gid}`;
  svg.innerHTML = `<defs><marker id="${idSipky}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1 L9 5 L0 9 z" class="kur-graf-hrot"/></marker></defs>`;
  const obd = id => {
    const el = plocha.querySelector(`[data-guzel="${CSS.escape(String(id))}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { l: r.left - p.left, t: r.top - p.top, r: r.right - p.left, b: r.bottom - p.top, cx: r.left - p.left + r.width / 2, cy: r.top - p.top + r.height / 2, w: r.width, h: r.height };
  };
  const prvek = (tag, attrs) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); svg.appendChild(el); return el; };
  const popisky = [];
  let n = 0;
  for (const h of hrany) {
    const a = obd(h.z);
    const b = obd(h.do);
    if (!a || !b) continue;
    const tridy = `kur-graf-cara${h.carka ? ' kur-graf-cara--carka' : ''}`;
    const stejnyRadek = Math.abs(a.cy - b.cy) < Math.min(a.h, b.h) / 2;
    if (h.strom && !stejnyRadek && a.cy < b.cy) {
      // Organigram: lomená spojnice od rodiče dolů, vodorovně a k dítěti.
      const yStred = a.b + (b.t - a.b) / 2;
      prvek('path', { d: `M${a.cx} ${a.b} V${yStred} H${b.cx} V${b.t}`, class: tridy, fill: 'none' });
      continue;
    }
    const usecka = (a, b) => {
      if (stejnyRadek) {
        const y = (Math.max(a.t, b.t) + Math.min(a.b, b.b)) / 2;
        return a.cx < b.cx ? [a.r + 2, y, b.l - 3, y] : [a.l - 2, y, b.r + 3, y];
      }
      // Konce se posunou k sobě, aby víc šipek z jednoho uzlu nesplynulo.
      const posun = Math.max(-0.3, Math.min(0.3, (b.cx - a.cx) / Math.max(1, p.width)));
      // …ale nikdy přes sebe (široký uzel nad úzkým by šipku obrátil).
      const mezi = (v, m, n) => Math.max(Math.min(m, n), Math.min(Math.max(m, n), v));
      const xa = mezi(a.cx + posun * a.w, a.cx, b.cx);
      const xb = mezi(b.cx - posun * b.w, xa, b.cx);
      return a.cy < b.cy ? [xa, a.b + 2, xb, b.t - 3] : [xa, a.t - 2, xb, b.b + 3];
    };
    const zpet = hrany.some(o => o !== h && o.z === h.do && o.do === h.z);
    // Šipka tam a zpět mezi týmiž uzly: obě vyjdou ze stejné úsečky a každá jde kousek vedle.
    const obracene = zpet && String(h.z) > String(h.do);
    let [x1, y1, x2, y2] = obracene ? usecka(b, a) : usecka(a, b);
    if (obracene) [x1, y1, x2, y2] = [x2, y2, x1, y1];
    if (zpet) {
      const d = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = (-(y2 - y1) / d) * 7;
      const ny = ((x2 - x1) / d) * 7;
      x1 += nx; x2 += nx; y1 += ny; y2 += ny;
    }
    const attrs = { x1, y1, x2, y2, class: tridy };
    if (h.sipka) attrs['marker-end'] = `url(#${idSipky})`;
    prvek('line', attrs);
    const delka = Math.hypot(x2 - x1, y2 - y1);
    if (h.popis && delka > (stejnyRadek ? 60 : 24)) {
      const kde = stejnyRadek ? 0.5 : 0.36 + (n++ % 2) * 0.24;
      // Mezi řádky stojí popisek vedle šipky (ne přes ni), v řádku nad ní.
      // Popisek jde na stranu, kde nejsou sousední šipky ze stejného nebo do stejného uzlu.
      const stred = (x1 + x2) / 2;
      const sousedi = hrany.filter(o => o !== h && (o.z === h.z || o.do === h.do || o.z === h.do || o.do === h.z))
        .map(o => { const u = obd(o.z); const v = obd(o.do); return u && v ? (u.cx + v.cx) / 2 : null; }).filter(v => v !== null);
      const vpravo = sousedi.filter(v => v > stred + 8).length;
      const vlevoOd = sousedi.filter(v => v < stred - 8).length;
      const vlevo = !stejnyRadek && (zpet ? (y2 - y1) > 0 : vpravo > vlevoOd);
      popisky.push({ x: x1 + (x2 - x1) * kde + (stejnyRadek ? 0 : (vlevo ? -7 : 7)), y: stejnyRadek ? (zpet && x2 < x1 ? y1 + 14 : y1 - 6) : y1 + (y2 - y1) * kde + 4, text: h.popis, vedle: !stejnyRadek, vlevo });
    }
  }
  // Popisky až nad čarami, drží se uvnitř plochy.
  for (const t of popisky) {
    const el = prvek('text', { x: t.x, y: t.y, 'text-anchor': t.vedle ? (t.vlevo ? 'end' : 'start') : 'middle', class: 'kur-graf-hrana-popis' });
    el.textContent = t.text;
    const b = el.getBBox?.();
    if (b && b.width) {
      // Když se vpravo nevejde, přejde popisek na levou stranu šipky.
      if (t.vedle && !t.vlevo && b.x + b.width > p.width - 2) { el.setAttribute('text-anchor', 'end'); el.setAttribute('x', t.x - 14); }
      else if (t.vedle && t.vlevo && b.x < 2) { el.setAttribute('text-anchor', 'start'); el.setAttribute('x', t.x + 14); }
      else if (b.x < 2) el.setAttribute('x', t.x + (2 - b.x));
      else if (b.x + b.width > p.width - 2) el.setAttribute('x', t.x - (b.x + b.width - p.width + 2));
    }
  }
}

/** Oživí obrázky vykreslené přes grafikaHtml uvnitř `koren`. */
export function wireGrafiky(koren) {
  if (!koren || typeof document === 'undefined') return;
  koren.querySelectorAll('[data-gplocha]').forEach(plocha => {
    const prekresli = () => kresliSpojnice(plocha);
    if (typeof ResizeObserver === 'function') new ResizeObserver(prekresli).observe(plocha);
    else window.addEventListener('resize', prekresli);
    prekresli();
  });
  // Náběh pruhů při prvním zobrazení; bez pohybu, když si ho čtenář nepřeje.
  const klid = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (klid || typeof IntersectionObserver !== 'function') return;
  const figury = [...koren.querySelectorAll('[data-graf]')].filter(f => f.querySelector('[data-rust]'));
  const io = new IntersectionObserver(zaznamy => {
    for (const z of zaznamy) {
      if (!z.isIntersecting) continue;
      z.target.dataset.nabeh = 'jede';
      io.unobserve(z.target);
    }
  }, { threshold: 0.25 });
  figury.forEach(f => { f.dataset.nabeh = 'ceka'; io.observe(f); });
}
