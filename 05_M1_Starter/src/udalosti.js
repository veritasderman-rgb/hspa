// Odesílání vlastních událostí do Google Analytics 4 a Vercel Web Analytics.
//
// Samostatný modul bez vedlejších efektů: měřicí skripty načítá jen
// src/analytics.js. Kde se nenačetl (localhost, blokátor, stránka bez měření),
// volání tiše nic neudělá. Díky tomu ho můžou importovat i sdílené moduly
// (hledání, newsletter), které běží na každé stránce a v testech.
//
// Název souboru schválně neobsahuje „analytics“, „track“ ani „event“: blokátory
// reklam zachytávaly analytics-event.js a protože ho importují sdílené moduly,
// spadla jim celá stránka (28. 12. 2026). Hlídá tests/udalosti.test.js.
//
// Soukromí: do parametrů nepatří nic, co člověk napsal nebo o sobě vyplnil.
// Jediná výjimka je dotaz hledání bez výsledku, a ten prochází ocistiDotaz().

// Časté technické události jdou jen do GA4. Vercel účtuje každou událost
// a tyhle by přehled zahltily.
export const JEN_GA4 = new Set(['section_visible', 'scroll_depth', 'nav_dropdown_open']);

const MAX_DELKA = 200;   // Vercel přijímá hodnoty do 255 znaků
const MAX_DOTAZ = 40;

/** Prohlížeč posílá Do Not Track nebo Global Privacy Control → nic neposíláme. */
export function odmitaMereni(nav = globalThis.navigator) {
  return nav?.doNotTrack === '1' || nav?.globalPrivacyControl === true;
}

/**
 * Pošle událost do GA4 a (kromě JEN_GA4) do Vercelu. Nikdy nevyhazuje.
 * @param {string} name — snake_case, nejvýš 40 znaků
 * @param {object} [params] — ploché hodnoty; prázdné se vynechají
 */
export function trackEvent(name, params = {}) {
  if (typeof window === 'undefined' || odmitaMereni()) return;
  const clean = Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, MAX_DELKA) : v])
  );
  try {
    if (typeof window.gtag === 'function') window.gtag('event', name, clean);
  } catch { /* měření nesmí rozbít stránku */ }
  try {
    if (typeof window.va === 'function' && !JEN_GA4.has(name)) {
      window.va('event', { name, data: clean });
    }
  } catch { /* totéž */ }
}

/**
 * Dotaz, který nic nenašel, zkrácený na téma: bez slov s číslicí nebo
 * zavináčem (rodná čísla, telefony, e-maily), malými písmeny, nejvýš 40 znaků.
 */
export function ocistiDotaz(text) {
  return String(text ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter(s => s && !/[\d@]/.test(s))
    .join(' ')
    .slice(0, MAX_DOTAZ)
    .trim();
}

/**
 * Jedno hledání = jedna událost. Text dotazu se posílá jen tehdy, když web nic
 * nenašel (hledani_nic); jinak stačí počet výsledků a co si člověk vybral.
 * @param {{misto:string, dotaz:string, vysledku:number, vybrano?:string}} h — vybrano jen tam, kde výběr známe
 */
export function trackHledani({ misto, dotaz, vysledku, vybrano }) {
  if (!String(dotaz ?? '').trim()) return;
  if (vysledku === 0) {
    trackEvent('hledani_nic', { misto, dotaz: ocistiDotaz(dotaz) });
    return;
  }
  trackEvent('hledani', { misto, vysledku, vybrano });
}

const pouzite = new Set();

/** Použití nástroje: každý krok nejvýš jednou za načtení stránky, bez zadaných hodnot. */
export function trackNastroj(nastroj, krok) {
  const klic = `${nastroj}:${krok}`;
  if (pouzite.has(klic)) return;
  pouzite.add(klic);
  trackEvent('nastroj_pouzit', { nastroj, krok });
}
