// Sdílená logika přihlášení k newsletteru (Brevo).
// Používá footer formulář (page-shared.js), scroll popup (newsletter-popup.js)
// i stránku newsletter.html (newsletter-page.js).
//
// E-maily NEjdou z prohlížeče přímo do Brevo API (klíč nesmí být v klientu) —
// POSTují se na vlastní serverless endpoint /api/subscribe (Vercel function,
// viz api/subscribe.js), který kontakt založí v Brevu přes privátní API klíč.
//
// Zdroj přihlášky: k názvu formuláře ('footer', 'popup', 'newsletter-page')
// přidáme utm_source z odkazu, přes který čtenář na web přišel (např.
// 'newsletter-page:facebook'). Uloží se do atributu NEWSLETTER_SOURCE v Brevu,
// aby šlo vyhodnotit, kolik přihlášek přinesla která kampaň. Nejde o sledování:
// hodnota je jen v sessionStorage této záložky a odejde jen s přihláškou.

import { trackEvent } from './analytics-event.js';

export const NEWSLETTER_ENDPOINT = '/api/subscribe';

/**
 * Společná nabídka všech formulářů. Musí být pravdivá: Brevo počítá otevření a prokliky,
 * proto se nikde neslibuje „bez sledovacích pixelů“ (popis je na newsletter.html).
 */
export const NABIDKA = {
  titulek: 'V pátek v 11 víte, co se ve zdravotnictví změnilo',
  text: 'Tři nebo čtyři texty a jedno číslo týdne, přečtete za pět minut. K odběru hned dostanete celý kurz Jak funguje české zdravotnictví, 16 modulů s videi.',
  tlacitko: 'Chci odebírat',
  souhlasHtml: 'Souhlasím se zasíláním newsletteru na tento e-mail. Odhlásit se dá jedním klikem. <a href="newsletter.html#osobni-udaje">Co s adresou děláme</a>',
};

/** Klíč odemčeného kurzu; shodu s KLIC_ODEMCENO v src/kurz-engine.js hlídá test. */
export const KLIC_KURZU = 'hspa-kurz-odemceno';
const KLIC_POPUPU = 'zdrave-cesko/nl-popup';

/** Po přihlášení kdekoli na webu: odemkne kurz a další nabídky newsletteru už neukazuje. */
export function zapamatujPrihlaseni(storage) {
  try {
    storage?.setItem(KLIC_KURZU, '1');
    const stav = JSON.parse(storage?.getItem(KLIC_POPUPU) || '{}');
    storage?.setItem(KLIC_POPUPU, JSON.stringify({ ...stav, subscribed: true }));
  } catch { /* úložiště nedostupné: přihláška platí, jen kurz zůstane zamčený */ }
}

/** Zpráva po přihlášení s odkazem na odemčený kurz. */
export function poPrihlaseniHtml(zprava) {
  const z = String(zprava ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `${z} <a href="kurz.html">Kurz máte odemčený, můžete začít →</a>`;
}

/**
 * Past na roboty: skryté pole `web`, které člověk nevidí ani do něj netabuje.
 * Vkládá se do všech přihlašovacích formulářů (patička, popup, newsletter.html);
 * server s vyplněným polem vrátí úspěch, ale do Breva nic nepošle.
 * Stejné jméno pole a stejný princip má odběr tagu v src/hlasy.js.
 */
export const HONEYPOT_NAME = 'web';
export const HONEYPOT_HTML =
  '<div class="sr-only" aria-hidden="true"><label>Web <input type="text" name="web" tabindex="-1" autocomplete="off" value=""></label></div>';

/** Hodnota pasti z formuláře (prázdný řetězec, když pole chybí). */
export function readHoneypot(form) {
  try { return String(form?.querySelector?.(`[name="${HONEYPOT_NAME}"]`)?.value ?? ''); } catch { return ''; }
}

const UTM_STORAGE_KEY = 'hspa-nl-utm';
const SOURCE_MAX = 32;

/** Očistí hodnotu utm_source na krátký bezpečný štítek (a-z, 0-9, - a _). */
export function sanitizeUtm(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 16);
}

/**
 * Přečte utm_source z aktuální URL a uloží ho pro zbytek návštěvy, aby
 * přihláška z jiné stránky webu (čtenář z reklamy nejdřív kliká po článcích)
 * pořád věděla, odkud čtenář přišel. Vrací uložený štítek nebo ''.
 */
export function captureUtmSource(search, storage) {
  let utm = '';
  try {
    utm = sanitizeUtm(new URLSearchParams(search || '').get('utm_source'));
  } catch { /* nevalidní query */ }
  try {
    if (utm) storage?.setItem(UTM_STORAGE_KEY, utm);
    else utm = sanitizeUtm(storage?.getItem(UTM_STORAGE_KEY));
  } catch { /* sessionStorage může být zakázaný */ }
  return utm;
}

/** Složí hodnotu zdroje: 'footer' nebo 'footer:facebook', nejvýš 32 znaků. */
export function buildSource(base, utm) {
  const b = String(base || 'web').slice(0, SOURCE_MAX);
  if (!utm) return b;
  return `${b}:${utm}`.slice(0, SOURCE_MAX);
}

function currentUtm() {
  if (typeof window === 'undefined') return '';
  let storage = null;
  try { storage = window.sessionStorage; } catch { /* zakázané úložiště */ }
  return captureUtmSource(window.location?.search, storage);
}

// Zachytit utm_source hned při načtení stránky (modul se načítá na každé
// stránce přes page-shared.js), ne až při odeslání formuláře.
currentUtm();

/**
 * Odešle e-mail na /api/subscribe. Vrací { ok, message }.
 * Nikdy nevyhazuje — chybové stavy překládá na srozumitelnou českou hlášku,
 * aby ji formuláře mohly rovnou zobrazit ve status řádku.
 *
 * Server souhlas kontroluje sám (bez `consent: true` vrátí 400), formulář
 * proto posílá skutečný stav checkboxu, ne natvrdo true.
 *
 * @param {string} email
 * @param {string} source - odkud přihlášení přišlo ('footer' | 'popup' | 'newsletter-page')
 * @param {{consent?: boolean, web?: string}} [extra] - stav checkboxu souhlasu a hodnota pasti na roboty
 */
export async function submitNewsletterSignup(email, source = 'web', { consent = false, web = '' } = {}) {
  const fullSource = buildSource(source, currentUtm());
  try {
    const res = await fetch(NEWSLETTER_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, source: fullSource, consent: consent === true, web: String(web || '') }),
    });
    if (res.ok) {
      let detail = null;
      try { detail = await res.json(); } catch { /* tělo nemusí být JSON */ }
      trackEvent('newsletter_signup', { source: fullSource });
      let uloziste = null;
      try { uloziste = window.localStorage; } catch { /* zakázané úložiště */ }
      zapamatujPrihlaseni(uloziste);
      return {
        ok: true,
        message: detail?.doi
          ? 'Ještě jeden krok: poslali jsme vám e-mail s odkazem na potvrzení odběru.'
          : 'Hotovo — jste přihlášeni k odběru. Děkujeme!',
      };
    }
    if (res.status === 400) {
      let detail = null;
      try { detail = await res.json(); } catch { /* tělo nemusí být JSON */ }
      return {
        ok: false,
        message: detail?.message || 'E-mail se nepodařilo přihlásit — zkontrolujte prosím adresu.',
      };
    }
    if (res.status === 429) {
      return {
        ok: false,
        message: 'Příliš mnoho pokusů o přihlášení. Zkuste to prosím za pár minut.',
      };
    }
    return {
      ok: false,
      message: 'Přihlášení se teď nepovedlo. Zkuste to prosím za chvíli znovu.',
    };
  } catch {
    return {
      ok: false,
      message: 'Nepodařilo se spojit se serverem. Zkuste to prosím za chvíli znovu.',
    };
  }
}
