// Kurz „Jak funguje české zdravotnictví“ (kurz.html).
// Bez parametru ukáže úvod a seznam modulů, s ?m=<id> jeden modul.
// Data: data/kurz.json. Čisté funkce: src/kurz-engine.js.
// První modul je volně, další se odemknou přihlášením k newsletteru
// (/api/subscribe přes src/newsletter-signup.js, zdroj „kurz“).
// Odemčení a postup drží localStorage jednoho prohlížeče; když úložiště
// nejde použít, kurz funguje dál, jen si nic nepamatuje.

import './analytics.js';
import { renderModuleNav, renderMastheadDate, renderFooter, renderErrorState } from './page-shared.js';
import { submitNewsletterSignup, HONEYPOT_HTML, readHoneypot } from './newsletter-signup.js';
import {
  escapeHtml, textSOdkazy, jeOdemceno, vyhodnotKviz, nactiPostup, zapisPostup,
  pocetHotovych, slovLekce, KLIC_ODEMCENO, KLIC_POSTUP, VOLNE_MODULY, platnyDarek, videaLekce, videoHtml,
} from './kurz-engine.js';

const $ = id => document.getElementById(id);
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

function renderUvod(data, postup, odemceno) {
  const moduly = data.moduly;
  const hotovo = pocetHotovych(postup, moduly);
  const karty = moduly.map((m, i) => {
    const otevreny = jeOdemceno(i, odemceno);
    const p = postup[m.id];
    const stav = p && typeof p.kviz === 'number'
      ? `Kvíz ${p.kviz} z ${m.kviz.length}`
      : (otevreny ? `${m.minut || 15} minut` : 'Odemkne se e-mailem');
    return `
      <li class="kur-karta${otevreny ? '' : ' kur-karta--zamek'}">
        <a href="kurz.html?m=${escapeHtml(m.id)}" class="kur-karta-odkaz">
          <span class="kur-karta-cislo">${m.cislo}</span>
          <span class="kur-karta-text">
            <span class="kur-karta-nazev">${escapeHtml(m.nazev)}</span>
            <span class="kur-karta-podtitul">${escapeHtml(m.podtitul)}</span>
          </span>
          <span class="kur-karta-stav">${escapeHtml(stav)}</span>
        </a>
      </li>`;
  }).join('');

  $('kurObsah').innerHTML = `
    <section class="kur-uvod" aria-labelledby="kurNadpis">
      <p class="kur-kicker">Kurz zdarma · ${moduly.length} modulů po čtvrthodině</p>
      <h1 id="kurNadpis" class="kur-h1">Jak funguje české zdravotnictví</h1>
      <p class="kur-perex">Kurz pro lidi, kteří se zdravotnictvím pracují zvenku i zevnitř: vedení nemocnic a ambulancí, úředníky krajů a obcí, zastupitele, asistenty poslanců, novináře a neziskovky. Učebnice popisuje, jak má systém fungovat. Tady jde o to, jak funguje doopravdy: kudy jdou peníze, kdo co rozhoduje a kde jsou slabá místa. Každé číslo má odkaz na primární zdroj.</p>
      <ul class="kur-fakta">
        <li>Každý modul: výklad, klíčová čísla, častý omyl, jedna kauza jako příklad, co si vzít do praxe a kvíz o pěti otázkách.</li>
        <li>${VOLNE_MODULY === 1 ? 'První modul je volně' : `Prvních ${VOLNE_MODULY} modulů je volně`}. Ostatní odemknete e-mailem, na který vám pak bude chodit newsletter Skóre zdravotnictví. Odhlásit se dá jedním klikem.</li>
        <li>Postup si pamatuje váš prohlížeč, nikam ho neposíláme.</li>
      </ul>
      ${hotovo ? `<p class="kur-postup" role="status">Máte hotovo ${hotovo} z ${moduly.length} modulů.</p>` : ''}
    </section>
    <ol class="kur-karty" aria-label="Moduly kurzu">${karty}</ol>
    ${odemceno ? '' : branaHtml('uvod')}
    ${oKurzuHtml(data)}`;
  if (!odemceno) wireBrana('uvod', () => renderUvod(data, nactiPostup(storage()), true));
}

function oKurzuHtml(data) {
  return `
    <section class="kur-o" aria-labelledby="kurONadpis">
      <h2 id="kurONadpis" class="kur-h2">Kdo kurz připravil</h2>
      <p>Texty připravila redakce HSPA Monitoru, kterou tvoří AI, z veřejných primárních zdrojů: zákonů, vyhlášek, dat ÚZIS, ČSÚ, SÚKL, výročních zpráv pojišťoven a kontrol NKÚ. Za obsah odpovídá vydavatel Josef Pavlovic. Kurz se drží stejných pravidel jako zbytek webu: co není ověřené z primárního zdroje, v textu není, a jména lidí uvádíme jen u pravomocně odsouzených.</p>
      <p>Stav k ${escapeHtml(formatDatum(data.aktualizovano))}. Úhrady a čísla se mění každý rok, kurz proto procházíme jednou ročně po vydání úhradové vyhlášky. Najdete-li chybu, napište nám přes <a href="o-projektu.html">stránku O projektu</a>, opravíme ji do 48 hodin.</p>
    </section>`;
}

function formatDatum(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : String(iso || '');
}

/* ---------- Brána (přihlášení k newsletteru) ---------- */

function branaHtml(kde) {
  return `
    <section class="kur-brana" aria-labelledby="kurBrana-${kde}">
      <h2 id="kurBrana-${kde}" class="kur-h2">Odemkněte všech osm modulů</h2>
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
    stav.classList.add('kur-chyba--ok');
    stav.textContent = `Kurz je odemčený. ${vysledek.message}`;
    setTimeout(poOdemceni, 900);
  });
}

/* ---------- Modul ---------- */

let VIDEA = null;
function videaHtml(modulId, lekce) {
  const vs = videaLekce(VIDEA, modulId, lekce);
  if (!vs.length) return '';
  return `<div class="kur-videa" aria-label="Videa k lekci"><p class="kur-videa-nadpis">${vs.length === 1 ? 'Video k lekci' : 'Videa k lekci'}</p>${vs.map(videoHtml).join('')}</div>`;
}

function renderModul(data, index, postup, odemceno, nazvy) {
  const m = data.moduly[index];
  const predchozi = data.moduly[index - 1];
  const dalsi = data.moduly[index + 1];
  hlavicka(m.nazev);
  const zdrojIds = (m.zdroje || []).map(z => z.id);
  const t = s => textSOdkazy(s, m.id, zdrojIds);

  const navigace = `
    <nav class="kur-strankovani" aria-label="Moduly kurzu">
      ${predchozi ? `<a href="kurz.html?m=${escapeHtml(predchozi.id)}">← ${predchozi.cislo}. ${escapeHtml(predchozi.nazev)}</a>` : '<a href="kurz.html">← Přehled kurzu</a>'}
      ${dalsi ? `<a href="kurz.html?m=${escapeHtml(dalsi.id)}">${dalsi.cislo}. ${escapeHtml(dalsi.nazev)} →</a>` : '<a href="kurz.html">Přehled kurzu →</a>'}
    </nav>`;

  const zahlavi = `
    <header class="kur-modul-hlava">
      <p class="kur-kicker"><a href="kurz.html">Kurz</a> · Modul ${m.cislo} z ${data.moduly.length} · asi ${m.minut || Math.max(10, Math.round(slovLekce(m) / 200))} minut</p>
      <h1 class="kur-h1">${escapeHtml(m.nazev)}</h1>
      <p class="kur-perex">${escapeHtml(m.podtitul)}</p>
    </header>`;

  if (!jeOdemceno(index, odemceno)) {
    $('kurObsah').innerHTML = `${zahlavi}
      <section class="kur-cile" aria-label="Co se v modulu naučíte">
        <h2 class="kur-h3">Co se v modulu naučíte</h2>
        <ul>${(m.cile || []).map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
      </section>
      ${branaHtml('modul')}
      ${navigace}`;
    wireBrana('modul', () => renderModul(data, index, nactiPostup(storage()), true, nazvy));
    return;
  }

  const cisla = (m.klicova_cisla || []).map(k => `
    <div class="kur-cislo">
      <div class="kur-cislo-hodnota">${escapeHtml(k.hodnota)}</div>
      <div class="kur-cislo-popis">${escapeHtml(k.popis)} ${t(`[${k.zdroj}]`)}</div>
    </div>`).join('');

  const lekce = (m.lekce || []).map((o, i) => `
    <section class="kur-oddil" aria-labelledby="${escapeHtml(m.id)}-oddil-${i}">
      <h2 class="kur-h2" id="${escapeHtml(m.id)}-oddil-${i}">${escapeHtml(o.nadpis)}</h2>
      ${(o.odstavce || []).map(p => `<p>${t(p)}</p>`).join('')}
      ${videaHtml(m.id, i + 1)}
    </section>`).join('');

  const omyly = (m.omyly || []).length ? `
    <section class="kur-omyly" aria-labelledby="${escapeHtml(m.id)}-omyly">
      <h2 class="kur-h2" id="${escapeHtml(m.id)}-omyly">Časté omyly</h2>
      <dl>${m.omyly.map(o => `
        <dt><span class="kur-omyl-stitek">Omyl</span> ${escapeHtml(o.omyl)}</dt>
        <dd><span class="kur-omyl-stitek kur-omyl-stitek--realita">Jak to je</span> ${t(o.realita)}${o.zdroj ? ` ${t(`[${o.zdroj}]`)}` : ''}</dd>`).join('')}
      </dl>
    </section>` : '';

  const pripad = m.pripad ? `
    <section class="kur-pripad" aria-labelledby="${escapeHtml(m.id)}-pripad">
      <p class="kur-kicker">Případ z Kauzovníku</p>
      <h2 class="kur-h2" id="${escapeHtml(m.id)}-pripad">${escapeHtml(m.pripad.nadpis)}</h2>
      ${String(m.pripad.text || '').split(/\n\n+/).map(p => `<p>${t(p)}</p>`).join('')}
      <p class="kur-pripad-lekce"><strong>Co z toho plyne:</strong> ${t(m.pripad.lekce)}</p>
      ${m.pripad.kauza_id ? `<p><a href="kauzy.html#${escapeHtml(m.pripad.kauza_id)}">Celá kauza s časovou osou a zdroji v Kauzovníku →</a></p>` : ''}
    </section>` : '';

  const praxe = `
    <section class="kur-praxe" aria-labelledby="${escapeHtml(m.id)}-praxe">
      <h2 class="kur-h2" id="${escapeHtml(m.id)}-praxe">Co s tím v praxi</h2>
      <div class="kur-praxe-mrizka">
        ${SKUPINY.map(([klic, nazev]) => `
          <div class="kur-praxe-sloupec">
            <h3 class="kur-h3">${nazev}</h3>
            <ul>${(m.v_praxi?.[klic] || []).map(v => `<li>${escapeHtml(v)}</li>`).join('')}</ul>
          </div>`).join('')}
      </div>
    </section>`;

  const kviz = `
    <section class="kur-kviz" aria-labelledby="${escapeHtml(m.id)}-kviz">
      <h2 class="kur-h2" id="${escapeHtml(m.id)}-kviz">Kvíz</h2>
      <p>Pět otázek k modulu. Výsledek uvidíte hned i s vysvětlením.</p>
      <form id="kurKviz" novalidate>
        ${(m.kviz || []).map((q, qi) => `
          <fieldset class="kur-otazka" id="kurOtazka-${qi}">
            <legend>${qi + 1}. ${escapeHtml(q.otazka)}</legend>
            ${q.moznosti.map((mo, oi) => `
              <label class="kur-moznost">
                <input type="radio" name="q${qi}" value="${oi}"> ${escapeHtml(mo)}
              </label>`).join('')}
            <p class="kur-vysvetleni" id="kurVysvetleni-${qi}" hidden></p>
          </fieldset>`).join('')}
        <button type="submit" class="kur-tlacitko">Vyhodnotit</button>
        <p class="kur-chyba" id="kurKvizStav" role="status" aria-live="polite"></p>
      </form>
    </section>`;

  const odkazyNa = (ids, mapa, href) => (ids || [])
    .map(id => `<li><a href="${href(id)}">${escapeHtml(mapa.get(id) || id)}</a></li>`).join('');
  const nav = m.navazujici || {};
  const navazujici = `
    <section class="kur-navazujici" aria-labelledby="${escapeHtml(m.id)}-dal">
      <h2 class="kur-h2" id="${escapeHtml(m.id)}-dal">Kam dál na webu</h2>
      <div class="kur-navazujici-mrizka">
        ${nav.explainers?.length ? `<div><h3 class="kur-h3">Vysvětlení</h3><ul>${odkazyNa(nav.explainers, nazvy.explainers, id => `jak-funguje.html?id=${encodeURIComponent(id)}`)}</ul></div>` : ''}
        ${nav.indikatory?.length ? `<div><h3 class="kur-h3">Indikátory</h3><ul>${odkazyNa(nav.indikatory, nazvy.indikatory, id => `indicator.html?id=${encodeURIComponent(id)}`)}</ul></div>` : ''}
        ${nav.clanky?.length ? `<div><h3 class="kur-h3">Články</h3><ul>${odkazyNa(nav.clanky, nazvy.clanky, id => `${encodeURIComponent(id)}.html`)}</ul></div>` : ''}
        ${nav.kauzy?.length ? `<div><h3 class="kur-h3">Kauzy</h3><ul>${odkazyNa(nav.kauzy, nazvy.kauzy, id => `kauzy.html#${encodeURIComponent(id)}`)}</ul></div>` : ''}
      </div>
    </section>`;

  const zdroje = `
    <section class="kur-zdroje" aria-labelledby="${escapeHtml(m.id)}-zdroje">
      <h2 class="kur-h2" id="${escapeHtml(m.id)}-zdroje">Zdroje</h2>
      <ol>${(m.zdroje || []).map(z => `
        <li id="${escapeHtml(m.id)}-zdroj-${z.id}" value="${z.id}">
          <a href="${escapeHtml(z.url)}" target="_blank" rel="noopener">${escapeHtml(z.titul)}</a>${z.typ === 'sekundarni' ? ' <span class="kur-typ">sekundární</span>' : ''}
        </li>`).join('')}
      </ol>
      <p class="kur-overeno">Ověřeno k ${escapeHtml(formatDatum(m.overeno || data.aktualizovano))}. Připravila AI redakce HSPA Monitoru, vydavatel Josef Pavlovic. Chybu nahlaste přes <a href="o-projektu.html">O projektu</a>.</p>
    </section>`;

  $('kurObsah').innerHTML = `
    ${zahlavi}
    <section class="kur-cile" aria-label="Co se v modulu naučíte">
      <h2 class="kur-h3">Cíle modulu</h2>
      <ul>${(m.cile || []).map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
    </section>
    ${cisla ? `<div class="kur-cisla" aria-label="Klíčová čísla">${cisla}</div>` : ''}
    ${lekce}
    ${omyly}
    ${pripad}
    ${praxe}
    ${kviz}
    ${navazujici}
    ${zdroje}
    ${navigace}`;

  wireKviz(m, postup);
}

function wireKviz(m, postup) {
  const form = $('kurKviz');
  if (!form) return;
  const stav = $('kurKvizStav');
  form.addEventListener('change', () => { stav.textContent = ''; });
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const odpovedi = m.kviz.map((_, qi) => {
      const v = form.querySelector(`input[name="q${qi}"]:checked`);
      return v ? Number(v.value) : null;
    });
    const vysledek = vyhodnotKviz(m.kviz, odpovedi);
    if (vysledek.nezodpovezeno) {
      const prvni = odpovedi.findIndex(o => o === null);
      stav.textContent = `Odpovězte prosím na všechny otázky. Chybí ještě ${vysledek.nezodpovezeno}.`;
      form.querySelector(`input[name="q${prvni}"]`)?.focus();
      return;
    }
    vysledek.detail.forEach((d, qi) => {
      const q = m.kviz[qi];
      const box = $(`kurVysvetleni-${qi}`);
      const zdrojIds = (m.zdroje || []).map(z => z.id);
      box.hidden = false;
      box.className = `kur-vysvetleni ${d.ok ? 'kur-vysvetleni--ok' : 'kur-vysvetleni--chyba'}`;
      box.innerHTML = `<strong>${d.ok ? 'Správně.' : `Správně je: ${escapeHtml(q.moznosti[q.spravne])}.`}</strong> ${textSOdkazy(q.vysvetleni, m.id, zdrojIds)}`;
    });
    stav.classList.add('kur-chyba--ok');
    stav.textContent = `Správně ${vysledek.spravne} z ${vysledek.celkem}.${vysledek.spravne >= 4 ? ' Modul máte hotový.' : ' Zkuste se k výkladu vrátit a kvíz zopakovat.'}`;
    const dalsiPostup = zapisPostup(nactiPostup(storage()) || postup, m.id, { kviz: vysledek.spravne, datum: new Date().toISOString().slice(0, 10) });
    ulozPostup(dalsiPostup);
  });
}

/* ---------- Start ---------- */

let DATA = null;
let NAZVY = null;
let zobrazeno = null;

async function zobraz() {
  zobrazeno = location.search;
  const id = new URLSearchParams(location.search).get('m');
  const postup = nactiPostup(storage());
  const odemceno = jeOdemcenoUlozeno();
  const index = id ? DATA.moduly.findIndex(m => m.id === id) : -1;
  if (index < 0) {
    hlavicka(null);
    renderUvod(DATA, postup, odemceno);
  } else {
    if (!NAZVY) NAZVY = await nactiNazvy();
    if (!VIDEA) { try { VIDEA = await nactiJson('data/kurz-videa.json'); } catch { VIDEA = { videa: [] }; } }
    renderModul(DATA, index, postup, odemceno, NAZVY);
  }
  window.scrollTo(0, 0);
}

async function init() {
  renderModuleNav('explainers');
  renderMastheadDate();
  renderFooter();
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
  $('kurObsah').addEventListener('click', (ev) => {
    const a = ev.target.closest('a[href]');
    if (!a || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const url = new URL(a.getAttribute('href'), location.href);
    if (url.origin !== location.origin || !/\/kurz(\.html)?$/.test(url.pathname) || url.hash) return;
    ev.preventDefault();
    history.pushState(null, '', `${url.pathname}${url.search}`);
    zobraz();
  });
  window.addEventListener('popstate', () => { if (location.search !== zobrazeno) zobraz(); });
  await zobraz();
  if (darekPrijat) {
    const pruh = document.createElement('p');
    pruh.className = 'kur-darek';
    pruh.setAttribute('role', 'status');
    pruh.textContent = 'Dárek je rozbalený: všech osm modulů kurzu máte v tomto prohlížeči odemčených.';
    $('kurObsah').prepend(pruh);
  }
}

init();
