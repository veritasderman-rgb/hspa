// Laboratoř šíření (kurz-lab-sireni): posuvníky, křivka nakažlivých a tři úlohy.
// Načítá se líně z src/kurz-lab.js. Výpočet: src/kurz-lab-seir.js, vyhodnocení
// úloh: src/kurz-lab-engine.js. Graf je inline SVG bez knihovny, kreslený
// v pixelech prvku; čísla pod grafem nesou totéž jako text.

import { escapeHtml as e } from './kurz-engine.js';
import { simuluj } from './kurz-lab-seir.js';
import {
  vychoziNastaveni, ocistiNastaveni, parametryModelu, vyhodnotUlohu, sOdkazy, cele, desetinne, procenta,
} from './kurz-lab-engine.js';
import { uloziste, nactiStav, ulozStav, sledujSirku, zdrojeHtml, zapojZdroje } from './kurz-lab-dom.js';

const PORADI = ['r0', 'imunni', 'od', 'sila'];

/* ---------- graf ---------- */

// Hezký horní okraj osy: 1, 2 nebo 5 krát mocnina deseti.
export function hezkyStrop(v) {
  if (!(v > 0)) return 1;
  const rad = 10 ** Math.floor(Math.log10(v));
  for (const k of [1, 2, 5, 10]) if (v <= k * rad) return k * rad;
  return 10 * rad;
}

// Poslední den, kdy je v některé řadě ještě aspoň jeden nakažený.
function konecOsy(rady, max) {
  let den = 0;
  for (const r of rady) for (const d of r) if (d.E + d.I >= 1 && d.den > den) den = d.den;
  return Math.min(max, Math.max(60, Math.ceil((den + 5) / 30) * 30));
}

export function grafSvg({ sirka, hlavni, srovnani, opatreniOd, popisSrovnani }) {
  const W = Math.max(280, sirka);
  const H = W < 480 ? 230 : 300;
  const m = { l: 52, r: 14, t: 16, b: 38 };
  const rady = [hlavni.rada, ...(srovnani ? [srovnani.rada] : [])];
  const xmax = konecOsy(rady, hlavni.parametry.dny);
  const ymax = hezkyStrop(Math.max(10, ...rady.map(r => Math.max(...r.map(d => d.I)))));
  const x = d => m.l + (d / xmax) * (W - m.l - m.r);
  const y = v => H - m.b - (v / ymax) * (H - m.t - m.b);
  const cara = r => r.filter(d => d.den <= xmax).map((d, i) => `${i ? 'L' : 'M'}${x(d.den).toFixed(1)},${y(d.I).toFixed(1)}`).join('');
  const dilky = [0, 0.25, 0.5, 0.75, 1].map(k => k * ymax);
  const krokX = xmax <= 90 ? 15 : xmax <= 180 ? 30 : 60;
  const dnyX = [];
  for (let d = 0; d <= xmax; d += krokX) dnyX.push(d);
  const s = hlavni.souhrn;
  const vx = x(Math.min(s.denVrcholu, xmax));
  const vy = y(s.vrchol);
  const popisVrcholu = vx > W - 150 ? 'end' : 'start';
  return `
    <svg class="kur-lab-graf-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Křivka počtu nakažlivých po dnech. Vrchol ${cele(s.vrchol)} lidí ${s.denVrcholu}. den.">
      ${dilky.map(v => `<line class="kur-lab-graf-mriz" x1="${m.l}" x2="${W - m.r}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="kur-lab-graf-popis" x="${m.l - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${cele(v)}</text>`).join('')}
      ${dnyX.map(d => `<text class="kur-lab-graf-popis" x="${x(d).toFixed(1)}" y="${H - m.b + 16}" text-anchor="middle">${d}</text>`).join('')}
      <text class="kur-lab-graf-popis" x="${(m.l + W - m.r) / 2}" y="${H - 6}" text-anchor="middle">dny od začátku</text>
      ${opatreniOd !== null && opatreniOd <= xmax ? `<line class="kur-lab-graf-opatreni" x1="${x(opatreniOd).toFixed(1)}" x2="${x(opatreniOd).toFixed(1)}" y1="${m.t}" y2="${H - m.b}"/><text class="kur-lab-graf-popis" x="${(x(opatreniOd) + 4).toFixed(1)}" y="${m.t + 10}">opatření</text>` : ''}
      ${srovnani ? `<path class="kur-lab-graf-srovnani" d="${cara(srovnani.rada)}"/>` : ''}
      <path class="kur-lab-graf-cara" d="${cara(hlavni.rada)}"/>
      ${s.vrchol > hlavni.parametry.nakazlivi0 ? `<circle class="kur-lab-graf-vrchol" cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="4.5"/><text class="kur-lab-graf-popis kur-lab-graf-popis--vrchol" x="${(vx + (popisVrcholu === 'end' ? -8 : 8)).toFixed(1)}" y="${Math.max(m.t + 10, vy - 6).toFixed(1)}" text-anchor="${popisVrcholu}">vrchol ${cele(s.vrchol)}</text>` : ''}
    </svg>
    <p class="kur-lab-graf-legenda"><span class="kur-lab-legenda-cara" aria-hidden="true"></span>nakažliví v daný den${srovnani ? ` <span class="kur-lab-legenda-cara kur-lab-legenda-cara--srovnani" aria-hidden="true"></span>${e(popisSrovnani)}` : ''}</p>`;
}

/* ---------- rozhraní ---------- */

export function spust(plocha, lab, { id, storage } = {}) {
  const sklad = storage === undefined ? uloziste() : storage;
  const zdrojeIds = new Set(lab.zdroje.map(z => z.id));
  const ulozeno = nactiStav(sklad, id);
  const stav = {
    uloha: lab.ulohy.some(u => u.id === ulozeno?.uloha) ? ulozeno.uloha : null,
    nastaveni: ocistiNastaveni(lab, ulozeno?.nastaveni),
    splneno: ulozeno?.splneno && typeof ulozeno.splneno === 'object' ? ulozeno.splneno : {},
    hotove: Array.isArray(ulozeno?.hotove) ? ulozeno.hotove.filter(x => lab.ulohy.some(u => u.id === x)) : [],
  };
  const uloha = () => lab.ulohy.find(u => u.id === stav.uloha) || null;
  const uloz = () => ulozStav(sklad, id, { uloha: stav.uloha, nastaveni: stav.nastaveni, splneno: stav.splneno, hotove: stav.hotove });

  const hodnotaText = (k, v) => (k === 'r0' ? desetinne(v) : k === 'od' ? `${v}. den` : `${desetinne(v, k === 'imunni' ? 1 : 0)}\u00a0%`);

  plocha.innerHTML = `
    <aside class="kur-lab-upozorneni"><strong>Než začnete:</strong> ${e(lab.upozorneni)}</aside>
    <div class="kur-lab-ulohy" role="group" aria-label="Úlohy">
      <button type="button" class="kur-lab-uloha" data-uloha="">Volné zkoušení</button>
      ${lab.ulohy.map((u, i) => `<button type="button" class="kur-lab-uloha" data-uloha="${e(u.id)}"><span class="kur-lab-uloha-cislo">Úloha ${i + 1}</span> ${e(u.nazev)}<span class="kur-lab-uloha-stav" data-uloha-stav="${e(u.id)}"></span></button>`).join('')}
    </div>
    <div class="kur-lab-zadani" data-zadani></div>
    <div class="kur-lab-sireni">
      <form class="kur-lab-ovladani" data-ovladani aria-label="Nastavení modelu">
        ${PORADI.map((k) => {
          const p = lab.posuvniky[k];
          return `
          <div class="kur-lab-posuvnik" data-posuvnik="${k}">
            <label for="${e(id)}-${k}">${e(p.nazev)}</label>
            <output for="${e(id)}-${k}" data-vystup="${k}"></output>
            <input type="range" id="${e(id)}-${k}" name="${k}" min="${p.min}" max="${p.max}" step="${p.krok}" aria-describedby="${e(id)}-${k}-popis">
            <p class="kur-lab-posuvnik-popis" id="${e(id)}-${k}-popis">${e(p.popis)} <span data-zamek="${k}" hidden>V této úloze je hodnota pevná.</span></p>
          </div>`;
        }).join('')}
        <p><button type="button" class="kur-lab-vedlejsi" data-vychozi>Vrátit výchozí hodnoty</button></p>
      </form>
      <div class="kur-lab-vystup">
        <figure class="kur-lab-graf" data-graf></figure>
        <dl class="kur-lab-cisla" data-cisla></dl>
      </div>
    </div>
    <p class="kur-sr" role="status" aria-live="polite" data-hlaseni></p>
    <details class="kur-lab-jak">
      <summary>Jak model počítá a co nezachycuje</summary>
      <p>${e(lab.model.popis)}</p>
      <p>Model dělí lidi na vnímavé, nakažené, kteří ještě nenakažlivě čekají, nakažlivé a imunní. Každý den spočítá, kolik lidí přejde z jedné skupiny do další. Opatření v něm jen násobí přenos, imunita je úplná a trvalá a všichni se potkávají se všemi stejně často. Vzorec pro práh kolektivní imunity popisuje přehledová práce ${sOdkazy('[2]', id, zdrojeIds)}, rozpětí pro spalničky pochází z přehledu ECDC ${sOdkazy('[1]', id, zdrojeIds)}. Výpočetní krok je převzatý z výukové aplikace vydavatele ${sOdkazy('[3]', id, zdrojeIds)}.</p>
    </details>
    ${zdrojeHtml(id, lab.zdroje)}`;
  zapojZdroje(plocha);

  const q = s => plocha.querySelector(s);
  let hlaseniCas = null;
  let sirkaGrafu = 0;

  const kresli = () => {
    const u = uloha();
    const n = stav.nastaveni;
    const hlavni = simuluj(parametryModelu(lab, n));
    // Srovnávací křivka: v úloze o zpoždění základní začátek opatření, jinak průběh bez opatření.
    let srovnani = null;
    let popisSrovnani = '';
    if (u?.cil.typ === 'zpozdeni' && n.od !== u.cil.zaklad) {
      srovnani = simuluj(parametryModelu(lab, { ...n, od: u.cil.zaklad }));
      popisSrovnani = `opatření od ${u.cil.zaklad}. dne`;
    } else if (n.sila > 0) {
      srovnani = simuluj(parametryModelu(lab, { ...n, sila: 0 }));
      popisSrovnani = 'bez opatření';
    }
    if (sirkaGrafu) {
      q('[data-graf]').innerHTML = `${grafSvg({ sirka: sirkaGrafu, hlavni, srovnani, opatreniOd: n.sila > 0 ? n.od : null, popisSrovnani })}`;
    }
    const s = hlavni.souhrn;
    const r = s.rPoOpatreni !== null && n.od === 0 ? s.rPoOpatreni : s.rNaZacatku;
    q('[data-cisla]').innerHTML = `
      <div><dt>Vrchol</dt><dd>${cele(s.vrchol)}</dd><dd class="kur-lab-cislo-pozn">nakažlivých najednou, ${procenta(s.vrcholPodil, 1)} populace</dd></div>
      <div><dt>Den vrcholu</dt><dd>${s.denVrcholu}.</dd><dd class="kur-lab-cislo-pozn">${s.denVrcholu === 0 ? 'případů od začátku ubývá' : 'den od začátku'}</dd></div>
      <div><dt>Celkem nakažených</dt><dd>${cele(s.nakazeno)}</dd><dd class="kur-lab-cislo-pozn">${procenta(s.nakazenoPodil, 1)} populace${s.dobehlo ? '' : ', za rok to ještě neskončilo'}</dd></div>
      <div><dt>Efektivní R na začátku</dt><dd>${desetinne(r, 2)}</dd><dd class="kur-lab-cislo-pozn">${r > 1 ? 'nad jednou: případů přibývá' : 'do jedné: případů nepřibývá'}${s.rPoOpatreni !== null && n.od > 0 ? `; po opatření nejvýš ${desetinne(s.rPoOpatreni, 2)}` : ''}</dd></div>`;

    // Úloha: okamžitá zpětná vazba a zápis splnění.
    let hlaseni = `Vrchol ${cele(s.vrchol)} nakažlivých ${s.denVrcholu}. den, celkem nakažených ${cele(s.nakazeno)}.`;
    const zadani = q('[data-zadani]');
    if (!u) {
      zadani.innerHTML = '<p class="kur-lab-zadani-text">Hýbejte posuvníky a sledujte, co se stane s křivkou. Úlohy nahoře vás provedou třemi věcmi, které stojí za vyzkoušení.</p>';
    } else {
      const splneno = stav.splneno[u.id] || [];
      const v = vyhodnotUlohu(lab, u, n, splneno);
      if (v.cast !== null && !splneno.includes(v.cast)) stav.splneno[u.id] = [...splneno, v.cast];
      if (v.hotovo && !stav.hotove.includes(u.id)) stav.hotove.push(u.id);
      const hotovo = stav.hotove.includes(u.id);
      zadani.innerHTML = `
        <h4 class="kur-lab-h">${e(u.nazev)}</h4>
        <p class="kur-lab-zadani-text">${sOdkazy(u.zadani, id, zdrojeIds)}</p>
        <p class="kur-vysvetleni kur-vysvetleni--${v.stav === 'ok' ? 'ok' : v.stav === 'malo' || v.stav === 'moc' ? 'chyba' : 'info'}">${e(v.text)}</p>
        ${hotovo ? `<p class="kur-lab-hotovo"><strong>Splněno.</strong> ${e(u.hotovo)}</p>` : ''}`;
      hlaseni = `${v.text}${hotovo ? ' Úloha je splněna.' : ''}`;
    }
    lab.ulohy.forEach((x) => { q(`[data-uloha-stav="${x.id}"]`).textContent = stav.hotove.includes(x.id) ? ' ✓ splněno' : ''; });
    clearTimeout(hlaseniCas);
    hlaseniCas = setTimeout(() => { q('[data-hlaseni]').textContent = hlaseni; }, 500);
  };

  const nastavOvladani = () => {
    const u = uloha();
    for (const k of PORADI) {
      const vstup = q(`#${CSS.escape(`${id}-${k}`)}`);
      const zamceno = !!u && (u.zamceno || []).includes(k);
      vstup.value = String(stav.nastaveni[k]);
      vstup.disabled = zamceno;
      vstup.setAttribute('aria-valuetext', hodnotaText(k, stav.nastaveni[k]));
      q(`[data-vystup="${k}"]`).textContent = hodnotaText(k, stav.nastaveni[k]);
      q(`[data-zamek="${k}"]`).hidden = !zamceno;
      q(`[data-posuvnik="${k}"]`).classList.toggle('kur-lab-posuvnik--zamceno', zamceno);
    }
    plocha.querySelectorAll('[data-uloha]').forEach((b) => { b.setAttribute('aria-pressed', String((b.dataset.uloha || null) === stav.uloha)); });
  };

  q('[data-ovladani]').addEventListener('input', (ev) => {
    const k = ev.target.name;
    if (!PORADI.includes(k)) return;
    stav.nastaveni = ocistiNastaveni(lab, { ...stav.nastaveni, [k]: Number(ev.target.value) });
    ev.target.setAttribute('aria-valuetext', hodnotaText(k, stav.nastaveni[k]));
    q(`[data-vystup="${k}"]`).textContent = hodnotaText(k, stav.nastaveni[k]);
    kresli();
    uloz();
  });
  q('[data-ovladani]').addEventListener('submit', ev => ev.preventDefault());
  q('[data-vychozi]').addEventListener('click', () => {
    stav.nastaveni = ocistiNastaveni(lab, vychoziNastaveni(lab, uloha()));
    nastavOvladani(); kresli(); uloz();
  });
  plocha.querySelector('.kur-lab-ulohy').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-uloha]');
    if (!b) return;
    stav.uloha = b.dataset.uloha || null;
    stav.nastaveni = ocistiNastaveni(lab, vychoziNastaveni(lab, uloha()));
    nastavOvladani(); kresli(); uloz();
  });

  nastavOvladani();
  kresli();
  sledujSirku(q('[data-graf]'), (w) => { sirkaGrafu = w; kresli(); });
}
