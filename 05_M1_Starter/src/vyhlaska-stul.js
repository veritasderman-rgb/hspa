// Vyjednávací stůl: 3D pohled na hru Úhradová vyhláška (vyhlaska.html).
// Druhý pohled na TÝŽ stav, ne druhá hra: pravda je v posuvnících formuláře
// (src/vyhlaska.js) a počítá ji src/vyhlaska-engine.js. Tady jsou čisté funkce
// (rozesazení, stav stolu), kostra HTML a oživení. Scéna s three.js je v
// src/vyhlaska-stul-scena.js a načte se dynamickým importem, až je stůl vidět.
// Bez WebGL zůstanou tlačítka zástupců a panel, hra jde dohrát celá.

import { escapeHtml } from './page-shared.js';
import { totalCost, coverageFor, effectiveAlloc, moodContext, moodExplain } from './vyhlaska-engine.js';

/** Zástupci u stolu od levé ruky ministra dokola po pravou; nemocnice sedí naproti. */
export const ROZESAZENI = Object.freeze([
  'doprava', 'zzs', 'lazne', 'domaci_pece', 'fyzioterapie', 'prakticti', 'nasledna_luzkova',
  'akutni_luzkova',
  'ambulantni_specialiste', 'leky', 'laboratore', 'stomatologie', 'prostredky', 'gynekologie', 'ostatni_ambulantni',
]);
/** Položky, o kterých se nevyjednává: mají peníze na vedlejším stolku, ale nikdo za ně nesedí. */
export const VEDLE = Object.freeze(['centrove_leky', 'ostatni']);

/** Krátké názvy na štítky; plný název a zástupce ukazuje panel. */
export const KRATCE = Object.freeze({
  akutni_luzkova: 'Nemocnice', centrove_leky: 'Centrové léky', nasledna_luzkova: 'Následná péče',
  prakticti: 'Praktici', ambulantni_specialiste: 'Specialisté', stomatologie: 'Zubaři',
  gynekologie: 'Gynekologie', fyzioterapie: 'Fyzioterapie', laboratore: 'Laboratoře',
  domaci_pece: 'Domácí péče', ostatni_ambulantni: 'Dialýza a další', lazne: 'Lázně',
  doprava: 'Doprava', zzs: 'Záchranka', leky: 'Léky na recept', prostredky: 'Pomůcky', ostatni: 'Zákonné položky',
});

/** Nálada → značka na štítku, aby stav nenesla jen barva a postoj. */
export const ZNACKA = Object.freeze({ none: '', boost: '✚', agree: '✓', grudging: '~', no_deal: '✕', protest: '!' });
export const NALADA = Object.freeze({
  none: 'čeká na nabídku', boost: 'rozšíří péči', agree: 'podepsal', grudging: 'podepsal s výhradami',
  no_deal: 'bez dohody', protest: 'protestuje',
});

/**
 * Stav stolu z posuvníků: kolik miliard leží před kým, kolik do požadavku chybí
 * a jak se kdo tváří. Peníze jsou to, co segment opravdu dostane (krytí).
 * @returns {{mista:Array, zbyva:number, rezerva:number, deficit:number, kryti:number, zacato:boolean}}
 */
export function stavStolu(segments, alloc, params) {
  const cena = totalCost(segments, alloc, params.scale);
  const kryti = coverageFor(cena, params.envelopeMld, params.reserveMld);
  const plati = effectiveAlloc(segments, alloc, params);
  const ctx = moodContext(segments, plati);
  const zacato = segments.some(s => (Number(alloc[s.id]) || 0) > 0);
  const mista = segments.map((s) => {
    const slib = Number(alloc[s.id]) || 0;
    const zaklad = s.baseline_mld * params.scale;
    const ex = moodExplain(s, plati[s.id], ctx, slib);
    const vyjednava = s.dr_segment !== false;
    return {
      id: s.id, vyjednava, slib, plati: plati[s.id],
      mld: zaklad * plati[s.id] / 100,
      chybi: Math.max(0, zaklad * (s.demand_pct - plati[s.id]) / 100),
      nalada: slib > 0 ? ex.mood : 'none',
      proc: ex.text,
    };
  });
  return {
    mista, zacato,
    zbyva: Math.max(0, params.envelopeMld - cena),
    rezerva: Math.max(0, params.reserveMld - Math.max(0, cena - params.envelopeMld)),
    deficit: Math.max(0, cena - params.envelopeMld),
    kryti: kryti.ratio,
  };
}

/** Miliardy rozložené do sloupců po deseti (jeden sloupec = 10 mld, mince = 1 mld). */
export function sloupce(mld) {
  const out = [];
  let zbytek = Math.max(0, Number(mld) || 0);
  while (zbytek > 0.004) { out.push(Math.min(10, zbytek)); zbytek -= 10; }
  return out;
}

/**
 * Místa kolem oválu: ministr sedí vpředu (+z), mezera kolem něj je volná.
 * Zástupci mají stejné rozestupy po obvodu, ne po úhlu, aby se na bocích netísnili.
 */
export function mistaKolem(n, rx, rz, mezera = 0.62) {
  const K = 720;
  const bod = (t) => [rx * Math.sin(t), rz * Math.cos(t)];
  const od = mezera, do_ = Math.PI * 2 - mezera;
  const delky = [0];
  let [px, pz] = bod(od);
  for (let i = 1; i <= K; i++) {
    const [x, z] = bod(od + (do_ - od) * i / K);
    delky.push(delky[i - 1] + Math.hypot(x - px, z - pz));
    px = x; pz = z;
  }
  const out = [];
  for (let m = 0; m < n; m++) {
    const cil = n === 1 ? delky[K] / 2 : delky[K] * m / (n - 1);
    let i = delky.findIndex(d => d >= cil - 1e-9);
    if (i < 0) i = K;
    // Zleva doprava: t roste od přední strany přes +x; zrcadlíme, aby první seděl po levé ruce.
    const [x, z] = bod(od + (do_ - od) * i / K);
    out.push([-x, z]);
  }
  return out;
}

const cz = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('cs-CZ', { maximumFractionDigits: d });

/** Věta nad stolem; stejná slova čte i čtečka obrazovky. */
export function souhrnStolu(stav) {
  const u = stav.mista.filter(m => m.vyjednava);
  if (!stav.zacato) return `U stolu sedí ${u.length} zástupců a všichni čekají na nabídku. Vyberte prvního.`;
  const podpis = u.filter(m => ['boost', 'agree', 'grudging'].includes(m.nalada)).length;
  const protest = u.filter(m => m.nalada === 'protest').length;
  const ceka = u.filter(m => m.nalada === 'none').length;
  const casti = [`Podepsalo ${podpis} z ${u.length}`];
  if (protest) casti.push(`protestuje ${protest}`);
  if (ceka) casti.push(`${ceka} ještě čeká`);
  casti.push(stav.deficit > 0.05 ? `chybí ${cz(stav.deficit)} mld` : `v obálce zbývá ${cz(stav.zbyva)} mld`);
  return `${casti.join(', ')}.`;
}

export function stulHtml(segments) {
  const podle = new Map(segments.map(s => [s.id, s]));
  const tlacitko = (id) => podle.has(id) ? `<button type="button" class="vs-kdo" data-kdo="${escapeHtml(id)}" data-nalada="none" aria-pressed="false"><span class="vs-kdo-n">${escapeHtml(KRATCE[id] || podle.get(id).label)}</span><span class="vs-kdo-s"></span></button>` : '';
  return `
    <figure class="vs-figura" aria-labelledby="vsNadpis">
      <figcaption class="vs-hlava">
        <h2 class="vh-h" id="vsNadpis">Vyjednávací stůl</h2>
        <p class="vs-popis">Sedíte na místě ministra. Klepněte na zástupce a řekněte mu, kolik dostane. Jedna mince je miliarda, obrys ukazuje, kolik mu do požadavku chybí.</p>
      </figcaption>
      <div class="vs-plocha" data-plocha>
        <canvas class="vs-platno" aria-hidden="true"></canvas>
        <div class="vs-stitky" data-stitky aria-hidden="true"></div>
        <p class="vs-nacitam" data-nacitam>Připravuji stůl…</p>
      </div>
      <p class="vs-souhrn" data-souhrn role="status"></p>
      <div class="vs-panel" data-panel></div>
      <div class="vs-seznam" role="group" aria-label="Zástupci u stolu">${ROZESAZENI.map(tlacitko).join('')}</div>
      <div class="vs-seznam vs-seznam--vedle" role="group" aria-label="Položky, o kterých se nevyjednává"><span class="vs-vedle-n">Nevyjednává se o nich:</span>${VEDLE.map(tlacitko).join('')}</div>
    </figure>`;
}

function umiWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch { return false; }
}

/**
 * Oživí stůl.
 * @param {HTMLElement} host
 * @param {{segments:Array, params:object, reakce:Function, nastavPct:Function, max?:number, nactiScenu?:Function}} o
 *   nastavPct(id, pct) zapíše hodnotu do posuvníku formuláře a hru přepočítá.
 * @returns {{obnov:Function}} obnov(alloc) volá hra po každé změně
 */
export function wireStul(host, { segments, params, nastavPct, max = 15, nactiScenu = () => import('./vyhlaska-stul-scena.js') }) {
  host.innerHTML = stulHtml(segments);
  const podle = new Map(segments.map(s => [s.id, s]));
  const $ = (s) => host.querySelector(s);
  const panel = $('[data-panel]');
  const plocha = $('[data-plocha]');
  let vybrano = 'akutni_luzkova';
  let stav = null;
  let scena = null;

  const kresliPanel = () => {
    const s = podle.get(vybrano);
    const r = s.representative || {};
    panel.innerHTML = `
      <div class="vs-p-hlava"><strong>${escapeHtml(s.label)}</strong><span>${escapeHtml(r.role || '')}</span></div>
      <p class="vs-p-arg">„${escapeHtml(r.argument || '')}“</p>
      <div class="vs-p-ovl">
        <button type="button" class="vs-krok" data-krok="-0.5" aria-label="Ubrat půl procenta">−</button>
        <input type="range" class="vs-posuv" min="0" max="${max}" step="0.5" aria-label="Růst úhrad: ${escapeHtml(s.label)}, požadavek ${cz(s.demand_pct)} procent">
        <button type="button" class="vs-krok" data-krok="0.5" aria-label="Přidat půl procenta">+</button>
        <output class="vs-p-pct"></output>
      </div>
      <button type="button" class="vs-dej" data-dej>Dát, co žádá (+${cz(s.demand_pct)} %, ${cz(s.baseline_mld * params.scale * s.demand_pct / 100)} mld)</button>
      <p class="vs-p-proc"></p>
      <p class="vs-p-reakce"></p>`;
  };

  const obnovPanel = () => {
    const s = podle.get(vybrano);
    const m = stav.mista.find(x => x.id === vybrano);
    const posuv = panel.querySelector('.vs-posuv');
    if (Number(posuv.value) !== m.slib) posuv.value = String(m.slib);
    posuv.setAttribute('aria-valuetext', `${cz(m.slib)} procent, ${cz(m.mld)} miliardy`);
    panel.dataset.nalada = m.vyjednava ? m.nalada : 'none';
    panel.querySelector('.vs-p-pct').textContent = `+${cz(m.slib)} % · ${cz(m.mld)} mld`;
    panel.querySelector('.vs-p-proc').textContent = m.nalada === 'none' ? 'Zatím bez nabídky.' : m.proc;
    const veta = m.nalada === 'none' ? '' : s.escalation?.[m.nalada] || '';
    panel.querySelector('.vs-p-reakce').textContent = veta ? `„${veta}“` : '';
  };

  const oznacTlacitka = () => {
    for (const b of host.querySelectorAll('[data-kdo]')) {
      const m = stav?.mista.find(x => x.id === b.dataset.kdo);
      b.setAttribute('aria-pressed', String(b.dataset.kdo === vybrano));
      if (!m) continue;
      // Položka, o které se nevyjednává, nemá co podepsat: ukazuje jen procenta.
      const nalada = m.vyjednava ? m.nalada : 'none';
      const pct = m.slib > 0 ? `+${cz(m.slib)} %` : '';
      b.dataset.nalada = nalada;
      b.querySelector('.vs-kdo-s').textContent = `${pct} ${ZNACKA[nalada]}`.trim();
      const popis = [m.vyjednava ? NALADA[nalada] : 'nevyjednává se', pct && `plus ${cz(m.slib)} procent`].filter(Boolean).join(', ');
      b.setAttribute('aria-label', `${KRATCE[m.id]}: ${popis}`);
    }
  };

  const vyber = (id) => {
    if (!podle.has(id) || id === vybrano) return;
    vybrano = id;
    kresliPanel();
    if (stav) obnovPanel();
    oznacTlacitka();
    scena?.vyber(id);
  };

  const obnov = (alloc) => {
    stav = stavStolu(segments, alloc, params);
    $('[data-souhrn]').textContent = souhrnStolu(stav);
    obnovPanel();
    oznacTlacitka();
    scena?.nastav(stav);
  };

  host.addEventListener('click', (e) => {
    const kdo = e.target.closest('[data-kdo]');
    if (kdo) { vyber(kdo.dataset.kdo); return; }
    const m = stav?.mista.find(x => x.id === vybrano);
    if (!m) return;
    const krok = e.target.closest('[data-krok]');
    if (krok) nastavPct(vybrano, Math.min(max, Math.max(0, m.slib + Number(krok.dataset.krok))));
    else if (e.target.closest('[data-dej]')) nastavPct(vybrano, podle.get(vybrano).demand_pct);
  });
  panel.addEventListener('input', (e) => {
    if (e.target.matches('.vs-posuv')) { e.stopPropagation(); nastavPct(vybrano, Number(e.target.value)); }
  });

  kresliPanel();

  const bezSceny = () => { plocha.hidden = true; scena = null; };
  if (!umiWebGL()) bezSceny();
  else {
    const spust = async () => {
      try {
        const { spustStul } = await nactiScenu();
        scena = await spustStul(plocha, {
          pohyb: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          naVyber: vyber, naChybu: bezSceny,
        });
        $('[data-nacitam]')?.remove();
        scena.vyber(vybrano);
        if (stav) scena.nastav(stav);
      } catch (err) {
        console.error('vyjednávací stůl:', err);
        bezSceny();
      }
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((z) => {
        if (z.some(x => x.isIntersecting)) { io.disconnect(); spust(); }
      }, { rootMargin: '300px' });
      io.observe(plocha);
    } else spust();
  }
  return { obnov };
}

