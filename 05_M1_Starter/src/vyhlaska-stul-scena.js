// Scéna vyjednávacího stolu (three.js). Načítá se líně z src/vyhlaska-stul.js.
// Barvy z tokenů webu (světlý i tmavý režim), ploché stínování jako ve 3D městě kurzu.
// Peníze: mince = 1 mld Kč, sloupec = nejvýš 10 mld, obrys = kolik chybí do požadavku.

import * as THREE from './vendor/three.module.min.js';
import { barvaZTextu, smichej, rozmistiStitky } from './kurz-mesto.js';
import { ROZESAZENI, VEDLE, KRATCE, ZNACKA, mistaKolem, sloupce } from './vyhlaska-stul.js';

const STUL_Y = 0.92;
const MINCE_R = 0.2;
const MINCE_V = 0.1; // výška jedné miliardy
const ZENY = new Set(['akutni_luzkova', 'prakticti', 'stomatologie', 'gynekologie', 'laboratore', 'domaci_pece', 'leky']);
const PLAST = new Set(['akutni_luzkova', 'prakticti', 'stomatologie', 'gynekologie', 'ambulantni_specialiste', 'domaci_pece', 'fyzioterapie', 'laboratore', 'leky']);
const VESTA = new Set(['zzs', 'doprava']);

// Postoje: vstoj = výška těla, vzad = odsunutí židle, naklon trupu, ruce (úhel dopředu), rozpažení, hlava.
const POSTOJE = {
  none: { vstoj: 0, vzad: 0, naklon: 0.06, ruce: 1.15, roz: 0.1, hlava: 0, cedule: 0, papir: 0 },
  agree: { vstoj: 0, vzad: 0, naklon: 0.24, ruce: 1.25, roz: 0.05, hlava: 0.25, cedule: 0, papir: 1 },
  boost: { vstoj: 0.34, vzad: 0.12, naklon: 0, ruce: 2.75, roz: 0.35, hlava: -0.15, cedule: 0, papir: 1 },
  grudging: { vstoj: 0, vzad: 0.1, naklon: -0.16, ruce: 0.85, roz: -0.42, hlava: 0.18, cedule: 0, papir: 1 },
  no_deal: { vstoj: 0, vzad: 0.62, naklon: -0.26, ruce: 0.5, roz: -0.5, hlava: -0.05, cedule: 0, papir: 0 },
  protest: { vstoj: 0.38, vzad: 0.45, naklon: 0.08, ruce: 2.5, roz: 0.12, hlava: -0.1, cedule: 1, papir: 0 },
};

const rgb = (...c) => c.map(v => v / 255); // tokeny webu i smichej počítají v rozsahu 0 až 1

function nactiBarvy(el) {
  const cs = getComputedStyle(el);
  const cti = (j, n) => (barvaZTextu(cs.getPropertyValue(j)) || barvaZTextu(n)).slice(0, 3);
  const paper = cti('--paper', '#fbf8f1'), paper2 = cti('--paper2', '#f3eee2'), ink = cti('--ink', '#1f1a14');
  const red = cti('--red', '#b8361e'), good = cti('--good', '#2f6b1f'), warn = cti('--warn', '#a05a08');
  const tma = paper[0] + paper[1] + paper[2] < ink[0] + ink[1] + ink[2];
  return {
    tma,
    podlaha: smichej(paper2, ink, tma ? 0.06 : 0.05),
    stul: tma ? smichej(paper, warn, 0.42) : smichej(smichej(warn, paper, 0.42), ink, 0.12),
    hrana: tma ? smichej(paper, warn, 0.24) : smichej(smichej(warn, paper, 0.2), ink, 0.38),
    zidle: smichej(paper, ink, tma ? 0.24 : 0.6),
    plast: tma ? smichej(paper, ink, 0.86) : smichej(paper, [1, 1, 1], 0.6),
    oblek: smichej(paper, ink, tma ? 0.46 : 0.74),
    vesta: tma ? warn : smichej(warn, rgb(255, 170, 60), 0.6),
    papir: tma ? smichej(paper, ink, 0.9) : [1, 1, 1],
    mince: smichej(warn, rgb(255, 205, 100), tma ? 0.35 : 0.72),
    obrys: smichej(paper2, ink, 0.55),
    cedule: red, podpis: good, vyber: red, ink,
    kuze: [rgb(241, 205, 176), rgb(226, 180, 147), rgb(203, 152, 118)],
    vlasy: [rgb(58, 42, 32), rgb(122, 82, 48), rgb(176, 168, 158), rgb(35, 30, 30)],
  };
}

const naBarvu = (c, cil = new THREE.Color()) => cil.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

export async function spustStul(plocha, { pohyb = true, naVyber = () => {}, naChybu = () => {} } = {}) {
  const platno = plocha.querySelector('canvas');
  const vrstva = plocha.querySelector('[data-stitky]');
  const renderer = new THREE.WebGLRenderer({ canvas: platno, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scena = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  const svet = new THREE.Group();
  scena.add(svet);

  const uzke = plocha.clientWidth < 560;
  const RX = uzke ? 3.75 : 5.3;
  const RZ = uzke ? 4.7 : 3.55;

  // ---------- materiály ----------
  const mat = {};
  const novy = (j, o = {}) => (mat[j] = new THREE.MeshLambertMaterial({ flatShading: true, ...o }));
  for (const j of ['podlaha', 'stul', 'hrana', 'zidle', 'plast', 'oblek', 'vesta', 'papir', 'mince', 'cedule', 'podpis']) novy(j);
  for (let i = 0; i < 3; i++) novy(`kuze${i}`);
  for (let i = 0; i < 4; i++) novy(`vlasy${i}`);
  mat.obrys = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false });
  mat.obrysCara = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.75 });
  mat.vyber = new THREE.MeshBasicMaterial();
  const okoli = new THREE.HemisphereLight(0xffffff, 0x998877, 1.5);
  const slunce = new THREE.DirectionalLight(0xffffff, 2.1);
  slunce.position.set(-5, 11, 6);
  slunce.castShadow = true;
  slunce.shadow.mapSize.set(1024, 1024);
  Object.assign(slunce.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 26 });
  slunce.shadow.bias = -0.0015;
  scena.add(okoli, slunce);
  const obarvi = () => {
    const b = nactiBarvy(plocha);
    for (const j of ['podlaha', 'stul', 'hrana', 'zidle', 'plast', 'oblek', 'vesta', 'papir', 'mince', 'cedule', 'podpis', 'vyber']) naBarvu(b[j], mat[j].color);
    b.kuze.forEach((c, i) => naBarvu(c, mat[`kuze${i}`].color));
    b.vlasy.forEach((c, i) => naBarvu(c, mat[`vlasy${i}`].color));
    naBarvu(b.obrys, mat.obrys.color);
    naBarvu(b.obrys, mat.obrysCara.color);
    okoli.intensity = b.tma ? 1.1 : 1.5;
    slunce.intensity = b.tma ? 1.5 : 2.1;
  };
  obarvi();

  const sit = (g, m, stin = true) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = stin; o.receiveShadow = true;
    return o;
  };
  const elipsa = (rx, rz, v, m) => {
    const o = sit(new THREE.CylinderGeometry(1, 1, v, 56), m);
    o.scale.set(rx, 1, rz);
    return o;
  };

  // ---------- místnost a stůl ----------
  const podlaha = elipsa(RX + 3.2, RZ + 2.6, 0.004, mat.podlaha);
  podlaha.castShadow = false; podlaha.position.y = -0.002;
  const deska = elipsa(RX - 0.55, RZ - 0.55, 0.1, mat.stul);
  deska.position.y = STUL_Y - 0.05;
  const lem = elipsa(RX - 0.5, RZ - 0.5, 0.07, mat.hrana);
  lem.position.y = STUL_Y - 0.13;
  const noha = elipsa((RX - 0.55) * 0.55, (RZ - 0.55) * 0.55, STUL_Y - 0.16, mat.hrana);
  noha.position.y = (STUL_Y - 0.16) / 2;
  svet.add(podlaha, deska, lem, noha);

  // místo ministra: prázdná židle a desky s vyhláškou, dívá se z něj hráč
  const zidleGeom = { sedak: new THREE.BoxGeometry(0.56, 0.08, 0.52), operka: new THREE.BoxGeometry(0.56, 0.72, 0.08), noha: new THREE.CylinderGeometry(0.05, 0.16, 0.46, 6) };
  const postavZidli = () => {
    const g = new THREE.Group();
    const s = sit(zidleGeom.sedak, mat.zidle); s.position.y = 0.5;
    const o = sit(zidleGeom.operka, mat.zidle); o.position.set(0, 0.9, -0.26);
    const n = sit(zidleGeom.noha, mat.zidle); n.position.y = 0.23;
    g.add(s, o, n);
    return g;
  };
  const desky = sit(new THREE.BoxGeometry(0.62, 0.03, 0.46), mat.papir);
  desky.position.set(0, STUL_Y + 0.015, RZ - 1.0);
  const pero = sit(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 5), mat.cedule);
  pero.rotation.set(0, 0.5, Math.PI / 2); pero.position.set(0.1, STUL_Y + 0.05, RZ - 1.0);
  svet.add(desky, pero);

  // ---------- zástupci ----------
  const G = {
    trup: new THREE.CylinderGeometry(0.2, 0.27, 0.62, 8), krk: new THREE.CylinderGeometry(0.07, 0.08, 0.1, 6),
    hlava: new THREE.IcosahedronGeometry(0.2, 1), vlasy: new THREE.SphereGeometry(0.215, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
    drdol: new THREE.IcosahedronGeometry(0.1, 0), ruka: new THREE.BoxGeometry(0.1, 0.5, 0.11), dlan: new THREE.IcosahedronGeometry(0.07, 0),
    klin: new THREE.BoxGeometry(0.44, 0.16, 0.5), lytko: new THREE.BoxGeometry(0.4, 0.5, 0.14),
    pas: new THREE.CylinderGeometry(0.225, 0.262, 0.1, 8), papir: new THREE.BoxGeometry(0.36, 0.012, 0.26), podpis: new THREE.BoxGeometry(0.2, 0.014, 0.035),
    tyc: new THREE.CylinderGeometry(0.02, 0.02, 0.9, 5), tabule: new THREE.BoxGeometry(0.72, 0.42, 0.04), pruh: new THREE.BoxGeometry(0.46, 0.06, 0.05),
  };
  const lide = new Map();
  const cile = [];
  const stredy = mistaKolem(ROZESAZENI.length, RX, RZ, uzke ? 0.55 : 0.6);

  ROZESAZENI.forEach((id, i) => {
    const [x, z] = stredy[i];
    const drzak = new THREE.Group();
    drzak.position.set(x, 0, z);
    drzak.rotation.y = Math.atan2(-x / (RX * RX), -z / (RZ * RZ)); // kolmo k obvodu, čelem ke stolu
    svet.add(drzak);
    const zidle = postavZidli();
    const telo = new THREE.Group();
    const saty = PLAST.has(id) ? mat.plast : VESTA.has(id) ? mat.vesta : mat.oblek;
    const kuze = mat[`kuze${(i * 2) % 3}`];
    const vlasy = mat[`vlasy${(i * 3 + 1) % 4}`];
    const nohy = new THREE.Group();
    const klin = sit(G.klin, mat.oblek); klin.position.set(0, 0.6, 0.12);
    const lytko = sit(G.lytko, mat.oblek); lytko.position.set(0, 0.28, 0.34);
    nohy.add(klin, lytko);
    const horni = new THREE.Group(); // otáčí se v pase
    horni.position.y = 0.62;
    const trup = sit(G.trup, saty); trup.position.y = 0.33;
    const krk = sit(G.krk, kuze); krk.position.y = 0.68;
    const hlava = new THREE.Group(); hlava.position.y = 0.86;
    const lebka = sit(G.hlava, kuze);
    const ucesano = sit(G.vlasy, vlasy); ucesano.rotation.x = -0.32; ucesano.position.y = 0.015;
    hlava.add(lebka, ucesano);
    if (ZENY.has(id)) { const d = sit(G.drdol, vlasy); d.position.set(0, 0.08, -0.23); hlava.add(d); }
    horni.add(trup, krk, hlava);
    if (VESTA.has(id)) { const p = sit(G.pas, mat.papir); p.position.y = 0.26; horni.add(p); }
    const ruce = [-1, 1].map((strana) => {
      const r = new THREE.Group();
      r.position.set(strana * 0.27, 0.56, 0.02);
      const paze = sit(G.ruka, saty); paze.position.y = -0.24;
      const dlan = sit(G.dlan, kuze); dlan.position.y = -0.52;
      r.add(paze, dlan);
      horni.add(r);
      return { r, strana };
    });
    const cedule = new THREE.Group();
    const tyc = sit(G.tyc, mat.zidle); tyc.position.y = 0.45;
    const tabule = sit(G.tabule, mat.cedule); tabule.position.y = 1.02;
    cedule.add(tyc, tabule);
    for (const dy of [0.09, -0.07]) { const p = sit(G.pruh, mat.papir, false); p.position.set(0, 1.02 + dy, 0); cedule.add(p); }
    cedule.position.set(0.34, 0.95, 0.24);
    horni.add(cedule);
    telo.add(nohy, horni);
    drzak.add(zidle, telo);
    // smlouva před zástupcem, zelený podpis se objeví s dohodou
    const smlouva = new THREE.Group();
    smlouva.add(sit(G.papir, mat.papir, false));
    const podpis = sit(G.podpis, mat.podpis, false); podpis.position.set(0.04, 0.006, 0.07);
    smlouva.add(podpis);
    smlouva.position.set(0, STUL_Y + 0.008, 0.8);
    drzak.add(smlouva);
    // výběr: prstenec na podlaze
    const prsten = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 28), mat.vyber);
    prsten.rotation.x = -Math.PI / 2; prsten.position.y = 0.012; prsten.visible = false;
    drzak.add(prsten);
    const zasah = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.9, 1.3), new THREE.MeshBasicMaterial({ visible: false }));
    zasah.position.set(0, 0.95, 0.15); zasah.userData.id = id;
    drzak.add(zasah);
    cile.push(zasah);
    lide.set(id, { drzak, zidle, telo, horni, hlava, ruce, cedule, podpis, prsten, faze: i * 1.7, stitekVys: !uzke && z < 0 && i % 2 ? 0.52 : 0, // vzadu sedí blízko sebe: štítky ob jednoho výš
      ted: { ...POSTOJE.none }, cil: POSTOJE.none, nalada: 'none' });
  });

  // ---------- peníze ----------
  const KAP = 190;
  const minceGeom = new THREE.CylinderGeometry(MINCE_R, MINCE_R, MINCE_V * 0.86, 14);
  const mince = new THREE.InstancedMesh(minceGeom, mat.mince, KAP);
  mince.castShadow = true; mince.receiveShadow = true;
  mince.frustumCulled = false;
  svet.add(mince);
  const sloupGeom = new THREE.CylinderGeometry(MINCE_R, MINCE_R, 1, 14, 1, true);
  const caraGeom = (() => {
    const b = [];
    for (const y of [-0.5, 0.5]) for (let i = 0; i < 20; i++) for (const k of [i, i + 1]) b.push(Math.cos(k / 20 * Math.PI * 2) * MINCE_R, y, Math.sin(k / 20 * Math.PI * 2) * MINCE_R);
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(b, 3));
  })();

  /** Hromádky: poloha a směr, do kterého přibývají další sloupce po deseti miliardách. */
  const hromadky = new Map();
  const pridejHromadku = (id, x, z, dx, dz, y = STUL_Y) => {
    const obrysy = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(sloupGeom, mat.obrys), new THREE.LineSegments(caraGeom, mat.obrysCara));
      g.visible = false;
      svet.add(g);
      obrysy.push(g);
    }
    hromadky.set(id, { x, z, dx, dz, y, ted: 0, cil: 0, chybiTed: 0, chybiCil: 0, obrysy });
  };
  ROZESAZENI.forEach((id, i) => {
    const d = lide.get(id).drzak;
    const n = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), d.rotation.y);
    const [x, z] = stredy[i];
    pridejHromadku(id, x + n.x * 1.32, z + n.z * 1.32, -n.z, n.x);
  });
  // obálka uprostřed: 40 mld ve čtyřech sloupcích, vedle rezerva pojišťoven
  const zObalky = uzke ? 0.35 : 0.3;
  pridejHromadku('_obalka', -0.66, zObalky, 1, 0);
  pridejHromadku('_rezerva', 1.35, zObalky, 1, 0);
  // vedlejší stolek
  const vx = uzke ? RX - 0.35 : RX - 0.1, vz = RZ + (uzke ? 1.15 : 0.55);
  const stolek = new THREE.Group();
  const sd = sit(new THREE.BoxGeometry(1.5, 0.08, 0.8), mat.stul); sd.position.y = 0.62;
  const sn = sit(new THREE.BoxGeometry(1.2, 0.58, 0.5), mat.hrana); sn.position.y = 0.29;
  stolek.add(sd, sn);
  stolek.position.set(vx, 0, vz);
  svet.add(stolek);
  VEDLE.forEach((id, i) => {
    const x = stolek.position.x + (i ? 1 : -1) * 0.38;
    pridejHromadku(id, x, vz, i ? 0 : -1, i ? 1 : 0, 0.66);
    const zasah = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.1, 0.9), new THREE.MeshBasicMaterial({ visible: false }));
    zasah.position.set(x, 0.7, vz); zasah.userData.id = id;
    svet.add(zasah); cile.push(zasah);
  });

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const prepocitejPenize = () => {
    let n = 0;
    for (const h of hromadky.values()) {
      const roztec = MINCE_R * 2 + 0.05;
      const cols = sloupce(h.ted);
      const celkem = Math.max(1, sloupce(h.ted + h.chybiTed).length);
      const posun = (i) => (i - (celkem - 1) / 2) * roztec;
      cols.forEach((v, c) => {
        for (let k = 0; k < v - 0.004 && n < KAP; k++) {
          const cast = Math.min(1, v - k);
          P.set(h.x + h.dx * posun(c), h.y + (k + cast / 2) * MINCE_V, h.z + h.dz * posun(c));
          S.set(1, Math.max(0.12, cast), 1);
          mince.setMatrixAt(n++, M.compose(P, Q, S));
        }
      });
      let zbyva = h.chybiTed > 0.02 ? h.chybiTed : 0;
      const plno = h.ted;
      for (let c = 0; c < h.obrysy.length; c++) {
        const o = h.obrysy[c];
        const od = Math.min(10, Math.max(0, plno - c * 10));
        const kus = Math.min(10 - od, zbyva);
        o.visible = kus > 0.02;
        if (!o.visible) continue;
        zbyva -= kus;
        o.position.set(h.x + h.dx * posun(c), h.y + (od + kus / 2) * MINCE_V, h.z + h.dz * posun(c));
        o.scale.set(1, kus * MINCE_V, 1);
      }
    }
    mince.count = n;
    mince.instanceMatrix.needsUpdate = true;
  };

  // ---------- štítky ----------
  const stitky = new Map();
  vrstva.innerHTML = '';
  const novyStitek = (id, text, trida = '') => {
    const el = document.createElement(id.startsWith('_') ? 'span' : 'button');
    if (el.type) { el.type = 'button'; el.tabIndex = -1; el.dataset.stitek = id; }
    el.className = `vs-stitek ${trida}`;
    const a = document.createElement('span'); a.className = 'vs-stitek-z';
    const b = document.createElement('span'); b.className = 'vs-stitek-n'; b.textContent = text;
    el.append(a, b);
    vrstva.append(el);
    stitky.set(id, { el, a, b, w: 0, h: 0, plny: null });
  };
  for (const id of [...ROZESAZENI, ...VEDLE]) novyStitek(id, KRATCE[id]);
  novyStitek('_obalka', '', 'vs-stitek--obalka');
  novyStitek('_rezerva', '', 'vs-stitek--obalka vs-stitek--rezerva');
  stitky.get('_rezerva').el.hidden = uzke;
  const zmer = () => {
    for (const s of stitky.values()) {
      s.el.classList.remove('vs-stitek--znak');
      s.w = s.el.offsetWidth; s.h = s.el.offsetHeight; s.plny = null;
    }
  };

  // ---------- pohled ----------
  const st = { oto: pohyb ? -0.35 : 0, cilOto: 0, sirka: 0, vyska: 0, vybrano: null, viditelne: true, bezi: false, spinave: true, konec: false, zivo: false, cas: 0 };
  const NAKLON = uzke ? 0.86 : 0.62;
  const kameruNa = () => {
    kamera.aspect = st.sirka / Math.max(1, st.vyska);
    const tv = Math.tan(kamera.fov * Math.PI / 360), th = tv * kamera.aspect;
    const naS = (RX + (uzke ? 1.0 : 1.1)) / th + (uzke ? RZ * 0.45 : RZ * 0.15);
    const naV = ((RZ + 1.15) * Math.sin(NAKLON) + 1.25 * Math.cos(NAKLON)) / tv + RZ * 0.3;
    const d = Math.max(naS, naV);
    kamera.position.set(0, 0.7 + Math.sin(NAKLON) * d, Math.cos(NAKLON) * d);
    kamera.lookAt(0, 0.65, 0.12);
    kamera.updateProjectionMatrix();
  };
  const velikost = () => {
    const w = plocha.clientWidth, h = plocha.clientHeight;
    if (!w || !h || (w === st.sirka && h === st.vyska)) return;
    st.sirka = w; st.vyska = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    zmer();
    probud();
  };

  const V = new THREE.Vector3();
  const polozStitky = () => {
    const pol = [];
    const naPlochu = (id, prednost, jenZnak) => {
      svet.localToWorld(V).project(kamera);
      const s = stitky.get(id);
      pol.push({ id, x: (V.x * 0.5 + 0.5) * st.sirka, y: (-V.y * 0.5 + 0.5) * st.vyska, w: s.w, h: s.h, c: s.h, prednost, jenCislo: jenZnak });
    };
    for (const [id, l] of lide) {
      V.set(l.drzak.position.x, 1.82 + l.ted.vstoj + l.ted.cedule * 0.45 + l.stitekVys, l.drzak.position.z);
      naPlochu(id, id === st.vybrano, st.sirka < 560 && id !== st.vybrano && id !== 'akutni_luzkova');
    }
    for (const id of VEDLE) {
      const h = hromadky.get(id);
      V.set(h.x, h.y + 0.25 + Math.min(10, h.ted + h.chybiTed) * MINCE_V, h.z);
      naPlochu(id, id === st.vybrano, st.sirka < 560 && id !== st.vybrano);
    }
    const o = hromadky.get('_obalka');
    V.set(o.x, STUL_Y + 0.2 + Math.min(10, o.ted) * MINCE_V, o.z);
    naPlochu('_obalka', true, false);
    const r = hromadky.get('_rezerva');
    V.set(r.x, STUL_Y + 0.2 + r.ted * MINCE_V, r.z);
    if (st.sirka >= 560) naPlochu('_rezerva', true, false);
    const kam = rozmistiStitky(pol, { sirka: st.sirka, vyska: st.vyska });
    for (const [id, r] of Object.entries(kam)) {
      const s = stitky.get(id);
      if (s.plny !== r.plny) { s.el.classList.toggle('vs-stitek--znak', !r.plny); s.plny = r.plny; }
      s.el.style.transform = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  };

  const postav = (l, t) => {
    const p = l.ted;
    const vlna = pohyb ? Math.sin(t / 900 + l.faze) : 0;
    const kyv = pohyb && l.nalada === 'protest' ? Math.sin(t / 170 + l.faze) : 0;
    l.telo.position.set(0, p.vstoj, p.vstoj > 0.05 ? p.vstoj * 0.35 : -p.vzad);
    l.zidle.position.z = -p.vzad - p.vstoj * 0.4;
    l.horni.rotation.set(p.naklon + vlna * 0.012, 0, kyv * 0.05);
    l.hlava.rotation.set(p.hlava, vlna * 0.09, 0);
    for (const { r, strana } of l.ruce) r.rotation.set(-p.ruce + kyv * 0.12 * strana, 0, strana * p.roz);
    l.cedule.visible = p.cedule > 0.05;
    l.cedule.scale.setScalar(Math.max(0.01, p.cedule));
    l.cedule.rotation.z = kyv * 0.12;
    l.podpis.visible = p.papir > 0.5;
  };

  const smycka = (t) => {
    if (st.konec) return;
    if (!st.viditelne || document.hidden) { st.bezi = false; return; }
    // klidový dech stačí v polovičním tempu, ať stůl nevybíjí telefon
    if (!st.zivo && !st.spinave && t - st.cas < 32) { requestAnimationFrame(smycka); return; }
    const dt = Math.min(0.05, (t - (st.cas || t)) / 1000);
    st.cas = t;
    const k = pohyb ? 1 - Math.exp(-dt * 7) : 1;
    let hybe = false;
    const blize = (ted, cil, eps) => { if (Math.abs(cil - ted) > eps) { hybe = true; return ted + (cil - ted) * k; } return cil; };
    st.oto = blize(st.oto, st.cilOto, 0.0008);
    for (const l of lide.values()) {
      for (const j of Object.keys(l.ted)) l.ted[j] = blize(l.ted[j], l.cil[j], 0.002);
      postav(l, t);
    }
    let penize = st.spinave;
    for (const h of hromadky.values()) {
      const a = h.ted, b = h.chybiTed;
      h.ted = blize(h.ted, h.cil, 0.01);
      h.chybiTed = blize(h.chybiTed, h.chybiCil, 0.01);
      if (a !== h.ted || b !== h.chybiTed) penize = true;
    }
    if (penize) prepocitejPenize();
    svet.rotation.y = st.oto;
    kameruNa();
    scena.updateMatrixWorld(true);
    renderer.render(scena, kamera);
    polozStitky();
    st.spinave = false;
    st.zivo = hybe;
    // Lidé u stolu dýchají, proto smyčka běží, dokud je stůl vidět; bez pohybu jen při změně.
    if (pohyb || hybe) requestAnimationFrame(smycka); else { st.bezi = false; st.cas = 0; }
  };
  function probud() {
    st.spinave = true;
    if (st.bezi || st.konec || !st.viditelne) return;
    st.bezi = true; st.cas = 0;
    requestAnimationFrame(smycka);
  }

  // ---------- ovládání ----------
  const paprsek = new THREE.Raycaster();
  const mys = new THREE.Vector2();
  const kdoTam = (ev) => {
    const r = platno.getBoundingClientRect();
    mys.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1);
    paprsek.setFromCamera(mys, kamera);
    return paprsek.intersectObjects(cile, false)[0]?.object.userData.id || null;
  };
  let tah = null;
  platno.addEventListener('pointerdown', (e) => { tah = { x: e.clientX, y: e.clientY, oto: st.cilOto, hnul: false }; });
  platno.addEventListener('pointermove', (e) => {
    if (!tah) { if (e.pointerType === 'mouse') platno.style.cursor = kdoTam(e) ? 'pointer' : 'grab'; return; }
    const dx = e.clientX - tah.x;
    if (!tah.hnul && Math.abs(dx) > 7) { tah.hnul = true; try { platno.setPointerCapture(e.pointerId); } catch { /* prst mezitím odešel */ } }
    if (tah.hnul) { st.cilOto = Math.max(-0.7, Math.min(0.7, tah.oto + dx / st.sirka * 2)); probud(); }
  });
  const pust = (e) => {
    if (tah && !tah.hnul && e.type === 'pointerup' && Math.hypot(e.clientX - tah.x, e.clientY - tah.y) < 9) { const id = kdoTam(e); if (id) naVyber(id); }
    tah = null;
  };
  platno.addEventListener('pointerup', pust);
  platno.addEventListener('pointercancel', pust);
  vrstva.addEventListener('click', (e) => { const id = e.target.closest('[data-stitek]')?.dataset.stitek; if (id) naVyber(id); });

  const ro = new ResizeObserver(velikost);
  ro.observe(plocha);
  const io = new IntersectionObserver((z) => { st.viditelne = z[z.length - 1].isIntersecting; if (st.viditelne) probud(); });
  io.observe(plocha);
  document.addEventListener('visibilitychange', probud);
  const mo = new MutationObserver(() => { obarvi(); probud(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const znic = () => {
    st.konec = true;
    ro.disconnect(); io.disconnect(); mo.disconnect();
    document.removeEventListener('visibilitychange', probud);
    renderer.dispose();
  };
  platno.addEventListener('webglcontextlost', (e) => { e.preventDefault(); znic(); naChybu(); });

  const cz = (v) => (Math.round(v * 10) / 10).toLocaleString('cs-CZ', { maximumFractionDigits: 1 });
  const nastav = (stav) => {
    for (const m of stav.mista) {
      const h = hromadky.get(m.id);
      if (h) { h.cil = m.mld; h.chybiCil = m.chybi; }
      const l = lide.get(m.id);
      if (l) { l.nalada = m.nalada; l.cil = POSTOJE[m.nalada] || POSTOJE.none; }
      const s = stitky.get(m.id);
      if (s) { s.el.dataset.nalada = m.vyjednava ? m.nalada : 'none'; s.a.textContent = m.vyjednava ? ZNACKA[m.nalada] : ''; }
    }
    hromadky.get('_obalka').cil = stav.zbyva;
    hromadky.get('_rezerva').cil = stav.rezerva;
    const o = stitky.get('_obalka');
    o.b.textContent = stav.deficit > 0.05 ? `Chybí ${cz(stav.deficit)} mld` : `V obálce ${cz(stav.zbyva)} mld`;
    o.el.classList.toggle('vs-stitek--dluh', stav.deficit > 0.05);
    stitky.get('_rezerva').b.textContent = `Rezerva ${cz(stav.rezerva)} mld`;
    zmer();
    probud();
  };
  const vyber = (id) => {
    st.vybrano = id;
    for (const [k, l] of lide) l.prsten.visible = k === id;
    for (const [k, s] of stitky) s.el.classList.toggle('vs-stitek--vybrany', k === id);
    zmer();
    probud();
  };

  velikost();
  return { nastav, vyber, znic };
}
