// Rate limit pro serverless funkce: posuvné okno v paměti instance.
//
// Stejný mechanismus, jaký mají api/dotaznik.js a api/hlasy-odber.js:
// klíčem je SHA-256 otisk IP se solí, která vznikne při startu instance
// a nikam se neukládá. IP adresa sama se nikde nedrží ani neloguje, po
// vypršení okna záznam zmizí. Nepotřebuje databázi, takže funkce, která
// ho používá, běží i bez DATABASE_URL.
//
// Limit platí jen v rámci jedné běžící instance (Vercel jich může mít víc
// a po nečinnosti je uspí). Na roboty, kteří z jedné adresy posílají
// desítky požadavků za sebou, to stačí; distribuovaný útok nezastaví.

import { createHash, randomBytes } from 'node:crypto';

/** Adresa klienta z hlaviček Vercelu (první položka x-forwarded-for). */
export function clientIp(req) {
  const fwd = String(req?.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim();
  return fwd || String(req?.headers?.['x-real-ip'] ?? '').trim()
    || String(req?.socket?.remoteAddress ?? '') || 'unknown';
}

/**
 * @param {{max?: number, windowMs?: number, maxKeys?: number}} opts
 * @returns {{ check: (req: object, now?: number) => {ok: boolean, retryAfterSec?: number}, reset: () => void }}
 */
export function createRateLimiter({ max = 5, windowMs = 10 * 60 * 1000, maxKeys = 5000 } = {}) {
  const salt = randomBytes(16).toString('hex');
  const hits = new Map();   // otisk IP → [časy požadavků]

  function check(req, now = Date.now()) {
    const key = createHash('sha256').update(salt + clientIp(req)).digest('hex');
    const h = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (h.length >= max) {
      hits.set(key, h);
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((h[0] + windowMs - now) / 1000)) };
    }
    h.push(now);
    hits.set(key, h);
    if (hits.size > maxKeys) {
      for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
      if (hits.size > maxKeys) hits.clear();
    }
    return { ok: true };
  }

  return { check, reset: () => hits.clear() };
}
