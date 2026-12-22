// Laboratoř ohniska (kurz-lab-ohnisko): Záhada z Oyster Bay po krocích vyšetřování
// ohniska tak, jak je pojmenovává lekce. Načítá se líně z src/kurz-lab.js.
// Data: data/kurz-laboratore.json; čisté funkce (podíly nemocných, stav, skóre):
// src/kurz-lab-engine.js. Rozehraná hra se ukládá do localStorage.
// Krok se skládá z bloků (dokument, k němu prvek a otázky); další blok se ukáže,
// až když je předchozí rozhodnutý, takže žádný dokument neprozradí odpověď předem.

import { escapeHtml as e } from './kurz-engine.js';
import {
  podilyJidla, prazdnyStavOhniska, ocistiStavOhniska, zapisOdpoved, krokHotov, odemcenyKrok, skoreOhniska,
  sOdkazy, procenta,
} from './kurz-lab-engine.js';
import { uloziste, nactiStav, ulozStav, sledujSirku, zdrojeHtml, zapojZdroje } from './kurz-lab-dom.js';

const DEN_MS = 86400000;
const naDen = s => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const datum = s => `${Number(s.slice(8, 10))}. ${Number(s.slice(5, 7))}.`;

/* ---------- prvky ---------- */

export function krivkaSvg(c, { sirka, okno }) {
  const W = Math.max(280, sirka);
  const H = 190;
  const m = { l: 30, r: 10, t: 26, b: 30 };
  const od = naDen(c.od);
  const dnu = Math.round((naDen(c.do) - od) / DEN_MS) + 1;
  const sloupec = (W - m.l - m.r) / dnu;
  const x = den => m.l + ((naDen(den) - od) / DEN_MS) * sloupec;
  const max = Math.max(2, ...c.pripady.map(p => p.pocet));
  const y = v => H - m.b - (v / max) * (H - m.t - m.b);
  const popisky = [c.od, ...c.udalosti.map(u => u.den), c.pripady[0].den, c.pripady[c.pripady.length - 1].den];
  const videt = [];
  for (const d of [...new Set(popisky)].sort()) {
    if (!videt.length || x(d) - x(videt[videt.length - 1]) > 34) videt.push(d);
  }
  return `
    <svg class="kur-lab-graf-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Epidemická křivka: šest případů mezi 27. srpnem a 3. zářím 1906, před nimi nástup nové kuchařky 4. srpna.">
      ${okno ? `<rect class="kur-lab-krivka-okno" x="${x(c.okno.od).toFixed(1)}" y="${m.t}" width="${(x(c.okno.do) + sloupec - x(c.okno.od)).toFixed(1)}" height="${H - m.t - m.b}"/>` : ''}
      ${[0, 1, 2].filter(v => v <= max).map(v => `<line class="kur-lab-graf-mriz" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text class="kur-lab-graf-popis" x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
      ${c.udalosti.map((u, i) => `<line class="kur-lab-graf-opatreni" x1="${(x(u.den) + sloupec / 2).toFixed(1)}" x2="${(x(u.den) + sloupec / 2).toFixed(1)}" y1="${m.t}" y2="${H - m.b}"/><text class="kur-lab-graf-popis kur-lab-graf-popis--znacka" x="${(x(u.den) + sloupec / 2).toFixed(1)}" y="${m.t - 8}" text-anchor="middle">${String.fromCharCode(65 + i)}</text>`).join('')}
      ${c.pripady.map(p => `<rect class="kur-lab-krivka-sloupec${p.dolozeno ? '' : ' kur-lab-krivka-sloupec--cvicny'}" x="${(x(p.den) + 1).toFixed(1)}" y="${y(p.pocet).toFixed(1)}" width="${Math.max(2, sloupec - 2).toFixed(1)}" height="${(y(0) - y(p.pocet)).toFixed(1)}"/>`).join('')}
      ${videt.map(d => `<text class="kur-lab-graf-popis" x="${(x(d) + sloupec / 2).toFixed(1)}" y="${H - m.b + 16}" text-anchor="middle">${datum(d)}</text>`).join('')}
    </svg>`;
}

function krivkaHtml(lab, stav) {
  const c = lab.krivka;
  const okno = !!stav.odpovedi[c.okno.po_otazce]?.hotovo;
  return `
    <figure class="kur-lab-graf kur-lab-krivka">
      <figcaption class="kur-lab-prvek-nadpis">Epidemická křivka: počet nových nemocných podle dne prvních příznaků</figcaption>
      <div data-krivka data-okno="${okno ? '1' : ''}"></div>
      <ul class="kur-lab-krivka-legenda">
        ${c.udalosti.map((u, i) => `<li><strong>${String.fromCharCode(65 + i)}</strong> ${datum(u.den)} ${e(u.popis)}</li>`).join('')}
        <li><span class="kur-lab-vzorek" aria-hidden="true"></span> doložený den</li>
        <li><span class="kur-lab-vzorek kur-lab-vzorek--cvicny" aria-hidden="true"></span> cvičné rozložení</li>
        ${okno ? `<li><span class="kur-lab-vzorek kur-lab-vzorek--okno" aria-hidden="true"></span> ${datum(c.okno.od)} až ${datum(c.okno.do)} ${e(c.okno.popis)}</li>` : ''}
      </ul>
      <p class="kur-lab-prvek-pozn">${sOdkazy(c.poznamka, lab.__id, lab.__zdroje)}</p>
    </figure>`;
}

function vylouceniHtml(lab, krok, stav) {
  return `
    <ul class="kur-lab-podezreli">
      ${krok.vylouceni.map((v) => {
        const o = stav.odpovedi[`v-${v.id}`];
        const volba = verdikt => `<button type="button" class="kur-lab-volba" data-vylouceni="${e(v.id)}" data-verdikt="${verdikt}" aria-pressed="${String(o?.posledni === verdikt)}"${o?.hotovo ? ' disabled' : ''}>${verdikt === 'vyloucit' ? 'Vyloučit' : 'Prověřit dál'}</button>`;
        return `
        <li class="kur-lab-podezrely${o?.hotovo ? ' kur-lab-podezrely--hotovo' : ''}">
          <p class="kur-lab-podezrely-nazev">${e(v.nazev)}</p>
          <p class="kur-lab-podezrely-dukaz">${sOdkazy(v.dukaz, lab.__id, lab.__zdroje)}</p>
          <div class="kur-lab-volby" role="group" aria-label="Rozhodnutí: ${e(v.nazev)}">${volba('vyloucit')}${volba('proverit')}</div>
          ${o ? `<p class="kur-vysvetleni kur-vysvetleni--${o.hotovo ? 'ok' : 'chyba'}" data-zpetna="v-${e(v.id)}" tabindex="-1">${o.hotovo ? `${v.verdikt === 'vyloucit' ? 'Vyloučeno.' : 'Prověřit dál.'} ${sOdkazy(v.vysvetleni, lab.__id, lab.__zdroje)}` : 'Podívejte se na důkaz ještě jednou a zkuste to znovu.'}</p>` : ''}
        </li>`;
      }).join('')}
    </ul>`;
}

function tabulkaHtml(lab, krok, stav) {
  const t = krok.tabulka;
  const j = t.jidla.find(x => x.id === stav.jidlo) || null;
  const p = j ? podilyJidla(t.osoby, j.id) : null;
  const radek = (popis, s) => `
      <div class="kur-lab-podil">
        <span class="kur-lab-podil-popis">${popis}</span>
        <span class="kur-lab-podil-hodnota">${s.celkem ? `${s.nemocni} z ${s.celkem} onemocněli, ${procenta(s.podil)}` : 'nikdo takový v domě nebyl'}</span>
        <span class="kur-lab-podil-drah" aria-hidden="true"><span class="kur-lab-podil-pruh" style="width:${s.celkem ? Math.round(s.podil * 100) : 0}%"></span></span>
      </div>`;
  return `
    <div class="kur-lab-tabulka">
      <p class="kur-lab-prvek-nadpis">Kdo co jedl</p>
      <p class="kur-lab-prvek-pozn">${sOdkazy(t.poznamka, lab.__id, lab.__zdroje)}</p>
      <div class="kur-lab-posuv" role="region" aria-label="Tabulka: kdo co jedl" tabindex="0">
        <table>
          <thead><tr><th scope="col">Osoba</th><th scope="col">Onemocněl(a)</th>${t.jidla.map(x => `<th scope="col"${x.id === stav.jidlo ? ' class="kur-lab-sloupec"' : ''}>${e(x.nazev)}</th>`).join('')}</tr></thead>
          <tbody>
            ${t.osoby.map(o => `<tr${o.nemocny ? ' class="kur-lab-nemocny"' : ''}><th scope="row">${e(o.role)}${o.dolozeno ? '' : ' <span class="kur-lab-cvicne">cvičné</span>'}</th><td>${o.nemocny ? 'ano' : 'ne'}</td>${t.jidla.map(x => `<td${x.id === stav.jidlo ? ' class="kur-lab-sloupec"' : ''}>${o.jedl.includes(x.id) ? 'ano' : '–'}</td>`).join('')}</tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="kur-lab-volby" role="group" aria-label="Vyberte jídlo, pro které se spočítají podíly nemocných">
        ${t.jidla.map(x => `<button type="button" class="kur-lab-volba" data-jidlo="${e(x.id)}" aria-pressed="${String(x.id === stav.jidlo)}">${e(x.nazev)}</button>`).join('')}
      </div>
      <div class="kur-lab-podily" data-podily tabindex="-1">
        ${p ? `
          <p class="kur-lab-podily-nadpis">${e(j.nazev)}</p>
          ${radek('Jedli nebo pili', p.jedli)}
          ${radek('Nejedli a nepili', p.nejedli)}
          <p class="kur-lab-podily-rozdil">${p.rozdil === null ? 'Rozdíl nejde spočítat, chybí druhá skupina.' : `Rozdíl: ${Math.round(Math.abs(p.rozdil) * 100)} procentních bodů${p.rozdil < 0 ? ' v neprospěch těch, kdo nejedli' : ''}.`}</p>` : '<p class="kur-lab-podily-nadpis">Vyberte jídlo a uvidíte, jaký podíl lidí onemocněl mezi těmi, kdo ho jedli, a mezi ostatními.</p>'}
      </div>
    </div>`;
}

function domacnostiHtml(lab, krok) {
  const d = krok.domacnosti;
  return `
    <div class="kur-lab-tabulka">
      <div class="kur-lab-posuv" role="region" aria-label="Tabulka: domácnosti, kde kuchařka pracovala" tabindex="0">
        <table>
          <thead><tr><th scope="col">Rok</th><th scope="col">Místo</th><th scope="col">Nemocní tyfem</th></tr></thead>
          <tbody>${d.radky.map(r => `<tr><td>${e(r.rok)}</td><th scope="row">${e(r.misto)}</th><td>${e(r.nemocni)}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <p class="kur-lab-prvek-pozn">${sOdkazy(d.poznamka, lab.__id, lab.__zdroje)}</p>
    </div>`;
}

function otazkaHtml(lab, o, stav) {
  const od = stav.odpovedi[o.id];
  const zvolena = od ? o.moznosti[od.posledni] : null;
  const druh = o.bez_hodnoceni ? 'info' : od?.hotovo ? 'ok' : 'chyba';
  return `
    <fieldset class="kur-lab-otazka">
      <legend>${e(o.text)}</legend>
      <div class="kur-lab-moznosti">
        ${o.moznosti.map((m, i) => `<button type="button" class="kur-lab-moznost" data-otazka="${e(o.id)}" data-volba="${i}" aria-pressed="${String(od?.posledni === i)}"${od?.hotovo && !o.bez_hodnoceni ? ' disabled' : ''}>${e(m.text)}</button>`).join('')}
      </div>
      ${zvolena ? `<p class="kur-vysvetleni kur-vysvetleni--${druh}" data-zpetna="${e(o.id)}" tabindex="-1">${o.bez_hodnoceni ? '' : `<strong>${od.hotovo ? 'Správně.' : 'To nesedí.'}</strong> `}${sOdkazy(zvolena.vysvetleni, lab.__id, lab.__zdroje)}${!o.bez_hodnoceni && !od.hotovo ? ' Zkuste jinou možnost.' : ''}</p>` : ''}
    </fieldset>`;
}

/* ---------- krok a shrnutí ---------- */

// Bloky kroku: dokument, prvek zařazený za něj a otázky, které se o něj opírají.
export function blokyKroku(krok) {
  const za = krok.prvky_za || {};
  return krok.dokumenty.map((d, i) => ({
    dokument: d,
    prvky: (krok.prvky || []).filter(p => (za[p] ? za[p] === d.id : i === 0)),
    otazky: (krok.otazky || []).filter(o => o.opora === d.id),
  }));
}

function blokHotov(krok, blok, stav) {
  const ids = [
    ...(blok.prvky.includes('vylouceni') ? krok.vylouceni.map(v => `v-${v.id}`) : []),
    ...blok.otazky.map(o => o.id),
  ];
  return ids.every(id => stav.odpovedi[id]?.hotovo);
}

function krokHtml(lab, i, stav) {
  const krok = lab.kroky[i];
  const bloky = blokyKroku(krok);
  let videt = true;
  const telo = bloky.map((b) => {
    if (!videt) return '';
    const html = `
      <article class="kur-lab-dok">
        <h5 class="kur-lab-dok-nadpis">${e(b.dokument.nazev)}</h5>
        ${b.dokument.odstavce.map(p => `<p>${sOdkazy(p, lab.__id, lab.__zdroje)}</p>`).join('')}
      </article>
      ${b.prvky.map(p => (p === 'krivka' ? krivkaHtml(lab, stav) : p === 'vylouceni' ? vylouceniHtml(lab, krok, stav) : p === 'tabulka' ? tabulkaHtml(lab, krok, stav) : domacnostiHtml(lab, krok))).join('')}
      ${b.otazky.map(o => otazkaHtml(lab, o, stav)).join('')}`;
    videt = blokHotov(krok, b, stav);
    return html;
  }).join('');
  const hotov = krokHotov(krok, stav);
  const posledni = i === lab.kroky.length - 1;
  return `
    <p class="kur-lab-kicker">Krok ${i + 1} z ${lab.kroky.length} · v lekci: ${e(krok.krok_lekce)}</p>
    <h4 class="kur-lab-h" tabindex="-1" data-nadpis-kroku>${e(krok.nazev)}</h4>
    ${telo}
    <nav class="kur-lab-nav" aria-label="Kroky laboratoře">
      ${i > 0 ? `<button type="button" class="kur-lab-vedlejsi" data-jdi="${i - 1}">← ${e(lab.kroky[i - 1].nazev)}</button>` : '<span></span>'}
      <span class="kur-lab-nav-dal">
        ${hotov ? '' : '<span class="kur-lab-pozn">Dál se dostanete, až rozhodnete všechno v tomto kroku.</span>'}
        <button type="button" class="kur-tlacitko" data-jdi="${i + 1}"${hotov ? '' : ' disabled'}>${posledni ? 'Shrnutí' : e(lab.kroky[i + 1].nazev)} →</button>
      </span>
    </nav>`;
}

function shrnutiHtml(lab, stav) {
  const s = skoreOhniska(lab, stav);
  return `
    <p class="kur-lab-kicker">Konec šetření</p>
    <h4 class="kur-lab-h" tabindex="-1" data-nadpis-kroku>${e(lab.shrnuti.nadpis)}</h4>
    <p class="kur-lab-skore">Napoprvé jste správně rozhodli ${s.napoprve} z ${s.celkem} věcí. Na certifikát to nemá vliv.</p>
    <ul class="kur-lab-shrnuti">${lab.shrnuti.body.map(b => `<li>${e(b)}</li>`).join('')}</ul>
    <p class="kur-lab-prvek-pozn">${e(lab.shrnuti.cvicne)}</p>
    <nav class="kur-lab-nav" aria-label="Kroky laboratoře">
      <button type="button" class="kur-lab-vedlejsi" data-jdi="${lab.kroky.length - 1}">← ${e(lab.kroky[lab.kroky.length - 1].nazev)}</button>
      <span class="kur-lab-nav-dal">
        <button type="button" class="kur-lab-vedlejsi" data-znovu>Projít znovu od začátku</button>
        <a class="kur-tlacitko kur-tlacitko--odkaz" href="kurz.html?m=${encodeURIComponent(lab.modul)}&amp;k=l${lab.lekce}">Zpět do lekce o ohnisku →</a>
      </span>
    </nav>`;
}

/* ---------- rozhraní ---------- */

export function spust(plocha, data, { id, storage } = {}) {
  const sklad = storage === undefined ? uloziste() : storage;
  // Id a čísla zdrojů potřebuje každý prvek kvůli odkazům [n]; data se nemění.
  const lab = { ...data, __id: id, __zdroje: new Set(data.zdroje.map(z => z.id)) };
  let stav = ocistiStavOhniska(lab, nactiStav(sklad, id));
  const uloz = () => ulozStav(sklad, id, stav);
  const pocet = lab.kroky.length;

  plocha.innerHTML = `
    <aside class="kur-lab-upozorneni"><strong>Než začnete:</strong> ${e(lab.upozorneni)}</aside>
    <ol class="kur-lab-kroky" data-kroky aria-label="Postup šetření"></ol>
    <div class="kur-lab-krok" data-telo></div>
    <p class="kur-sr" role="status" aria-live="polite" data-hlaseni></p>
    ${zdrojeHtml(id, lab.zdroje)}`;
  zapojZdroje(plocha);
  const telo = plocha.querySelector('[data-telo]');
  const hlaseni = plocha.querySelector('[data-hlaseni]');

  const kresli = ({ fokus = null, ohlas = '' } = {}) => {
    const max = odemcenyKrok(lab, stav);
    plocha.querySelector('[data-kroky]').innerHTML = [...lab.kroky.map(k => k.nazev), 'Shrnutí'].map((nazev, i) => `
      <li><button type="button" class="kur-lab-krok-odkaz" data-jdi="${i}"${i === stav.krok ? ' aria-current="step"' : ''}${i > max ? ' disabled' : ''}>
        <span class="kur-lab-krok-cislo" aria-hidden="true">${i < pocet && krokHotov(lab.kroky[i], stav) ? '✓' : i + 1}</span><span class="kur-lab-krok-nazev">${e(nazev)}</span>
      </button></li>`).join('');
    telo.innerHTML = stav.krok >= pocet ? shrnutiHtml(lab, stav) : krokHtml(lab, stav.krok, stav);
    const k = telo.querySelector('[data-krivka]');
    if (k) sledujSirku(k, (w) => { k.innerHTML = krivkaSvg(lab.krivka, { sirka: w, okno: k.dataset.okno === '1' }); });
    if (fokus) telo.querySelector(fokus)?.focus({ preventScroll: fokus !== '[data-nadpis-kroku]' });
    if (ohlas) hlaseni.textContent = ohlas;
  };

  plocha.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b || b.disabled || !plocha.contains(b)) return;
    if (b.dataset.jdi !== undefined) {
      const cil = Number(b.dataset.jdi);
      if (cil > odemcenyKrok(lab, stav)) return;
      stav = { ...stav, krok: cil };
      if (cil >= pocet && !stav.dokonceno) stav.dokonceno = new Date().toISOString().slice(0, 10);
      uloz();
      kresli({ fokus: '[data-nadpis-kroku]' });
      telo.querySelector('[data-nadpis-kroku]')?.scrollIntoView({ block: 'start' });
      return;
    }
    if (b.dataset.znovu !== undefined) {
      stav = prazdnyStavOhniska();
      uloz();
      kresli({ fokus: '[data-nadpis-kroku]' });
      return;
    }
    const krok = lab.kroky[stav.krok];
    if (!krok) return;
    if (b.dataset.jidlo) {
      stav = { ...stav, jidlo: b.dataset.jidlo };
      uloz();
      // Nejdřív překreslit, teprve pak číst srovnání pro živou oblast: jinak by čtečka
      // ohlásila úvodní pokyn nebo výsledky předchozího jídla.
      kresli({ fokus: `[data-jidlo="${b.dataset.jidlo}"]` });
      hlaseni.textContent = telo.querySelector('[data-podily]')?.textContent.replace(/\s+/g, ' ').trim() || '';
      return;
    }
    if (b.dataset.vylouceni) {
      const v = krok.vylouceni.find(x => x.id === b.dataset.vylouceni);
      if (!v) return;
      stav = zapisOdpoved(stav, `v-${v.id}`, b.dataset.verdikt, b.dataset.verdikt === v.verdikt);
      uloz();
      kresli({ fokus: `[data-zpetna="v-${v.id}"]` });
      hlaseni.textContent = telo.querySelector(`[data-zpetna="v-${v.id}"]`)?.textContent || '';
      return;
    }
    if (b.dataset.otazka) {
      const o = krok.otazky.find(x => x.id === b.dataset.otazka);
      const volba = Number(b.dataset.volba);
      if (!o || !o.moznosti[volba]) return;
      stav = zapisOdpoved(stav, o.id, volba, o.bez_hodnoceni ? null : o.moznosti[volba].spravne === true);
      uloz();
      kresli({ fokus: `[data-zpetna="${o.id}"]` });
      hlaseni.textContent = telo.querySelector(`[data-zpetna="${o.id}"]`)?.textContent || '';
    }
  });

  kresli();
}
