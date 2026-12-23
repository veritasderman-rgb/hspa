// Sdílená logika odběru tagu e-mailem (api/hlasy-odber.js, api/hlasy-odber-rozeslat.js).
// Čisté funkce bez sítě a bez databáze, aby šly testovat.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const WEB = 'https://www.skorezdravotnictvi.cz';
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MAX_ODBERU = 20;          // tagů na jednu adresu
export const MAX_POLOZEK = 15;         // položek v jednom e-mailu
export const POTVRZENI_PO_MIN = 60;    // nejdřív za tolik minut pošleme potvrzovací e-mail znovu
export const NEPOTVRZENE_DNI = 7;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Konfigurace z prostředí; `chybi` vyjmenuje, co brání provozu. */
export function konfigurace(env = process.env) {
  const k = { secret: String(env.HLASY_ODBER_SECRET ?? '').trim(), resend: String(env.RESEND_API_KEY ?? '').trim(), from: String(env.HLASY_ODBER_FROM ?? '').trim() };
  k.chybi = [['HLASY_ODBER_SECRET', k.secret.length >= 16], ['RESEND_API_KEY', k.resend], ['HLASY_ODBER_FROM', EMAIL_RE.test(k.from.replace(/^.*<|>.*$/g, ''))]].filter(([, ok]) => !ok).map(([n]) => n);
  return k;
}

/** Odkaz v e-mailu: `<id>.<hmac>`. Nic se neukládá, platnost se ověří výpočtem. */
export function token(id, secret) {
  return `${id}.${createHmac('sha256', secret).update(String(id)).digest('hex').slice(0, 32)}`;
}

/** Vrátí id řádku, nebo null, když token nesedí. */
export function idZTokenu(t, secret) {
  const [id, podpis] = String(t ?? '').split('.');
  if (!UUID_RE.test(id ?? '') || !/^[0-9a-f]{32}$/.test(podpis ?? '')) return null;
  const ocekavany = token(id, secret).split('.')[1];
  return timingSafeEqual(Buffer.from(podpis), Buffer.from(ocekavany)) ? id : null;
}

export const otisk = url => createHash('sha256').update(String(url)).digest('hex');
export const odkaz = (akce, t) => `${WEB}/api/hlasy-odber?${akce}=${encodeURIComponent(t)}`;
export const strankaTagu = id => `${WEB}/hlasy-tema?tag=${encodeURIComponent(id)}`;

const PATA_TEXT = 'Zprávu sestavil automat z přehledu Zdravotnictví dnes (HSPA Monitor, skorezdravotnictvi.cz). Titulky patří původním zdrojům.';

/** Potvrzovací e-mail (dvojí souhlas). */
export function zpravaPotvrzeni({ nazev, t }) {
  const url = odkaz('potvrdit', t);
  return {
    subject: `Potvrďte odběr: ${nazev}`,
    text: `Někdo zadal tuto adresu k odběru tagu „${nazev}“ v přehledu Zdravotnictví dnes.\n\nPotvrzení: ${url}\n\nPokud jste to nebyli vy, nedělejte nic. Bez potvrzení nic posílat nebudeme a adresu do 7 dnů smažeme.\n\n${PATA_TEXT}`,
    html: `<p>Někdo zadal tuto adresu k odběru tagu <strong>${esc(nazev)}</strong> v přehledu Zdravotnictví dnes.</p><p><a href="${esc(url)}">Potvrdit odběr</a></p><p>Pokud jste to nebyli vy, nedělejte nic. Bez potvrzení nic posílat nebudeme a adresu do 7 dnů smažeme.</p><p style="color:#666;font-size:13px">${esc(PATA_TEXT)}</p>`,
  };
}

/** E-mail s novými položkami jednoho tagu. `polozky` = výstup feedPolozky (src/hlasy-feed.js). */
export function zpravaNovinky({ tagId, nazev, polozky, t }) {
  const n = polozky.length;
  const ukazat = polozky.slice(0, MAX_POLOZEK);
  const zbytek = n - ukazat.length;
  const odhlasit = odkaz('odhlasit', t);
  const stranka = strankaTagu(tagId);
  const kolik = n === 1 ? '1 nová položka' : n < 5 ? `${n} nové položky` : `${n} nových položek`;
  const radekText = p => `${p.kdy}  ${p.titulek}${p.zdroj ? ` (${p.zdroj})` : ''}\n${p.url}`;
  const radekHtml = p => `<li style="margin:0 0 12px"><a href="${esc(p.url)}">${esc(p.titulek)}</a><br><span style="color:#666;font-size:13px">${esc(p.kdy)}${p.zdroj ? ` · ${esc(p.zdroj)}` : ''}</span></li>`;
  return {
    subject: `${nazev}: ${kolik}`,
    headers: { 'List-Unsubscribe': `<${odhlasit}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    text: `${nazev}: ${kolik}\n\n${ukazat.map(radekText).join('\n\n')}${zbytek > 0 ? `\n\nA dalších ${zbytek}: ${stranka}` : ''}\n\nVše k tagu: ${stranka}\nOdhlásit tento odběr: ${odhlasit}\n\n${PATA_TEXT}`,
    html: `<h2 style="font-family:Georgia,serif">${esc(nazev)}: ${esc(kolik)}</h2><ul style="padding-left:18px">${ukazat.map(radekHtml).join('')}</ul>${zbytek > 0 ? `<p>A dalších ${zbytek} na <a href="${esc(stranka)}">stránce tagu</a>.</p>` : ''}<p><a href="${esc(stranka)}">Vše k tagu</a> · <a href="${esc(odhlasit)}">Odhlásit tento odběr</a></p><p style="color:#666;font-size:13px">${esc(PATA_TEXT)}</p>`,
  };
}

/** Odeslání přes Resend. Jedna zpráva = POST /emails, víc = POST /emails/batch (nejvýš 100). */
export async function odesli(zpravy, { resend, from }, fetchFn = fetch) {
  if (!zpravy.length) return { ok: true, odeslano: 0 };
  const telo = zpravy.map(z => ({ from, to: [z.to], subject: z.subject, text: z.text, html: z.html, ...(z.headers ? { headers: z.headers } : {}) }));
  const jedna = telo.length === 1;
  const r = await fetchFn(`https://api.resend.com/emails${jedna ? '' : '/batch'}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${resend}`, 'content-type': 'application/json' },
    body: JSON.stringify(jedna ? telo[0] : telo),
  });
  return { ok: r.ok, status: r.status, odeslano: r.ok ? telo.length : 0 };
}

/** Malá HTML stránka s jedním tlačítkem (potvrzení a odhlášení se dělá POSTem, ne otevřením odkazu). */
export function stranka({ titulek, text, tlacitko = null, akce = null, zpet = `${WEB}/hlasy` }) {
  return `<!DOCTYPE html><html lang="cs"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="robots" content="noindex"><title>${esc(titulek)} · Zdravotnictví dnes</title><link rel="stylesheet" href="/src/styles.min.css"></head><body><main class="nv" style="max-width:34rem;margin:12vh auto;padding:0 20px"><h1 class="nv-titul nv-titul-m">${esc(titulek)}</h1><p>${esc(text)}</p>${tlacitko ? `<form method="post" action="${esc(akce)}"><button class="hl-tab" type="submit">${esc(tlacitko)}</button></form>` : ''}<p class="nv-dalsi"><a class="hl-tab" href="${esc(zpet)}">Zdravotnictví dnes</a></p></main></body></html>`;
}
