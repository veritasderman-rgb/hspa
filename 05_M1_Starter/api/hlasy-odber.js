// Vercel serverless function — odběr tagu ze „Zdravotnictví dnes“ e-mailem.
//
//   POST /api/hlasy-odber            { email, tag }  žádost; pošle potvrzovací e-mail
//   GET  /api/hlasy-odber?potvrdit=T                 stránka s tlačítkem „Potvrdit“
//   POST /api/hlasy-odber?potvrdit=T                 potvrdí odběr
//   GET  /api/hlasy-odber?odhlasit=T                 stránka s tlačítkem „Odhlásit“
//   POST /api/hlasy-odber?odhlasit=T                 smaže řádek (i List-Unsubscribe One-Click)
//
// Potvrzení a odhlášení se dělá POSTem: poštovní servery odkazy v e-mailech
// předem otevírají a GET by za čtenáře potvrdil nebo odhlásil.
//
// Konfigurace (Vercel → Environment Variables), bez kterékoli vrací 503:
//   DATABASE_URL         Neon (stejný projekt jako dotazníky), migrace 0003
//   RESEND_API_KEY       klíč Resendu s právem odesílat
//   HLASY_ODBER_FROM     odesílatel z domény ověřené v Resendu, např. „Zdravotnictví dnes <noviny@example.cz>“
//   HLASY_ODBER_SECRET   náhodný řetězec (≥ 16 znaků) pro podpis odkazů
//
// Soukromí: ukládá se e-mail a sledovaný tag, nic dalšího (api/migrations/0003).
// IP adresa se neukládá; rate limit drží v paměti jen její solený otisk.
// Odpověď na žádost je vždy stejná, ať adresa odběr má nebo ne.

import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { getSql } from './_db.js';
import { EMAIL_RE, MAX_ODBERU, POTVRZENI_PO_MIN, konfigurace, token, idZTokenu, zpravaPotvrzeni, odesli, stranka, strankaTagu, odkaz } from './_hlasy-odber.js';

export const RATE_MAX = 5;
export const RATE_WINDOW_MS = 10 * 60 * 1000;
const SALT = randomBytes(16).toString('hex');
const hits = new Map();
let tagyCache = null;

export function __resetForTests() { hits.clear(); tagyCache = null; }

function povoleno(req, now = Date.now()) {
  const ip = String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim() || String(req.headers?.['x-real-ip'] ?? '') || 'unknown';
  const k = createHash('sha256').update(SALT + ip).digest('hex');
  const h = (hits.get(k) ?? []).filter(t => now - t < RATE_WINDOW_MS);
  if (h.length >= RATE_MAX) { hits.set(k, h); return false; }
  h.push(now); hits.set(k, h);
  if (hits.size > 5000) hits.clear();
  return true;
}

/** Tagy, které jde odebírat: všechny kromě úřední rutiny. */
export function tagy() {
  if (!tagyCache) {
    const data = JSON.parse(readFileSync(new URL('../data/hlasy-tagy.json', import.meta.url), 'utf8'));
    tagyCache = new Map(data.tagy.filter(t => t.druh !== 'rutina').map(t => [t.id, t]));
  }
  return tagyCache;
}

function telo(req) {
  let b = req.body;
  if (Buffer.isBuffer(b)) b = b.toString('utf8');
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { return {}; } }
  return b && typeof b === 'object' ? b : {};
}

const html = (res, status, s) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.status(status).send(s); };
const json = (res, status, o) => res.status(status).json(o);
const PRIJATO = { ok: true, message: 'Pokud adresa odběr ještě nemá, poslali jsme na ni potvrzovací e-mail. Odběr začne až po potvrzení.' };

export default async function handler(req, res, { fetchFn = fetch } = {}) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return json(res, 405, { ok: false, message: 'Method Not Allowed' });
  }
  const cfg = konfigurace();
  if (cfg.chybi.length) return json(res, 503, { ok: false, error: 'odber-neni-nakonfigurovan', message: 'Odběr e-mailem zatím není zapnutý. Použijte prosím RSS.' });
  const q = req.query ?? {};
  const akce = q.potvrdit ? 'potvrdit' : q.odhlasit ? 'odhlasit' : null;

  if (akce) {
    const t = String(q[akce]);
    const id = idZTokenu(t, cfg.secret);
    if (!id) return html(res, 400, stranka({ titulek: 'Odkaz neplatí', text: 'Odkaz je neúplný nebo poškozený. Zkuste ho z e-mailu zkopírovat celý.' }));
    if (req.method === 'GET') {
      return html(res, 200, akce === 'potvrdit'
        ? stranka({ titulek: 'Potvrdit odběr', text: 'Stiskem tlačítka potvrdíte, že chcete dostávat nové titulky k vybranému tagu.', tlacitko: 'Potvrdit odběr', akce: odkaz('potvrdit', t) })
        : stranka({ titulek: 'Odhlásit odběr', text: 'Stiskem tlačítka odběr zrušíte a vaši adresu u tohoto tagu smažeme.', tlacitko: 'Odhlásit', akce: odkaz('odhlasit', t) }));
    }
    const db = await getSql();
    if (!db.sql) return html(res, 503, stranka({ titulek: 'Teď to nejde', text: 'Databáze není dostupná. Zkuste to prosím později.' }));
    try {
      if (akce === 'odhlasit') {
        await db.sql`delete from hlasy_odber where id = ${id}::uuid`;
        return html(res, 200, stranka({ titulek: 'Odhlášeno', text: 'Odběr je zrušený a adresa u tohoto tagu smazaná.' }));
      }
      const rows = await db.sql`
        update hlasy_odber set potvrzeno_at = coalesce(potvrzeno_at, now()), posledni_den = coalesce(posledni_den, current_date)
         where id = ${id}::uuid returning tag`;
      if (!rows?.length) return html(res, 404, stranka({ titulek: 'Odběr nenalezen', text: 'Žádost už vypršela nebo byla zrušena. Přihlaste se prosím znovu na stránce tagu.' }));
      return html(res, 200, stranka({ titulek: 'Odběr potvrzen', text: 'Nové titulky a vystoupení k tagu vám budeme posílat nejvýš jednou denně. V každém e-mailu je odkaz na odhlášení.', zpet: strankaTagu(rows[0].tag) }));
    } catch (err) {
      console.error('hlasy-odber: akce selhala', akce, err?.message);
      return html(res, 500, stranka({ titulek: 'Teď to nejde', text: 'Něco se pokazilo. Zkuste to prosím později.' }));
    }
  }

  if (req.method !== 'POST') return json(res, 400, { ok: false, message: 'Chybí parametr.' });
  if (!povoleno(req)) return json(res, 429, { ok: false, message: 'Příliš mnoho žádostí. Zkuste to prosím později.' });
  const b = telo(req);
  if (b.web) return json(res, 200, PRIJATO);   // past na roboty: skryté pole, které člověk nevyplní
  const email = String(b.email ?? '').trim().toLowerCase();
  const tag = tagy().get(String(b.tag ?? ''));
  if (!EMAIL_RE.test(email) || email.length > 254) return json(res, 400, { ok: false, message: 'Zadejte prosím platnou e-mailovou adresu.' });
  if (!tag) return json(res, 404, { ok: false, message: 'Takový tag odebírat nejde.' });

  const db = await getSql();
  if (!db.sql) return json(res, 503, { ok: false, message: 'Odběr e-mailem teď není dostupný. Použijte prosím RSS.' });
  try {
    const [{ n }] = await db.sql`select count(*)::int as n from hlasy_odber where email = ${email}`;
    if (n >= MAX_ODBERU) return json(res, 200, PRIJATO);
    // Nový řádek, nebo nepotvrzený starší než POTVRZENI_PO_MIN: jen tehdy jde e-mail ven.
    const rows = await db.sql`
      insert into hlasy_odber (email, tag) values (${email}, ${tag.id})
      on conflict (email, tag) do update set vytvoreno_at = now()
        where hlasy_odber.potvrzeno_at is null
          and hlasy_odber.vytvoreno_at < now() - make_interval(mins => ${POTVRZENI_PO_MIN})
      returning id`;
    if (rows?.length) {
      const z = zpravaPotvrzeni({ nazev: tag.nazev, t: token(rows[0].id, cfg.secret) });
      const r = await odesli([{ to: email, ...z }], cfg, fetchFn);
      if (!r.ok) console.error('hlasy-odber: potvrzovací e-mail se neodeslal', r.status);
    }
    return json(res, 200, PRIJATO);
  } catch (err) {
    console.error('hlasy-odber: žádost selhala', err?.message);
    return json(res, 500, { ok: false, message: 'Žádost se teď nepodařilo uložit. Zkuste to prosím později.' });
  }
}
