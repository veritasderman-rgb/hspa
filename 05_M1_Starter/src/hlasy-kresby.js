// Vlastní kresby pro „Zdravotnictví dnes“ (hlasy.html): čárové ilustrace
// témat, institucí a situací ve stylu novinové rytiny. Jeden rukopis:
// plátno 120 × 90, inkoustová linka, stín šrafurou (vzor #nv-srafa, který
// jednou do stránky vloží kresbyDefs()). Žádné převzaté obrázky.
//
// Kresba je dekorace vedle textu, proto aria-hidden; význam nese popisek.

const S = 'fill="url(#nv-srafa)"';   // stínovaná plocha
const H = 'fill="url(#nv-srafa-husta)"';

export const KRESBY = {
  // ── témata ────────────────────────────────────────────────────────────────
  legislativa: `<path d="M20 78h80M26 78V40M38 78V40M50 78V40M70 78V40M82 78V40M94 78V40M18 40h84M22 34h76L60 12 22 34z"/><path ${S} d="M22 34h76L60 12z"/><path d="M60 22v6M56 25h8"/><rect ${S} x="54" y="52" width="12" height="26"/><path d="M14 82h92"/>`,
  penize: `<ellipse cx="38" cy="66" rx="20" ry="6"/><path d="M18 66v-8M58 66v-8"/><ellipse ${S} cx="38" cy="58" rx="20" ry="6"/><path d="M18 58v-8M58 58v-8"/><ellipse cx="38" cy="50" rx="20" ry="6"/><path d="M18 50v-8M58 50v-8"/><ellipse ${S} cx="38" cy="42" rx="20" ry="6"/><rect x="62" y="24" width="44" height="26" rx="2" transform="rotate(8 84 37)"/><circle cx="84" cy="37" r="7" transform="rotate(8 84 37)"/><path d="M70 30l4 .6M98 44l-4-.6M84 34v6M81.5 37h5" transform="rotate(8 84 37)"/><path d="M10 78h100"/>`,
  personal: `<circle cx="36" cy="26" r="9"/><path d="M27 23c2-6 16-6 18 0"/><path ${S} d="M27 23c2-6 16-6 18 0l-2 2H29z"/><path d="M36 17.500v4M34 19.500h4"/><path d="M16 78V56c0-8 8-14 20-14s20 6 20 14v22"/><path d="M30 44l6 10 6-10"/><circle cx="82" cy="28" r="9"/><path d="M62 78V56c0-8 8-14 20-14s20 6 20 14v22"/><path ${S} d="M74 43v20h16V43c-2-.6-5-1-8-1s-6 .4-8 1z"/><path d="M74 46c-6 6-6 14 0 18M90 46c6 6 6 14 0 18"/><circle cx="82" cy="66" r="3"/><path d="M10 78h100"/>`,
  leky: `<rect x="16" y="30" width="30" height="44" rx="3"/><rect ${H} x="19" y="20" width="24" height="10" rx="2"/><rect ${S} x="16" y="42" width="30" height="18"/><path d="M27 51h8M31 47v8"/><g transform="rotate(-30 78 34)"><rect x="60" y="26" width="36" height="16" rx="8"/><path ${S} d="M78 26h10a8 8 0 0 1 0 16H78z"/><path d="M78 26v16"/></g><circle cx="70" cy="64" r="9"/><path d="M63.6 57.600l12.8 12.8"/><circle ${S} cx="94" cy="62" r="6"/><path d="M10 78h100"/>`,
  prevence: `<path d="M60 10l30 11v20c0 18-12 31-30 39-18-8-30-21-30-39V21l30-11z"/><path ${S} d="M60 10l30 11v20c0 18-12 31-30 39z"/><path d="M46 44l10 10 20-22" stroke-width="3.5"/>`,
  nemocnice: `<path d="M10 78h100M22 78V26h46v52M68 44h30v34"/><rect ${S} x="68" y="44" width="30" height="34"/><path d="M45 32v14M38 39h14" stroke-width="3.5"/><path d="M30 56h8v8h-8zM52 56h8v8h-8zM40 78V66h10v12M76 52h6v6h-6zM86 52h6v6h-6zM76 64h6v6h-6zM86 64h6v6h-6z"/><path d="M22 26l23-12 23 12"/>`,
  dusevni: `<path d="M46 80V66c-10-5-16-15-16-26 0-16 13-28 29-28s28 12 28 27l6 12-7 3v10c0 3-2 5-5 5h-9v11"/><path ${S} d="M59 12c15 0 28 12 28 27l6 12-7 3v10c0 3-2 5-5 5h-9v11H59z"/><path d="M52 34c0-5 4-8 9-8s9 3 9 8c0 6-8 6-8 12M62 52v.5" stroke-width="3"/>`,
  digitalizace: `<rect x="24" y="16" width="72" height="46" rx="3"/><rect ${S} x="29" y="21" width="62" height="36"/><path d="M33 40h10l5-10 8 20 6-14 4 4h20" stroke-width="2.6"/><path d="M12 72h96l-8-10H20l-8 10zM50 67h20"/>`,
  'verejne-zdravi': `<circle cx="60" cy="40" r="28"/><path ${S} d="M60 12a28 28 0 0 1 0 56c9-8 12-18 12-28s-3-20-12-28z"/><path d="M32 40h56M60 12c-12 8-12 48 0 56M60 12c12 8 12 48 0 56M37 24h46M37 56h46"/><circle cx="26" cy="74" r="4"/><circle cx="44" cy="76" r="4"/><circle cx="76" cy="76" r="4"/><circle cx="94" cy="74" r="4"/><path d="M18 86c1-5 4-7 8-7s7 2 8 7M36 88c1-5 4-7 8-7s7 2 8 7M68 88c1-5 4-7 8-7s7 2 8 7M86 86c1-5 4-7 8-7s7 2 8 7"/>`,
  ostatni: `<path d="M18 22h62v50a6 6 0 0 0 6 6H26a8 8 0 0 1-8-8V22z"/><path d="M80 34h20v38a6 6 0 0 1-6 6h-8a6 6 0 0 1-6-6"/><rect ${S} x="26" y="30" width="22" height="18"/><path d="M54 32h18M54 39h18M54 46h18M26 56h46M26 63h46M26 70h30"/>`,

  // ── instituce ─────────────────────────────────────────────────────────────
  ministerstvo: `<path d="M10 80h100M18 80V34h84v46M18 34l6-10h72l6 10M60 24V8"/><path ${S} d="M60 8h16l-4 5 4 5H60z"/><path d="M28 44h8v10h-8zM44 44h8v10h-8zM68 44h8v10h-8zM84 44h8v10h-8zM28 62h8v10h-8zM84 62h8v10h-8z"/><path ${S} d="M52 80V62a8 8 0 0 1 16 0v18z"/><path d="M52 80V62a8 8 0 0 1 16 0v18"/>`,
  snemovna: `<path d="M12 80h96M20 80V46M32 80V46M44 80V46M76 80V46M88 80V46M100 80V46M14 46h92"/><path d="M22 46a38 30 0 0 1 76 0"/><path ${S} d="M60 16a38 30 0 0 1 38 30H60z"/><path d="M60 16V6M56 9h8"/><path ${H} d="M52 80V60h16v20z"/><path d="M52 80V60h16v20"/>`,
  pojistovna: `<rect x="14" y="22" width="78" height="50" rx="5"/><rect ${S} x="14" y="32" width="78" height="10"/><path d="M24 54h26M24 62h16"/><path d="M84 46l18 6v10c0 9-7 15-18 20-11-5-18-11-18-20V52l18-6z" fill="var(--paper, #fff)"/><path ${S} d="M84 46l18 6v10c0 9-7 15-18 20z"/><path d="M77 63l5 5 10-11" stroke-width="3"/>`,
  komora: `<circle cx="60" cy="38" r="26"/><circle cx="60" cy="38" r="19"/><path ${S} d="M60 19a19 19 0 0 1 0 38z"/><path d="M55 26h10v7h7v10h-7v7H55v-7h-7V33h7z" fill="var(--paper, #fff)"/><path d="M44 58l-8 26 12-6 6 10 6-24M76 58l8 26-12-6-6 10-6-24"/>`,
  poskytovatele: `<path d="M34 12v24a18 18 0 0 0 36 0V12M30 12h8M66 12h8"/><path d="M52 54v8a18 18 0 0 0 36 0V52" /><circle cx="88" cy="42" r="10"/><circle ${S} cx="88" cy="42" r="5"/><path d="M12 82h96"/>`,
  'odborna-spolecnost': `<path d="M14 26c14-6 30-6 46 2 16-8 32-8 46-2v48c-14-6-30-6-46 2-16-8-32-8-46-2V26z"/><path ${S} d="M60 28c16-8 32-8 46-2v48c-14-6-30-6-46 2z"/><path d="M60 28v48M24 38c8-2 18-2 26 2M24 48c8-2 18-2 26 2M24 58c8-2 18-2 26 2"/>`,
  odbory: `<path d="M18 40l44-20v40L18 46v-6z"/><path ${S} d="M62 20v40l-22-7V30z"/><path d="M62 28c8 2 12 6 12 12s-4 10-12 12M26 48l4 22h10l-4-19"/><path d="M84 22l10-8M88 40h14M84 58l10 8" stroke-width="2.6"/>`,
  pacienti: `<path d="M60 34c-4-10-20-10-22 2-1 10 10 18 22 28 12-10 23-18 22-28-2-12-18-12-22-2z"/><path ${S} d="M60 34c4-10 20-10 22 2 1 10-10 18-22 28z"/><path d="M14 62c8-4 16-2 22 4l10 8h18c6 0 6 8 0 8H44"/><path d="M14 82c10 4 22 6 34 4l40-14c5-3 2-10-4-8l-20 6"/>`,
  prumysl: `<path d="M10 80h100M16 80V50l22 12V50l22 12V50l22 12v18"/><path ${S} d="M82 80V28h16v52z"/><path d="M82 80V28h16v52"/><path d="M86 22c0-6 8-4 8-10M94 20c2-4 8-2 8-8"/><path d="M24 70h8M46 70h8M68 70h8"/>`,
  media: `<rect x="48" y="8" width="24" height="42" rx="12"/><path ${S} d="M60 8a12 12 0 0 1 12 12v18a12 12 0 0 1-12 12z"/><path d="M52 22h6M52 30h6"/><path d="M38 38a22 22 0 0 0 44 0M60 60v16M44 80h32"/>`,
  'urad-leky': `<circle cx="48" cy="40" r="26"/><circle ${S} cx="48" cy="40" r="20"/><path d="M67 59l28 24" stroke-width="5"/><g transform="rotate(-35 48 40)"><rect x="33" y="33" width="30" height="14" rx="7" fill="var(--paper, #fff)"/><path d="M48 33v14"/></g>`,
  statistika: `<path d="M14 12v66h94"/><rect ${S} x="26" y="50" width="12" height="28"/><rect x="46" y="38" width="12" height="40"/><rect ${S} x="66" y="46" width="12" height="32"/><rect x="86" y="24" width="12" height="54"/><path d="M26 40l26-14 18 8 24-18" stroke-width="2.6"/><circle cx="26" cy="40" r="2.5"/><circle cx="52" cy="26" r="2.5"/><circle cx="70" cy="34" r="2.5"/><circle cx="94" cy="16" r="2.5"/>`,

  // ── situace ───────────────────────────────────────────────────────────────
  tiskovka: `<path d="M12 82h96M36 82V52h48v30"/><rect ${S} x="36" y="52" width="48" height="30"/><path d="M30 52h60"/><circle cx="60" cy="20" r="9"/><path d="M42 52c0-12 8-18 18-18s18 6 18 18"/><path d="M50 52l-3-12M60 52V40M70 52l3-12"/><rect x="44" y="34" width="6" height="8" rx="3"/><rect x="57" y="32" width="6" height="8" rx="3"/><rect x="70" y="34" width="6" height="8" rx="3"/>`,
  jednani: `<ellipse cx="60" cy="56" rx="42" ry="14"/><ellipse ${S} cx="60" cy="56" rx="30" ry="8"/><circle cx="26" cy="30" r="6"/><circle cx="48" cy="24" r="6"/><circle cx="72" cy="24" r="6"/><circle cx="94" cy="30" r="6"/><path d="M16 48c0-7 4-10 10-10s10 3 10 10M38 43c0-7 4-11 10-11s10 4 10 11M62 43c0-7 4-11 10-11s10 4 10 11M84 48c0-7 4-10 10-10s10 3 10 10M34 70v12M86 70v12"/>`,
  hlasovani: `<path d="M20 50h80v32H20z"/><path ${S} d="M60 50h40v32H60z"/><path d="M44 50h32"/><path d="M48 14h30v36H48z" fill="var(--paper, #fff)" transform="rotate(8 63 32)"/><path d="M55 30l6 6 11-13" stroke-width="3" transform="rotate(8 63 32)"/><path d="M40 50h40" stroke-width="4"/>`,
  podcast: `<path d="M24 54V44a36 36 0 0 1 72 0v10"/><rect x="16" y="50" width="16" height="28" rx="6"/><rect ${S} x="88" y="50" width="16" height="28" rx="6"/><rect x="88" y="50" width="16" height="28" rx="6"/><path d="M48 50v14M56 42v30M64 48v18M72 54v6"/>`,
  zaznam: `<rect x="12" y="26" width="64" height="44" rx="4"/><rect ${S} x="18" y="32" width="52" height="32"/><path d="M76 42l32-14v40L76 54"/><path d="M38 40v16l14-8z" fill="var(--paper, #fff)"/><circle cx="24" cy="18" r="6"/><circle cx="46" cy="16" r="8"/>`,
  citat: `<path d="M14 66c12-5 18-14 18-28H14V14h28v24c0 20-9 32-28 36zM66 66c12-5 18-14 18-28H66V14h28v24c0 20-9 32-28 36z"/><path ${S} d="M14 14h28v24H14zM66 14h28v24H66z"/>`,
};

// Kterou kresbu dostane kategorie osoby a konkrétní instituce.
const KATEGORIE_KRESBA = { stat: 'ministerstvo', pojistovna: 'pojistovna', komora: 'komora', poskytovatele: 'poskytovatele', odborna_spolecnost: 'odborna-spolecnost', odbory: 'odbory', pacienti: 'pacienti', prumysl: 'prumysl', media: 'media' };
const INSTITUCE_KRESBA = [[/sněmovn/i, 'snemovna'], [/kontrolu léčiv/i, 'urad-leky'], [/informací a statistiky/i, 'statistika']];

/** Název kresby pro osobu (podle instituce, jinak podle kategorie). */
export function kresbaOsoby(o) {
  const inst = String(o?.instituce ?? '');
  return INSTITUCE_KRESBA.find(([re]) => re.test(inst))?.[1] ?? KATEGORIE_KRESBA[o?.kategorie] ?? 'ostatni';
}

/** Kresba podle názvu jako inline SVG; neznámý název = „ostatní“. */
export function kresba(nazev, cls = '') {
  return `<svg class="nv-kresba${cls ? ` ${cls}` : ''}" viewBox="0 0 120 90" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${KRESBY[nazev] ?? KRESBY.ostatni}</svg>`;
}

/** Vzory šrafury; vloží se do stránky jednou (kresby na ně odkazují). */
export function kresbyDefs() {
  return `<svg class="nv-kresby-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
    <pattern id="nv-srafa" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v4" stroke="currentColor" stroke-width="1.1"/></pattern>
    <pattern id="nv-srafa-husta" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><path d="M0 0v2.6" stroke="currentColor" stroke-width="1.1"/></pattern>
  </defs></svg>`;
}

/** Iniciály ze jména (bez titulů); prázdné jméno = prázdný řetězec. */
export function inicialy(jmeno) {
  const slova = String(jmeno ?? '').replace(/\b[\p{L}]{1,6}\.\s*/gu, '').trim().split(/\s+/).filter(Boolean);
  if (!slova.length) return '';
  return (slova[0][0] + (slova.length > 1 ? slova.at(-1)[0] : '')).toUpperCase();
}
