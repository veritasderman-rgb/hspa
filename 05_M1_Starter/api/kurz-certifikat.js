// Vercel serverless function — certifikát kurzu jako PDF.
//
//   GET /api/kurz-certifikat?t=<token>
//
// Token podepisuje server (api/kurz-postup.js) a nese všechno, co certifikát
// potřebuje: e-mail, jméno, hotové moduly, datum a druh. Funkce nic nečte
// ani nezapisuje, na síť nesahá: odkaz tak platí napořád a funguje, i když
// Brevo nejede. Pozměněný token neprojde podpisem (HMAC, api/_kurz.js).

import { konfigurace, nactiModuly, certifikatZTokenu, stranka } from './_kurz.js';
import { certifikatPdf } from './_kurz-certifikat.js';

/** ASCII kus názvu souboru ze jména („Žofie Šťastná“ → „zofie-stastna“). */
export function slugJmena(jmeno) {
  return String(jmeno).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'ucastnik';
}

const html = (res, status, s) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex');
  return res.status(status).send(s);
};

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ ok: false, message: 'Method Not Allowed' });
  }
  const cfg = konfigurace();
  if (!cfg.secret) {
    res.setHeader('Cache-Control', 'no-store');
    return html(res, 503, stranka({ titulek: 'Certifikát teď nejde vystavit', text: 'Chybí konfigurace serveru. Zkuste to prosím později.' }));
  }
  const data = certifikatZTokenu(req.query?.t, cfg.secret, nactiModuly());
  if (!data) {
    res.setHeader('Cache-Control', 'no-store');
    return html(res, 400, stranka({ titulek: 'Odkaz na certifikát neplatí', text: 'Odkaz je neúplný nebo poškozený. Zkopírujte ho prosím z e-mailu celý, nebo si certifikát nechte poslat znovu po složení kvízu.' }));
  }
  try {
    const pdf = await certifikatPdf(data);
    const cislo = data.druh === 'kurz' ? 'kurz' : `modul-${nactiModuly().find(m => m.id === data.modul)?.cislo}`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="certifikat-${cislo}-${slugJmena(data.jmeno)}.pdf"`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.setHeader('Content-Length', String(pdf.length));
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).send(Buffer.from(pdf));
  } catch (err) {
    console.error('kurz-certifikat: PDF se nepovedlo', err?.message);
    res.setHeader('Cache-Control', 'no-store');
    return html(res, 500, stranka({ titulek: 'Certifikát se nepovedlo vyrobit', text: 'Zkuste to prosím za chvíli znovu.' }));
  }
}
