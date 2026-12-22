// Krizový štáb: rozhraní hry (laboratoř modulu „Jak stát hlídá nákazy“).
// Vstup je spust(plocha, lab, { storage }) – stejný tvar jako u ostatních
// laboratoří kurzu (src/kurz-lab.js). Pravidla jsou v src/kurz-stab-jadro.js,
// poradci v src/kurz-stab-brifinky.js; tady je jen kreslení a ukládání.
// Stav hry drží localStorage (klíč KLIC), takže jde pokračovat. Na certifikát
// kurzu hra vliv nemá.

import { escapeHtml } from './kurz-engine.js';
import {
  novaHra, odehrajKolo, souhrnHry, srovnani, znamky, lzeZapnout, scenarPodleId, opatreniScenare,
  vladaVyhlasi, snemovnaProdlouzi, POCET_KOL, DNI_V_KOLE, UROVNE, VERZE_STAVU,
} from './kurz-stab-jadro.js';
import { novyStab, vymenyKola, brifinky, zapisRozhodnuti, textVymeny } from './kurz-stab-brifinky.js';

export const KLIC = 'hspa-kurz-stab';
const e = escapeHtml;
const cislo = (n, des = 0) => Number(n).toLocaleString('cs-CZ', { maximumFractionDigits: des, minimumFractionDigits: des });
const cele = n => cislo(Math.round(n));
const procent = x => `${cele(x * 100)} %`;
// Na úzké obrazovce se skupiny opatření otevírají postupně, aby seznam nebyl nekonečný.
const uzko = () => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 720px)').matches;
const minus = s => String(s).replace('-', '−');

let data = null;
let brif = null;
let hlasManifest = null;

async function nactiJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

function pripojStyly() {
  if (document.querySelector('link[data-kurz-stab-css]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'src/kurz-stab.css';
  l.dataset.kurzStabCss = '1';
  document.head.appendChild(l);
}

/* ---------- ukládání ---------- */

function nacti(storage) {
  try {
    const u = JSON.parse(storage?.getItem(KLIC) || 'null');
    if (u && u.v === VERZE_STAVU && u.stav?.verze === VERZE_STAVU && data.scenare.some(s => s.id === u.stav.scenarId)) return u;
  } catch { /* poškozený záznam se zahodí */ }
  return null;
}
function uloz(storage, hra) {
  try {
    if (hra) storage?.setItem(KLIC, JSON.stringify({ v: VERZE_STAVU, ...hra }));
    else storage?.removeItem(KLIC);
  } catch { /* bez úložiště hra běží dál, jen si nic nepamatuje */ }
}

/* ---------- příprava kola ---------- */

/** Výchozí volba pro další kolo: co platilo, platí dál. */
function vychoziVyber(stav, scenar) {
  const katalog = opatreniScenare(data, scenar);
  return {
    opatreni: Object.keys(stav.aktivni).filter(id => { const o = katalog.find(x => x.id === id); return o && o.kdo !== 'zakon' && lzeZapnout(stav, o).lze; }),
    nouzovyStav: false,
    zakony: [],
  };
}

function pripravKolo(hra) {
  const scenar = scenarPodleId(data, hra.stav.scenarId);
  const v = vymenyKola(hra.stab, hra.stav, brif);
  const b = brifinky(v.stab, hra.stav, data, brif);
  return { ...hra, stab: b.stab, karty: b.karty, vymena: v.vymena, vyber: vychoziVyber(hra.stav, scenar) };
}

function zalozHru(scenarId) {
  const seed = (Math.floor(Math.random() * 0x7fffffff) ^ Date.now()) | 0;
  return pripravKolo({ stav: novaHra(data, scenarId, seed), stab: novyStab(brif, seed), zvuk: false });
}

/* ---------- grafy ---------- */

function grafHtml(stav, scenar) {
  const dny = stav.historie.flatMap(h => h.denne.map(d => ({ ...d, kolo: h.kolo, kapacita: h.kapacita })));
  const W = 640, H = 150, L = 6, P = 6, T = 14, B = 20;
  const sirka = (W - L - P) / (POCET_KOL * DNI_V_KOLE);
  const osaX = Array.from({ length: POCET_KOL }, (_, i) => `<text x="${L + (i + 0.5) * DNI_V_KOLE * sirka}" y="${H - 5}" text-anchor="middle" class="kur-stab-graf-osa${i + 1 === stav.kolo ? ' kur-stab-graf-osa--ted' : ''}">${i + 1}</text>`).join('');
  const delici = Array.from({ length: POCET_KOL - 1 }, (_, i) => `<line x1="${L + (i + 1) * DNI_V_KOLE * sirka}" x2="${L + (i + 1) * DNI_V_KOLE * sirka}" y1="${T}" y2="${H - B}" class="kur-stab-graf-mriz"/>`).join('');
  const vyska = H - T - B;

  const maxH = Math.max(10, ...dny.map(d => d.hlaseno));
  const sloupce = dny.map((d, i) => {
    const h = d.hlaseno / maxH * vyska;
    return `<rect x="${(L + i * sirka).toFixed(1)}" y="${(H - B - h).toFixed(1)}" width="${Math.max(1, sirka - 0.6).toFixed(1)}" height="${h.toFixed(1)}" class="kur-stab-graf-sloupec${d.kolo === stav.kolo ? ' kur-stab-graf-sloupec--ted' : ''}"/>`;
  }).join('');

  const maxL = Math.max(scenar.model.luzka * 1.1, ...dny.map(d => Math.max(d.luzka, d.kapacita)));
  const yL = v => H - B - v / maxL * vyska;
  const cara = dny.map((d, i) => `${i ? 'L' : 'M'}${(L + (i + 0.5) * sirka).toFixed(1)},${yL(d.luzka).toFixed(1)}`).join('');
  const plocha = dny.length ? `${cara}L${(L + (dny.length - 0.5) * sirka).toFixed(1)},${H - B}L${L + 0.5 * sirka},${H - B}Z` : '';
  const kapacita = stav.historie.map((h, i) => `M${L + i * DNI_V_KOLE * sirka},${yL(h.kapacita).toFixed(1)}h${(DNI_V_KOLE * sirka).toFixed(1)}`).join('');

  const h = stav.historie[stav.historie.length - 1];
  const popisH = h ? `Hlášené případy po dnech. V posledním kole ${cele(h.hlaseno)} za 14 dní, nejvyšší denní hodnota za celou hru ${cele(maxH)}.` : 'Hlášené případy po dnech, zatím bez dat.';
  const popisL = h ? `Obsazená lůžka po dnech. Na konci posledního kola ${cele(h.luzka)} z ${cele(h.kapacita)}.` : 'Obsazená lůžka po dnech, zatím bez dat.';
  const ram = (obsah, popis) => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${e(popis)}" class="kur-stab-graf-svg" preserveAspectRatio="none">${delici}<line x1="${L}" x2="${W - P}" y1="${H - B}" y2="${H - B}" class="kur-stab-graf-zaklad"/>${obsah}${osaX}</svg>`;
  return `
    <div class="kur-stab-grafy">
      <figure class="kur-stab-graf">
        <figcaption><strong>Hlášené případy denně</strong><span>nejvýš ${cele(maxH)}</span></figcaption>
        ${ram(sloupce, popisH)}
      </figure>
      <figure class="kur-stab-graf">
        <figcaption><strong>Obsazená lůžka</strong><span>čárkovaně kapacita</span></figcaption>
        ${ram(`<path d="${plocha}" class="kur-stab-graf-plocha"/><path d="${cara}" class="kur-stab-graf-cara"/><path d="${kapacita}" class="kur-stab-graf-kapacita"/>`, popisL)}
      </figure>
      <p class="kur-stab-graf-pozn">Vodorovně kola hry (jedno kolo je 14 dní). Hlášení ukazuje nákazy staré zhruba týden a jen tu část, kterou zachytí testy.</p>
    </div>`;
}

/* ---------- části obrazovky ---------- */

function upozorneniHtml(scenar) {
  return `<p class="kur-stab-upozorneni" role="note"><strong>Model, ne skutečnost.</strong> ${e(data.upozorneni)}${scenar ? ` ${e(scenar.upozorneni)}` : ''}</p>`;
}

function dlazdiceHtml(stav, scenar) {
  const h = stav.historie[stav.historie.length - 1];
  const N = scenar.model.demographics.totalPopulation;
  const trend = !h ? '' : h.rust > 0.1 ? `roste, ${minus(`+${cele(h.rust * 100)} %`)}` : h.rust < -0.1 ? `klesá, ${minus(`${cele(h.rust * 100)} %`)}` : 'beze změny';
  const obs = h ? h.obsazenost : 0;
  const stavLuzek = !h ? 'volno' : h.dniPretizeni > 0 ? 'přetíženo' : obs >= 0.9 ? 'na hraně' : obs >= 0.6 ? 'napjato' : obs >= 0.25 ? 'plní se' : 'volno';
  const d = stav.duvera;
  const stavDuvery = d >= 65 ? 'vysoká' : d >= 50 ? 'drží' : d >= 35 ? 'klesá' : d >= 20 ? 'nízká' : 'zhroucená';
  const meter = (hodnota, trida) => `<span class="kur-stab-meter" aria-hidden="true"><span class="kur-stab-meter-pln ${trida}" style="width:${Math.max(0, Math.min(100, hodnota)).toFixed(0)}%"></span></span>`;
  return `
    <dl class="kur-stab-dlazdice">
      <div class="kur-stab-dl"><dt>Hlášené případy za 14 dní</dt><dd><strong>${h ? cele(h.hlaseno) : '0'}</strong><span>${h ? `${e(trend)} · ${cele(h.hlaseno / N * 100000)} na 100 tisíc` : 'první hlášení přijde po prvním kole'}</span></dd></div>
      <div class="kur-stab-dl"><dt>Lůžka pro nakažené</dt><dd><strong>${h ? `${cele(h.luzka)} z ${cele(h.kapacita)}` : `0 z ${cele(scenar.model.luzka)}`}</strong>${meter(obs * 100, obs >= 0.9 ? 'kur-stab-meter--zle' : obs >= 0.6 ? 'kur-stab-meter--pozor' : '')}<span>${e(stavLuzek)}${h ? ` · za 14 dní ${cele(h.umrti)} úmrtí` : ''}</span></dd></div>
      <div class="kur-stab-dl"><dt>Důvěra veřejnosti</dt><dd><strong>${cele(d)} ze 100</strong>${meter(d, d < 35 ? 'kur-stab-meter--zle' : d < 50 ? 'kur-stab-meter--pozor' : '')}<span>${e(stavDuvery)}${h ? ` · ${minus(`${h.zmenaDuvery > 0 ? '+' : ''}${cislo(h.zmenaDuvery, 1)}`)} za kolo` : ''}</span></dd></div>
      <div class="kur-stab-dl"><dt>Ztráta výkonu ekonomiky</dt><dd><strong>${cislo(stav.ekonomika, 1)} %</strong><span>${h ? `v posledním kole ${cislo(h.cenaEkonomika, 2)} %` : 'zatím žádná'} · odhad modelu</span></dd></div>
    </dl>`;
}

function nazevOpatreni(id) {
  return data.opatreni.find(o => o.id === id)?.nazev || id;
}

function udalostiHtml(hra) {
  const h = hra.stav.historie[hra.stav.historie.length - 1];
  const polozky = [];
  for (const u of h?.udalosti || []) {
    const t = data.texty.udalosti[u.id];
    if (!t) continue;
    let text = t.text.replaceAll('{opatreni}', u.opatreni ? nazevOpatreni(u.opatreni) : '');
    if (u.duvod && data.texty.duvody[u.duvod] && (u.id === 'vlada_vyhlasila' || u.id === 'snemovna_prodlouzila' || u.id === 'snemovna_odmitla')) text += ` Rozhodlo: ${data.texty.duvody[u.duvod]}.`;
    polozky.push({ titulek: t.titulek, text });
  }
  if (hra.vymena) polozky.push(textVymeny(hra.vymena, brif));
  if (h) {
    const slozky = h.slozkyDuvery.filter(s => Math.abs(s.hodnota) >= 0.3).map(s => `${data.texty.slozkyDuvery[s.id]} ${minus(`${s.hodnota > 0 ? '+' : ''}${cislo(s.hodnota, 1)}`)}`);
    if (slozky.length) polozky.push({ titulek: 'Co pohnulo důvěrou', text: `${slozky.join(', ')}.` });
    if (h.nasyceneTesty >= 3) polozky.push({ titulek: 'Testy na stropu', text: `Po ${h.nasyceneTesty} dní ze 14 testy nestačily. Hlášených případů je proto méně, než kolik jich doopravdy přibylo.` });
  }
  if (!polozky.length) return '';
  return `
    <section class="kur-stab-udalosti" aria-labelledby="kurStabUdalosti">
      <h4 id="kurStabUdalosti" class="kur-stab-h4">Co se stalo v minulém kole</h4>
      <ul>${polozky.map(p => `<li><strong>${e(p.titulek)}.</strong> ${e(p.text)}</li>`).join('')}</ul>
    </section>`;
}

function chipDoporuceni(karta, stav) {
  const d = karta.doporuceni;
  if (d.typ === 'drzet' || !d.opatreni) return '<p class="kur-stab-rada"><span class="kur-stab-rada-typ">Rada: nic neměnit</span></p>';
  const o = data.opatreni.find(x => x.id === d.opatreni);
  let akce = d.typ === 'ubrat' ? 'Zrušit' : 'Zavést';
  let dovetek = '';
  if (d.typ === 'pridat' && o.kdo === 'vlada' && !stav.nouzovyStav) { akce = 'Navrhnout vládě nouzový stav kvůli'; dovetek = ''; }
  if (d.typ === 'pridat' && o.kdo === 'zakon') akce = 'Navrhnout zákon';
  return `<p class="kur-stab-rada"><span class="kur-stab-rada-typ">Rada: ${e(akce.toLowerCase())}</span> <span class="kur-stab-rada-co">${e(o.nazev)}</span>${dovetek}
    <button type="button" class="kur-stab-male" data-stab-rada="${e(karta.role)}">Přijmout radu</button></p>`;
}

function brifinkyHtml(hra) {
  const zvuk = hlasDostupny();
  return `
    <section class="kur-stab-brifinky" aria-labelledby="kurStabBrif">
      <div class="kur-stab-hlava">
        <h4 id="kurStabBrif" class="kur-stab-h4">Brífink štábu</h4>
        ${zvuk ? `<label class="kur-stab-zvuk"><input type="checkbox" data-stab-zvuk ${hra.zvuk ? 'checked' : ''}> Zvuk brífinků</label>` : ''}
      </div>
      <p class="kur-stab-pozn">Postavy jsou smyšlené. Poradci radí každý za svůj obor, takže si často odporují. Rozhodnutí je na vás.${zvuk && hra.zvuk ? ' Namluvená je část vět (úvod, stav, události a doporučení), a zatím ne u všech poradců; hlasy jsou syntetické.' : ''}</p>
      <ol class="kur-stab-karty">
        ${hra.karty.map(k => `
          <li class="kur-stab-karta${k.novy ? ' kur-stab-karta--novy' : ''}">
            <div class="kur-stab-karta-hlava">
              <span class="kur-stab-avatar" aria-hidden="true">${e(k.jmeno.split(' ').map(s => s[0]).join(''))}</span>
              <div><strong class="kur-stab-jmeno">${e(k.jmeno)}</strong>${k.novy ? ' <span class="kur-stab-stitek">nově ve štábu</span>' : ''}<span class="kur-stab-role">${e(k.roleNazev)}</span></div>
              ${zvuk && hra.zvuk && k.vety.some(zvukVety) ? `<button type="button" class="kur-stab-male kur-stab-prehrat" data-stab-prehrat="${e(k.role)}" aria-label="Přehrát brífink: ${e(k.jmeno)}">Přehrát</button>` : ''}
            </div>
            <p class="kur-stab-rec">${k.vety.map(v => e(v.text)).join(' ')}</p>
            <p class="kur-stab-data">${e(k.data)}</p>
            ${chipDoporuceni(k, hra.stav)}
          </li>`).join('')}
      </ol>
    </section>`;
}

function opatreniHtml(hra, scenar) {
  const { stav, vyber } = hra;
  const katalog = opatreniScenare(data, scenar);
  const zdroj = id => data.pravo.zdroje.find(z => z.id === id);
  const skupiny = UROVNE.map(u => {
    const polozky = katalog.filter(o => o.kdo === u);
    if (!polozky.length) return '';
    const info = data.urovne[u];
    let nadstavba = '';
    if (u === 'vlada') {
      if (stav.nouzovyStav) {
        const konci = stav.nouzovyStav.doKola < stav.kolo + 1;
        const s = konci ? snemovnaProdlouzi(stav, scenar) : null;
        nadstavba = konci
          ? `<p class="kur-stab-stav-ns">Třicet dnů nouzového stavu uplynulo. Když necháte zapnuté některé krizové opatření nebo o prodloužení požádáte, bude hlasovat Sněmovna. ${s.ano ? 'Podle nálady by souhlas dala.' : 'Podle nálady by souhlas nedala.'}</p>
             <label class="kur-stab-prepinac"><input type="checkbox" data-stab-nouze ${vyber.nouzovyStav ? 'checked' : ''}> Požádat o prodloužení nouzového stavu</label>`
          : `<p class="kur-stab-stav-ns"><strong>Nouzový stav platí</strong> do konce kola ${stav.nouzovyStav.doKola}. Vláda může nařídit krizová opatření.</p>`;
      } else {
        const v = vladaVyhlasi(stav, scenar);
        nadstavba = `<p class="kur-stab-stav-ns">Nouzový stav neplatí. ${v.ano ? 'Vláda by teď návrhu nejspíš vyhověla.' : 'Vláda zatím důvod nevidí: chce plnící se lůžka, vysoké a rostoucí počty případů nebo přibývající úmrtí.'}</p>
          <label class="kur-stab-prepinac"><input type="checkbox" data-stab-nouze ${vyber.nouzovyStav ? 'checked' : ''}> Navrhnout vládě vyhlášení nouzového stavu</label>`;
      }
    }
    const radky = polozky.map(o => {
      const l = lzeZapnout(stav, o);
      const zakon = o.kdo === 'zakon';
      const z = stav.zakony[o.id];
      const zapnuto = zakon ? vyber.zakony.includes(o.id) : vyber.opatreni.includes(o.id);
      const plati = !!stav.aktivni[o.id];
      // Krizové opatření jde předvybrat spolu s návrhem nouzového stavu; platit začne, až ho vláda vyhlásí.
      const cekaNaVladu = o.kdo === 'vlada' && !stav.nouzovyStav;
      const zamceno = zakon ? !!z : (!l.lze && !cekaNaVladu);
      let stavText = '';
      if (zakon && z?.ucinny) stavText = 'Zákon platí.';
      else if (zakon && z) stavText = `V Parlamentu, účinný od kola ${z.navrzen + scenar.pravidla.zakonKol}.`;
      else if (!l.lze && !cekaNaVladu) stavText = data.texty.nelze[l.duvod] || '';
      else if (cekaNaVladu) stavText = 'Začne platit, jen když vláda vyhlásí nouzový stav.';
      else if (plati) stavText = `Platí ${stav.aktivni[o.id]}. kolo.`;
      const ceny = [];
      if ((o.cenaDuvera || 0) > 0) ceny.push(`důvěra ${o.cenaDuvera >= 2 ? '−−−' : o.cenaDuvera >= 1 ? '−−' : '−'}`);
      if ((o.cenaDuvera || 0) < 0) ceny.push('důvěra +');
      if ((o.cenaEkonomika || 0) >= 0.04) ceny.push(`ekonomika ${o.cenaEkonomika >= 0.2 ? '−−−' : o.cenaEkonomika >= 0.1 ? '−−' : '−'}`);
      const pravo = o.pravo ? `
        <details class="kur-stab-pravo">
          <summary>Právní základ</summary>
          <p>${e(o.pravo.text)}</p>
          <ul>${o.pravo.zdroje.map(id => { const x = zdroj(id); return `<li><a href="${e(x.url)}" target="_blank" rel="noopener">${e(x.predpis)}</a>, ${e(x.zneni)}: „${e(x.citace)}“</li>`; }).join('')}</ul>
        </details>` : '';
      return `
        <li class="kur-stab-op${zapnuto ? ' kur-stab-op--zap' : ''}${zamceno ? ' kur-stab-op--zamek' : ''}">
          <button type="button" class="kur-stab-op-tl" data-stab-op="${e(o.id)}" aria-pressed="${zapnuto || (zakon && !!z) ? 'true' : 'false'}" ${zamceno ? 'disabled' : ''}>
            <span class="kur-stab-op-znak" aria-hidden="true"></span>
            <span class="kur-stab-op-text"><span class="kur-stab-op-nazev">${e(zakon && !z ? `Navrhnout zákon: ${o.nazev}` : o.nazev)}</span><span class="kur-stab-op-ucinek">${e(o.ucinek)}</span></span>
          </button>
          <p class="kur-stab-op-meta">${ceny.length ? `<span class="kur-stab-op-ceny">${e(ceny.join(' · '))}</span>` : ''}${stavText ? `<span class="kur-stab-op-stav">${e(stavText)}</span>` : ''}</p>
          <p class="kur-stab-op-popis">${e(o.popis)}</p>
          ${pravo}
        </li>`;
    }).join('');
    const pocet = polozky.filter(o => (o.kdo === 'zakon' ? vyber.zakony.includes(o.id) || stav.zakony[o.id] : vyber.opatreni.includes(o.id))).length;
    return `
      <details class="kur-stab-skupina" data-stab-skupina="${u}" ${(hra.otevrene ? hra.otevrene[u] !== false : (!uzko() || pocet > 0 || u === 'bez' || u === 'khs')) ? 'open' : ''}>
        <summary><span class="kur-stab-skupina-nazev">${e(info.nazev)}</span><span class="kur-stab-skupina-kdo">nařizuje: ${e(info.kdo)}</span><span class="kur-stab-skupina-pocet">${pocet} z ${polozky.length}</span></summary>
        <p class="kur-stab-skupina-popis">${e(info.popis)}</p>
        ${nadstavba}
        <ul class="kur-stab-seznam">${radky}</ul>
      </details>`;
  }).join('');
  return `
    <section class="kur-stab-opatreni" aria-labelledby="kurStabOp">
      <h4 id="kurStabOp" class="kur-stab-h4">Opatření na další kolo</h4>
      <p class="kur-stab-pozn">Seřazeno podle toho, kdo je smí nařídit. Minusy ukazují, kolik opatření stojí důvěry a výkonu ekonomiky.</p>
      ${skupiny}
    </section>`;
}

function listaHtml(hra) {
  const pred = new Set(Object.keys(hra.stav.aktivni).filter(id => data.opatreni.find(o => o.id === id)?.kdo !== 'zakon'));
  const ted = new Set(hra.vyber.opatreni);
  const plus = [...ted].filter(id => !pred.has(id)).length + hra.vyber.zakony.length;
  const minusy = [...pred].filter(id => !ted.has(id)).length;
  const zmeny = plus || minusy ? `nově ${plus}, zrušeno ${minusy}` : 'beze změny';
  const posledni = hra.stav.kolo + 1 === POCET_KOL;
  return `
    <div class="kur-stab-lista">
      <p class="kur-stab-lista-text"><strong>Kolo ${hra.stav.kolo + 1} z ${POCET_KOL}</strong> · vybráno ${ted.size} opatření (${zmeny})${hra.vyber.nouzovyStav ? ' · návrh vládě' : ''}</p>
      <button type="button" class="kur-tlacitko" data-stab-dal>${posledni ? 'Uzavřít poslední kolo' : 'Uzavřít kolo'}</button>
    </div>`;
}

function koloHtml(hra) {
  const scenar = scenarPodleId(data, hra.stav.scenarId);
  const kolo = hra.stav.kolo + 1;
  const tecky = Array.from({ length: POCET_KOL }, (_, i) => `<span class="kur-stab-tecka${i < hra.stav.kolo ? ' kur-stab-tecka--hotovo' : i === hra.stav.kolo ? ' kur-stab-tecka--ted' : ''}"></span>`).join('');
  return `
    <div class="kur-stab-hra">
      <header class="kur-stab-zahlavi">
        <p class="kur-stab-kicker">${e(scenar.nazev)} · ${e(scenar.stitek)}</p>
        <h3 class="kur-stab-h3" data-stab-nadpis tabindex="-1">Kolo ${kolo} z ${POCET_KOL}<span> · ${kolo * 2 - 1}. a ${kolo * 2}. týden</span></h3>
        <div class="kur-stab-tecky" role="img" aria-label="Odehráno ${hra.stav.kolo} z ${POCET_KOL} kol">${tecky}</div>
      </header>
      ${upozorneniHtml(null)}
      ${udalostiHtml(hra)}
      <section aria-labelledby="kurStabPrehled">
        <h4 id="kurStabPrehled" class="kur-stab-h4">Situace</h4>
        ${dlazdiceHtml(hra.stav, scenar)}
        ${grafHtml(hra.stav, scenar)}
      </section>
      ${brifinkyHtml(hra)}
      ${opatreniHtml(hra, scenar)}
      ${listaHtml(hra)}
      <p class="kur-stab-konec-hry"><button type="button" class="kur-stab-odkaz" data-stab-znovu>Ukončit hru a začít znovu</button></p>
    </div>`;
}

function uvodHtml(ulozena) {
  const pokracovat = ulozena && !ulozena.stav.konec ? `
    <div class="kur-stab-pokracovat">
      <p><strong>Máte rozehranou hru:</strong> ${e(scenarPodleId(data, ulozena.stav.scenarId).nazev)}, kolo ${ulozena.stav.kolo + 1} z ${POCET_KOL}.</p>
      <p><button type="button" class="kur-tlacitko" data-stab-pokracovat>Pokračovat</button></p>
    </div>` : '';
  return `
    <div class="kur-stab-uvod">
      ${upozorneniHtml(null)}
      ${pokracovat}
      <h3 class="kur-stab-h3" data-stab-nadpis tabindex="-1">Vaše role</h3>
      <p>${e(data.role.popis)}</p>
      <ul class="kur-stab-pravidla">
        <li><strong>${POCET_KOL} kol po 14 dnech.</strong> V každém kole si přečtete hlášení a brífink pěti poradců, nastavíte opatření a kolo uzavřete. Celá hra zabere čtvrt hodiny až dvacet pět minut.</li>
        <li><strong>Kdo smí co.</strong> Opatření jsou seřazená podle toho, kdo je může nařídit: krajská hygienická stanice, ministerstvo, vláda v nouzovém stavu, Parlament. U každého je právní základ.</li>
        <li><strong>Čísla se zpožďují.</strong> Hlášené případy ukazují nákazy staré týden, lůžka dva týdny. Účinek opatření uvidíte až v dalším kole.</li>
        <li><strong>Důvěra se utrácí.</strong> Každé omezení ji stojí a bez ní lidé opatření nedodržují.</li>
      </ul>
      <h3 class="kur-stab-h3">Vyberte scénář</h3>
      <ul class="kur-stab-scenare">
        ${data.scenare.map(s => `
          <li>
            <button type="button" class="kur-stab-scenar" data-stab-scenar="${e(s.id)}">
              <span class="kur-stab-scenar-stitek">${e(s.stitek)} · ${e(s.obtiznost)}</span>
              <strong>${e(s.nazev)}</strong>
              <span>${e(s.perex)}</span>
            </button>
          </li>`).join('')}
      </ul>
    </div>`;
}

function konecHtml(hra) {
  const { stav } = hra;
  const scenar = scenarPodleId(data, stav.scenarId);
  const s = souhrnHry(stav, data);
  const ref = srovnani(data, stav.scenarId, stav.seed);
  const z = znamky(s, ref, scenar);
  const posledni = stav.historie[stav.historie.length - 1];
  const smer = posledni.Reff > 1.05 ? 'Na konci hry nákaza znovu roste, hra ji jen odložila.' : posledni.Reff < 0.95 ? 'Na konci hry nákaza ustupuje.' : 'Na konci hry nákaza stojí na místě.';
  const osy = [['zdravi', 'Zdraví'], ['nemocnice', 'Nemocnice'], ['duvera', 'Důvěra'], ['ekonomika', 'Ekonomika']];
  const radek = (nazev, x, moje = false) => `<tr${moje ? ' class="kur-stab-tab-moje"' : ''}><th scope="row">${e(nazev)}</th><td>${cele(x.umrti)}</td><td>${procent(x.podilNakazenych)}</td><td>${x.kolPretizeni}</td><td>${cele(x.duvera)}</td><td>${cislo(x.ekonomika, 1)} %</td></tr>`;
  const zdroj = id => data.pravo.zdroje.find(q => q.id === id);
  return `
    <div class="kur-stab-konec">
      <p class="kur-stab-kicker">${e(scenar.nazev)} · vyhodnocení</p>
      <h3 class="kur-stab-h3" data-stab-nadpis tabindex="-1">Po ${POCET_KOL} kolech</h3>
      ${upozorneniHtml(scenar)}
      <ul class="kur-stab-znamky">
        ${osy.map(([k, n]) => `<li class="kur-stab-znamka kur-stab-znamka--${z[k]}"><span class="kur-stab-znamka-osa">${n}</span><span class="kur-stab-znamka-body" aria-hidden="true">${'●'.repeat(z[k] + 1)}${'○'.repeat(3 - z[k])}</span><strong>${e(data.texty.znamky[k][z[k]])}</strong></li>`).join('')}
      </ul>
      <p>${e(smer)} Zemřelo ${cele(s.umrti)} lidí, z toho ${cele(s.umrtiSeniori)} seniorů, ${cele(s.umrtiDospeli)} lidí v produktivním věku a ${cele(s.umrtiDeti)} dětí. ${s.umrtiNavic >= 1 ? `Z toho ${cele(s.umrtiNavic)} úmrtí připadá na dobu, kdy nemocnice neměly volné lůžko.` : 'Nemocnice měly po celou dobu volné lůžko pro každého, kdo ho potřeboval.'}</p>
      <p><strong>Co jste během hry neviděli:</strong> nakazilo se ${cele(s.nakazeno)} lidí (${procent(s.podilNakazenych)} obyvatel), hlášeno jich bylo ${cele(s.hlaseno)}, tedy ${procent(s.hlaseno / Math.max(1, s.nakazeno))}. Rozhodovali jste podle zlomku skutečnosti a se zpožděním, stejně jako ti, kdo rozhodují doopravdy.</p>

      <h4 class="kur-stab-h4">Vaše hra vedle tří vzorových</h4>
      <div class="kur-stab-tab-obal">
        <table class="kur-stab-tab">
          <caption>Stejná nákaza a stejné události, jiná rozhodnutí</caption>
          <thead><tr><th scope="col">Hra</th><th scope="col">Úmrtí</th><th scope="col">Nakaženo</th><th scope="col">Kol s plnými nemocnicemi</th><th scope="col">Důvěra na konci</th><th scope="col">Ztráta výkonu</th></tr></thead>
          <tbody>
            ${radek('Vaše hra', s, true)}
            ${radek('Bez opatření', ref.nic)}
            ${radek('Rozumná (po stupních podle lůžek a případů)', ref.rozumna)}
            ${radek('Všechno zapnuté od začátku', ref.maximalni)}
          </tbody>
        </table>
      </div>
      <p class="kur-stab-pozn">Vzorové hry počítá stejný model se stejným načasováním událostí. „Všechno zapnuté“ má nejméně úmrtí během hry, jenže důvěra se zhroutí, opatření přestanou působit a nákaza se na konci rozjíždí. Důvěra v tabulce je stav po dvanáctém kole; brífink posledního kola ukazoval hodnotu před ním, proto se čísla mohou lišit.</p>
      ${stav.historie.length ? grafHtml(stav, scenar) : ''}
      ${hra.stab.vymeny.length ? `<h4 class="kur-stab-h4">Změny ve štábu</h4><ul class="kur-stab-pravda">${hra.stab.vymeny.map(v => `<li>Kolo ${v.kolo}: ${e(textVymeny(v, brif).text)}</li>`).join('')}</ul>` : ''}

      <h4 class="kur-stab-h4">Co z toho platí v českém systému</h4>
      <ul class="kur-stab-pravda">
        ${data.pravo.tvrzeni.map(t => `<li>${e(t.text)} <span class="kur-stab-zdroje">${t.zdroje.map(id => `<a href="${e(zdroj(id).url)}" target="_blank" rel="noopener">${e(zdroj(id).predpis)}</a>`).join('; ')}</span></li>`).join('')}
      </ul>
      <p class="kur-stab-pozn">${e(data.pravo.poznamka)}</p>
      <h4 class="kur-stab-h4">Co hra zjednodušuje</h4>
      <ul class="kur-stab-pravda">${data.pravo.zjednoduseni.map(t => `<li>${e(t)}</li>`).join('')}</ul>
      <h4 class="kur-stab-h4">Podle čeho jsou nastavená čísla</h4>
      <p>${e(scenar.kalibrace.text)}</p>
      <p class="kur-stab-zdroje">${scenar.kalibrace.zdroje.map(q => `<a href="${e(q.url)}" target="_blank" rel="noopener">${e(q.nazev)}</a>`).join('; ')}</p>
      <h4 class="kur-stab-h4">Kde to kurz vysvětluje</h4>
      <ul class="kur-stab-pravda">${data.texty.lekce.map(l => `<li><a href="${e(l.url)}">${e(l.text)}</a></li>`).join('')}</ul>
      <p class="kur-stab-tlacitka"><button type="button" class="kur-tlacitko" data-stab-hrat="${e(stav.scenarId)}">Hrát znovu</button> <button type="button" class="kur-stab-vedlejsi" data-stab-znovu>Jiný scénář</button></p>
    </div>`;
}

/* ---------- zvuk ---------- */

function hlasDostupny() {
  return !!(brif.hlas && brif.hlas.zaklad && hlasManifest && Object.keys(hlasManifest.vety || {}).length);
}
/** Nahrávka věty, jen když byl namluven přesně ten text, který hra ukazuje (po přepsání věty stará nahrávka mlčí). */
function zvukVety(v) {
  const z = hlasManifest?.vety?.[v.id];
  return z && z.text === v.text ? z : null;
}
let prehravac = null;
function zastavZvuk() {
  if (prehravac) { prehravac.pause(); prehravac = null; }
  document.querySelectorAll('[data-stab-prehrat][data-hraje]').forEach(b => { b.textContent = 'Přehrát'; delete b.dataset.hraje; });
}
function prehraj(karta, tlacitko) {
  const bylo = tlacitko.dataset.hraje;
  zastavZvuk();
  if (bylo) return;
  const soubory = karta.vety.map(v => zvukVety(v)?.soubor).filter(Boolean);
  if (!soubory.length) return;
  tlacitko.dataset.hraje = '1';
  tlacitko.textContent = 'Zastavit';
  let i = 0;
  const dalsi = () => {
    if (i >= soubory.length || !tlacitko.dataset.hraje) { zastavZvuk(); return; }
    prehravac = new Audio(brif.hlas.zaklad + soubory[i++]);
    prehravac.addEventListener('ended', dalsi);
    prehravac.addEventListener('error', dalsi);
    prehravac.play().catch(() => zastavZvuk());
  };
  dalsi();
}

/* ---------- řízení ---------- */

export async function spust(plocha, _lab, { storage } = {}) {
  const uloziste = storage === undefined ? (() => { try { return window.localStorage; } catch { return null; } })() : storage;
  pripojStyly();
  if (!data) {
    [data, brif] = await Promise.all([nactiJson('data/kurz-stab.json'), nactiJson('data/kurz-stab-brifinky.json')]);
    if (brif.hlas?.zaklad) hlasManifest = await nactiJson('data/kurz-stab-hlas.json').catch(() => null);
  }
  let hra = null;

  const kresli = (zaostrit = true) => {
    zastavZvuk();
    const ulozena = hra || nacti(uloziste);
    plocha.innerHTML = !hra ? uvodHtml(ulozena) : hra.stav.konec ? konecHtml(hra) : koloHtml(hra);
    plocha.classList.add('kur-stab');
    if (zaostrit) plocha.querySelector('[data-stab-nadpis]')?.focus({ preventScroll: true });
  };
  const zmena = () => { uloz(uloziste, hra); };
  const prekresliOpatreni = (fokus) => {
    const scenar = scenarPodleId(data, hra.stav.scenarId);
    hra.otevrene = Object.fromEntries([...plocha.querySelectorAll('[data-stab-skupina]')].map(d => [d.dataset.stabSkupina, d.open]));
    plocha.querySelector('.kur-stab-opatreni').outerHTML = opatreniHtml(hra, scenar);
    plocha.querySelector('.kur-stab-lista').outerHTML = listaHtml(hra);
    if (fokus) plocha.querySelector(fokus)?.focus({ preventScroll: true });
    zmena();
  };
  const prepni = (id) => {
    const o = data.opatreni.find(x => x.id === id);
    const pole = o.kdo === 'zakon' ? hra.vyber.zakony : hra.vyber.opatreni;
    const i = pole.indexOf(id);
    if (i >= 0) pole.splice(i, 1); else pole.push(id);
    // Krizové opatření bez nouzového stavu nedává smysl bez návrhu vládě.
    if (o.kdo === 'vlada' && !hra.stav.nouzovyStav && pole.includes(id)) hra.vyber.nouzovyStav = true;
  };

  plocha.addEventListener('click', (ev) => {
    const t = ev.target.closest('button');
    if (!t || !plocha.contains(t)) return;
    if (t.dataset.stabScenar || t.dataset.stabHrat) {
      hra = zalozHru(t.dataset.stabScenar || t.dataset.stabHrat);
      zmena(); kresli(); plocha.scrollIntoView({ block: 'start' });
    } else if (t.dataset.stabPokracovat !== undefined) {
      hra = nacti(uloziste); kresli();
    } else if (t.dataset.stabZnovu !== undefined) {
      if (hra && !hra.stav.konec && !window.confirm('Rozehraná hra se smaže. Pokračovat?')) return;
      hra = null; uloz(uloziste, null); kresli(); plocha.scrollIntoView({ block: 'start' });
    } else if (t.dataset.stabOp) {
      prepni(t.dataset.stabOp);
      prekresliOpatreni(`[data-stab-op="${t.dataset.stabOp}"]`);
    } else if (t.dataset.stabRada) {
      const k = hra.karty.find(x => x.role === t.dataset.stabRada);
      const d = k.doporuceni;
      const o = data.opatreni.find(x => x.id === d.opatreni);
      const pole = o.kdo === 'zakon' ? hra.vyber.zakony : hra.vyber.opatreni;
      const ma = pole.includes(o.id);
      if (d.typ === 'ubrat' && ma) prepni(o.id);
      if (d.typ === 'pridat' && !ma && !(o.kdo === 'zakon' && hra.stav.zakony[o.id])) prepni(o.id);
      t.textContent = 'Přijato';
      t.disabled = true;
      prekresliOpatreni();
    } else if (t.dataset.stabPrehrat) {
      prehraj(hra.karty.find(x => x.role === t.dataset.stabPrehrat), t);
    } else if (t.dataset.stabDal !== undefined) {
      const roz = { opatreni: hra.vyber.opatreni.slice(), nouzovyStav: hra.vyber.nouzovyStav, zakony: hra.vyber.zakony.slice() };
      const stab = zapisRozhodnuti(hra.stab, hra.karty, roz, hra.stav, data);
      const stav = odehrajKolo(hra.stav, data, roz).stav;
      hra = stav.konec ? { ...hra, stav, stab, karty: [], vymena: null } : pripravKolo({ ...hra, stav, stab });
      zmena(); kresli(); plocha.scrollIntoView({ block: 'start' });
    }
  });
  plocha.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.matches('[data-stab-nouze]')) { hra.vyber.nouzovyStav = t.checked; prekresliOpatreni('[data-stab-nouze]'); }
    if (t.matches('[data-stab-zvuk]')) { hra.zvuk = t.checked; zmena(); zastavZvuk(); plocha.querySelector('.kur-stab-brifinky').outerHTML = brifinkyHtml(hra); plocha.querySelector('[data-stab-zvuk]')?.focus(); }
  });

  kresli(false);
}
