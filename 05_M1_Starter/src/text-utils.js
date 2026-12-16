// Sdílené čisté helpery pro hledání a práci s URL hashem (bez DOM závislostí).

const MARKS = /[\u0300-\u036f]/g;

/** Normalizace pro hledání: bez diakritiky, lowercase. */
export function normText(s) {
  return String(s ?? '').normalize('NFD').replace(MARKS, '').toLowerCase();
}

/**
 * Normalizuje text a vrátí mapu normalizovaný index → index v původním textu
 * (po znacích UTF-16), aby šlo shodu nalezenou v normalizovaném textu
 * převést zpět na rozsah v původním.
 * @returns {{ norm: string, map: number[] }}
 */
export function normWithMap(text) {
  const src = String(text ?? '');
  let norm = '';
  const map = [];
  let i = 0;
  while (i < src.length) {
    const cp = src.codePointAt(i);
    const ch = String.fromCodePoint(cp);
    const n = ch.normalize('NFD').replace(MARKS, '').toLowerCase();
    for (let k = 0; k < n.length; k++) map.push(i);
    norm += n;
    i += ch.length;
  }
  return { norm, map };
}

/** decodeURIComponent, který nikdy nevyhodí (např. `%` nebo `%E0%A4%A`); při chybě vrátí vstup. */
export function safeDecode(s) {
  try {
    return decodeURIComponent(String(s ?? ''));
  } catch {
    return String(s ?? '');
  }
}

/** Dekódovaný obsah hashe bez úvodního `#` (bezpečně). */
export function safeHashId(hash) {
  return safeDecode(String(hash ?? '').replace(/^#/, ''));
}
