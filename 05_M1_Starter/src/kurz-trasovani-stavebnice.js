// Stavebnice městečka pro hru Trasování (three.js): stejná ruka jako 3D videa kurzu, teplá paleta,
// zaoblené hrany, domky pro panenky. Díly se slévají do společných sítí s barvou ve vrcholech, takže
// celé město bez střech je jediné vykreslení. Souřadnice: jedna parcela je 2,3 × 2,5, průčelí k +z.
import * as THREE from './vendor/three.module.min.js';

export const B = {
  papir: '#fbf6ea', papir2: '#efe4cf', stena: '#f7efdf', stena2: '#f3dcb8', stena3: '#e6d3c4', stena4: '#dfe5d3', lepenka: '#dcc7a2',
  drevo: '#c79f6b', drevo2: '#a87f4f', inkoust: '#2b241c', seda: '#8d8375', seda2: '#b9ae9d', okr: '#f3bd5b', okr2: '#ffd98e',
  modra: '#7fb4d6', modra2: '#bcdcec', modra3: '#4c7f9f', zelena: '#8fae7b', zelena2: '#6f9462', zelena3: '#b4c79f', cervena: '#b8361e',
  strecha: '#6d5f50', strecha2: '#9a5f47', strecha3: '#5f6a6b', plet: '#f0c9a4', plet2: '#d9a57c', bila: '#fffdf7', trava: '#cfd8b0',
  cesta: '#bfb09a', chodnik: '#ece0c8', ruzova: '#e79c86', podlaha: '#d2ab77', podlaha2: '#cfd8d4',
};

const barva = new THREE.Color();
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();

/** Kvádr se sraženými hranami; normály jdou přes hranu plynule, proto chytá světlo jako lepenka. */
function gKvadr(w, h, d, r) {
  if (!r || Math.min(w, h, d) < 0.09) return new THREE.BoxGeometry(w, h, d);
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
  const p = g.attributes.position, n = g.attributes.normal;
  const osa = (v, s) => [Math.sign(v) * (s / 2 - r), Math.abs(v) > 0.4 ? Math.sign(v) : 0];
  for (let i = 0; i < p.count; i++) {
    const [x, ax] = osa(p.getX(i), w), [y, ay] = osa(p.getY(i), h), [z, az] = osa(p.getZ(i), d);
    P.set(ax, ay, az).normalize();
    p.setXYZ(i, x + P.x * r, y + P.y * r, z + P.z * r);
    n.setXYZ(i, P.x, P.y, P.z);
  }
  return g;
}

/** Sbírka dílů, ze které vznikne jedna geometrie s barvami. */
export class Dily {
  constructor() { this.l = []; this.posun = [0, 0, 0]; }

  geom(g, b, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
    M.compose(P.set(x + this.posun[0], y + this.posun[1], z + this.posun[2]), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz));
    const n = g.index ? g.toNonIndexed() : g;
    if (n !== g) g.dispose();
    n.applyMatrix4(M);
    this.l.push([n, b]);
    return this;
  }

  /** x, z je střed, y spodní hrana */
  kvadr(w, h, d, x, y, z, b, o = {}) { return this.geom(gKvadr(w, h, d, o.r ?? 0.025), b, { ...o, x, y: y + h / 2, z }); }
  valec(r1, r2, h, x, y, z, b, o = {}) { return this.geom(new THREE.CylinderGeometry(r1, r2, h, o.seg || 12), b, { ...o, x, y: y + h / 2, z }); }
  koule(r, x, y, z, b, o = {}) { return this.geom(new THREE.SphereGeometry(r, o.seg || 10, o.seg2 || 7, 0, Math.PI * 2, 0, o.th || Math.PI), b, { ...o, x, y, z }); }
  soustruh(body, x, y, z, b, o = {}) { return this.geom(new THREE.LatheGeometry(body.map(v => new THREE.Vector2(...v)), o.seg || 12), b, { ...o, x, y, z }); }
  tyc(a, c, r, b, seg = 7) {
    const A = new THREE.Vector3(...a), V = new THREE.Vector3(...c).sub(A), L = V.length();
    const g = new THREE.CapsuleGeometry(r, L, 2, seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V.clone().normalize()));
    A.addScaledVector(V, 0.5);
    return this.geom(g, b, { x: A.x, y: A.y, z: A.z });
  }
  /** Trojúhelníkový hranol: rozpon w podél z, výška h, délka d podél x (hřeben ve směru x). */
  stit(w, h, d, x, y, z, b, o = {}) {
    const t = new THREE.Shape(); t.moveTo(-w / 2, 0); t.lineTo(w / 2, 0); t.lineTo(0, h); t.closePath();
    const g = new THREE.ExtrudeGeometry(t, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
    return this.geom(g, b, { ry: Math.PI / 2, ...o, x, y, z });
  }

  geometrie() {
    let n = 0;
    for (const [g] of this.l) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let k = 0;
    for (const [g, b] of this.l) {
      const c = g.attributes.position.count;
      pos.set(g.attributes.position.array, k * 3); nor.set(g.attributes.normal.array, k * 3);
      barva.set(b);
      for (let i = 0; i < c; i++) { col[(k + i) * 3] = barva.r; col[(k + i) * 3 + 1] = barva.g; col[(k + i) * 3 + 2] = barva.b; }
      k += c; g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.l = [];
    return g;
  }
}

// ---------- vybavení ----------

export function strom(k, x, z, m = 1, druh = 0) {
  k.valec(0.03 * m, 0.045 * m, 0.24 * m, x, 0, z, B.drevo2, { seg: 6 });
  if (druh) for (let i = 0; i < 3; i++) k.valec(0.01, (0.24 - i * 0.055) * m, 0.3 * m, x, (0.18 + i * 0.18) * m, z, i % 2 ? B.zelena : B.zelena2, { seg: 9 });
  else k.koule(0.22 * m, x, 0.44 * m, z, B.zelena, { seg: 9, seg2: 6 }).koule(0.15 * m, x + 0.13 * m, 0.56 * m, z + 0.04 * m, B.zelena2, { seg: 8, seg2: 5 }).koule(0.14 * m, x - 0.12 * m, 0.53 * m, z - 0.05 * m, B.zelena3, { seg: 8, seg2: 5 });
}
const stul = (k, w, d, x, z, y, b = B.drevo, v = 0.2) => { k.kvadr(w, 0.03, d, x, y + v - 0.03, z, b); for (const a of [-1, 1]) for (const c of [-1, 1]) k.kvadr(0.025, v - 0.03, 0.025, x + a * (w / 2 - 0.03), y, z + c * (d / 2 - 0.03), B.drevo2); };
const zidle = (k, x, z, y, ry = 0, b = B.modra) => { k.kvadr(0.12, 0.11, 0.12, x, y, z, b, { ry, r: 0.015 }); k.kvadr(0.12, 0.13, 0.025, x - Math.sin(ry) * 0.055, y + 0.1, z - Math.cos(ry) * 0.055, b, { ry }); };
const kytka = (k, x, z, y) => { k.valec(0.045, 0.035, 0.07, x, y, z, B.strecha2, { seg: 8 }); k.koule(0.075, x, y + 0.14, z, B.zelena2, { seg: 7, seg2: 5, sy: 1.3 }); };

/** Vnitřky podle druhu budovy. k = díly, y = podlaha, w × d = půdorys, zs = střed podlahy v ose z. */
const VNITRKY = {
  doma(k, y, w, d, z) {
    k.kvadr(0.34, 0.12, 0.56, -w / 2 + 0.26, y, z - 0.14, B.drevo); k.kvadr(0.32, 0.05, 0.4, -w / 2 + 0.26, y + 0.12, z - 0.04, B.modra); k.kvadr(0.26, 0.05, 0.12, -w / 2 + 0.26, y + 0.12, z - 0.34, B.bila);
    k.kvadr(0.5, 0.13, 0.2, w / 2 - 0.36, y, z - d / 2 + 0.2, B.zelena); k.kvadr(0.5, 0.15, 0.06, w / 2 - 0.36, y + 0.11, z - d / 2 + 0.11, B.zelena);
    k.kvadr(0.6, 0.008, 0.4, w / 2 - 0.4, y, z + 0.12, B.okr2, { r: 0 }); k.valec(0.11, 0.11, 0.02, w / 2 - 0.36, y + 0.1, z + 0.1, B.drevo2, { seg: 14 }); k.valec(0.015, 0.03, 0.1, w / 2 - 0.36, y, z + 0.1, B.drevo2, { seg: 6 });
    kytka(k, w / 2 - 0.1, z + d / 2 - 0.12, y);
  },
  trida(k, y, w, d, z) {
    k.kvadr(0.8, 0.28, 0.02, 0, y + 0.24, z - d / 2 + 0.06, B.zelena2); stul(k, 0.4, 0.16, 0, z - d / 2 + 0.28, y);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const x = -w / 2 + 0.27 + i * (w - 0.54) / 3; stul(k, 0.26, 0.12, x, z - 0.02 + r * 0.32, y, r ? B.okr2 : B.drevo, 0.16); k.kvadr(0.09, 0.09, 0.08, x, y, z + 0.11 + r * 0.32, B.modra3); }
  },
  skolka(k, y, w, d, z) {
    k.valec(0.36, 0.36, 0.01, 0, y, z + 0.05, B.okr2, { seg: 20 }); k.valec(0.26, 0.26, 0.012, 0, y + 0.003, z + 0.05, B.ruzova, { seg: 20 });
    [B.okr, B.modra, B.zelena, B.cervena].forEach((b, i) => k.kvadr(0.1, 0.1, 0.1, -w / 2 + 0.18 + (i % 2) * 0.12, y + (i > 1 ? 0.1 : 0), z - d / 2 + 0.16, b));
    k.kvadr(0.5, 0.26, 0.12, w / 2 - 0.34, y, z - d / 2 + 0.12, B.bila); for (let i = 0; i < 3; i++) k.kvadr(0.13, 0.2, 0.02, w / 2 - 0.5 + i * 0.16, y + 0.03, z - d / 2 + 0.19, [B.modra2, B.okr2, B.zelena3][i]);
    k.koule(0.06, 0.32, y + 0.06, z + 0.28, B.modra);
  },
  dilna(k, y, w, d, z) {
    for (const x of [-w / 4, w / 4]) { k.kvadr(0.6, 0.05, 0.28, x, y + 0.2, z + 0.08, B.drevo); k.kvadr(0.06, 0.2, 0.22, x - 0.22, y, z + 0.08, B.drevo2); k.kvadr(0.06, 0.2, 0.22, x + 0.22, y, z + 0.08, B.drevo2); k.kvadr(0.14, 0.09, 0.1, x + 0.12, y + 0.25, z + 0.06, B.seda); }
    for (let i = 0; i < 5; i++) k.kvadr(w * 0.6, 0.035, 0.05, -w * 0.12, y + 0.02 + i * 0.045, z - d / 2 + 0.13 + (i % 2) * 0.02, i % 2 ? B.drevo : B.drevo2);
    k.kvadr(0.3, 0.42, 0.2, w / 2 - 0.24, y, z - d / 2 + 0.18, B.modra3);
  },
  stroje(k, y, w, d, z) {
    for (let i = 0; i < 3; i++) { const x = -w / 2 + 0.34 + i * (w - 0.68) / 2; k.kvadr(0.36, 0.22, 0.26, x, y, z - 0.18, [B.modra3, B.zelena2, B.modra3][i]); k.valec(0.05, 0.05, 0.3, x, y + 0.27, z - 0.18, B.seda2, { rz: Math.PI / 2, seg: 10 }); k.kvadr(0.08, 0.08, 0.02, x + 0.1, y + 0.1, z - 0.04, B.okr); }
    k.kvadr(w - 0.3, 0.01, 0.05, 0, y, z + 0.12, B.okr, { r: 0 }); stul(k, 0.5, 0.2, 0, z + 0.32, y);
  },
  obchod(k, y, w, d, z) {
    for (const [x, zz] of [[-0.35, -0.3], [0.3, -0.3], [-0.35, 0.05]]) { k.kvadr(0.5, 0.3, 0.12, x, y, z + zz, B.papir2); for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) k.kvadr(0.08, 0.09, 0.05, x - 0.18 + i * 0.12, y + 0.04 + r * 0.14, z + zz + 0.07, [B.okr, B.cervena, B.zelena, B.modra][(i + r) % 4], { r: 0 }); }
    k.kvadr(0.2, 0.2, 0.42, w / 2 - 0.3, y, z + 0.16, B.drevo); k.kvadr(0.12, 0.09, 0.1, w / 2 - 0.3, y + 0.2, z + 0.2, B.inkoust);
  },
  hospoda(k, y, w, d, z) {
    k.kvadr(0.85, 0.24, 0.14, -0.2, y, z - 0.24, B.drevo2); k.kvadr(0.9, 0.025, 0.18, -0.2, y + 0.24, z - 0.24, B.drevo); k.kvadr(0.8, 0.26, 0.06, -0.2, y + 0.1, z - d / 2 + 0.08, B.drevo2);
    for (let i = 0; i < 6; i++) k.valec(0.022, 0.022, 0.08, -0.5 + i * 0.12, y + 0.36, z - d / 2 + 0.09, [B.okr, B.zelena2, B.strecha2][i % 3], { seg: 6 });
    for (const [x, zz] of [[-0.42, 0.18], [0.12, 0.24], [0.5, -0.02]]) { k.valec(0.12, 0.12, 0.02, x, y + 0.18, z + zz, B.drevo, { seg: 14 }); k.valec(0.015, 0.04, 0.18, x, y, z + zz, B.inkoust, { seg: 6 }); k.valec(0.022, 0.02, 0.05, x + 0.04, y + 0.2, z + zz, B.okr, { seg: 7 }); }
  },
  sal(k, y, w, d, z) {
    k.kvadr(w * 0.55, 0.1, 0.36, 0, y, z - d / 2 + 0.24, B.drevo2); for (const s of [-1, 1]) k.kvadr(0.2, 0.6, 0.05, s * w * 0.24, y + 0.1, z - d / 2 + 0.1, B.cervena);
    k.kvadr(0.12, 0.2, 0.1, -0.3, y + 0.1, z - d / 2 + 0.24, B.inkoust); k.kvadr(0.12, 0.2, 0.1, 0.3, y + 0.1, z - d / 2 + 0.24, B.inkoust);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) if (i !== 3 && i !== 4) zidle(k, -w / 2 + 0.36 + i * (w - 0.72) / 7, z + 0.12 + r * 0.24, y, Math.PI, B.strecha2);
  },
  telocvicna(k, y, w, d, z) {
    for (let i = 0; i < 5; i++) k.kvadr(0.24, 0.02, 0.5, -w / 2 + 0.6 + i * 0.44, y, z + 0.1, i % 2 ? B.modra : B.zelena); k.kvadr(0.4, 0.2, 0.18, w / 2 - 0.4, y, z - d / 2 + 0.25, B.drevo2);
    for (let i = 0; i < 6; i++) k.kvadr(0.9, 0.022, 0.03, -w / 2 + 0.6, y + 0.1 + i * 0.09, z - d / 2 + 0.07, B.drevo); 
  },
  ordinace(k, y, w, d, z) {
    k.kvadr(0.55, 0.05, 0.24, w / 2 - 0.4, y + 0.16, z - 0.08, B.modra); for (const a of [-0.2, 0.2]) k.kvadr(0.03, 0.16, 0.2, w / 2 - 0.4 + a, y, z - 0.08, B.seda);
    stul(k, 0.42, 0.22, -w / 2 + 0.34, z - 0.1, y); k.kvadr(0.18, 0.13, 0.02, -w / 2 + 0.34, y + 0.21, z - 0.15, B.inkoust); zidle(k, -w / 2 + 0.34, z + 0.14, y, Math.PI);
    k.kvadr(0.28, 0.42, 0.12, 0, y, z - d / 2 + 0.12, B.bila); kytka(k, -w / 2 + 0.12, z + d / 2 - 0.12, y);
  },
  urad(k, y, w, d, z) {
    stul(k, 0.6, 0.26, 0, z + 0.02, y); k.kvadr(0.2, 0.13, 0.02, -0.12, y + 0.21, z - 0.05, B.inkoust); k.kvadr(0.12, 0.03, 0.1, 0.18, y + 0.2, z + 0.03, B.bila); zidle(k, 0, z - 0.2, y);
    k.kvadr(0.7, 0.4, 0.02, 0.05, y + 0.32, z - d / 2 + 0.06, B.modra2); k.kvadr(0.3, 0.6, 0.12, -w / 2 + 0.22, y, z - d / 2 + 0.12, B.drevo2);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) k.kvadr(0.05, 0.13, 0.05, -w / 2 + 0.13 + i * 0.06, y + 0.04 + r * 0.19, z - d / 2 + 0.19, [B.okr, B.modra, B.zelena, B.papir2][(i + r) % 4], { r: 0 });
    kytka(k, w / 2 - 0.14, z + d / 2 - 0.14, y);
  },
  laborator(k, y, w, d, z) {
    k.kvadr(w - 0.3, 0.2, 0.2, 0, y, z - d / 2 + 0.16, B.bila); k.kvadr(w - 0.26, 0.02, 0.24, 0, y + 0.2, z - d / 2 + 0.16, B.seda); k.kvadr(0.9, 0.2, 0.24, -0.1, y, z + 0.16, B.bila); k.kvadr(0.94, 0.02, 0.28, -0.1, y + 0.2, z + 0.16, B.seda);
    for (let i = 0; i < 6; i++) k.valec(0.018, 0.018, 0.08, -0.4 + i * 0.05, y + 0.22, z + 0.16, [B.okr, B.modra3, B.zelena2][i % 3], { seg: 6 }); k.kvadr(0.26, 0.2, 0.18, 0.2, y + 0.22, z + 0.16, B.papir); k.kvadr(0.1, 0.08, 0.01, 0.2, y + 0.28, z + 0.255, B.modra);
    k.kvadr(0.22, 0.5, 0.2, w / 2 - 0.2, y, z + 0.05, B.bila);
  },
  nemocnice(k, y, w, d, z) {
    for (let i = 0; i < 4; i++) { const x = -w / 2 + 0.45 + i * (w - 0.9) / 3; k.kvadr(0.28, 0.12, 0.52, x, y + 0.05, z - 0.12, B.bila); k.kvadr(0.27, 0.05, 0.34, x, y + 0.16, z - 0.02, B.modra2); k.kvadr(0.2, 0.05, 0.1, x, y + 0.16, z - 0.3, B.papir); k.valec(0.01, 0.01, 0.42, x + 0.2, y, z - 0.3, B.seda, { seg: 5 }); }
  },
  pekarna(k, y, w, d, z) {
    k.kvadr(0.5, 0.46, 0.26, -w / 2 + 0.36, y, z - d / 2 + 0.19, B.strecha2); k.kvadr(0.26, 0.12, 0.02, -w / 2 + 0.36, y + 0.16, z - d / 2 + 0.33, B.okr); stul(k, 0.7, 0.26, 0.2, z + 0.08, y);
    for (let i = 0; i < 5; i++) k.koule(0.05, -0.04 + i * 0.12, y + 0.23, z + 0.08 + (i % 2) * 0.05, B.okr, { seg: 7, seg2: 5, sy: 0.7, sx: 1.3 });
  },
  knihovna(k, y, w, d, z) {
    for (const [x, zz] of [[-0.42, -0.36], [0.42, -0.36], [-0.5, 0.05]]) { k.kvadr(0.6, 0.44, 0.13, x, y, z + zz, B.drevo2); for (let r = 0; r < 2; r++) for (let i = 0; i < 7; i++) k.kvadr(0.055, 0.14, 0.04, x - 0.23 + i * 0.076, y + 0.05 + r * 0.2, z + zz + 0.07, [B.cervena, B.modra3, B.okr, B.zelena2, B.papir][(i * 3 + r) % 5], { r: 0 }); }
    k.valec(0.17, 0.17, 0.02, 0.4, y + 0.18, z + 0.16, B.drevo, { seg: 16 }); k.valec(0.02, 0.05, 0.18, 0.4, y, z + 0.16, B.drevo2, { seg: 6 }); zidle(k, 0.4, z + 0.38, y, Math.PI, B.zelena); zidle(k, 0.66, z + 0.16, y, -Math.PI / 2, B.zelena);
  },
};

const STENY = [B.stena, B.stena2, B.stena3, B.stena4], STRECHY = [B.strecha2, B.strecha, B.strecha3];

/**
 * Domek pro panenky. Vrací čtyři sady dílů: telo (stojí), celo (průčelí, sklápí se dolů),
 * viko (střecha, odklápí se dozadu), okna (svítí v tmavém režimu) a panty pro obojí.
 */
function domek(o) {
  const { w, h, d, z = -0.4, stena = B.stena, podlaha = B.podlaha, strecha = 'sedlo', bs = B.strecha2, dvere = 0, oken = 2, vnitrek = 'doma' } = o;
  const T = 0.05, y = 0.06, telo = new Dily(), celo = new Dily(), viko = new Dily(), okna = new Dily();
  telo.kvadr(w + 0.12, y, d + 0.12, 0, 0, z, B.papir2); telo.kvadr(w - 0.04, 0.012, d - 0.04, 0, y - 0.004, z, podlaha, { r: 0 });
  telo.kvadr(w, h, T, 0, y, z - d / 2 + T / 2, stena); for (const s of [-1, 1]) telo.kvadr(T, h, d, s * (w / 2 - T / 2), y, z, stena);
  const okno = (k, x, yy, zz, ww, hh, bokem = false) => {
    const [a, b] = bokem ? [T + 0.035, ww + 0.05] : [ww + 0.05, T + 0.035];
    k.kvadr(a, hh + 0.05, b, x, yy - 0.025, zz, B.bila, { r: 0 });
    okna.kvadr(bokem ? T + 0.05 : ww, hh, bokem ? ww : T + 0.05, x, yy, zz, '#bfe0ea', { r: 0 });
  };
  const pater = o.pater || 1, vp = h / pater;
  for (let p = 0; p < pater; p++) {
    const yy = y + p * vp + Math.min(0.26, vp * 0.36), hh = Math.min(0.26, vp * 0.42);
    for (const s of [-1, 1]) okno(telo, s * (w / 2 - T / 2), yy, z, Math.min(0.3, d * 0.3), hh, true);
    for (let i = 0; i < oken; i++) { const x = -w / 2 + w * (i + 0.5) / oken; okno(telo, x, yy, z - d / 2 + T / 2, 0.2, hh); }
  }
  // průčelí: vlastní počátek v dolní hraně, aby se mohlo sklopit
  celo.kvadr(w, h, T, 0, 0, 0, o.stenaCelo || stena);
  const oknaCela = [];
  for (let p = 0; p < pater; p++) for (let i = 0; i < oken; i++) {
    const x = -w / 2 + w * (i + 0.5) / oken;
    if (p === 0 && Math.abs(x - dvere) < 0.24) continue;
    const yy = p * vp + Math.min(0.24, vp * 0.36), hh = Math.min(0.28, vp * 0.44), ww = o.vyloha ? 0.34 : 0.21;
    celo.kvadr(ww + 0.05, hh + 0.05, T + 0.035, x, yy - 0.025, 0, B.bila, { r: 0 }); oknaCela.push([x, yy, ww, hh]);
    celo.kvadr(ww, hh, T + 0.05, x, yy, 0, '#bfe0ea', { r: 0 }); celo.kvadr(0.015, hh, T + 0.06, x, yy, 0, B.bila, { r: 0 });
    if (o.truhliky && p === 0) { celo.kvadr(ww + 0.06, 0.05, 0.07, x, yy - 0.08, 0.05, B.drevo2, { r: 0 }); for (let q = 0; q < 3; q++) celo.koule(0.035, x - 0.08 + q * 0.08, yy - 0.02, 0.06, [B.cervena, B.okr, B.zelena][q], { seg: 6, seg2: 4 }); }
  }
  celo.kvadr(0.27, 0.46, T + 0.02, dvere, 0, 0, B.bila, { r: 0 }); celo.kvadr(0.22, 0.43, T + 0.04, dvere, 0, 0, o.bDvere || B.modra3, { r: 0 }); celo.koule(0.014, dvere + 0.075, 0.2, T / 2 + 0.03, B.okr, { seg: 5, seg2: 4 });
  o.doCela?.(celo, h);
  // víko: počátek u zadní stěny nahoře
  viko.kvadr(w - 0.01, 0.03, d - 0.01, 0, 0, d / 2, '#ecdcbc', { r: 0 });
  if (strecha === 'sedlo') {
    const H = o.hreben || 0.42, pr = 0.12, L = Math.hypot(d / 2, H), al = Math.atan2(H, d / 2);
    viko.stit(d, H, w - 0.04, 0, 0.02, d / 2, o.stitBarva || stena);
    for (const s of [-1, 1]) {
      const Lp = L + pr, cz = d / 2 + s * (d / 4 + Math.cos(al) * pr / 2), cy = 0.05 + H / 2 - Math.sin(al) * pr / 2;
      viko.geom(gKvadr(w + 0.16, 0.055, Lp, 0.02), bs, { y: cy, z: cz, rx: s * al });
      for (let i = 1; i < 4; i++) { const u = i / 4 * Lp - Lp / 2; viko.geom(new THREE.BoxGeometry(w + 0.17, 0.02, 0.02), bs, { y: cy + 0.034 * Math.cos(al) - u * Math.sin(al), z: cz + s * u * Math.cos(al) + s * 0.034 * Math.sin(al), rx: s * al }); }
    }
    viko.tyc([-w / 2 - 0.05, H + 0.07, d / 2], [w / 2 + 0.05, H + 0.07, d / 2], 0.035, bs);
    if (o.komin !== false) { viko.kvadr(0.14, 0.36, 0.14, w * 0.28, H * 0.5, d * 0.3, B.lepenka); viko.kvadr(0.18, 0.04, 0.18, w * 0.28, H * 0.5 + 0.36, d * 0.3, B.papir2); }
  } else if (strecha === 'pila') {
    viko.kvadr(w + 0.06, 0.05, d + 0.06, 0, 0.02, d / 2, B.seda2);
    for (let i = 0; i < 3; i++) { const t = new THREE.Shape(); const ww = w / 3; t.moveTo(-ww / 2, 0); t.lineTo(ww / 2, 0); t.lineTo(-ww / 2, 0.26); t.closePath(); const g = new THREE.ExtrudeGeometry(t, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); viko.geom(g, i % 2 ? B.strecha : bs, { x: -w / 2 + ww * (i + 0.5), y: 0.06, z: d / 2 }); }
  } else {
    viko.kvadr(w + 0.1, 0.07, d + 0.1, 0, 0.02, d / 2, bs); for (const [a, b, x, zz] of [[w + 0.1, 0.05, 0, -0.025], [w + 0.1, 0.05, 0, d + 0.025], [0.05, d + 0.1, -w / 2 - 0.025, d / 2], [0.05, d + 0.1, w / 2 + 0.025, d / 2]]) viko.kvadr(a, 0.09, b, x, 0.07, zz, stena);
  }
  o.naStrechu?.(viko, d);
  if (pater > 1 && o.patra) for (let p = 0; p < pater; p++) { if (p) telo.kvadr(w - 0.08, 0.03, d - 0.08, 0, y + p * vp - 0.03, z, podlaha, { r: 0 }); VNITRKY[vnitrek](telo, y + p * vp, w - 0.1, d - 0.1, z); }
  else VNITRKY[vnitrek](telo, y, w - 0.1, d - 0.1, z);
  o.okolo?.(telo, okna);
  return { telo, celo, viko, okna, pantCela: [0, y, z + d / 2 - T / 2], pantVika: [0, y + h, z - d / 2], podlazi: vp, y, w, h, d, z };
}

const kriz = (k, x, y, z, m, b) => { k.kvadr(0.2 * m, 0.065 * m, 0.03, x, y - 0.032 * m, z, b, { r: 0 }); k.kvadr(0.065 * m, 0.2 * m, 0.032, x, y - 0.1 * m, z, b, { r: 0 }); };
const plot = (k, w, z, b = B.bila) => { for (const s of [-1, 1]) { k.kvadr(w * 0.32, 0.025, 0.02, s * w * 0.33, 0.12, z, b, { r: 0 }); for (let i = 0; i < 5; i++) k.kvadr(0.03, 0.17, 0.02, s * (w * 0.19 + i * w * 0.07), 0, z, b, { r: 0 }); } };

/** Stavby podle typu; i = pořadí místa (střídá barvy domků). */
const STAVBY = {
  dum: i => domek({
    w: 1.45 + (i % 3) * 0.08, h: 0.72, d: 1.05, stena: STENY[i % 4], bs: STRECHY[(i * 2 + (i >> 1)) % 3], dvere: i % 2 ? 0.34 : -0.34, oken: 3, truhliky: true, bDvere: [B.modra3, B.zelena2, B.strecha2][i % 3],
    okolo: (k) => { plot(k, 2.1, 1.12); strom(k, i % 2 ? -0.86 : 0.86, 0.72, 0.8, i % 3 === 0 ? 1 : 0); k.koule(0.12, i % 2 ? 0.88 : -0.88, 0.07, 0.8, B.zelena2, { seg: 8, seg2: 5 }); },
  }),
  bytovka: () => domek({ w: 1.95, h: 1.95, d: 0.95, pater: 3, patra: true, oken: 4, strecha: 'plocha', stena: B.stena3, bs: B.seda2, dvere: 0.24, naStrechu: (r) => { r.kvadr(0.4, 0.2, 0.3, -0.4, 0.09, 0.4, B.papir2); r.valec(0.012, 0.012, 0.4, 0.5, 0.09, 0.4, B.inkoust, { seg: 5 }); }, okolo: (k) => { strom(k, -0.95, 0.8, 0.85); strom(k, 0.98, 0.9, 0.7, 1); } }),
  skola: () => domek({ w: 2.1, h: 0.95, d: 1.15, oken: 5, stena: B.stena2, bs: B.strecha2, vnitrek: 'trida', hreben: 0.4, komin: false, naStrechu: (r, d) => { r.kvadr(0.3, 0.42, 0.3, 0, 0.3, d / 2, B.bila); r.valec(0, 0.26, 0.28, 0, 0.72, d / 2, B.strecha3, { seg: 4, ry: Math.PI / 4 }); r.valec(0.09, 0.09, 0.02, 0, 0.5, d / 2 + 0.16, B.okr, { rx: Math.PI / 2, seg: 14 }); }, okolo: (k) => { k.kvadr(0.9, 0.012, 0.5, 0.6, 0, 0.8, B.okr2, { r: 0 }); k.valec(0.015, 0.015, 0.8, -0.95, 0, 0.7, B.bila, { seg: 6 }); k.kvadr(0.24, 0.14, 0.01, -0.82, 0.64, 0.7, B.modra); } }),
  skolka: () => domek({ w: 1.8, h: 0.66, d: 1.05, oken: 4, stena: '#f6d9a8', bs: B.zelena2, vnitrek: 'skolka', dvere: -0.2, bDvere: B.cervena, okolo: (k) => { k.kvadr(0.5, 0.05, 0.4, 0.62, 0, 0.78, B.drevo); k.kvadr(0.42, 0.055, 0.32, 0.62, 0, 0.78, B.okr2, { r: 0 }); for (const s of [-1, 1]) k.tyc([-0.75 + s * 0.2, 0, 0.7], [-0.75 + s * 0.12, 0.42, 0.78], 0.014, B.modra3, 5); k.tyc([-0.87, 0.42, 0.78], [-0.63, 0.42, 0.78], 0.014, B.modra3, 5); k.kvadr(0.13, 0.02, 0.07, -0.75, 0.14, 0.78, B.cervena); } }),
  sokolovna: () => domek({ w: 3.4, h: 1.0, d: 1.2, oken: 6, stena: B.stena, bs: B.strecha, vnitrek: 'telocvicna', hreben: 0.5, komin: false, dvere: 0, doCela: (f) => { f.kvadr(0.5, 0.14, 0.06, 0, 0.62, 0.03, B.cervena); }, okolo: (k) => { strom(k, -1.95, 0.8, 0.9, 1); strom(k, 1.95, 0.8, 0.9); } }),
  dilna: () => domek({ w: 2.9, h: 0.8, d: 1.2, oken: 4, stena: '#d9b98a', bs: B.strecha, vnitrek: 'dilna', dvere: 0, bDvere: B.drevo2, okolo: (k) => { for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) k.valec(0.075, 0.075, 0.7, 1.35 + (i + r / 2) * 0.15, 0.07 + r * 0.13 - 0.35, 0.78, i % 2 ? B.drevo : B.drevo2, { rx: Math.PI / 2, seg: 8 }); k.kvadr(0.5, 0.18, 0.3, -1.2, 0, 0.8, B.drevo); } }),
  tovarna: () => domek({ w: 1.95, h: 0.82, d: 1.25, oken: 3, strecha: 'pila', stena: '#d8c7b2', bs: B.strecha3, vnitrek: 'stroje', dvere: 0.32, bDvere: B.okr, okolo: (k) => { k.valec(0.08, 0.13, 1.9, 0.98, 0, -0.95, B.strecha2, { seg: 12 }); k.valec(0.1, 0.1, 0.08, 0.98, 1.86, -0.95, B.papir, { seg: 12 }); k.kvadr(0.26, 0.2, 0.24, -0.8, 0, 0.75, B.drevo); k.kvadr(0.22, 0.16, 0.2, -0.76, 0.2, 0.75, B.lepenka); } }),
  obchod: () => domek({ w: 1.95, h: 0.72, d: 1.15, oken: 4, vyloha: true, strecha: 'plocha', stena: B.stena, bs: B.zelena2, vnitrek: 'obchod', dvere: -0.72, bDvere: B.zelena2, doCela: (f) => { for (let i = 0; i < 9; i++) f.kvadr(0.2, 0.025, 0.26, -0.8 + i * 0.2, 0.55, 0.13, i % 2 ? B.cervena : B.bila, { rx: 0.35, r: 0 }); }, naStrechu: (r, d) => { r.kvadr(1.0, 0.2, 0.06, 0.1, 0.12, d - 0.04, B.zelena2); r.koule(0.13, 0.1, 0.42, d - 0.04, B.cervena); }, okolo: (k) => { for (let i = 0; i < 3; i++) { k.kvadr(0.26, 0.11, 0.2, 0.1 + i * 0.32, 0, 0.62, B.drevo2); for (let q = 0; q < 3; q++) k.koule(0.045, 0.03 + i * 0.32 + q * 0.07, 0.13, 0.62, [B.cervena, B.okr, B.zelena][i], { seg: 6, seg2: 4 }); } } }),
  hospoda: () => domek({ w: 1.6, h: 0.76, d: 1.1, z: -0.45, oken: 3, stena: '#eed3a0', bs: B.strecha2, vnitrek: 'hospoda', bDvere: B.drevo2, hreben: 0.5, doCela: (f) => { f.kvadr(0.03, 0.03, 0.24, 0.62, 0.62, 0.12, B.inkoust, { r: 0 }); f.valec(0.07, 0.06, 0.14, 0.62, 0.45, 0.22, B.okr, { seg: 9 }); f.valec(0.075, 0.075, 0.04, 0.62, 0.59, 0.22, B.bila, { seg: 9 }); }, okolo: (k) => { for (const x of [-0.7, 0.66]) { k.valec(0.15, 0.15, 0.02, x, 0.2, 0.72, B.drevo, { seg: 12 }); k.valec(0.014, 0.014, 0.62, x, 0, 0.72, B.seda, { seg: 5 }); k.valec(0.01, 0.34, 0.14, x, 0.58, 0.72, x < 0 ? B.cervena : B.okr, { seg: 8 }); } } }),
  sal: () => domek({ w: 3.3, h: 1.1, d: 1.25, oken: 6, stena: '#e9d7de', bs: B.strecha3, vnitrek: 'sal', hreben: 0.5, komin: false, dvere: 0, bDvere: B.cervena, doCela: (f, h) => { f.kvadr(0.9, 0.2, 0.05, 0, h - 0.32, 0.03, B.inkoust); for (let i = 0; i < 7; i++) f.koule(0.02, -0.38 + i * 0.127, h - 0.08, 0.05, B.okr, { seg: 5, seg2: 4 }); f.kvadr(0.7, 0.03, 0.3, 0, 0.52, 0.15, B.cervena); }, okolo: (k) => { for (const s of [-1, 1]) { k.valec(0.09, 0.09, 0.5, s * 1.85, 0, 0.75, B.papir, { seg: 10 }); k.kvadr(0.13, 0.2, 0.01, s * 1.85, 0.2, 0.84, s < 0 ? B.okr : B.modra, { r: 0 }); } } }),
  knihovna: () => domek({ w: 1.8, h: 0.85, d: 1.1, oken: 3, stena: B.stena4, bs: B.strecha2, vnitrek: 'knihovna', bDvere: B.drevo2, hreben: 0.36, komin: false, okolo: (k) => { k.kvadr(0.4, 0.04, 0.14, 0.72, 0.13, 0.75, B.drevo); k.kvadr(0.03, 0.13, 0.12, 0.58, 0, 0.75, B.seda); k.kvadr(0.03, 0.13, 0.12, 0.86, 0, 0.75, B.seda); strom(k, -0.85, 0.85, 0.75); } }),
  pekarna: () => domek({ w: 1.5, h: 0.74, d: 1.05, oken: 3, stena: '#f8e3bd', bs: B.strecha2, vnitrek: 'pekarna', bDvere: B.strecha2, doCela: (f) => { f.kvadr(0.5, 0.2, 0.03, 0, 0.52, 0.04, B.drevo2); f.koule(0.08, 0, 0.62, 0.08, B.okr, { sx: 1.6, sy: 0.7, seg: 10 }); }, okolo: (k) => { k.kvadr(0.44, 0.16, 0.26, 0.72, 0.04, 0.8, B.bila); k.kvadr(0.2, 0.12, 0.24, 0.62, 0.2, 0.8, B.modra2); } }),
  hygiena: () => domek({ w: 2.0, h: 0.98, d: 1.1, z: -0.5, oken: 5, stena: B.papir, bs: B.strecha3, vnitrek: 'urad', bDvere: B.drevo2, hreben: 0.36, komin: false, naStrechu: (r, d) => { r.geom((() => { const t = new THREE.Shape(); t.moveTo(-0.75, 0); t.lineTo(0.75, 0); t.lineTo(0, 0.34); t.closePath(); const g = new THREE.ExtrudeGeometry(t, { depth: 0.24, bevelEnabled: false }); return g; })(), B.bila, { y: 0.02, z: d - 0.02 }); r.valec(0.1, 0.1, 0.03, 0, 0.11, d + 0.23, B.okr, { rx: Math.PI / 2, seg: 16 }); }, okolo: (k) => { k.kvadr(1.7, 0.05, 0.4, 0, 0, 0.26, B.bila); for (const x of [-0.62, -0.22, 0.22, 0.62]) k.valec(0.045, 0.055, 0.93, x, 0.05, 0.2, B.bila, { seg: 10 }); k.kvadr(1.55, 0.05, 0.16, 0, 0.97, 0.2, B.bila); k.kvadr(0.5, 0.14, 0.24, 0.75, 0.05, 0.85, B.bila); k.kvadr(0.28, 0.11, 0.22, 0.72, 0.19, 0.85, B.modra2); k.kvadr(0.5, 0.03, 0.245, 0.75, 0.1, 0.85, B.okr, { r: 0 }); } }),
  laborator: () => domek({ w: 1.9, h: 0.9, d: 1.15, oken: 4, vyloha: true, strecha: 'plocha', stena: '#e9eeea', bs: B.seda2, podlaha: B.podlaha2, vnitrek: 'laborator', dvere: 0, bDvere: B.modra3, doCela: (f) => { f.kvadr(1.9, 0.08, 0.03, 0, 0.72, 0.03, B.modra, { r: 0 }); }, naStrechu: (r) => { r.valec(0.05, 0.18, 0.26, -0.5, 0.1, 0.55, B.modra2, { seg: 12 }); r.valec(0.045, 0.045, 0.16, -0.5, 0.36, 0.55, B.modra2, { seg: 10 }); r.valec(0.06, 0.06, 0.02, -0.5, 0.52, 0.55, B.inkoust, { seg: 10 }); r.kvadr(0.4, 0.18, 0.3, 0.45, 0.1, 0.5, B.bila); } }),
  ordinace: () => domek({ w: 1.6, h: 0.76, d: 1.1, oken: 3, stena: '#f6ecd9', bs: B.strecha2, vnitrek: 'ordinace', truhliky: true, komin: false, naStrechu: (r, d) => { r.valec(0.16, 0.16, 0.04, 0, 0.36, d * 0.86, B.bila, { rx: 1.2, seg: 16 }); kriz(r, 0, 0.42, d * 0.93, 0.95, B.zelena2); }, okolo: (k) => { strom(k, -0.85, 0.8, 0.7); k.kvadr(0.4, 0.04, 0.13, 0.7, 0.13, 0.75, B.drevo); } }),
  'detska-ordinace': () => domek({ w: 1.5, h: 0.72, d: 1.05, oken: 3, stena: '#f3d9cf', bs: B.modra3, vnitrek: 'ordinace', dvere: -0.4, bDvere: B.okr, komin: false, naStrechu: (r, d) => { r.valec(0.15, 0.15, 0.04, 0, 0.34, d * 0.86, B.bila, { rx: 1.2, seg: 16 }); kriz(r, 0, 0.4, d * 0.93, 0.9, B.zelena2); }, okolo: (k) => { k.koule(0.08, 0.5, 0.08, 0.75, B.okr); k.kvadr(0.12, 0.12, 0.12, 0.75, 0, 0.8, B.modra); k.kvadr(0.12, 0.12, 0.12, 0.72, 0.12, 0.8, B.zelena); } }),
  nemocnice: () => domek({ w: 3.7, h: 1.35, d: 1.25, pater: 2, oken: 7, strecha: 'plocha', stena: '#edf0ea', bs: B.seda2, podlaha: B.podlaha2, vnitrek: 'nemocnice', dvere: 0, naStrechu: (r, d) => { r.kvadr(0.7, 0.5, 0.08, 0, 0.1, d - 0.06, B.bila); kriz(r, 0, 0.36, d, 1.7, B.zelena2); r.valec(0.4, 0.4, 0.03, -1.2, 0.09, 0.6, B.modra2, { seg: 18 }); }, doCela: (f) => { f.kvadr(0.9, 0.05, 0.4, 0, 0.54, 0.2, B.modra3); }, okolo: (k) => { k.kvadr(0.62, 0.22, 0.28, 1.35, 0.05, 0.82, B.bila); k.kvadr(0.2, 0.15, 0.26, 1.72, 0.05, 0.82, B.bila); k.kvadr(0.62, 0.05, 0.285, 1.35, 0.13, 0.82, B.okr, { r: 0 }); k.kvadr(0.1, 0.04, 0.16, 1.45, 0.27, 0.82, B.modra, { r: 0 }); strom(k, -1.95, 0.8, 0.9); } }),
  vodarna: () => { const k = new Dily(); k.valec(0.14, 0.22, 1.5, -0.3, 0, -0.3, B.papir, { seg: 14 }); k.valec(0.52, 0.16, 0.28, -0.3, 1.5, -0.3, B.papir2, { seg: 18 }); k.valec(0.52, 0.52, 0.46, -0.3, 1.78, -0.3, B.modra, { seg: 18 }); k.valec(0.535, 0.535, 0.06, -0.3, 1.94, -0.3, B.bila, { seg: 18 }); k.valec(0.02, 0.58, 0.26, -0.3, 2.24, -0.3, B.strecha3, { seg: 18 }); k.kvadr(0.7, 0.4, 0.55, 0.62, 0, -0.5, B.stena2); k.stit(0.66, 0.24, 0.8, 0.62, 0.4, -0.5, B.strecha2); k.valec(0.42, 0.45, 0.12, 0.4, 0, 0.55, B.papir, { seg: 18 }); k.valec(0.36, 0.36, 0.02, 0.4, 0.11, 0.55, B.modra, { seg: 18 }); strom(k, -0.8, 0.7, 0.8, 1); return { telo: k }; },
  hriste: () => { const k = new Dily(); k.kvadr(4.4, 0.02, 2.2, 0, 0, 0, '#a9c08a', { r: 0 }); for (let i = 0; i < 4; i++) k.kvadr(0.55, 0.004, 2.2, -1.65 + i * 1.1, 0.02, 0, '#b7cc99', { r: 0 }); for (const [w, d, x, z] of [[4.1, 0.03, 0, -1], [4.1, 0.03, 0, 1], [0.03, 2, -2.05, 0], [0.03, 2, 2.05, 0], [0.03, 2, 0, 0], [0.4, 0.03, -1.85, -0.4], [0.4, 0.03, -1.85, 0.4], [0.03, 0.8, -1.65, 0], [0.4, 0.03, 1.85, -0.4], [0.4, 0.03, 1.85, 0.4], [0.03, 0.8, 1.65, 0]]) k.kvadr(w, 0.006, d, x, 0.024, z, B.bila, { r: 0 }); k.geom(new THREE.TorusGeometry(0.32, 0.013, 4, 24), B.bila, { y: 0.03, rx: Math.PI / 2 }); for (const s of [-1, 1]) { k.tyc([s * 2.05, 0, -0.3], [s * 2.05, 0.36, -0.3], 0.018, B.bila, 6).tyc([s * 2.05, 0, 0.3], [s * 2.05, 0.36, 0.3], 0.018, B.bila, 6).tyc([s * 2.05, 0.36, -0.3], [s * 2.05, 0.36, 0.3], 0.018, B.bila, 6); } k.koule(0.06, 0.3, 0.08, 0.2, B.bila); for (let i = 0; i < 3; i++) k.kvadr(1.4, 0.06 + i * 0.07, 0.1, 0, 0, -1.12 - i * 0.02, B.drevo); return { telo: k }; },
  park: () => { const k = new Dily(); k.kvadr(4.5, 0.02, 2.3, 0, 0, 0, '#bcd09c', { r: 0 }); k.kvadr(4.4, 0.012, 0.24, 0, 0.016, 0.45, B.chodnik, { ry: 0.1, r: 0 }); k.kvadr(0.24, 0.012, 2.2, 0.8, 0.017, 0, B.chodnik, { ry: -0.15, r: 0 }); k.valec(0.62, 0.66, 0.06, -1.1, 0.01, -0.3, B.papir2, { seg: 22, sx: 1.2 }); k.valec(0.55, 0.55, 0.02, -1.1, 0.055, -0.3, B.modra, { seg: 22, sx: 1.2 }); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.valec(0.025, 0.025, 0.5, 1.6 + a * 0.24, 0, -0.45 + b * 0.24, B.bila, { seg: 6 }); k.valec(0.36, 0.38, 0.05, 1.6, 0.01, -0.45, B.drevo, { seg: 10 }); k.valec(0.02, 0.48, 0.3, 1.6, 0.5, -0.45, B.strecha2, { seg: 10 }); for (const [x, z, ry] of [[-0.2, 0.75, 0], [-1.8, 0.75, 0], [0.4, -0.55, 1.5]]) { k.kvadr(0.4, 0.04, 0.13, x, 0.13, z, B.drevo, { ry }); k.kvadr(0.34, 0.13, 0.05, x, 0, z, B.seda, { ry, r: 0 }); } for (const [x, z, m, t] of [[-2.0, -0.9, 1.1, 0], [-1.95, 0.35, 0.9, 1], [-0.25, -0.8, 1.15, 0], [0.4, 0.95, 0.8, 1], [2.05, 0.75, 1.1, 0], [2.1, -0.85, 0.9, 1], [1.2, 0.85, 0.85, 0]]) strom(k, x, z, m, t); return { telo: k }; },
  zastavka: () => { const k = new Dily(); k.kvadr(2.1, 0.03, 0.9, 0, 0, 0.62, B.chodnik); k.kvadr(1.2, 0.05, 0.5, 0, 0.68, 0.45, B.modra3); k.kvadr(1.14, 0.62, 0.03, 0, 0.05, 0.22, B.modra2); for (const s of [-1, 1]) k.kvadr(0.04, 0.66, 0.04, s * 0.55, 0.03, 0.66, B.seda); k.kvadr(0.9, 0.04, 0.16, 0, 0.18, 0.34, B.drevo); k.valec(0.014, 0.014, 0.8, 0.86, 0, 0.75, B.seda, { seg: 6 }); k.valec(0.12, 0.12, 0.02, 0.86, 0.72, 0.76, B.okr, { rx: Math.PI / 2, seg: 14 }); k.kvadr(1.5, 0.45, 0.45, -0.05, 0.1, 1.55, B.okr); k.kvadr(1.4, 0.16, 0.46, -0.05, 0.32, 1.55, B.modra2, { r: 0 }); k.kvadr(1.52, 0.05, 0.46, -0.05, 0.54, 1.55, B.bila); for (const x of [-0.55, 0.45]) for (const z of [1.33, 1.77]) k.valec(0.1, 0.1, 0.05, x, 0.055, z, B.inkoust, { rx: Math.PI / 2, seg: 10 }); strom(k, -0.85, -0.5, 1.0); strom(k, -0.3, -0.75, 0.9, 1); strom(k, 0.55, -0.6, 1.1); return { telo: k }; },
};
export const TYPY_STAVEB = Object.freeze(Object.keys(STAVBY));
export const postavMisto = (typ, i) => STAVBY[typ](i);

// ---------- deska města ----------

export function postavDesku(data) {
  const k = new Dily(), [W, H] = data.deska, zs = -0.05;
  k.kvadr(W + 0.6, 0.5, H + 0.6, 0, -0.62, zs, B.lepenka, { r: 0.12 });
  k.kvadr(W, 0.14, H, 0, -0.145, zs, B.trava, { r: 0.05 });
  for (const z of data.ulice.z) { k.kvadr(W, 0.012, 1.0, 0, -0.008, z, B.chodnik, { r: 0 }); k.kvadr(W, 0.014, 0.7, 0, -0.004, z, B.cesta, { r: 0 }); }
  const od = data.ulice.z[0], po = data.ulice.z[data.ulice.z.length - 1];
  for (const x of data.ulice.x) { k.kvadr(1.0, 0.012, po - od, x, -0.007, (od + po) / 2, B.chodnik, { r: 0 }); k.kvadr(0.7, 0.014, po - od + 0.7, x, -0.0035, (od + po) / 2, B.cesta, { r: 0 }); }
  const kriz = x => data.ulice.x.some(u => Math.abs(u - x) < 0.6), krizZ = z => data.ulice.z.some(u => Math.abs(u - z) < 0.6);
  for (const z of data.ulice.z) for (let x = -W / 2 + 0.4; x < W / 2; x += 0.8) if (!kriz(x)) k.kvadr(0.32, 0.003, 0.035, x, 0.0105, z, B.bila, { r: 0 });
  for (const x of data.ulice.x) for (let z = od + 0.4; z < po; z += 0.8) if (!krizZ(z)) k.kvadr(0.035, 0.003, 0.32, x, 0.011, z, B.bila, { r: 0 });
  for (const m of data.mista) { const w = (m.sirka || 1) === 2 ? 4.7 : 2.28; k.kvadr(w, 0.02, 2.4, m.pozice[0], -0.012, m.pozice[1], '#dfdcb8', { r: 0 }); if (!['park', 'hriste', 'vodarna'].includes(m.typ)) k.kvadr(0.3, 0.012, 1.1, m.pozice[0], 0.002, m.pozice[1] + 0.7, B.chodnik, { r: 0 }); }
  // stromy v prolukách a lampy na nárožích
  for (const x of [-11.35, -3.0, 3.0, 11.35, -8.9, 8.9]) for (const z of [-8.55, -5.0, -1.6]) if (z !== -1.6 || Math.abs(x) > 11) strom(k, x, z, 0.75 + ((x * 7 + z * 3) % 3 + 3) % 3 * 0.12, (Math.round(x + z) & 1));
  for (const x of data.ulice.x) for (const z of data.ulice.z) { k.valec(0.018, 0.028, 0.8, x + 0.6, 0, z + 0.6, B.inkoust, { seg: 6 }); k.valec(0.05, 0.08, 0.1, x + 0.6, 0.78, z + 0.6, B.okr2, { seg: 8 }); }
  // auta
  const auto = (x, z, svisle, b) => { const o = { ry: svisle ? Math.PI / 2 : 0 }; k.kvadr(0.52, 0.14, 0.26, x, 0.07, z, b, o); k.kvadr(0.28, 0.12, 0.23, x, 0.2, z, B.modra2, o); for (const a of [-0.16, 0.16]) for (const c of [-0.13, 0.13]) k.valec(0.055, 0.055, 0.04, x + (svisle ? c : a), 0.035, z + (svisle ? a : c), B.inkoust, { ...(svisle ? { rz: Math.PI / 2 } : { rx: Math.PI / 2 }), seg: 8 }); };
  auto(-3.4, -5.48, false, B.modra3); auto(7.4, -1.98, false, B.zelena2); auto(-9.2, 1.52, false, B.okr); auto(5.78, -4, true, B.papir); auto(2.8, 5.02, false, B.strecha2); auto(-5.78, 6.2, true, B.modra);
  return k;
}

// ---------- postavičky ----------

/** Části figurky jako geometrie pro InstancedMesh: oblečení a vlasy barví instance, zbytek je společný. */
export function dilyPostavy() {
  const bily = '#ffffff', satek = new Dily(), telo = new Dily(), h = 0.375;
  satek.soustruh([[0, 0.15], [0.078, 0.15], [0.082, 0.17], [0.08, 0.27], [0.062, 0.32], [0.03, 0.345], [0, 0.35]], 0, 0, 0, bily, { seg: 10 });
  for (const s of [-1, 1]) {
    satek.tyc([s * 0.076, 0.305, 0], [s * 0.098, 0.215, 0.012], 0.023, bily, 6);
    telo.koule(0.025, s * 0.1, 0.18, 0.02, B.plet, { seg: 7, seg2: 5 });
    telo.tyc([s * 0.037, 0.045, 0], [s * 0.037, 0.15, 0], 0.031, '#5b6a78', 6).koule(0.036, s * 0.037, 0.02, 0.016, B.inkoust, { seg: 7, seg2: 4, sy: 0.6, sz: 1.3 });
    telo.koule(0.0105, s * 0.034, h + 0.052, 0.087, B.inkoust, { seg: 5, seg2: 4 });
  }
  telo.koule(0.093, 0, h + 0.045, 0, B.plet, { seg: 14, seg2: 9, sy: 1.05 }).koule(0.012, 0, h + 0.03, 0.092, B.plet2, { seg: 6, seg2: 4 });
  const cepice = () => new Dily().koule(0.1, 0, h + 0.055, -0.008, bily, { seg: 13, seg2: 6, th: 1.5, rx: -0.4 });
  return {
    satek: satek.geometrie(), telo: telo.geometrie(),
    vlasy: { kratke: cepice().geometrie(), drdol: cepice().koule(0.044, 0, h + 0.155, -0.04, bily, { seg: 8, seg2: 6 }).geometrie(), dlouhe: cepice().koule(0.092, 0, h + 0.01, -0.034, bily, { seg: 10, seg2: 7, sy: 1.25 }).geometrie() },
  };
}

/** Značky stavů nad hlavou nebo střechou. Každá má jiný tvar, barva je jen doplněk. */
export function znacky() {
  const nemocny = new Dily().koule(0.09, 0, 0, 0, B.cervena, { seg: 12, seg2: 8 });
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0], [0, 0.7, 0.7], [0, -0.7, 0.7]]) nemocny.tyc([x * 0.08, y * 0.08, z * 0.08], [x * 0.13, y * 0.13, z * 0.13], 0.012, B.cervena, 5).koule(0.024, x * 0.14, y * 0.14, z * 0.14, B.cervena, { seg: 6, seg2: 4 });
  const deska = (k, b) => k.kvadr(0.3, 0.32, 0.03, 0, -0.16, 0, b, { r: 0.02 }).kvadr(0.26, 0.28, 0.034, 0, -0.14, 0, B.bila, { r: 0 });
  const izolace = deska(new Dily(), B.cervena); izolace.kvadr(0.13, 0.21, 0.05, 0, -0.12, 0, B.okr, { r: 0 }).koule(0.014, 0.04, -0.02, 0.03, B.inkoust, { seg: 6, seg2: 4 });
  const karantena = deska(new Dily(), B.okr); karantena.kvadr(0.15, 0.1, 0.05, 0, -0.11, 0, B.inkoust, { r: 0 });
  { const t = new THREE.Shape(); t.moveTo(-0.11, 0); t.lineTo(0.11, 0); t.lineTo(0, 0.1); t.closePath(); const g = new THREE.ExtrudeGeometry(t, { depth: 0.05, bevelEnabled: false }); g.translate(0, 0, -0.025); karantena.geom(g, B.inkoust, { y: -0.01 }); }
  const test = new Dily().valec(0.045, 0.045, 0.2, 0, -0.1, 0, B.modra2, { seg: 10 }).valec(0.047, 0.047, 0.09, 0, -0.11, 0, B.modra3, { seg: 10 }).valec(0.055, 0.055, 0.04, 0, 0.1, 0, B.modra3, { seg: 10 });
  const kontakt = new Dily().geom(new THREE.OctahedronGeometry(0.1), B.okr, { sy: 1.25 });
  const zdravy = new Dily().tyc([-0.08, 0, 0], [-0.02, -0.07, 0], 0.024, B.zelena2, 6).tyc([-0.02, -0.07, 0], [0.1, 0.08, 0], 0.024, B.zelena2, 6);
  return Object.fromEntries(Object.entries({ nemocny, izolace, karantena, test, kontakt, zdravy }).map(([k, v]) => [k, v.geometrie()]));
}
