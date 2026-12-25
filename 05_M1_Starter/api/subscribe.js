// Vercel serverless function — přihlášení k newsletteru přes Brevo.
//
// Proč existuje: web je statický a Brevo API klíč nesmí být v klientském
// kódu. Formuláře (patička, popup, newsletter.html; sdílená logika
// src/newsletter-signup.js) POSTují { email, source, consent, web } sem
// a tahle funkce kontakt založí/aktualizuje v Brevu.
//
// Ochrana před roboty a zneužitím (pořadí kontrol v handleru):
//   1. rate limit: nejvýš RATE_MAX požadavků z jedné IP za RATE_WINDOW_MS.
//      Stejný mechanismus jako api/dotaznik.js a api/hlasy-odber.js
//      (api/_rate-limit.js): v paměti instance, jen solený otisk IP,
//      DATABÁZI NEPOTŘEBUJE. Newsletter tak funguje i bez DATABASE_URL /
//      Neonu, stejně jako dnes; žádná migrace ani nová env proměnná.
//   2. past na roboty: skryté pole `web`, které člověk nevidí a nevyplní.
//      Když přijde vyplněné, vrátíme stejnou odpověď jako při úspěchu,
//      ale do Breva nic nejde (robot nepozná, že neprošel).
//   3. souhlas: `consent: true` musí přijít i na server; checkbox v prohlížeči
//      jde obejít přímým POSTem. Bez souhlasu 400 { error: 'chybi-souhlas' }.
//
// Konfigurace (Vercel → Settings → Environment Variables):
//   BREVO_API_KEY          povinné — API klíč z Brevo (Settings → SMTP & API → API Keys)
//   BREVO_LIST_ID          volitelné — ID cílového listu (default 2 = hlavní list účtu SkoreZdravko)
//   BREVO_DOI_TEMPLATE_ID  volitelné — když je nastavené, použije se double opt-in
//                          (Brevo šablona potvrzovacího e-mailu) místo přímého zápisu
//   BREVO_DOI_REDIRECT     volitelné — kam Brevo přesměruje po potvrzení DOI
//                          (default https://www.skorezdravotnictvi.cz/?nl=potvrzeno)
//
// Bez BREVO_API_KEY vrací 503, aby formulář ukázal srozumitelnou chybu
// místo tichého zahození adresy.

import { createRateLimiter } from './_rate-limit.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const RATE_MAX = 5;
export const RATE_WINDOW_MS = 10 * 60 * 1000;
const limiter = createRateLimiter({ max: RATE_MAX, windowMs: RATE_WINDOW_MS });

export function __resetForTests() { limiter.reset(); }

/** Souhlas z formuláře: checkbox posílá klient jako true (bereme i 'true'/'on'/'1'). */
export function maSouhlas(v) {
  return v === true || v === 1 || ['true', 'on', '1'].includes(String(v ?? '').trim().toLowerCase());
}

function parseBody(req) {
  let b = req.body;
  if (Buffer.isBuffer(b)) b = b.toString('utf8');
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { return {}; } }
  return b && typeof b === 'object' && !Array.isArray(b) ? b : {};
}

/**
 * Vytáhne surový Brevo klíč (xkeysib-…) z hodnoty env proměnné.
 * MCP konektory a integrace klíč občas ukládají zabalený — jako JSON
 * {"api_key":"xkeysib-…"} nebo tentýž JSON v base64. Bereme všechny tři
 * formáty, aby špatně vložená hodnota nepůsobila tiché 401 od Breva.
 */
export function normalizeApiKey(raw) {
  let v = String(raw || '').trim();
  for (let i = 0; i < 2 && v && !v.startsWith('xkeysib-'); i++) {
    if (v.startsWith('{')) {
      try { v = String(JSON.parse(v).api_key || '').trim(); continue; } catch { return ''; }
    }
    // GNU base64 láme výstup po 76 znacích — vložené newliny/mezery
    // odstraníme dřív, než hodnotu prohlásíme za ne-base64.
    const compact = v.replace(/\s+/g, '');
    if (/^[A-Za-z0-9+/=]+$/.test(compact)) {
      try { v = Buffer.from(compact, 'base64').toString('utf8').trim(); continue; } catch { return ''; }
    }
    break;
  }
  return v;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, message: 'Method Not Allowed' });
  }

  const apiKey = normalizeApiKey(process.env.BREVO_API_KEY);
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      message: 'Přihlašování je dočasně nedostupné (chybí konfigurace).',
    });
  }

  const rate = limiter.check(req);
  if (!rate.ok) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    return res.status(429).json({
      ok: false,
      error: 'prilis-mnoho-pozadavku',
      message: 'Příliš mnoho pokusů o přihlášení. Zkuste to prosím za pár minut.',
    });
  }

  const body = parseBody(req);
  const doiTemplateId = Number(process.env.BREVO_DOI_TEMPLATE_ID || 0);

  // Past na roboty: odpověď je k nerozeznání od úspěchu, Brevo se nevolá.
  if (String(body.web ?? '').trim()) {
    return res.status(200).json({ ok: true, doi: doiTemplateId > 0 });
  }

  const email = String(body.email ?? '').trim().toLowerCase();
  // Zdroj = název formuláře, případně s utm_source kampaně ('footer:facebook').
  // Povolené jen krátké bezpečné znaky, ať do Brevo atributu nejde nic jiného.
  const source = String(body.source ?? 'web')
    .toLowerCase().replace(/[^a-z0-9:_-]+/g, '').slice(0, 32) || 'web';
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return res.status(400).json({ ok: false, error: 'neplatny-email', message: 'Zadejte prosím platnou e-mailovou adresu.' });
  }
  if (!maSouhlas(body.consent)) {
    return res.status(400).json({
      ok: false,
      error: 'chybi-souhlas',
      message: 'Pro přihlášení potřebujeme váš souhlas se zasíláním novinek a se zpracováním e-mailu.',
    });
  }

  const listId = Number(process.env.BREVO_LIST_ID || 2);
  const headers = {
    'accept': 'application/json',
    'content-type': 'application/json',
    'api-key': apiKey,
  };
  // NEWSLETTER_SOURCE je textový atribut — v Brevu ho stačí jednou založit
  // (Contacts → Settings → Contact attributes), jinak ho Brevo tiše ignoruje.
  // NEWSLETTER_SOURCE v účtu založený není (ověřeno 26. 12. 2026), proto jde zdroj i do
  // existujícího textového atributu SOURCE; předpona odlišuje přihlášky z tohoto webu.
  const attributes = { NEWSLETTER_SOURCE: source, SOURCE: `hspa:${source}` };

  try {
    let brevoRes;
    if (doiTemplateId > 0) {
      // Double opt-in: Brevo pošle potvrzovací e-mail, do listu kontakt
      // zapíše až po kliknutí. Vyžaduje DOI šablonu vytvořenou v Brevu.
      brevoRes = await fetch('https://api.brevo.com/v3/contacts/doubleOptinConfirmation', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email,
          attributes,
          includeListIds: [listId],
          templateId: doiTemplateId,
          redirectionUrl: process.env.BREVO_DOI_REDIRECT
            || 'https://www.skorezdravotnictvi.cz/?nl=potvrzeno',
        }),
      });
    } else {
      // Single opt-in: kontakt jde do listu rovnou. Souhlas sbírá checkbox
      // ve formuláři; updateEnabled=true dělá z opakovaného přihlášení no-op.
      brevoRes = await fetch('https://api.brevo.com/v3/contacts', {
        method: 'POST',
        headers,
        body: JSON.stringify({ email, attributes, listIds: [listId], updateEnabled: true }),
      });
    }

    // 201 created / 204 updated / 200 DOI accepted → hotovo.
    if (brevoRes.ok) {
      return res.status(200).json({ ok: true, doi: doiTemplateId > 0 });
    }

    // Duplicitní kontakt hlásíme jako úspěch — z pohledu uživatele je přihlášen.
    let detail = null;
    try { detail = await brevoRes.json(); } catch { /* prázdné tělo */ }
    if (detail?.code === 'duplicate_parameter') {
      return res.status(200).json({ ok: true, doi: false });
    }

    console.error('brevo subscribe failed', brevoRes.status, detail?.code, detail?.message);
    return res.status(502).json({
      ok: false,
      message: 'Přihlášení se teď nepovedlo. Zkuste to prosím za chvíli znovu.',
    });
  } catch (err) {
    console.error('brevo subscribe error', err?.message);
    return res.status(502).json({
      ok: false,
      message: 'Přihlášení se teď nepovedlo. Zkuste to prosím za chvíli znovu.',
    });
  }
}
