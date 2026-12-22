// 3D městečko hry Trasování (three.js). Načítá se líně z src/kurz-trasovani.js; stejné rozhraní má
// 2D náhrada v src/kurz-trasovani-mapa.js. Scéna nic nerozhoduje, jen ukazuje stav, který dostane.
// Výkon: město je jedna síť, střechy a průčelí jeden BatchedMesh, obyvatelé instance. Stíny se
// počítají jen při změně, na slabém zařízení vůbec. Kreslí se jen, když se něco hýbe.

import * as THREE from './vendor/three.module.min.js';
import { barvaZTextu, smichej, rozmistiStitky } from './kurz-mesto.js';
import { B, postavMisto, postavDesku, dilyPostavy, znacky } from './kurz-trasovani-stavebnice.js';
import { mistoV, cestaMezi, bodNaCeste } from './kurz-trasovani-mapa.js';

const ZNACKY = ['nemocny', 'izolace', 'karantena', 'test', 'kontakt', 'zdravy'];
const CELEK = { x: 0, z: 1.1, naklon: 0.9, otoceni: -0.3 };
const mix = (a, b, t) => a + (b - a) * t;
const hladce = t => t * t * (3 - 2 * t);

export async function spustScenu(plocha, data, { pohyb = true, naMisto = () => {}, naChybu = () => {}, naPomale = null } = {}) {
  const platno = plocha.querySelector('[data-platno]');
  const vrstva = plocha.querySelector('[data-stitky]');
  const renderer = new THREE.WebGLRenderer({ canvas: platno, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scena = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(26, 1, 1, 120);
  const okoli = new THREE.HemisphereLight('#fff6e4', '#c8b894', 1.9);
  const slunce = new THREE.DirectionalLight('#fff0d2', 2.3);
  slunce.position.set(-9, 17, 9);
  slunce.castShadow = true;
  slunce.shadow.mapSize.set(2048, 2048);
  Object.assign(slunce.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 45 });
  slunce.shadow.bias = -0.0008; slunce.shadow.normalBias = 0.03;
  scena.add(okoli, slunce);

  const latka = new THREE.MeshLambertMaterial({ vertexColors: true });
  const latkaLidi = new THREE.MeshLambertMaterial({ vertexColors: true });
  const latkaZnacek = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.12 });
  const matOken = new THREE.MeshLambertMaterial({ color: '#cfe8ef', emissive: '#ffc766', emissiveIntensity: 0 });

  // ---------- město ----------
  const mista = new Map();
  const casti = [];         // geometrie stojících staveb
  const oknaG = [];
  const lidGeo = [];        // { misto, druh: 'viko' | 'celo', geo }
  data.mista.forEach((m, i) => {
    const s = postavMisto(m.typ, i);
    const [x, z] = m.pozice;
    casti.push(s.telo.geometrie().translate(x, 0, z));
    if (s.okna && s.okna.l.length) oknaG.push(s.okna.geometrie().translate(x, 0, z));
    const zaz = { data: m, x, z, s, vyska: s.h ? s.y + s.h + 0.45 : m.typ === 'vodarna' ? 2.5 : 0.7, otevreno: 0, cil: 0, dily: [] };
    if (s.viko) { lidGeo.push({ zaz, druh: 'viko', geo: s.viko.geometrie() }, { zaz, druh: 'celo', geo: s.celo.geometrie() }, { zaz, druh: 'celo', okna: true, geo: s.celoOkna.geometrie() }); }
    mista.set(m.id, zaz);
  });
  const slej = (geos) => {
    const jmena = ['position', 'normal', 'color'];
    const n = geos.reduce((a, g) => a + g.attributes.position.count, 0);
    const ven = new THREE.BufferGeometry();
    for (const j of jmena) {
      const pole = new Float32Array(n * 3); let o = 0;
      for (const g of geos) { pole.set(g.attributes[j].array, o); o += g.attributes[j].array.length; }
      ven.setAttribute(j, new THREE.BufferAttribute(pole, 3));
    }
    geos.forEach(g => g.dispose());
    return ven;
  };
  casti.push(postavDesku(data).geometrie());
  const mesto = new THREE.Mesh(slej(casti), latka);
  mesto.castShadow = mesto.receiveShadow = true;
  const okna = new THREE.Mesh(slej(oknaG), matOken);
  scena.add(mesto, okna);

  const davka = (pole, mat) => {
    const d = new THREE.BatchedMesh(pole.length, pole.reduce((n, l) => n + l.geo.attributes.position.count, 0), 0, mat);
    d.frustumCulled = false;
    for (const l of pole) { l.sit = d; l.id = d.addInstance(d.addGeometry(l.geo)); l.zaz.dily.push(l); l.geo.dispose(); }
    scena.add(d);
    return d;
  };
  const lids = davka(lidGeo.filter(l => !l.okna), latka);
  lids.castShadow = lids.receiveShadow = true;
  davka(lidGeo.filter(l => l.okna), matOken);
  const m4 = new THREE.Matrix4(), kvat = new THREE.Quaternion(), eul = new THREE.Euler(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(1, 1, 1);
  const polozLid = (zaz) => {
    const e = hladce(zaz.otevreno), { s } = zaz;
    for (const l of zaz.dily) {
      const p = l.druh === 'viko' ? s.pantVika : s.pantCela;
      const uhel = l.druh === 'viko' ? -e * 1.85 : hladce(Math.max(0, zaz.otevreno * 1.4 - 0.4)) * 1.5;
      m4.compose(v1.set(zaz.x + p[0], p[1], zaz.z + p[2]), kvat.setFromEuler(eul.set(uhel, 0, 0)), v2.set(1, 1, 1));
      l.sit.setMatrixAt(l.id, m4);
    }
  };
  for (const z of mista.values()) if (z.dily.length) polozLid(z);

  // ---------- rámy zvýrazněných míst: zpět (dvojitý), dopředu (plný), vybrané ----------
  // rám se staví přímo podle šířky parcely
  const postavRam = (sirka, barva, dvoj) => {
    const w = sirka === 2 ? 4.72 : 2.3, sk = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: barva });
    for (const o of dvoj ? [0, 0.14] : [0]) {
      const t = dvoj ? 0.055 : 0.1, W = w - o * 2, D = 2.42 - o * 2;
      const g = [[W + t, t, 0, D / 2], [W + t, t, 0, -D / 2], [t, D, W / 2, 0], [t, D, -W / 2, 0]].map(([a, b, x, z]) => { const q = new THREE.BoxGeometry(a, 0.05, b); q.translate(x, 0.03, z); const n = q.toNonIndexed(); q.dispose(); return n; });
      const n = g.reduce((a, q) => a + q.attributes.position.count, 0), p = new Float32Array(n * 3); let k = 0;
      for (const q of g) { p.set(q.attributes.position.array, k); k += q.attributes.position.array.length; q.dispose(); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
      sk.add(new THREE.Mesh(geo, mat));
    }
    sk.userData.mat = mat;
    return sk;
  };
  const ramy = new Map();   // id místa -> { zpet, dopredu, vybrane }
  const ram = (id, druh) => {
    const r = ramy.get(id) || ramy.set(id, {}).get(id);
    if (!r[druh]) {
      const z = mista.get(id);
      r[druh] = postavRam(z.data.sirka || 1, { zpet: B.modra3, dopredu: '#e08a1e', vybrane: B.cervena }[druh], druh === 'zpet');
      r[druh].position.set(z.x, 0, z.z);
      scena.add(r[druh]);
    }
    return r[druh];
  };

  // ---------- obyvatelé ----------
  const N = data.obyvatele.length;
  const dily = dilyPostavy();
  const lide = new Map();
  const satek = new THREE.InstancedMesh(dily.satek, latkaLidi, N);
  const telo = new THREE.InstancedMesh(dily.telo, latkaLidi, N);
  const vlasy = {};
  const pocty = {};
  data.obyvatele.forEach((o) => { const u = o.vzhled.uces in dily.vlasy ? o.vzhled.uces : 'kratke'; pocty[u] = (pocty[u] || 0) + 1; });
  for (const [u, n] of Object.entries(pocty)) vlasy[u] = new THREE.InstancedMesh(dily.vlasy[u], latkaLidi, n);
  const stin = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2b241c', transparent: true, opacity: 0.2, depthWrite: false }), N);
  const citac = {}, barva = new THREE.Color();
  data.obyvatele.forEach((o, i) => {
    const u = o.vzhled.uces in dily.vlasy ? o.vzhled.uces : 'kratke', j = citac[u] || 0; citac[u] = j + 1;
    satek.setColorAt(i, barva.set(o.vzhled.saty)); vlasy[u].setColorAt(j, barva.set(o.vzhled.vlasy));
    lide.set(o.id, { i, u, j, m: o.vek < 7 ? 0.66 : o.vek < 13 ? 0.8 : 1, x: 0, z: 0, y: 0, ry: 0, skryty: false, kde: null, stav: null, vybrany: false });
  });
  const lidskeSite = [satek, telo, stin, ...Object.values(vlasy)];
  for (const s of lidskeSite) { s.frustumCulled = false; scena.add(s); }
  const znGeo = znacky(), znSite = {};
  for (const k of ZNACKY) { znSite[k] = new THREE.InstancedMesh(znGeo[k], latkaZnacek, N); znSite[k].count = 0; znSite[k].frustumCulled = false; scena.add(znSite[k]); }

  /** Z dálky se značky zvětší, aby šly přečíst i na mobilu. */
  const velikostZnacek = () => (stav.zoom < 0.6 ? 1 : stav.sirka < 560 ? 3 : 2.3);
  const polozLidi = () => {
    const pocet = Object.fromEntries(ZNACKY.map(k => [k, 0]));
    const nadDomem = new Map(), vz = velikostZnacek();
    for (const c of lide.values()) {
      const m = c.skryty ? 0.0001 : c.m * (c.vybrany ? 1.25 : 1);
      m4.compose(v1.set(c.x, c.y, c.z), kvat.setFromEuler(eul.set(0, c.ry, 0)), v2.set(m, m, m));
      satek.setMatrixAt(c.i, m4); telo.setMatrixAt(c.i, m4); vlasy[c.u].setMatrixAt(c.j, m4);
      m4.compose(v1.set(c.x, c.y + 0.03, c.z), kvat.identity(), v2.set(m, m, m)); stin.setMatrixAt(c.i, m4);
      if (c.stav && znSite[c.stav]) {
        let x = c.x, y = c.y + c.m * 0.5 + 0.1 + 0.16 * vz, z = c.z;
        if (c.skryty) { // doma za zavřenými dveřmi: značka visí nad střechou
          const d = mista.get(c.kde); const k = nadDomem.get(c.kde) || 0; nadDomem.set(c.kde, k + 1);
          x = d.x + (k % 3 - 1) * 0.36 * vz; y = d.vyska + 0.1 + (0.2 + Math.floor(k / 3) * 0.38) * vz; z = d.z - 0.1;
        }
        m4.compose(v1.set(x, y, z), kvat.setFromEuler(eul.set(0, stav.otoceni, 0)), v2.set(vz, vz, vz));
        znSite[c.stav].setMatrixAt(pocet[c.stav]++, m4);
        c.znacka = [x, y, z];
      } else c.znacka = null;
    }
    for (const s of lidskeSite) s.instanceMatrix.needsUpdate = true;
    for (const k of ZNACKY) { znSite[k].count = pocet[k]; znSite[k].instanceMatrix.needsUpdate = true; }
  };

  /** Rozestaví lidi podle místa, kde právě jsou: v otevřeném domě uvnitř, jinak na předzahrádce. */
  const rozestav = () => {
    const skupiny = new Map();
    for (const [id, c] of lide) (skupiny.get(c.kde) || skupiny.set(c.kde, []).get(c.kde)).push([id, c]);
    for (const [misto, l] of skupiny) {
      const d = mista.get(misto); if (!d) continue;
      const uvnitr = d.cil === 1 && d.s.viko;
      const venku = l.filter(([, c]) => !c.uvnitr);
      l.forEach(([id, c], k) => {
        const [x, z] = mistoV(data, misto, k, l.length, !!uvnitr);
        c.skryty = false; c.y = 0.02; c.ry = 0;
        if (uvnitr) {
          c.x = x; c.z = z; c.y = d.s.y + 0.01; c.ry = (k % 2 ? 0.5 : -0.5);
          const byt = data.obyvatele[c.i].domov.split(':')[1];
          if (d.data.typ === 'bytovka' && byt) { const b = l.filter(([, q]) => data.obyvatele[q.i].domov.split(':')[1] === byt); const kb = b.findIndex(([q]) => q === id); c.y = d.s.y + (Number(byt) - 1) * d.s.podlazi + 0.01; c.x = d.x - 0.1 + kb * 0.35; c.z = d.z - 0.15; }
        } else if (c.uvnitr && d.s.viko) { c.skryty = true; c.x = d.x; c.z = d.z; }
        else { const kv = venku.findIndex(([q]) => q === id); [c.x, c.z] = mistoV(data, misto, kv, venku.length, false); c.ry = (kv % 3 - 1) * 0.5; }
      });
    }
  };

  // ---------- oblouky: odkud kam ----------
  const obloukSit = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.035, 0.13, 2, 6), new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.1 }), 900);
  obloukSit.count = 0; obloukSit.frustumCulled = false; scena.add(obloukSit);
  const NAHORU = new THREE.Vector3(0, 1, 0);
  const polozOblouky = (cary) => {
    let n = 0;
    for (const { z, do: kam, smer } of cary) {
      const a = mista.get(z), b = mista.get(kam);
      if (!a || !b || a === b) continue;
      const A = new THREE.Vector3(a.x, a.vyska + 0.15, a.z), C = new THREE.Vector3(b.x, b.vyska + 0.15, b.z);
      const L = A.distanceTo(C), K = A.clone().lerp(C, 0.5); K.y += 0.8 + L * 0.28;
      const kr = new THREE.QuadraticBezierCurve3(A, K, C), kusu = Math.max(6, Math.round(kr.getLength() / 0.34));
      for (let i = 0; i <= kusu && n < 900; i++) {
        const t = i / kusu, p = kr.getPoint(t), s = kr.getTangent(t);
        const v = smer === 'prenos' ? 1.1 : i === kusu && smer === 'dopredu' ? 4 : 1.9;   // dopředu: silný konec ukazuje směr
        m4.compose(p, kvat.setFromUnitVectors(NAHORU, s), v2.set(v, 1, v));
        obloukSit.setMatrixAt(n, m4);
        obloukSit.setColorAt(n, barva.set({ zpet: B.modra3, dopredu: '#e08a1e', prenos: B.cervena }[smer] || B.seda)); n++;
      }
    }
    obloukSit.count = n; obloukSit.instanceMatrix.needsUpdate = true; if (obloukSit.instanceColor) obloukSit.instanceColor.needsUpdate = true;
  };

  // ---------- štítky ----------
  const stitky = new Map();
  vrstva.innerHTML = '';
  for (const m of data.mista) {
    const el = document.createElement('button');
    el.type = 'button'; el.tabIndex = -1; el.className = 'ktr-stitek'; el.dataset.misto = m.id; el.hidden = true;
    vrstva.append(el); stitky.set(m.id, { el, text: '', w: 0, h: 0 });
  }

  const stav = {
    otoceni: CELEK.otoceni, naklon: CELEK.naklon, dalka: 40, x: CELEK.x, z: CELEK.z, zoom: 1,
    cil: null, sirka: 0, vyska: 0, vybrane: null, nad: null, viditelne: true, bezi: false, spinave: true, zruseno: false, cas: 0,
    kvalita: 2, casy: [], den: null, svetlo: 1,
  };
  let pohledDat = { lide: {}, mista: {}, cary: [], vybrane: null };

  const dalkaCelku = () => {
    const tv = Math.tan(kamera.fov * Math.PI / 360), th = tv * stav.sirka / Math.max(1, stav.vyska);
    const [W, H] = data.deska, c = Math.abs(Math.cos(stav.otoceni)), s = Math.abs(Math.sin(stav.otoceni));
    const sir = W * c + H * s, hl = W * s + H * c, e = stav.naklon;
    return Math.max(sir * 0.5 / th + hl * 0.3, (hl * Math.sin(e) * 0.5 + 1.2) / tv + hl * 0.22) * (stav.sirka < 560 ? 0.97 : 0.9);
  };
  const cilKamery = (id) => {
    const z = id && mista.get(id);
    if (!z) return { x: CELEK.x, z: CELEK.z, naklon: CELEK.naklon, zoom: 1, otoceni: stav.sirka < 560 ? -0.14 : CELEK.otoceni };
    return { x: z.x, z: z.z + 0.1, naklon: 0.8, zoom: ((z.data.sirka || 1) === 2 ? 0.34 : 0.27) * (stav.sirka < 560 ? 1.12 : 1), otoceni: -0.16 };
  };
  const let_ = (cil, hned = false) => {
    if (hned || !pohyb) { Object.assign(stav, cil); stav.cil = null; polozLidi(); } else stav.cil = { z: { x: stav.x, z: stav.z, naklon: stav.naklon, zoom: stav.zoom, otoceni: stav.otoceni }, na: cil, t: 0 };
    probud();
  };

  const zmenVelikost = () => {
    const w = plocha.clientWidth, h = plocha.clientHeight;
    if (!w || !h) return false;
    if (w !== stav.sirka || h !== stav.vyska || stav.zmenKvalitu) {
      stav.sirka = w; stav.vyska = h; stav.zmenKvalitu = false;
      renderer.setPixelRatio(stav.kvalita === 2 ? Math.min(window.devicePixelRatio || 1, 2) : stav.kvalita === 1 ? Math.min(window.devicePixelRatio || 1, 1.25) : 0.8);
      renderer.setSize(w, h, false);
      polozLidi();
      stav.spinave = true;
    }
    return true;
  };

  const bod = new THREE.Vector3();
  const naPlatno = (x, y, z) => { bod.set(x, y, z).project(kamera); return [(bod.x * 0.5 + 0.5) * stav.sirka, (-bod.y * 0.5 + 0.5) * stav.vyska, bod.z]; };
  const polozStitky = () => {
    const polozky = [];
    for (const [id, s] of stitky) {
      const m = mista.get(id), info = pohledDat.mista[id];
      const dulezite = !!info || id === stav.vybrane || id === stav.nad;
      const blizko = stav.zoom < 0.6;
      const verejne = m.data.typ !== 'dum';
      const chci = !stav.den && (dulezite || (verejne && !blizko && stav.sirka > 620 && !pohledDat.cary?.length) || (blizko && Math.hypot(m.x - stav.x, m.z - stav.z) < 4));
      const text = `${info?.znak || ''}${m.data.nazev}${info?.pocet ? ` · ${info.pocet}` : ''}`;
      if (s.text !== text) { s.el.textContent = text; s.text = text; s.w = 0; }
      s.el.classList.toggle('ktr-stitek--zpet', info?.smer === 'zpet');
      s.el.classList.toggle('ktr-stitek--dopredu', info?.smer === 'dopredu');
      s.el.classList.toggle('ktr-stitek--vybrany', id === stav.vybrane);
      if (!chci) { s.el.hidden = true; continue; }
      s.el.hidden = false;
      if (!s.w) { s.w = s.el.offsetWidth; s.h = s.el.offsetHeight; }
      const [x, y, h] = naPlatno(m.x, (m.cil ? 1.9 : m.vyska) + 0.1, m.z);
      if (h > 1 || x < -20 || x > stav.sirka + 20 || y < -10 || y > stav.vyska + 30) { s.el.hidden = true; continue; }
      polozky.push({ id, x, y, w: s.w, h: s.h, c: 4, prednost: id === stav.vybrane, dulezite });
    }
    // nejdřív důležité, ostatní jen tam, kde zbylo místo
    const r = rozmistiStitky(polozky.map(p => ({ ...p, y: p.y + (p.dulezite ? 0.001 : 0) })), { sirka: stav.sirka, vyska: stav.vyska });
    for (const p of polozky) {
      const s = stitky.get(p.id), k = r[p.id];
      if (!k.plny && !p.dulezite) { s.el.hidden = true; continue; }
      s.el.classList.toggle('ktr-stitek--tecka', !k.plny);
      s.el.style.transform = `translate(${k.x.toFixed(1)}px, ${k.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  };

  const kresli = () => {
    kamera.aspect = stav.sirka / Math.max(1, stav.vyska);
    const D = dalkaCelku() * stav.zoom;
    kamera.position.set(stav.x + Math.sin(stav.otoceni) * Math.cos(stav.naklon) * D, 0.3 + Math.sin(stav.naklon) * D, stav.z + Math.cos(stav.otoceni) * Math.cos(stav.naklon) * D);
    kamera.near = Math.max(0.5, D * 0.2); kamera.far = D * 2.6 + 20;
    kamera.lookAt(stav.x, 0.3, stav.z);
    kamera.updateProjectionMatrix(); kamera.updateMatrixWorld();
    renderer.render(scena, kamera);
    polozStitky();
  };

  let paleta = null;
  const obarvi = () => {
    const cs = getComputedStyle(plocha), cti = (j, n) => (barvaZTextu(cs.getPropertyValue(j)) || barvaZTextu(n)).slice(0, 3);
    const paper = cti('--paper2', '#f3eee2'), ink = cti('--ink', '#1f1a14');
    const tmavy = paper[0] + paper[1] + paper[2] < ink[0] + ink[1] + ink[2];
    paleta = { tmavy, pozadi: tmavy ? smichej(paper, [0.16, 0.2, 0.32], 0.5) : smichej(paper, [0.96, 0.88, 0.7], 0.5) };
    svetla(stav.svetlo);
  };
  /** den = 1 poledne, 0 noc; v tmavém režimu je ve městě večer pořád. */
  const svetla = (den) => {
    stav.svetlo = den;
    const d = paleta.tmavy ? 0.12 + den * 0.2 : den;
    okoli.intensity = mix(0.75, 1.9, d); slunce.intensity = mix(0.35, 2.3, d);
    okoli.color.set(d < 0.5 ? '#b9c6ea' : '#fff6e4'); slunce.color.set(d < 0.5 ? '#c9d6ff' : '#fff0d2');
    matOken.emissiveIntensity = mix(1.0, 0, Math.min(1, d * 1.5));
    const c = smichej(paleta.tmavy ? paleta.pozadi : [0.28, 0.31, 0.42], paleta.pozadi, paleta.tmavy ? 1 : d);
    scena.background = (scena.background || new THREE.Color()).setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
  };

  /** Když se kreslí pomalu, ubere kvalitu: nejdřív rozlišení, pak stíny a ještě rozlišení. */
  const hlidejVykon = (ms) => {
    stav.casy.push(ms);
    if (stav.casy.length < 24) return;
    const s = [...stav.casy].sort((a, b) => a - b)[12];
    stav.casy.length = 0; stav.median = s;
    if (s > 34 && stav.kvalita > 0) {
      stav.kvalita -= 1; stav.zmenKvalitu = true;
      if (stav.kvalita === 0) { renderer.shadowMap.enabled = false; slunce.castShadow = false; latka.needsUpdate = true; }
      zmenVelikost();
    } else if (s > 220 && stav.kvalita === 0) naPomale?.();
  };

  const smycka = (t) => {
    if (stav.zruseno) return;
    if (!stav.viditelne || document.hidden) { stav.bezi = false; return; }
    const syrove = t - (stav.cas || t), dt = Math.min(0.06, syrove / 1000);
    if (stav.cas && syrove > 0) hlidejVykon(syrove);
    stav.cas = t;
    let hybe = false;
    if (stav.cil) {
      const c = stav.cil; c.t = Math.min(1, c.t + dt / 1.05); const e = hladce(c.t);
      for (const k of ['x', 'z', 'naklon', 'otoceni']) stav[k] = mix(c.z[k], c.na[k], e);
      stav.zoom = mix(c.z.zoom, c.na.zoom, e) + Math.sin(Math.PI * c.t) * 0.12 * Math.min(1, Math.hypot(c.z.x - c.na.x, c.z.z - c.na.z) / 9);
      if (c.t >= 1) stav.cil = null;
      const vz = velikostZnacek(); if (vz !== stav.vz && !stav.den) { stav.vz = vz; polozLidi(); }
      hybe = true;
    }
    for (const z of mista.values()) if (z.dily.length && z.otevreno !== z.cil) {
      z.otevreno = pohyb ? Math.max(0, Math.min(1, z.otevreno + Math.sign(z.cil - z.otevreno) * dt / 0.75)) : z.cil;
      polozLid(z); renderer.shadowMap.needsUpdate = true; hybe = true;
    }
    if (stav.den) hybe = krokDne(dt) || hybe;
    if (hybe || stav.spinave) { stav.spinave = false; kresli(); }
    if (hybe) requestAnimationFrame(smycka); else { stav.bezi = false; stav.cas = 0; }
  };
  function probud() {
    stav.spinave = true;
    if (stav.bezi || stav.zruseno || !stav.viditelne) return;
    stav.bezi = true; stav.cas = 0;
    requestAnimationFrame(smycka);
  }

  // ---------- přechod dne: lidé projdou městem ----------
  function krokDne(dt) {
    const d = stav.den;
    d.t += dt / d.delka;
    const u = Math.min(1, d.t);
    svetla(u < 0.62 ? 1 : u < 0.8 ? mix(1, 0.05, (u - 0.62) / 0.18) : mix(0.05, 1, (u - 0.8) / 0.2));
    for (const [id, c] of lide) {
      const tr = d.trasy[id]; if (!tr) continue;
      const usek = u < 0.36 ? [0, u / 0.3] : u < 0.6 ? [1, (u - 0.36) / 0.2] : [2, (u - 0.6) / 0.2];
      const cesta = tr[usek[0]]; const p = bodNaCeste(cesta, hladce(Math.max(0, Math.min(1, usek[1]))));
      c.skryty = false; c.x = p[0]; c.z = p[1]; c.ry = p[2]; c.y = 0.02 + (usek[1] < 1 && cesta.delka > 0.1 ? Math.abs(Math.sin(d.t * 60 + c.i)) * 0.03 : 0);
    }
    polozLidi();
    if (u >= 1) { stav.den = null; svetla(1); prekresliPohled(); d.hotovo(); }
    return true;
  }

  const prekresliPohled = () => {
    for (const [id, c] of lide) { const i = pohledDat.lide[id] || {}; c.kde = i.kde || data.obyvatele[c.i].domov.split(':')[0]; c.stav = i.stav || null; c.uvnitr = !!i.uvnitr; c.vybrany = !!i.vybrany; }
    rozestav(); polozLidi();
  };

  const aktualizuj = (p) => {
    pohledDat = p;
    for (const [id, z] of mista) z.cil = z.s.viko && p.vybrane === id ? 1 : 0;
    for (const [id, r] of ramy) for (const k of Object.keys(r)) r[k].visible = false;
    for (const [id, i] of Object.entries(p.mista)) if (i.smer) ram(id, i.smer).visible = true;
    if (p.vybrane) ram(p.vybrane, 'vybrane').visible = true;
    polozOblouky(p.cary || []);
    if (p.vybrane !== stav.vybrane) { stav.vybrane = p.vybrane; let_(cilKamery(p.vybrane)); }
    if (!stav.den) prekresliPohled();
    probud();
  };

  // ---------- ovládání ----------
  const paprsek = new THREE.Raycaster(), uk = new THREE.Vector2(), rovina = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.35), prus = new THREE.Vector3();
  const coJeTam = (ev) => {
    const r = platno.getBoundingClientRect();
    uk.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    paprsek.setFromCamera(uk, kamera);
    if (!paprsek.ray.intersectPlane(rovina, prus)) return null;
    let nej = null;
    for (const [id, z] of mista) {
      const w = ((z.data.sirka || 1) === 2 ? 4.7 : 2.3) / 2 + 0.1;
      if (Math.abs(prus.x - z.x) <= w && Math.abs(prus.z - z.z) <= 1.45) nej = id;
    }
    return nej;
  };
  const prsty = new Map(); let tah = null;
  const naDole = (ev) => {
    if (ev.button || ev.target.closest('[data-kamera]')) return;
    prsty.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (prsty.size === 1) tah = { posun: 0, cil: ev.target.closest('[data-misto]')?.dataset.misto || null, typ: ev.pointerType };
    try { plocha.setPointerCapture(ev.pointerId); } catch { /* starší prohlížeč */ }
  };
  const naPohyb = (ev) => {
    const p = prsty.get(ev.pointerId);
    if (!p) {
      if (ev.pointerType !== 'mouse') return;
      const id = ev.target.closest('[data-misto]')?.dataset.misto || (ev.target.closest('[data-kamera]') ? null : coJeTam(ev));
      if (id !== stav.nad) { stav.nad = id; plocha.classList.toggle('ktr-scena--ukazuje', !!id); probud(); }
      return;
    }
    const dx = ev.clientX - p[0], dy = ev.clientY - p[1];
    if (prsty.size === 2) {
      const [a, b] = [...prsty.values()], pred = Math.hypot(a[0] - b[0], a[1] - b[1]);
      p[0] = ev.clientX; p[1] = ev.clientY;
      const po = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (po > 10) { priblizit(pred / po); tah.posun = 99; }
      return;
    }
    p[0] = ev.clientX; p[1] = ev.clientY;
    tah.posun += Math.abs(dx) + Math.abs(dy);
    if (tah.posun <= 7) return;
    stav.cil = null;
    plocha.classList.add('ktr-scena--tah');
    stav.otoceni -= dx * 0.006;
    if (tah.typ === 'mouse') stav.naklon = Math.max(0.45, Math.min(1.25, stav.naklon + dy * 0.004));
    probud();
  };
  const naHore = (ev) => {
    if (!prsty.delete(ev.pointerId)) return;
    plocha.classList.remove('ktr-scena--tah');
    if (ev.type !== 'pointerup' || !tah || tah.posun > 7 || prsty.size) return;
    const id = tah.cil || coJeTam(ev);
    if (id) naMisto(id);
  };
  const priblizit = (k) => { stav.cil = null; stav.zoom = Math.max(0.18, Math.min(1.1, stav.zoom * k)); polozLidi(); probud(); };
  const kameraAkce = (a) => {
    if (a === 'celek') let_(cilKamery(null));
    else if (a === 'plus') priblizit(0.75);
    else if (a === 'minus') priblizit(1.34);
    else let_({ x: stav.x, z: stav.z, naklon: stav.naklon, zoom: stav.zoom, otoceni: stav.otoceni + (a === 'vlevo' ? -0.6 : 0.6) });
  };
  const posl = [['pointerdown', naDole], ['pointermove', naPohyb], ['pointerup', naHore], ['pointercancel', naHore]];
  for (const [e, f] of posl) plocha.addEventListener(e, f);
  const naZtratu = (ev) => { ev.preventDefault(); if (!stav.zruseno) naChybu(new Error('ztracený kontext WebGL')); };
  platno.addEventListener('webglcontextlost', naZtratu);
  const meric = new ResizeObserver(() => { if (zmenVelikost()) probud(); });
  meric.observe(plocha);
  const motiv = new MutationObserver(() => { obarvi(); probud(); });
  motiv.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  const naViditelnost = () => { if (!document.hidden) probud(); };
  document.addEventListener('visibilitychange', naViditelnost);
  document.fonts?.ready?.then(() => { for (const s of stitky.values()) s.w = 0; if (!stav.zruseno) probud(); });

  obarvi(); zmenVelikost(); stav.otoceni = cilKamery(null).otoceni; prekresliPohled(); renderer.shadowMap.needsUpdate = true; probud();

  return {
    aktualizuj, kamera: kameraAkce,
    /** Vykreslí hned; pro otisk plátna (kontrolní snímky). */
    nakresli: () => kresli(),
    /** Přehraje den; mistaDne[id] = [ráno, den, večer, noc]. */
    den: mistaDne => new Promise((hotovo) => {
      if (!pohyb || !stav.viditelne || document.hidden) { hotovo(); return; }
      const trasy = {};
      for (const [id, b] of Object.entries(mistaDne)) {
        const i = lide.get(id).i; const body = b.map((m, k) => mistoV(data, m, (i + k) % 9, 9, false));
        trasy[id] = [0, 1, 2].map(k => cestaMezi(data, body[k], body[k + 1], b[k] === b[k + 1]));
      }
      for (const z of mista.values()) z.cil = 0;
      for (const c of lide.values()) c.uvnitr = false;
      stav.vybrane = null;
      let_(cilKamery(null));
      let hotov = false;
      const konec = () => { if (!hotov) { hotov = true; hotovo(); } };
      stav.den = { t: 0, delka: 4.2, trasy, hotovo: konec };
      // pojistka: na velmi pomalém zařízení nebo ve skryté záložce hra nečeká
      setTimeout(() => { if (!hotov) { stav.den = null; svetla(1); prekresliPohled(); probud(); konec(); } }, 9000);
      probud();
    }),
    viditelnost(v) { stav.viditelne = v; if (v) { zmenVelikost(); probud(); } },
    stav: () => ({ bezi: stav.bezi, volani: renderer.info.render.calls, trojuhelniku: renderer.info.render.triangles, median: stav.median ?? null, kvalita: stav.kvalita, zoom: stav.zoom, vybrane: stav.vybrane, den: !!stav.den }),
    zrus() {
      if (stav.zruseno) return;
      stav.zruseno = true;
      meric.disconnect(); motiv.disconnect(); document.removeEventListener('visibilitychange', naViditelnost);
      for (const [e, f] of posl) plocha.removeEventListener(e, f);
      platno.removeEventListener('webglcontextlost', naZtratu);
      stav.den?.hotovo();
      scena.traverse((o) => { o.geometry?.dispose?.(); if (o.material?.dispose) o.material.dispose(); if (o.isInstancedMesh || o.isBatchedMesh) o.dispose?.(); });
      renderer.dispose();
      vrstva.innerHTML = '';
    },
  };
}
