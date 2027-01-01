// Vercel serverless function — postup kurzem a certifikát po složeném kvízu.
//
//   POST /api/kurz-postup  { email, jmeno, modul, odpovedi: [5 indexů], souhlas: true, web: '',
//                            dalsi?: [{ modul, odpovedi }] }
//
// Kvíz vyhodnotí server podle data/kurz.json (klient může lhát). Modul je hotový
// od 4 správných z 5. `dalsi` = dřív složené moduly, jejichž odpovědi si
// prohlížeč pamatuje; ověří se stejně a sloučí bez dalšího e-mailu.
//
// Stav účastníka drží Brevo (atributy KURZ_*, seznam „Kurz – účastníci“),
// e-mail jde přes transakční API Breva. Postup se jen přidává, nikdy neubírá.
// Kdo modul hotový už měl, e-mail znovu nedostane.
//
// Odpověď stojí jen na tom, co tento požadavek sám doložil (moduly z kvízů
// v požadavku), ne na tom, co o adrese ví Brevo: neprozradí tak, jestli
// adresa v kurzu už je a kolik má hotovo. Úplný stav jde e-mailem majiteli adresy.
// Certifikát se vyrábí z podepsaného odkazu (api/kurz-certifikat.js), takže
// jde stáhnout i tehdy, když Brevo zrovna nefunguje.
//
// Konfigurace a atributy: docs/kurz-certifikaty.md.

import { createRateLimiter } from './_rate-limit.js';
import { maSouhlas } from './subscribe.js';
import {
  konfigurace, nactiModuly, ocistiEmail, ocistiJmeno, platneOdpovedi, vyhodnotNaServeru,
  rozeberModuly, slucModuly, stavKurzu, dnesPraha, denZAtributu, tokenCertifikatu, tokenStop,
  odkazCertifikat, odkazStop, zpravaPoModulu, zpravaDokonceno, nactiKontakt, ulozKontakt,
  odesliEmail, pripravBrevo, otiskEmailu, emailuDnes, MAX_EMAILU_DEN,
} from './_kurz.js';
import { jmenoJdeVysazet } from './_kurz-certifikat.js';

export const RATE_MAX = 8;
export const RATE_WINDOW_MS = 10 * 60 * 1000;
const limiter = createRateLimiter({ max: RATE_MAX, windowMs: RATE_WINDOW_MS });
export function __resetForTests() { limiter.reset(); }

function telo(req) {
  let b = req.body;
  if (Buffer.isBuffer(b)) b = b.toString('utf8');
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { return {}; } }
  return b && typeof b === 'object' && !Array.isArray(b) ? b : {};
}

const chyba = (res, status, error, message) => res.status(status).json({ ok: false, error, message });

export default async function handler(req, res, { fetchFn = fetch, ted = new Date() } = {}) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return chyba(res, 405, 'metoda', 'Method Not Allowed');
  }
  const cfg = konfigurace();
  if (!cfg.apiKey || !cfg.secret) {
    return chyba(res, 503, 'neni-nakonfigurovano', 'Certifikáty teď nejde vydávat (chybí konfigurace). Váš postup v kurzu zůstává uložený v prohlížeči.');
  }
  const rate = limiter.check(req);
  if (!rate.ok) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    return chyba(res, 429, 'prilis-mnoho-pozadavku', 'Příliš mnoho pokusů. Zkuste to prosím za pár minut.');
  }
  const b = telo(req);
  // Past na roboty: tichý úspěch, nic se neukládá ani neposílá.
  if (String(b.web ?? '').trim()) return res.status(200).json({ ok: true, hotovo: false });

  const email = ocistiEmail(b.email);
  if (!email) return chyba(res, 400, 'neplatny-email', 'Zadejte prosím platnou e-mailovou adresu.');
  const jmeno = ocistiJmeno(b.jmeno);
  if (!jmeno) return chyba(res, 400, 'neplatne-jmeno', 'Zadejte prosím jméno a příjmení (2 až 80 znaků, bez znaků < a >).');
  if (!jmenoJdeVysazet(jmeno)) return chyba(res, 400, 'neplatne-jmeno', 'Jméno obsahuje znaky, které certifikát neumí vysázet. Napište ho prosím latinkou.');
  const moduly = nactiModuly();
  const modul = moduly.find(m => m.id === b.modul);
  if (!modul) return chyba(res, 400, 'neplatny-modul', 'Takový modul kurz nemá.');
  if (!platneOdpovedi(b.odpovedi, modul.spravne.length)) return chyba(res, 400, 'neplatne-odpovedi', 'Chybí odpovědi na všech pět otázek kvízu.');
  if (!maSouhlas(b.souhlas)) return chyba(res, 400, 'chybi-souhlas', 'Bez souhlasu s uložením jména, e-mailu a postupu certifikát poslat nejde.');

  const vysledek = vyhodnotNaServeru(modul, b.odpovedi);
  if (!vysledek.hotovo) return res.status(200).json({ ok: true, hotovo: false, spravne: vysledek.spravne, celkem: vysledek.celkem });

  // Dřív složené moduly, které prohlížeč posílá dodatečně: ověří se stejně, neplatné se tiše vynechají.
  const dolozene = [modul.id];
  for (const d of (Array.isArray(b.dalsi) ? b.dalsi : []).slice(0, moduly.length)) {
    const m = moduly.find(x => x.id === d?.modul);
    if (m && platneOdpovedi(d.odpovedi, m.spravne.length) && vyhodnotNaServeru(m, d.odpovedi).hotovo) dolozene.push(m.id);
  }
  const dolozeneIds = rozeberModuly(dolozene, moduly);
  const dnes = dnesPraha(ted);
  const otisk = otiskEmailu(email);

  // Brevo: načíst, sloučit, uložit. Při výpadku se certifikát vrátí i tak, jen bez e-mailu.
  let ulozeny = null;
  let brevoOk = true;
  try {
    ulozeny = await nactiKontakt(email, cfg, fetchFn);
  } catch (err) {
    brevoOk = false;
    console.error('kurz-postup: kontakt nejde načíst', otisk, err?.message);
  }
  const a = ulozeny?.attributes || {};
  const stare = rozeberModuly(a.KURZ_MODULY, moduly);
  const vse = slucModuly(stare, dolozeneIds, moduly);
  const nove = vse.filter(id => !stare.includes(id));
  const stav = stavKurzu(vse, moduly);
  const dokoncenDrive = denZAtributu(a.KURZ_DOKONCEN);
  // Kdo teď dokončil kurz (poprvé, nebo znovu po přidání modulů), má dnešní datum.
  const dokoncen = stav.dokonceno ? ((!nove.length && dokoncenDrive) || dnes) : null;

  // Nejdřív e-mail, až potom zápis postupu: když e-mail selže, nové moduly se nezapíšou,
  // takže další odeslání z prohlížeče je znovu uvidí jako nové a e-mail zopakuje.
  // Strop na adresu: odpovědi kvízů jsou veřejné, skript by jinak cizí schránku zahltil.
  const dnesOdeslano = emailuDnes(a.KURZ_EMAILU_DEN, dnes);
  const nadStrop = nove.length > 0 && !stav.dokonceno && dnesOdeslano >= MAX_EMAILU_DEN;
  let emailOk = !nove.length || nadStrop;
  let odeslano = false;
  if (brevoOk) {
    if (nove.length && !nadStrop) {
      try {
        let zprava;
        if (stav.dokonceno) {
          const t = tokenCertifikatu({ email, jmeno, moduly: vse, datum: dokoncen, druh: 'kurz' }, cfg.secret);
          zprava = zpravaDokonceno({ certUrl: odkazCertifikat(t), datum: dokoncen, celkem: stav.celkem });
        } else {
          const tenhle = nove.includes(modul.id) ? modul : moduly.find(m => m.id === nove[nove.length - 1]);
          const t = tokenCertifikatu({ email, jmeno, moduly: vse, datum: dnes, druh: 'modul', modul: tenhle.id }, cfg.secret);
          zprava = zpravaPoModulu({ modul: tenhle, stav, certUrl: odkazCertifikat(t), stopUrl: odkazStop(tokenStop(email, cfg.secret)) });
        }
        const r = await odesliEmail({ to: email, jmeno, ...zprava }, cfg, fetchFn);
        if (r.ok) { emailOk = true; odeslano = true; }
        else console.error('kurz-postup: e-mail se neodeslal', otisk, r.status);
      } catch (err) {
        console.error('kurz-postup: e-mail se neodeslal', otisk, err?.message);
      }
    }

    if (emailOk) {
      try {
        const listId = await pripravBrevo(cfg, fetchFn);
        const atributy = {
          KURZ_JMENO: jmeno,
          KURZ_HOTOVO: vse.length,
          KURZ_MODULY: vse.join(','),
          KURZ_ZAHAJEN: denZAtributu(a.KURZ_ZAHAJEN) || dnes,
          KURZ_AKTIVITA: nove.length ? dnes : (denZAtributu(a.KURZ_AKTIVITA) || dnes),
          ...(dokoncen ? { KURZ_DOKONCEN: dokoncen } : {}),
          ...(odeslano ? { KURZ_EMAILU_DEN: `${dnes}:${dnesOdeslano + 1}` } : {}),
        };
        await ulozKontakt(email, atributy, listId, cfg, fetchFn);
      } catch (err) {
        console.error('kurz-postup: postup nejde uložit', otisk, err?.message);
      }
    }
  }
  if (!brevoOk || nadStrop) emailOk = false;

  // Odpověď jen z modulů doložených tímto požadavkem.
  const stavOdpovedi = stavKurzu(dolozeneIds, moduly);
  const certifikaty = {};
  for (const id of dolozeneIds) {
    certifikaty[id] = odkazCertifikat(tokenCertifikatu({ email, jmeno, moduly: dolozeneIds, datum: dnes, druh: 'modul', modul: id }, cfg.secret));
  }
  const odpoved = {
    ok: true,
    hotovo: true,
    email: emailOk,
    spravne: vysledek.spravne,
    celkem: vysledek.celkem,
    pocet: stavOdpovedi.pocet,
    zbyva: stavOdpovedi.zbyva,
    moduly: dolozeneIds,
    certifikat: certifikaty[modul.id],
    certifikaty,
  };
  if (stavOdpovedi.dokonceno) {
    odpoved.certifikat_kurz = odkazCertifikat(tokenCertifikatu({ email, jmeno, moduly: dolozeneIds, datum: dokoncen || dnes, druh: 'kurz' }, cfg.secret));
  }
  return res.status(200).json(odpoved);
}
