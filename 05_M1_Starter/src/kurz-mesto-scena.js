// Scéna klikacího města (three.js). Načítá se líně z src/kurz-mesto.js, až když je město vidět.
// Nízkopolygonové diorama na otočné desce: ploché stínování, barvy z tokenů webu (světlý
// i tmavý režim), inkoustové hrany, červená jen pro vybranou budovu. Popisky jsou HTML nad plátnem.

import * as THREE from './vendor/three.module.min.js';
import { barvaZTextu, smichej, rozmistiStitky } from './kurz-mesto.js';

const PUL = 5.8;            // polovina hrany desky
const POLOMER = PUL * Math.SQRT2;
const VYCHOZI_OTOCENI = -0.52;
const VYCHOZI_NAKLON = 0.56;
const NAKLON_MIN = 0.4;
const NAKLON_MAX = 1.0;

// ---------- barvy ----------

function nactiBarvy(el) {
  const cs = getComputedStyle(el);
  const cti = (jmeno, nahrada) => barvaZTextu(cs.getPropertyValue(jmeno)) || barvaZTextu(nahrada);
  const paper = cti('--paper', '#fbf8f1').slice(0, 3);
  const paper2 = cti('--paper2', '#f3eee2').slice(0, 3);
  const ink = cti('--ink', '#1f1a14').slice(0, 3);
  const red = cti('--red', '#b8361e').slice(0, 3);
  const good = cti('--good', '#2f6b1f').slice(0, 3);
  const tmavy = (paper[0] + paper[1] + paper[2]) < (ink[0] + ink[1] + ink[2]);
  return {
    tmavy,
    zed: tmavy ? smichej(paper, ink, 0.42) : paper,
    zed2: smichej(paper, ink, tmavy ? 0.54 : 0.13),
    strecha: smichej(paper, ink, tmavy ? 0.2 : 0.52),
    tmava: smichej(paper, ink, tmavy ? 0.85 : 0.74),
    svetla: tmavy ? smichej(paper, ink, 0.8) : paper,
    plot: smichej(paper2, ink, tmavy ? 0.16 : 0.07),
    cesta: smichej(paper2, ink, tmavy ? 0.3 : 0.3),
    trava: smichej(paper2, good, tmavy ? 0.2 : 0.14),
    zelen: smichej(smichej(good, paper, tmavy ? 0.25 : 0.42), ink, 0.06),
    zelen2: smichej(good, paper2, tmavy ? 0.7 : 0.72),
    voda: smichej(smichej(paper2, ink, 0.34), good, 0.12),
    kmen: smichej(paper, ink, tmavy ? 0.3 : 0.6),
    bok: smichej(paper2, ink, tmavy ? 0.1 : 0.2),
    hrana: ink,
    akcent: red,
  };
}

const naBarvu = (c, cil = new THREE.Color()) => cil.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

// ---------- stavebnice ----------

/** Sbírá díly budovy; sestav() je sloučí do jedné sítě na materiál a jedné sady hran. */
class Stavba {
  constructor() { this.dily = []; }

  pridej(geom, mat, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, hrany = true, prah = 30 } = {}) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    );
    geom.applyMatrix4(m);
    this.dily.push({ geom, mat, hrany, prah });
    return this;
  }

  /** Kvádr; x, z je střed půdorysu, y spodní hrana. */
  kvadr(w, h, d, x, y, z, mat, o = {}) {
    return this.pridej(new THREE.BoxGeometry(w, h, d), mat, { ...o, x, y: y + h / 2, z });
  }

  /** Válec nebo komolý kužel; y je spodní hrana. */
  valec(rHore, rDole, h, x, y, z, mat, o = {}) {
    return this.pridej(new THREE.CylinderGeometry(rHore, rDole, h, o.seg || 8), mat, { prah: 50, ...o, x, y: y + h / 2, z });
  }

  /** Mnohostěn (koruna stromu, kouř, jablko). */
  koule(r, x, y, z, mat, o = {}) {
    return this.pridej(new THREE.IcosahedronGeometry(r, 0), mat, { prah: 50, ...o, x, y, z });
  }

  /** Sedlová střecha: rozpon w, výška h, délka d; štít míří k ±z (hreben: 'x' ho otočí k ±x). */
  sedlo(w, h, d, x, y, z, mat, o = {}) {
    const t = new THREE.Shape();
    t.moveTo(-w / 2, 0); t.lineTo(w / 2, 0); t.lineTo(0, h); t.closePath();
    const g = new THREE.ExtrudeGeometry(t, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    return this.pridej(g, mat, { ...o, x, y, z, ry: o.hreben === 'x' ? Math.PI / 2 : (o.ry || 0) });
  }

  /** Pultová (pilová) střecha: svislá stěna vlevo, sklon doprava. */
  pult(w, h, d, x, y, z, mat, o = {}) {
    const t = new THREE.Shape();
    t.moveTo(-w / 2, 0); t.lineTo(w / 2, 0); t.lineTo(-w / 2, h); t.closePath();
    const g = new THREE.ExtrudeGeometry(t, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    return this.pridej(g, mat, { ...o, x, y, z });
  }

  /** Okna po obvodu kvádru (bx, by, bz, w, h, d jako u kvadr). strany: p = vpředu (+z), z, l, r. */
  okna(bx, by, bz, w, h, d, { pater = 1, sloupcu = 3, strany = 'pzlr', ow = 0.16, oh = 0.2, odDola = 0.22, roztec = 0.42, okraj = 0.2, vynech = null, mat = 'tmava' } = {}) {
    const T = 0.03;
    for (const s of strany) {
      const podel = s === 'p' || s === 'z' ? w : d;
      const n = s === 'p' || s === 'z' ? sloupcu : Math.max(1, Math.round(sloupcu * d / w));
      for (let r = 0; r < pater; r++) {
        for (let c = 0; c < n; c++) {
          if (vynech && vynech(s, r, c, n)) continue;
          const u = n === 1 ? 0 : -podel / 2 + okraj + c * (podel - 2 * okraj) / (n - 1);
          const y = by + odDola + r * roztec;
          if (y + oh > by + h - 0.04) continue;
          if (s === 'p') this.kvadr(ow, oh, T, bx + u, y, bz + d / 2 + 0.004, mat, { hrany: false });
          else if (s === 'z') this.kvadr(ow, oh, T, bx + u, y, bz - d / 2 - 0.004, mat, { hrany: false });
          else if (s === 'l') this.kvadr(T, oh, ow, bx - w / 2 - 0.004, y, bz + u, mat, { hrany: false });
          else this.kvadr(T, oh, ow, bx + w / 2 + 0.004, y, bz + u, mat, { hrany: false });
        }
      }
    }
    return this;
  }

  strom(x, z, druh = 0, m = 1) {
    this.valec(0.05 * m, 0.07 * m, 0.3 * m, x, 0, z, 'kmen', { seg: 5, hrany: false });
    if (druh === 0) {
      this.valec(0, 0.3 * m, 0.55 * m, x, 0.26 * m, z, 'zelen', { seg: 7 });
      this.valec(0, 0.22 * m, 0.45 * m, x, 0.58 * m, z, 'zelen', { seg: 7 });
    } else {
      this.koule(0.34 * m, x, 0.58 * m, z, 'zelen', { ry: x * 3 + z });
      this.koule(0.22 * m, x + 0.16 * m, 0.84 * m, z + 0.06 * m, 'zelen', { ry: z * 2 });
    }
    return this;
  }

  sestav(materialy, matHran) {
    const skupina = new THREE.Group();
    const podle = new Map();
    const cary = [];
    for (const d of this.dily) {
      const g = d.geom.index ? d.geom.toNonIndexed() : d.geom;
      if (!podle.has(d.mat)) podle.set(d.mat, []);
      podle.get(d.mat).push(g.getAttribute('position').array);
      if (d.hrany) {
        const e = new THREE.EdgesGeometry(d.geom, d.prah);
        cary.push(e.getAttribute('position').array);
        e.dispose();
      }
      if (g !== d.geom) g.dispose();
      d.geom.dispose();
    }
    const spoj = (pole) => {
      const delka = pole.reduce((s, a) => s + a.length, 0);
      const vse = new Float32Array(delka);
      let o = 0;
      for (const a of pole) { vse.set(a, o); o += a.length; }
      return vse;
    };
    for (const [mat, pole] of podle) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(spoj(pole), 3));
      g.computeVertexNormals();
      const sit = new THREE.Mesh(g, materialy[mat] || materialy.zed);
      sit.castShadow = true;
      sit.receiveShadow = true;
      skupina.add(sit);
    }
    if (cary.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(spoj(cary), 3));
      const l = new THREE.LineSegments(g, matHran);
      l.userData.hrany = true;
      skupina.add(l);
    }
    this.dily = [];
    return skupina;
  }
}

// ---------- budovy (půdorys asi 2,3 × 2,6, průčelí k +z) ----------

const BUDOVY = {
  skola(s) {
    // hlavní budova se dvěma patry, věžička se zvonem, přízemní jídelna, hřiště
    s.kvadr(2.0, 1.05, 0.8, 0, 0, -0.75, 'zed');
    s.kvadr(2.1, 0.07, 0.9, 0, 1.05, -0.75, 'strecha');
    s.okna(0, 0, -0.75, 2.0, 1.05, 0.8, { pater: 2, sloupcu: 6, strany: 'pz', vynech: (st, r, c) => st === 'p' && r === 0 && (c === 2 || c === 3) });
    s.okna(0, 0, -0.75, 2.0, 1.05, 0.8, { pater: 2, sloupcu: 5, strany: 'lr' });
    s.kvadr(0.5, 0.62, 0.16, 0, 0, -0.3, 'zed2');
    s.kvadr(0.24, 0.4, 0.03, 0, 0, -0.21, 'tmava', { hrany: false });
    s.sedlo(0.6, 0.2, 0.2, 0, 0.62, -0.3, 'strecha');
    s.kvadr(0.34, 0.4, 0.34, 0, 1.12, -0.75, 'zed2');
    s.valec(0, 0.32, 0.36, 0, 1.52, -0.75, 'strecha', { seg: 4, ry: Math.PI / 4, prah: 20 });
    s.kvadr(0.12, 0.14, 0.03, 0, 1.24, -0.57, 'tmava', { hrany: false });
    // jídelna: nižší křídlo s velkými okny a komínem kuchyně
    s.kvadr(0.95, 0.55, 1.0, -0.6, 0, 0.3, 'zed2');
    s.kvadr(1.03, 0.06, 1.08, -0.6, 0.55, 0.3, 'strecha');
    s.okna(-0.6, 0, 0.3, 0.95, 0.55, 1.0, { sloupcu: 3, strany: 'pr', ow: 0.2, oh: 0.24, odDola: 0.18 });
    s.valec(0.07, 0.07, 0.34, -0.85, 0.61, 0.05, 'tmava', { seg: 6 });
    s.kvadr(0.3, 0.1, 0.3, -0.4, 0.61, 0.55, 'zed');
    // hřiště s košem a vlajka
    s.kvadr(0.95, 0.02, 1.05, 0.58, 0, 0.42, 'cesta');
    s.kvadr(0.75, 0.005, 0.02, 0.58, 0.022, 0.42, 'svetla', { hrany: false });
    s.valec(0.16, 0.16, 0.005, 0.58, 0.022, 0.42, 'svetla', { seg: 10, hrany: false });
    s.valec(0.02, 0.02, 0.55, 1.0, 0, 0.42, 'tmava', { seg: 4, hrany: false });
    s.kvadr(0.03, 0.2, 0.28, 0.97, 0.5, 0.42, 'zed');
    s.valec(0.015, 0.015, 1.0, 0.42, 0, -0.2, 'tmava', { seg: 4, hrany: false });
    s.kvadr(0.26, 0.15, 0.015, 0.56, 0.82, -0.2, 'strecha');
  },

  tovarna(s) {
    s.kvadr(1.8, 0.8, 1.5, -0.2, 0, -0.35, 'zed2');
    for (let i = 0; i < 3; i++) s.pult(0.6, 0.34, 1.5, -0.8 + i * 0.6, 0.8, -0.35, 'strecha');
    s.okna(-0.2, 0, -0.35, 1.8, 0.8, 1.5, { sloupcu: 5, strany: 'pz', ow: 0.2, oh: 0.16, odDola: 0.5, vynech: (st, r, c) => st === 'p' && c > 2 });
    s.kvadr(0.5, 0.46, 0.03, 0.3, 0, 0.405, 'tmava', { hrany: false });
    s.kvadr(0.62, 0.05, 0.2, 0.3, 0.48, 0.48, 'strecha');
    // komín s kouřem
    s.valec(0.12, 0.19, 2.5, 0.98, 0, -0.75, 'zed', { seg: 8 });
    s.valec(0.14, 0.14, 0.14, 0.98, 2.5, -0.75, 'tmava', { seg: 8 });
    s.koule(0.17, 1.05, 2.86, -0.72, 'svetla', { hrany: false });
    s.koule(0.24, 1.2, 3.14, -0.66, 'svetla', { hrany: false, ry: 1 });
    s.koule(0.3, 1.42, 3.5, -0.58, 'svetla', { hrany: false, ry: 2 });
    // silo, bedny, vrátnice
    s.valec(0.26, 0.26, 0.95, -0.82, 0, 0.82, 'zed', { seg: 8 });
    s.valec(0, 0.28, 0.16, -0.82, 0.95, 0.82, 'strecha', { seg: 8 });
    s.kvadr(0.26, 0.22, 0.26, 0.1, 0, 0.85, 'strecha');
    s.kvadr(0.22, 0.2, 0.22, 0.38, 0, 0.9, 'zed');
    s.kvadr(0.2, 0.18, 0.2, 0.16, 0.22, 0.86, 'zed', { ry: 0.4 });
    s.kvadr(0.34, 0.36, 0.34, 0.9, 0, 0.95, 'zed');
    s.kvadr(0.42, 0.05, 0.42, 0.9, 0.36, 0.95, 'strecha');
  },

  ordinace(s) {
    s.kvadr(1.5, 0.85, 1.15, 0, 0, -0.45, 'zed');
    s.kvadr(1.6, 0.07, 1.25, 0, 0.85, -0.45, 'strecha');
    s.okna(0, 0, -0.45, 1.5, 0.85, 1.15, { sloupcu: 4, strany: 'pzlr', oh: 0.26, odDola: 0.3, vynech: (st, r, c) => st === 'p' && (c === 1 || c === 2) });
    s.kvadr(0.3, 0.5, 0.03, 0, 0, 0.14, 'tmava', { hrany: false });
    s.kvadr(0.7, 0.05, 0.42, 0, 0.56, 0.33, 'strecha');
    s.valec(0.02, 0.02, 0.56, -0.3, 0, 0.5, 'tmava', { seg: 4, hrany: false });
    s.valec(0.02, 0.02, 0.56, 0.3, 0, 0.5, 'tmava', { seg: 4, hrany: false });
    // kříž na střeše
    s.kvadr(0.16, 0.56, 0.1, 0, 1.02, -0.45, 'tmava');
    s.kvadr(0.56, 0.16, 0.1, 0, 1.22, -0.45, 'tmava');
    s.kvadr(0.3, 0.1, 0.2, 0, 0.92, -0.45, 'zed2');
    // lavička a keře
    s.kvadr(0.5, 0.04, 0.14, 0.72, 0.14, 0.7, 'kmen');
    s.kvadr(0.04, 0.14, 0.12, 0.52, 0, 0.7, 'tmava', { hrany: false });
    s.kvadr(0.04, 0.14, 0.12, 0.92, 0, 0.7, 'tmava', { hrany: false });
    s.koule(0.2, -0.75, 0.14, 0.62, 'zelen');
    s.koule(0.15, -0.5, 0.1, 0.76, 'zelen', { ry: 1 });
  },

  'detska-ordinace'(s) {
    s.kvadr(1.4, 0.7, 1.1, 0, 0, -0.5, 'zed');
    s.sedlo(1.25, 0.5, 1.55, 0, 0.7, -0.5, 'strecha', { hreben: 'x' });
    s.okna(0, 0, -0.5, 1.4, 0.7, 1.1, { sloupcu: 4, strany: 'pz', oh: 0.22, odDola: 0.26, vynech: (st, r, c) => st === 'p' && c === 1 });
    s.kvadr(0.26, 0.46, 0.03, -0.24, 0, 0.06, 'tmava', { hrany: false });
    s.kvadr(0.42, 0.04, 0.2, -0.24, 0.5, 0.14, 'strecha');
    // kříž ve štítu nad vchodem
    s.kvadr(0.4, 0.4, 0.06, 0.38, 0.72, 0.07, 'zed2');
    s.kvadr(0.08, 0.28, 0.03, 0.38, 0.78, 0.11, 'tmava', { hrany: false });
    s.kvadr(0.28, 0.08, 0.03, 0.38, 0.88, 0.11, 'tmava', { hrany: false });
    // houpačka
    for (const dx of [-0.26, 0.26]) {
      s.kvadr(0.03, 0.62, 0.03, 0.6 + dx, 0, 0.56, 'tmava', { rx: 0.22, hrany: false });
      s.kvadr(0.03, 0.62, 0.03, 0.6 + dx, 0, 0.86, 'tmava', { rx: -0.22, hrany: false });
    }
    s.kvadr(0.6, 0.035, 0.035, 0.6, 0.58, 0.71, 'tmava', { hrany: false });
    for (const dx of [-0.12, 0.12]) {
      s.kvadr(0.012, 0.36, 0.012, 0.6 + dx, 0.22, 0.71, 'kmen', { hrany: false });
    }
    s.kvadr(0.2, 0.03, 0.1, 0.6, 0.2, 0.71, 'zed2');
    // kočárek
    s.kvadr(0.24, 0.13, 0.16, -0.62, 0.1, 0.62, 'zed2');
    s.kvadr(0.1, 0.12, 0.16, -0.69, 0.23, 0.62, 'strecha');
    s.kvadr(0.02, 0.2, 0.02, -0.46, 0.18, 0.62, 'tmava', { rz: -0.5, hrany: false });
    for (const [dx, dz] of [[-0.09, 0.08], [0.09, 0.08], [-0.09, -0.08], [0.09, -0.08]]) {
      s.valec(0.05, 0.05, 0.02, -0.62 + dx, 0.03, 0.62 + dz, 'tmava', { seg: 6, rx: Math.PI / 2, hrany: false });
    }
    // pískoviště s míčem
    s.kvadr(0.5, 0.05, 0.4, -0.1, 0, 0.82, 'zed2');
    s.koule(0.08, 0.05, 0.13, 0.84, 'strecha', { hrany: false });
  },

  hygiena(s) {
    // úřad: sokl, schody, sloupový portikus se štítem, vlajka
    s.kvadr(2.05, 0.12, 1.3, 0, 0, -0.5, 'zed2');
    s.kvadr(1.9, 1.05, 1.1, 0, 0.12, -0.55, 'zed');
    s.kvadr(2.0, 0.08, 1.2, 0, 1.17, -0.55, 'zed2');
    s.kvadr(1.7, 0.1, 0.95, 0, 1.25, -0.55, 'strecha');
    s.okna(0, 0.12, -0.55, 1.9, 1.05, 1.1, { pater: 2, sloupcu: 6, strany: 'pz', ow: 0.13, oh: 0.24, odDola: 0.16, roztec: 0.44, vynech: (st, r, c) => st === 'p' && c > 0 && c < 5 });
    s.okna(0, 0.12, -0.55, 1.9, 1.05, 1.1, { pater: 2, sloupcu: 5, strany: 'lr', ow: 0.13, oh: 0.24, odDola: 0.16, roztec: 0.44 });
    for (let i = 0; i < 3; i++) s.kvadr(1.35 - i * 0.08, 0.04, 0.5 - i * 0.12, 0, i * 0.04, 0.24 - i * 0.06, 'zed2');
    for (const x of [-0.54, -0.18, 0.18, 0.54]) s.valec(0.055, 0.065, 0.78, x, 0.12, 0.26, 'zed', { seg: 7 });
    s.kvadr(1.3, 0.08, 0.42, 0, 0.9, 0.2, 'zed2');
    s.sedlo(1.36, 0.3, 0.42, 0, 0.98, 0.2, 'zed');
    s.kvadr(0.26, 0.46, 0.03, 0, 0.12, 0.01, 'tmava', { hrany: false });
    s.valec(0.015, 0.015, 0.7, 0, 1.35, -0.55, 'tmava', { seg: 4, hrany: false });
    s.kvadr(0.3, 0.17, 0.015, 0.16, 1.86, -0.55, 'strecha');
    // úřední deska a auto hygieny
    s.kvadr(0.34, 0.26, 0.04, -0.82, 0.16, 0.72, 'zed');
    s.kvadr(0.03, 0.2, 0.03, -0.82, 0, 0.72, 'tmava', { hrany: false });
    s.kvadr(0.46, 0.13, 0.22, 0.72, 0.05, 0.86, 'zed');
    s.kvadr(0.26, 0.11, 0.2, 0.69, 0.18, 0.86, 'zed2');
    for (const dx of [-0.14, 0.14]) for (const dz of [-0.11, 0.11]) s.valec(0.05, 0.05, 0.03, 0.72 + dx, 0, 0.86 + dz, 'tmava', { seg: 6, rx: Math.PI / 2, hrany: false });
  },

  laborator(s) {
    s.kvadr(1.7, 1.2, 1.15, 0, 0, -0.45, 'zed');
    for (let p = 0; p < 3; p++) {
      const y = 0.2 + p * 0.36;
      s.kvadr(1.5, 0.15, 0.03, 0, y, 0.13, 'tmava', { hrany: false });
      s.kvadr(1.5, 0.15, 0.03, 0, y, -1.03, 'tmava', { hrany: false });
      s.kvadr(0.03, 0.15, 0.95, -0.855, y, -0.45, 'tmava', { hrany: false });
      s.kvadr(0.03, 0.15, 0.95, 0.855, y, -0.45, 'tmava', { hrany: false });
    }
    s.kvadr(1.8, 0.06, 1.25, 0, 1.2, -0.45, 'strecha');
    // baňka na střeše
    s.valec(0.09, 0.34, 0.46, -0.38, 1.26, -0.45, 'zed2', { seg: 8, prah: 28 });
    s.valec(0.085, 0.085, 0.26, -0.38, 1.72, -0.45, 'zed2', { seg: 8 });
    s.valec(0.12, 0.12, 0.04, -0.38, 1.98, -0.45, 'tmava', { seg: 8 });
    s.valec(0.2, 0.3, 0.14, -0.38, 1.27, -0.45, 'tmava', { seg: 8, hrany: false });
    // vzduchotechnika
    s.kvadr(0.42, 0.2, 0.36, 0.42, 1.26, -0.6, 'zed2');
    s.valec(0.07, 0.07, 0.3, 0.6, 1.26, -0.2, 'tmava', { seg: 6 });
    s.valec(0.07, 0.07, 0.42, 0.36, 1.26, -0.2, 'tmava', { seg: 6 });
    // vstup, tlakové lahve, přepravní box se vzorky
    s.kvadr(0.5, 0.46, 0.3, 0.42, 0, 0.26, 'zed2');
    s.kvadr(0.22, 0.34, 0.03, 0.42, 0, 0.415, 'tmava', { hrany: false });
    for (const dx of [0, 0.19, 0.38]) {
      s.valec(0.075, 0.075, 0.5, -0.72 + dx, 0, 0.28, 'zed2', { seg: 6 });
      s.valec(0.03, 0.075, 0.08, -0.72 + dx, 0.5, 0.28, 'strecha', { seg: 6, hrany: false });
    }
    s.kvadr(0.3, 0.2, 0.22, -0.3, 0, 0.82, 'zed');
    s.kvadr(0.1, 0.03, 0.03, -0.3, 0.07, 0.94, 'tmava', { hrany: false });
    s.kvadr(0.03, 0.1, 0.03, -0.3, 0.035, 0.94, 'tmava', { hrany: false });
  },

  vodarna(s) {
    // vodojem na noze, strojovna, nádrž s vodou
    s.valec(0.2, 0.3, 1.9, -0.3, 0, -0.5, 'zed', { seg: 10 });
    s.valec(0.66, 0.22, 0.34, -0.3, 1.9, -0.5, 'zed2', { seg: 10, prah: 28 });
    s.valec(0.66, 0.66, 0.58, -0.3, 2.24, -0.5, 'zed', { seg: 10 });
    s.valec(0.68, 0.68, 0.06, -0.3, 2.5, -0.5, 'tmava', { seg: 10, hrany: false });
    s.valec(0, 0.72, 0.36, -0.3, 2.82, -0.5, 'strecha', { seg: 10, prah: 28 });
    s.valec(0.015, 0.015, 0.26, -0.3, 3.16, -0.5, 'tmava', { seg: 4, hrany: false });
    s.kvadr(0.12, 0.26, 0.03, -0.3, 0, -0.2, 'tmava', { hrany: false });
    s.kvadr(0.75, 0.46, 0.6, 0.6, 0, -0.7, 'zed2');
    s.sedlo(0.7, 0.24, 0.85, 0.6, 0.46, -0.7, 'strecha', { hreben: 'x' });
    s.okna(0.6, 0, -0.7, 0.75, 0.46, 0.6, { sloupcu: 2, strany: 'p', oh: 0.18, odDola: 0.16 });
    s.valec(0.045, 0.045, 0.62, 0.12, 0.12, -0.6, 'tmava', { seg: 6, rz: Math.PI / 2, hrany: false });
    s.valec(0.56, 0.6, 0.16, 0.4, 0, 0.66, 'zed', { seg: 12 });
    s.valec(0.48, 0.48, 0.02, 0.4, 0.15, 0.66, 'voda', { seg: 12, hrany: false });
    s.valec(0.045, 0.045, 0.5, 0.4, 0.1, 0.2, 'tmava', { seg: 6, rx: Math.PI / 2, hrany: false });
    // hydrant
    s.valec(0.05, 0.06, 0.2, -0.85, 0, 0.75, 'strecha', { seg: 6 });
    s.valec(0, 0.06, 0.06, -0.85, 0.2, 0.75, 'strecha', { seg: 6, hrany: false });
  },

  obchod(s) {
    s.kvadr(1.9, 0.72, 1.15, 0, 0, -0.5, 'zed');
    s.kvadr(2.0, 0.07, 1.25, 0, 0.72, -0.5, 'strecha');
    s.kvadr(1.2, 0.36, 0.03, 0.2, 0.12, 0.09, 'tmava', { hrany: false });
    s.kvadr(0.26, 0.48, 0.03, -0.66, 0, 0.09, 'tmava', { hrany: false });
    s.okna(0, 0, -0.5, 1.9, 0.72, 1.15, { sloupcu: 4, strany: 'zlr', oh: 0.2, odDola: 0.3 });
    // pruhovaná markýza
    for (let i = 0; i < 8; i++) s.kvadr(0.225, 0.035, 0.5, -0.79 + i * 0.225, 0.5, 0.3, i % 2 ? 'strecha' : 'svetla', { rx: 0.4 });
    // vývěsní štít s jablkem
    s.kvadr(1.1, 0.26, 0.08, 0.2, 0.79, -0.05, 'tmava');
    s.koule(0.2, -0.62, 1.0, -0.4, 'zed2');
    s.valec(0.015, 0.015, 0.12, -0.62, 1.16, -0.4, 'tmava', { seg: 4, hrany: false });
    s.kvadr(0.12, 0.02, 0.07, -0.55, 1.24, -0.4, 'zelen', { hrany: false, rz: 0.4 });
    // bedny s ovocem a zeleninou
    const plody = ['zelen', 'zed2', 'strecha'];
    [-0.2, 0.18, 0.56].forEach((x, i) => {
      s.kvadr(0.3, 0.14, 0.24, x, 0, 0.72, 'kmen', { rx: -0.25 });
      for (const [dx, dz] of [[-0.07, 0], [0.07, 0.02], [0, -0.05]]) s.koule(0.055, x + dx, 0.2, 0.72 + dz, plody[i], { hrany: false });
    });
    // nákupní vozíky
    s.kvadr(0.2, 0.14, 0.28, 0.86, 0.1, 0.9, 'zed2');
    s.kvadr(0.2, 0.02, 0.06, 0.86, 0.3, 1.06, 'tmava', { hrany: false });
  },

  hospoda(s) {
    s.kvadr(1.5, 0.75, 1.05, -0.1, 0, -0.55, 'zed');
    s.sedlo(1.25, 0.55, 1.66, -0.1, 0.75, -0.55, 'strecha', { hreben: 'x' });
    s.kvadr(0.18, 0.5, 0.18, -0.55, 0.9, -0.7, 'zed2');
    s.okna(-0.1, 0, -0.55, 1.5, 0.75, 1.05, { sloupcu: 4, strany: 'pz', oh: 0.22, odDola: 0.26, vynech: (st, r, c) => st === 'p' && c === 0 });
    s.kvadr(0.26, 0.46, 0.03, -0.6, 0, -0.02, 'tmava', { hrany: false });
    // velký půllitr s pěnou na štítu
    s.kvadr(0.5, 0.06, 0.5, 0.42, 0.75, 0.2, 'strecha');
    s.valec(0.03, 0.03, 0.75, 0.24, 0, 0.38, 'tmava', { seg: 4, hrany: false });
    s.valec(0.03, 0.03, 0.75, 0.6, 0, 0.38, 'tmava', { seg: 4, hrany: false });
    s.valec(0.19, 0.17, 0.4, 0.42, 0.81, 0.2, 'zed2', { seg: 8 });
    s.valec(0.21, 0.2, 0.1, 0.42, 1.21, 0.2, 'svetla', { seg: 8 });
    s.pridej(new THREE.TorusGeometry(0.11, 0.03, 4, 8, Math.PI), 'zed2', { x: 0.6, y: 1.02, z: 0.2, rz: -Math.PI / 2, prah: 60 });
    // sud, stůl se slunečníkem, trafika s tabákem
    s.valec(0.13, 0.13, 0.3, -0.9, 0, 0.2, 'kmen', { seg: 8 });
    s.valec(0.135, 0.135, 0.03, -0.9, 0.08, 0.2, 'tmava', { seg: 8, hrany: false });
    s.valec(0.135, 0.135, 0.03, -0.9, 0.2, 0.2, 'tmava', { seg: 8, hrany: false });
    s.valec(0.2, 0.2, 0.03, -0.3, 0.22, 0.75, 'kmen', { seg: 8 });
    s.valec(0.02, 0.02, 0.7, -0.3, 0, 0.75, 'tmava', { seg: 4, hrany: false });
    s.valec(0, 0.42, 0.2, -0.3, 0.62, 0.75, 'zed2', { seg: 8, prah: 20 });
    s.kvadr(0.12, 0.12, 0.12, -0.58, 0, 0.85, 'kmen', { hrany: false });
    s.kvadr(0.12, 0.12, 0.12, -0.04, 0, 0.66, 'kmen', { hrany: false });
    s.kvadr(0.5, 0.5, 0.42, 0.78, 0, 0.92, 'zed2');
    s.kvadr(0.58, 0.05, 0.5, 0.78, 0.5, 0.92, 'strecha');
    s.kvadr(0.34, 0.2, 0.03, 0.78, 0.22, 1.135, 'tmava', { hrany: false });
  },

  domy(s) {
    // dva rodinné domy a bytový dům
    s.kvadr(0.85, 0.55, 0.8, -0.6, 0, 0.45, 'zed');
    s.sedlo(0.95, 0.42, 0.95, -0.6, 0.55, 0.45, 'strecha');
    s.okna(-0.6, 0, 0.45, 0.85, 0.55, 0.8, { sloupcu: 2, strany: 'plr', odDola: 0.2 });
    s.kvadr(0.12, 0.3, 0.12, -0.38, 0.7, 0.3, 'zed2');
    s.kvadr(0.8, 0.5, 0.85, 0.62, 0, 0.6, 'zed2');
    s.sedlo(0.95, 0.4, 0.92, 0.62, 0.5, 0.6, 'strecha', { hreben: 'x' });
    s.okna(0.62, 0, 0.6, 0.8, 0.5, 0.85, { sloupcu: 2, strany: 'plr', odDola: 0.18 });
    s.kvadr(0.12, 0.3, 0.12, 0.8, 0.62, 0.75, 'zed');
    s.kvadr(1.5, 1.45, 0.7, 0.05, 0, -0.78, 'zed');
    s.kvadr(1.58, 0.06, 0.78, 0.05, 1.45, -0.78, 'strecha');
    s.okna(0.05, 0, -0.78, 1.5, 1.45, 0.7, { pater: 4, sloupcu: 5, strany: 'pz', ow: 0.15, oh: 0.17, odDola: 0.16, roztec: 0.32 });
    s.okna(0.05, 0, -0.78, 1.5, 1.45, 0.7, { pater: 4, sloupcu: 5, strany: 'lr', ow: 0.15, oh: 0.17, odDola: 0.16, roztec: 0.32 });
    s.kvadr(0.3, 0.16, 0.3, 0.4, 1.51, -0.78, 'zed2');
    // živý plot a prádlo
    s.kvadr(0.9, 0.14, 0.1, -0.6, 0, 1.08, 'zelen');
    s.kvadr(0.1, 0.14, 0.5, 0.02, 0, 0.6, 'zelen');
    s.strom(-0.05, 1.0, 1, 0.7);
  },

  park(s) {
    // trávník přes dvě parcely, rybník, cestička, lavičky, altán
    s.kvadr(4.6, 0.03, 2.4, 0, 0, 0, 'zelen2');
    s.kvadr(4.4, 0.012, 0.22, 0, 0.03, 0.25, 'plot', { ry: 0.16, hrany: false });
    s.kvadr(0.22, 0.012, 2.2, 0.9, 0.03, 0, 'plot', { ry: -0.2, hrany: false });
    s.valec(0.62, 0.66, 0.05, -1.1, 0.03, -0.45, 'zed2', { seg: 12 });
    s.valec(0.55, 0.55, 0.02, -1.1, 0.07, -0.45, 'voda', { seg: 12, hrany: false });
    s.valec(0.05, 0.08, 0.18, -1.1, 0.07, -0.45, 'zed', { seg: 6 });
    // altán
    for (const [dx, dz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) s.valec(0.025, 0.025, 0.42, 1.7 + dx, 0.03, -0.55 + dz, 'tmava', { seg: 4, hrany: false });
    s.valec(0.34, 0.36, 0.06, 1.7, 0.03, -0.55, 'zed2', { seg: 8 });
    s.valec(0, 0.46, 0.26, 1.7, 0.45, -0.55, 'strecha', { seg: 8, prah: 20 });
    // lavičky
    for (const [x, z, ry] of [[-0.2, 0.52, 0.16], [0.35, -0.5, 1.4]]) {
      s.kvadr(0.4, 0.04, 0.13, x, 0.14, z, 'kmen', { ry });
      s.kvadr(0.4, 0.14, 0.03, x - Math.sin(ry) * 0.07, 0.2, z - Math.cos(ry) * 0.07, 'kmen', { ry, hrany: false });
    }
    // hřiště: prolézačka
    s.kvadr(0.5, 0.03, 0.5, 1.7, 0.03, 0.7, 'plot');
    s.kvadr(0.03, 0.34, 0.03, 1.52, 0.03, 0.7, 'tmava', { hrany: false });
    s.kvadr(0.03, 0.34, 0.03, 1.88, 0.03, 0.7, 'tmava', { hrany: false });
    s.kvadr(0.4, 0.03, 0.03, 1.7, 0.36, 0.7, 'tmava', { hrany: false });
    // stromy
    const stromy = [[-2.0, -0.85, 1, 1.05], [-2.05, 0.75, 0, 1.1], [-1.35, 0.85, 1, 0.9], [-0.25, -0.85, 0, 1.0], [0.25, 0.85, 1, 1.0], [1.05, -0.9, 0, 0.9], [2.05, 0.05, 1, 1.1], [2.1, -0.95, 0, 0.85], [1.1, 0.85, 0, 0.8], [-0.7, 0.35, 1, 0.75]];
    for (const [x, z, d, m] of stromy) s.strom(x, z, d, m);
  },
};

/** Půdorys parcely podle typu (šířka, hloubka). */
const PARCELA = { park: [4.7, 2.5] };
const parcela = typ => PARCELA[typ] || [2.3, 2.5];

// ---------- deska s cestami ----------

function postavDesku(mesto) {
  const s = new Stavba();
  s.kvadr(PUL * 2, 0.5, PUL * 2, 0, -0.55, 0, 'bok');
  s.kvadr(PUL * 2, 0.05, PUL * 2, 0, -0.05, 0, 'trava');
  // tři ulice napříč, jedna podél a spojka
  const ulice = [-2.15, 1.35, 4.85];
  for (const z of ulice) s.kvadr(PUL * 2, 0.02, 0.8, 0, 0, z, 'cesta', { hrany: false });
  s.kvadr(0.8, 0.02, 5.6 + 4.85 + 0.4, 0, 0, (4.85 + 0.4 - PUL) / 2 - 0.1, 'cesta', { hrany: false });
  for (const z of ulice) {
    for (let x = -PUL + 0.5; x < PUL; x += 0.9) {
      if (Math.abs(x) < 0.7) continue;
      s.kvadr(0.36, 0.006, 0.05, x, 0.02, z, 'svetla', { hrany: false });
    }
  }
  for (let z = -PUL + 0.5; z < 4.3; z += 0.9) {
    if (ulice.some(u => Math.abs(u - z) < 0.6)) continue;
    s.kvadr(0.05, 0.006, 0.36, 0, 0.02, z, 'svetla', { hrany: false });
  }
  // přechod u školy
  for (let i = 0; i < 5; i++) s.kvadr(0.1, 0.006, 0.6, -3.3 + i * 0.2, 0.02, 1.35, 'svetla', { hrany: false });
  // parcely pod budovami
  for (const b of mesto.budovy) {
    if (b.typ === 'park') continue;
    const [w, d] = parcela(b.typ);
    const svisle = b.otoceni === 90 || b.otoceni === 270;
    s.kvadr(svisle ? d : w, 0.04, svisle ? w : d, b.pozice[0], 0, b.pozice[1], 'plot');
  }
  // auta a autobus
  const auto = (x, z, ry, mat) => {
    const c = Math.cos(ry), si = Math.sin(ry);
    s.kvadr(0.5, 0.14, 0.24, x, 0.07, z, mat, { ry });
    s.kvadr(0.26, 0.11, 0.22, x - c * 0.03, 0.21, z + si * 0.03, 'zed2', { ry });
    for (const dx of [-0.15, 0.15]) for (const dz of [-0.12, 0.12]) {
      s.valec(0.055, 0.055, 0.03, x + c * dx + si * dz, 0.02, z - si * dx + c * dz, 'tmava', { seg: 6, rx: Math.PI / 2, ry, hrany: false });
    }
  };
  auto(-2.6, -2.33, 0, 'zed');
  auto(3.1, 1.53, 0, 'strecha');
  auto(0.18, 3.3, Math.PI / 2, 'zed');
  s.kvadr(0.95, 0.32, 0.3, 2.2, 0.06, -1.97, 'zed', {});
  s.kvadr(0.8, 0.12, 0.03, 2.2, 0.2, -1.815, 'tmava', { hrany: false });
  s.kvadr(0.8, 0.12, 0.03, 2.2, 0.2, -2.125, 'tmava', { hrany: false });
  // stromy podél okrajů a v prolukách
  const volne = (x, z) => mesto.budovy.every((b) => {
    const [w, d] = parcela(b.typ);
    return Math.abs(b.pozice[0] - x) > w / 2 + 0.25 || Math.abs(b.pozice[1] - z) > d / 2 + 0.25;
  }) && Math.abs(x) > 0.75 && ulice.every(u => Math.abs(u - z) > 0.7);
  const kandidati = [[-5.4, -5.4, 0], [-3.0, -5.45, 1], [-0.6, -5.4, 0], [0.7, -5.45, 1], [3.0, -5.4, 0], [5.4, -5.45, 1], [-5.45, -3.0, 1], [5.45, -2.9, 0],
    [-5.45, -0.5, 0], [5.45, 0.4, 1], [-5.45, 3.0, 1], [5.45, 3.2, 0], [-3.0, -3.6, 0], [3.0, -4.6, 1], [-2.95, -0.9, 1], [2.95, 0.1, 0], [3.0, 3.6, 1],
    [-0.75, -4.6, 1], [0.75, -0.2, 0], [-0.8, 0.5, 1], [0.75, 2.4, 0], [-5.3, 5.45, 0], [-2.6, 5.5, 1], [2.4, 5.5, 0], [5.3, 5.45, 1], [0.8, -3.2, 1]];
  for (const [x, z, d] of kandidati) if (volne(x, z)) s.strom(x, z, d, 0.85 + ((x * 7 + z * 3) % 3 + 3) % 3 * 0.1);
  return s;
}

// ---------- běh scény ----------

export async function spustMesto(figura, mesto, { pohyb = true, naVyber = () => {}, naChybu = () => {} } = {}) {
  const plocha = figura.querySelector('[data-scena]');
  const platno = figura.querySelector('[data-platno]');
  const vrstva = figura.querySelector('[data-stitky]');
  if (!plocha || !platno || !vrstva) throw new Error('chybí kostra scény');

  const renderer = new THREE.WebGLRenderer({ canvas: platno, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scena = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  const stred = new THREE.Vector3(0, 0.7, 0);

  const okoli = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.6);
  const slunce = new THREE.DirectionalLight(0xffffff, 2.2);
  slunce.position.set(-7, 12, 8);
  slunce.castShadow = true;
  slunce.shadow.mapSize.set(1024, 1024);
  Object.assign(slunce.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  slunce.shadow.bias = -0.0006;
  slunce.shadow.normalBias = 0.03;
  scena.add(okoli, slunce);

  // materiály podle palety
  const KLICE = ['zed', 'zed2', 'strecha', 'tmava', 'svetla', 'plot', 'cesta', 'trava', 'zelen', 'zelen2', 'voda', 'kmen', 'bok'];
  const materialy = {};
  for (const k of KLICE) materialy[k] = new THREE.MeshLambertMaterial({ flatShading: true });
  const matHran = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.62 });
  const matVyber = new THREE.LineBasicMaterial();
  const matRam = new THREE.MeshBasicMaterial();
  const obarvi = () => {
    const p = nactiBarvy(figura);
    for (const k of KLICE) naBarvu(p[k], materialy[k].color);
    naBarvu(p.hrana, matHran.color);
    matHran.opacity = p.tmavy ? 0.5 : 0.62;
    naBarvu(p.akcent, matVyber.color);
    naBarvu(p.akcent, matRam.color);
    okoli.intensity = p.tmavy ? 2.0 : 1.6;
    slunce.intensity = p.tmavy ? 1.5 : 2.2;
  };
  obarvi();

  // otočná deska
  const tocna = new THREE.Group();
  scena.add(tocna);
  tocna.add(postavDesku(mesto).sestav(materialy, matHran));

  const budovy = new Map();
  const cile = [];
  for (const b of mesto.budovy) {
    const stavitel = BUDOVY[b.typ];
    if (!stavitel) continue;
    const s = new Stavba();
    stavitel(s);
    const telo = s.sestav(materialy, matHran);
    const drzak = new THREE.Group();
    drzak.position.set(b.pozice[0], 0.04, b.pozice[1]);
    drzak.rotation.y = -((b.otoceni || 0) * Math.PI) / 180;
    drzak.add(telo);
    tocna.add(drzak);
    drzak.updateMatrixWorld(true);
    const krabice = new THREE.Box3().setFromObject(telo);
    // neviditelný kvádr kolem budovy: pohodlnější trefa myší i prstem
    const rozmer = krabice.getSize(new THREE.Vector3());
    const zasah = new THREE.Mesh(new THREE.BoxGeometry(rozmer.x + 0.1, rozmer.y + 0.1, rozmer.z + 0.1), new THREE.MeshBasicMaterial({ visible: false }));
    zasah.position.copy(krabice.getCenter(new THREE.Vector3()));
    zasah.userData.budova = b.id;
    tocna.add(zasah);
    telo.traverse((o) => { o.userData.budova = b.id; });
    // červený rám parcely pro výběr
    const [w, d] = parcela(b.typ);
    const ram = new THREE.Group();
    const tl = 0.07;
    for (const [rw, rd, rx, rz] of [[w + tl, tl, 0, -d / 2], [w + tl, tl, 0, d / 2], [tl, d + tl, -w / 2, 0], [tl, d + tl, w / 2, 0]]) {
      const dil = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.05, rd), matRam);
      dil.position.set(rx, 0.03, rz);
      ram.add(dil);
    }
    ram.position.set(b.pozice[0], 0, b.pozice[1]);
    ram.rotation.y = drzak.rotation.y;
    ram.visible = false;
    tocna.add(ram);
    const hrany = [];
    telo.traverse((o) => { if (o.userData.hrany) hrany.push(o); });
    cile.push(telo, zasah);
    budovy.set(b.id, { data: b, telo, drzak, ram, hrany, zasah, zdvih: 0, vrchol: new THREE.Vector3(krabice.getCenter(new THREE.Vector3()).x, krabice.max.y + 0.2, krabice.getCenter(new THREE.Vector3()).z) });
  }

  // štítky nad scénou
  const stitky = new Map();
  vrstva.innerHTML = '';
  mesto.budovy.forEach((b, i) => {
    if (!budovy.has(b.id)) return;
    const el = document.createElement('button');
    el.type = 'button';
    el.tabIndex = -1;
    el.className = 'kur-mesto-stitek';
    el.dataset.stitek = b.id;
    const c = document.createElement('span');
    c.className = 'kur-mesto-stitek-cislo';
    c.textContent = String(i + 1);
    const n = document.createElement('span');
    n.className = 'kur-mesto-stitek-nazev';
    n.textContent = b.nazev;
    el.append(c, n);
    vrstva.append(el);
    stitky.set(b.id, { el, w: 0, h: 0, c: 0, plny: null });
  });
  const zmerStitky = () => {
    for (const s of stitky.values()) {
      s.el.classList.remove('kur-mesto-stitek--cislo');
      s.w = s.el.offsetWidth; s.h = s.el.offsetHeight;
      s.c = s.h;
      s.plny = null;
    }
  };

  // stav pohledu
  const stav = {
    otoceni: VYCHOZI_OTOCENI - (pohyb ? 0.9 : 0), cilOtoceni: VYCHOZI_OTOCENI,
    naklon: VYCHOZI_NAKLON, cilNaklon: VYCHOZI_NAKLON,
    vybrano: null, nad: null, sirka: 0, vyska: 0,
    viditelne: true, bezi: false, spinave: true, zruseno: false, cas: 0,
  };

  const umistiKameru = () => {
    const pomer = stav.sirka / Math.max(1, stav.vyska);
    kamera.aspect = pomer;
    const tv = Math.tan((kamera.fov * Math.PI) / 360);
    const th = tv * pomer;
    const e = stav.naklon;
    // Deska se otáčí, proto se měří kružnice opsaná rohům; vpředu je blíž ke kameře, tedy větší.
    const naSirku = (POLOMER * 1.02) / th + POLOMER * 0.12;
    const naVysku = (POLOMER * Math.sin(e) * 1.04 + 1.7 * Math.cos(e) + 0.5) / tv + POLOMER * Math.cos(e) * 0.35;
    const dalka = Math.max(naSirku, naVysku);
    kamera.position.set(0, stred.y + Math.sin(e) * dalka, Math.cos(e) * dalka);
    kamera.lookAt(stred.x, stred.y + 0.35, stred.z);
    kamera.updateProjectionMatrix();
  };

  const zmenVelikost = () => {
    const w = plocha.clientWidth, h = plocha.clientHeight;
    if (!w || !h) return false;
    if (w === stav.sirka && h === stav.vyska) return true;
    stav.sirka = w; stav.vyska = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    plocha.classList.toggle('kur-mesto-scena--uzka', w < 560);
    zmerStitky();
    stav.spinave = true;
    return true;
  };

  const bod = new THREE.Vector3();
  const polozStitky = () => {
    const polozky = [];
    for (const [id, b] of budovy) {
      const s = stitky.get(id);
      bod.copy(b.vrchol);
      bod.y += b.zdvih;
      tocna.localToWorld(bod).project(kamera);
      polozky.push({
        id, x: (bod.x * 0.5 + 0.5) * stav.sirka, y: (-bod.y * 0.5 + 0.5) * stav.vyska,
        w: s.w, h: s.h, c: s.c, prednost: id === stav.vybrano, jenCislo: stav.sirka < 560 && id !== stav.vybrano && id !== stav.nad,
      });
    }
    const rozlozeni = rozmistiStitky(polozky, { sirka: stav.sirka, vyska: stav.vyska });
    for (const [id, r] of Object.entries(rozlozeni)) {
      const s = stitky.get(id);
      if (s.plny !== r.plny) { s.el.classList.toggle('kur-mesto-stitek--cislo', !r.plny); s.plny = r.plny; }
      s.el.style.transform = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  };

  const kresli = () => {
    tocna.rotation.y = stav.otoceni;
    umistiKameru();
    scena.updateMatrixWorld(true);
    renderer.render(scena, kamera);
    polozStitky();
  };

  const smycka = (t) => {
    if (stav.zruseno) return;
    if (!stav.viditelne || document.hidden) { stav.bezi = false; return; }
    const dt = Math.min(0.05, (t - (stav.cas || t)) / 1000);
    stav.cas = t;
    let hybeSe = false;
    const k = pohyb ? 1 - Math.exp(-dt * 6) : 1;
    for (const klic of [['otoceni', 'cilOtoceni'], ['naklon', 'cilNaklon']]) {
      const rozdil = stav[klic[1]] - stav[klic[0]];
      if (Math.abs(rozdil) > 0.0006) { stav[klic[0]] += rozdil * k; hybeSe = true; } else stav[klic[0]] = stav[klic[1]];
    }
    for (const [id, b] of budovy) {
      const vybrana = id === stav.vybrano;
      const cil = vybrana ? 0.34 + (pohyb ? Math.sin(t / 520) * 0.07 : 0) : 0;
      const rozdil = cil - b.zdvih;
      if (Math.abs(rozdil) > 0.0008) { b.zdvih += rozdil * (pohyb ? 1 - Math.exp(-dt * 9) : 1); hybeSe = true; } else b.zdvih = cil;
      b.telo.position.y = b.zdvih;
      if (vybrana && pohyb) hybeSe = true;
    }
    if (hybeSe || stav.spinave) { stav.spinave = false; kresli(); }
    if (hybeSe) requestAnimationFrame(smycka);
    else { stav.bezi = false; stav.cas = 0; }
  };
  const probud = () => {
    stav.spinave = true;
    if (stav.bezi || stav.zruseno || !stav.viditelne) return;
    stav.bezi = true;
    stav.cas = 0;
    requestAnimationFrame(smycka);
  };

  const oznac = () => {
    for (const [id, b] of budovy) {
      const vybrana = id === stav.vybrano;
      b.ram.visible = vybrana;
      for (const h of b.hrany) h.material = vybrana ? matVyber : matHran;
      const s = stitky.get(id);
      s.el.classList.toggle('kur-mesto-stitek--vybrany', vybrana);
      s.el.classList.toggle('kur-mesto-stitek--nad', id === stav.nad && !vybrana);
    }
  };

  const vyber = (id, { natoc = false, hned = false } = {}) => {
    if (!budovy.has(id)) return;
    stav.vybrano = id;
    oznac();
    if (natoc) {
      // otočí desku tak, aby budova stála vpředu, nejkratší cestou
      const b = budovy.get(id).data;
      const uhel = Math.atan2(b.pozice[0], b.pozice[1]);
      let cil = -uhel + VYCHOZI_OTOCENI * 0.5;
      while (cil - stav.cilOtoceni > Math.PI) cil -= Math.PI * 2;
      while (cil - stav.cilOtoceni < -Math.PI) cil += Math.PI * 2;
      if (Math.hypot(b.pozice[0], b.pozice[1]) > 1) stav.cilOtoceni = cil;
      if (hned) stav.otoceni = stav.cilOtoceni;
    }
    plocha.classList.add('kur-mesto-scena--pouzito');
    probud();
  };

  // ---------- ovládání ----------
  const paprsek = new THREE.Raycaster();
  const ukazatel = new THREE.Vector2();
  const coJeTam = (ev) => {
    const r = platno.getBoundingClientRect();
    ukazatel.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    scena.updateMatrixWorld(true);
    paprsek.setFromCamera(ukazatel, kamera);
    const sitky = [];
    const kvadry = [];
    for (const o of cile) (o.isMesh && !o.material.visible ? kvadry : sitky).push(o);
    const presne = paprsek.intersectObjects(sitky, true).find(z => z.object.isMesh);
    if (presne) return presne.object.userData.budova || null;
    const hrube = paprsek.intersectObjects(kvadry, false)[0];
    return hrube ? hrube.object.userData.budova : null;
  };

  const tah = { id: null, x: 0, y: 0, posun: 0, cil: null, typ: '' };
  const naDole = (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    if (ev.target.closest('[data-otoc]')) return;
    tah.id = ev.pointerId; tah.x = ev.clientX; tah.y = ev.clientY; tah.posun = 0;
    tah.cil = ev.target.closest('[data-stitek]')?.dataset.stitek || null;
    tah.typ = ev.pointerType;
    try { plocha.setPointerCapture(ev.pointerId); } catch { /* starší prohlížeč */ }
  };
  const naPohyb = (ev) => {
    if (tah.id === ev.pointerId) {
      const dx = ev.clientX - tah.x, dy = ev.clientY - tah.y;
      tah.x = ev.clientX; tah.y = ev.clientY;
      tah.posun += Math.abs(dx) + Math.abs(dy);
      if (tah.posun > 6) {
        plocha.classList.add('kur-mesto-scena--tah', 'kur-mesto-scena--pouzito');
        stav.cilOtoceni += dx * 0.0085;
        stav.otoceni = stav.cilOtoceni;
        if (tah.typ !== 'touch') {
          stav.cilNaklon = Math.max(NAKLON_MIN, Math.min(NAKLON_MAX, stav.cilNaklon + dy * 0.005));
          stav.naklon = stav.cilNaklon;
        }
        probud();
      }
      return;
    }
    if (ev.pointerType === 'mouse' && tah.id === null) {
      const id = ev.target.closest('[data-stitek]')?.dataset.stitek || (ev.target.closest('[data-otoc]') ? null : coJeTam(ev));
      if (id !== stav.nad) {
        stav.nad = id;
        plocha.classList.toggle('kur-mesto-scena--ukazuje', !!id);
        oznac();
        probud();
      }
    }
  };
  const naHore = (ev) => {
    if (tah.id !== ev.pointerId) return;
    const klik = tah.posun <= 6 && ev.type === 'pointerup';
    const cil = tah.cil;
    tah.id = null;
    plocha.classList.remove('kur-mesto-scena--tah');
    try { plocha.releasePointerCapture(ev.pointerId); } catch { /* už uvolněno */ }
    if (!klik) return;
    const id = cil || coJeTam(ev);
    if (id) naVyber(id);
  };
  const naOdchod = () => {
    if (stav.nad) { stav.nad = null; plocha.classList.remove('kur-mesto-scena--ukazuje'); oznac(); probud(); }
  };
  const naOtoc = (ev) => {
    const t = ev.target.closest('[data-otoc]');
    if (!t) return;
    stav.cilOtoceni += Number(t.dataset.otoc) * (Math.PI / 4);
    plocha.classList.add('kur-mesto-scena--pouzito');
    probud();
  };
  const naZtratu = (ev) => { ev.preventDefault(); naChybu(new Error('ztracený kontext WebGL')); };
  plocha.addEventListener('pointerdown', naDole);
  plocha.addEventListener('pointermove', naPohyb);
  plocha.addEventListener('pointerup', naHore);
  plocha.addEventListener('pointercancel', naHore);
  plocha.addEventListener('pointerleave', naOdchod);
  plocha.addEventListener('click', naOtoc);
  platno.addEventListener('webglcontextlost', naZtratu);

  const meric = new ResizeObserver(() => { if (zmenVelikost()) probud(); });
  meric.observe(plocha);
  const motiv = new MutationObserver(() => { obarvi(); probud(); });
  motiv.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
  const naViditelnost = () => { if (!document.hidden) probud(); };
  document.addEventListener('visibilitychange', naViditelnost);
  document.fonts?.ready?.then(() => { if (!stav.zruseno) { zmerStitky(); probud(); } });

  zmenVelikost();
  stav.bezi = true;
  requestAnimationFrame(smycka);

  return {
    vyber,
    viditelnost(v) { stav.viditelne = v; if (v) { zmenVelikost(); probud(); } },
    stav: () => ({ bezi: stav.bezi, otoceni: stav.otoceni, naklon: stav.naklon, vybrano: stav.vybrano, volani: renderer.info.render.calls, trojuhelniku: renderer.info.render.triangles }),
    zrus() {
      if (stav.zruseno) return;
      stav.zruseno = true;
      meric.disconnect();
      motiv.disconnect();
      document.removeEventListener('visibilitychange', naViditelnost);
      plocha.removeEventListener('pointerdown', naDole);
      plocha.removeEventListener('pointermove', naPohyb);
      plocha.removeEventListener('pointerup', naHore);
      plocha.removeEventListener('pointercancel', naHore);
      plocha.removeEventListener('pointerleave', naOdchod);
      plocha.removeEventListener('click', naOtoc);
      platno.removeEventListener('webglcontextlost', naZtratu);
      scena.traverse((o) => { o.geometry?.dispose?.(); });
      for (const m of [...Object.values(materialy), matHran, matVyber, matRam]) m.dispose();
      for (const b of budovy.values()) b.zasah.material.dispose();
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch { /* kontext už neexistuje */ }
      vrstva.innerHTML = '';
    },
  };
}
