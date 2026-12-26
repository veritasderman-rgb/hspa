// Přihláška k newsletteru uvnitř stránky: v článku mezi mezititulky, na titulní straně
// a kdekoli je potřeba. Jeden vzhled, jedna logika odeslání (src/newsletter-signup.js).
//
// Proč: patička s formulářem leží až pod souvisejícími články a na mobilu k ní dojde
// málokdo. Čtenář má dostat nabídku ve chvíli, kdy text čte, ne až po něm.
// Kdo už odebírá (značka v localStorage), box nevidí. Bez JavaScriptu zůstává patička.

import { submitNewsletterSignup, HONEYPOT_HTML, readHoneypot, NABIDKA, poPrihlaseniHtml } from './newsletter-signup.js';
import { jeOdberatel } from './newsletter-popup.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Titulek boxu podle rubriky článku: co konkrétně čtenáři přijde dál. */
export const TITULKY_RUBRIK = {
  prevence: 'Prevence se mění každý měsíc. Pošleme vám, co se změnilo',
  legislativa: 'Co se chystá v zákonech, pošleme dřív, než to začne platit',
  financovani: 'Kam jdou peníze ve zdravotnictví, vám v pátek pošleme v číslech',
  dostupnost: 'Kde se na péči čeká a kde ne. Nová čísla každý pátek',
  klinika: 'Jak dobře české nemocnice léčí. Nová čísla každý pátek',
  populace: 'Jak je na tom zdraví Čechů. Nová čísla každý pátek',
};
export const TITULEK_VYCHOZI = 'To podstatné z českého zdravotnictví, každý pátek';

/** HTML boxu. `id` odlišuje formuláře na jedné stránce. */
export function newsletterBoxHtml({ id, titulek = TITULEK_VYCHOZI, text = NABIDKA.text, tlacitko = NABIDKA.tlacitko, kicker = 'Newsletter zdarma' }) {
  return `<aside class="nl-box" id="${esc(id)}" aria-labelledby="${esc(id)}H">
    <p class="nl-box-kicker">${esc(kicker)}</p>
    <p class="nl-box-h" id="${esc(id)}H">${esc(titulek)}</p>
    <p class="nl-box-text">${esc(text)}</p>
    <form class="newsletter-form nl-box-form">
      <label for="${esc(id)}Email" class="sr-only">E-mail</label>
      <input type="email" id="${esc(id)}Email" name="email" placeholder="vase@email.cz" autocomplete="email" required>
      <button type="submit" class="newsletter-submit">${esc(tlacitko)}</button>
      ${HONEYPOT_HTML}
    </form>
    <label class="newsletter-consent"><input type="checkbox" id="${esc(id)}Souhlas">
      <span>${NABIDKA.souhlasHtml}</span></label>
    <p class="newsletter-status" role="status" aria-live="polite"></p>
  </aside>`;
}

/** Zapojí odeslání. `zdroj` jde do Breva, aby bylo vidět, který box přivádí lidi. */
export function wireNewsletterBox(box, zdroj) {
  const form = box?.querySelector('form');
  if (!form || form.dataset.wired === '1') return;
  form.dataset.wired = '1';
  const souhlas = box.querySelector('.newsletter-consent input');
  const stav = box.querySelector('.newsletter-status');
  const tlacitko = form.querySelector('button');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!souhlas.checked) {
      stav.textContent = 'Zaškrtněte prosím souhlas, bez něj vám psát nesmíme.';
      stav.dataset.tone = 'error';
      souhlas.focus();
      return;
    }
    tlacitko.disabled = true;
    stav.textContent = 'Přihlašujeme…';
    stav.dataset.tone = 'info';
    const v = await submitNewsletterSignup(form.elements.email.value.trim(), zdroj, { consent: true, web: readHoneypot(form) });
    stav.dataset.tone = v.ok ? 'info' : 'error';
    if (!v.ok) { stav.textContent = v.message; tlacitko.disabled = false; return; }
    stav.innerHTML = poPrihlaseniHtml(v.message);
    form.hidden = true;
    box.querySelector('.newsletter-consent').hidden = true;
  });
}

/** Index mezititulku, před který box patří: zhruba 40 % textu, nikdy hned na začátek. */
export function mistoVClanku(pocetMezititulku) {
  if (pocetMezititulku < 3) return -1;
  return Math.max(2, Math.floor(pocetMezititulku * 0.45));
}

/** Vloží box do článku před mezititulek; u krátkých textů na konec těla. */
export async function vlozDoClanku() {
  const telo = document.querySelector('article.article-page .article-body');
  if (!telo || document.getElementById('nlClanek') || jeOdberatel()) return;
  let rubrika = null;
  try {
    const slug = `${location.pathname.split('/').pop().replace(/\.html$/, '')}.html`;
    const data = await fetch('data/articles.json').then(r => r.json());
    rubrika = data.articles.find(a => a.slug === slug)?.rubric ?? null;
  } catch { /* bez rubriky se použije obecný titulek */ }
  const nadpisy = [...telo.children].filter(e => /^H[23]$/.test(e.tagName));
  const i = mistoVClanku(nadpisy.length);
  const html = newsletterBoxHtml({ id: 'nlClanek', titulek: TITULKY_RUBRIK[rubrika] || TITULEK_VYCHOZI });
  if (i > 0) nadpisy[i].insertAdjacentHTML('beforebegin', html);
  else telo.insertAdjacentHTML('beforeend', html);
  wireNewsletterBox(document.getElementById('nlClanek'), 'clanek');
}
