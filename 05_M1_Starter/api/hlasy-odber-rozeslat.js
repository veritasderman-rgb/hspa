// Vercel serverless function — denní rozesílka odběrů tagů (Vercel Cron, vercel.json).
//
// Volá ji jen cron: vyžaduje hlavičku Authorization: Bearer <CRON_SECRET>,
// kterou Vercel přidává sám, když je proměnná CRON_SECRET nastavená.
//
// Postup:
//   1. smaže žádosti nepotvrzené déle než 7 dní
//   2. zapíše do hlasy_odber_videno položky všech tagů, které v datech vidí poprvé
//      (úplně první běh jen zapíše a nic nepošle)
//   3. každému potvrzenému odběru pošle položky jeho tagu, které rozesílka poprvé
//      viděla po jeho poslední rozesílce (nezáleží na datu titulku)
//   4. posune posledni_den u odběrů, které prošly
//
// Obsah e-mailu je mechanický výpis titulků a odkazů; žádný text nepíše model.
// ?nanecisto=1 nic neodešle a nic nezapíše, jen vrátí počty.

import { readFileSync } from 'node:fs';
import { getSql } from './_db.js';
import { nastavSlovnik, tagyProjevu, kratkyBod } from '../src/hlasy.js';
import { feedPolozky } from '../src/hlasy-feed.js';
import { konfigurace, token, otisk, zpravaNovinky, odesli, NEPOTVRZENE_DNI } from './_hlasy-odber.js';

export const DAVKA = 50;
const cti = jmeno => JSON.parse(readFileSync(new URL(`../data/${jmeno}`, import.meta.url), 'utf8'));

/** Položky každého tagu z commitovaných dat (stejný výběr jako RSS kanál). */
export function polozkyTagu(tagIds, today) {
  const tagy = cti('hlasy-tagy.json');
  nastavSlovnik(tagy);
  const hlasy = cti('hlasy.json');
  const spol = {
    titulky: cti('hlasy-debaty.json').polozky, projevy: cti('hlasy-projevy.json').projevy ?? [],
    osobyById: new Map(hlasy.osoby.map(o => [o.id, o])), zdrojeById: new Map(hlasy.zdroje.map(z => [z.id, z])),
    tagyProjevu, kratkyBod, today,
  };
  const nazvy = new Map(tagy.tagy.map(t => [t.id, t.nazev]));
  return new Map((tagIds ?? tagy.tagy.filter(t => t.druh !== 'rutina').map(t => t.id)).filter(id => nazvy.has(id)).map(id => [id, { nazev: nazvy.get(id), polozky: feedPolozky({ tag: id }, { ...spol, nazevTagu: t => nazvy.get(t) ?? t }) }]));
}

export default async function handler(req, res, { fetchFn = fetch, nacti = polozkyTagu } = {}) {
  res.setHeader('Cache-Control', 'no-store');
  const cron = String(process.env.CRON_SECRET ?? '');
  if (cron.length < 16 || req.headers?.authorization !== `Bearer ${cron}`) return res.status(401).json({ ok: false });
  const cfg = konfigurace();
  if (cfg.chybi.length) return res.status(503).json({ ok: false, error: 'odber-neni-nakonfigurovan', chybi: cfg.chybi });
  const db = await getSql();
  if (!db.sql) return res.status(503).json({ ok: false, error: db.error });
  const sql = db.sql;
  const nanecisto = String(req.query?.nanecisto ?? '') === '1';
  const today = new Date().toISOString().slice(0, 10);

  try {
    if (!nanecisto) await sql`delete from hlasy_odber where potvrzeno_at is null and vytvoreno_at < now() - make_interval(days => ${NEPOTVRZENE_DNI})`;
    const odbery = await sql`select id, email, tag, posledni_den::text as posledni_den from hlasy_odber where potvrzeno_at is not null order by tag, id`;
    // Všechny tagy, ne jen odebírané: jinak by první odběratel tagu dostal celý jeho archiv jako „nový“.
    const podleTagu = nacti(null, today);
    const [{ n: videnoPred }] = await sql`select count(*)::int as n from hlasy_odber_videno`;
    const otisky = new Map();
    for (const { polozky } of podleTagu.values()) for (const p of polozky) otisky.set(otisk(p.guid), null);
    const klice = [...otisky.keys()];
    if (klice.length) {
      if (!nanecisto) await sql`insert into hlasy_odber_videno (otisk) select unnest(${klice}::text[]) on conflict do nothing`;
      for (const r of await sql`select otisk, prvne::text as prvne from hlasy_odber_videno where otisk = any(${klice}::text[])`) otisky.set(r.otisk, r.prvne);
    }
    // Nanečisto se nic nezapsalo: co v tabulce není, by bylo dnes viděno poprvé.
    const prvne = p => otisky.get(otisk(p.guid)) ?? today;

    const zpravy = [];
    for (const o of odbery) {
      const t = podleTagu.get(o.tag);
      if (!t) continue;
      const nove = t.polozky.filter(p => prvne(p) > (o.posledni_den ?? today));
      if (nove.length) zpravy.push({ id: o.id, to: o.email, ...zpravaNovinky({ tagId: o.tag, nazev: t.nazev, polozky: nove, t: token(o.id, cfg.secret) }) });
    }
    // Úplně první běh jen zapíše, co v datech je; jinak by šel ven celý archiv.
    if (videnoPred === 0) zpravy.length = 0;
    if (nanecisto) return res.status(200).json({ ok: true, nanecisto: true, odberu: odbery.length, zprav: zpravy.length });

    let odeslano = 0;
    const selhalo = new Set();
    for (let i = 0; i < zpravy.length; i += DAVKA) {
      const davka = zpravy.slice(i, i + DAVKA);
      const r = await odesli(davka, cfg, fetchFn);
      if (r.ok) odeslano += davka.length;
      else { console.error('hlasy-odber-rozeslat: dávka selhala', r.status); for (const z of davka) selhalo.add(z.id); }
    }
    // Komu se nepodařilo odeslat, tomu se den neposune a zítra dostane totéž.
    const hotovo = odbery.map(o => o.id).filter(id => !selhalo.has(id));
    if (hotovo.length) await sql`update hlasy_odber set posledni_den = ${today}::date where id = any(${hotovo}::uuid[])`;
    return res.status(200).json({ ok: selhalo.size === 0, odberu: odbery.length, odeslano, selhalo: selhalo.size });
  } catch (err) {
    console.error('hlasy-odber-rozeslat: běh selhal', err?.message);
    return res.status(500).json({ ok: false });
  }
}
