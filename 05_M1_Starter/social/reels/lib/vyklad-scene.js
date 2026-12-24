// Styl „výklad“: vysvětlující videa ke kurzu (16:9, mluvený komentář, grafy a schémata).
//
// Na rozdíl od stylů kompik a florence tu nejsou postavy. Každý beat je jedna
// scéna s jedním obrazem (číslo, sloupce, rozpad celku, tok, časová osa, výpočet,
// karty, tabulka, dokument) a s titulky, které jdou podle hlasu. Čísla na obraze
// i v titulcích musí stát v `facts[].quote`, tedy v doslovné větě z data/kurz.json.

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { C } from './palette.js';
import { clamp, ease, prog, escapeXml, r1 } from './anim.js';
import { measure, wrapWords, lineWidth } from './text.js';
import { track, sfx } from './audio.js';
import { loadVoice, voicePath, mixVoice, duck, loadClip, mixMusic } from './voice.js';
import { ICONS, SCENES, SCENE_W, SCENE_H, icon as ikona, sceneSvg, anchorsOf } from './vyklad-kresby.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const W = 1920, H = 1080;
export const TYPES = ['cislo', 'sloupce', 'rozpad', 'tok', 'osa', 'vypocet', 'karty', 'tabulka', 'dokument', 'organigram', 'cesta', 'stupne', 'vyjev', 'outro'];
export { ICONS, SCENES, anchorsOf };
export const LEAD = 0.2;          // nástup řeči od začátku beatu (shodně s render.js --fit-voice)
const MX = 110;                   // okraj
const AREA = { x: MX, y: 230, w: W - 2 * MX, h: 560 };   // plocha obrazu
const CAP = { y: 838, h: 150 };   // pás titulků
const HI = C.amber, BAR = C.skyDeep, MUTE = C.grey;

// ───────────────────────────── text ─────────────────────────────

const glue = s => String(s)
  .replace(/(\d)[ \u00a0](?=\d{3}(?!\d))/g, '$1\u00a0')
  .replace(/(\d)[ ](?=(?:%|Kč|mld\.|mil\.|tis\.|let|dn[íůy]|týdn[ůy]|minut|Sb\.)(?:[\s,.;:)]|$))/g, '$1\u00a0')
  .replace(/\b(mld\.|mil\.|tis\.)[ ](?=Kč)/g, '$1\u00a0')
  .replace(/(§|č\.)[ ](?=\d)/g, '$1\u00a0');
const words = s => glue(s).split(/[ \t\n]+/).filter(Boolean).map(text => ({ text }));

function txt(x, y, s, size, { weight = 700, fill = C.ink, anchor = 'start', op = 1, ls = 0 } = {}) {
  if (op <= 0.01 || s == null || s === '') return '';
  return `<text x="${r1(x)}" y="${r1(y)}" font-family="Inter" font-weight="${weight}" font-size="${size}" fill="${fill}" text-anchor="${anchor}"${ls ? ` letter-spacing="${ls}"` : ''}${op < 1 ? ` opacity="${r1(op * 100) / 100}"` : ''}>${escapeXml(s)}</text>`;
}

/** Zalomený blok textu. Vrací { svg, h, lines }. anchor: start | middle | end. */
function block(x, y, s, size, maxW, { weight = 700, fill = C.ink, anchor = 'start', op = 1, lh = 1.25, maxLines = 99 } = {}) {
  const ls = wrapWords(words(s), size, maxW, weight).slice(0, maxLines);
  const svg = ls.map((l, i) => txt(x, y + i * size * lh, l.map(w => w.text).join(' '), size, { weight, fill, anchor, op })).join('');
  return { svg, h: ls.length * size * lh, lines: ls.length, w: Math.max(0, ...ls.map(lineWidth)) };
}
const blockLines = (s, size, maxW, weight = 700) => wrapWords(words(s), size, maxW, weight).length;

const ABBR = /(?:^|[\s(])(?:mld|mil|tis|č|např|tzv|odst|písm|str|resp|cca|tj|popř|příp|ev|atd|apod|pl|sp|zn|čl|sv|vyhl|zák|čís|max|min)\.$/i;
/** Rozdělí text na věty. Nedělí za zkratkou („mld.“), za řadovou číslovkou („31. března“) ani uvnitř čísla. */
export function sentences(s) {
  const out = [], str = String(s || '').trim();
  let from = 0;
  for (let i = 0; i < str.length; i++) {
    if (!'.!?…'.includes(str[i])) continue;
    const rest = str.slice(i + 1), head = str.slice(from, i + 1);
    if (rest && !/^["“”)]?\s+["„(]?[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ0-9§]/.test(rest)) continue;       // věta pokračuje
    if (str[i] === '.' && rest && (ABBR.test(head) || (/\d\.$/.test(head) && /^\s+(?:[a-záčďéěíňóřšťúůýž]|\d{1,2}\.(?:\s|$)|\d{4}\b)/.test(rest)))) continue;
    const m = rest.match(/^["“”)]?/)[0];
    out.push(str.slice(from, i + 1 + m.length).trim());
    from = i + 1 + m.length; i = from - 1;
  }
  if (str.slice(from).trim()) out.push(str.slice(from).trim());
  return out;
}
const fade = (t, at, d = 0.35) => ease.out(prog(t, at, at + d));
const rise = (t, at, px = 18, d = 0.4) => (1 - ease.out(prog(t, at, at + d))) * px;

// ───────────────────────────── kompilace ─────────────────────────────

function wordTiming(voiceRel) {
  const p = voicePath(voiceRel).replace(/\.mp3$/i, '.json');
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

/** Časy vět titulků: přesně podle slov z ElevenLabs, jinak úměrně délce vět. */
function subtitleTimes(b, speak0, speak1) {
  const lines = sentences(b.line);
  if (!lines.length) return [];
  const wt = b.voice ? wordTiming(b.voice) : null;
  if (wt?.length) {
    const ends = [], starts = [];
    let open = true;
    for (const w of wt) {
      if (open) { starts.push(w.start); open = false; }
      if (/[.!?…]["“”]?$/.test(w.text)) { ends.push(w.end); open = true; }
    }
    if (!open) ends.push(wt[wt.length - 1].end);
    if (starts.length === lines.length) {
      const off = b.t0 + (b.voiceAt - b.t0);
      return lines.map((text, i) => ({ text, t0: off + starts[i], t1: i + 1 < lines.length ? off + starts[i + 1] : Math.max(off + ends[i] + 0.6, speak1 + 0.4) }));
    }
  }
  const total = lines.reduce((a, l) => a + l.length, 0);
  let t = speak0;
  return lines.map((text, i) => {
    const d = (speak1 - speak0) * (text.length / total);
    const o = { text, t0: t, t1: i + 1 < lines.length ? t + d : speak1 + 0.5 };
    t += d;
    return o;
  });
}

export function compile(script) {
  let t = 0;
  const beats = script.beats.map(b => {
    const o = { ...b, t0: t, t1: t + b.dur };
    o.v = b.voice ? loadVoice(b.voice, script.voice_tempo || 1) : null;
    o.voiceAt = o.t0 + LEAD - (o.v ? o.v.start : 0);
    const s0 = o.t0 + LEAD, s1 = o.v ? s0 + (o.v.end - o.v.start) : o.t1 - 0.6;
    o.s0 = s0; o.s1 = s1;
    o.subs = subtitleTimes(o, s0, s1);
    t += b.dur;
    return o;
  });
  return { script, beats, duration: t };
}

/** Čas, kdy se objeví prvek i z n. Prvek smí říct `s` (pořadí věty titulků, od 1). */
function at(b, i, n, item) {
  if (item && item.s && b.subs[item.s - 1]) return b.subs[item.s - 1].t0;
  const span = Math.max(1.2, (b.s1 - b.s0) * 0.82);
  return b.s0 + 0.15 + (n <= 1 ? 0 : (i / n) * span);
}

// ───────────────────────────── obrazy ─────────────────────────────

const num = v => (typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace(',', '.')));

function drawCislo(b, t) {
  const a0 = b.s0 + 0.1, k = fade(t, a0, 0.5);
  const size = b.value.length > 9 ? 150 : 210;
  let s = `<g transform="translate(0 ${r1(rise(t, a0, 30))})">${txt(W / 2, 520, b.value, size, { weight: 900, anchor: 'middle', op: k })}</g>`;
  if (b.label) s += block(W / 2, 610, b.label, 40, 1300, { weight: 600, fill: C.inkSoft, anchor: 'middle', op: fade(t, a0 + 0.4) }).svg;
  const items = b.items || [];
  if (items.length) {
    const gap = 28, pad = 34, sizes = items.map(i => measure(i.text || i, 32, 700) + pad * 2);
    let x = (W - (sizes.reduce((a, c) => a + c, 0) + gap * (items.length - 1))) / 2;
    items.forEach((it, i) => {
      const ta = at(b, i + 1, items.length + 1, it), op = fade(t, ta);
      s += `<g opacity="${r1(op * 100) / 100}" transform="translate(0 ${r1(rise(t, ta))})"><rect x="${r1(x)}" y="706" width="${r1(sizes[i])}" height="70" rx="35" fill="${C.cream}" stroke="${C.ink}" stroke-width="3"/>${txt(x + sizes[i] / 2, 752, it.text || it, 32, { anchor: 'middle' })}</g>`;
      x += sizes[i] + gap;
    });
  }
  return s;
}

function drawSloupce(b, t) {
  const bars = b.bars, n = bars.length;
  const labelW = Math.min(620, Math.max(...bars.map(x => measure(x.label, bars.length <= 4 ? 36 : 30, 700))) + 10);
  const x0 = AREA.x + labelW + 30, xMax = W - MX - 330;
  const max = b.max || Math.max(...bars.map(x => num(x.value)));
  const big = n <= 4, fs = big ? 36 : 30;
  const rowH = Math.min(big ? 132 : 96, (AREA.h - (b.note ? 60 : 0)) / n), barH = Math.min(big ? 76 : 56, rowH * 0.62);
  const top = AREA.y + (AREA.h - (b.note ? 60 : 0) - rowH * n) / 2;
  let s = `<line x1="${x0}" y1="${r1(top - 8)}" x2="${x0}" y2="${r1(top + rowH * n + 8)}" stroke="${C.ink}" stroke-width="3"/>`;
  bars.forEach((x, i) => {
    const ta = at(b, i, n, x), k = ease.out(prog(t, ta, ta + 0.7)), op = fade(t, ta, 0.25);
    const y = top + i * rowH + (rowH - barH) / 2, w = Math.max(4, (num(x.value) / max) * (xMax - x0)) * k;
    s += txt(x0 - 24, y + barH / 2 + fs * 0.36, x.label, fs, { anchor: 'end', op });
    s += `<rect x="${x0}" y="${r1(y)}" width="${r1(w)}" height="${r1(barH)}" rx="6" fill="${x.hi ? HI : x.mute ? MUTE : BAR}" stroke="${C.ink}" stroke-width="3" opacity="${r1(op * 100) / 100}"/>`;
    if (x.inner) {
      const wi = (num(x.inner.value) / max) * (xMax - x0) * k;
      s += `<rect x="${x0}" y="${r1(y)}" width="${r1(wi)}" height="${r1(barH)}" rx="6" fill="${C.ink}" opacity="${r1(op * 0.82 * 100) / 100}"/>`;
      s += txt(x0 + 14, y + barH / 2 + 9, `${x.inner.label} ${x.inner.text}`, 24, { fill: C.paper, op: fade(t, ta + 0.6) });
    }
    s += txt(x0 + w + 18, y + barH / 2 + (fs + 4) * 0.36, x.text ?? String(x.value), fs + 4, { weight: 800, op: fade(t, ta + 0.35) });
  });
  if (b.note) s += block(W / 2, AREA.y + AREA.h - 14, b.note, 28, AREA.w, { weight: 600, fill: C.inkSoft, anchor: 'middle', op: fade(t, b.s0 + 0.6) }).svg;
  return s;
}

function drawRozpad(b, t) {
  const x0 = AREA.x + 40, w = AREA.w - 80, y = 440, h = 120;
  const total = num(b.total.value), k0 = fade(t, b.s0, 0.5);
  let s = txt(x0, y - 70, b.total.label, 34, { weight: 700, fill: C.inkSoft, op: k0 }) + txt(x0 + w, y - 70, b.total.text, 46, { weight: 900, anchor: 'end', op: k0 });
  s += `<rect x="${x0}" y="${y}" width="${w}" height="${h}" rx="10" fill="${C.sand2}" stroke="${C.ink}" stroke-width="3" opacity="${r1(k0 * 100) / 100}"/>`;
  let x = x0;
  const parts = b.parts, cols = [BAR, C.greenDeep, C.plum, C.sky, C.grey, C.skin2];
  parts.forEach((p, i) => {
    const pw = (num(p.value) / total) * w, ta = at(b, i + 1, parts.length + 1, p), k = ease.out(prog(t, ta, ta + 0.6)), op = fade(t, ta + 0.3);
    s += `<rect x="${r1(x)}" y="${y}" width="${r1(pw * k)}" height="${h}" fill="${p.hi ? HI : cols[i % cols.length]}" stroke="${C.ink}" stroke-width="3" opacity="${k > 0 ? 1 : 0}"/>`;
    const up = false, low = i % 2 === 1 && parts.length > 2, lx = x + pw / 2, anchor = lx < x0 + 200 ? 'start' : lx > x0 + w - 200 ? 'end' : 'middle', ax = anchor === 'start' ? x + 4 : anchor === 'end' ? x + pw - 4 : lx;
    const ly = y + h + (low ? 170 : 56);
    s += `<line x1="${r1(lx)}" y1="${up ? y : y + h}" x2="${r1(lx)}" y2="${y + h + (low ? 132 : 18)}" stroke="${C.ink}" stroke-width="2" opacity="${r1(op * 100) / 100}"/>`;
    s += txt(ax, ly, p.text, 36, { weight: 900, anchor, op }) + block(ax, ly + 36, p.label, 26, 380, { weight: 600, fill: C.inkSoft, anchor, op }).svg;
    x += pw;
  });
  if (b.note) s += block(W / 2, AREA.y + AREA.h + 2, b.note, 28, AREA.w, { weight: 600, fill: C.inkSoft, anchor: 'middle', op: fade(t, b.s0 + 0.8) }).svg;
  return s;
}

function drawTok(b, t) {
  const nodes = b.nodes, cols = Math.max(...nodes.map(n => n.col)) + 1, rows = Math.max(...nodes.map(n => n.row || 0)) + 1;
  const bw = Math.min(400, (AREA.w - (cols - 1) * 90) / cols), bh = Math.min(150, (AREA.h - (rows - 1) * 50) / rows);
  const gx = cols > 1 ? (AREA.w - bw) / (cols - 1) : 0, gy = rows > 1 ? (AREA.h - bh) / (rows - 1) : 0;
  const pos = n => ({ x: cols > 1 ? AREA.x + n.col * gx : AREA.x + (AREA.w - bw) / 2, y: rows > 1 ? AREA.y + (n.row || 0) * gy : AREA.y + (AREA.h - bh) / 2 });
  const order = new Map(nodes.map((n, i) => [n.id, i]));
  const tn = n => at(b, order.get(n.id), nodes.length, n);
  let s = '';
  (b.edges || []).forEach(e => {
    const A = nodes.find(n => n.id === e.from), B = nodes.find(n => n.id === e.to);
    if (!A || !B) return;
    const pa = pos(A), pb = pos(B), ta = Math.max(tn(A), tn(B)) - 0.1, k = ease.inOut(prog(t, ta, ta + 0.5));
    let x1, y1, x2, y2;
    if (A.col === B.col) { x1 = x2 = pa.x + bw / 2; y1 = pa.y < pb.y ? pa.y + bh : pa.y; y2 = pa.y < pb.y ? pb.y - 14 : pb.y + bh + 14; }
    else if (A.col < B.col) { x1 = pa.x + bw; y1 = pa.y + bh / 2; x2 = pb.x - 14; y2 = pb.y + bh / 2; }
    else { x1 = pa.x; y1 = pa.y + bh / 2; x2 = pb.x + bw + 14; y2 = pb.y + bh / 2; }
    const xe = x1 + (x2 - x1) * k, ye = y1 + (y2 - y1) * k, ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    if (k > 0) {
      s += `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(xe)}" y2="${r1(ye)}" stroke="${C.ink}" stroke-width="5"${e.dash ? ' stroke-dasharray="14 10"' : ''}/>`;
      s += `<path d="M0 0 L-22 -12 L-22 12 Z" fill="${C.ink}" transform="translate(${r1(xe + 14 * Math.cos(ang * Math.PI / 180))} ${r1(ye + 14 * Math.sin(ang * Math.PI / 180))}) rotate(${r1(ang)})"/>`;
    }
    if (e.label) {
      const lw = measure(e.label, 24, 700) + 24, mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - 22;
      s += `<g opacity="${r1(fade(t, ta + 0.4) * 100) / 100}"><rect x="${r1(mx - lw / 2)}" y="${r1(my - 26)}" width="${r1(lw)}" height="36" rx="8" fill="${C.sand}"/>${txt(mx, my, e.label, 24, { anchor: 'middle', fill: C.inkSoft })}</g>`;
    }
  });
  nodes.forEach(n => {
    const p = pos(n), ta = tn(n), op = fade(t, ta), dy = rise(t, ta);
    const lab = block(p.x + bw / 2, 0, n.label, 30, bw - 36, { weight: 800, anchor: 'middle' });
    const sub = n.sub ? block(p.x + bw / 2, 0, n.sub, 24, bw - 36, { weight: 600, fill: C.inkSoft, anchor: 'middle' }) : null;
    const th = lab.h + (sub ? sub.h + 4 : 0), ty = p.y + (bh - th) / 2 + 28;
    s += `<g opacity="${r1(op * 100) / 100}" transform="translate(0 ${r1(dy)})"><rect x="${r1(p.x)}" y="${r1(p.y)}" width="${r1(bw)}" height="${r1(bh)}" rx="18" fill="${n.hi ? C.amberSoft : C.paper}" stroke="${C.ink}" stroke-width="4"/>`;
    s += block(p.x + bw / 2, ty, n.label, 30, bw - 36, { weight: 800, anchor: 'middle' }).svg;
    if (sub) s += block(p.x + bw / 2, ty + lab.h + 2, n.sub, 24, bw - 36, { weight: 600, fill: C.inkSoft, anchor: 'middle' }).svg;
    s += '</g>';
  });
  return s;
}

function drawOsa(b, t) {
  const pts = b.points, n = pts.length, x0 = AREA.x + 210, x1 = W - MX - 210, y = 500;
  const k = ease.inOut(prog(t, b.s0, b.s0 + 0.8));
  let s = `<line x1="${x0 - 170}" y1="${y}" x2="${r1(x0 - 170 + (x1 - x0 + 340) * k)}" y2="${y}" stroke="${C.ink}" stroke-width="6" stroke-linecap="round"/>`;
  const colW = n > 1 ? (x1 - x0) / (n - 1) : 0;
  pts.forEach((p, i) => {
    const x = n > 1 ? x0 + i * colW : W / 2, ta = at(b, i, n, p), op = fade(t, ta), up = i % 2 === 0;
    const maxW = Math.min(400, n > 1 ? colW * 1.8 : 800);
    s += `<g opacity="${r1(op * 100) / 100}"><circle cx="${r1(x)}" cy="${y}" r="16" fill="${p.hi ? HI : C.paper}" stroke="${C.ink}" stroke-width="5"/>`;
    s += `<line x1="${r1(x)}" y1="${up ? y - 20 : y + 20}" x2="${r1(x)}" y2="${up ? y - 60 : y + 60}" stroke="${C.ink}" stroke-width="3"/>`;
    const lines = blockLines(p.label, 26, maxW, 600);
    if (up) {
      const by = y - 78 - (lines - 1) * 32.5;
      s += txt(x, by - 44, p.date, 36, { weight: 900, anchor: 'middle' }) + block(x, by, p.label, 26, maxW, { weight: 600, fill: C.inkSoft, anchor: 'middle' }).svg;
    } else {
      s += txt(x, y + 104, p.date, 36, { weight: 900, anchor: 'middle' }) + block(x, y + 146, p.label, 26, maxW, { weight: 600, fill: C.inkSoft, anchor: 'middle' }).svg;
    }
    s += '</g>';
  });
  return s;
}

function drawVypocet(b, t) {
  const lines = b.lines, n = lines.length, lh = Math.min(lines.some(l => l.note) ? 170 : 125, AREA.h / n);
  const top = AREA.y + (AREA.h - lh * n) / 2 + lh * 0.62;
  let s = '';
  lines.forEach((l, i) => {
    const ta = at(b, i, n, l), op = fade(t, ta), y = top + i * lh, size = l.result ? 66 : 54;
    const w = measure(l.text, size, 900) + 80;
    s += `<g opacity="${r1(op * 100) / 100}" transform="translate(0 ${r1(rise(t, ta))})">`;
    if (l.result) s += `<rect x="${r1(W / 2 - w / 2)}" y="${r1(y - size)}" width="${r1(w)}" height="${r1(size * 1.5)}" rx="16" fill="${C.amberSoft}" stroke="${C.ink}" stroke-width="4"/>`;
    s += txt(W / 2, y, l.text, size, { weight: l.result ? 900 : 800, anchor: 'middle' });
    if (l.note) s += txt(W / 2, y + (l.result ? 66 : 44), l.note, 26, { weight: 600, fill: C.inkSoft, anchor: 'middle' });
    s += '</g>';
  });
  return s;
}

const KARTA_IKONA = 60;
function drawKarty(b, t) {
  const cards = b.cards, n = cards.length, perRow = n > 4 ? Math.ceil(n / 2) : n, rows = Math.ceil(n / perRow);
  const plain = cards.every(c => !c.value && !c.title);
  const gap = 36, cw = (AREA.w - gap * (perRow - 1)) / perRow, noVal = cards.every(c => !c.value), ch = rows > 1 ? (AREA.h - gap) / 2 : plain ? 240 : noVal ? 300 : Math.min(AREA.h, 420);
  const top = AREA.y + (AREA.h - (ch * rows + gap * (rows - 1))) / 2;
  let s = '';
  cards.forEach((c, i) => {
    const x = AREA.x + (i % perRow) * (cw + gap), y = top + Math.floor(i / perRow) * (ch + gap), ta = at(b, i, n, c), op = fade(t, ta);
    s += `<g opacity="${r1(op * 100) / 100}" transform="translate(0 ${r1(rise(t, ta))})"><rect x="${r1(x)}" y="${r1(y)}" width="${r1(cw)}" height="${r1(ch)}" rx="20" fill="${c.hi ? C.amberSoft : C.paper}" stroke="${C.ink}" stroke-width="4"/>`;
    let cy = y + 58;
    if (c.icon && !plain) s += ikona(c.icon, x + cw - 32 - KARTA_IKONA, y + 22, KARTA_IKONA);
    if (c.title) { const bl = block(x + 32, cy, c.title, 26, cw - 64 - (c.icon ? KARTA_IKONA + 12 : 0), { weight: 700, fill: C.inkSoft }); s += bl.svg; cy += bl.h + 26; }
    if (c.value) { const vs = measure(c.value, 68, 900) > cw - 64 ? 48 : 68; s += txt(x + 32, cy + vs * 0.55, c.value, vs, { weight: 900 }); cy += vs + 30; }
    if (plain) { const ln = blockLines(c.text, 34, cw - 64, 800); s += block(x + cw / 2, y + ch / 2 + 12 - (ln - 1) * 21, c.text, 34, cw - 64, { weight: 800, anchor: 'middle' }).svg; }
    else if (c.text) s += block(x + 32, cy + (c.value ? 0 : 14), c.text, c.value ? 28 : 36, cw - 64, { weight: c.value ? 600 : 800 }).svg;
    s += '</g>';
  });
  if (b.note) s += block(W / 2, AREA.y + AREA.h + 2, b.note, 28, AREA.w, { weight: 600, fill: C.inkSoft, anchor: 'middle', op: fade(t, b.s0 + 0.8) }).svg;
  return s;
}

function drawTabulka(b, t) {
  const head = b.head || null, rows = b.rows, cols = (head || rows[0]).length;
  const first = cols > 2 ? 0.34 : 0.4, cw = i => AREA.w * (i === 0 ? first : (1 - first) / (cols - 1));
  const cx = i => AREA.x + (i === 0 ? 0 : AREA.w * first + (i - 1) * cw(1));
  const rh = Math.min(118, (AREA.h - (head ? 70 : 0)) / rows.length);
  const top = AREA.y + (AREA.h - (rh * rows.length + (head ? 70 : 0))) / 2;
  let s = '';
  if (head) {
    head.forEach((h, i) => { s += txt(cx(i) + 20, top + 44, h, 28, { weight: 700, fill: C.inkSoft, op: fade(t, b.s0) }); });
    s += `<line x1="${AREA.x}" y1="${r1(top + 66)}" x2="${AREA.x + AREA.w}" y2="${r1(top + 66)}" stroke="${C.ink}" stroke-width="4" opacity="${r1(fade(t, b.s0) * 100) / 100}"/>`;
  }
  rows.forEach((r, j) => {
    const y = top + (head ? 70 : 0) + j * rh, ta = at(b, j, rows.length, b.rowMeta?.[j]), op = fade(t, ta);
    s += `<g opacity="${r1(op * 100) / 100}">`;
    if (j % 2 === 0) s += `<rect x="${AREA.x}" y="${r1(y)}" width="${AREA.w}" height="${r1(rh)}" fill="${C.sand2}" opacity="0.55"/>`;
    r.forEach((c, i) => {
      const size = i === 0 ? 34 : 36, lines = blockLines(c, size, cw(i) - 40, i === 0 ? 700 : 800);
      s += block(cx(i) + 20, y + rh / 2 + size * 0.36 - (lines - 1) * size * 0.6, c, size, cw(i) - 40, { weight: i === 0 ? 700 : 800, lh: 1.2, maxLines: 2 }).svg;
    });
    s += '</g>';
  });
  return s;
}

function drawDokument(b, t) {
  const x = AREA.x + 150, w = AREA.w - 300, y = AREA.y - 6, h = AREA.h + 12, k = fade(t, b.s0, 0.5);
  let s = `<g opacity="${r1(k * 100) / 100}" transform="translate(0 ${r1(rise(t, b.s0, 30))})">`;
  s += `<rect x="${x + 14}" y="${y + 14}" width="${w}" height="${h}" rx="6" fill="${C.sand2}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${C.white}" stroke="${C.ink}" stroke-width="4"/>`;
  s += txt(x + 50, y + 70, b.doc, 34, { weight: 900 });
  if (b.part) s += txt(x + 50, y + 116, b.part, 28, { weight: 700, fill: C.inkSoft });
  s += `<line x1="${x + 50}" y1="${y + 140}" x2="${x + w - 50}" y2="${y + 140}" stroke="${C.ink}" stroke-width="2"/></g>`;
  let cy = y + 200;
  if (b.quote) {
    const ta = at(b, 0, 2), op = fade(t, ta), lines = blockLines(b.quote, 34, w - 160, 700), qh = lines * 34 * 1.3 + 44;
    s += `<g opacity="${r1(op * 100) / 100}"><rect x="${x + 50}" y="${r1(cy - 44)}" width="${w - 100}" height="${r1(qh)}" rx="8" fill="${C.amberSoft}"/>${block(x + 80, cy, b.quote, 34, w - 160, { weight: 700, lh: 1.3 }).svg}</g>`;
    cy += qh + 30;
  }
  (b.points || []).forEach((p, i) => {
    const ta = at(b, i + 1, (b.points.length || 0) + 1, p), op = fade(t, ta), text = p.text || p;
    const bl = block(x + 96, cy, text, 30, w - 200, { weight: 600, op });
    s += `<circle cx="${x + 66}" cy="${r1(cy - 10)}" r="8" fill="${C.ink}" opacity="${r1(op * 100) / 100}"/>` + bl.svg;
    cy += bl.h + 18;
  });
  return s;
}

function drawOutro(tl, b, t) {
  const s0 = b.t0 + 0.2;
  let s = txt(W / 2, 250, 'CO SI ODNÉST', 28, { weight: 800, fill: C.inkSoft, anchor: 'middle', ls: 4, op: fade(t, s0) });
  const size = blockLines(b.punch, 60, 1500, 800) > 4 ? 48 : 60;
  const bl = block(W / 2, 360, b.punch, size, 1500, { weight: 800, anchor: 'middle', op: fade(t, s0 + 0.2, 0.6), lh: 1.25 });
  s += bl.svg;
  const y = Math.max(760, 360 + bl.h + 70);
  s += txt(W / 2, y, b.cta || 'Celý modul se zdroji: skorezdravotnictvi.cz/kurz', 34, { weight: 700, anchor: 'middle', op: fade(t, s0 + 1.0) });
  s += txt(W / 2, y + 62, tl.script.source_line || '', 24, { weight: 600, fill: C.inkSoft, anchor: 'middle', op: fade(t, s0 + 1.3) });
  s += txt(W / 2, y + 100, tl.script.voice_credit || '', 22, { weight: 600, fill: C.inkSoft, anchor: 'middle', op: fade(t, s0 + 1.3) });
  return s;
}

// ───────────────────────────── obrazy, které se staví s hlasem ─────────────────────────────
// organigram, cesta, stupne, vyjev. Každý má funkci rozvržení, kterou sdílí kreslení
// s validátorem: co se nevejde, je chyba scénáře, ne tichý ořez.

const op2 = v => r1(v * 100) / 100;
/** Vejde se text do šířky na daný počet řádků? Hlídá i jedno příliš dlouhé slovo. */
function vejdeSe(s, size, maxW, weight, maxLines) {
  if (s == null || s === '') return true;
  const ls = wrapWords(words(s), size, maxW, weight);
  return ls.length <= maxLines && ls.every(l => lineWidth(l) <= maxW + 0.5);
}
const kratce = s => `„${String(s).slice(0, 40)}${String(s).length > 40 ? '…' : ''}“`;
/** Lomená čára, která roste od začátku (k = 0..1). */
function rostouci(pts, k, { w = 4, stroke = C.ink, dash = false } = {}) {
  if (k <= 0) return '';
  const len = pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`).join('');
  return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${k < 1 ? ` stroke-dasharray="${r1(len * k)} ${r1(len + 10)}"` : dash ? ' stroke-dasharray="12 10"' : ''}/>`;
}
const sipka = (x, y, ang, op = 1, size = 1) => `<path d="M0 0 L${-20 * size} ${-11 * size} L${-20 * size} ${11 * size} Z" fill="${C.ink}" opacity="${op2(op)}" transform="translate(${r1(x)} ${r1(y)}) rotate(${r1(ang)})"/>`;

// ── organigram ──

const ORG = { maxNodes: 9, maxLevels: 4, maxSlots: 5, gapX: 40 };
function orgLayout(b) {
  const nodes = b.nodes || [], byId = new Map(nodes.map(n => [n.id, n]));
  const parentOf = n => (n.parent != null && byId.get(n.parent)) || null;
  const kids = new Map(nodes.map(n => [n.id, []]));
  nodes.forEach(n => { const p = parentOf(n); if (p && p !== n) kids.get(p.id).push(n); });
  const lvl = new Map();
  const depth = (n, guard = 0) => {
    if (lvl.has(n.id)) return lvl.get(n.id);
    const p = parentOf(n);
    const d = Number.isInteger(n.level) ? n.level - 1 : p && p !== n && guard < 12 ? depth(p, guard + 1) + 1 : 0;
    lvl.set(n.id, d);
    return d;
  };
  nodes.forEach(n => depth(n));
  let slot = 0;
  const xs = new Map(), seen = new Set();
  const place = n => {
    if (seen.has(n.id)) return;
    seen.add(n.id);
    const k = kids.get(n.id).filter(c => !seen.has(c.id));
    if (!k.length) { xs.set(n.id, slot++); return; }
    k.forEach(place);
    xs.set(n.id, (xs.get(k[0].id) + xs.get(k[k.length - 1].id)) / 2);
  };
  nodes.filter(n => !parentOf(n)).forEach(place);
  nodes.forEach(place);                                   // uzly v cyklu (chyba scénáře) ať mají aspoň místo
  const levels = Math.max(0, ...lvl.values()) + 1, slots = Math.max(1, slot);
  const bw = Math.min(400, (AREA.w - (slots - 1) * ORG.gapX) / slots), bh = levels >= 4 ? 100 : levels === 3 ? 120 : 136;
  const gy = levels > 1 ? Math.min(210, (AREA.h - bh) / (levels - 1)) : 0;
  const top = AREA.y + (AREA.h - (bh + (levels - 1) * gy)) / 2, left = AREA.x + (AREA.w - (slots * bw + (slots - 1) * ORG.gapX)) / 2;
  const pos = n => ({ x: left + xs.get(n.id) * (bw + ORG.gapX), y: top + lvl.get(n.id) * gy });
  const fsL = bw >= 330 ? 28 : 25, fsS = 21, subLines = bh >= 120 ? 2 : 1;
  const textW = n => bw - 32 - (n.icon ? 72 : 0);
  return { nodes, byId, parentOf, lvl, xs, levels, slots, bw, bh, pos, fsL, fsS, subLines, textW };
}

function checkOrganigram(b) {
  const out = [], nodes = Array.isArray(b.nodes) ? b.nodes : [];
  if (nodes.length < 2 || nodes.length > ORG.maxNodes) out.push(`organigram má mít 2 až ${ORG.maxNodes} uzlů, má ${nodes.length}`);
  const ids = new Set();
  for (const n of nodes) {
    if (!n.id || !n.label) { out.push('uzel bez id nebo label'); return out; }
    if (ids.has(n.id)) out.push(`uzel „${n.id}“ je dvakrát`);
    ids.add(n.id);
  }
  for (const n of nodes) {
    if (n.parent != null && !ids.has(n.parent)) out.push(`uzel „${n.id}“ má neznámého rodiče „${n.parent}“`);
    if (n.icon && !ICONS.includes(n.icon)) out.push(`uzel „${n.id}“: neznámá ikona „${n.icon}“ (${ICONS.join(', ')})`);
    if (n.level != null && !(Number.isInteger(n.level) && n.level >= 1 && n.level <= ORG.maxLevels)) out.push(`uzel „${n.id}“: level musí být 1 až ${ORG.maxLevels}`);
    const path = new Set([n.id]);
    for (let p = n; p.parent != null && ids.has(p.parent);) { p = nodes.find(x => x.id === p.parent); if (path.has(p.id)) { out.push(`uzel „${n.id}“: rodiče tvoří kruh`); break; } path.add(p.id); }
  }
  (b.edges || []).forEach(e => {
    if (!ids.has(e.from) || !ids.has(e.to)) out.push(`vazba ${e.from}→${e.to} míří na neznámý uzel`);
    if (e.label && measure(e.label, 22, 700) > 260) out.push(`popisek vazby ${kratce(e.label)} je moc dlouhý`);
  });
  if (out.length) return out;
  const L = orgLayout(b);
  if (L.levels > ORG.maxLevels) out.push(`organigram má ${L.levels} úrovní, nejvýš ${ORG.maxLevels}`);
  if (L.slots > ORG.maxSlots) out.push(`strom je moc široký (${L.slots} větví vedle sebe, nejvýš ${ORG.maxSlots})`);
  for (const n of nodes) {
    const p = L.parentOf(n);
    if (p && L.lvl.get(p.id) >= L.lvl.get(n.id)) out.push(`uzel „${n.id}“ musí být níž než jeho rodič`);
    for (const m of nodes) if (m !== n && L.lvl.get(m.id) === L.lvl.get(n.id) && Math.abs(L.xs.get(m.id) - L.xs.get(n.id)) < 0.99 && m.id < n.id) out.push(`uzly „${m.id}“ a „${n.id}“ se na jedné úrovni překrývají`);
    if (!vejdeSe(n.label, L.fsL, L.textW(n), 800, 2)) out.push(`label ${kratce(n.label)} se do uzlu nevejde na 2 řádky`);
    if (n.sub && !vejdeSe(n.sub, L.fsS, L.textW(n), 600, L.subLines)) out.push(`sub ${kratce(n.sub)} se do uzlu nevejde na ${L.subLines} ř.`);
    if (blockLines(n.label, L.fsL, L.textW(n), 800) * L.fsL * 1.2 + (n.sub ? blockLines(n.sub, L.fsS, L.textW(n), 600) * L.fsS * 1.25 + 4 : 0) > L.bh - 18) out.push(`text uzlu „${n.id}“ je na výšku uzlu moc dlouhý`);
  }
  return out;
}

function drawOrganigram(b, t) {
  const L = orgLayout(b), { nodes, bw, bh } = L;
  const order = new Map(nodes.map((n, i) => [n.id, i])), memo = new Map();
  const tn = n => {
    if (memo.has(n.id)) return memo.get(n.id);
    memo.set(n.id, 0);
    const p = L.parentOf(n), v = Math.max(at(b, order.get(n.id), nodes.length, n), p ? tn(p) + 0.3 : 0);
    memo.set(n.id, v);
    return v;
  };
  let lines = '', boxes = '';
  nodes.forEach(n => {
    const p = L.parentOf(n), q = L.pos(n), ta = tn(n);
    if (p) {
      const pp = L.pos(p), x1 = pp.x + bw / 2, y1 = pp.y + bh, x2 = q.x + bw / 2, y2 = q.y, my = y1 + (y2 - y1) / 2;
      lines += rostouci(Math.abs(x1 - x2) < 1 ? [[x1, y1], [x2, y2]] : [[x1, y1], [x1, my], [x2, my], [x2, y2]], ease.inOut(prog(t, ta, ta + 0.5)));
    }
    const tb = p ? ta + 0.32 : ta, o = fade(t, tb), tw = L.textW(n);
    const lab = blockLines(n.label, L.fsL, tw, 800) * L.fsL * 1.2, sub = n.sub ? blockLines(n.sub, L.fsS, tw, 600) * L.fsS * 1.25 + 4 : 0;
    const tx = n.icon ? q.x + 88 : q.x + bw / 2, anchor = n.icon ? 'start' : 'middle', ty = q.y + (bh - lab - sub) / 2 + L.fsL * 0.86;
    boxes += `<g opacity="${op2(o)}" transform="translate(0 ${r1(-rise(t, tb, 14))})"><rect x="${r1(q.x)}" y="${r1(q.y)}" width="${r1(bw)}" height="${bh}" rx="16" fill="${n.hi ? C.amberSoft : C.paper}" stroke="${C.ink}" stroke-width="4"/>`;
    if (n.icon) boxes += ikona(n.icon, q.x + 14, q.y + (bh - 64) / 2, 64);
    boxes += block(tx, ty, n.label, L.fsL, tw, { weight: 800, anchor, lh: 1.2 }).svg;
    if (n.sub) boxes += block(tx, ty + lab + 2, n.sub, L.fsS, tw, { weight: 600, fill: C.inkSoft, anchor }).svg;
    boxes += '</g>';
  });
  let extra = '';
  (b.edges || []).forEach(e => {
    const A = L.byId.get(e.from), B = L.byId.get(e.to);
    if (!A || !B) return;
    const pa = L.pos(A), pb = L.pos(B), ca = [pa.x + bw / 2, pa.y + bh / 2], cb = [pb.x + bw / 2, pb.y + bh / 2];
    const dx = cb[0] - ca[0], dy = cb[1] - ca[1], u = Math.min(dx ? (bw / 2) / Math.abs(dx) : 9, dy ? (bh / 2) / Math.abs(dy) : 9), len = Math.hypot(dx, dy) || 1;
    const p1 = [ca[0] + dx * u + dx / len * 6, ca[1] + dy * u + dy / len * 6], p2 = [cb[0] - dx * u - dx / len * 26, cb[1] - dy * u - dy / len * 26];
    const ta = e.s && b.subs[e.s - 1] ? b.subs[e.s - 1].t0 : Math.max(tn(A), tn(B)) + 0.75, k = ease.inOut(prog(t, ta, ta + 0.6));
    if (k <= 0) return;
    const xe = p1[0] + (p2[0] - p1[0]) * k, ye = p1[1] + (p2[1] - p1[1]) * k, ang = Math.atan2(dy, dx);
    extra += `<line x1="${r1(p1[0])}" y1="${r1(p1[1])}" x2="${r1(xe)}" y2="${r1(ye)}" stroke="${C.sand}" stroke-width="12"/><line x1="${r1(p1[0])}" y1="${r1(p1[1])}" x2="${r1(xe)}" y2="${r1(ye)}" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"${e.dash ? ' stroke-dasharray="12 10"' : ''}/>`;
    extra += sipka(xe + 20 * Math.cos(ang), ye + 20 * Math.sin(ang), ang * 180 / Math.PI);
    if (e.label) {
      // krátká vazba: popisek blíž k začátku, ať zůstane vidět šipka
      const lw = measure(e.label, 22, 700) + 24, el = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), u2 = el < lw + 90 ? 0.3 : 0.5;
      const mx = p1[0] + (p2[0] - p1[0]) * u2, my = p1[1] + (p2[1] - p1[1]) * u2;
      extra += `<g opacity="${op2(fade(t, ta + 0.45))}"><rect x="${r1(mx - lw / 2)}" y="${r1(my - 18)}" width="${r1(lw)}" height="36" rx="18" fill="${C.sand}" stroke="${C.ink}" stroke-width="2"/>${txt(mx, my + 8, e.label, 22, { anchor: 'middle', fill: C.ink })}</g>`;
    }
  });
  return lines + boxes + extra;
}

// ── cesta ──

const CESTA = { pad: 190, r: 76, cy: 452 };
function cestaLayout(b) {
  const n = (b.stops || []).length, span = AREA.w - 2 * CESTA.pad, step = n > 1 ? span / (n - 1) : 0;
  return { n, x: i => AREA.x + CESTA.pad + i * step, maxW: Math.min(380, step - 36) };
}
function checkCesta(b) {
  const out = [], stops = Array.isArray(b.stops) ? b.stops : [];
  if (stops.length < 3 || stops.length > 5) { out.push(`cesta má mít 3 až 5 stanovišť, má ${stops.length}`); return out; }
  const L = cestaLayout(b);
  stops.forEach((s, i) => {
    if (!s.label) out.push(`stanoviště ${i + 1} nemá label`);
    if (s.icon && !ICONS.includes(s.icon)) out.push(`stanoviště ${i + 1}: neznámá ikona „${s.icon}“ (${ICONS.join(', ')})`);
    if (!vejdeSe(s.label, 30, L.maxW, 800, 2)) out.push(`label ${kratce(s.label)} se nevejde na 2 řádky pod stanoviště`);
    if (s.sub && !vejdeSe(s.sub, 23, L.maxW, 600, 2)) out.push(`sub ${kratce(s.sub)} se nevejde na 2 řádky pod stanoviště`);
  });
  if (b.token) {
    if (b.token.icon && !ICONS.includes(b.token.icon)) out.push(`žeton: neznámá ikona „${b.token.icon}“ (${ICONS.join(', ')})`);
    if (b.token.label && measure(b.token.label, 26, 800) > 230) out.push(`popisek žetonu ${kratce(b.token.label)} je moc dlouhý (jedno dvě slova)`);
  }
  return out;
}

function drawCesta(b, t) {
  const stops = b.stops, L = cestaLayout(b), { n } = L, { r, cy } = CESTA;
  const tn = [];
  stops.forEach((s, i) => tn.push(Math.max(at(b, i, n, s), i ? tn[i - 1] + 0.8 : 0)));
  const dur = i => Math.min(1.3, Math.max(0.7, ((i + 1 < n ? tn[i + 1] : b.s1) - tn[i]) * 0.55));
  // poloha žetonu: 0 = první stanoviště, 1,5 = v půli cesty mezi druhým a třetím
  let p = 0;
  for (let i = 1; i < n; i++) p += ease.inOut(prog(t, tn[i], tn[i] + dur(i)));
  const lit = i => (i === 0 ? fade(t, tn[0] + 0.1, 0.4) : fade(t, tn[i] + dur(i) - 0.2, 0.4));
  let s = '';
  for (let i = 0; i + 1 < n; i++) {
    const x1 = L.x(i) + r + 10, x2 = L.x(i + 1) - r - 10, k = clamp(p - i), o = fade(t, b.s0 + i * 0.12);
    s += `<line x1="${r1(x1)}" y1="${cy}" x2="${r1(x2)}" y2="${cy}" stroke="${C.grey}" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 16" opacity="${op2(o)}"/>`;
    if (k > 0) s += `<line x1="${r1(x1)}" y1="${cy}" x2="${r1(x1 + (x2 - x1 - 18) * k)}" y2="${cy}" stroke="${C.ink}" stroke-width="7" stroke-linecap="round"/>`;
    s += sipka(x2 + 2, cy, 0, o * (k >= 1 ? 1 : 0.35));
  }
  stops.forEach((st, i) => {
    const x = L.x(i), o = fade(t, b.s0 + i * 0.12), k = lit(i);
    s += `<g opacity="${op2(o * (0.55 + 0.45 * k))}"><circle cx="${r1(x)}" cy="${cy}" r="${r}" fill="${C.paper}" stroke="${C.ink}" stroke-width="5"/><circle cx="${r1(x)}" cy="${cy}" r="${r - 2.5}" fill="${C.amberSoft}" opacity="${op2(k)}"/>`;
    s += st.icon ? ikona(st.icon, x - 44, cy - 44, 88) : txt(x, cy + 22, String(i + 1), 62, { weight: 900, anchor: 'middle' });
    const lab = block(x, cy + r + 50, st.label, 30, L.maxW, { weight: 800, anchor: 'middle', lh: 1.2 });
    s += lab.svg;
    if (st.sub) s += block(x, cy + r + 50 + lab.h + 2, st.sub, 23, L.maxW, { weight: 600, fill: C.inkSoft, anchor: 'middle' }).svg;
    s += '</g>';
  });
  // žeton se nese obloukem nad dráhou a u stanoviště dosedne
  const i0 = Math.min(n - 2, Math.floor(p)), fr = clamp(p - i0), tx = L.x(i0) + (L.x(i0 + 1) - L.x(i0)) * fr;
  const ty = cy - r - 54 - Math.sin(fr * Math.PI) * 44, to = fade(t, tn[0], 0.4), tk = b.token || {};
  const lw = tk.label ? measure(tk.label, 26, 800) : 0, w = Math.max(64, (tk.icon ? 46 : 0) + lw + (tk.icon && tk.label ? 10 : 0) + 40), h = 60;
  s += `<g opacity="${op2(to)}" transform="translate(${r1(tx)} ${r1(ty + rise(t, tn[0], 16))})"><path d="M-13 ${h / 2 - 3} L13 ${h / 2 - 3} L0 ${h / 2 + 16} Z" fill="${C.amber}" stroke="${C.ink}" stroke-width="4" stroke-linejoin="round"/><rect x="${r1(-w / 2)}" y="${-h / 2}" width="${r1(w)}" height="${h}" rx="${h / 2}" fill="${C.amber}" stroke="${C.ink}" stroke-width="4"/><rect x="-11" y="${h / 2 - 6}" width="22" height="6" fill="${C.amber}"/>`;
  if (tk.icon) s += ikona(tk.icon, -w / 2 + 16, -23, 46);
  if (tk.label) s += txt(-w / 2 + 20 + (tk.icon ? 56 : 0), 9, tk.label, 26, { weight: 800 });
  return s + '</g>';
}

// ── stupne ──

export const VARIANTY = ['schody', 'pyramida', 'skala'];
// `semafor` = skutečné barvy značení potravin A až E. Červený konec je vědomá výjimka z pravidla
// „červená jen pro hrot střelky“: je to informační barva dat a škála bez ní by značení zkreslovala.
// Platí jen tady; jinde ve stylu se červená nepoužívá (hlídá test).
export const SEMAFOR = ['#038141', '#85BB2F', '#FECB02', '#EE8100', '#E63E11'];
const RAMPY = { zemita: [C.greenDeep, C.green, C.amberSoft, C.amber, C.skin3], semafor: SEMAFOR, neutral: [C.paper, C.cream, C.sand2, C.amberSoft, C.amber] };
/** Světlé písmo na tmavém poli, inkoust na světlém (podle relativního jasu barvy pole). */
const jas = hex => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const pismoNa = hex => (jas(hex) < 0.24 ? C.paper : C.ink);
const SCH = { hmin: 200, hmax: 540, base: AREA.y + AREA.h - 4 };
const PYR = { x: AREA.x + 30, wBase: 720, wTop: 170, y: AREA.y + 8, h: 544, tx: AREA.x + 830 };
const SKA = { y: 322, h: 150, gap: 12 };
const schW = n => Math.min(440, AREA.w / n);
const stepH = (i, n) => SCH.hmin + (n > 1 ? i * (SCH.hmax - SCH.hmin) / (n - 1) : 0);
const skaW = n => Math.min(310, (AREA.w - 60 - (n - 1) * SKA.gap) / n);
const schText = (st, w) => (st.tag ? 40 : 0) + blockLines(st.label, 30, w, 800) * 36 + (st.sub ? blockLines(st.sub, 22, w, 600) * 27.5 + 6 : 0);

function checkStupne(b) {
  const out = [], steps = Array.isArray(b.steps) ? b.steps : [], n = steps.length, v = b.variant || 'schody';
  if (!VARIANTY.includes(v)) { out.push(`neznámá variant „${b.variant}“ (${VARIANTY.join(', ')})`); return out; }
  if (n < 3 || n > 5) { out.push(`stupne mají mít 3 až 5 stupňů, mají ${n}`); return out; }
  if (steps.filter(s => s.hi).length > 1) out.push('zvýrazněný (hi) smí být jen jeden stupeň');
  if (b.ramp && !RAMPY[b.ramp]) out.push(`neznámá ramp „${b.ramp}“ (${Object.keys(RAMPY).join(', ')})`);
  steps.forEach((st, i) => {
    const kde = `stupeň ${i + 1}`;
    if (!st.label) { out.push(`${kde} nemá label`); return; }
    if (st.tag && v !== 'schody' && String(st.tag).length > 3) out.push(`${kde}: tag ${kratce(st.tag)} má mít nejvýš 3 znaky`);
    if (st.tag && v === 'schody' && measure(String(st.tag).toUpperCase(), 24, 800) + String(st.tag).length * 2 > schW(n) - 44) out.push(`${kde}: tag ${kratce(st.tag)} se nevejde na jeden řádek schodu`);
    if (v === 'schody') {
      const w = schW(n) - 44;
      if (!vejdeSe(st.label, 30, w, 800, 2) || !vejdeSe(st.sub, 22, w, 600, 3)) out.push(`${kde}: text se nevejde do šířky schodu (label 2 řádky, sub 3)`);
      else if (schText(st, w) > stepH(i, n) - 44) out.push(`${kde}: text je na výšku schodu moc dlouhý`);
    } else if (v === 'pyramida') {
      const w = AREA.x + AREA.w - PYR.tx, lh = PYR.h / n;
      if (!vejdeSe(st.label, 30, w, 800, 2) || !vejdeSe(st.sub, 22, w, 600, 2)) out.push(`${kde}: text vedle pyramidy se nevejde (label 2 řádky, sub 2)`);
      else if (blockLines(st.label, 30, w, 800) * 36 + (st.sub ? blockLines(st.sub, 22, w, 600) * 27.5 + 4 : 0) > lh - 6) out.push(`${kde}: text je na výšku patra moc dlouhý`);
    } else {
      const w = skaW(n) - 16;
      if (!st.tag) out.push(`${kde}: škála potřebuje tag (písmeno nebo krátkou značku)`);
      if (!vejdeSe(st.label, 27, w, 800, 2) || !vejdeSe(st.sub, 22, w, 600, 3)) out.push(`${kde}: text pod škálou se nevejde (label 2 řádky, sub 3)`);
    }
  });
  return out;
}

function drawStupne(b, t) {
  const steps = b.steps, n = steps.length, v = b.variant || 'schody', tn = steps.map((st, i) => at(b, i, n, st));
  let s = '';
  if (v === 'schody') {
    const sw = schW(n), x0 = AREA.x + (AREA.w - n * sw) / 2;
    steps.forEach((st, i) => {
      const h = stepH(i, n), k = ease.out(prog(t, tn[i], tn[i] + 0.6)), x = x0 + i * sw, y = SCH.base - h * k, o = fade(t, tn[i] + 0.35), w = sw - 44;
      if (k <= 0) return;
      s += `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(sw)}" height="${r1(h * k)}" fill="${st.hi ? C.amberSoft : C.paper}" stroke="${C.ink}" stroke-width="4" stroke-linejoin="round"/>`;
      let ty = SCH.base - h + 48;
      if (st.tag) { s += txt(x + 22, ty, String(st.tag).toUpperCase(), 24, { weight: 800, fill: C.inkSoft, ls: 2, op: o }); ty += 40; }
      const lab = block(x + 22, ty, st.label, 30, w, { weight: 800, lh: 1.2, op: o });
      s += lab.svg;
      if (st.sub) s += block(x + 22, ty + lab.h + 4, st.sub, 22, w, { weight: 600, fill: C.inkSoft, op: o }).svg;
    });
    return s + `<line x1="${r1(x0 - 40)}" y1="${SCH.base}" x2="${r1(x0 + n * sw + 40)}" y2="${SCH.base}" stroke="${C.ink}" stroke-width="5" stroke-linecap="round" opacity="${op2(fade(t, b.s0))}"/>`;
  }
  if (v === 'pyramida') {
    const lh = PYR.h / n, cx = PYR.x + PYR.wBase / 2, wAt = y => PYR.wTop + (PYR.wBase - PYR.wTop) * ((y - PYR.y) / PYR.h), tw = AREA.x + AREA.w - PYR.tx;
    steps.forEach((st, i) => {
      const y0 = PYR.y + PYR.h - (i + 1) * lh, y1 = y0 + lh, w0 = wAt(y0), w1 = wAt(y1), o = fade(t, tn[i]), dy = rise(t, tn[i], 22), ym = (y0 + y1) / 2;
      s += `<g opacity="${op2(o)}" transform="translate(0 ${r1(dy)})"><path d="M${r1(cx - w0 / 2)} ${r1(y0)}L${r1(cx + w0 / 2)} ${r1(y0)}L${r1(cx + w1 / 2)} ${r1(y1)}L${r1(cx - w1 / 2)} ${r1(y1)}Z" fill="${st.hi ? C.amberSoft : C.paper}" stroke="${C.ink}" stroke-width="4" stroke-linejoin="round"/>`;
      if (st.tag) s += txt(cx, ym + 13, String(st.tag), 36, { weight: 900, anchor: 'middle' });
      s += '</g>';
      const xr = cx + (w0 + w1) / 4 + 8, to = fade(t, tn[i] + 0.45);
      s += rostouci([[xr, ym], [PYR.tx - 22, ym]], ease.inOut(prog(t, tn[i] + 0.2, tn[i] + 0.6)), { w: 3 });
      const hl = blockLines(st.label, 30, tw, 800) * 36, hs = st.sub ? blockLines(st.sub, 22, tw, 600) * 27.5 + 4 : 0, ty = ym - (hl + hs) / 2 + 27;
      s += block(PYR.tx, ty, st.label, 30, tw, { weight: 800, lh: 1.2, op: to }).svg;
      if (st.sub) s += block(PYR.tx, ty + hl + 2, st.sub, 22, tw, { weight: 600, fill: C.inkSoft, op: to }).svg;
    });
    return s;
  }
  // skala: celá škála se ukáže hned (dílek po dílku), ukazatel pak s větou zvýrazněného stupně
  // (`s`, jinak v půli řeči) dojede na něj a ten povyroste
  const sw = skaW(n), x0 = AREA.x + (AREA.w - (n * sw + (n - 1) * SKA.gap)) / 2, ramp = RAMPY[b.ramp] || RAMPY.zemita;
  const hi = steps.findIndex(st => st.hi), cxOf = i => x0 + i * (sw + SKA.gap) + sw / 2;
  const th = hi >= 0 ? (steps[hi].s && b.subs[steps[hi].s - 1] ? b.subs[steps[hi].s - 1].t0 : b.s0 + (b.s1 - b.s0) * 0.5) : 0;
  steps.forEach((st, i) => { tn[i] = b.s0 + 0.1 + i * 0.16; });
  const tg = hi >= 0 ? Math.max(th, tn[n - 1] + 0.3) + 0.15 : 0, kg = hi > 0 ? ease.inOut(prog(t, tg, tg + 1.0)) : hi === 0 ? 1 : 0, big = hi >= 0 ? ease.out(prog(t, tg + (hi > 0 ? 0.85 : 0.1), tg + (hi > 0 ? 1.3 : 0.6))) : 0;
  steps.forEach((st, i) => {
    const col = ramp[n > 1 ? Math.round(i * (ramp.length - 1) / (n - 1)) : 0], o = fade(t, tn[i]), e = i === hi ? 14 * big : 0, x = cxOf(i) - sw / 2;
    const tag = String(st.tag ?? ''), fs = measure(tag, 84, 900) > sw - 50 ? 50 : 84;
    s += `<g opacity="${op2(o)}" transform="translate(0 ${r1(rise(t, tn[i]))})"><rect x="${r1(x - e)}" y="${r1(SKA.y - e)}" width="${r1(sw + 2 * e)}" height="${r1(SKA.h + 2 * e)}" rx="18" fill="${col}" stroke="${C.ink}" stroke-width="${i === hi ? r1(4 + 3 * big) : 4}"/>`;
    s += txt(cxOf(i), SKA.y + SKA.h / 2 + fs * 0.36, tag, fs, { weight: 900, anchor: 'middle', fill: pismoNa(col) });
    const lab = block(cxOf(i), SKA.y + SKA.h + 62, st.label, 27, sw - 16, { weight: 800, anchor: 'middle', lh: 1.2 });
    s += lab.svg;
    if (st.sub) s += block(cxOf(i), SKA.y + SKA.h + 62 + lab.h + 4, st.sub, 22, sw - 16, { weight: 600, fill: C.inkSoft, anchor: 'middle' }).svg;
    s += '</g>';
  });
  if (hi >= 0) {
    const px = cxOf(0) + (cxOf(hi) - cxOf(0)) * kg, py = SKA.y - 22 - 14 * big;
    s += `<path d="M-24 -40 L24 -40 L0 0 Z" fill="${C.ink}" stroke="${C.ink}" stroke-width="4" stroke-linejoin="round" opacity="${op2(fade(t, tn[0] + 0.2))}" transform="translate(${r1(px)} ${r1(py)})"/>`;
  }
  return s;
}

// ── vyjev ──

const VYJ = { x: AREA.x + (AREA.w - SCENE_W) / 2, y: AREA.y + 10, colW: 300, gap: 34, fs: 30, lh: 36, mezera: 14, kresli: 1.2, naStrane: 3, radku: 4 };
/**
 * Rozvržení popisků: sloupec vlevo a vpravo od výjevu. Vodicí linka vede od popisku vodorovně
 * prázdným pruhem nad kresbou nad svou kotvu a tam spadne dolů. Vzdálenější kotva má popisek výš,
 * takže se linky jedné strany nekříží.
 */
function vyjevLayout(b) {
  const anchors = anchorsOf(b.scene) || {};
  const ls = (b.labels || []).map((l, i) => {
    const a = Array.isArray(l.at) ? [l.at[0] * SCENE_W, l.at[1] * SCENE_H] : anchors[l.at];
    return { l, i, a: a || [SCENE_W / 2, SCENE_H / 2], lines: blockLines(l.text || '', VYJ.fs, VYJ.colW, 800) };
  });
  ls.forEach(o => { o.side = o.a[0] < SCENE_W / 2 ? -1 : 1; });
  // nejvýš tři popisky na jedné straně: přebytečný (nejblíž středu) jde na druhou
  for (const side of [-1, 1]) for (;;) {
    const mine = ls.filter(o => o.side === side);
    if (mine.length <= VYJ.naStrane) break;
    mine.sort((p, q) => Math.abs(p.a[0] - SCENE_W / 2) - Math.abs(q.a[0] - SCENE_W / 2) || p.i - q.i)[0].side = -side;
  }
  const radku = { '-1': 0, 1: 0 };
  for (const side of [-1, 1]) {
    const mine = ls.filter(o => o.side === side).sort((p, q) => (side < 0 ? q.a[0] - p.a[0] : p.a[0] - q.a[0]) || p.i - q.i);
    let top = VYJ.y - 6;
    mine.forEach(o => { o.h = o.lines * VYJ.lh; o.top = top; o.row = top + VYJ.lh / 2; top += o.h + VYJ.mezera; radku[side] += o.lines; });
  }
  return { ls, radku };
}
function checkVyjev(b) {
  const out = [];
  if (!SCENES.includes(b.scene)) { out.push(`neznámý výjev „${b.scene}“ (${SCENES.join(', ')})`); return out; }
  const labels = Array.isArray(b.labels) ? b.labels : [], anchors = anchorsOf(b.scene);
  if (labels.length > 5) out.push(`výjev unese nejvýš 5 popisků, má ${labels.length}`);
  labels.forEach((l, i) => {
    const kde = `popisek ${i + 1}`;
    if (!l.text) out.push(`${kde} nemá text`);
    if (Array.isArray(l.at)) { if (l.at.length !== 2 || l.at.some(v => typeof v !== 'number' || v < 0 || v > 1)) out.push(`${kde}: at musí být [x, y] v rozsahu 0 až 1`); }
    else if (!anchors[l.at]) out.push(`${kde}: výjev „${b.scene}“ nemá kotvu „${l.at}“ (${Object.keys(anchors).join(', ')})`);
    else if (labels.findIndex(x => x.at === l.at) !== i) out.push(`${kde}: kotva „${l.at}“ už popisek má`);
    if (l.text && !vejdeSe(l.text, VYJ.fs, VYJ.colW, 800, 3)) out.push(`${kde}: text ${kratce(l.text)} se nevejde na 3 řádky vedle výjevu`);
  });
  if (!out.length) {
    const { radku } = vyjevLayout(b);
    for (const [side, jmeno] of [[-1, 'vlevo'], [1, 'vpravo']]) if (radku[side] > VYJ.radku) out.push(`popisky ${jmeno} od výjevu mají dohromady ${radku[side]} řádků, nejvýš ${VYJ.radku} (jinak by vodicí linky vedly přes kresbu); zkrať je`);
  }
  return out;
}

function drawVyjev(b, t) {
  const t0 = b.t0 + 0.15;
  const s = sceneSvg(b.scene, VYJ.x, VYJ.y, prog(t, t0, t0 + VYJ.kresli));
  const { ls } = vyjevLayout(b), n = ls.length;
  let lines = '', labels = '';
  ls.forEach(o => {
    const ta = Math.max(at(b, o.i, n, o.l), t0 + VYJ.kresli - 0.1), lo = fade(t, ta), k = ease.inOut(prog(t, ta + 0.1, ta + 0.7));
    const tx = o.side < 0 ? VYJ.x - VYJ.gap : VYJ.x + SCENE_W + VYJ.gap, ax = VYJ.x + o.a[0], ay = VYJ.y + o.a[1];
    const ex = o.side < 0 ? tx + 14 : tx - 14;
    labels += block(tx, o.top + VYJ.fs * 0.9, o.l.text, VYJ.fs, VYJ.colW, { weight: 800, anchor: o.side < 0 ? 'end' : 'start', lh: 1.2, op: lo }).svg;
    if (k > 0) {
      const pts = [[ex, o.row], [ax, o.row], [ax, ay - 13]];
      lines += rostouci(pts, k, { w: 9, stroke: C.sand }) + rostouci(pts, k, { w: 3 });
      lines += `<circle cx="${r1(ax)}" cy="${r1(ay)}" r="${r1(10 * ease.outBack(prog(t, ta + 0.6, ta + 0.9)))}" fill="${C.amber}" stroke="${C.ink}" stroke-width="3" opacity="${op2(prog(t, ta + 0.6, ta + 0.7))}"/>`;
    }
  });
  return s + lines + labels;
}

/** Prvky, které smějí nést `s` (pořadí věty titulků), u nových typů. */
const prvkyS = b => [...(b.nodes || []), ...(b.edges || []), ...(b.stops || []), ...(b.steps || []), ...(b.labels || [])];
const NOVE = { organigram: checkOrganigram, cesta: checkCesta, stupne: checkStupne, vyjev: checkVyjev };

const DRAW = { cislo: drawCislo, sloupce: drawSloupce, rozpad: drawRozpad, tok: drawTok, osa: drawOsa, vypocet: drawVypocet, karty: drawKarty, tabulka: drawTabulka, dokument: drawDokument, organigram: drawOrganigram, cesta: drawCesta, stupne: drawStupne, vyjev: drawVyjev };

function caption(b, t) {
  const sub = b.subs.find(x => t >= x.t0 && t < x.t1);
  if (!sub) return '';
  const op = Math.min(fade(t, sub.t0, 0.15), 1 - prog(t, sub.t1 - 0.12, sub.t1));
  const size = blockLines(sub.text, 40, W - 2 * MX - 80, 700) > 2 ? 34 : 40;
  const n = blockLines(sub.text, size, W - 2 * MX - 80, 700);
  return `<rect x="${MX}" y="${CAP.y}" width="${W - 2 * MX}" height="${CAP.h}" rx="18" fill="${C.ink}" opacity="${r1(op * 0.92 * 100) / 100}"/>`
    + block(W / 2, CAP.y + CAP.h / 2 + size * 0.36 - (Math.min(n, 3) - 1) * size * 0.61, sub.text, size, W - 2 * MX - 80, { weight: 700, fill: C.paper, anchor: 'middle', op, lh: 1.22, maxLines: 3 }).svg;
}

export function frameSvg(tl, t) {
  const b = tl.beats.find(x => t >= x.t0 && t < x.t1) || tl.beats[tl.beats.length - 1];
  const inOp = fade(t, b.t0, 0.3) * (1 - prog(t, b.t1 - 0.2, b.t1) * (b === tl.beats[tl.beats.length - 1] ? 0 : 1));
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${C.sand}"/>`;
  // záhlaví: kurz, modul a lekce; vpravo značka webu
  s += txt(MX, 78, (tl.script.kicker || 'KURZ').toUpperCase(), 24, { weight: 800, fill: C.inkSoft, ls: 3 });
  s += txt(W - MX, 78, 'skorezdravotnictvi.cz/kurz', 24, { weight: 700, fill: C.inkSoft, anchor: 'end' });
  s += `<line x1="${MX}" y1="100" x2="${W - MX}" y2="100" stroke="${C.ink}" stroke-width="3"/>`;
  s += `<g opacity="${r1(inOp * 100) / 100}">`;
  if (b.type === 'outro') s += drawOutro(tl, b, t);
  else {
    if (b.title) s += block(MX, 172, b.title, blockLines(b.title, 50, W - 2 * MX, 800) > 1 ? 40 : 50, W - 2 * MX, { weight: 800, maxLines: 2, lh: 1.15 }).svg;
    s += DRAW[b.type](b, t);
    if (b.source) s += txt(MX, H - 34, `Zdroj: ${b.source}`, 22, { weight: 600, fill: C.inkSoft, op: fade(t, b.s0 + 0.5) });
    s += caption(b, t);
  }
  s += '</g>';
  // průběh videa
  s += `<rect x="0" y="${H - 8}" width="${r1(W * clamp(t / tl.duration))}" height="8" fill="${C.ink}"/>`;
  return s + '</svg>';
}

// ───────────────────────────── zvuk ─────────────────────────────

export function audioTrack(tl) {
  const buf = track(tl.duration + 0.3);
  const bed = tl.script.music ? loadClip(tl.script.music) : null;
  if (bed?.pcm) mixMusic(buf, tl.duration, bed, tl.script.music_gain ?? 0.1);
  tl.beats.forEach(b => { if (b.v) duck(buf, b.voiceAt + b.v.start, b.voiceAt + b.v.end, 0.3); });
  tl.beats.forEach((b, i) => {
    if (b.v) mixVoice(buf, b.voiceAt, b.v);
  });
  return buf;
}

// ───────────────────────────── validace ─────────────────────────────

const NUM = /\d+(?:[ \u00a0]\d{3})*(?:,\d+)?/g;
const normNum = s => s.replace(/[\s\u00a0]/g, '');
let kurzText = null;
function kurz() {
  if (kurzText != null) return kurzText;
  const out = [];
  const walk = o => { if (typeof o === 'string') out.push(o); else if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') Object.values(o).forEach(walk); };
  walk(JSON.parse(readFileSync(resolve(ROOT, 'data', 'kurz.json'), 'utf8')));
  // Značky odkazů na lekce {{modul#lekce|text}} se před porovnáním citací mění na svůj viditelný text
  // (stejně jako bezZnacek v src/kurz-engine.js).
  kurzText = out.join('\n').replace(/\{\{[a-z0-9-]+(?:#\d+)?\|([^{}|]+)\}\}/g, '$1');
  return kurzText;
}

function texts(o, skip = new Set(['voice', 'type', 'spoken', 'tts', 'id', 'from', 'to', 'source', 'doc', 'part', 'parent', 'scene', 'icon', 'variant', 'ramp', 'at'])) {
  const out = [];
  const walk = (v, k) => {
    if (skip.has(k)) return;
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(x => walk(x, k));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([kk, vv]) => walk(vv, kk));
  };
  walk(o, '');
  return out;
}

// Už namluvená videa smějí citovat znění, které se v kurzu mezitím opravilo, ale jen když je u téhož videa
// vedené v evidenci kurz/puvodni-citace.json (seznam videí k přetočení).
let _puvodni = null;
function puvodniCitace() {
  if (!_puvodni) _puvodni = new Set(JSON.parse(readFileSync(resolve(ROOT, 'social', 'reels', 'kurz', 'puvodni-citace.json'), 'utf8')).citace.map(c => `${c.slug}\n${c.quote}`));
  return _puvodni;
}

export function validate(script) {
  const errors = [], warnings = [], err = m => errors.push(m), warn = m => warnings.push(m);
  if (!/^[a-z0-9-]+$/.test(script.slug || '')) err('slug chybí nebo má neplatné znaky');
  if (script.format !== 'landscape') err('styl vyklad je jen na šířku (`"format": "landscape"`)');
  const beats = Array.isArray(script.beats) ? script.beats : [];
  const facts = Array.isArray(script.facts) ? script.facts : [];
  if (!beats.length) err('scénář nemá žádné beaty');
  if (!facts.length) err('chybí `facts` (doslovné citace z data/kurz.json)');
  const text = kurz();
  facts.forEach((f, i) => { if (!f.quote || !(text.includes(f.quote) || puvodniCitace().has(`${script.slug}\n${f.quote}`))) err(`fakt ${i + 1}: citace není doslova v data/kurz.json: „${String(f.quote).slice(0, 60)}…“`); });
  const allowed = new Set(facts.flatMap(f => (f.quote.match(NUM) || []).map(normNum)));
  let total = 0;
  beats.forEach((b, i) => {
    const where = `beat ${i + 1} (${b.type})`;
    if (!TYPES.includes(b.type)) { err(`${where}: neznámý typ (${TYPES.join(', ')})`); return; }
    if (!(b.dur > 0)) err(`${where}: chybí dur`);
    total += b.dur || 0;
    if (b.type === 'outro') { if (!b.punch) err(`${where}: chybí punch (pointa)`); }
    else {
      if (!b.line) err(`${where}: chybí line (titulky = komentář)`);
      if (!b.title) warn(`${where}: scéna nemá title`);
      const need = { cislo: 'value', sloupce: 'bars', rozpad: 'parts', tok: 'nodes', osa: 'points', vypocet: 'lines', karty: 'cards', tabulka: 'rows', dokument: 'doc', organigram: 'nodes', cesta: 'stops', stupne: 'steps', vyjev: 'scene' }[b.type];
      if (!b[need]) err(`${where}: chybí ${need}`);
      if (b.type === 'rozpad') {
        if (!b.total) err(`${where}: chybí total`);
        else if (b.parts.reduce((a, p) => a + num(p.value), 0) > num(b.total.value) * 1.001) err(`${where}: části dávají víc než celek`);
      }
      if (b.type === 'sloupce' && b.bars?.some(x => x.inner && num(x.inner.value) > num(x.value))) err(`${where}: vnitřní část sloupce je větší než sloupec`);
      // číslo, které řídí geometrii grafu, musí být totéž číslo jako jeho popisek (ten hlídají citace)
      const geom = b.type === 'sloupce' ? (b.bars || []).flatMap(x => [x, x.inner].filter(Boolean))
        : b.type === 'rozpad' ? [b.total, ...(b.parts || [])].filter(Boolean) : [];
      for (const g of geom) {
        const shown = String(g.text ?? '').match(NUM)?.[0];
        if (!shown) err(`${where}: „${g.label}“ nemá v \`text\` číslo, které graf kreslí`);
        else if (Math.abs(num(normNum(shown)) - num(g.value)) > 1e-9) err(`${where}: „${g.label}“ kreslí ${g.value}, ale popisek říká ${shown}`);
      }
      // nové typy: limity počtu, neznámý výjev / ikona / kotva, texty, které by se ořízly nebo překryly
      if (NOVE[b.type] && b[need]) {
        NOVE[b.type](b).forEach(m => err(`${where}: ${m}`));
        const vet = sentences(b.line || '').length;
        prvkyS(b).forEach(p => { if (p && p.s != null && !(Number.isInteger(p.s) && p.s >= 1 && p.s <= vet)) err(`${where}: „s“: ${p.s} neodpovídá žádné větě titulků (vět je ${vet})`); });
      }
      if (b.type === 'karty') (b.cards || []).forEach(c => { if (c.icon && !ICONS.includes(c.icon)) err(`${where}: neznámá ikona „${c.icon}“ (${ICONS.join(', ')})`); });
      if (b.type === 'tok') (b.edges || []).forEach(e => { if (!b.nodes?.some(n => n.id === e.from) || !b.nodes?.some(n => n.id === e.to)) err(`${where}: hrana ${e.from}→${e.to} míří na neznámý uzel`); });
    }
    if (b.voice) {
      const v = loadVoice(b.voice, script.voice_tempo || 1);
      if (!v) err(`${where}: hlasový soubor ${b.voice} neexistuje`);
      else if (LEAD + (v.end - v.start) + 0.3 > b.dur) err(`${where}: hlas běží ${(LEAD + v.end - v.start).toFixed(2)} s, beat má ${b.dur} s`);
      if (!b.spoken) warn(`${where}: chybí spoken (text poslaný do hlasu)`);
    }
    for (const s of texts(b)) for (const m of s.match(NUM) || []) {
      const n = normNum(m);
      if (n.length < 2 || allowed.has(n)) continue;
      // číslo paragrafu, pořadí kroku a letopočet v citaci chytí `allowed`; zbytek je chyba
      err(`${where}: číslo „${m}“ není v žádné citaci z \`facts\` („${s.slice(0, 50)}“)`);
    }
  });
  if (beats.length && beats[beats.length - 1].type !== 'outro') err('poslední beat musí být outro');
  if (total > 110) err(`délka ${total.toFixed(1)} s > 110 s`);
  // Tichý ořez textu: tabulka kreslí nejvýš 2 řádky v buňce, titulek 3 řádky, nadpis scény 2 řádky.
  // (Texty typů organigram, cesta, stupne a vyjev hlídají jejich funkce check* výš, nad stejným rozvržením, jaké se kreslí.)
  (script.beats || []).forEach((b, i) => {
    const kde = `beat ${i + 1} (${b.type})`;
    if (b.type === 'tabulka' && Array.isArray(b.rows) && b.rows.length) {
      const cols = (b.head || b.rows[0]).length, first = cols > 2 ? 0.34 : 0.4;
      const cw = k => AREA.w * (k === 0 ? first : (1 - first) / (cols - 1));
      b.rows.forEach((r, j) => (r || []).forEach((c, k) => {
        if (blockLines(String(c ?? ''), k === 0 ? 34 : 36, cw(k) - 40, k === 0 ? 700 : 800) > 2) err(`${kde}: buňka [${j + 1},${k + 1}] se nevejde na 2 řádky a ořízla by se („${String(c).slice(0, 40)}…“)`);
      }));
    }
    if (b.line) sentences(b.line).forEach(v => { if (blockLines(v, 34, W - 2 * MX - 80, 700) > 3) err(`${kde}: věta titulků se nevejde na 3 řádky („${v.slice(0, 40)}…“)`); });
    if (b.title && blockLines(b.title, 40, W - 2 * MX, 800) > 2) err(`${kde}: nadpis se nevejde na 2 řádky`);
  });
  if (!script.source_line) err('chybí source_line');
  if (beats.some(b => b.voice) && !script.voice_credit) err('beat s hlasem vyžaduje voice_credit');
  return { errors, warnings, duration: total };
}
