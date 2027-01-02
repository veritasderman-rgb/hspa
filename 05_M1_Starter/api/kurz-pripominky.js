// Vercel serverless function — připomínky kurzu.
//
//   GET  /api/kurz-pripominky?stop=<token>   stránka s tlačítkem „Vypnout připomínky“
//   POST /api/kurz-pripominky?stop=<token>   nastaví KURZ_STOP=true (i List-Unsubscribe One-Click)
//   GET  /api/kurz-pripominky                denní běh z Vercel Cronu (vercel.json)
//   GET  /api/kurz-pripominky?nanecisto=1    jen spočítá, nic neodešle ani nezapíše
//
// Vypnutí se dělá POSTem: poštovní servery odkazy v e-mailech předem otevírají
// a GET by připomínky vypnul za čtenáře.
//
// Denní běh projde seznam kurzu v Brevu a připomene se těm, kdo mají hotovo
// aspoň jeden modul, ale ne všechny, a kurz nikdy nedokončili, připomínky nevypnuli, nejsou na černé listině Breva a od
// poslední aktivity nebo připomínky uplynulo 7, 14, resp. 28 dní (nejvýš tři
// připomínky). Po odeslání se zvýší KURZ_PRIPOMINEK a nastaví KURZ_PRIPOMINKA,
// takže druhé spuštění téhož dne nic nepošle. Běh vyžaduje Authorization: Bearer <CRON_SECRET>
// (Vercel Cron ho posílá sám); bez nastavené proměnné CRON_SECRET se neprovede nic. Odpověď obsahuje jen počty, žádné adresy.
// KURZ_PRIPOMINKY=vypnuto zastaví rozesílání připomínek úplně (vypnutí jednotlivcem dál funguje).

import {
  konfigurace, nactiModuly, overToken, ocistiEmail, odkazStop, tokenStop, zpravaPripominka,
  vyberPripominky, kontaktySeznamu, zmenAtributy, odesliEmail, pripravBrevo, dnesPraha,
  otiskEmailu, stranka,
} from './_kurz.js';

export const STROP = 200;     // e-mailů na jeden běh
const SOUBEZNE = 6;           // kolik připomínek se posílá naráz

const html = (res, status, s) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex');
  return res.status(status).send(s);
};

async function vypnuti(req, res, cfg, fetchFn) {
  const t = String(req.query.stop);
  const p = overToken(t, cfg.secret);
  const email = p?.a === 'stop' ? ocistiEmail(p.e) : null;
  if (!email) return html(res, 400, stranka({ titulek: 'Odkaz neplatí', text: 'Odkaz je neúplný nebo poškozený. Zkopírujte ho prosím z e-mailu celý.' }));
  if (req.method === 'GET') {
    return html(res, 200, stranka({
      titulek: 'Vypnout připomínky',
      text: 'Stiskem tlačítka vypnete připomínky nedokončeného kurzu. Certifikát po dokončení kurzu vám i tak přijde, jen vás už nebudeme upomínat.',
      tlacitko: 'Vypnout připomínky',
      akce: odkazStop(t),
    }));
  }
  try {
    await zmenAtributy(email, { KURZ_STOP: true }, cfg, fetchFn);
    return html(res, 200, stranka({ titulek: 'Připomínky jsou vypnuté', text: 'Další připomínky kurzu už vám nepošleme. Smazání jména, e-mailu a postupu si můžete vyžádat e-mailem vydavateli.' }));
  } catch (err) {
    console.error('kurz-pripominky: vypnutí selhalo', otiskEmailu(email), err?.message);
    return html(res, 502, stranka({ titulek: 'Teď to nejde', text: 'Připomínky se nepodařilo vypnout. Zkuste to prosím za chvíli znovu.' }));
  }
}

export default async function handler(req, res, { fetchFn = fetch, ted = new Date() } = {}) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, message: 'Method Not Allowed' });
  }
  const cfg = konfigurace();
  const q = req.query ?? {};
  if (q.stop !== undefined) {
    if (!cfg.apiKey || !cfg.secret) return html(res, 503, stranka({ titulek: 'Teď to nejde', text: 'Chybí konfigurace serveru. Zkuste to prosím později.' }));
    return vypnuti(req, res, cfg, fetchFn);
  }

  // Denní běh.
  if (req.method !== 'GET') return res.status(405).json({ ok: false });
  const cron = String(process.env.CRON_SECRET ?? '');
  if (cron.length < 16 || req.headers?.authorization !== `Bearer ${cron}`) return res.status(401).json({ ok: false });
  // Vypínač bez nasazení: KURZ_PRIPOMINKY=vypnuto ve Vercelu.
  if (String(process.env.KURZ_PRIPOMINKY ?? '').trim().toLowerCase() === 'vypnuto') return res.status(200).json({ ok: true, vypnuto: true, odeslano: 0 });
  if (!cfg.apiKey || !cfg.secret) return res.status(503).json({ ok: false, error: 'neni-nakonfigurovano' });
  const nanecisto = String(q.nanecisto ?? '') === '1';
  const dnes = dnesPraha(ted);
  const moduly = nactiModuly();

  try {
    const listId = cfg.listId || await pripravBrevo(cfg, fetchFn);
    if (!listId) return res.status(503).json({ ok: false, error: 'chybi-seznam' });
    const kontakty = await kontaktySeznamu(listId, cfg, fetchFn);
    const kandidati = vyberPripominky(kontakty, dnes, moduly);
    const davka = kandidati.slice(0, STROP);
    const souhrn = { ok: true, den: dnes, kontaktu: kontakty.length, kandidatu: kandidati.length, preskoceno: kontakty.length - kandidati.length, odlozeno: kandidati.length - davka.length };
    if (nanecisto) return res.status(200).json({ ...souhrn, nanecisto: true, odeslano: 0 });

    let odeslano = 0;
    let selhalo = 0;
    for (let i = 0; i < davka.length; i += SOUBEZNE) {
      await Promise.all(davka.slice(i, i + SOUBEZNE).map(async k => {
        const otisk = otiskEmailu(k.email);
        try {
          const z = zpravaPripominka({ stav: k.stav, stopUrl: odkazStop(tokenStop(k.email, cfg.secret)) });
          const r = await odesliEmail({ to: k.email, ...z }, cfg, fetchFn);
          if (!r.ok) { selhalo++; console.error('kurz-pripominky: e-mail se neodeslal', otisk, r.status); return; }
          odeslano++;
          // Zápis až po odeslání: když selže, připomínka může zítra přijít znovu (raději než vůbec).
          await zmenAtributy(k.email, { KURZ_PRIPOMINEK: k.poradi, KURZ_PRIPOMINKA: dnes }, cfg, fetchFn);
        } catch (err) {
          selhalo++;
          console.error('kurz-pripominky: připomínka selhala', otisk, err?.message);
        }
      }));
    }
    return res.status(200).json({ ...souhrn, ok: selhalo === 0, odeslano, selhalo });
  } catch (err) {
    console.error('kurz-pripominky: běh selhal', err?.message);
    return res.status(500).json({ ok: false });
  }
}
