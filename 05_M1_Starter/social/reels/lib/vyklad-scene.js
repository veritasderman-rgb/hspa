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

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const W = 1920, H = 1080;
export const TYPES = ['cislo', 'sloupce', 'rozpad', 'tok', 'osa', 'vypocet', 'karty', 'tabulka', 'dokument', 'outro'];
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
    if (c.title) { const bl = block(x + 32, cy, c.title, 26, cw - 64, { weight: 700, fill: C.inkSoft }); s += bl.svg; cy += bl.h + 26; }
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

const DRAW = { cislo: drawCislo, sloupce: drawSloupce, rozpad: drawRozpad, tok: drawTok, osa: drawOsa, vypocet: drawVypocet, karty: drawKarty, tabulka: drawTabulka, dokument: drawDokument };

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
  kurzText = out.join('\n');
  return kurzText;
}

function texts(o, skip = new Set(['voice', 'type', 'spoken', 'tts', 'id', 'from', 'to', 'source', 'doc', 'part'])) {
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

export function validate(script) {
  const errors = [], warnings = [], err = m => errors.push(m), warn = m => warnings.push(m);
  if (!/^[a-z0-9-]+$/.test(script.slug || '')) err('slug chybí nebo má neplatné znaky');
  if (script.format !== 'landscape') err('styl vyklad je jen na šířku (`"format": "landscape"`)');
  const beats = Array.isArray(script.beats) ? script.beats : [];
  const facts = Array.isArray(script.facts) ? script.facts : [];
  if (!beats.length) err('scénář nemá žádné beaty');
  if (!facts.length) err('chybí `facts` (doslovné citace z data/kurz.json)');
  const text = kurz();
  facts.forEach((f, i) => { if (!f.quote || !text.includes(f.quote)) err(`fakt ${i + 1}: citace není doslova v data/kurz.json: „${String(f.quote).slice(0, 60)}…“`); });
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
      const need = { cislo: 'value', sloupce: 'bars', rozpad: 'parts', tok: 'nodes', osa: 'points', vypocet: 'lines', karty: 'cards', tabulka: 'rows', dokument: 'doc' }[b.type];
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
