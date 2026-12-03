// Stránka hlasy.html — „Zdravotnictví dnes“: denní přehled titulků (data/hlasy-debaty.json)
// a Hlasy ze zdravotnictví (texty, ke kterým máme data).
// Čte data/hlasy.json (osoby, zdroje, záznamy), data/indicators.json (živé
// hodnoty indikátorů k tématu) a data/articles.json (jen vydané články).
// Schéma a pravidla: docs/metodika-barometr.md § 8, ingest/validate-hlasy.js.

import { escapeHtml, isArticleVisible, renderModuleNav, renderMastheadDate, renderRelatedTools } from './page-shared.js';
import { kresba, kresbaOsoby, kresbyDefs, inicialy } from './hlasy-kresby.js';

// Stejné popisky verdiktů jako v Ověřovně (src/barometr.js). Kopie, ne import:
// barometr.js při načtení spouští vlastní init stránky Barometr.
const VERDIKT_LABELS = {
  sedi_s_daty:        { label: 'Sedí s daty',        cls: 'bar-badge-good' },
  nesedi:             { label: 'Nesedí s daty',      cls: 'bar-badge-bad' },
  zavadejici_kontext: { label: 'Zavádějící kontext', cls: 'bar-badge-warn' },
  neoveritelne:       { label: 'Neověřitelné',       cls: 'bar-badge-neutral' },
};

// Piktogramy: vlastní čárové SVG (24 × 24, barva textu). Cizí obrázky nepřebíráme.
const IKONY = {
  vahy: '<path d="M12 3v18M7 21h10M5 7h14"/><path d="M5 7l-3 7a3 3 0 0 0 6 0L5 7zM19 7l-3 7a3 3 0 0 0 6 0l-3-7z"/>',
  mince: '<circle cx="9" cy="9" r="6"/><path d="M14.5 10.2a6 6 0 1 1-4.3 4.3M9 6.8v4.4M7.4 9h3.2"/>',
  lide: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17.5" cy="9" r="2.4"/><path d="M16 14.3c2.8.2 5 2.6 5 5.7"/>',
  kapsle: '<g transform="rotate(-40 12 12)"><rect x="3" y="8" width="18" height="8" rx="4"/><path d="M12 8v8"/></g>',
  stit: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z"/><path d="M9 12l2.2 2.2L15.2 10"/>',
  nemocnice: '<rect x="4" y="4" width="16" height="17" rx="1"/><path d="M12 7.5v5M9.5 10h5M9.5 21v-4h5v4"/>',
  hlava: '<path d="M12 3a7 7 0 0 0-7 7c0 2.3 1.1 4.3 2.8 5.6V21h7v-3h2a1 1 0 0 0 1-1v-3l2-1-2-3.5A7 7 0 0 0 12 3z"/><path d="M9.5 9.5a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
  glob: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>',
  tecky: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
  noviny: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2V5z"/><path d="M17 9h3v8a2 2 0 0 1-2 2M7.5 9h6M7.5 12.5h6M7.5 16h4"/>',
  mikrofon: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>',
  osoba: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7"/>',
  citat: '<path d="M5 17c2.5-1 3.5-3 3.5-6H5V6h5v5c0 4-1.8 6.3-5 7zM14 17c2.5-1 3.5-3 3.5-6H14V6h5v5c0 4-1.8 6.3-5 7z"/>',
  kalendar: '<rect x="4" y="5" width="16" height="15" rx="1.5"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  ven: '<path d="M14 5h5v5M19 5l-8 8M11 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-5"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="1.5"/><path d="M16 10.5l5-3v9l-5-3"/>',
  snemovna: '<path d="M4 20h16M6 20v-7M10 20v-7M14 20v-7M18 20v-7M4 13h16M6 13a6 6 0 0 1 12 0M12 7V4"/>',
  hvezda: '<path d="M12 4l2.3 5 5.4.6-4 3.700 1.1 5.4L12 16l-4.8 2.700 1.1-5.4-4-3.700 5.4-.6z"/>',
  stitek: '<path d="M4 4h7l9 9-7 7-9-9V4z"/><circle cx="8" cy="8" r="1.2"/>',
  graf: '<path d="M4 20h16M7 20v-6M12 20V8M17 20v-9"/>',
  text: '<path d="M6 3h9l4 4v14H6V3z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>',
};

/** Piktogram podle názvu; dekorativní (aria-hidden), popisek nese text vedle. */
export function ikona(nazev, cls = '') {
  return `<svg class="nv-ik${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${IKONY[nazev] ?? IKONY.tecky}</svg>`;
}

// Kreslené portréty (data/hlasy-portrety.json): id osob, které mají obrázek
// v assets/hlasy/portrety/. Ostatní dostanou monogram na kresbě své instituce.
let portrety = new Set();
export function nastavPortrety(ids) { portrety = new Set(ids ?? []); }

let budovy = new Map();
/** Budovy institucí z manifestu: klíčem je id zdroje, který v nich sídlí. */
export function nastavBudovy(seznam) { budovy = new Map((seznam ?? []).flatMap(b => (b.zdroje ?? []).map(z => [z, b]))); }

/** Kresba skutečné budovy zdroje, nebo prázdný řetězec. */
export function budova(zdrojId) {
  const b = budovy.get(zdrojId);
  return b ? `<img class="nv-budova" src="assets/hlasy/kresby/${escapeHtml(b.id)}.webp" alt="${escapeHtml(b.popis)}" width="${Number(b.sirka)}" height="${Number(b.vyska)}" loading="lazy" decoding="async">` : '';
}

/** Portrét osoby, nebo monogram. Dekorace: jméno stojí vždy vedle jako text. */
export function portret(o, cls = '') {
  const c = `nv-portret${cls ? ` ${cls}` : ''}`;
  if (o?.id && portrety.has(o.id)) {
    return `<img class="${c}" src="assets/hlasy/portrety/${encodeURIComponent(o.id)}.webp" alt="" width="240" height="300" loading="lazy" decoding="async">`;
  }
  const ini = inicialy(o?.jmeno);
  return `<span class="${c} nv-monogram" aria-hidden="true">${kresba(kresbaOsoby(o))}${ini ? `<b>${escapeHtml(ini)}</b>` : ''}</span>`;
}

// Témata přehledu: popisek a vlastní piktogram.
export const TEMA_LABELS = {
  legislativa:      { label: 'Zákony a vláda',  ikona: 'vahy' },
  penize:           { label: 'Peníze',          ikona: 'mince' },
  personal:         { label: 'Lidé v systému',  ikona: 'lide' },
  leky:             { label: 'Léky a očkování', ikona: 'kapsle' },
  prevence:         { label: 'Prevence',        ikona: 'stit' },
  nemocnice:        { label: 'Péče a nemocnice', ikona: 'nemocnice' },
  dusevni:          { label: 'Duševní zdraví',  ikona: 'hlava' },
  digitalizace:     { label: 'Digitalizace',    ikona: 'monitor' },
  'verejne-zdravi': { label: 'Veřejné zdraví',  ikona: 'glob' },
  ostatni:          { label: 'Ostatní',         ikona: 'tecky' },
};

export const TOP_N = 7;
export const STRANKA = 40;

/** Datum o `dny` dřív než `today` (YYYY-MM-DD, UTC). */
export function denPred(today, dny) {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dny);
  return d.toISOString().slice(0, 10);
}

/** Položky za posledních `dny` dní včetně dneška; 0 = celý archiv. Budoucí data ven. */
export function vObdobi(polozky, dny, today) {
  const od = dny > 0 ? denPred(today, dny - 1) : '';
  return (polozky ?? []).filter(p => p.kdy <= today && p.kdy >= od);
}

/** Nejdůležitější: podle váhy, pak novější; nejvýš dvě z jednoho zdroje. */
export function nejdulezitejsi(polozky, n = TOP_N) {
  const pocet = new Map();
  const out = [];
  for (const p of [...polozky].sort((a, b) => (b.vaha ?? 0) - (a.vaha ?? 0) || b.kdy.localeCompare(a.kdy) || a.url.localeCompare(b.url))) {
    if ((p.vaha ?? 0) <= 0) break;
    const c = pocet.get(p.zdroj) ?? 0;
    if (c >= 2) continue;
    pocet.set(p.zdroj, c + 1);
    out.push(p);
    if (out.length >= n) break;
  }
  return out;
}

/** Počty položek podle tématu, od nejčastějšího. */
export function pocetTemat(polozky) {
  const m = new Map();
  for (const p of polozky) m.set(p.tema, (m.get(p.tema) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Váha řazení → 0–3 značky (0 = bez váhy). */
export function vahaStupen(vaha) {
  const v = vaha ?? 0;
  return v >= 7 ? 3 : v >= 4 ? 2 : v >= 1 ? 1 : 0;
}

const NOVA_ZALOZKA = 'target="_blank" rel="noopener nofollow"';

/** Jedna zpráva přehledu. Celá plocha je odkaz na originál, otevírá se v nové záložce. */
export function renderPolozka(p, { zdrojeById, osobyById }, velka = false, sObrazkem = velka) {
  const t = TEMA_LABELS[p.tema] ?? TEMA_LABELS.ostatni;
  const z = zdrojeById.get(p.zdroj);
  const podcast = z?.druh === 'podcast';
  const lide = (p.osoby ?? []).map(id => osobyById.get(id)).filter(Boolean);
  const kdo = lide.map(o => o.jmeno).filter(Boolean);
  // Obrázek zprávy: portrét jmenované osoby, jinak budova zdroje, jinak kresba tématu.
  const obr = sObrazkem ? `<span class="nv-obr">${lide[0] ? portret(lide[0]) : (budova(p.zdroj) || kresba(p.tema))}</span>` : '';
  const stupen = vahaStupen(p.vaha);
  const tag = velka ? 'article' : 'li';
  return `<${tag} class="nv-clanek${velka ? ' nv-clanek-top' : ''}${obr ? ' nv-clanek-obr' : ''}" data-tema="${escapeHtml(p.tema)}">
      ${obr}<span class="nv-rubrika">${ikona(t.ikona)}<span>${escapeHtml(t.label)}</span>${stupen ? `<span class="nv-vaha" role="img" title="Váha v řazení: ${Number(p.vaha)}" aria-label="Váha v řazení ${stupen} ze 3">${'<i></i>'.repeat(stupen)}</span>` : ''}</span>
      <a class="nv-titulek" href="${escapeHtml(p.url)}" ${NOVA_ZALOZKA}>${escapeHtml(p.titulek)}<span class="nv-ven">${ikona('ven')}<span class="sr-only"> (otevře se v nové záložce)</span></span></a>
      <span class="nv-pata">
        <span class="nv-zdroj">${ikona(podcast ? 'mikrofon' : 'noviny')}${escapeHtml(z?.nazev ?? p.zdroj)}${podcast ? ' · podcast' : ''}</span>
        <span class="nv-kdy">${ikona('kalendar')}<time datetime="${escapeHtml(p.kdy)}">${escapeHtml(fmtDate(p.kdy))}</time></span>
        ${kdo.map(j => `<span class="nv-osoba">${ikona('osoba')}${escapeHtml(j)}</span>`).join('')}
      </span>
    </${tag}>`;
}

// ── Vystoupení členů výboru na plénu (data/hlasy-projevy.json) ─────────────

const ZDRAV_BOD = /zdrav|pojišt|pojist|léč|léka|lékař|návykov|nemocn|ošetřovat|pacient|hygien|tabák|alkohol|psychomodul|kratom|sociální(ch)? služ|očkov|záchran/i;

/** Týká se bod pořadu zdravotnictví? Jednoduché pravidlo podle názvu bodu. */
export const jeZdravotniBod = bod => ZDRAV_BOD.test(bod ?? '');

/** Název bodu zkrácený pro nadpis (bez „/sněmovní tisk N/ – čtení“). */
export function kratkyBod(bod, max = 150) {
  let t = String(bod ?? '').replace(/\s*\/sněmovní tisk[^/]*\/.*$/i, '').replace(/,\s*ve znění pozdějších předpisů/gi, '').trim();
  if (t.length > max) t = `${t.slice(0, max).replace(/\s+\S*$/, '')}…`;
  return t;
}

/** Seskupí vystoupení podle bodu pořadu: zdravotnické body napřed, pak podle posledního data. */
/** Počet dní, které sekce Ze Sněmovny ukazuje (soubor drží delší archiv). */
export const PROJEVY_DNI = 14;

/** Vystoupení za posledních `dny` dní včetně dneška, novější napřed. */
export function projevyVOkne(projevy, today, dny = PROJEVY_DNI) {
  const od = denPred(today, dny - 1);
  return (projevy ?? []).filter(p => p.datum <= today && p.datum >= od).sort((a, b) => b.datum.localeCompare(a.datum));
}

/** Stálý klíč bodu pořadu do adresy podstránky: schůze a číslo bodu, jinak název bodu. */
export function klicBodu(schuze, bod) {
  const cislo = String(bod ?? '').match(/^(\d+)\./)?.[1];
  if (cislo) return `s${schuze}-b${cislo}`;
  const slug = String(bod ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return `s${schuze}-${slug || 'neurceno'}`;
}

export const bodUrl = klic => `hlasy-snemovna.html?bod=${encodeURIComponent(klic)}`;

export function skupinyProjevu(projevy) {
  const m = new Map();
  for (const p of projevy ?? []) {
    const k = `${p.schuze}|${p.bod ?? ''}`;
    if (!m.has(k)) m.set(k, { klic: klicBodu(p.schuze, p.bod), bod: p.bod ?? null, tisk: p.tisk ?? null, schuze: p.schuze, zdravotni: jeZdravotniBod(p.bod), projevy: [] });
    m.get(k).projevy.push(p);
  }
  const out = [...m.values()];
  for (const g of out) {
    g.projevy.sort((a, b) => b.datum.localeCompare(a.datum) || a.id.localeCompare(b.id));
    g.posledni = g.projevy[0].datum;
    g.slov = g.projevy.reduce((s, p) => s + (p.slov ?? 0), 0);
  }
  return out.sort((a, b) => Number(b.zdravotni) - Number(a.zdravotni) || b.posledni.localeCompare(a.posledni) || b.projevy.length - a.projevy.length);
}

export function renderProjev(p, osobyById, sBodem = false) {
  const o = osobyById.get(p.osoba) ?? {};
  const bod = sBodem ? `<a class="nv-projev-bod" href="${escapeHtml(bodUrl(klicBodu(p.schuze, p.bod)))}">${ikona(jeZdravotniBod(p.bod) ? 'nemocnice' : 'snemovna')}${escapeHtml(p.bod ? kratkyBod(p.bod, 110) : 'Bod pořadu se nepodařilo určit')}</a>` : '';
  const kdo = [o.klub, p.role && !/^Poslan/.test(p.role) ? p.role : ''].filter(Boolean).map(escapeHtml).join(' · ');
  return `<li class="nv-projev">
      ${bod}<span class="nv-projev-kdo">${portret(o, 'nv-portret-s')}<strong>${escapeHtml(o.jmeno ?? p.osoba)}</strong>${kdo ? ` <span class="nv-meta">${kdo}</span>` : ''}</span>
      <blockquote class="nv-uryvek">${escapeHtml(p.uryvek)}</blockquote>
      <span class="nv-pata">
        <span class="nv-kdy">${ikona('kalendar')}<time datetime="${escapeHtml(p.datum)}">${escapeHtml(fmtDate(p.datum))}</time></span>
        <span>${ikona('text')}${Number(p.slov).toLocaleString('cs-CZ')} slov</span>
        <a href="${escapeHtml(p.url)}" target="_blank" rel="noopener">celé vystoupení ve stenozáznamu${ikona('ven')}</a>
      </span>
    </li>`;
}

/** Kdo z výboru mluvil na plénu nejvíc: součet slov a počet vystoupení na osobu. */
export function recnici(projevy, n = 8) {
  const m = new Map();
  for (const p of projevy ?? []) {
    const r = m.get(p.osoba) ?? { osoba: p.osoba, slov: 0, vystoupeni: 0 };
    r.slov += Number(p.slov) || 0;
    r.vystoupeni += 1;
    m.set(p.osoba, r);
  }
  return [...m.values()].sort((a, b) => b.slov - a.slov || a.osoba.localeCompare(b.osoba)).slice(0, n);
}

/** Sloupcový přehled řečníků s portréty; délka pruhu = podíl slov proti prvnímu. */
export function renderRecnici(projevy, osobyById, titulek = 'Kdo z výboru mluvil na plénu nejvíc') {
  const top = recnici(projevy);
  if (!top.length) return '';
  const max = top[0].slov || 1;
  return `<figure class="nv-recnici">
      <figcaption class="nv-mezititulek">${ikona('graf')}${escapeHtml(titulek)}</figcaption>
      <ol class="nv-recnici-list">${top.map(r => {
        const o = osobyById.get(r.osoba) ?? {};
        return `<li>${portret(o, 'nv-portret-s')}
          <span class="nv-recnik-jmeno"><strong>${escapeHtml(o.jmeno ?? r.osoba)}</strong>${o.klub ? ` <span class="nv-meta">${escapeHtml(o.klub)}</span>` : ''}</span>
          <span class="nv-recnik-pruh"><i style="width:${Math.max(2, Math.round(r.slov / max * 100))}%"></i></span>
          <span class="nv-meta">${r.slov.toLocaleString('cs-CZ')} slov · ${r.vystoupeni} ${plural(r.vystoupeni, 'vystoupení', 'vystoupení', 'vystoupení')}</span></li>`;
      }).join('')}</ol>
    </figure>`;
}

/** Počet vystoupení, která sekce Ze Sněmovny ukáže rovnou; zbytek je na podstránkách bodů. */
export const UKAZKA_N = 6;

/** Ukázka vystoupení: zdravotnické body napřed, novější a delší dřív, každý řečník nejdřív jednou. */
export function ukazkaProjevu(projevy, n = UKAZKA_N) {
  const razene = [...(projevy ?? [])].sort((a, b) => Number(jeZdravotniBod(b.bod)) - Number(jeZdravotniBod(a.bod))
    || b.datum.localeCompare(a.datum) || (b.slov ?? 0) - (a.slov ?? 0) || a.id.localeCompare(b.id));
  const out = [];
  const videni = new Set();
  for (const p of razene) {
    if (out.length >= n) break;
    if (!videni.has(p.osoba)) { videni.add(p.osoba); out.push(p); }
  }
  for (const p of razene) {
    if (out.length >= n) break;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

/** Řádek rejstříku: bod pořadu jako odkaz na svou podstránku. */
export function renderBodOdkaz(g) {
  const n = g.projevy.length;
  const lidi = new Set(g.projevy.map(p => p.osoba)).size;
  return `<li class="nv-bod-radek">
      <a class="nv-bod-nazev" href="${escapeHtml(bodUrl(g.klic))}">${ikona(g.zdravotni ? 'nemocnice' : 'snemovna')}${escapeHtml(g.bod ? kratkyBod(g.bod) : 'Bod pořadu se nepodařilo určit')}</a>
      <span class="nv-meta">${g.schuze}. schůze · ${n} ${plural(n, 'vystoupení', 'vystoupení', 'vystoupení')} · ${lidi} ${plural(lidi, 'člen výboru', 'členové výboru', 'členů výboru')} · ${g.slov.toLocaleString('cs-CZ')} slov · naposledy ${escapeHtml(fmtDate(g.posledni))}</span>
    </li>`;
}

/** Rejstřík bodů: zdravotnické napřed, ostatní pod mezititulkem. */
export function renderRejstrikBodu(skupiny) {
  const zdrav = skupiny.filter(g => g.zdravotni);
  const ost = skupiny.filter(g => !g.zdravotni);
  return (zdrav.length ? `<h3 class="nv-mezititulek">Body o zdravotnictví</h3><ul class="nv-body">${zdrav.map(renderBodOdkaz).join('')}</ul>` : '')
    + (ost.length ? `<h3 class="nv-mezititulek">Ostatní body, kde členové výboru vystoupili</h3><ul class="nv-body">${ost.map(renderBodOdkaz).join('')}</ul>` : '');
}

/** Podstránka jednoho bodu: všechna vystoupení v pořadí, jak zazněla. */
export function renderBodStranka(g, osobyById) {
  const n = g.projevy.length;
  const tisk = g.tisk ? ` · <a href="https://www.psp.cz/sqw/historie.sqw?o=10&amp;T=${Number(g.tisk)}" target="_blank" rel="noopener">sněmovní tisk ${Number(g.tisk)}${ikona('ven')}</a>` : '';
  const poradi = [...g.projevy].sort((a, b) => a.datum.localeCompare(b.datum) || a.id.localeCompare(b.id, 'cs', { numeric: true }));
  return `<p class="nv-rubrika">${ikona(g.zdravotni ? 'nemocnice' : 'snemovna')}<span>${g.schuze}. schůze${g.zdravotni ? ' · zdravotnictví' : ''}</span></p>
    <h2 class="nv-bod-titul">${escapeHtml(g.bod ?? 'Bod pořadu se nepodařilo určit')}</h2>
    <p class="nv-meta">${n} ${plural(n, 'vystoupení', 'vystoupení', 'vystoupení')} členů výboru · ${g.slov.toLocaleString('cs-CZ')} slov · ${poradi[0].datum === g.posledni ? escapeHtml(fmtDate(g.posledni)) : `od ${escapeHtml(fmtDate(poradi[0].datum))} do ${escapeHtml(fmtDate(g.posledni))}`}${tisk}</p>
    ${renderRecnici(g.projevy, osobyById, 'Kdo z výboru k bodu mluvil nejvíc')}
    <h3 class="nv-mezititulek">Vystoupení v pořadí, jak zazněla</h3>
    <ul class="nv-projevy nv-projevy-siroke">${poradi.map(p => renderProjev(p, osobyById)).join('')}</ul>`;
}

export function renderSkupinaProjevu(g, osobyById) {
  const n = g.projevy.length;
  const recnici = new Set(g.projevy.map(p => p.osoba)).size;
  const tisk = g.tisk ? ` · <a href="https://www.psp.cz/sqw/historie.sqw?o=10&amp;T=${Number(g.tisk)}" target="_blank" rel="noopener">sněmovní tisk ${Number(g.tisk)}${ikona('ven')}</a>` : '';
  return `<details class="nv-bod"${g.zdravotni ? ' open' : ''}>
      <summary><span class="nv-rubrika">${ikona(g.zdravotni ? 'nemocnice' : 'snemovna')}<span>${g.schuze}. schůze${g.zdravotni ? ' · zdravotnictví' : ''}</span></span>
        <span class="nv-bod-nazev">${escapeHtml(g.bod ? kratkyBod(g.bod) : 'Bod pořadu se nepodařilo určit')}</span>
        <span class="nv-meta">${n} ${plural(n, 'vystoupení', 'vystoupení', 'vystoupení')} · ${recnici} ${plural(recnici, 'člen výboru', 'členové výboru', 'členů výboru')} · ${g.slov.toLocaleString('cs-CZ')} slov</span></summary>
      <p class="nv-meta nv-bod-odkazy">Naposledy ${escapeHtml(fmtDate(g.posledni))}${tisk}</p>
      <ul class="nv-projevy">${g.projevy.map(p => renderProjev(p, osobyById)).join('')}</ul>
    </details>`;
}

export const KATEGORIE_LABELS = {
  stat: 'Stát',
  pojistovna: 'Pojišťovny',
  komora: 'Komory',
  odborna_spolecnost: 'Odborné společnosti',
  odbory: 'Odbory',
  poskytovatele: 'Poskytovatelé',
  pacienti: 'Pacienti',
  prumysl: 'Průmysl',
  media: 'Komentátoři',
};

// ── Čistá logika (testovatelná bez DOM) ────────────────────────────────────

/** Záznamy od nejnovějšího; při shodě data podle id. */
export function sortZaznamy(zaznamy) {
  return [...(zaznamy ?? [])].sort((a, b) => String(b.kdy).localeCompare(String(a.kdy)) || String(a.id).localeCompare(String(b.id)));
}

/** Články, na které smí záznam odkázat: jen existující a už vydané. */
export function visibleArticles(ids, articlesById, now = new Date()) {
  return (ids ?? []).map(id => articlesById.get(id)).filter(a => a && isArticleVisible(a, now));
}

/** Souhrn pro hlavičku sekce. */
export function computeHlasyStats(data) {
  const zaznamy = data?.zaznamy ?? [];
  const zdroje = data?.zdroje ?? [];
  return {
    zaznamu: zaznamy.length,
    overeno: zaznamy.filter(z => z.stav === 'overeno').length,
    osob: new Set(zaznamy.map(z => z.osoba)).size,
    zdrojuAuto: zdroje.filter(z => z.rezim === 'auto').length,
    zdrojuRucni: zdroje.filter(z => z.rezim === 'rucni').length,
  };
}

function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : (iso ?? '');
}

function fmtValue(ind) {
  if (typeof ind?.value !== 'number') return '';
  const v = ind.value.toLocaleString('cs-CZ', { maximumFractionDigits: 2 });
  return ` · ${v}${ind.unit ? ` ${ind.unit}` : ''}${ind.year ? ` (${ind.year})` : ''}`;
}

// ── Render ─────────────────────────────────────────────────────────────────

/** Odkaz na vystoupení poslance na plénu (stenozáznamy na Hlídači státu, nejnovější první). */
export function plenumUrl(jmeno) {
  return `https://www.hlidacstatu.cz/data/Hledat/stenozaznamy-psp?Q=${encodeURIComponent(`celeJmeno:"${jmeno}"`)}&order=${encodeURIComponent('datum desc')}`;
}

/** Řádek člena výboru: jméno, funkce, klub, profil na psp.cz, vystoupení na plénu. */
export function renderClenVyboru(o) {
  const meta = [o.funkce, o.klub].filter(Boolean).map(escapeHtml).join(' · ');
  return `<li class="nv-clen">${portret(o, 'nv-portret-m')}<div><strong>${escapeHtml(o.jmeno)}</strong> <span class="nv-meta">${meta}</span><br>
    <span class="nv-meta"><a href="${escapeHtml(o.psp_url)}" target="_blank" rel="noopener">profil na psp.cz${ikona('ven')}</a> · <a href="${escapeHtml(plenumUrl(o.jmeno))}" target="_blank" rel="noopener">všechna vystoupení na plénu${ikona('ven')}</a></span></div></li>`;
}

export function renderZaznam(z, { osobyById, indicatorsById, articlesById, now }) {
  const osoba = osobyById.get(z.osoba) ?? {};
  const kdo = [osoba.jmeno, [osoba.funkce, osoba.instituce].filter(Boolean).join(', ')].filter(Boolean).map(escapeHtml).join(' · ');
  const badge = z.stav === 'overeno'
    ? (VERDIKT_LABELS[z.verdikt] ?? { label: z.verdikt, cls: 'bar-badge-neutral' })
    : { label: 'Téma a data', cls: 'bar-badge-neutral' };
  const indChips = (z.linked_indicators ?? []).map(id => {
    const ind = indicatorsById.get(id);
    return `<a class="bar-chip" href="indikator-${encodeURIComponent(id)}.html" target="_blank" rel="noopener">${escapeHtml(ind?.name ?? id)}${escapeHtml(fmtValue(ind))}</a>`;
  });
  const artChips = visibleArticles(z.linked_articles, articlesById, now).map(a =>
    `<a class="bar-chip" href="${escapeHtml(a.slug)}" target="_blank" rel="noopener">${escapeHtml(a.title)}</a>`);
  const srcChips = (z.zdroje ?? []).filter(s => s?.url).map(s =>
    `<a class="bar-chip bar-chip-src" href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.nazev ?? s.url)}</a>`);
  const chips = [...indChips, ...artChips, ...srcChips];

  return `
    <article class="bar-statement" data-stav="${escapeHtml(z.stav)}">
      <div class="bar-commit-head">
        <span class="bar-badge ${badge.cls}">${escapeHtml(badge.label)}</span>
      </div>
      <blockquote class="bar-vyrok nv-vyrok">
        ${portret(osoba, 'nv-portret-m')}
        <a href="${escapeHtml(z.kde.url)}" target="_blank" rel="noopener">${escapeHtml(z.titulek)} ↗</a>
        <cite class="bar-cite">— ${kdo} · ${escapeHtml(fmtDate(z.kdy))} · ${escapeHtml(z.kde.nazev)}</cite>
      </blockquote>
      <div class="bar-interpretace">
        <span class="bar-label">O čem text je</span>
        <p>${escapeHtml(z.tema)}</p>
        ${z.citace ? `<p>„${escapeHtml(z.citace)}“</p>` : ''}
      </div>
      ${z.stav === 'overeno' ? `
      <div class="bar-interpretace">
        <span class="bar-label">Ověřované tvrzení</span>
        <p>${escapeHtml(z.tvrzeni)}</p>
        <span class="bar-label">Zdůvodnění verdiktu</span>
        <p>${escapeHtml(z.verdikt_zduvodneni)}</p>
        ${(z.zdroje ?? []).length ? `<p class="nv-zdroje"><span class="bar-label">Zdroje</span> ${z.zdroje.map(s => `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.nazev)} ↗</a>`).join(' · ')}</p>` : ''}
      </div>` : ''}
      ${chips.length ? `<div class="bar-chip-row">${chips.join('')}</div>` : ''}
    </article>`;
}

function plural(n, one, few, many) {
  return n === 1 ? one : (n >= 2 && n <= 4 ? few : many);
}

const DNY = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];

/** „čtvrtek 3. prosince 2026“ pro hlavičku. */
export function datumSlovy(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${DNY[d.getUTCDay()]} ${d.getUTCDate()}. ${MESICE[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Vysvětlivky piktogramů (témata, druh zdroje, značky u zpráv). */
export function renderLegenda() {
  const temata = Object.values(TEMA_LABELS).map(t => `<li>${ikona(t.ikona)}${escapeHtml(t.label)}</li>`).join('');
  return `<ul class="nv-legenda-list">${temata}</ul>
    <ul class="nv-legenda-list">
      <li>${ikona('noviny')}text na webu</li>
      <li>${ikona('mikrofon')}podcast</li>
      <li>${ikona('osoba')}titulek jmenuje člověka z našeho seznamu funkcí</li>
      <li>${ikona('kalendar')}datum zveřejnění</li>
      <li>${ikona('snemovna')}vystoupení na plénu Sněmovny</li>
      <li>${ikona('video')}záznam jednání výboru</li>
      <li><span class="nv-vaha"><i></i><i></i><i></i></span>váha v řazení (víc značek = výš)</li>
      <li>${ikona('ven')}otevře se v nové záložce</li>
    </ul>`;
}

/** Záznam jednání výboru z videoarchivu Sněmovny (data/vybor-zaznamy.json). */
export function renderZaznamVyboru(z) {
  const delka = z.minut ? `${Math.floor(z.minut / 60)} h ${String(z.minut % 60).padStart(2, '0')} min` : '';
  return `<li class="nv-clanek">
      <span class="nv-rubrika">${ikona('video')}<span>${escapeHtml(z.kategorie ?? 'Záznam')}</span></span>
      <a class="nv-titulek" href="${escapeHtml(z.url)}" target="_blank" rel="noopener">${escapeHtml(z.nazev)}<span class="nv-ven">${ikona('ven')}<span class="sr-only"> (otevře se v nové záložce)</span></span></a>
      <span class="nv-pata">
        <span class="nv-kdy">${ikona('kalendar')}<time datetime="${escapeHtml(z.datum)}">${escapeHtml(fmtDate(z.datum))}</time></span>
        ${delka ? `<span>${ikona('video')}${delka}</span>` : ''}
        <span>VIDEO: KPS</span>
      </span>
    </li>`;
}

async function nacti(url) {
  try {
    const res = await fetch(url);
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

async function initSnemovna(hlasy) {
  const wrap = document.getElementById('hlProjevy');
  if (!wrap) return;
  const osobyById = new Map((hlasy.osoby ?? []).map(o => [o.id, o]));
  const [data, zaznamy] = await Promise.all([nacti('data/hlasy-projevy.json'), nacti('data/vybor-zaznamy.json')]);
  const stav = document.getElementById('hlProjevyStav');
  const projevy = projevyVOkne(data?.projevy, new Date().toISOString().slice(0, 10));
  const skupiny = skupinyProjevu(projevy);
  if (!skupiny.length) {
    wrap.innerHTML = '<p class="nv-meta">Za poslední dva týdny nemáme ze stenoprotokolů žádné vystoupení člena výboru.</p>';
  } else {
    const zdrav = skupiny.filter(g => g.zdravotni);
    const ost = skupiny.filter(g => !g.zdravotni);
    const n = projevy.length;
    if (stav) stav.textContent = `${n.toLocaleString('cs-CZ')} ${plural(n, 'vystoupení', 'vystoupení', 'vystoupení')} od ${fmtDate(projevy.at(-1).datum)} do ${fmtDate(projevy[0].datum)}, z toho ${zdrav.reduce((s, g) => s + g.projevy.length, 0)} k bodům o zdravotnictví. Načteno ${fmtDate(String(data.generated_at).slice(0, 10))}.`;
    const ukazka = ukazkaProjevu(projevy);
    const zbyva = n - ukazka.length;
    wrap.innerHTML = renderRecnici(projevy, osobyById)
      + `<h3 class="nv-mezititulek">Ukázka: ${ukazka.length} z ${n} vystoupení</h3>
        <ul class="nv-projevy">${ukazka.map(p => renderProjev(p, osobyById, true)).join('')}</ul>
        <details class="nv-vybor nv-rejstrik">
          <summary>Všechna vystoupení podle bodů pořadu (${skupiny.length} ${plural(skupiny.length, 'bod', 'body', 'bodů')}${zbyva > 0 ? `, dalších ${zbyva} vystoupení` : ''})</summary>
          ${renderRejstrikBodu(skupiny)}
        </details>
        <p class="nv-dalsi"><a class="hl-tab" href="hlasy-snemovna.html">Všechny body za poslední dva měsíce</a></p>`;
  }
  const zEl = document.getElementById('hlZaznamy');
  const aEl = document.getElementById('hlAkce');
  const vse = zaznamy?.zaznamy ?? [];
  if (zEl) zEl.innerHTML = vse.filter(z => z.vybor).map(renderZaznamVyboru).join('') || '<li class="nv-meta">Ve videoarchivu Sněmovny zatím žádný záznam schůze výboru není.</li>';
  if (aEl) {
    const akce = vse.filter(z => !z.vybor);
    aEl.innerHTML = akce.map(renderZaznamVyboru).join('');
    const d = aEl.closest('details');
    if (d) { d.classList.toggle('hidden', !akce.length); d.querySelector('summary').textContent = `Semináře a kulaté stoly ke zdravotnictví ve Sněmovně (${akce.length})`; }
  }
}

async function initBod(el) {
  const [hlasy, pRes, data] = await Promise.all([nacti('data/hlasy.json'), nacti('data/hlasy-portrety.json'), nacti('data/hlasy-projevy.json')]);
  nastavPortrety(pRes?.portrety);
  document.body.insertAdjacentHTML('afterbegin', kresbyDefs());
  const osobyById = new Map((hlasy?.osoby ?? []).map(o => [o.id, o]));
  const skupiny = skupinyProjevu(data?.projevy);
  const klic = new URLSearchParams(location.search).get('bod');
  const g = klic ? skupiny.find(x => x.klic === klic) : null;
  const stav = document.getElementById('nvBodStav');
  if (stav && data?.generated_at) stav.textContent = `Stenoprotokoly načteny ${fmtDate(String(data.generated_at).slice(0, 10))}`;
  if (!data) { el.innerHTML = '<p class="nv-meta">Vystoupení se nepodařilo načíst.</p>'; return; }
  if (g) {
    document.title = `${kratkyBod(g.bod ?? 'Bod pořadu', 70)} · Ze Sněmovny · HSPA Monitor`;
    el.innerHTML = renderBodStranka(g, osobyById) + `<p class="nv-dalsi"><a class="hl-tab" href="hlasy-snemovna.html">Všechny body</a></p>`;
    return;
  }
  const n = (data.projevy ?? []).length;
  el.innerHTML = (klic ? '<p class="nv-meta">Tento bod v archivu není. Archiv drží poslední dva měsíce.</p>' : '')
    + `<p class="nv-perex">${n.toLocaleString('cs-CZ')} ${plural(n, 'vystoupení', 'vystoupení', 'vystoupení')} členů Výboru pro zdravotnictví na plénu za poslední dva měsíce, rozdělená podle bodů pořadu. Bod otevře všechna vystoupení k němu.</p>`
    + (renderRejstrikBodu(skupiny) || '<p class="nv-meta">V archivu zatím žádné vystoupení není.</p>');
}

async function initNoviny(hlasy) {
  const top = document.getElementById('hlTop');
  if (!top) return;
  const el = id => document.getElementById(id);
  const today = new Date().toISOString().slice(0, 10);
  if (el('nvDatum')) el('nvDatum').textContent = datumSlovy(today);
  if (el('nvLegenda')) el('nvLegenda').innerHTML = renderLegenda();
  document.querySelectorAll('[data-nv-ik]').forEach(n => { n.insertAdjacentHTML('afterbegin', ikona(n.dataset.nvIk)); });
  document.querySelectorAll('[data-nv-kresba]').forEach(n => { n.insertAdjacentHTML('afterbegin', kresba(n.dataset.nvKresba)); });
  initSnemovna(hlasy).catch(err => console.error('projevy load failed:', err));
  const res = await fetch('data/hlasy-debaty.json');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const deb = await res.json();
  const ctx = {
    zdrojeById: new Map((hlasy.zdroje ?? []).map(z => [z.id, z])),
    osobyById: new Map((hlasy.osoby ?? []).map(o => [o.id, o])),
  };
  const vybor = (hlasy.osoby ?? []).filter(o => o.jmeno && o.psp_url);
  if (el('hlVybor')) {
    el('hlVybor').innerHTML = vybor.map(renderClenVyboru).join('');
    el('hlVyborSummary').textContent = `Všichni členové výboru (${vybor.length})`;
  }
  const state = { dny: 2, tema: '', limit: STRANKA };
  const stav = el('hlStav');
  if (stav) stav.textContent = `Načteno ${fmtDate(String(deb.generated_at).slice(0, 10))} · ${deb.polozky.length.toLocaleString('cs-CZ')} titulků v archivu`;

  const draw = () => {
    const obd = vObdobi(deb.polozky, state.dny, today);
    top.innerHTML = nejdulezitejsi(obd).map(p => renderPolozka(p, ctx, true)).join('') || '<p class="nv-meta">V tomto období nic výrazného.</p>';
    const kdo = obd.filter(p => p.osoby?.length).slice(0, 16);
    el('hlKdo').innerHTML = kdo.map(p => renderPolozka(p, ctx, false, true)).join('') || '<li class="nv-meta">V tomto období nikoho ze seznamu titulky nejmenují.</li>';
    const temata = pocetTemat(obd);
    el('hlTemata').innerHTML = [['', obd.length], ...temata].map(([id, n]) =>
      `<button type="button" class="hl-tab" data-tema="${escapeHtml(id)}" aria-pressed="${state.tema === id}">${id ? ikona((TEMA_LABELS[id] ?? TEMA_LABELS.ostatni).ikona) : ''}${escapeHtml(id ? (TEMA_LABELS[id] ?? TEMA_LABELS.ostatni).label : 'Vše')} <span class="nv-pocet">${n}</span></button>`).join('');
    const vse = state.tema ? obd.filter(p => p.tema === state.tema) : obd;
    el('hlVse').innerHTML = vse.slice(0, state.limit).map(p => renderPolozka(p, ctx)).join('');
    el('hlDalsi').classList.toggle('hidden', vse.length <= state.limit);
    el('hlEmpty').classList.toggle('hidden', obd.length > 0);
  };

  document.querySelectorAll('.hl-tab[data-dny]').forEach(b => b.addEventListener('click', () => {
    state.dny = Number(b.dataset.dny); state.tema = ''; state.limit = STRANKA;
    document.querySelectorAll('.hl-tab[data-dny]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    draw();
  }));
  el('hlTemata').addEventListener('click', e => {
    const b = e.target.closest('[data-tema]');
    if (!b) return;
    state.tema = b.dataset.tema; state.limit = STRANKA; draw();
  });
  el('hlDalsi').addEventListener('click', () => { state.limit += STRANKA; draw(); });
  draw();
}

async function init() {
  renderModuleNav('hlasy');
  renderMastheadDate();
  renderRelatedTools('hlasy');
  const bodEl = document.getElementById('nvBod');
  if (bodEl) { await initBod(bodEl).catch(err => { console.error('hlasy-snemovna load failed:', err); bodEl.innerHTML = '<p class="nv-meta">Vystoupení se nepodařilo načíst.</p>'; }); return; }
  const wrap = document.getElementById('hlasyList');
  if (!wrap) return;
  const empty = document.getElementById('hlasyEmpty');
  const badge = document.getElementById('hlasyCount');
  const zdrojeEl = document.getElementById('hlasyZdroje');
  try {
    const [hRes, iRes, aRes, pRes] = await Promise.all([
      fetch('data/hlasy.json'),
      fetch('data/indicators.json').catch(() => null),
      fetch('data/articles.json').catch(() => null),
      fetch('data/hlasy-portrety.json').catch(() => null),
    ]);
    if (!hRes.ok) throw new Error(`HTTP ${hRes.status}`);
    const data = await hRes.json();
    const man = pRes?.ok ? await pRes.json() : {};
    nastavPortrety(man.portrety);
    nastavBudovy(man.budovy);
    document.body.insertAdjacentHTML('afterbegin', kresbyDefs());
    initNoviny(data).catch(err => {
      console.error('hlasy-debaty load failed:', err);
      const e = document.getElementById('hlEmpty');
      if (e) { e.textContent = 'Přehled se nepodařilo načíst.'; e.classList.remove('hidden'); }
    });
    const ind = iRes?.ok ? await iRes.json() : { indicators: [] };
    const art = aRes?.ok ? await aRes.json() : { articles: [] };
    const ctx = {
      osobyById: new Map((data.osoby ?? []).map(o => [o.id, o])),
      indicatorsById: new Map((ind.indicators ?? []).map(i => [i.id, i])),
      articlesById: new Map((art.articles ?? []).map(a => [a.id, a])),
      now: new Date(),
    };
    const zaznamy = sortZaznamy(data.zaznamy);
    const stats = computeHlasyStats(data);
    if (badge) badge.textContent = `${stats.zaznamu} ${plural(stats.zaznamu, 'text', 'texty', 'textů')}`;
    if (zdrojeEl) zdrojeEl.textContent = `Automat sleduje ${stats.zdrojuAuto} ${plural(stats.zdrojuAuto, 'veřejný kanál', 'veřejné kanály', 'veřejných kanálů')}. Dalších ${stats.zdrojuRucni} ${plural(stats.zdrojuRucni, 'zdroj', 'zdroje', 'zdrojů')} strojové čtení nedovoluje, texty z nich zařazuje redakce ručně.`;
    if (!zaznamy.length) { if (empty) empty.classList.remove('hidden'); return; }
    wrap.innerHTML = zaznamy.map(z => renderZaznam(z, ctx)).join('');
  } catch (err) {
    console.error('hlasy load failed:', err);
    if (empty) { empty.textContent = 'Hlasy ze zdravotnictví se nepodařilo načíst.'; empty.classList.remove('hidden'); }
  }
}

if (typeof window !== 'undefined') init();
