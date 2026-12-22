// Učební prvky lekcí kurzu: otázka na začátku, řešený příklad po krocích, průběžná
// kontrola, shrnutí a vysvětlení ke kvízu. Funkce *Html jsou čisté, wire* obsluhují
// kliknutí v prohlížeči. Data: data/kurz.json (docs/data-model.md § 28), pravidla
// hlídá chybyUceni() v kurz-engine.js, vzhled na konci kurz.css.
// Průběžná kontrola se nikam neukládá a do kvízu ani certifikátu se nepočítá.

import { escapeHtml, nezlom, cilModulu, vysvetleniMoznosti } from './kurz-engine.js';

const e = s => nezlom(escapeHtml(s));
const PISMENA = ['a', 'b', 'c', 'd'];
// Věta končí tečkou jen jednou, i když možnost sama končí tečkou.
const sTeckou = s => (/[.!?…]$/.test(s) ? s : `${s}.`);

/** Otázka pod nadpisem lekce. */
export function otazkaLekceHtml(lekce) {
  return lekce?.otazka ? `<p class="kur-lekce-otazka"><span class="kur-lekce-otazka-stitek">Na co lekce odpoví</span>${e(lekce.otazka)}</p>` : '';
}

/** Dvě až tři věty na konec lekce. `t` = převod textu s odkazy na zdroje a lekce. */
export function shrnutiHtml(lekce, t = e) {
  if (!lekce?.shrnuti?.length) return '';
  return `<section class="kur-shrnuti" aria-label="Odnášíte si"><h3 class="kur-uceni-nadpis">Odnášíte si</h3><ul>${lekce.shrnuti.map(x => `<li>${t(x)}</li>`).join('')}</ul></section>`;
}

/** Cíle modulu; `odkaz(n)` = adresa lekce n, bez něj (zamčený modul) jen text. */
export function cileHtml(modul, odkaz = null) {
  return `<ul>${(modul.cile || []).map(cilModulu).map((c) => {
    const kam = odkaz && c.lekce.length
      ? ` <span class="kur-cil-lekce">(${c.lekce.map((n, i) => `<a href="${escapeHtml(odkaz(n))}" data-krok="l${n}">${i ? '' : 'lekce '}${n}</a>`).join(', ')})</span>` : '';
    return `<li>${e(c.text)}${kam}</li>`;
  }).join('')}</ul>`;
}

/** Průběžné otázky za textem lekce. Vysvětlení doplní až wireKontrola po kliknutí. */
export function kontrolaHtml(modul, cisloLekce) {
  const otazky = modul.lekce?.[cisloLekce - 1]?.kontrola || [];
  if (!otazky.length) return '';
  const id = (i, co) => `${escapeHtml(modul.id)}-l${cisloLekce}-k${i}-${co}`;
  return `
    <section class="kur-kontrola" aria-label="Zkuste si to">
      <h3 class="kur-uceni-nadpis">Zkuste si to</h3>
      <p class="kur-uceni-pozn">Vyberte odpověď a hned uvidíte proč. Zkoušet můžete znovu, do kvízu ani certifikátu se to nepočítá.</p>
      ${otazky.map((k, i) => `
      <div class="kur-kontrola-otazka" data-kontrola="${cisloLekce}:${i}" role="group" aria-labelledby="${id(i, 'otazka')}">
        <p class="kur-kontrola-text" id="${id(i, 'otazka')}">${e(k.otazka)}</p>
        <ul class="kur-kontrola-moznosti">${k.moznosti.map((mo, oi) => `
          <li><button type="button" class="kur-kontrola-moznost" data-moznost="${oi}" aria-pressed="false"><span class="kur-kontrola-znak" aria-hidden="true">${PISMENA[oi]}</span><span>${e(mo)}<span class="kur-sr" data-stav-moznosti></span></span></button></li>`).join('')}
        </ul>
        <div class="kur-odezva" data-odezva aria-live="polite"></div>
      </div>`).join('')}
    </section>`;
}

/** Odezva na jednu volbu: verdikt slovem (ne jen barvou) a vysvětlení k ní. */
export function odezvaHtml(k, volba, t = e) {
  const ok = volba === k.spravna;
  return `<p><strong>${ok ? 'Správně.' : 'Tohle ne.'}</strong> ${t(k.vysvetleni[volba])}${ok ? '' : ' Zkuste jinou možnost.'}</p>`;
}

export function wireKontrola(koren, modul, t = e) {
  koren.querySelectorAll('[data-kontrola]').forEach((box) => {
    const [l, i] = box.dataset.kontrola.split(':').map(Number);
    const k = modul.lekce[l - 1].kontrola[i];
    const odezva = box.querySelector('[data-odezva]');
    const tlacitka = [...box.querySelectorAll('[data-moznost]')];
    tlacitka.forEach(b => b.addEventListener('click', () => {
      const volba = Number(b.dataset.moznost);
      const ok = volba === k.spravna;
      tlacitka.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      b.classList.add(ok ? 'kur-kontrola-moznost--ok' : 'kur-kontrola-moznost--ne');
      b.querySelector('.kur-kontrola-znak').textContent = ok ? '✓' : '✕';
      b.querySelector('[data-stav-moznosti]').textContent = ok ? ' (správně)' : ' (tohle ne)';
      odezva.classList.toggle('kur-odezva--ok', ok);
      odezva.innerHTML = odezvaHtml(k, volba, t);
    }));
  });
}

/** Řešený příklad modulu, když patří k této lekci. První krok je vidět, další se odkrývají. */
export function prikladHtml(modul, cisloLekce, t = e) {
  const p = modul.priklad;
  if (!p || p.lekce !== cisloLekce) return '';
  const id = `${escapeHtml(modul.id)}-priklad`;
  return `
    <section class="kur-priklad" aria-labelledby="${id}" data-priklad>
      <p class="kur-priklad-hlava"><span class="kur-uceni-stitek">Řešený příklad</span>${p.smyslena ? '<span class="kur-priklad-smyslena">Smyšlená čísla</span>' : ''}</p>
      <h3 class="kur-uceni-nadpis" id="${id}">${e(p.titul)}</h3>
      <p>${t(p.zadani)}</p>
      <div aria-live="polite">
        <ol class="kur-priklad-kroky">${p.kroky.map((k, i) => `
          <li class="kur-priklad-krok"${i ? ' hidden' : ''}><span>${t(k.text)}</span>${k.vypocet ? `<span class="kur-priklad-vypocet">${e(k.vypocet)}</span>` : ''}</li>`).join('')}
        </ol>
        <p class="kur-priklad-zaver" tabindex="-1" hidden>${t(p.zaver)}</p>
      </div>
      <button type="button" class="kur-tlacitko" data-dalsi-krok>Ukázat další krok</button>
    </section>`;
}

export function wirePriklad(koren) {
  koren.querySelectorAll('[data-priklad]').forEach((box) => {
    const b = box.querySelector('[data-dalsi-krok]');
    const skryte = () => [...box.querySelectorAll('.kur-priklad-krok[hidden]')];
    const popis = () => { if (!skryte().length) b.textContent = 'Ukázat závěr'; };
    popis();
    b.addEventListener('click', () => {
      const [krok] = skryte();
      if (krok) { krok.hidden = false; popis(); return; }
      // Tlačítko po posledním kliknutí zmizí, fokus proto přejde na závěr a neztratí se.
      const zaver = box.querySelector('.kur-priklad-zaver');
      zaver.hidden = false;
      zaver.focus({ preventScroll: true });
      b.hidden = true;
    });
  });
}

/**
 * Vysvětlení pod otázkou kvízu po vyhodnocení. Nový tvar (pole) vysvětlí zvolenou
 * i správnou možnost, starý (řetězec) platí pro celou otázku.
 */
export function vysvetleniKvizuHtml(modul, q, zvoleno, t = e) {
  const ok = zvoleno === q.spravne;
  const casti = [];
  if (ok) casti.push(`<strong>Správně.</strong> ${t(vysvetleniMoznosti(q, q.spravne))}`);
  else {
    if (Array.isArray(q.vysvetleni)) casti.push(`<strong>Vaše odpověď: ${e(sTeckou(q.moznosti[zvoleno]))}</strong> ${t(q.vysvetleni[zvoleno])}`);
    casti.push(`<strong>Správně je: ${e(sTeckou(q.moznosti[q.spravne]))}</strong> ${t(vysvetleniMoznosti(q, q.spravne))}`);
  }
  const l = modul.lekce?.[q.lekce - 1];
  if (l) casti.push(`${ok ? 'Vykládá to' : ''} <a href="kurz.html?m=${encodeURIComponent(modul.id)}&amp;k=l${q.lekce}" data-krok="l${q.lekce}">${ok ? 'lekce' : 'Vraťte se do lekce'} ${q.lekce}: ${escapeHtml(l.nadpis)}</a>`);
  return casti.map(c => `<p>${c.trim()}</p>`).join('');
}
