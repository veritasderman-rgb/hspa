// Kurz „Jak funguje české zdravotnictví“ (kurz.html).
// Bez parametru ukáže úvod a seznam modulů, s ?m=<id> jeden modul.
// Data: data/kurz.json. Čisté funkce: src/kurz-engine.js.
// První modul je volně, další se odemknou přihlášením k newsletteru
// (/api/subscribe přes src/newsletter-signup.js, zdroj „kurz“).
// Odemčení a postup drží localStorage jednoho prohlížeče; když úložiště
// nejde použít, kurz funguje dál, jen si nic nepamatuje.

import './analytics.js';
import { trackNastroj } from './udalosti.js';
import { renderModuleNav, renderErrorState, injectScrollToTop, themeToggleHtml, wireThemeToggle, KAFE_URL, KAFE_AMOUNT_LABEL } from './page-shared.js';
import { initSiteSearch } from './search.js';
import { submitNewsletterSignup, HONEYPOT_HTML, readHoneypot } from './newsletter-signup.js';
import { markNewsletterSubscribed } from './newsletter-popup.js';
import { mapaHtml, wireMapa } from './kurz-mapa.js';
import { linkyHtml, wireLinky, TRASY, BARVY_LINEK } from './kurz-linky-mapa.js';
import { grafikaHtml, grafikyLekce, wireGrafiky } from './kurz-grafika.js';
import { otazkaLekceHtml, kontrolaHtml, wireKontrola, shrnutiHtml, prikladHtml, wirePriklad, cileHtml, vysvetleniKvizuHtml } from './kurz-uceni.js';
import {
  escapeHtml, textSOdkazy, nezlom, jeOdemceno, vyhodnotKviz, nactiPostup, zapisPostup,
  pocetHotovych, KLIC_ODEMCENO, KLIC_POSTUP, VOLNE_MODULY, platnyDarek, delkaVidea,
  krokyModulu, platnyKrok, rezimPopupuKurzu, nactiKroky, zapisKrok, prehravacHtml, KLIC_KROKY,
  jeHotovo, ocistiJmeno, EMAIL_RE, nactiUcastnika, nactiCertifikaty, slucCertifikaty, teloPostupu,
  KLIC_EMAIL, KLIC_UCASTNIK, KLIC_CERTIFIKATY, cislovkyModulu, posledniMisto,
  nastrojeLekce, vyzkousejteHtml, cilOdkazuLekce,
  casModulu, casKurzu, casVetou, hodinSlovy, minutRamce,
  ramecHtml, cestyHtml, videoRamce, videoHtml, KLIC_CESTA, STRANKY_RAMCE,
} from './kurz-engine.js';

const $ = id => document.getElementById(id);
const minut = n => Math.max(1, Math.round(n));
const velke = s => s.charAt(0).toUpperCase() + s.slice(1);
const SKUPINY = [
  ['management', 'Management zařízení'],
  ['urady', 'Úřady a politika'],
  ['novinari', 'Novináři a NGO'],
];

function storage() {
  try { return window.localStorage; } catch { return null; }
}
// Odemčení drží i proměnná stránky: když úložiště nejde zapsat, kurz zůstane
// odemčený aspoň do zavření stránky, protože mezi moduly se přechází bez
// načtení stránky (viz zobraz() a zachytávání odkazů v init()).
let odemcenoVPameti = false;
function jeOdemcenoUlozeno() {
  if (odemcenoVPameti) return true;
  try { return storage()?.getItem(KLIC_ODEMCENO) === '1'; } catch { return false; }
}
function ulozOdemceno() {
  odemcenoVPameti = true;
  try { storage()?.setItem(KLIC_ODEMCENO, '1'); } catch { /* bez úložiště */ }
}
function ulozPostup(postup) {
  try { storage()?.setItem(KLIC_POSTUP, JSON.stringify(postup)); } catch { /* bez úložiště */ }
}
function uloz(klic, hodnota) {
  try { storage()?.setItem(klic, typeof hodnota === 'string' ? hodnota : JSON.stringify(hodnota)); } catch { /* bez úložiště */ }
}
function nactiText(klic) {
  try { return storage()?.getItem(klic) || ''; } catch { return ''; }
}

async function nactiJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

// Názvy navazujících položek (explainery, články, kauzy, indikátory) se
// načítají až v detailu modulu, úvodní stránka je nepotřebuje.
async function nactiNazvy() {
  const vysledek = { explainers: new Map(), clanky: new Map(), kauzy: new Map(), indikatory: new Map() };
  const [ex, cl, ka, ind] = await Promise.allSettled([
    nactiJson('data/explainers.json'),
    nactiJson('data/articles.json'),
    nactiJson('data/kauzy.json'),
    nactiJson('data/indicators.json'),
  ]);
  const pole = (r, klic) => (r.status === 'fulfilled' ? (Array.isArray(r.value) ? r.value : r.value?.[klic] || []) : []);
  for (const e of pole(ex, 'explainers')) vysledek.explainers.set(e.id, e.title);
  for (const a of pole(cl, 'articles')) vysledek.clanky.set(String(a.slug || '').replace(/\.html$/, ''), a.title);
  for (const k of pole(ka, 'kauzy')) vysledek.kauzy.set(k.id, k.nazev);
  for (const i of pole(ind, 'indicators')) vysledek.indikatory.set(i.id, i.name);
  return vysledek;
}

function hlavicka(stranka) {
  document.title = stranka ? `${stranka} · Kurz · HSPA Monitor` : 'Kurz: Jak funguje české zdravotnictví · HSPA Monitor';
}

/* ---------- Úvod ---------- */

function finalniBlokHtml(moduly, postup, certifikaty) {
  if (pocetHotovych(postup, moduly) < moduly.length) return '';
  if (certifikaty.kurz) {
    return `
      <section class="kur-finale" aria-labelledby="kurFinale">
                <h2 id="kurFinale" class="kur-h2">Certifikát o absolvování kurzu</h2>
        <p>${velke(cislovkyModulu(moduly.length).vsechny)} máte za sebou. Certifikát je připravený pro tisk na A4 na šířku.</p>
        <p><a class="kur-tlacitko kur-tlacitko--odkaz" href="${escapeHtml(certifikaty.kurz)}" target="_blank" rel="noopener">Stáhnout certifikát (PDF)</a></p>
      </section>`;
  }
  return `
    <section class="kur-finale" aria-labelledby="kurFinale">
            <h2 id="kurFinale" class="kur-h2">${velke(cislovkyModulu(moduly.length).vsechny)} máte hotových</h2>
      <p>Certifikát o absolvování si necháte poslat pod kvízem kteréhokoli modulu. Kde se ukáže výzva ke kvízu, zopakujte ho: prohlížeč si u modulů hotových před spuštěním certifikátů nepamatuje odpovědi.</p>
    </section>`;
}

/** Kolik času kurz zabere. Bez manifestu videí (než se načte) jen délka čtení. */
function casKurzuVetou(moduly) {
  const c = casKurzu(moduly, VIDEA);
  return c.video
    ? `Látku má každý modul dvakrát, jako video i jako text, a stačí jedno. Celý kurz jsou asi ${hodinSlovy(c.video)} videí, nebo ${hodinSlovy(c.cteni)} čtení. Čas modulu vidíte na jeho přehledu.`
    : `Látku má každý modul dvakrát, jako video i jako text, a stačí jedno. Čtení celého kurzu zabere asi ${hodinSlovy(c.cteni)}. Čas modulu vidíte na jeho přehledu.`;
}

// Průběžná osvědčení k hotovým modulům; dřív visela na kartách modulů.
function osvedceniHtml(moduly, postup, certifikaty) {
  const radky = moduly.filter(m => jeHotovo(postup, m) && certifikaty.moduly[m.id])
    .map(m => `<li><a href="${escapeHtml(certifikaty.moduly[m.id])}" target="_blank" rel="noopener">Modul ${m.cislo}: ${escapeHtml(m.nazev)} (PDF)</a></li>`).join('');
  return radky ? `<section class="kur-osvedceni" aria-labelledby="kurOsvedceni"><h2 id="kurOsvedceni" class="kur-h2">Vaše průběžná osvědčení</h2><ul>${radky}</ul></section>` : '';
}

function renderUvod(data, postup, odemceno) {
  const moduly = data.moduly;
  const certifikaty = nactiCertifikaty(storage());
  const kroky = nactiKroky(storage());
  // Úvod a závěr kurzu nejsou moduly: nemají číslo, kvíz ani certifikát.
  const odkazRamce = (klic, stitek) => (RAMEC?.[klic] ? `
        <li><a href="kurz.html?s=${klic}"><strong>${escapeHtml(RAMEC[klic].titul)}</strong><span>${escapeHtml(stitek)} Čtení ${minutRamce(RAMEC[klic])} min.</span></a></li>` : '');
  $('kurObsah').innerHTML = `
    <section class="kur-uvod" aria-labelledby="kurNadpis">
      <h1 id="kurNadpis" class="kur-h1">Jak funguje české zdravotnictví</h1>
      <p class="kur-perex">Kurz zdarma, jako video i text. Začněte u jedničky, nebo si sedněte na linku, kterou potřebujete.</p>
    </section>
    ${finalniBlokHtml(moduly, postup, certifikaty)}
    ${linkyHtml({ moduly, postup, kroky, odemceno, pokracovat: posledniMisto(moduly, kroky, postup, odemceno) })}
    ${odemceno ? '' : branaHtml('uvod')}
    ${RAMEC ? `<nav class="kur-ramce" aria-label="Úvod a závěr kurzu"><ul>
        ${odkazRamce('uvod', 'Než začnete: hráči, toky, druhy pravidel a rok ve zdravotnictví.')}
        ${odkazRamce('zaver', 'Na závěr: jeden případ napříč kurzem, napětí systému a otázky ke každé zprávě.')}
      </ul></nav>` : ''}
    <div id="kurCesty">${cestyHtml(RAMEC?.cesty, nactiText(KLIC_CESTA), moduly, postup)}</div>
    ${osvedceniHtml(moduly, postup, certifikaty)}
    <div id="kurUpoutavka" class="kur-upoutavka-misto"></div>
    <section class="kur-o" aria-labelledby="kurProKoho">
      <h2 id="kurProKoho" class="kur-h2">Pro koho je a co v něm najdete</h2>
      <p>Kurz pro lidi, kteří se zdravotnictvím pracují zvenku i zevnitř: vedení nemocnic a ambulancí, úředníky krajů a obcí, zastupitele, asistenty poslanců, novináře a neziskovky. Začít může i ten, kdo zná jen svého praktika a kartičku pojišťovny. Učebnice popisuje, jak má systém fungovat. Tady jde o to, jak funguje doopravdy: kudy jdou peníze, kdo co rozhoduje a kde jsou slabá místa. Každé číslo má odkaz na primární zdroj.</p>
      <ul class="kur-fakta">
        <li>Každý modul: výklad, klíčová čísla, časté omyly, většinou i jedna kauza jako příklad, co si vzít do praxe a kvíz o pěti otázkách.</li>
        <li data-cas-kurz>${casKurzuVetou(moduly)}</li>
        <li>${VOLNE_MODULY === 1 ? 'První modul je volně' : `Prvních ${VOLNE_MODULY} modulů je volně`}. Ostatní odemknete e-mailem, na který vám pak bude chodit newsletter Skóre zdravotnictví. Odhlásit se dá jedním klikem.</li>
        <li>Po každém složeném kvízu si můžete nechat poslat průběžné osvědčení a ${cislovkyModulu(moduly.length).po} certifikát o absolvování k vytištění.</li>
        <li>Postup si pamatuje váš prohlížeč. Na server ho pošleme, jen když si po kvízu řeknete o certifikát (<a href="#kurSoukromi">co o vás ukládáme</a>).</li>
      </ul>
    </section>
    ${oKurzuHtml(data)}
    ${soukromiHtml()}`;
  wireLinky($('kurObsah'));
  // Cesta podle role: jen doporučené pořadí, volbu si pamatuje prohlížeč.
  $('kurCesty').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-cesta]');
    if (!b) return;
    uloz(KLIC_CESTA, b.dataset.cesta);
    $('kurCesty').innerHTML = cestyHtml(RAMEC?.cesty, b.dataset.cesta, moduly, nactiPostup(storage()));
    $('kurCesty').querySelector(b.dataset.cesta ? '.kur-cesta-nadpis' : '[data-cesta]')?.focus?.();
  });
  // Upoutávka se ukáže jen tehdy, když ji manifest videí má; úvodní stránku její načtení nezdržuje.
  nactiVidea().then(() => {
    // Čas videí se doplní, až se manifest načte; do té doby je ve větě délka čtení.
    const casKurz = $('kurObsah').querySelector('[data-cas-kurz]');
    if (casKurz) casKurz.textContent = casKurzuVetou(moduly);
    const v = videoRamce(VIDEA);
    const misto = $('kurUpoutavka');
    if (!misto) return;
    misto.classList.remove('kur-upoutavka-misto'); // rezervované místo, aby stránka po načtení neposkočila
    if (v) misto.innerHTML = `<section class="kur-upoutavka" aria-label="Upoutávka kurzu"><h2 class="kur-h2">Kurz za minutu</h2>${videoHtml(v)}</section>`;
  });
  if (!odemceno) wireBrana('uvod', () => renderUvod(data, nactiPostup(storage()), true));
}

function soukromiHtml() {
  return `
    <section class="kur-o" id="kurSoukromi" aria-labelledby="kurSoukromiNadpis">
      <h2 id="kurSoukromiNadpis" class="kur-h2">Co o vás ukládáme</h2>
      <p>Bez certifikátu nic: postup kurzem zůstává jen ve vašem prohlížeči. Když si po kvízu necháte poslat certifikát, uložíme vaše jméno, e-mail, hotové moduly a data jejich složení. Údaje drží služba Brevo, přes kterou rozesíláme i newsletter, a e-maily odesílá také ona.</p>
      <p>Kdo kurz nedokončí, dostane nejvýš tři připomínky, první po týdnu. Vypnout se dají jedním klikem v každé z nich. Smazání údajů si vyžádáte e-mailem vydavateli na josef@josefpavlovic.cz.</p>
      <p>Odkaz na certifikát obsahuje vaše jméno a e-mail, aby certifikát šel vystavit bez databáze. Neposílejte ho dál, pokud to nechcete.</p>
    </section>`;
}

function oKurzuHtml(data) {
  return `
    <section class="kur-o" aria-labelledby="kurONadpis">
      <h2 id="kurONadpis" class="kur-h2">Kdo kurz připravil</h2>
      <p>Texty připravila redakce Skóre zdravotnictví, kterou tvoří AI, z veřejných primárních zdrojů: zákonů, vyhlášek, dat ÚZIS, ČSÚ, SÚKL, výročních zpráv pojišťoven a kontrol NKÚ. Za obsah odpovídá vydavatel Josef Pavlovic. Kurz se drží stejných pravidel jako zbytek webu: co není ověřené z primárního zdroje, v textu není, a jména lidí uvádíme jen u pravomocně odsouzených.</p>
      <p>Stav k ${escapeHtml(formatDatum(data.aktualizovano))}. Úhrady a čísla se mění každý rok, kurz proto procházíme jednou ročně po vydání úhradové vyhlášky. Najdete-li chybu, napište nám přes <a href="o-projektu.html">stránku O projektu</a>, opravíme ji do 48 hodin.</p>
    </section>`;
}

function formatDatum(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : String(iso || '');
}

/* ---------- Úvod a závěr kurzu (data/kurz-ramec.json) ---------- */

let RAMEC = null;

async function nactiVidea() {
  if (!VIDEA) { try { VIDEA = await nactiJson('data/kurz-videa.json'); } catch { VIDEA = { videa: [] }; } }
  return VIDEA;
}

function renderRamec(klic, data, odemceno) {
  const s = RAMEC[klic];
  hlavicka(s.titul);
  const zamceno = klic === 'zaver' && !odemceno;
  const zahlavi = `
    <header class="kur-modul-hlava">
      <p class="kur-kicker">${klic === 'uvod' ? 'Než začnete' : 'Na závěr'} · čtení asi ${minutRamce(s)} minut${klic === 'uvod' ? ' · volně' : ''}</p>
      <h1 class="kur-h1">${escapeHtml(s.titul)}</h1>
      <p class="kur-perex">${escapeHtml(s.perex)}</p>
    </header>`;
  const prvni = data.moduly[0];
  const navigace = `
    <nav class="kur-strankovani" aria-label="Kam dál">
      <a href="kurz.html">← Mapa kurzu</a>
      ${klic === 'uvod' ? `<a href="kurz.html?m=${escapeHtml(prvni.id)}">Začít modulem 1: ${escapeHtml(prvni.nazev)} →</a>` : '<a href="newsletter.html">Newsletter Skóre zdravotnictví →</a>'}
    </nav>`;
  $('kurObsah').innerHTML = zamceno
    ? `${zahlavi}${branaHtml('ramec')}${navigace}`
    : `<div class="kur-ramec">${zahlavi}${ramecHtml(s, data.moduly, cilOdkazuLekce(data.moduly, odemceno))}
        <p class="kur-ramec-pozn">Tato stránka není modul: nemá kvíz ani certifikát. Všechna tvrzení a čísla jsou z lekcí, na které odkazuje.</p>
        ${navigace}</div>`;
  if (zamceno) wireBrana('ramec', () => renderRamec(klic, data, true));
}

/* ---------- Brána (přihlášení k newsletteru) ---------- */

function branaHtml(kde) {
  return `
    <section class="kur-brana" aria-labelledby="kurBrana-${kde}">
      <h2 id="kurBrana-${kde}" class="kur-h2">Odemkněte ${cislovkyModulu(DATA.moduly.length).vsechny}</h2>
      <p>Zadejte e-mail. Odemknete tím celý kurz v tomto prohlížeči a začne vám chodit newsletter Skóre zdravotnictví o tom, co se ve zdravotnictví děje a co o tom říkají data.</p>
      <form class="kur-brana-form" id="kurForm-${kde}" novalidate>
        <label class="kur-label" for="kurEmail-${kde}">E-mail</label>
        <input class="kur-input" type="email" id="kurEmail-${kde}" name="email" autocomplete="email" required>
        <label class="kur-souhlas">
          <input type="checkbox" name="consent" id="kurSouhlas-${kde}">
          Souhlasím se zasíláním newsletteru Skóre zdravotnictví. Odhlásit se můžu kdykoli.
        </label>
        ${HONEYPOT_HTML}
        <button type="submit" class="kur-tlacitko">Odemknout kurz</button>
        <p class="kur-chyba" id="kurStav-${kde}" role="status" aria-live="polite"></p>
      </form>
    </section>`;
}

function wireBrana(kde, poOdemceni) {
  const form = $(`kurForm-${kde}`);
  if (!form) return;
  const stav = $(`kurStav-${kde}`);
  const email = $(`kurEmail-${kde}`);
  const souhlas = $(`kurSouhlas-${kde}`);
  const vycisti = () => { stav.textContent = ''; stav.classList.remove('kur-chyba--ok'); };
  email.addEventListener('input', vycisti);
  souhlas.addEventListener('change', vycisti);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const adresa = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(adresa)) {
      stav.textContent = 'Zadejte prosím platnou e-mailovou adresu.';
      email.focus();
      return;
    }
    if (!souhlas.checked) {
      stav.textContent = 'Bez souhlasu se zasíláním newsletteru kurz odemknout nejde.';
      souhlas.focus();
      return;
    }
    const tlacitko = form.querySelector('button');
    tlacitko.disabled = true;
    stav.textContent = 'Odesílám…';
    const vysledek = await submitNewsletterSignup(adresa, 'kurz', { consent: true, web: readHoneypot(form) });
    tlacitko.disabled = false;
    if (!vysledek.ok) {
      stav.textContent = vysledek.message;
      return;
    }
    ulozOdemceno();
    markNewsletterSubscribed();
    uloz(KLIC_EMAIL, adresa);
    stav.classList.add('kur-chyba--ok');
    stav.textContent = `Kurz je odemčený. ${vysledek.message}`;
    setTimeout(poOdemceni, 900);
  });
}

/* ---------- Modul ---------- */

let VIDEA = null;
let MAPY = null;
let GRAFIKY = null;
let NASTROJE = null;
// Laboratoře (src/kurz-lab.js) se načítají až s prvním otevřeným modulem; úvodní stránka je nestahuje.
let LAB = null;
// 3D město (src/kurz-mesto.js, three.js): data se načtou s prvním modulem, kód jen u modulu, který město má.
let MESTO = null;
// Inline glosář v textu lekcí: kód i pojmy se načtou s prvním otevřeným modulem.
let GLOSAR = null;
let MESTO_KOD = null;
// Přepnutí kroku v právě zobrazeném modulu (nastaví renderModul).
let prepniKrok = null;
let modulKroku = null;

// Mapa modulu z data/kurz-mapy.json převedená pro src/kurz-mapa.js.
function mapaModulu(m) {
  const src = MAPY?.moduly?.[m.id];
  if (!src) return null;
  const uzly = {};
  for (const [id, u] of Object.entries(src.uzly)) {
    const l = m.lekce[u.lekce - 1];
    if (!l) continue;
    uzly[id] = {
      nazev: u.nazev, hodnota: u.hodnota, popis: u.popis, skupina: u.lekce,
      znacka: `Lekce ${u.lekce}`, kicker: `Lekce ${u.lekce} · ${l.nadpis}`,
      cil: { href: `kurz.html?m=${encodeURIComponent(m.id)}&k=l${u.lekce}`, krok: `l${u.lekce}`, text: `Otevřít lekci ${u.lekce}` },
    };
  }
  return { ...src, uzly };
}

// Barva linky, na které modul leží (mapa kurzu na úvodu); v modulu je to jediná doplňková barva.
const barvaLinky = id => BARVY_LINEK[TRASY.findIndex(x => x.stanice.includes(id))] || BARVY_LINEK[0];

function renderModul(data, index, postup, odemceno, nazvy) {
  const m = data.moduly[index];
  const predchozi = data.moduly[index - 1];
  const dalsi = data.moduly[index + 1];
  hlavicka(m.nazev);
  const zdrojIds = (m.zdroje || []).map(z => z.id);
  // Značky {{modul#lekce|text}} v textu jsou odkazy na lekce; zamčený modul vede na svůj přehled.
  const cilLekce = cilOdkazuLekce(data.moduly, odemceno, m.id);
  const t = s => nezlom(textSOdkazy(s, m.id, zdrojIds, cilLekce));

  const navigace = `
    <nav class="kur-strankovani" aria-label="Moduly kurzu">
      ${predchozi ? `<a href="kurz.html?m=${escapeHtml(predchozi.id)}">← ${predchozi.cislo}. ${escapeHtml(predchozi.nazev)}</a>` : '<a href="kurz.html">← Mapa kurzu</a>'}
      ${dalsi ? `<a href="kurz.html?m=${escapeHtml(dalsi.id)}">${dalsi.cislo}. ${escapeHtml(dalsi.nazev)} →</a>` : (RAMEC?.zaver ? `<a href="kurz.html?s=zaver">Na závěr: ${escapeHtml(RAMEC.zaver.titul)} →</a>` : '<a href="kurz.html">Mapa kurzu →</a>')}
    </nav>`;

  const zahlavi = `
    <header class="kur-modul-hlava">
      <p class="kur-kicker">Modul ${m.cislo} z ${data.moduly.length}</p>
      <h1 class="kur-h1">${escapeHtml(m.nazev)}</h1>
      <p class="kur-perex">${escapeHtml(m.podtitul)}</p>
      <p class="kur-cas">${escapeHtml(casVetou(casModulu(m, VIDEA)))} Obě cesty probírají stejnou látku, text podrobněji a se zdroji. Kvíz vychází z textu.</p>
    </header>`;

  if (!jeOdemceno(index, odemceno)) {
    $('kurObsah').innerHTML = `<div class="kur-zamceny" style="--linka:${barvaLinky(m.id)}">${zahlavi}
      <section class="kur-cile" aria-label="Co se v modulu naučíte">
        <h2 class="kur-h3">Co se v modulu naučíte</h2>
        ${cileHtml(m)}
      </section>
      ${branaHtml('modul')}
      ${navigace}</div>`;
    // Po odemčení se stránka sestaví celá znovu: široké rozvržení, začátek stránky a fokus na nadpis.
    wireBrana('modul', async () => { await zobraz(); fokusNaNadpis(); });
    return;
  }

  /* --- Odemčený modul: jedna obrazovka na krok (přehled, lekce, souvislosti, kvíz) --- */
  const kroky = krokyModulu(m, VIDEA);
  const stavKroku = nactiKroky(storage())[m.id] || { krok: '', videne: [] };
  const hotovyKviz = jeHotovo(postup, m);
  const odkazKroku = k => `kurz.html?m=${encodeURIComponent(m.id)}${k.id === 'prehled' ? '' : `&k=${k.id}`}`;

  const cisla = (m.klicova_cisla || []).map(k => `
    <div class="kur-cislo">
      <div class="kur-cislo-hodnota">${nezlom(escapeHtml(k.hodnota))}</div>
      <div class="kur-cislo-popis">${nezlom(escapeHtml(k.popis))} ${t(`[${k.zdroj}]`)}</div>
    </div>`).join('');

  const omyly = (m.omyly || []).length ? `
    <section class="kur-omyly" aria-labelledby="${escapeHtml(m.id)}-omyly">
      <h3 class="kur-h2" id="${escapeHtml(m.id)}-omyly">Časté omyly</h3>
      <dl>${m.omyly.map(o => `
        <dt><span class="kur-omyl-stitek">Omyl</span> ${escapeHtml(o.omyl)}</dt>
        <dd><span class="kur-omyl-stitek kur-omyl-stitek--realita">Jak to je</span> ${t(o.realita)}${o.zdroj && !String(o.realita).includes(`[${o.zdroj}]`) ? ` ${t(`[${o.zdroj}]`)}` : ''}</dd>`).join('')}
      </dl>
    </section>` : '';

  const pripad = m.pripad ? `
    <section class="kur-pripad" aria-labelledby="${escapeHtml(m.id)}-pripad">
      <p class="kur-kicker">Případ z Kauzovníku</p>
      <h3 class="kur-h2" id="${escapeHtml(m.id)}-pripad">${escapeHtml(m.pripad.nadpis)}</h3>
      ${String(m.pripad.text || '').split(/\n\n+/).map(p => `<p>${t(p)}</p>`).join('')}
      <p class="kur-pripad-lekce"><strong>Co z toho plyne:</strong> ${t(m.pripad.lekce)}</p>
      ${m.pripad.kauza_id ? `<p><a href="kauzy.html#${escapeHtml(m.pripad.kauza_id)}">Celá kauza s časovou osou a zdroji v Kauzovníku →</a></p>` : ''}
    </section>` : '';

  const praxe = `
    <section class="kur-praxe" aria-labelledby="${escapeHtml(m.id)}-praxe">
      <h3 class="kur-h2" id="${escapeHtml(m.id)}-praxe">Co s tím v praxi</h3>
      <div class="kur-praxe-mrizka">
        ${SKUPINY.map(([klic, nazev]) => `
          <div class="kur-praxe-sloupec">
            <h4 class="kur-h3">${nazev}</h4>
            <ul>${(m.v_praxi?.[klic] || []).map(v => `<li>${t(v)}</li>`).join('')}</ul>
          </div>`).join('')}
      </div>
    </section>`;

  // Kvíz: jedna otázka na obrazovku, ale pořád jeden formulář. Skryté otázky zůstávají ve stránce,
  // takže rozpracované odpovědi přežijí návrat do lekce a vyhodnocuje se všech pět najednou.
  const otazek = (m.kviz || []).length;
  const kviz = `
    <section class="kur-kviz" aria-label="Kvíz">
      <div class="kur-kviz-hlava">
        <h2 class="kur-h1 kur-h1--krok" tabindex="-1">Kvíz<span class="kur-kviz-modul">: ${escapeHtml(m.nazev)}</span></h2>
        <p class="kur-kviz-pozice" data-pozice-otazky aria-hidden="true"></p>
        <ol class="kur-kviz-linka" aria-label="Otázky kvízu">${(m.kviz || []).map((_, qi) => `
          <li><button type="button" class="kur-kviz-zastavka" data-otazka="${qi}" aria-label="Otázka ${qi + 1}"><span>${qi + 1}</span></button></li>`).join('')}
        </ol>
      </div>
      <div class="kur-kviz-list">
        ${hotovyKviz && !Array.isArray(postup[m.id]?.odpovedi)
          ? '<p class="kur-upozorneni">Modul máte hotový z dřívějška. Pro certifikát kvíz zopakujte: prohlížeč si odpovědi začal pamatovat až s certifikáty.</p>'
          : ''}
        <p class="kur-chyba" id="kurKvizStav" role="status" aria-live="polite" tabindex="-1"></p>
        <form id="kurKviz" novalidate>
          ${(m.kviz || []).map((q, qi) => `
          <fieldset class="kur-otazka" id="kurOtazka-${qi}"${qi ? ' hidden' : ''}>
            <legend><span class="kur-sr">Otázka ${qi + 1} z ${otazek}: </span>${nezlom(escapeHtml(q.otazka))}</legend>
            <div class="kur-moznosti">${q.moznosti.map((mo, oi) => `
              <label class="kur-moznost" data-volba="${oi}">
                <input type="radio" name="q${qi}" value="${oi}"><span class="kur-moznost-text">${nezlom(escapeHtml(mo))}</span><span class="kur-moznost-stav" data-stav-volby></span>
              </label>`).join('')}
            </div>
            <div class="kur-vysvetleni" id="kurVysvetleni-${qi}" hidden></div>
          </fieldset>`).join('')}
          <div class="kur-kviz-nav">
            <button type="button" class="kur-odkaz-tlacitko" data-otazka-zpet>← Předchozí otázka</button>
            <button type="button" class="kur-tlacitko" data-otazka-dal>Další otázka</button>
            <button type="submit" class="kur-tlacitko" data-vyhodnotit>Vyhodnotit kvíz</button>
          </div>
        </form>
        <p class="kur-kviz-pozn">Výsledek i s vysvětlením uvidíte po poslední otázce. Do lekcí se můžete vrátit, rozpracované odpovědi zůstanou.</p>
      </div>
    </section>
    <div id="kurCert"></div>`;

  const odkazyNa = (ids, mapa, href) => (ids || [])
    .map(id => `<li><a href="${href(id)}">${escapeHtml(mapa.get(id) || id)}</a></li>`).join('');
  const nav = m.navazujici || {};
  const navazujici = `
    <section class="kur-navazujici" aria-labelledby="${escapeHtml(m.id)}-dal">
      <h3 class="kur-h2" id="${escapeHtml(m.id)}-dal">Kam dál na webu</h3>
      <div class="kur-navazujici-mrizka">
        ${nav.explainers?.length ? `<div><h4 class="kur-h3">Vysvětlení</h4><ul>${odkazyNa(nav.explainers, nazvy.explainers, id => `jak-funguje.html?id=${encodeURIComponent(id)}`)}</ul></div>` : ''}
        ${nav.indikatory?.length ? `<div><h4 class="kur-h3">Indikátory</h4><ul>${odkazyNa(nav.indikatory, nazvy.indikatory, id => `indicator.html?id=${encodeURIComponent(id)}`)}</ul></div>` : ''}
        ${nav.clanky?.length ? `<div><h4 class="kur-h3">Články</h4><ul>${odkazyNa(nav.clanky, nazvy.clanky, id => `${encodeURIComponent(id)}.html`)}</ul></div>` : ''}
        ${nav.kauzy?.length ? `<div><h4 class="kur-h3">Kauzy</h4><ul>${odkazyNa(nav.kauzy, nazvy.kauzy, id => `kauzy.html#${encodeURIComponent(id)}`)}</ul></div>` : ''}
      </div>
    </section>`;

  const zdroje = `
    <details class="kur-zdroje" id="kurZdroje">
      <summary>Zdroje modulu (${(m.zdroje || []).length})</summary>
      <ol>${(m.zdroje || []).map(z => `
        <li id="${escapeHtml(m.id)}-zdroj-${z.id}" value="${z.id}">
          <a href="${escapeHtml(z.url)}" target="_blank" rel="noopener">${escapeHtml(z.titul)}</a>${z.typ === 'sekundarni' ? ' <span class="kur-typ">sekundární</span>' : ''}
        </li>`).join('')}
      </ol>
      <p class="kur-overeno">Ověřeno k ${escapeHtml(formatDatum(m.overeno || data.aktualizovano))}. Připravila AI redakce Skóre zdravotnictví, vydavatel Josef Pavlovic. Chybu nahlaste přes <a href="o-projektu.html">O projektu</a>.</p>
    </details>`;

  // Linka modulu: na počítači inkoustový pruh vlevo, na telefonu hlavička s tečkami, která se rozbalí.
  const zastavky = kroky.filter(k => k.typ !== 'prehled');
  const linka = `
      <a class="kur-osnova-modul" href="${odkazKroku(kroky[0])}" data-krok="prehled">
        <span class="kur-osnova-cislo"><span class="kur-sr">Modul </span>${m.cislo}</span><span class="kur-osnova-jmeno">${nezlom(escapeHtml(m.nazev))}<span class="kur-osnova-prehled">Přehled modulu</span></span></a>
      <ol class="kur-osnova-seznam">${zastavky.map(k => `
        <li><a class="kur-osnova-polozka kur-osnova-polozka--${k.typ}" href="${odkazKroku(k)}" data-krok="${k.id}">
          <span class="kur-bod" aria-hidden="true"></span>
          <span class="kur-osnova-nazev">${k.typ === 'lekce' ? `<span class="kur-sr">Lekce ${k.lekce}: </span>` : ''}${nezlom(escapeHtml(k.nazev))}<span class="kur-sr" data-stav="${k.id}"></span></span>
        </a></li>`).join('')}
      </ol>`;
  const osnova = `
    <aside class="kur-osnova kur-osnova--bok" aria-label="Linka modulu"><div class="kur-osnova-obal">${linka}</div></aside>
    <details class="kur-osnova kur-osnova--lista">
      <summary>
        <span class="kur-lista-nazev">${m.cislo}. ${escapeHtml(m.nazev)}</span>
        <span class="kur-lista-pozice" data-pozice></span>
        <span class="kur-lista-linka" aria-hidden="true">${zastavky.map(k => `<span class="kur-bod kur-bod--${k.typ}" data-tecka="${k.id}"></span>`).join('')}</span>
      </summary>
      <nav aria-label="Linka modulu">${linka}</nav>
    </details>`;

  const patickaKroku = i => {
    const pred = kroky[i - 1];
    const po = kroky[i + 1];
    const dalsiModul = dalsi
      ? `<a class="kur-tlacitko kur-tlacitko--odkaz kur-dalsi" href="kurz.html?m=${escapeHtml(dalsi.id)}">Další modul: ${escapeHtml(dalsi.nazev)}</a>`
      : (RAMEC?.zaver
        ? `<a class="kur-tlacitko kur-tlacitko--odkaz kur-dalsi" href="kurz.html?s=zaver">Na závěr: ${escapeHtml(RAMEC.zaver.titul)}</a>`
        : '<a class="kur-tlacitko kur-tlacitko--odkaz kur-dalsi" href="kurz.html">Mapa kurzu</a>');
    return `
      <nav class="kur-kroky-nav" aria-label="Další krok">
        ${pred ? `<a class="kur-zpet" href="${odkazKroku(pred)}" data-krok="${pred.id}">← ${escapeHtml(pred.nazev)}</a>` : '<span></span>'}
        ${po ? `<a class="kur-tlacitko kur-tlacitko--odkaz kur-dalsi" href="${odkazKroku(po)}" data-krok="${po.id}">${i ? 'Další zastávka' : 'První zastávka'}: ${escapeHtml(po.nazev)}</a>` : dalsiModul}
      </nav>`;
  };

  const mapa = mapaModulu(m);
  // Město na přehledu modulu: budovy vedou do lekcí tohoto modulu, některé do jiného (pole jinde).
  const mesto = MESTO && MESTO_KOD && MESTO.modul === m.id
    ? MESTO_KOD.mestoProModul(MESTO, m, data.moduly, id => jeOdemceno(data.moduly.findIndex(x => x.id === id), odemceno))
    : null;
  const ulozeny = platnyKrok(kroky, stavKroku.krok);
  const pokracovat = ulozeny !== 'prehled' ? kroky.find(k => k.id === ulozeny) : null;
  // Mapa pod lekcí se opakuje, je proto sbalená.
  const mapaLekce = (k) => {
    if (!mapa) return '';
    const html = mapaHtml({ ...mapa, popis: 'Zvýrazněné prvky patří k této lekci. Ostatní otevřou svou lekci v nové záložce.' }, { zvyraznit: k.lekce, napoveda: 'Klepnutím na prvek otevřete lekci, kde se probírá.' });
    return `<details class="kur-kde" data-mapa-pro="${k.id}"><summary>Kde jsme na mapě modulu</summary>${html}</details>`;
  };
  const obsahKroku = (k, i) => {
    if (k.typ === 'prehled') {
      const hacek = videoRamce(VIDEA, m.id);
      return `${zahlavi}
        ${hacek ? videoHtml(hacek) : ''}
        <section class="kur-cile" aria-label="Co se v modulu naučíte">
          <h2 class="kur-h3">Co si z modulu odnesete</h2>
          ${cileHtml(m, n => odkazKroku({ id: `l${n}` }))}
        </section>
        <p class="kur-start">
          <a class="kur-tlacitko kur-tlacitko--odkaz kur-tlacitko--velke" href="${odkazKroku(pokracovat || kroky[1])}" data-krok="${(pokracovat || kroky[1]).id}">${pokracovat ? `Pokračovat: ${escapeHtml(pokracovat.nazev)}` : 'Začít první lekcí'}&nbsp;→</a>
          ${pokracovat ? `<a class="kur-zpet" href="${odkazKroku(kroky[1])}" data-krok="${kroky[1].id}">Od začátku</a>` : ''}
        </p>
        ${mesto ? `<div data-mesto-pro="prehled">${MESTO_KOD.mestoHtml(mesto)}</div>` : ''}
        ${mapa ? `<div data-mapa-pro="prehled">${mapaHtml(mapa, { napoveda: 'Klepnutím na prvek otevřete v nové záložce lekci, kde se probírá.' })}</div>` : ''}
        <h2 class="kur-h2">Co vás čeká</h2>
        <ol class="kur-obsah-modulu">${kroky.slice(1).map(x => `
          <li><a href="${odkazKroku(x)}" data-krok="${x.id}"><span class="kur-obsah-text"><span class="kur-obsah-nazev">${escapeHtml(x.nazev)}</span>${x.otazka ? `<span class="kur-obsah-otazka">${nezlom(escapeHtml(x.otazka))}</span>` : ''}</span>${x.popis ? `<span class="kur-obsah-popis">${escapeHtml(x.popis)}</span>` : ''}</a></li>`).join('')}
        </ol>
        ${cisla ? `<h2 class="kur-h2">Čtyři čísla, která v modulu potkáte</h2><div class="kur-cisla" aria-label="Klíčová čísla">${cisla}</div>` : ''}
        ${patickaKroku(i)}`;
    }
    if (k.typ === 'lekce') {
      const o = m.lekce[k.lekce - 1];
      // Obrázky v textu: stojí za odstavcem, který o věci mluví (data/kurz-grafiky.json).
      const obrazky = grafikyLekce(GRAFIKY?.moduly?.[m.id], k.lekce);
      return `
        <h2 class="kur-h1 kur-h1--krok" tabindex="-1"><span class="kur-sr">Lekce ${k.lekce} z ${m.lekce.length}: </span>${nezlom(escapeHtml(o.nadpis))}</h2>
        ${otazkaLekceHtml(o)}
        ${k.videa.length ? `<div class="kur-dve-cesty" role="group" aria-label="Jak chcete lekci projít">
          <button type="button" class="kur-cesta-video" data-pustit aria-expanded="false" aria-controls="${escapeHtml(m.id)}-${k.id}-video"><span class="kur-cesta-znak" aria-hidden="true"></span><span data-pustit-text data-text="Pustit video, ${minut(k.cas.video)} min">Pustit video, ${minut(k.cas.video)} min</span></button>
          <button type="button" class="kur-cesta-text" data-cist>Číst výklad, ${minut(k.cas.cteni)} min</button>
        </div>
        <div id="${escapeHtml(m.id)}-${k.id}-video" data-video-lekce hidden>${prehravacHtml(k.videa)}</div>` : ''}
        <h3 class="kur-sr" data-vyklad tabindex="-1">Výklad se zdroji</h3>
        <div class="kur-oddil" data-gloss-scope>${(o.odstavce || []).map((p, j) => `<p>${t(p)}</p>${(obrazky.get(j) || []).map(grafikaHtml).join('')}`).join('')}</div>
        ${prikladHtml(m, k.lekce, t)}
        ${LAB ? LAB.labyLekce(m.id, k.lekce).map(LAB.labHtml).join('') : ''}
        ${kontrolaHtml(m, k.lekce)}
        <div class="kur-konec">${shrnutiHtml(o, t)}${patickaKroku(i)}</div>
        ${vyzkousejteHtml(nastrojeLekce(NASTROJE, m.id, k.lekce), nazvy.indikatory)}
        ${mapaLekce(k)}`;
    }
    if (k.typ === 'praxe') {
      return `
        <h2 class="kur-h1 kur-h1--krok" tabindex="-1">${escapeHtml(k.nazev)}</h2>
        ${omyly}${pripad}${praxe}${patickaKroku(i)}`;
    }
    return `${kviz}${patickaKroku(i)}${navazujici}`;
  };

  $('kurObsah').innerHTML = `
    <div class="kur-modul" style="--linka:${barvaLinky(m.id)}">
      ${osnova}
      <div class="kur-modul-obsah">
        ${kroky.map((k, i) => `
          <section class="kur-krok" data-krok-obsah="${k.id}" hidden>
            ${obsahKroku(k, i)}
          </section>`).join('')}
        ${zdroje}
      </div>
    </div>`;

  // Přehrávače: jedno okno na lekci, video se přepíná ze seznamu a po dohrání naskočí další.
  const koren = $('kurObsah');
  kroky.filter(k => k.typ === 'lekce' && k.videa.length).forEach(k => {
    const box = koren.querySelector(`[data-krok-obsah="${k.id}"] [data-prehravac]`);
    const video = box.querySelector('video');
    let aktualni = 0;
    const nastav = (i, hrat) => {
      const v = k.videa[i];
      if (!v) return;
      aktualni = i;
      video.pause();
      if (v.poster) video.poster = v.poster; else video.removeAttribute('poster');
      video.src = v.url;
      box.querySelector('[data-titul]').innerHTML = `<strong>${escapeHtml(v.nazev)}</strong> · ${delkaVidea(v.delka_s)}`;
      box.querySelector('[data-prepis]').innerHTML = (v.prepis || []).map(p => `<p>${escapeHtml(p)}</p>`).join('');
      box.querySelectorAll('[data-video]').forEach(b => {
        if (Number(b.dataset.video) === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
      if (hrat) video.play().catch(() => { /* přehrání spustí čtenář */ });
    };
    box.querySelectorAll('[data-video]').forEach(b => b.addEventListener('click', () => nastav(Number(b.dataset.video), true)));
    video.addEventListener('ended', () => {
      box.querySelector(`[data-video="${aktualni}"]`)?.classList.add('kur-playlist-polozka--videno');
      if (aktualni + 1 < k.videa.length) nastav(aktualni + 1, true);
    });
  });

  // Dvě cesty lekcí: video se rozbalí nad výklad, „Číst výklad“ ho zase zavře a přejde na text.
  const prepniVideo = (krok, otevrit) => {
    const obal = krok.querySelector('[data-video-lekce]');
    const video = obal.querySelector('video');
    obal.hidden = !otevrit;
    krok.querySelector('[data-pustit]').setAttribute('aria-expanded', String(otevrit));
    const popis = krok.querySelector('[data-pustit-text]');
    popis.textContent = otevrit ? 'Zavřít video' : popis.dataset.text;
    if (otevrit) {
      video.focus({ preventScroll: true });
      video.play().catch(() => { /* přehrání spustí čtenář */ });
    } else video.pause();
  };
  koren.querySelectorAll('[data-pustit]').forEach(b => b.addEventListener('click', () => prepniVideo(b.closest('.kur-krok'), b.getAttribute('aria-expanded') !== 'true')));
  koren.querySelectorAll('[data-cist]').forEach(b => b.addEventListener('click', () => {
    const krok = b.closest('.kur-krok');
    prepniVideo(krok, false);
    const vyklad = krok.querySelector('[data-vyklad]');
    vyklad.focus({ preventScroll: true });
    vyklad.scrollIntoView({ block: 'start' });
  }));
  if (mapa) koren.querySelectorAll('[data-mapa-pro] [data-mapa]').forEach(f => wireMapa(f, mapa));
  wireGrafiky(koren);
  wireKontrola(koren, m, t);
  wirePriklad(koren);
  // Pojmy z glosáře: první výskyt v každé lekci dostane vysvětlivku (src/glossary-inline.js).
  // Běží nad hotovým DOM, text v datech (citace map a obrázků) se nemění.
  // Obrázky mezi odstavci se na tu chvíli vyjmou, aby se pojmy neobalovaly v grafech a tabulkách.
  if (GLOSAR?.terms?.length) koren.querySelectorAll('.kur-oddil[data-gloss-scope]').forEach((el) => {
    const vyjmute = [...el.querySelectorAll(':scope > figure, :scope > .kur-graf')].map((f) => {
      const zastupce = document.createComment('obrázek');
      f.replaceWith(zastupce);
      return [zastupce, f];
    });
    try { GLOSAR.enhance(GLOSAR.terms, el); } finally { vyjmute.forEach(([z, f]) => z.replaceWith(f)); }
  });
  // Vysvětlivka se otevře i klepnutím a z klávesnice, nejen najetím myší.
  if (GLOSAR?.popover) GLOSAR.popover(GLOSAR.terms, { scopeSelector: '.kur-oddil[data-gloss-scope]' });
  if (mesto) MESTO_KOD.wireMesto(koren.querySelector('[data-mesto-pro] [data-mesto]'), mesto);
  if (LAB) koren.querySelectorAll('[data-lab]').forEach(b => LAB.wireLab(b, b.dataset.lab, { storage: storage() }));

  // Odkaz na zdroj nejdřív rozbalí seznam zdrojů, teprve pak na něj prohlížeč skočí.
  // Posluchač je na celém modulu, protože odkazy přibývají i ve vysvětleních kvízu a kontroly.
  koren.querySelector('.kur-modul').addEventListener('click', (ev) => { if (ev.target.closest('.kur-ref')) $('kurZdroje').open = true; });

  const ukazKrok = (id, { posun = true } = {}) => {
    const krokId = platnyKrok(kroky, id);
    const i = kroky.findIndex(k => k.id === krokId);
    koren.querySelectorAll('video').forEach(v => v.pause());
    koren.querySelectorAll('[data-krok-obsah]').forEach(s => { s.hidden = s.dataset.krokObsah !== krokId; });
    const stav = zapisKrok(nactiKroky(storage()), m.id, krokId);
    uloz(KLIC_KROKY, stav);
    const videne = new Set(stav[m.id].videne);
    koren.querySelectorAll('.kur-osnova a[data-krok]').forEach(a => {
      if (a.dataset.krok === krokId) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    });
    zastavky.forEach((k) => {
      const hotovo = k.typ === 'kviz' ? jeHotovo(nactiPostup(storage()), m) : videne.has(k.id) && k.id !== krokId;
      koren.querySelectorAll(`.kur-osnova-polozka[data-krok="${k.id}"], [data-tecka="${k.id}"]`).forEach((el) => {
        el.classList.toggle('kur-je-hotovo', hotovo);
        el.classList.toggle('kur-je-tady', k.id === krokId);
      });
      koren.querySelectorAll(`[data-stav="${k.id}"]`).forEach((el) => { el.textContent = hotovo ? (k.typ === 'kviz' ? ' (splněno)' : ' (projito)') : ''; });
    });
    const ted = kroky[i];
    koren.querySelector('.kur-modul').dataset.tady = krokId;
    koren.querySelector('[data-pozice]').textContent = ted.typ === 'lekce' ? `Lekce ${ted.lekce} z ${m.lekce.length}` : { prehled: 'Přehled', praxe: 'Praxe', kviz: 'Kvíz' }[ted.typ];
    koren.querySelector('.kur-osnova--lista').open = false;
    if (posun) {
      window.scrollTo(0, 0);
      koren.querySelector(`[data-krok-obsah="${krokId}"] [tabindex="-1"]`)?.focus({ preventScroll: true });
    }
    return krokId;
  };

  // Přechod mezi kroky bez načtení stránky; adresa nese krok, takže tlačítko Zpět funguje.
  prepniKrok = (id, { historie = true, posun = true } = {}) => {
    const krokId = ukazKrok(id, { posun });
    if (historie) {
      const p = new URLSearchParams(location.search);
      if (krokId === 'prehled') p.delete('k'); else p.set('k', krokId);
      history.pushState(null, '', `${location.pathname}?${p.toString()}`);
    }
    zobrazeno = location.search;
  };
  modulKroku = m.id;
  koren.querySelector('.kur-osnova--lista').addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || !ev.currentTarget.open) return;
    ev.currentTarget.open = false;
    ev.currentTarget.querySelector('summary').focus();
  });
  koren.querySelector('.kur-modul').addEventListener('click', (ev) => {
    const a = ev.target.closest('a[data-krok]');
    if (!a || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    prepniKrok(a.dataset.krok);
  });

  wireKviz(m, postup, data, t);
  // Modul složený dřív (s odpověďmi): blok certifikátu je vidět hned, nic se neposílá samo.
  if (hotovyKviz && Array.isArray(postup[m.id]?.odpovedi)) renderCertifikat(m, data, { automaticky: false });
  ukazKrok(new URLSearchParams(location.search).get('k'), { posun: false });
}

function wireKviz(m, postup, data, t) {
  const form = $('kurKviz');
  if (!form) return;
  const stav = $('kurKvizStav');
  const obal = form.closest('.kur-kviz');
  const zastavky = [...obal.querySelectorAll('.kur-kviz-zastavka')];
  const posledni = m.kviz.length - 1;
  const [zpet, dal, vyhodnotit] = ['[data-otazka-zpet]', '[data-otazka-dal]', '[data-vyhodnotit]'].map(x => form.querySelector(x));
  // Výsledek po otázkách: true, false, nebo null (nevyhodnoceno či od vyhodnocení změněno).
  let vysledky = m.kviz.map(() => null);
  let tady = 0;
  const volba = (qi) => {
    const v = form.querySelector(`input[name="q${qi}"]:checked`);
    return v ? Number(v.value) : null;
  };
  const prekresli = () => {
    const odpovezeno = m.kviz.map((_, qi) => volba(qi) !== null);
    const vyhodnoceno = vysledky.every(v => v !== null);
    m.kviz.forEach((_, qi) => {
      $(`kurOtazka-${qi}`).hidden = qi !== tady;
      const z = zastavky[qi];
      const v = vysledky[qi];
      z.classList.toggle('kur-je-tady', qi === tady);
      z.classList.toggle('kur-je-hotovo', odpovezeno[qi]);
      if (qi === tady) z.setAttribute('aria-current', 'step'); else z.removeAttribute('aria-current');
      z.setAttribute('aria-label', `Otázka ${qi + 1}${v === null ? (odpovezeno[qi] ? ', zodpovězená' : '') : v ? ', správně' : ', chybně'}`);
      z.firstElementChild.textContent = v === null ? String(qi + 1) : v ? '✓' : '✕';
    });
    obal.querySelector('[data-pozice-otazky]').textContent = `Otázka ${tady + 1} z ${m.kviz.length}`;
    zpet.hidden = tady === 0;
    dal.hidden = tady === posledni;
    // Vyhodnotit jde na poslední otázce, nebo odkudkoli, když jsou všechny zodpovězené a něco se změnilo.
    vyhodnotit.hidden = vyhodnoceno || !(tady === posledni || odpovezeno.every(Boolean));
    dal.classList.toggle('kur-tlacitko--vedlejsi', !vyhodnotit.hidden);
    obal.querySelector('.kur-kviz-pozn').hidden = vyhodnoceno;
    // Dokud kvíz není složený, další modul se nabízí jen obrysem, ať nesoutěží s otázkou.
    obal.parentElement.querySelector('.kur-dalsi')?.classList.toggle('kur-tlacitko--vedlejsi', !jeHotovo(nactiPostup(storage()), m));
  };
  const ukazOtazku = (qi, { fokus = true } = {}) => {
    tady = Math.max(0, Math.min(posledni, qi));
    prekresli();
    if (!fokus) return;
    // Fokus na volbu: čtečka přečte i otázku a šipky hned fungují.
    (form.querySelector(`input[name="q${tady}"]:checked`) || form.querySelector(`input[name="q${tady}"]`))?.focus({ preventScroll: true });
    if (obal.getBoundingClientRect().top < 0) obal.scrollIntoView({ block: 'start' });
  };
  zastavky.forEach((z, qi) => z.addEventListener('click', () => ukazOtazku(qi)));
  zpet.addEventListener('click', () => ukazOtazku(tady - 1));
  dal.addEventListener('click', () => ukazOtazku(tady + 1));
  prekresli();

  const zrusZnacky = (qi) => {
    $(`kurVysvetleni-${qi}`).hidden = true;
    const otazka = $(`kurOtazka-${qi}`);
    otazka.classList.remove('kur-otazka--vyhodnocena');
    otazka.querySelectorAll('.kur-moznost').forEach((l) => {
      l.classList.remove('kur-moznost--ok', 'kur-moznost--chyba');
      l.querySelector('[data-stav-volby]').textContent = '';
    });
  };
  form.addEventListener('change', (ev) => {
    const qi = Number(/^q(\d+)$/.exec(ev.target.name || '')?.[1]);
    if (!Number.isInteger(qi)) return;
    stav.textContent = '';
    stav.classList.remove('kur-chyba--ok');
    // Vysvětlení patřilo k předchozí volbě, u změněné otázky se schová do dalšího vyhodnocení.
    vysledky[qi] = null;
    zrusZnacky(qi);
    prekresli();
  });
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const odpovedi = m.kviz.map((_, qi) => volba(qi));
    const vysledek = vyhodnotKviz(m.kviz, odpovedi);
    if (vysledek.nezodpovezeno) {
      // Enter u rozdělaného kvízu jen posune na další otázku.
      if (tady < posledni && odpovedi[tady] !== null) { ukazOtazku(tady + 1); return; }
      stav.classList.remove('kur-chyba--ok');
      stav.textContent = `Odpovězte prosím na všechny otázky. Chybí ještě ${vysledek.nezodpovezeno}.`;
      ukazOtazku(odpovedi.findIndex(o => o === null));
      return;
    }
    vysledky = vysledek.detail.map(d => d.ok);
    vysledek.detail.forEach((d, qi) => {
      const q = m.kviz[qi];
      zrusZnacky(qi);
      const otazka = $(`kurOtazka-${qi}`);
      otazka.classList.add('kur-otazka--vyhodnocena');
      const znacka = (oi, trida, text) => {
        const l = otazka.querySelector(`[data-volba="${oi}"]`);
        l.classList.add(trida);
        l.querySelector('[data-stav-volby]').textContent = text;
      };
      znacka(q.spravne, 'kur-moznost--ok', d.ok ? '✓ Správně' : '✓ Správná odpověď');
      if (!d.ok) znacka(d.zvoleno, 'kur-moznost--chyba', '✕ Vaše volba');
      const box = $(`kurVysvetleni-${qi}`);
      box.hidden = false;
      box.className = `kur-vysvetleni ${d.ok ? 'kur-vysvetleni--ok' : 'kur-vysvetleni--chyba'}`;
      box.innerHTML = vysvetleniKvizuHtml(m, q, d.zvoleno, t);
    });
    const hotovoNyni = vysledek.spravne >= 4;
    trackNastroj('kurz', `kviz ${m.id}`);
    stav.classList.toggle('kur-chyba--ok', hotovoNyni);
    stav.textContent = `Správně ${vysledek.spravne} z ${vysledek.celkem}.${hotovoNyni ? ' Modul máte hotový.' : ' Zkuste se k výkladu vrátit a kvíz zopakovat.'}`;
    // Po vyhodnocení se ukáže první chyba, u kvízu bez chyby první otázka.
    ukazOtazku(Math.max(0, vysledky.indexOf(false)), { fokus: false });
    stav.focus({ preventScroll: true });
    if (obal.getBoundingClientRect().top < 0) obal.scrollIntoView({ block: 'start' });
    const predtim = nactiPostup(storage()) || postup;
    // Horší pokus neruší dřív složený modul ani jeho odpovědi.
    if (hotovoNyni || !jeHotovo(predtim, m)) {
      const zmena = { kviz: vysledek.spravne, datum: new Date().toISOString().slice(0, 10) };
      if (hotovoNyni) zmena.odpovedi = odpovedi;
      ulozPostup(zapisPostup(predtim, m.id, zmena));
    }
    prekresli();
    if (hotovoNyni) renderCertifikat(m, data, { automaticky: true, postupPoKvizu: zapisPostup(predtim, m.id, { kviz: vysledek.spravne, odpovedi }) });
  });
}

/* ---------- Certifikát (api/kurz-postup.js) ---------- */

// Postup z tohoto zobrazení, kdyby úložiště nešlo zapsat.
let postupVPameti = null;

function renderCertifikat(m, data, { automaticky, postupPoKvizu = null, zmenit = false } = {}) {
  const box = $('kurCert');
  if (!box) return;
  if (postupPoKvizu) postupVPameti = postupPoKvizu;
  const postup = postupPoKvizu || postupVPameti || nactiPostup(storage());
  const ucastnik = zmenit ? null : nactiUcastnika(storage());
  const certifikaty = nactiCertifikaty(storage());

  if (ucastnik) {
    box.innerHTML = `
      <section class="kur-cert" aria-labelledby="kurCertNadpis">
        <h3 id="kurCertNadpis" class="kur-cert-nadpis">Certifikát</h3>
        <p class="kur-cert-stav" id="kurCertStav" role="status" aria-live="polite"></p>
        <div class="kur-cert-odkazy" id="kurCertOdkazy"></div>
        <p class="kur-cert-akce">
          <button type="button" class="kur-tlacitko" id="kurCertPoslat"${automaticky ? ' hidden' : ''}>Poslat certifikát na ${escapeHtml(ucastnik.email)}</button>
          <button type="button" class="kur-odkaz-tlacitko" id="kurCertZmenit">Změnit jméno nebo e-mail</button>
        </p>
      </section>`;
    const odkazy = $('kurCertOdkazy');
    const ukazOdkazy = (c) => {
      const radky = [];
      if (c.moduly[m.id]) radky.push(`<a href="${escapeHtml(c.moduly[m.id])}" target="_blank" rel="noopener">Stáhnout certifikát (PDF): průběžné osvědčení k modulu ${m.cislo}</a>`);
      if (c.kurz) radky.push(`<a class="kur-cert-final" href="${escapeHtml(c.kurz)}" target="_blank" rel="noopener">Stáhnout certifikát o absolvování kurzu (PDF)</a>`);
      odkazy.innerHTML = radky.map(r => `<p>${r}</p>`).join('');
    };
    ukazOdkazy(certifikaty);
    $('kurCertZmenit').addEventListener('click', () => renderCertifikat(m, data, { automaticky: false, zmenit: true }));
    const poslat = $('kurCertPoslat');
    poslat.addEventListener('click', () => odesliCertifikat(m, data, ucastnik, postup, { stav: $('kurCertStav'), tlacitko: poslat, poUspechu: ukazOdkazy }));
    if (automaticky) odesliCertifikat(m, data, ucastnik, postup, { stav: $('kurCertStav'), tlacitko: poslat, poUspechu: ukazOdkazy });
    return;
  }

  const ulozeny = nactiUcastnika(storage());
  const jmeno = ulozeny?.jmeno || '';
  const email = ulozeny?.email || nactiText(KLIC_EMAIL);
  box.innerHTML = `
    <section class="kur-cert" aria-labelledby="kurCertNadpis">
      <h3 id="kurCertNadpis" class="kur-cert-nadpis">Certifikát</h3>
      <p>Po každém složeném kvízu vám pošleme průběžné osvědčení s tím, kolik modulů zbývá, a ${cislovkyModulu(data.moduly.length).po} certifikát o absolvování k vytištění (PDF, A4 na šířku).</p>
      <form class="kur-brana-form" id="kurCertForm" novalidate>
        <label class="kur-label" for="kurCertJmeno">Jméno a příjmení</label>
        <input class="kur-input" type="text" id="kurCertJmeno" name="jmeno" autocomplete="name" maxlength="80" required value="${escapeHtml(jmeno)}">
        <label class="kur-label" for="kurCertEmail">E-mail</label>
        <input class="kur-input" type="email" id="kurCertEmail" name="email" autocomplete="email" required value="${escapeHtml(email)}">
        <label class="kur-souhlas">
          <input type="checkbox" name="souhlas" id="kurCertSouhlas">
          <span>Chci dostat certifikát e-mailem a připomínku, když kurz nedokončím. Uložíme jméno, e-mail a postup kurzem. <a href="kurz.html#kurSoukromi" target="_blank" rel="noopener">Co o vás ukládáme</a></span>
        </label>
        ${HONEYPOT_HTML}
        <button type="submit" class="kur-tlacitko" id="kurCertPoslat">Poslat certifikát</button>
        <p class="kur-chyba" id="kurCertStav" role="status" aria-live="polite"></p>
        <div class="kur-cert-odkazy" id="kurCertOdkazy"></div>
      </form>
    </section>`;
  const form = $('kurCertForm');
  const stav = $('kurCertStav');
  form.addEventListener('input', () => { stav.textContent = ''; stav.classList.remove('kur-chyba--ok'); });
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const j = ocistiJmeno($('kurCertJmeno').value);
    const e = $('kurCertEmail').value.trim();
    if (!j) { stav.textContent = 'Zadejte prosím jméno a příjmení, jak mají být na certifikátu.'; $('kurCertJmeno').focus(); return; }
    if (!EMAIL_RE.test(e)) { stav.textContent = 'Zadejte prosím platnou e-mailovou adresu.'; $('kurCertEmail').focus(); return; }
    if (!$('kurCertSouhlas').checked) { stav.textContent = 'Bez souhlasu s uložením jména, e-mailu a postupu certifikát poslat nejde.'; $('kurCertSouhlas').focus(); return; }
    odesliCertifikat(m, data, { jmeno: j, email: e }, postup, {
      stav, tlacitko: $('kurCertPoslat'), web: readHoneypot(form),
      poUspechu: () => renderCertifikat(m, data, { automaticky: false }),
    });
  });
}

async function odesliCertifikat(m, data, ucastnik, postup, { stav, tlacitko, web = '', poUspechu }) {
  const telo = teloPostupu({ ucastnik, modulId: m.id, postup, moduly: data.moduly, web });
  if (!Array.isArray(telo.odpovedi)) {
    stav.textContent = 'Pro certifikát kvíz tohoto modulu zopakujte.';
    return;
  }
  tlacitko.disabled = true;
  tlacitko.hidden = false;
  stav.classList.remove('kur-chyba--ok');
  stav.textContent = 'Posílám certifikát…';
  let odpoved = null;
  try {
    const r = await fetch('/api/kurz-postup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(telo) });
    odpoved = await r.json().catch(() => null);
    if (!r.ok || !odpoved?.ok) throw new Error(odpoved?.message || `HTTP ${r.status}`);
  } catch (err) {
    tlacitko.disabled = false;
    tlacitko.textContent = 'Zkusit znovu';
    stav.textContent = `Certifikát se teď nepodařilo poslat. ${odpoved?.message || 'Zkuste to prosím za chvíli.'} Výsledek kvízu zůstává uložený.`;
    return;
  }
  tlacitko.disabled = false;
  if (!odpoved.hotovo) {
    stav.textContent = 'Server kvíz neuznal. Zkuste ho prosím zopakovat.';
    return;
  }
  uloz(KLIC_UCASTNIK, { jmeno: ucastnik.jmeno, email: ucastnik.email });
  const certifikaty = slucCertifikaty(nactiCertifikaty(storage()), odpoved);
  uloz(KLIC_CERTIFIKATY, certifikaty);
  poUspechu?.(certifikaty);
  // poUspechu mohl blok překreslit; stav se zapíše do aktuálního.
  const s = $('kurCertStav') || stav;
  const t = $('kurCertPoslat');
  if (odpoved.email === false) {
    // Certifikát jde stáhnout z odkazu, jen e-mail neodešel: tlačítko zůstává pro další pokus.
    s.textContent = `E-mail na ${ucastnik.email} se teď nepodařilo odeslat. Certifikát si můžete stáhnout z odkazu a odeslání zkusit znovu.`;
    if (t) { t.hidden = false; t.textContent = 'Poslat e-mail znovu'; }
    return;
  }
  s.classList.add('kur-chyba--ok');
  s.textContent = `Certifikát jsme poslali na ${ucastnik.email}.${odpoved.certifikat_kurz ? ' Máte hotový celý kurz.' : ''}`;
  if (t && nactiUcastnika(storage())) { t.hidden = true; }
  // Formulář zmizel i s tlačítkem, na kterém byl fokus.
  if (document.activeElement === document.body) { s.setAttribute('tabindex', '-1'); s.focus({ preventScroll: true }); }
}

/* ---------- Start ---------- */

/** Zmenšená patička kurzu: povinné údaje, soukromí a cesta zpět na web, bez formuláře newsletteru. */
function patickaHtml() {
  return `
    <p>Kurz <a href="index.html">HSPA Monitoru</a>. Vydavatel Josef Pavlovic, licence CC-BY 4.0. Není oficiálním portálem ministerstva zdravotnictví ani OECD.</p>
    <p>Web nepoužívá sledovací cookies. <a href="kurz.html#kurSoukromi">Co o vás kurz ukládá</a>, <a href="newsletter.html#osobni-udaje">osobní údaje a newsletter</a>.</p>
    <p class="kur-paticka-odkazy"><a href="o-projektu.html">O projektu a metodika</a> <a href="https://github.com/veritasderman-rgb/hspa/issues" target="_blank" rel="noopener">Nahlásit chybu<span class="kur-sr"> (nová záložka)</span></a> <a href="${KAFE_URL}" target="_blank" rel="noopener">Přispět ${KAFE_AMOUNT_LABEL}<span class="kur-sr"> (nová záložka)</span></a></p>`;
}

let DATA = null;
let NAZVY = null;
let zobrazeno = null;

/** Fokus na nadpis právě zobrazené části, bez dalšího posunu stránky. */
function fokusNaNadpis() {
  const h = [...$('kurObsah').querySelectorAll('h1, h2')].find(x => x.offsetParent !== null);
  if (!h) return;
  if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
  h.focus({ preventScroll: true });
}

async function zobraz() {
  zobrazeno = location.search;
  const naUvodu = !/[?&][ms]=/.test(location.search);
  document.querySelector('.kur-hlava-mapa')?.toggleAttribute('aria-current', false);
  if (naUvodu) document.querySelector('.kur-hlava-mapa')?.setAttribute('aria-current', 'page');
  const id = new URLSearchParams(location.search).get('m');
  const postup = nactiPostup(storage());
  const odemceno = jeOdemcenoUlozeno();
  const index = id ? DATA.moduly.findIndex(m => m.id === id) : -1;
  const stranka = new URLSearchParams(location.search).get('s');
  prepniKrok = null; modulKroku = null;
  if (RAMEC === null) { try { RAMEC = await nactiJson('data/kurz-ramec.json'); } catch { RAMEC = false; } }
  if (index < 0 && RAMEC && STRANKY_RAMCE.includes(stranka) && RAMEC[stranka]) {
    document.getElementById('content').classList.remove('kur-stranka--modul');
    renderRamec(stranka, DATA, odemceno);
    window.scrollTo(0, 0);
    return;
  }
  document.getElementById('content').classList.toggle('kur-stranka--modul', index >= 0 && jeOdemceno(index, odemceno));
  if (index < 0) {
    hlavicka(null);
    renderUvod(DATA, postup, odemceno);
  } else {
    if (!NAZVY) NAZVY = await nactiNazvy();
    await nactiVidea();
    if (!MAPY) { try { MAPY = await nactiJson('data/kurz-mapy.json'); } catch { MAPY = { moduly: {} }; } }
    if (!GRAFIKY) { try { GRAFIKY = await nactiJson('data/kurz-grafiky.json'); } catch { GRAFIKY = { moduly: {} }; } }
    if (LAB === null) {
      try {
        const [lab, engine] = await Promise.all([import('./kurz-lab.js'), import('./kurz-lab-engine.js')]);
        LAB = { labHtml: lab.labHtml, wireLab: lab.wireLab, labyLekce: engine.labyLekce };
      } catch { LAB = false; }
    }
    if (MESTO === null) { try { MESTO = await nactiJson('data/kurz-mesto.json'); } catch { MESTO = false; } }
    if (MESTO && MESTO.modul === DATA.moduly[index].id && jeOdemceno(index, odemceno) && MESTO_KOD === null) {
      try {
        MESTO_KOD = await import('./kurz-mesto.js');
        if (!document.querySelector('link[data-kurz-mesto-css]')) {
          const l = document.createElement('link');
          l.rel = 'stylesheet'; l.href = 'src/kurz-mesto.css'; l.dataset.kurzMestoCss = '1';
          document.head.appendChild(l);
        }
      } catch { MESTO_KOD = false; }
    }
    if (GLOSAR === null) {
      try {
        const [kod, karta, pojmy] = await Promise.all([import('./glossary-inline.js'), import('./glossary-popover.js'), nactiJson('data/glossary.json')]);
        const terms = (Array.isArray(pojmy) ? pojmy : pojmy.terms || []).filter(x => x && x.key && x.short_def);
        // Skloněné tvary a velké počáteční písmeno: bez nich by se pojem ve větě nenašel.
        GLOSAR = { enhance: kod.enhanceInlineGlossary, popover: karta.initGlossaryPopover, terms: kod.expandGlossaryAliases ? kod.expandGlossaryAliases(terms) : terms };
      } catch { GLOSAR = false; }
    }
    if (!NASTROJE) { try { NASTROJE = await nactiJson('data/kurz-nastroje.json'); } catch { NASTROJE = { moduly: {} }; } }
    renderModul(DATA, index, postup, odemceno, NAZVY);
  }
  window.scrollTo(0, 0);
}

async function init() {
  renderModuleNav('explainers', { popups: rezimPopupuKurzu(location.search, jeOdemcenoUlozeno() || platnyDarek(new URLSearchParams(location.search).get('darek'))) });
  // Prostředí kurzu nemá hlavní menu webu. renderModuleNav přesto běží: řídí vyskakovací okna, vkládá
  // značku, faviconu a údaje o vydavateli (JSON-LD); bez #moduleNav menu nevykreslí.
  initSiteSearch(); // zkratky / a Ctrl+K dál otevírají hledání na webu
  $('kurMotiv').innerHTML = themeToggleHtml();
  wireThemeToggle();
  $('siteFooter').innerHTML = patickaHtml();
  injectScrollToTop();
  try {
    DATA = await nactiJson('data/kurz.json');
  } catch (e) {
    $('kurObsah').innerHTML = renderErrorState('Kurz se nepodařilo načíst. Zkuste stránku obnovit.', e);
    return;
  }
  // Dárkový odkaz (?darek=kód) odemkne všechny moduly a z adresy zmizí,
  // aby se dál sdílel jen čistý odkaz na kurz.
  const parametry = new URLSearchParams(location.search);
  const darek = parametry.get('darek');
  let darekPrijat = false;
  if (darek !== null) {
    if (platnyDarek(darek)) { ulozOdemceno(); darekPrijat = true; }
    parametry.delete('darek');
    const zbytek = parametry.toString();
    history.replaceState(null, '', `${location.pathname}${zbytek ? `?${zbytek}` : ''}`);
  }
  // Odkazy mezi moduly kurzu se otevírají bez načtení stránky. Kotvy na
  // zdroje (#…) a odkazy mimo kurz jdou dál normálně.
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.dataset.krok || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const url = new URL(a.getAttribute('href'), location.href);
    if (url.origin !== location.origin || !/\/kurz(\.html)?$/.test(url.pathname) || url.hash) return;
    ev.preventDefault();
    history.pushState(null, '', `${url.pathname}${url.search}`);
    zobraz();
  });
  // Telefon: plovoucí tlačítko „nahoru“ překrývalo pravý dolní roh grafu nebo karty ve hře po celou dobu čtení.
  // V kurzu se proto při rolování dolů schová (třída na <body>, styl v kurz.css) a vrátí se při rolování zpět.
  let minuleY = window.scrollY;
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    if (Math.abs(y - minuleY) < 5) return;
    document.body.classList.toggle('kur-roluje-dolu', y > minuleY);
    minuleY = y;
  }, { passive: true });
  window.addEventListener('popstate', () => {
    if (location.search === zobrazeno) return;
    const p = new URLSearchParams(location.search);
    if (prepniKrok && p.get('m') && p.get('m') === modulKroku && document.querySelector('.kur-modul')) prepniKrok(p.get('k'), { historie: false });
    else zobraz();
  });
  await zobraz();
  // Obsah vzniká až po načtení, na kotvu v adrese (třeba #kurSoukromi) proto skočí kurz sám.
  if (location.hash.length > 1) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  if (darekPrijat) {
    const pruh = document.createElement('p');
    pruh.className = 'kur-darek';
    pruh.setAttribute('role', 'status');
    pruh.textContent = `Dárek je rozbalený: ${cislovkyModulu(DATA.moduly.length).vsechny} kurzu máte v tomto prohlížeči odemčených.`;
    $('kurObsah').prepend(pruh);
  }
}

init();
