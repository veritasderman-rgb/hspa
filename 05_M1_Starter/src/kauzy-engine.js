// Kauzovník (kauzy.html) — čisté funkce bez DOM: popisky, filtr, skupiny stavů,
// histogram a HTML karta kauzy. Používá je src/kauzy.js v prohlížeči
// i scripts/build-kauzy.js pro statický prerender (crawlery, noscript).
//
// Redakční pravidlo jmen (hlídá tests/kauzy.test.js): jméno je jen v poli
// `jmeno_verejne` u aktérů s procesním stavem pravomocně_odsouzen nebo
// dohoda_o_vině_schválena (a u netrestních stran sporu, např. firem).
// Renderer jméno nikdy neskládá sám — vypisuje jen `verejne_oznaceni`.

export const KATEGORIE = {
  zakazky_korupce: 'Zakázky a korupce',
  pojistovny_financovani: 'Pojišťovny a peníze',
  arbitraze_spory: 'Arbitráže a spory',
  it_digitalizace: 'IT a digitalizace',
  bezpecnost_kyber: 'Kyberútoky a bezpečnost',
  leky_farmacie: 'Léky',
  covid: 'Covid-19',
  krize_verejneho_zdravi: 'Krize veřejného zdraví',
  systemova_krize: 'Systémové krize a politika',
  lidska_prava_etika: 'Lidská práva a etika',
  jine: 'Ostatní',
};

export const STAV_KAUZY = {
  'prověřování': 'Policie prověřuje, bez obvinění',
  'odloženo': 'Policie věc odložila',
  'vyšetřování': 'Vyšetřování',
  'před_soudem': 'Před soudem',
  'nepravomocně_rozhodnuto': 'Nepravomocně rozhodnuto',
  'pravomocně_uzavřeno': 'Pravomocně uzavřeno',
  'částečně_uzavřeno': 'Částečně uzavřeno',
  'arbitráž_spor_probíhá': 'Spor stále běží',
  'netrestní_uzavřeno': 'Mimo trestní řízení, uzavřeno',
  'netrestní_trvá': 'Mimo trestní řízení, trvá',
};

export const STAV_AKTERA = {
  'prověřování': 'prověřování',
  'věc_odložena': 'věc odložena bez obvinění',
  'obviněn': 'obviněn',
  'obžalován': 'obžalován',
  'nepravomocně_odsouzen': 'nepravomocně odsouzen',
  'pravomocně_odsouzen': 'pravomocně odsouzen',
  'dohoda_o_vině_schválena': 'dohoda o vině schválena soudem',
  'zproštěn_nepravomocně': 'zproštěn (nepravomocně)',
  'zproštěn_pravomocně': 'pravomocně zproštěn',
  'stíhání_zastaveno': 'stíhání zastaveno',
  'podmíněně_zastaveno': 'stíhání podmíněně zastaveno',
  'zemřel_před_rozhodnutím': 'zemřel před rozhodnutím',
  'netrestní_role': 'mimo trestní řízení',
};

/** Stavy aktéra, u kterých smí být jméno veřejně. */
export const STAVY_SE_JMENEM = new Set(['pravomocně_odsouzen', 'dohoda_o_vině_schválena', 'netrestní_role']);

/** Hrubá skupina pro filtr „Jak to dopadlo“. */
export function skupinaStavu(stav) {
  if (stav === 'pravomocně_uzavřeno') return 'uzavreno';
  if (stav === 'částečně_uzavřeno') return 'castecne';
  if (stav === 'netrestní_uzavřeno' || stav === 'netrestní_trvá' || stav === 'odloženo') return 'netrestni';
  return 'bezi';
}

/** Tón štítku stavu aktéra: vina / bez viny / běží / neutrální. */
export function tonAktera(stav) {
  if (stav === 'pravomocně_odsouzen' || stav === 'dohoda_o_vině_schválena') return 'vina';
  if (stav === 'zproštěn_pravomocně' || stav === 'zproštěn_nepravomocně' || stav === 'stíhání_zastaveno' || stav === 'podmíněně_zastaveno' || stav === 'věc_odložena') return 'bezviny';
  if (stav === 'netrestní_role' || stav === 'zemřel_před_rozhodnutím') return 'neutral';
  return 'bezi';
}

/** Desetiletí kauzy (90. léta zahrnují i starší počátky). */
export function desetileti(k) {
  const r = Math.max(Number(k.rok_od) || 1990, 1990);
  return Math.min(Math.floor(r / 10) * 10, 2020);
}

const bezDiakritiky = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Text, ve kterém hledá fulltext (bez interních polí — v datech žádná nejsou). */
export function hledatelnyText(k) {
  return bezDiakritiky([
    k.nazev, k.shrnuti, k.kraj, (k.instituce ?? []).join(' '), (k.stitky ?? []).join(' '),
    KATEGORIE[k.kategorie], k.systemova_lekce,
    (k.akteri ?? []).map(a => `${a.verejne_oznaceni ?? ''} ${a.funkce ?? ''}`).join(' '),
  ].join(' '));
}

/**
 * Filtr a řazení. filtr = { q, kat:Set|Array, dek, stav, zav, razeni }.
 */
export function filtrujKauzy(kauzy, filtr = {}) {
  const q = bezDiakritiky(filtr.q ?? '').trim();
  const slova = q ? q.split(/\s+/) : [];
  const kat = new Set(filtr.kat ?? []);
  const zav = Number(filtr.zav) || 0;
  const vysledek = kauzy.filter(k => {
    if (kat.size && !kat.has(k.kategorie)) return false;
    if (filtr.dek && desetileti(k) !== Number(filtr.dek)) return false;
    if (filtr.stav && skupinaStavu(k.stav_kauzy) !== filtr.stav) return false;
    if (zav && (Number(k.zavaznost) || 0) < zav) return false;
    if (slova.length) {
      const t = hledatelnyText(k);
      if (!slova.every(s => t.includes(s))) return false;
    }
    return true;
  });
  const chrono = (a, b) => (a.rok_od ?? 0) - (b.rok_od ?? 0) || String(a.id).localeCompare(String(b.id));
  if (filtr.razeni === 'chrono-desc') vysledek.sort((a, b) => -chrono(a, b));
  else if (filtr.razeni === 'zavaznost') vysledek.sort((a, b) => (b.zavaznost ?? 0) - (a.zavaznost ?? 0) || -chrono(a, b));
  else vysledek.sort(chrono);
  return vysledek;
}

/** Počty kauz podle roku začátku (1989/1990 … 2026). */
export function histogram(kauzy, od = 1990, do_ = 2026) {
  const roky = [];
  for (let r = od; r <= do_; r++) roky.push({ rok: r, n: 0 });
  for (const k of kauzy) {
    const r = Math.min(Math.max(Number(k.rok_od) || od, od), do_);
    roky[r - od].n += 1;
  }
  return roky;
}

export function souhrn(kauzy) {
  const s = { celkem: kauzy.length, uzavreno: 0, castecne: 0, bezi: 0, netrestni: 0 };
  for (const k of kauzy) s[skupinaStavu(k.stav_kauzy)] += 1;
  return s;
}

const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
const MESICE_1 = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];

/** „2019-06-21“ → „21. června 2019“, „2019-06“ → „červen 2019“, „2019“ → „2019“. */
export function fmtDatum(d) {
  const m = String(d ?? '').match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/);
  if (!m) return String(d ?? '');
  const [, y, mo, da] = m;
  if (da) return `${Number(da)}. ${MESICE[Number(mo) - 1]} ${y}`;
  if (mo) return `${MESICE_1[Number(mo) - 1]} ${y}`;
  return y;
}

export function obdobiText(k) {
  const o = k.obdobi ?? {};
  const od = o.od ? String(o.od) : (k.rok_od ? String(k.rok_od) : '');
  const doo = o.do ? String(o.do) : '';
  if (od && doo && od !== doo) return `${od}–${doo}`;
  if (od && !doo) return `od ${od}`;
  return od || doo;
}

export function fmtKc(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '';
  if (n >= 1e9) return `${(n / 1e9).toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} mld. Kč`;
  if (n >= 1e6) return `${(n / 1e6).toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} mil. Kč`;
  return `${n.toLocaleString('cs-CZ')} Kč`;
}

const isUrl = u => /^https?:\/\//i.test(String(u ?? ''));

function odkaz(url, text, esc) {
  return isUrl(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text);
}

function domena(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

/**
 * HTML karta jedné kauzy (<details>). `opts.esc` = escapeHtml, `opts.nazvy`
 * = Map id → název (pro související kauzy), `opts.otevrena`.
 */
export function renderKarta(k, { esc, nazvy = new Map(), otevrena = false, tagNazvy = new Map(), kratka = false } = {}) {
  const zav = Math.max(0, Math.min(5, Number(k.zavaznost) || 0));
  const tecky = `<span class="kz-zav" title="Závažnost ${zav} z 5" aria-label="Závažnost ${zav} z 5">${'<i class="on"></i>'.repeat(zav)}${'<i></i>'.repeat(5 - zav)}</span>`;
  const sk = skupinaStavu(k.stav_kauzy);
  const akteri = (k.akteri ?? []).map(a => {
    const ton = tonAktera(a.procesni_stav);
    return `<li class="kz-akter kz-ton-${ton}">
        <span class="kz-akter-kdo">${esc(a.verejne_oznaceni || a.funkce || '')}</span>
        <span class="kz-akter-stav">${esc(STAV_AKTERA[a.procesni_stav] ?? a.procesni_stav ?? '')}${a.datum_stavu ? ` · ${esc(fmtDatum(a.datum_stavu))}` : ''}</span>
        ${a.trest ? `<span class="kz-akter-trest">${esc(a.trest)}</span>` : ''}
        ${isUrl(a.zdroj) ? `<a class="kz-akter-zdroj" href="${esc(a.zdroj)}" target="_blank" rel="noopener">zdroj: ${esc(domena(a.zdroj))}</a>` : ''}
      </li>`;
  }).join('');
  const osa = (k.casova_osa ?? []).map(c => `<li><time>${esc(fmtDatum(c.datum))}</time><span>${esc(c.udalost ?? '')}${isUrl(c.zdroj) ? ` <a class="kz-osa-zdroj" href="${esc(c.zdroj)}" target="_blank" rel="noopener" aria-label="zdroj">↗</a>` : ''}</span></li>`).join('');
  const zdroje = (k.zdroje ?? []).map(z => `<li>${odkaz(z.url, z.titul || z.url, esc)}<span class="kz-meta">${esc([z.medium, z.datum ? fmtDatum(z.datum) : ''].filter(Boolean).join(' · '))}</span></li>`).join('');
  const souv = (k.souvisejici ?? []).filter(s => nazvy.has(s)).map(s => `<a class="kz-souv" href="#${esc(s)}" data-kz-otevri="${esc(s)}">${esc(nazvy.get(s))}</a>`).join('');
  const tagy = (k.hlasy_tagy ?? []).map(t => `<a class="kz-tag-hlasy" href="hlasy-tema.html?tag=${encodeURIComponent(t)}">${esc(tagNazvy.get(t) ?? t)}</a>`).join('');
  const skoda = fmtKc(k.skoda_kc);
  return `<details class="kz-karta kz-sk-${sk}" id="${esc(k.id)}"${otevrena ? ' open' : ''}>
  <summary>
    <span class="kz-roky">${esc(obdobiText(k))}</span>
    <span class="kz-hlava">
      <span class="kz-nazev">${esc(k.nazev)}</span>
      <span class="kz-stitky">
        <span class="kz-kat">${esc(KATEGORIE[k.kategorie] ?? k.kategorie)}</span>
        <span class="kz-stav kz-stav-${sk}">${esc(STAV_KAUZY[k.stav_kauzy] ?? k.stav_kauzy)}</span>
        ${tecky}
      </span>
      <span class="kz-shrnuti">${esc(k.shrnuti)}</span>
    </span>
  </summary>
  ${kratka ? `<div class="kz-detail"><p>${esc(k.systemova_lekce)}</p></div>` : `<div class="kz-detail">
    <div class="kz-lekce">
      <span class="kz-k">Co kauza ukázala o systému</span>
      <p>${esc(k.systemova_lekce)}</p>
      ${k.zmeny_po_kauze ? `<span class="kz-k">Co se po ní změnilo</span><p>${esc(k.zmeny_po_kauze)}</p>` : ''}
    </div>
    <dl class="kz-fakta">
      ${(k.instituce ?? []).length ? `<div><dt>Instituce</dt><dd>${esc(k.instituce.join(', '))}</dd></div>` : ''}
      ${k.kraj ? `<div><dt>Kraj</dt><dd>${esc(k.kraj)}</dd></div>` : ''}
      ${skoda ? `<div><dt>Částka</dt><dd>${esc(skoda)}${k.skoda_poznamka ? `<span class="kz-meta">${esc(k.skoda_poznamka)}</span>` : ''}</dd></div>` : (k.skoda_poznamka ? `<div><dt>Rozsah</dt><dd>${esc(k.skoda_poznamka)}</dd></div>` : '')}
      ${k.politicky_kontext ? `<div><dt>Časové zařazení</dt><dd>${esc(k.politicky_kontext)}</dd></div>` : ''}
    </dl>
    ${akteri ? `<div class="kz-blok"><span class="kz-k">Kdo a jak to dopadlo</span><ul class="kz-akteri">${akteri}</ul></div>` : ''}
    ${osa ? `<div class="kz-blok"><span class="kz-k">Časová osa</span><ol class="kz-osa">${osa}</ol></div>` : ''}
    ${k.nejistoty ? `<div class="kz-blok kz-nevime"><span class="kz-k">Co nevíme</span><p>${esc(k.nejistoty)}</p></div>` : ''}
    ${(souv || tagy) ? `<div class="kz-blok kz-vazby">${souv ? `<span class="kz-k">Související kauzy</span><p>${souv}</p>` : ''}${tagy ? `<span class="kz-k">Co se k tomu píše teď</span><p>${tagy}</p>` : ''}</div>` : ''}
    ${zdroje ? `<div class="kz-blok"><span class="kz-k">Zdroje</span><ul class="kz-zdroje">${zdroje}</ul></div>` : ''}
    <p class="kz-pata"><span class="kz-meta">Ověřeno ${esc(fmtDatum(k.overeno))} · závažnost ${zav}/5${k.zavaznost_zduvodneni ? `: ${esc(k.zavaznost_zduvodneni)}` : ''}</span>
      <button type="button" class="kz-kopiruj" data-kz-kopiruj="${esc(k.id)}">Odkaz na kauzu</button></p>
  </div>`}
</details>`;
}
