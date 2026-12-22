// Kresby pro styl „výklad“: malé piktogramy (`icon`) a knihovna výjevů (`scene`).
//
// Všechno je čárová kresba jednou tloušťkou tahu z jednoduchých tvarů, bez textu
// (výjimka: mince „Kč“). Výjev je seznam tahů v pořadí odzadu dopředu; u každého
// známe délku, takže se dá „dokreslit“ (stroke-dasharray roste s časem). Kreslení
// je čistá funkce: stejný výjev a stejný postup = stejný řetězec SVG.

import { C } from './palette.js';
import { clamp, ease } from './anim.js';

const f = v => Math.round(v * 10) / 10;

// ───────────────────────────── piktogramy ─────────────────────────────
// Kreslí se do čtverce 48 × 48, tah 3,2 (při velikosti 64 px vyjde na 4,3 px).

const IK = {
  lekar: `<circle cx="24" cy="12" r="7.5"/><path d="M8 43V37Q8 25 24 25Q40 25 40 37V43Z"/><path d="M24 29.5V38.5M19.5 34H28.5" stroke-width="4.4" stroke="${C.greenDeep}"/>`,
  pacient: `<path d="M4 18V41M4 34H44V41"/><circle cx="13" cy="26.5" r="5"/><path d="M21 34V28Q21 24 25 24H39Q44 24 44 29V34"/>`,
  dite: `<circle cx="24" cy="13" r="8.5"/><path d="M19 23.5H29L33 36H15Z"/><path d="M20 36V44M28 36V44M18.5 26L11 31M29.5 26L37 31"/>`,
  urad: `<path d="M5 18L24 5L43 18Z"/><path d="M11 22V35M19.7 22V35M28.3 22V35M37 22V35"/><path d="M7 38.5H41M4 43H44"/>`,
  laborator: `<path d="M14.5 30H33.5L38 38Q40 42 36 42H12Q8 42 10 38Z" fill="${C.sky}" stroke="none"/><path d="M18 5H30M21 5V18L10 38Q8 42 12 42H36Q40 42 38 38L27 18V5M14.5 30H33.5"/><circle cx="23" cy="24" r="1.4" fill="${C.ink}"/>`,
  tovarna: `<path d="M5 43V25L15 31V25L25 31V25L33 30V11H40V43Z"/><path d="M11 43V37H17V43M23 43V37H29V43"/><path d="M36.5 7Q34 4 37 2" /><path d="M42 7Q40 4.5 42.5 2.5"/>`,
  skola: `<path d="M24 12V3H32V8H24"/><path d="M4 23L24 12L44 23"/><path d="M8 21V43H40V21"/><circle cx="24" cy="23" r="3.6"/><path d="M20 43V33H28V43M12 29H16V34H12ZM32 29H36V34H32Z"/>`,
  talir: `<circle cx="26" cy="25" r="11.5"/><circle cx="26" cy="25" r="6"/><path d="M4 8V15Q4 19 7.5 19Q11 19 11 15V8M7.5 8V42"/><path d="M44 42V7Q39 12 39.5 24H44"/>`,
  lahev: `<path d="M20 4H28V14Q34 18 34 26V42Q34 44 32 44H16Q14 44 14 42V26Q14 18 20 14Z"/><path d="M14 28H34M14 37H34M20 9H28"/>`,
  cigareta: `<path d="M4 28H14V36H4Z" fill="${C.amber}"/><path d="M14 28H38V36H14Z"/><path d="M42 28V36"/><path d="M40 23Q36 18 40 14Q44 10 40 5"/><path d="M33 22Q30 18 33 15"/>`,
  voda: `<path d="M24 4Q9 22 9 30A15 15 0 0 0 39 30Q39 22 24 4Z" fill="${C.sky}"/><path d="M16 30Q16 36 22 38"/>`,
  dum: `<path d="M33 14V8H38V18"/><path d="M5 24L24 8L43 24"/><path d="M10 21V43H38V21"/><path d="M20 43V31H28V43"/>`,
  koruna: `<circle cx="24" cy="24" r="18" fill="${C.amberSoft}"/><circle cx="24" cy="24" r="13.5" stroke-width="1.6"/><text x="24" y="29.5" text-anchor="middle" font-family="Inter" font-weight="900" font-size="15" fill="${C.ink}" stroke="none">Kč</text>`,
  dokument: `<path d="M11 4H29L38 13V44H11Z"/><path d="M29 4V13H38"/><path d="M17 22H32M17 29H32M17 36H26"/>`,
  lupa: `<circle cx="20" cy="20" r="13"/><path d="M29.5 29.5L43 43" stroke-width="5"/><path d="M13 20Q13 13 20 13" stroke-width="2"/>`,
  obalka: `<path d="M4 10H44V38H4Z"/><path d="M4 11L24 27L44 11"/><path d="M4 37L18 23M44 37L30 23"/>`,
  pilulka: `<g transform="rotate(-38 21 21)"><path d="M21 14H32A7 7 0 0 1 32 28H21Z" fill="${C.amber}"/><path d="M21 14H10A7 7 0 0 0 10 28H21Z"/></g><circle cx="36" cy="37" r="6.5"/><path d="M36 31.5V42.5" stroke-width="2"/>`,
  darek: `<path d="M8 21H40V43H8Z"/><path d="M5 13H43V21H5Z" fill="${C.amberSoft}"/><path d="M24 13V43"/><path d="M24 13Q15 2 11 7Q8 12 24 13Q33 2 37 7Q40 12 24 13"/>`,
  podium: `<circle cx="24" cy="9" r="6"/><path d="M12 24Q12 17 24 17Q36 17 36 24"/><path d="M7 25H41" stroke-width="4.4"/><path d="M12 26L15 43H33L36 26"/><path d="M20 33H28"/>`,
  vaha: `<path d="M24 8V41M14 42H34M7 13H41"/><circle cx="24" cy="7" r="2.4" fill="${C.ink}"/><path d="M7 13L2 27H12ZM41 13L36 27H46Z"/><path d="M1.5 27Q7 36 12.5 27ZM35.5 27Q41 36 46.5 27Z" fill="${C.paper}"/>`,
  stit: `<path d="M24 4L40 10V22Q40 36 24 44Q8 36 8 22V10Z"/><path d="M16 23L22 29L32 17" stroke-width="4"/>`,
};

export const ICONS = Object.keys(IK);

/** Piktogram vepsaný do čtverce `size` s levým horním rohem [x, y]. */
export function icon(name, x, y, size, op = 1) {
  if (!IK[name] || op <= 0.01) return '';
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(size / 48 * 1000) / 1000})" fill="none" stroke="${C.ink}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"${op < 1 ? ` opacity="${f(op * 100) / 100}"` : ''}>${IK[name]}</g>`;
}

// ───────────────────────────── pero ─────────────────────────────

function pathLen(d) {
  const tk = d.match(/[MLQCZHV]|-?\d*\.?\d+/g) || [];
  let i = 0, x = 0, y = 0, sx = 0, sy = 0, len = 0, cmd = '';
  const n = () => Number(tk[i++]);
  const seg = (x1, y1) => { len += Math.hypot(x1 - x, y1 - y); x = x1; y = y1; };
  while (i < tk.length) {
    if (/[MLQCZHV]/.test(tk[i])) cmd = tk[i++];
    if (cmd === 'M') { x = n(); y = n(); sx = x; sy = y; cmd = 'L'; }
    else if (cmd === 'L') seg(n(), n());
    else if (cmd === 'H') seg(n(), y);
    else if (cmd === 'V') seg(x, n());
    else if (cmd === 'Q') {
      const cx = n(), cy = n(), ex = n(), ey = n(), x0 = x, y0 = y;
      for (let k = 1; k <= 8; k++) { const u = k / 8, a = (1 - u) ** 2, b = 2 * u * (1 - u), c = u * u; seg(a * x0 + b * cx + c * ex, a * y0 + b * cy + c * ey); }
    } else if (cmd === 'C') {
      const c1x = n(), c1y = n(), c2x = n(), c2y = n(), ex = n(), ey = n(), x0 = x, y0 = y;
      for (let k = 1; k <= 10; k++) { const u = k / 10, v = 1 - u; seg(v ** 3 * x0 + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u ** 3 * ex, v ** 3 * y0 + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u ** 3 * ey); }
    } else if (cmd === 'Z') { seg(sx, sy); cmd = ''; }
    else i++;
  }
  return len;
}

/** Pero: sbírá tahy. Každý tah = { svg (bez konce značky), len, fill, ns (bez obrysu) }. */
function pen() {
  const it = [];
  let grp = null;
  const add = (svg, len, fill, ns) => { it.push({ svg, len: Math.max(1, len), fill: fill || 'none', ns: !!ns, grp }); };
  const P = {
    it,
    path(d, fill, ns) { add(`<path d="${d}"`, pathLen(d), fill, ns); return P; },
    line(x1, y1, x2, y2) { add(`<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}"`, Math.hypot(x2 - x1, y2 - y1)); return P; },
    rect(x, y, w, h, rx = 0, fill, rot, ns) {
      add(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${rx ? ` rx="${f(rx)}"` : ''}${rot ? ` transform="rotate(${f(rot[0])} ${f(rot[1])} ${f(rot[2])})"` : ''}`, 2 * (w + h) - rx * (8 - 2 * Math.PI), fill, ns);
      return P;
    },
    circle(cx, cy, r, fill, ns) { add(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"`, 2 * Math.PI * r, fill, ns); return P; },
    ellipse(cx, cy, rx, ry, fill) { add(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}"`, Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry))), fill); return P; },
    /** Zmenšená část kresby kolem bodu [cx, cy]; tah se přepočítá, aby zůstal stejně silný. */
    scaled(cx, cy, k, fn) { grp = `<g transform="translate(${f(cx * (1 - k))} ${f(cy * (1 - k))}) scale(${k})" stroke-width="${f(5 / k)}">`; fn(); grp = null; return P; },
    dot(cx, cy, r) { add(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"`, 1, C.ink, true); return P; },
  };
  return P;
}

// ───────────────────────────── stavebnice ─────────────────────────────

/**
 * Postava zepředu. [x, y] = střed chodidel. Volby: s (měřítko), kind (shirt | coat | dress | tie),
 * fill, hair (short | long | bun | bald | helmet | chef | back), armL / armR (úhel paže ve stupních
 * od svislice ven; 0 = dolů, 90 = vodorovně, 160 = zdvižená), legs (false = bez nohou, sedí za stolem),
 * child (větší hlava). Vrací polohu hlavy a rukou.
 */
function person(P, x, y, o = {}) {
  const s = o.s ?? 1, kind = o.kind || 'shirt';
  const R = 27 * s * (o.child ? 1.28 : 1), shY = y - 200 * s, a = 40 * s;
  const by = y - (kind === 'coat' ? 58 : kind === 'dress' ? 64 : 98) * s, bw = (kind === 'coat' ? 41 : kind === 'dress' ? 52 : 33) * s;
  const fill = o.fill || (kind === 'coat' ? C.white : C.paper);
  const hx = x, hy = shY - R * 0.82;
  if (o.legs !== false) for (const d of [-1, 1]) P.rect(x + d * 15 * s - 11 * s, by - 12 * s, 22 * s, y - by + 12 * s, 11 * s, o.legFill || C.sand2);
  P.path(`M${f(x - a + 14 * s)} ${f(shY)}Q${f(x - a)} ${f(shY)} ${f(x - a)} ${f(shY + 16 * s)}L${f(x - bw)} ${f(by)}L${f(x + bw)} ${f(by)}L${f(x + a)} ${f(shY + 16 * s)}Q${f(x + a)} ${f(shY)} ${f(x + a - 14 * s)} ${f(shY)}Z`, fill);
  if (kind === 'coat') {
    P.path(`M${f(x - 15 * s)} ${f(shY + 2 * s)}Q${f(x - 17 * s)} ${f(shY + 52 * s)} ${f(x)} ${f(shY + 52 * s)}Q${f(x + 17 * s)} ${f(shY + 52 * s)} ${f(x + 15 * s)} ${f(shY + 2 * s)}`);
    P.line(x, shY + 52 * s, x, shY + 64 * s).circle(x, shY + 72 * s, 8 * s, C.amber).line(x, shY + 92 * s, x, by - 4 * s);
  }
  if (kind === 'tie') P.path(`M${f(x)} ${f(shY + 4 * s)}L${f(x - 8 * s)} ${f(shY + 18 * s)}L${f(x)} ${f(shY + 58 * s)}L${f(x + 8 * s)} ${f(shY + 18 * s)}Z`, C.ink);
  const La = 92 * s, hands = {};
  for (const [d, key] of [[-1, 'armL'], [1, 'armR']]) {
    const ang = o[key] ?? 6, x0 = x + d * (a - 7 * s), y0 = shY + 14 * s, th = ang * Math.PI / 180;
    P.rect(x0 - 10 * s, y0 - 10 * s, 20 * s, La, 10 * s, fill, [-d * ang, x0, y0]);
    hands[key] = [x0 + d * Math.sin(th) * (La - 12 * s), y0 + Math.cos(th) * (La - 12 * s)];
  }
  const hair = o.hair || 'short';
  if (hair === 'long') P.path(`M${f(hx - R - 3 * s)} ${f(hy + R * 1.25)}L${f(hx - R - 3 * s)} ${f(hy - 2 * s)}Q${f(hx - R - 3 * s)} ${f(hy - R - 6 * s)} ${f(hx)} ${f(hy - R - 6 * s)}Q${f(hx + R + 3 * s)} ${f(hy - R - 6 * s)} ${f(hx + R + 3 * s)} ${f(hy - 2 * s)}L${f(hx + R + 3 * s)} ${f(hy + R * 1.25)}Z`, C.ink, true);
  if (hair === 'bun') P.circle(hx, hy - R - 6 * s, 10 * s, C.ink, true);
  P.circle(hx, hy, R, hair === 'back' ? C.ink : (o.skin || C.skin1));
  const cap = (lift, low) => `M${f(hx - R)} ${f(hy - low)}Q${f(hx - R)} ${f(hy - R - lift)} ${f(hx)} ${f(hy - R - lift)}Q${f(hx + R)} ${f(hy - R - lift)} ${f(hx + R)} ${f(hy - low)}`;
  if (hair === 'short' || hair === 'long' || hair === 'bun') P.path(`${cap(3 * s, 3 * s)}Q${f(hx + R * 0.2)} ${f(hy - R * 0.62)} ${f(hx - R)} ${f(hy - 3 * s)}Z`, C.ink, true);
  if (hair === 'helmet') {
    P.path(`${cap(7 * s, 6 * s)}Z`, C.amber).line(hx - R - 8 * s, hy - 6 * s, hx + R + 8 * s, hy - 6 * s);
  }
  if (hair === 'chef') {
    P.path(`M${f(hx - R * 0.8)} ${f(hy - R * 0.55)}L${f(hx - R * 0.8)} ${f(hy - R - 16 * s)}Q${f(hx - R - 16 * s)} ${f(hy - R - 30 * s)} ${f(hx - R * 0.5)} ${f(hy - R - 40 * s)}Q${f(hx)} ${f(hy - R - 56 * s)} ${f(hx + R * 0.5)} ${f(hy - R - 40 * s)}Q${f(hx + R + 16 * s)} ${f(hy - R - 30 * s)} ${f(hx + R * 0.8)} ${f(hy - R - 16 * s)}L${f(hx + R * 0.8)} ${f(hy - R * 0.55)}Z`, C.white);
  }
  if (hair !== 'back') P.dot(hx - R * 0.34, hy + R * 0.16, 2.9 * s).dot(hx + R * 0.34, hy + R * 0.16, 2.9 * s);
  return { head: [hx, hy], R, shY, by, hands };
}

/** Sedící postava zepředu na lehátku nebo lavici: trup končí na sedáku `seat`, bérce visí dolů. */
function sitter(P, x, seat, o = {}) {
  const s = o.s ?? 1, len = o.shin ?? 92 * s;
  const res = person(P, x, seat + 98 * s, { ...o, kind: 'shirt', legs: false });
  for (const d of [-1, 1]) P.rect(x + d * 16 * s - 11 * s, seat - 6 * s, 22 * s, len, 11 * s, C.sand2);
  return res;
}

const floor = P => P.line(20, 505, 980, 505);
/** Stůl s plnou přední deskou (úředník nebo lékař sedí za ním). */
const desk = (P, x, w, top = 392) => P.rect(x + 12, top + 20, w - 24, 505 - top - 20, 0, C.paper).rect(x, top, w, 20, 4, C.sand2);
const plus = (P, cx, cy, r, t, fill) => P.path(`M${f(cx - t)} ${f(cy - r)}H${f(cx + t)}V${f(cy - t)}H${f(cx + r)}V${f(cy + t)}H${f(cx + t)}V${f(cy + r)}H${f(cx - t)}V${f(cy + t)}H${f(cx - r)}V${f(cy - t)}H${f(cx - t)}Z`, fill);
const steam = (P, x, y, h = 44) => P.path(`M${f(x)} ${f(y)}Q${f(x - 12)} ${f(y - h * 0.25)} ${f(x)} ${f(y - h * 0.5)}Q${f(x + 12)} ${f(y - h * 0.75)} ${f(x)} ${f(y - h)}`);
/** Talíř s jídlem z boku: kopeček nad elipsou. */
const plate = (P, cx, cy, rx = 36, food = C.green) => {
  if (food) P.path(`M${f(cx - rx * 0.6)} ${f(cy - 2)}Q${f(cx)} ${f(cy - rx * 0.95)} ${f(cx + rx * 0.6)} ${f(cy - 2)}Z`, food);
  return P.ellipse(cx, cy, rx, Math.max(5, rx * 0.2), C.white);
};
const glass = (P, x, y, w = 30, h = 40) => P.path(`M${f(x + 3)} ${f(y - h * 0.6)}L${f(x + w - 3)} ${f(y - h * 0.6)}L${f(x + w - 5)} ${f(y)}L${f(x + 5)} ${f(y)}Z`, C.sky, true)
  .path(`M${f(x)} ${f(y - h)}L${f(x + 5)} ${f(y)}L${f(x + w - 5)} ${f(y)}L${f(x + w)} ${f(y - h)}`);
const RAMP = [C.greenDeep, C.green, C.amberSoft, C.amber, C.skin3];
/** Pětidílný barevný štítek na přední straně obalu (bez písmen). `big` = zvětšený dílek. */
function strip(P, x, y, w, h, big = -1) {
  const sw = w / 5;
  RAMP.forEach((c, i) => P.rect(x + i * sw, y, sw + 0.5, h, 0, c, null, true));
  P.rect(x, y, w, h, 3);
  if (big >= 0) P.rect(x + big * sw - 3, y - 6, sw + 6, h + 12, 4, RAMP[big]);
  return P;
}
/** Krabice se štítkem vpředu; stojí na polici `base`. */
const pack = (P, x, base, w, h, fill = C.paper, big = -1) => { P.rect(x, base - h, w, h, 4, fill); if (w >= 56) strip(P, x + 8, base - 26, w - 16, 14, big); else P.line(x + 8, base - 18, x + w - 8, base - 18); return P; };
const bottle = (P, x, base, h = 86, w = 30, fill = C.sky) => P.path(`M${f(x + w * 0.32)} ${f(base - h)}H${f(x + w * 0.68)}V${f(base - h * 0.72)}Q${f(x + w)} ${f(base - h * 0.62)} ${f(x + w)} ${f(base - h * 0.5)}V${f(base)}H${f(x)}V${f(base - h * 0.5)}Q${f(x)} ${f(base - h * 0.62)} ${f(x + w * 0.32)} ${f(base - h * 0.72)}Z`, fill)
  .rect(x, base - h * 0.42, w, h * 0.24, 0, C.white);
function gear(P, cx, cy, r, n = 8, fill = C.sand2) {
  const pts = [], r2 = r * 1.3;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 2 * Math.PI, st = (2 * Math.PI / n);
    for (const [k, rr] of [[0.06, r], [0.16, r2], [0.34, r2], [0.44, r]]) pts.push([cx + Math.cos(a0 + st * k) * rr, cy + Math.sin(a0 + st * k) * rr]);
  }
  P.path(`M${pts.map(p => `${f(p[0])} ${f(p[1])}`).join('L')}Z`, fill).circle(cx, cy, r * 0.36, C.paper);
  return P;
}
const sheet = (P, x, y, w, h, fill = C.white, rot) => {
  P.rect(x, y, w, h, 3, fill, rot);
  const n = Math.max(2, Math.min(4, Math.floor((h - 24) / 18)));
  for (let i = 0; i < n; i++) {
    const ly = y + 20 + i * 18, x2 = x + w - 12 - (i === n - 1 ? w * 0.25 : 0);
    if (rot) P.it.push({ svg: `<path d="M${f(x + 12)} ${f(ly)}L${f(x2)} ${f(ly)}" transform="rotate(${f(rot[0])} ${f(rot[1])} ${f(rot[2])})"`, len: x2 - x - 12, fill: 'none', ns: false, grp: null });
    else P.line(x + 12, ly, x2, ly);
  }
  return P;
};

// ───────────────────────────── výjevy ─────────────────────────────
// Plátno 1000 × 540, podlaha na y = 505. Kotvy jsou body v souřadnicích plátna.
// Pruh nad y = 175 zůstává prázdný: vedou jím vodicí linky popisků. Kotva má ležet
// na horním okraji věci tak, aby svislice nad ní nic neprotínala.

const DEF = {
  ordinace: {
    anchors: { lekar: [170, 276], pacient: [720, 222], stul: [415, 396], karta: [322, 262], lehatko: [905, 378], kriz: [500, 184] },
    draw(P) {
      floor(P);
      P.rect(452, 182, 96, 96, 14, C.paper); plus(P, 500, 230, 30, 10, C.green);
      // lehátko s pacientem
      P.rect(596, 404, 16, 101, 0, C.paper).rect(888, 404, 16, 101, 0, C.paper).line(612, 462, 888, 462);
      P.rect(560, 372, 380, 34, 14, C.sand2);
      sitter(P, 720, 372, { hair: 'long', fill: C.sky });
      // lékař za stolem, v ruce karta
      const d = person(P, 170, 520, { kind: 'coat', legs: false, armR: 82 });
      desk(P, 50, 400);
      P.rect(330, 420, 96, 30, 0).rect(330, 450, 96, 30, 0).line(368, 435, 388, 435).line(368, 465, 388, 465);
      const [hx, hy] = d.hands.armR;
      sheet(P, hx - 2, hy - 86, 66, 88, C.amberSoft, [6, hx + 30, hy - 40]);
      P.rect(hx + 16, hy - 94, 30, 14, 4, C.sand2, [6, hx + 30, hy - 40]);
    },
  },
  'detska-ordinace': {
    anchors: { lekar: [301, 256], dite: [575, 288], rodic: [800, 252], prukaz: [918, 262], strikacka: [470, 336], metr: [87, 184] },
    draw(P) {
      floor(P);
      // výškový metr na zdi
      P.rect(70, 182, 34, 323, 4, C.paper);
      for (let i = 0; i < 9; i++) P.line(70, 212 + i * 33, i % 2 ? 84 : 94, 212 + i * 33);
      // lehátko, dítě a plyšový medvídek
      P.rect(462, 420, 16, 85, 0, C.paper).rect(706, 420, 16, 85, 0, C.paper);
      P.rect(430, 392, 324, 30, 13, C.sand2);
      sitter(P, 575, 392, { s: 0.66, child: true, hair: 'short', fill: C.amberSoft, shin: 56 });
      P.circle(656, 352, 6, C.skin2).circle(680, 352, 6, C.skin2).circle(668, 378, 16, C.skin2).circle(668, 356, 12, C.skin2);
      // lékař s injekční stříkačkou
      const d = person(P, 301, 505, { kind: 'coat', armR: 72 });
      const [hx, hy] = d.hands.armR;
      P.line(hx + 4, hy, hx + 18, hy).line(hx + 4, hy - 11, hx + 4, hy + 11);
      P.rect(hx + 18, hy - 11, 60, 22, 3, C.white).rect(hx + 40, hy - 9, 36, 18, 0, C.sky, null, true).rect(hx + 18, hy - 11, 60, 22, 3).line(hx + 78, hy, hx + 104, hy);
      // rodič s očkovacím průkazem
      const r = person(P, 800, 505, { kind: 'dress', hair: 'long', fill: C.sand2, armR: 76, armL: 24 });
      const [px, py] = r.hands.armR;
      P.rect(px - 40, py - 80, 46, 66, 3, C.amberSoft).rect(px + 6, py - 80, 46, 66, 3, C.amberSoft);
      plus(P, px - 17, py - 50, 11, 3.5, C.green);
      P.line(px + 16, py - 62, px + 42, py - 62).line(px + 16, py - 47, px + 42, py - 47).line(px + 16, py - 32, px + 34, py - 32);
    },
  },
  hygiena: {
    anchors: { urad: [130, 240], urednik: [640, 272], razitko: [757, 284], rozhodnuti: [880, 198], stul: [560, 396], deska: [950, 184] },
    draw(P) {
      floor(P);
      // budova úřadu
      P.rect(40, 478, 360, 27, 0, C.sand2).rect(196, 378, 48, 100, 0, C.inkSoft);
      for (let i = 0; i < 4; i++) P.rect(73 + i * 89, 300, 28, 178, 0, C.paper);
      P.rect(52, 270, 336, 30, 0, C.sand2).path('M42 270L220 190L398 270Z', C.paper).circle(220, 240, 15, C.amberSoft);
      // úřední deska s rozhodnutím
      P.rect(790, 182, 180, 152, 6, C.sand2);
      sheet(P, 836, 196, 88, 122);
      P.circle(902, 296, 13, C.amber);
      // úředník s razítkem
      const u = person(P, 640, 520, { kind: 'tie', legs: false, armR: 104, hair: 'short' });
      desk(P, 520, 440);
      const [hx, hy] = u.hands.armR, sx = hx + 6;
      P.rect(sx - 44, 384, 100, 8, 2, C.white);
      P.rect(sx - 12, hy - 34, 24, 44, 10, C.amber).rect(sx - 28, hy + 8, 56, 16, 4, C.amber);
      P.line(sx - 44, hy + 34, sx - 54, hy + 42).line(sx + 44, hy + 34, sx + 54, hy + 42);
    },
  },
  laborator: {
    anchors: { mikroskop: [224, 184], zkumavky: [612, 238], banka: [832, 254], stul: [488, 384], laborant: [430, 242], miska: [112, 364] },
    draw(P) {
      floor(P);
      person(P, 430, 505, { kind: 'coat', hair: 'bun' });
      P.rect(70, 402, 20, 103, 0, C.paper).rect(910, 402, 20, 103, 0, C.paper).line(90, 462, 910, 462);
      P.rect(40, 380, 920, 22, 4, C.sand2);
      // Petriho miska
      P.ellipse(112, 371, 46, 9, C.white).ellipse(112, 369, 30, 5, C.green);
      // mikroskop
      P.scaled(260, 380, 0.86, () => {
      P.rect(180, 356, 160, 24, 8, C.paper);
      P.path('M300 356L332 356C366 290 352 212 296 184L280 208C318 232 326 292 300 356Z', C.sand2);
      P.rect(204, 306, 124, 12, 3, C.inkSoft);
      P.rect(237, 167, 36, 130, 6, C.white, [-25, 255, 232]).rect(244, 140, 22, 27, 4, C.paper, [-25, 255, 232]).rect(246, 297, 18, 15, 2, C.paper, [-25, 255, 232]);
      P.circle(322, 286, 13, C.amber);
      });
      // stojan se zkumavkami
      ['amber', 'sky', 'green', 'amberSoft'].forEach((c, i) => {
        const x = 540 + i * 48;
        P.path(`M${x + 2} ${310 - i % 2 * 14}L${x + 24} ${310 - i % 2 * 14}L${x + 24} 349Q${x + 24} 360 ${x + 13} 360Q${x + 2} 360 ${x + 2} 349Z`, C[c], true);
        P.path(`M${x} 236L${x} 349Q${x} 362 ${x + 13} 362Q${x + 26} 362 ${x + 26} 349L${x + 26} 236`).line(x - 4, 236, x + 30, 236);
      });
      P.rect(506, 296, 228, 14, 3, C.paper).rect(506, 366, 228, 14, 3, C.paper).rect(506, 310, 12, 56, 0, C.paper).rect(722, 310, 12, 56, 0, C.paper);
      // Erlenmeyerova baňka
      P.path('M797 338L867 338L886 372Q890 380 880 380L784 380Q774 380 778 372Z', C.green, true);
      P.path('M818 252L818 298L778 372Q774 380 784 380L880 380Q890 380 886 372L846 298L846 252').line(810, 252, 854, 252);
      P.circle(824, 322, 5).circle(841, 306, 4);
    },
  },
  firma: {
    anchors: { hala: [520, 190], linka: [100, 376], pracovnik: [480, 250], lekar: [775, 252], brasna: [840, 416], stroj: [250, 214] },
    draw(P) {
      floor(P);
      P.rect(902, 224, 40, 281, 0, C.sand2).circle(914, 200, 11, C.paper).circle(938, 188, 9, C.paper);
      let d = 'M40 505L40 252';
      for (let i = 0; i < 7; i++) d += `L${160 + i * 120} 188L${160 + i * 120} 252`;
      P.path(`${d}L880 505`, C.paper);
      // stroj a výrobní linka
      gear(P, 250, 258, 34);
      P.line(250, 304, 250, 322);
      P.line(128, 406, 128, 505).line(382, 406, 382, 505);
      P.rect(130, 322, 58, 50, 3, C.paper).line(130, 340, 188, 340).rect(222, 322, 58, 50, 3, C.paper).line(222, 340, 280, 340).rect(314, 322, 58, 50, 3, C.amberSoft).line(314, 340, 372, 340);
      P.rect(86, 372, 340, 34, 17, C.sand2);
      for (let i = 0; i < 5; i++) P.circle(112 + i * 72, 389, 9, C.paper);
      // pracovníci v přilbách a závodní lékař s brašnou
      person(P, 480, 505, { hair: 'helmet', fill: C.sky, armL: 58 });
      person(P, 625, 505, { hair: 'helmet', fill: C.sky });
      const l = person(P, 775, 505, { kind: 'coat', hair: 'long' });
      const [hx, hy] = l.hands.armR;
      P.path(`M${f(hx - 14)} ${f(hy + 14)}Q${f(hx)} ${f(hy - 12)} ${f(hx + 14)} ${f(hy + 14)}`);
      P.rect(hx - 34, hy + 14, 68, 50, 8, C.paper); plus(P, hx, hy + 39, 13, 4.5, C.green);
    },
  },
  jidelna: {
    anchors: { pult: [592, 376], kucharka: [290, 204], hrnec: [100, 318], ovoce: [522, 320], tac: [746, 410], dite: [690, 306] },
    draw(P) {
      floor(P);
      // kuchařka za výdejním pultem podává talíř
      const k = person(P, 290, 505, { hair: 'chef', fill: C.white, armR: 80 });
      const [hx, hy] = k.hands.armR;
      plate(P, hx + 26, hy - 4, 40);
      P.rect(52, 394, 548, 111, 0, C.paper).line(52, 440, 600, 440).rect(40, 372, 572, 22, 4, C.sand2);
      // hrnec s polévkou, mísa s ovocem
      steam(P, 128, 300); steam(P, 152, 292); steam(P, 176, 300);
      P.rect(74, 332, 22, 12, 4, C.sand2).rect(204, 332, 22, 12, 4, C.sand2).rect(92, 314, 116, 58, 8, C.sand2).line(92, 330, 208, 330);
      P.circle(496, 340, 15, C.green).circle(522, 332, 15, C.amber).circle(546, 341, 15, C.green);
      P.path('M468 348L574 348Q568 372 521 372Q474 372 468 348Z', C.paper);
      // dítě s tácem a další ve frontě
      person(P, 690, 505, { s: 0.74, child: true, hair: 'long', fill: C.amberSoft, armL: 20, armR: 20 });
      plate(P, 672, 404, 26); P.rect(712, 384, 18, 24, 3, C.sky);
      P.rect(624, 408, 132, 14, 7, C.amberSoft);
      person(P, 850, 505, { s: 0.68, child: true, hair: 'short', fill: C.sky });
    },
  },
  obchod: {
    anchors: { regal: [330, 184], obal: [674, 184], stitek: [742, 286], zakaznik: [830, 242], kosik: [908, 420] },
    draw(P) {
      floor(P);
      P.rect(40, 182, 580, 323, 0, C.paper);
      const jar = (x, base) => P.rect(x, base - 52, 46, 52, 9, C.amberSoft).rect(x + 4, base - 62, 38, 12, 3, C.sand2);
      // horní police
      pack(P, 66, 278, 66, 74); pack(P, 144, 278, 86, 58, C.amberSoft); pack(P, 242, 278, 60, 82); pack(P, 314, 278, 92, 52, C.sand);
      bottle(P, 426, 278, 84, 30); bottle(P, 466, 278, 84, 30); jar(512, 278); jar(562, 278);
      // prostřední police
      pack(P, 62, 380, 92, 66, C.sand); pack(P, 166, 380, 62, 80); jar(244, 380); jar(302, 380);
      pack(P, 366, 380, 88, 62); pack(P, 468, 380, 62, 78, C.amberSoft); pack(P, 542, 380, 64, 54);
      // dolní police
      pack(P, 62, 480, 112, 78); pack(P, 186, 480, 92, 62, C.sand); bottle(P, 294, 480, 84, 34, C.green); bottle(P, 338, 480, 84, 34, C.green); bottle(P, 382, 480, 84, 34, C.amberSoft);
      pack(P, 432, 480, 82, 80, C.amberSoft); pack(P, 526, 480, 80, 60);
      P.rect(40, 278, 580, 10, 0, C.sand2).rect(40, 380, 580, 10, 0, C.sand2).rect(40, 480, 580, 25, 0, C.sand2);
      // zákazník drží obal se štítkem na přední straně
      P.rect(660, 182, 96, 148, 6, C.white).circle(708, 228, 24, C.amberSoft);
      strip(P, 668, 284, 80, 24, 1);
      const z = person(P, 830, 505, { hair: 'bun', fill: C.sky, armL: 70 });
      const [bx, by] = z.hands.armR;
      P.path(`M${f(bx - 32)} ${f(by + 16)}Q${f(bx)} ${f(by - 30)} ${f(bx + 32)} ${f(by + 16)}`);
      P.circle(bx - 12, by + 16, 13, C.green).circle(bx + 14, by + 14, 12, C.amber);
      P.path(`M${f(bx - 42)} ${f(by + 16)}L${f(bx + 42)} ${f(by + 16)}L${f(bx + 32)} ${f(by + 72)}L${f(bx - 32)} ${f(by + 72)}Z`, C.sand2).line(bx - 38, by + 36, bx + 38, by + 36);
    },
  },
  domacnost: {
    anchors: { stul: [400, 396], rodina: [470, 274], dite: [660, 290], jidlo: [565, 306], kohoutek: [176, 286], voda: [224, 328] },
    draw(P) {
      floor(P);
      // okno a kuchyňská linka s kohoutkem
      P.rect(770, 182, 160, 70, 4, C.sky).line(850, 182, 850, 252);
      P.rect(52, 394, 256, 111, 0, C.paper).line(180, 394, 180, 505).line(160, 440, 160, 460).line(200, 440, 200, 460).rect(40, 372, 280, 22, 4, C.sand2);
      P.path('M144 372L144 318Q144 284 176 284Q208 284 208 314').line(144, 332, 120, 322).dot(118, 321, 6);
      P.rect(204, 318, 8, 26, 0, C.sky, null, true);
      glass(P, 190, 372, 36, 46);
      // rodina za stolem
      for (const x of [470, 845]) for (const d of [-1, 1]) P.rect(x + d * 16 - 11, 440, 22, 64, 11, C.sand2);
      for (const d of [-1, 1]) P.rect(660 + d * 11 - 8, 448, 16, 44, 8, C.sand2);
      person(P, 470, 524, { legs: false, hair: 'short', fill: C.sky });
      person(P, 660, 478, { s: 0.68, child: true, legs: false, hair: 'bun', fill: C.amberSoft });
      person(P, 845, 524, { legs: false, hair: 'long', fill: C.paper });
      P.rect(402, 412, 18, 93, 0, C.paper).rect(898, 412, 18, 93, 0, C.paper);
      P.rect(396, 412, 526, 40, 0, C.white).rect(380, 392, 558, 20, 4, C.sand2);
      // jídlo na stole
      steam(P, 550, 344, 40); steam(P, 580, 344, 40);
      P.path('M516 354L614 354Q610 392 565 392Q520 392 516 354Z', C.amberSoft);
      plate(P, 452, 386, 34); plate(P, 845, 386, 34); plate(P, 690, 387, 26, C.amber);
      glass(P, 752, 392, 26, 36);
    },
  },
  kongres: {
    anchors: { podium: [446, 444], recnik: [335, 192], platno: [130, 184], publikum: [572, 358], stanek: [812, 184], darek: [914, 322] },
    draw(P) {
      floor(P);
      // plátno s grafem, pódium, řečnický pult
      P.rect(40, 182, 230, 150, 4, C.white).rect(70, 266, 30, 42, 0, C.sky).rect(116, 240, 30, 68, 0, C.sky).rect(162, 214, 30, 94, 0, C.amber).line(60, 308, 250, 308);
      person(P, 335, 440, { kind: 'tie', armL: 112, hair: 'short' });
      P.rect(40, 440, 420, 65, 0, C.sand2);
      P.path('M296 346L374 346L366 440L304 440Z', C.paper).rect(286, 330, 98, 16, 3, C.sand2).line(352, 330, 366, 300).dot(368, 296, 8);
      // publikum zezadu
      const seat = (x, y, s) => P.path(`M${f(x - 34 * s)} ${f(y)}Q${f(x - 34 * s)} ${f(y - 40 * s)} ${f(x)} ${f(y - 40 * s)}Q${f(x + 34 * s)} ${f(y - 40 * s)} ${f(x + 34 * s)} ${f(y)}Z`, C.sand2).circle(x, y - 56 * s, 20 * s, C.ink);
      for (const x of [500, 572, 644]) seat(x, 420, 0.84);
      for (const x of [528, 612, 692]) seat(x, 505, 1);
      // stánek vystavovatele se zástupcem a dárkem
      P.rect(740, 224, 230, 168, 0, C.paper).rect(724, 182, 176, 42, 4, C.amber).circle(752, 203, 10, C.paper).line(774, 203, 872, 203);
      const z = person(P, 800, 505, { kind: 'tie', hair: 'short', fill: C.sky, armR: 74 });
      P.rect(742, 412, 228, 93, 0, C.paper).circle(856, 458, 20, C.amber).rect(730, 390, 250, 22, 4, C.sand2);
      const [hx, hy] = z.hands.armR;
      P.rect(hx - 22, hy + 8, 52, 36, 2, C.amberSoft).rect(hx - 26, hy - 2, 60, 12, 2, C.amberSoft).line(hx + 4, hy - 2, hx + 4, hy + 44);
      P.path(`M${f(hx + 4)} ${f(hy - 2)}Q${f(hx - 10)} ${f(hy - 22)} ${f(hx - 16)} ${f(hy - 12)}Q${f(hx - 18)} ${f(hy - 4)} ${f(hx + 4)} ${f(hy - 2)}Q${f(hx + 18)} ${f(hy - 22)} ${f(hx + 24)} ${f(hy - 12)}Q${f(hx + 26)} ${f(hy - 4)} ${f(hx + 4)} ${f(hy - 2)}`, C.amber);
    },
  },
  komise: {
    anchors: { stul: [110, 426], predseda: [400, 274], clen: [180, 268], dokument: [552, 242], hlasovani: [878, 258], hodiny: [290, 198] },
    draw(P) {
      floor(P);
      P.circle(290, 232, 34, C.paper).line(290, 232, 290, 210).line(290, 232, 306, 242).dot(290, 232, 4);
      person(P, 180, 524, { legs: false, hair: 'long', fill: C.sky });
      const p = person(P, 400, 524, { kind: 'tie', legs: false, hair: 'short', armR: 96 });
      person(P, 620, 524, { legs: false, hair: 'bun', fill: C.sand2 });
      person(P, 820, 524, { legs: false, hair: 'short', fill: C.sky, armR: 162 });
      const [hx, hy] = p.hands.armR;
      sheet(P, hx - 6, hy - 92, 72, 96, C.amberSoft, [5, hx + 30, hy - 44]);
      P.rect(104, 474, 18, 31, 0, C.paper).rect(878, 474, 18, 31, 0, C.paper).rect(82, 440, 836, 34, 0, C.paper);
      P.path('M130 392L870 392L930 440L70 440Z', C.sand2);
      for (const x of [180, 620, 820]) P.path(`M${x - 34} 402L${x + 34} 402L${x + 40} 426L${x - 40} 426Z`, C.white);
      P.path('M366 402L434 402L440 426L360 426Z', C.white);
    },
  },
};

export const SCENES = Object.keys(DEF);
export const SCENE_W = 1000, SCENE_H = 540;
/** Pojmenované kotvy výjevu: { jméno: [x, y] } v souřadnicích plátna 1000 × 540. */
export const anchorsOf = name => DEF[name]?.anchors || null;

const built = new Map(), done = new Map();
function items(name) {
  if (!built.has(name)) { const P = pen(); DEF[name].draw(P); built.set(name, P.it); }
  return built.get(name);
}
const WRAP = `fill="none" stroke="${C.ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;
const wrap = (it, x) => (it.grp ? `${it.grp}${x}</g>` : x);
const full = it => wrap(it, `${it.svg} fill="${it.fill}"${it.ns ? ' stroke="none"' : ''}/>`);

/**
 * Výjev v čase kreslení k (0 = prázdný papír, 1 = hotová kresba) s levým horním rohem [x, y].
 * Tahy se objevují odzadu dopředu, každý se dokreslí po své délce a teprve pak se vybarví.
 */
export function sceneSvg(name, x, y, k = 1, scale = 1) {
  if (!DEF[name] || k <= 0) return '';
  const tr = `<g transform="translate(${f(x)} ${f(y)})${scale !== 1 ? ` scale(${scale})` : ''}" ${WRAP}>`;
  const its = items(name);
  if (k >= 1) {
    if (!done.has(name)) done.set(name, its.map(full).join(''));
    return `${tr}${done.get(name)}</g>`;
  }
  const n = its.length, win = 0.3;
  let s = tr;
  its.forEach((it, i) => {
    const kk = ease.inOut(clamp((k - (i / n) * (1 - win)) / win));
    if (kk <= 0) return;
    if (kk >= 1) { s += full(it); return; }
    if (it.ns) s += wrap(it, `${it.svg} fill="${it.fill}" stroke="none" opacity="${f(kk * 100) / 100}"/>`);
    else s += wrap(it, `${it.svg} fill="${it.fill}" fill-opacity="${f(kk ** 3 * 100) / 100}" stroke-dasharray="${f(it.len * kk)} ${f(it.len + 12)}"/>`);
  });
  return `${s}</g>`;
}
