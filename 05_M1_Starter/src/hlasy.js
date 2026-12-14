// Stránka hlasy.html — „Zdravotnictví dnes“: denní přehled titulků (data/hlasy-debaty.json)
// a Hlasy ze zdravotnictví (texty, ke kterým máme data).
// Čte data/hlasy.json (osoby, zdroje, záznamy), data/indicators.json (živé
// hodnoty indikátorů k tématu) a data/articles.json (jen vydané články).
// Schéma a pravidla: docs/metodika-barometr.md § 8, ingest/validate-hlasy.js.

import { escapeHtml, isArticleVisible, renderModuleNav, renderMastheadDate, renderRelatedTools } from './page-shared.js';
import { kresba, kresbaOsoby, kresbyDefs, inicialy } from './hlasy-kresby.js';
import { sestavSlovnik, tagyTextu, jeRutina, kauzy, tagUrl, osobaUrl, pocetTagu, poTydnech } from './hlasy-tagy.js';
import { udalosti, MIN_SKORE } from './hlasy-udalosti.js';

// Stejné popisky verdiktů jako v Ověřovně (src/barometr.js). Kopie, ne import:
// barometr.js při načtení spouští vlastní init stránky Barometr.
// Razítko nese verdikt tvarem, ne barvou: plné = nesedí, šrafované = zavádějící, čárkované = neověřitelné.
const VERDIKT_LABELS = {
  sedi_s_daty:        { label: 'Sedí s daty',        cls: 'nv-razitko-sedi' },
  nesedi:             { label: 'Nesedí s daty',      cls: 'nv-razitko-nesedi' },
  zavadejici_kontext: { label: 'Zavádějící kontext', cls: 'nv-razitko-kontext' },
  neoveritelne:       { label: 'Neověřitelné',       cls: 'nv-razitko-nelze' },
};

/** Razítko verdiktu; záznam bez ověřeného tvrzení dostane tiché „Téma a data“. */
export function razitko(z) {
  if (z?.stav !== 'overeno') return '<span class="nv-razitko nv-razitko-tema">Téma a data</span>';
  const v = VERDIKT_LABELS[z.verdikt] ?? { label: z.verdikt, cls: 'nv-razitko-nelze' };
  return `<span class="nv-razitko ${v.cls}" data-nv-anim="razitko">${escapeHtml(v.label)}</span>`;
}

// Slovník tagů (data/hlasy-tagy.json); stránka ho nastaví po načtení.
let slovnik = sestavSlovnik({ tagy: [] });
export function nastavSlovnik(data) { slovnik = sestavSlovnik(data); }

/** Tagy jako odkazy na stránku tagu (stejná záložka, je to náš web). Kauzy jsou zvýrazněné. */
export function renderTagy(ids, max = 3) {
  const t = (ids ?? []).map(id => slovnik.byId.get(id)).filter(x => x && x.id !== 'ruzne').slice(0, max);
  return t.length ? `<span class="nv-tagy">${t.map(x => `<a class="nv-tag${x.druh === 'kauza' ? ' nv-tag-kauza' : ''}" href="${escapeHtml(tagUrl(x.id))}">${escapeHtml(x.nazev)}</a>`).join('')}</span>` : '';
}

/** Tagy textu s daty a vystoupení ve Sněmovně se odvozují při vykreslení stejným slovníkem jako titulky. */
export const tagyZaznamu = z => tagyTextu(`${z.titulek ?? ''} ${z.tema ?? ''} ${z.tvrzeni ?? ''}`, slovnik, { bez: ['rutina', 'forma'], max: 5 });
export const tagyProjevu = p => tagyTextu(`${kratkyBod(p.bod ?? '', 400)} ${p.uryvek ?? ''}`, slovnik, { bez: ['rutina', 'forma'], max: 4 });
export const jeDeska = p => jeRutina(p.tagy, slovnik);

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

export const TOP_N = 5;
export const TELEGRAF_N = 8;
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
      ${renderTagy(p.tagy, velka ? 5 : 3)}
    </${tag}>`;
}

/**
 * Rozvržení titulní strany: hlavní zpráva, číslované další a telegrafický sloupec. Úřední deska sem nepatří.
 *
 * Jednotkou je událost (src/hlasy-udalosti.js): titulky různých zdrojů o téže věci jsou nahoře jednou
 * a o pořadí rozhoduje hlavně počet zdrojů. Napřed jdou události, které mají titulek ve zvoleném období;
 * když jich je málo (víkend, zpožděná data), doplní se nejsilnějšími z delšího období (zaloha).
 * Jedna kauza nebo nemoc je nahoře jen jednou, z jednoho zdroje nejvýš dvě zprávy.
 * `info` nese ke každé vybrané zprávě počet zdrojů a důvody, proč je nahoře.
 */
export function rozvrhTitulni(obd, zaloha = []) {
  const bezDesky = (obd ?? []).filter(p => !jeDeska(p));
  const vObd = new Set(bezDesky.map(p => p.url));
  const balik = [...bezDesky, ...(zaloha ?? []).filter(p => !jeDeska(p) && !vObd.has(p.url))];
  const vse = udalosti(balik, slovnik);
  // Souhrn dne („A | B | C“) událost neoživuje ani ji nezastupuje: zmínka v pondělním souhrnu nedělá ze sobotní zprávy dnešní.
  const souhrn = p => p.titulek.includes(' | ');
  const aktualni = u => u.clenove.some(p => vObd.has(p.url) && !souhrn(p)) || u.clenove.every(p => vObd.has(p.url));
  const silne = vse.filter(u => u.skore >= MIN_SKORE);
  // Doplnění ze zálohy: starší událost musí být o to silnější (za každý den stáří bod dolů).
  const dnes = balik.reduce((m, p) => (p.kdy > m ? p.kdy : m), '');
  const stari = u => Math.round((Date.parse(dnes) - Date.parse(u.kdy)) / 864e5);
  const zalozni = silne.filter(u => !aktualni(u))
    .sort((a, b) => (b.skore - stari(b)) - (a.skore - stari(a)) || b.kdy.localeCompare(a.kdy) || a.hlavni.url.localeCompare(b.hlavni.url));
  const kandidati = [...silne.filter(aktualni), ...zalozni];

  const top = [];
  const info = new Map();
  const nahore = new Set();
  const temaNahore = new Set();
  const zeZdroje = new Map();
  for (const u of kandidati) {
    if (top.length >= TOP_N) break;
    const temata = [...new Set(u.clenove.flatMap(p => p.tagy ?? []))].filter(id => ['kauza', 'nemoc'].includes(slovnik.byId.get(id)?.druh));
    if (temata.some(id => temaNahore.has(id))) continue;
    // Zástupce události: titulek ze zvoleného období, ze zdroje, který nahoře ještě nemá dvě zprávy.
    const smi = x => (!aktualni(u) || vObd.has(x.url)) && (zeZdroje.get(x.zdroj) ?? 0) < 2;
    const p = u.clenove.find(x => smi(x) && !souhrn(x)) ?? u.clenove.find(smi);
    if (!p) continue;
    temata.forEach(id => temaNahore.add(id));
    zeZdroje.set(p.zdroj, (zeZdroje.get(p.zdroj) ?? 0) + 1);
    u.clenove.forEach(x => nahore.add(x.url));
    const jinde = [];
    for (const x of u.clenove) if (x.zdroj !== p.zdroj && !jinde.some(y => y.zdroj === x.zdroj)) jinde.push(x);
    info.set(p.url, { zdroje: u.zdroje, duvody: u.duvody, jinde });
    top.push(p);
  }
  // Telegraf: zbylé události období, každá jednou, nejsilnější napřed.
  const zbyle = vse.filter(u => aktualni(u) && !u.clenove.some(p => nahore.has(p.url)))
    .map(u => u.clenove.find(p => vObd.has(p.url) && !souhrn(p)) ?? u.clenove.find(p => vObd.has(p.url)));
  const telegraf = zbyle.slice(0, TELEGRAF_N);
  // K věci: co o hlavní zprávě píší jiné zdroje; když nikdo, další titulky se stejnou kauzou, nemocí nebo institucí.
  const jinde = top[0] ? info.get(top[0].url).jinde.slice(0, 3) : [];
  const klic = new Set((top[0]?.tagy ?? []).filter(id => ['kauza', 'nemoc', 'instituce'].includes(slovnik.byId.get(id)?.druh)));
  const vTelegrafu = new Set(telegraf.map(p => p.url));
  const kVeci = jinde.length ? jinde : zbyle.filter(p => !vTelegrafu.has(p.url) && (p.tagy ?? []).some(id => klic.has(id))).slice(0, 3);
  return { hlavni: top[0] ?? null, dalsi: top.slice(1), telegraf, kVeci, kVeciJinde: jinde.length > 0, info };
}

/** Řádek „proč je to nahoře“: počet zdrojů a signály, ze kterých se skládá skóre události. */
function procNahore(i) {
  return i?.duvody?.length ? `<span class="nv-proc"><span class="sr-only">Proč je zpráva nahoře: </span>${i.duvody.map(escapeHtml).join(' · ')}</span>` : '';
}

function odkazVen(p, cls) {
  return `<a class="${cls}" href="${escapeHtml(p.url)}" ${NOVA_ZALOZKA}>${escapeHtml(p.titulek)}<span class="nv-ven">${ikona('ven')}<span class="sr-only"> (otevře se v nové záložce)</span></span></a>`;
}

function pataZpravy(p, { zdrojeById, osobyById }) {
  const z = zdrojeById.get(p.zdroj);
  const podcast = z?.druh === 'podcast';
  const kdo = (p.osoby ?? []).map(id => osobyById.get(id)).filter(o => o?.jmeno);
  return `<span class="nv-pata">
        <span class="nv-zdroj">${ikona(podcast ? 'mikrofon' : 'noviny')}${escapeHtml(z?.nazev ?? p.zdroj)}${podcast ? ' · podcast' : ''}</span>
        <span class="nv-kdy">${ikona('kalendar')}<time datetime="${escapeHtml(p.kdy)}">${escapeHtml(fmtDate(p.kdy))}</time></span>
        ${kdo.map(o => `<a class="nv-osoba" href="${escapeHtml(osobaUrl(o.id))}">${ikona('osoba')}${escapeHtml(o.jmeno)}</a>`).join('')}
      </span>`;
}

/** Titulní strana v novinové sazbě: hlavní zpráva, číslované další, telegrafický sloupec. */
export function renderTitulni(obd, ctx, zaloha = []) {
  const { hlavni, dalsi, telegraf, kVeci, kVeciJinde, info } = rozvrhTitulni(obd, zaloha);
  if (!hlavni) return '<p class="nv-meta">V tomto období nic výrazného.</p>';
  const t = TEMA_LABELS[hlavni.tema] ?? TEMA_LABELS.ostatni;
  const lide = (hlavni.osoby ?? []).map(id => ctx.osobyById.get(id)).filter(Boolean);
  const z = ctx.zaznamByUrl?.get(hlavni.url);
  const k = kauzy(hlavni.tagy, slovnik)[0];
  const kPocet = k ? (ctx.pocetKauz?.get(k) ?? 0) : 0;
  const overeni = z ? `<div class="nv-overeni">${razitko(z)}<p>${z.stav === 'overeno' ? `<strong>Ověřili jsme:</strong> ${escapeHtml(z.tvrzeni)}` : escapeHtml(z.tema)} <a href="#texty">Zdůvodnění a zdroje</a></p></div>` : '';
  return `<article class="nv-hlavni" data-tema="${escapeHtml(hlavni.tema)}">
      <span class="nv-rubrika">${ikona(t.ikona)}<span>${escapeHtml(t.label)} · hlavní zpráva</span></span>
      ${odkazVen(hlavni, `nv-titulek${hlavni.titulek.length > 90 ? ' nv-titulek-dlouhy' : ''}`)}
      <span class="nv-obr">${lide[0] ? portret(lide[0]) : (budova(hlavni.zdroj) || kresba(hlavni.tema))}</span>
      ${pataZpravy(hlavni, ctx)}
      ${procNahore(info.get(hlavni.url))}
      ${renderTagy(hlavni.tagy, 5)}
      ${overeni}
      ${k && kPocet > 1 ? `<a class="nv-ktematu" href="${escapeHtml(tagUrl(k))}">${escapeHtml(slovnik.byId.get(k).nazev)}: ${kPocet} ${plural(kPocet, 'titulek', 'titulky', 'titulků')} v archivu, jak šly za sebou</a>` : ''}
      ${kVeci.length ? `<div class="nv-kveci"><h3 class="nv-k">${kVeciJinde ? 'Píší o tom také' : 'K věci'}</h3><ul>${kVeci.map(p => `<li><b>${escapeHtml(ctx.zdrojeById.get(p.zdroj)?.nazev ?? p.zdroj)}</b>${odkazVen(p, 'nv-telegram')}</li>`).join('')}</ul></div>` : ''}
    </article>
    <ol class="nv-cislovane" start="2">${dalsi.map((p, i) => {
      const tt = TEMA_LABELS[p.tema] ?? TEMA_LABELS.ostatni;
      return `<li class="nv-clanek" data-tema="${escapeHtml(p.tema)}"><span class="nv-n" aria-hidden="true">${i + 2}</span>
        <span class="nv-rubrika">${ikona(tt.ikona)}<span>${escapeHtml(tt.label)}</span></span>
        ${odkazVen(p, 'nv-titulek')}
        ${pataZpravy(p, ctx)}
        ${procNahore(info.get(p.url))}
        ${renderTagy(p.tagy, 2)}</li>`;
    }).join('')}</ol>
    <aside class="nv-telegraf" aria-labelledby="hlTelegraf">
      <h3 class="nv-k" id="hlTelegraf">Telegraficky</h3>
      <ul>${telegraf.map(p => `<li><b>${escapeHtml(ctx.zdrojeById.get(p.zdroj)?.nazev ?? p.zdroj)}</b>${odkazVen(p, 'nv-telegram')}</li>`).join('') || '<li class="nv-meta">Nic dalšího.</li>'}</ul>
    </aside>`;
}

/** Karta s tváří: titulek, který někoho jmenuje. První karta je velká a tmavá. */
export function renderKarta(p, ctx, hero = false) {
  const z = ctx.zdrojeById.get(p.zdroj);
  const lide = (p.osoby ?? []).map(id => ctx.osobyById.get(id)).filter(o => o?.jmeno);
  const o = lide[0] ?? {};
  const zaz = ctx.zaznamByUrl?.get(p.url);
  return `<li class="nv-karta${hero ? ' nv-karta-hero' : ''}">
      <span class="nv-k">${escapeHtml(z?.nazev ?? p.zdroj)} · <time datetime="${escapeHtml(p.kdy)}">${escapeHtml(fmtDate(p.kdy))}</time></span>
      ${zaz?.stav === 'overeno' ? razitko(zaz) : ''}
      ${odkazVen(p, 'nv-karta-titulek')}
      <span class="nv-kdo">${portret(o, hero ? 'nv-portret-l' : 'nv-portret-m')}<span><a href="${escapeHtml(osobaUrl(o.id ?? ''))}"><strong>${escapeHtml(o.jmeno ?? '')}</strong></a><span class="nv-meta">${[o.funkce, o.instituce ?? o.klub].filter(Boolean).map(escapeHtml).join(', ')}</span>${lide.length > 1 ? `<span class="nv-meta">a ${lide.slice(1).map(x => escapeHtml(x.jmeno)).join(', ')}</span>` : ''}</span></span>
      ${renderTagy(p.tagy, hero ? 5 : 3)}
    </li>`;
}

/** Sloupečky po týdnech: kolik titulků k tagu přibylo. Dekorace, čísla jsou v textu vedle. */
export function sloupky(tydny) {
  const max = Math.max(1, ...tydny.map(t => t.n));
  return `<span class="nv-sloupky" aria-hidden="true">${tydny.map(t => `<i style="height:${t.n ? Math.max(12, Math.round(t.n / max * 100)) : 4}%"${t.n ? '' : ' class="nv-nula"'}></i>`).join('')}</span>`;
}

/** Sledované kauzy: tagy druhu „kauza“ podle počtu titulků v období, s vývojem po týdnech. */
export function renderKauzy(polozky, today, n = 12) {
  const top = pocetTagu(polozky).filter(r => slovnik.byId.get(r.id)?.druh === 'kauza').slice(0, n);
  if (!top.length) return '';
  return top.map(r => {
    const t = slovnik.byId.get(r.id);
    const tydny = poTydnech(polozky.filter(p => p.tagy?.includes(r.id)).map(p => p.kdy), today, 8);
    return `<li><a class="nv-kauza" href="${escapeHtml(tagUrl(r.id))}">
        <span class="nv-kauza-nazev">${escapeHtml(t.nazev)}</span>
        ${sloupky(tydny)}
        <span class="nv-meta">${r.n} ${plural(r.n, 'titulek', 'titulky', 'titulků')} · naposledy ${escapeHtml(fmtDate(r.posledni))}</span>
      </a></li>`;
  }).join('');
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
  return `<li class="nv-projev nv-karta">
      ${bod}<blockquote class="nv-uryvek">${escapeHtml(p.uryvek)}</blockquote>
      <span class="nv-kdo nv-projev-kdo">${portret(o, 'nv-portret-m')}<span><a href="${escapeHtml(osobaUrl(p.osoba))}"><strong>${escapeHtml(o.jmeno ?? p.osoba)}</strong></a>${kdo ? `<span class="nv-meta">${kdo}</span>` : ''}</span></span>
      ${renderTagy(tagyProjevu(p), 3)}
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

const VOLBA_LABELS = { ano: 'Pro', ne: 'Proti', zdrzel: 'Zdrželi se', nehlasoval: 'Nehlasovali', omluven: 'Omluveni', neprihlasen: 'Nepřihlášeni', 'pred-slibem': 'Před složením slibu' };
export const HLASOVANI_UKAZAT = 3;

/** Hlasování pléna k jednomu bodu (schůze + číslo bodu), v pořadí, jak proběhla. */
export function hlasovaniBodu(hlasovani, g) {
  const cislo = Number(String(g?.bod ?? '').match(/^(\d+)\./)?.[1]);
  if (!cislo) return [];
  return (hlasovani ?? []).filter(h => h.schuze === g.schuze && h.bod === cislo).sort((a, b) => a.cislo - b.cislo);
}

function renderHlasovani(h, osobyById) {
  const skupiny = Object.keys(VOLBA_LABELS).map(v => ({ v, lide: Object.entries(h.hlasy ?? {}).filter(([, x]) => x === v).map(([id]) => osobyById.get(id)).filter(o => o?.jmeno).sort((a, b) => a.jmeno.localeCompare(b.jmeno, 'cs')) })).filter(s => s.lide.length);
  return `<li class="nv-hlasovani">
      <p class="nv-hlasovani-nazev"><a href="${escapeHtml(h.url)}" target="_blank" rel="noopener">${escapeHtml(h.nazev)}${ikona('ven')}<span class="sr-only"> (otevře se v nové záložce)</span></a></p>
      <p class="nv-meta">${escapeHtml(fmtDate(h.datum))} · hlasování č. ${h.cislo} · <strong>${h.vysledek === 'prijato' ? 'návrh přijat' : 'návrh zamítnut'}</strong> · celá Sněmovna: ${h.pro} pro, ${h.proti} proti</p>
      <dl class="nv-hlasovani-volby">${skupiny.map(s => `<div data-volba="${s.v}"><dt>${VOLBA_LABELS[s.v]} <span class="nv-pocet">${s.lide.length}</span></dt><dd>${s.lide.map(o => `<a href="${escapeHtml(osobaUrl(o.id))}">${escapeHtml(o.jmeno)}</a>${o.klub ? ` <span class="nv-meta">${escapeHtml(o.klub)}</span>` : ''}`).join(', ')}</dd></div>`).join('')}</dl>
    </li>`;
}

/** Sekce „Jak k bodu hlasovali členové výboru“. Poslední hlasování napřed viditelná, starší pod rozbalením. */
export function renderHlasovaniBodu(seznam, osobyById) {
  if (!seznam.length) return '';
  const odKonce = [...seznam].reverse();
  const hned = odKonce.slice(0, HLASOVANI_UKAZAT);
  const dalsi = odKonce.slice(HLASOVANI_UKAZAT);
  return `<section class="nv-hlasovani-sekce" aria-labelledby="nvHlasH">
      <h3 class="nv-mezititulek" id="nvHlasH">Jak k bodu hlasovali členové výboru</h3>
      <p class="nv-perex">Hlasování pléna k tomuto bodu z otevřených dat Sněmovny, nejnovější nahoře. Ukazujeme vystoupení a hlasování vedle sebe; jestli si odpovídají, nehodnotíme. K jednomu bodu se hlasuje víckrát (procedurální návrhy, pozměňovací návrhy, zákon jako celek), o čem se hlasovalo, říká název.</p>
      <ul class="nv-hlasovani-seznam">${hned.map(h => renderHlasovani(h, osobyById)).join('')}</ul>
      ${dalsi.length ? `<details class="nv-vybor"><summary>Dalších ${dalsi.length} ${plural(dalsi.length, 'hlasování', 'hlasování', 'hlasování')} k bodu</summary><ul class="nv-hlasovani-seznam">${dalsi.map(h => renderHlasovani(h, osobyById)).join('')}</ul></details>` : ''}
    </section>`;
}

/** Podstránka jednoho bodu: všechna vystoupení v pořadí, jak zazněla. */
export function renderBodStranka(g, osobyById, hlasovani = []) {
  const n = g.projevy.length;
  const tisk = g.tisk ? ` · <a href="https://www.psp.cz/sqw/historie.sqw?o=10&amp;T=${Number(g.tisk)}" target="_blank" rel="noopener">sněmovní tisk ${Number(g.tisk)}${ikona('ven')}</a>` : '';
  const poradi = [...g.projevy].sort((a, b) => a.datum.localeCompare(b.datum) || a.id.localeCompare(b.id, 'cs', { numeric: true }));
  return `<p class="nv-rubrika">${ikona(g.zdravotni ? 'nemocnice' : 'snemovna')}<span>${g.schuze}. schůze${g.zdravotni ? ' · zdravotnictví' : ''}</span></p>
    <h2 class="nv-bod-titul">${escapeHtml(g.bod ?? 'Bod pořadu se nepodařilo určit')}</h2>
    <p class="nv-meta">${n} ${plural(n, 'vystoupení', 'vystoupení', 'vystoupení')} členů výboru · ${g.slov.toLocaleString('cs-CZ')} slov · ${poradi[0].datum === g.posledni ? escapeHtml(fmtDate(g.posledni)) : `od ${escapeHtml(fmtDate(poradi[0].datum))} do ${escapeHtml(fmtDate(g.posledni))}`}${tisk}</p>
    ${renderRecnici(g.projevy, osobyById, 'Kdo z výboru k bodu mluvil nejvíc')}
    <h3 class="nv-mezititulek">Vystoupení v pořadí, jak zazněla</h3>
    <ul class="nv-tvare nv-tvare-projevy">${poradi.map(p => renderProjev(p, osobyById)).join('')}</ul>
    ${renderHlasovaniBodu(hlasovaniBodu(hlasovani, g), osobyById)}`;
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
      <ul class="nv-tvare nv-tvare-projevy">${g.projevy.map(p => renderProjev(p, osobyById)).join('')}</ul>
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

/** Křivka vývoje indikátoru z jeho řady (posledních 12 bodů). Dekorace: hodnota a rok stojí vedle jako text. */
export function krivka(trend, w = 150, h = 34) {
  const body = (trend ?? []).filter(t => typeof t?.value === 'number').slice(-12);
  if (body.length < 2) return '';
  const min = Math.min(...body.map(t => t.value));
  const max = Math.max(...body.map(t => t.value));
  const x = i => 3 + i * (w - 6) / (body.length - 1);
  const y = v => (max === min ? h / 2 : h - 4 - (v - min) / (max - min) * (h - 8));
  const pts = body.map((t, i) => `${x(i).toFixed(1)},${y(t.value).toFixed(1)}`).join(' ');
  const [lx, ly] = pts.split(' ').at(-1).split(',');
  return `<svg class="nv-krivka" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" focusable="false" data-nv-anim="krivka"><polyline points="${pts}" pathLength="1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${lx}" cy="${ly}" r="3" fill="currentColor"/></svg>
    <span class="nv-meta">${body[0].year}–${body.at(-1).year}</span>`;
}

/** Řádek datového listu: kdo a co napsal, co k tomu měříme (číslo a vývoj), verdikt jako razítko. */
export function renderZaznam(z, { osobyById, indicatorsById, articlesById, now }) {
  const osoba = osobyById.get(z.osoba) ?? {};
  const kdo = [osoba.jmeno, [osoba.funkce, osoba.instituce].filter(Boolean).join(', ')].filter(Boolean).map(escapeHtml).join(' · ');
  const inds = (z.linked_indicators ?? []).map(id => ({ id, ind: indicatorsById.get(id) }));
  const hlavni = inds[0];
  const indOdkaz = ({ id, ind }) => `<a href="indikator-${encodeURIComponent(id)}.html" target="_blank" rel="noopener">${escapeHtml(ind?.name ?? id)}${escapeHtml(fmtValue(ind))}</a>`;
  const clanky = visibleArticles(z.linked_articles, articlesById, now).map(a =>
    `<a href="${escapeHtml(a.slug)}" target="_blank" rel="noopener">${escapeHtml(a.title)}</a>`);
  const overeno = z.stav === 'overeno';
  return `
    <article class="nv-dl" data-stav="${escapeHtml(z.stav)}" id="text-${escapeHtml(z.id)}">
      <div class="nv-dl-tvar">${portret(osoba, 'nv-portret-m')}</div>
      <div class="nv-dl-co">
        <a class="nv-dl-titulek" href="${escapeHtml(z.kde.url)}" target="_blank" rel="noopener">${escapeHtml(z.titulek)}<span class="nv-ven">${ikona('ven')}<span class="sr-only"> (otevře se v nové záložce)</span></span></a>
        <cite class="nv-meta">${kdo} · ${escapeHtml(fmtDate(z.kdy))} · ${escapeHtml(z.kde.nazev)}</cite>
        <p class="nv-dl-tema">${escapeHtml(z.tema)}</p>
        ${renderTagy(tagyZaznamu(z), 4)}
        <details class="nv-dl-vic">
          <summary>${overeno ? 'Ověřované tvrzení a zdůvodnění' : 'Citace a související čtení'}</summary>
          ${z.citace ? `<p class="nv-dl-citace">„${escapeHtml(z.citace)}“</p>` : ''}
          ${overeno ? `<p><span class="nv-k">Ověřované tvrzení</span>${escapeHtml(z.tvrzeni)}</p>
          <p><span class="nv-k">Zdůvodnění verdiktu</span>${escapeHtml(z.verdikt_zduvodneni)}</p>
          ${(z.zdroje ?? []).length ? `<p class="nv-zdroje"><span class="nv-k">Zdroje</span>${z.zdroje.map(s => `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.nazev)}</a>`).join(' · ')}</p>` : ''}` : ''}
          ${inds.length > 1 ? `<p><span class="nv-k">Další indikátory k tématu</span>${inds.slice(1).map(indOdkaz).join(' · ')}</p>` : ''}
          ${clanky.length ? `<p><span class="nv-k">Naše články</span>${clanky.join(' · ')}</p>` : ''}
          ${!z.citace && !overeno && inds.length < 2 && !clanky.length ? '<p class="nv-meta">K tomuto textu zatím nic dalšího nemáme.</p>' : ''}
        </details>
      </div>
      <div class="nv-dl-cislo">${hlavni ? `
        <a class="nv-dl-hodnota" href="indikator-${encodeURIComponent(hlavni.id)}.html" target="_blank" rel="noopener"><b>${typeof hlavni.ind?.value === 'number' ? `${escapeHtml(hlavni.ind.value.toLocaleString('cs-CZ', { maximumFractionDigits: 2 }))}${hlavni.ind.unit ? ` <small>${escapeHtml(hlavni.ind.unit)}</small>` : ''}` : '–'}</b><span>${escapeHtml(hlavni.ind?.name ?? hlavni.id)}${hlavni.ind?.year ? ` (${hlavni.ind.year})` : ''}</span></a>
        ${krivka(hlavni.ind?.trend)}` : ''}
      </div>
      <div class="nv-dl-verdikt">${razitko(z)}</div>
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
      <li><span class="nv-tag nv-tag-kauza">kauza</span>tag kauzy: všechny titulky k ní v čase</li>
      <li><span class="nv-tag">téma</span>tag tématu, nemoci nebo instituce</li>
    </ul>
    <p class="nv-legenda-razitka"><span class="nv-razitko nv-razitko-sedi">Sedí s daty</span><span class="nv-razitko nv-razitko-kontext">Zavádějící kontext</span><span class="nv-razitko nv-razitko-nesedi">Nesedí s daty</span><span class="nv-razitko nv-razitko-nelze">Neověřitelné</span><span class="nv-razitko nv-razitko-tema">Téma a data</span></p>`;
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
        <ul class="nv-tvare nv-tvare-projevy">${ukazka.map(p => renderProjev(p, osobyById, true)).join('')}</ul>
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
  const [hlasy, pRes, data, tRes, hl] = await Promise.all([nacti('data/hlasy.json'), nacti('data/hlasy-portrety.json'), nacti('data/hlasy-projevy.json'), nacti('data/hlasy-tagy.json'), nacti('data/hlasy-hlasovani.json')]);
  nastavPortrety(pRes?.portrety);
  if (tRes) nastavSlovnik(tRes);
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
    el.innerHTML = renderBodStranka(g, osobyById, hl?.hlasovani ?? []) + `<p class="nv-dalsi"><a class="hl-tab" href="hlasy-snemovna.html">Všechny body</a></p>`;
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
  const state = { dny: 2, tema: '', limit: STRANKA, deska: false };
  const stav = el('hlStav');
  if (stav) stav.textContent = `Načteno ${fmtDate(String(deb.generated_at).slice(0, 10))}`;
  ctx.zaznamByUrl = new Map((hlasy.zaznamy ?? []).map(z => [z.kde?.url, z]));
  ctx.pocetKauz = new Map(pocetTagu(deb.polozky.filter(p => !jeDeska(p))).map(r => [r.id, r.n]));
  const nStat = el('nvStat');
  if (nStat) nStat.innerHTML = `${deb.polozky.length.toLocaleString('cs-CZ')} ${plural(deb.polozky.length, 'titulek', 'titulky', 'titulků')} v archivu · ${(hlasy.zaznamy ?? []).length} textů s daty<br>${slovnik.tagy.length} tagů · <a href="hlasy-tema.html">rejstřík tagů</a>`;
  if (el('hlKauzy')) el('hlKauzy').innerHTML = renderKauzy(vObdobi(deb.polozky, 60, today).filter(p => !jeDeska(p)), today) || '<li class="nv-meta">Za poslední dva měsíce žádná sledovaná kauza.</li>';

  const draw = () => {
    const obd = vObdobi(deb.polozky, state.dny, today);
    // Krátké období (výchozí dva dny) si pro titulní stranu půjčuje z posledního týdne, viz rozvrhTitulni.
    const zaloha = state.dny && state.dny < 7 ? vObdobi(deb.polozky, 7, today) : [];
    top.innerHTML = renderTitulni(obd, ctx, zaloha);
    const hlavni = rozvrhTitulni(obd, zaloha).hlavni;
    // Jmenovaných je za den málo: sekce bere aspoň poslední měsíc, aby karty měly co ukázat.
    const kdo = vObdobi(deb.polozky, state.dny && state.dny < 30 ? 30 : state.dny, today).filter(p => p.osoby?.length && p.url !== hlavni?.url).slice(0, 9);
    el('hlKdo').classList.toggle('nv-tvare-malo', kdo.length < 5);
    el('hlKdo').innerHTML = kdo.map((p, i) => renderKarta(p, ctx, i === 0)).join('') || '<li class="nv-meta">V tomto období nikoho ze seznamu titulky nejmenují (kromě hlavní zprávy).</li>';
    const deska = obd.filter(jeDeska);
    const reka = state.deska ? obd : obd.filter(p => !jeDeska(p));
    const temata = pocetTemat(reka);
    el('hlTemata').innerHTML = [['', reka.length], ...temata].map(([id, n]) =>
      `<button type="button" class="hl-tab" data-tema="${escapeHtml(id)}" aria-pressed="${state.tema === id}">${id ? ikona((TEMA_LABELS[id] ?? TEMA_LABELS.ostatni).ikona) : ''}${escapeHtml(id ? (TEMA_LABELS[id] ?? TEMA_LABELS.ostatni).label : 'Vše')} <span class="nv-pocet">${n}</span></button>`).join('');
    const vse = state.tema ? reka.filter(p => p.tema === state.tema) : reka;
    el('hlVse').innerHTML = vse.slice(0, state.limit).map(p => renderPolozka(p, ctx)).join('');
    el('hlDalsi').classList.toggle('hidden', vse.length <= state.limit);
    el('hlEmpty').classList.toggle('hidden', obd.length > 0);
    const d = el('hlDeska');
    if (d) {
      d.classList.toggle('hidden', !deska.length);
      d.setAttribute('aria-pressed', String(state.deska));
      d.textContent = state.deska ? `Skrýt úřední desku (${deska.length})` : `Ukázat i úřední desku: výběrová řízení, pozvánky, oznámení (${deska.length})`;
    }
    oziv();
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
  el('hlDeska')?.addEventListener('click', () => { state.deska = !state.deska; state.limit = STRANKA; draw(); });
  draw();
}

export const DL_HLAVA = '<div class="nv-dl nv-dl-hlava" aria-hidden="true"><span></span><span>Kdo a co napsal</span><span>Co k tomu měříme</span><span>Náš verdikt</span></div>';

/** Oživení při vstupu do okna: razítko dosedne, křivka se dokreslí. Bez pohybu, když si ho čtenář nepřeje. */
function oziv() {
  if (typeof IntersectionObserver === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.documentElement.classList.add('nv-pohyb');
  const io = new IntersectionObserver(zaznamy => {
    for (const z of zaznamy) if (z.isIntersecting) { z.target.classList.add('nv-videt'); io.unobserve(z.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('[data-nv-anim]:not(.nv-videt), .nv-sekce:not(.nv-videt)').forEach(n => io.observe(n));
}

const MESICE_1 = ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'];

/** Časová osa: položky tří druhů (titulek, text s daty, vystoupení) seřazené od nejnovější a rozdělené po měsících. */
export function casovaOsa(polozky) {
  const razene = [...polozky].sort((a, b) => b.kdy.localeCompare(a.kdy) || a.klic.localeCompare(b.klic));
  const mesice = [];
  for (const p of razene) {
    const m = p.kdy.slice(0, 7);
    if (mesice.at(-1)?.mesic !== m) mesice.push({ mesic: m, nazev: `${MESICE_1[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`, polozky: [] });
    mesice.at(-1).polozky.push(p);
  }
  return mesice;
}

const DRUH_POLOZKY = { titulek: { label: 'Titulek', ikona: 'noviny' }, text: { label: 'Text s daty', ikona: 'graf' }, projev: { label: 'Ve Sněmovně', ikona: 'snemovna' } };

export function renderOsa(mesice) {
  return mesice.map(m => `<h3 class="nv-mezititulek">${escapeHtml(m.nazev)} <span class="nv-pocet">${m.polozky.length}</span></h3>
    <ol class="nv-osa">${m.polozky.map(p => `<li class="nv-osa-bod" data-druh="${p.druh}">
      <span class="nv-osa-kdy"><time datetime="${escapeHtml(p.kdy)}">${escapeHtml(fmtDate(p.kdy).replace(/ \d{4}$/, ''))}</time><span class="nv-k">${ikona(DRUH_POLOZKY[p.druh].ikona)}${DRUH_POLOZKY[p.druh].label}</span></span>
      <div class="nv-osa-telo">${p.html}</div></li>`).join('')}</ol>`).join('');
}

/** Rejstřík tagů: podle druhu, uvnitř podle počtu titulků. */
export function renderRejstrikTagu(pocty) {
  const byId = new Map(pocty.map(r => [r.id, r]));
  return Object.entries(slovnik.druhy).filter(([d]) => d !== 'rutina').map(([druh, nazev]) => {
    const tagy = slovnik.tagy.filter(t => t.druh === druh && t.id !== 'ruzne').map(t => ({ t, r: byId.get(t.id) }))
      .sort((a, b) => (b.r?.n ?? 0) - (a.r?.n ?? 0) || a.t.nazev.localeCompare(b.t.nazev, 'cs'));
    return `<h3 class="nv-mezititulek">${escapeHtml(nazev)}</h3>
      <ul class="nv-rejstrik-tagu">${tagy.map(({ t, r }) => `<li><a class="nv-tag${druh === 'kauza' ? ' nv-tag-kauza' : ''}" href="${escapeHtml(tagUrl(t.id))}">${escapeHtml(t.nazev)}</a> <span class="nv-meta">${r ? `${r.n}${r.posledni ? ` · ${escapeHtml(fmtDate(r.posledni))}` : ''}` : '0'}</span></li>`).join('')}</ul>`;
  }).join('');
}

const SPIS_N = 6;
const maTag = (text, id) => tagyTextu(text, slovnik, { bez: ['rutina', 'forma'], max: 99 }).includes(id);

/**
 * Spis tagu: co k němu máme mimo titulky. Indikátory (ručně vybrané v poli „indikatory“ slovníku,
 * jinak podle vzorů v názvu), materiály v legislativě, body pořadu Sněmovny a naše vydané články.
 */
export function spisTagu(tag, { indikatory = [], clanky = [], legislativa = [], projevy = [], kauzy = [], now = new Date() } = {}) {
  const byId = new Map(indikatory.map(i => [i.id, i]));
  const inds = Array.isArray(tag.indikatory)
    ? tag.indikatory.map(id => byId.get(id)).filter(Boolean)
    : indikatory.filter(i => maTag(i.name + ' ' + (i.subdomain ?? ''), tag.id));
  return {
    indikatory: inds.slice(0, SPIS_N),
    legislativa: legislativa.filter(l => maTag(l.title_short ?? l.title ?? '', tag.id)).slice(0, SPIS_N),
    body: skupinyProjevu(projevy.filter(p => tagyProjevu(p).includes(tag.id))).slice(0, SPIS_N),
    clanky: clanky.filter(a => a.slug && isArticleVisible(a, now) && maTag(a.title ?? '', tag.id))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(a.slug).localeCompare(String(b.slug))).slice(0, SPIS_N),
    // Kauzovník: vazbu tag → kauza drží data/kauzy.json v poli hlasy_tagy (ručně, ne podle názvu).
    kauzy: kauzy.filter(k => (k.hlasy_tagy ?? []).includes(tag.id))
      .sort((a, b) => (b.rok_od ?? 0) - (a.rok_od ?? 0) || String(a.id).localeCompare(String(b.id))).slice(0, SPIS_N),
  };
}

export function renderSpis(spis) {
  const hodnota = i => (typeof i.value === 'number' ? i.value.toLocaleString('cs-CZ', { maximumFractionDigits: 2 }) + (i.unit ? ' ' + i.unit : '') : '–');
  const casti = [
    spis.indikatory.length ? '<div class="nv-spis-cast"><span class="nv-k">' + ikona('graf') + 'Co k tomu měříme</span><ul class="nv-spis-ind">' + spis.indikatory.map(i =>
      '<li><a href="indikator-' + encodeURIComponent(i.id) + '.html" target="_blank" rel="noopener"><b>' + escapeHtml(hodnota(i)) + '</b><span>' + escapeHtml(i.name) + (i.year ? ' (' + i.year + ')' : '') + '</span></a>' + krivka(i.trend, 110, 26) + '</li>').join('') + '</ul></div>' : '',
    spis.legislativa.length ? '<div class="nv-spis-cast"><span class="nv-k">' + ikona('vahy') + 'V legislativě</span><ul class="nv-spis-seznam">' + spis.legislativa.map(l =>
      '<li><a href="legislativa.html" target="_blank" rel="noopener">' + escapeHtml(l.title_short ?? l.title) + '</a><span class="nv-meta">' + escapeHtml([l.submitter, l.veklep_status].filter(Boolean).join(' · ')) + '</span></li>').join('') + '</ul></div>' : '',
    spis.body.length ? '<div class="nv-spis-cast"><span class="nv-k">' + ikona('snemovna') + 'Ve Sněmovně</span><ul class="nv-spis-seznam">' + spis.body.map(g =>
      '<li><a href="' + escapeHtml(bodUrl(g.klic)) + '">' + escapeHtml(g.bod ? kratkyBod(g.bod, 110) : 'Bod pořadu se nepodařilo určit') + '</a><span class="nv-meta">' + g.schuze + '. schůze · ' + g.projevy.length + ' vystoupení členů výboru · naposledy ' + escapeHtml(fmtDate(g.posledni)) + '</span></li>').join('') + '</ul></div>' : '',
    spis.clanky.length ? '<div class="nv-spis-cast"><span class="nv-k">' + ikona('noviny') + 'Naše články</span><ul class="nv-spis-seznam">' + spis.clanky.map(a =>
      '<li><a href="' + escapeHtml(a.slug) + '" target="_blank" rel="noopener">' + escapeHtml(a.title) + '</a><span class="nv-meta">' + escapeHtml(fmtDate(a.date)) + '</span></li>').join('') + '</ul></div>' : '',
    (spis.kauzy ?? []).length ? '<div class="nv-spis-cast"><span class="nv-k">' + ikona('vahy') + 'V kauzovníku</span><ul class="nv-spis-seznam">' + spis.kauzy.map(k =>
      '<li><a href="kauzy.html#' + encodeURIComponent(k.id) + '" target="_blank" rel="noopener">' + escapeHtml(k.nazev) + '</a><span class="nv-meta">' + escapeHtml([k.obdobi?.od, k.obdobi?.do].filter(Boolean).join('–')) + '</span></li>').join('') + '</ul></div>' : '',
  ].filter(Boolean);
  if (!casti.length) return '';
  return '<section class="nv-spis" aria-labelledby="nvSpisH"><h3 class="nv-mezititulek" id="nvSpisH">Spis: co k tomu máme mimo titulky</h3><div class="nv-spis-mriz">' + casti.join('') + '</div><p class="nv-meta">Vybráno strojově podle názvu, ne podle obsahu' + ((spis.kauzy ?? []).length ? '; kauzy z kauzovníku přiřazuje redakce' : '') + '. Zařazení neznamená, že indikátor nebo článek dává někomu za pravdu.</p></section>';
}

const MATICE_BEZ = new Set(['ruzne', 'legislativa', 'vlada-a-parlament']);
export const jeClenVyboru = o => Boolean(o?.psp_url) && /Výboru pro zdravotnictví/.test(o?.funkce ?? '');

/**
 * Kdo o čem mluví: členové výboru × nejčastější tagy. Buňka = vystoupení na plénu + titulky, které člena jmenují.
 * Nula znamená jen to, že v našich datech nic není.
 */
export function maticeTemat(projevy, titulky, osoby, n = 8) {
  const clenove = (osoby ?? []).filter(jeClenVyboru);
  const ids = new Set(clenove.map(o => o.id));
  const bunky = new Map();
  const celkem = new Map();
  const pridej = (osoba, tagy) => {
    if (!ids.has(osoba)) return;
    for (const t of new Set(tagy)) {
      const d = slovnik.byId.get(t)?.druh;
      if (!d || d === 'rutina' || d === 'forma' || MATICE_BEZ.has(t)) continue;
      const k = osoba + '|' + t;
      bunky.set(k, (bunky.get(k) ?? 0) + 1);
      celkem.set(t, (celkem.get(t) ?? 0) + 1);
    }
  };
  for (const p of projevy ?? []) pridej(p.osoba, tagyProjevu(p));
  for (const p of titulky ?? []) for (const o of p.osoby ?? []) pridej(o, p.tagy ?? []);
  const sloupce = [...celkem.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([id]) => id);
  const max = Math.max(1, ...sloupce.flatMap(t => clenove.map(o => bunky.get(o.id + '|' + t) ?? 0)));
  const radky = clenove.map(o => {
    const hodnoty = sloupce.map(t => bunky.get(o.id + '|' + t) ?? 0);
    return { osoba: o, hodnoty, soucet: hodnoty.reduce((a, b) => a + b, 0) };
  }).sort((a, b) => b.soucet - a.soucet || a.osoba.jmeno.localeCompare(b.osoba.jmeno, 'cs'));
  return { sloupce, radky, max };
}

export function renderMatice(m) {
  if (!m.sloupce.length) return '<p class="nv-meta">V datech zatím není dost vystoupení na matici.</p>';
  const stupen = v => (v === 0 ? 0 : Math.min(4, 1 + Math.floor(3 * (v - 1) / Math.max(1, m.max - 1))));
  const bez = m.radky.filter(r => r.soucet === 0).length;
  return '<div class="nv-matice-obal"><table class="nv-matice"><caption class="sr-only">Členové Výboru pro zdravotnictví a počet jejich vystoupení a jmenování v titulcích podle tématu</caption><thead><tr><th scope="col">Člen výboru</th>'
    + m.sloupce.map(t => '<th scope="col"><a href="' + escapeHtml(tagUrl(t)) + '">' + escapeHtml(slovnik.byId.get(t).nazev) + '</a></th>').join('') + '<th scope="col">Celkem</th></tr></thead><tbody>'
    + m.radky.map(r => '<tr><th scope="row"><a href="' + escapeHtml(osobaUrl(r.osoba.id)) + '">' + escapeHtml(r.osoba.jmeno) + '</a>' + (r.osoba.klub ? ' <span class="nv-meta">' + escapeHtml(r.osoba.klub) + '</span>' : '') + '</th>'
      + r.hodnoty.map(v => '<td data-s="' + stupen(v) + '">' + (v || '<span class="sr-only">0</span>') + '</td>').join('') + '<td class="nv-matice-soucet">' + r.soucet + '</td></tr>').join('')
    + '</tbody></table></div><p class="nv-meta">' + (bez ? bez + ' ' + plural(bez, 'člen výboru nemá', 'členové výboru nemají', 'členů výboru nemá') + ' v těchto tématech v našich datech žádné vystoupení ani titulek. ' : '')
    + 'Počítáme vystoupení na plénu Sněmovny za posledních 60 dní a titulky, které člena jmenují. Jednání výboru, písemné interpelace ani práce mimo plénum tu nejsou, takže prázdné pole neznamená, že se poslanec tématu nevěnuje.</p>';
}

/** Formulář odběru tagu e-mailem. Ukládá se jen adresa a tag (api/hlasy-odber.js). */
export function renderOdberForm(tag) {
  return `<form class="nv-odber" id="nvOdber" data-tag="${escapeHtml(tag.id)}" novalidate>
      <label class="nv-k" for="nvOdberEmail">Posílat e-mailem</label>
      <span class="nv-odber-radek"><input type="email" id="nvOdberEmail" name="email" autocomplete="email" required placeholder="vas@email.cz">
      <input type="text" name="web" tabindex="-1" autocomplete="off" aria-hidden="true" class="nv-odber-past">
      <button type="submit" class="hl-tab">Odebírat tag ${escapeHtml(tag.nazev)}</button></span>
      <span class="nv-meta">Nejvýš jeden e-mail denně, jen když k tagu něco přibude: titulky a odkazy, sestavené automatem. Uložíme vaši adresu a tento tag, nic dalšího. Odběr začne po potvrzení z e-mailu a každá zpráva má odkaz na odhlášení, které adresu smaže.</span>
      <span class="nv-odber-stav" role="status" aria-live="polite"></span>
    </form>`;
}

/** Odeslání formuláře odběru; `posli` jde v testu nahradit. */
export async function odesliOdber({ email, tag, web = '' }, posli = fetch) {
  try {
    const r = await posli('/api/hlasy-odber', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, tag, web }) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok && d.ok !== false, message: d.message ?? (r.ok ? 'Hotovo.' : 'Odběr e-mailem teď není dostupný. Použijte prosím RSS.') };
  } catch {
    return { ok: false, message: 'Odeslání se nepovedlo. Zkuste to prosím znovu, nebo použijte RSS.' };
  }
}

function zapojOdber(form) {
  if (!form) return;
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const stav = form.querySelector('.nv-odber-stav');
    const email = form.elements.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { stav.textContent = 'Zadejte prosím platnou e-mailovou adresu.'; return; }
    const btn = form.querySelector('button');
    btn.disabled = true; stav.textContent = 'Odesílám…';
    const r = await odesliOdber({ email, tag: form.dataset.tag, web: form.elements.web.value });
    stav.textContent = r.message;
    btn.disabled = false;
    if (r.ok) form.elements.email.value = '';
  });
}

export const feedUrl = (klic, id) => '/api/hlasy-feed?' + klic + '=' + encodeURIComponent(id);

async function initTema(el) {
  const [hlasy, pRes, tRes, deb, pro, ind, art, leg, kz] = await Promise.all([nacti('data/hlasy.json'), nacti('data/hlasy-portrety.json'), nacti('data/hlasy-tagy.json'),
    nacti('data/hlasy-debaty.json'), nacti('data/hlasy-projevy.json'), nacti('data/indicators.json'), nacti('data/articles.json'), nacti('data/legislativa.json'), nacti('data/kauzy.json')]);
  if (!hlasy || !tRes || !deb) { el.innerHTML = '<p class="nv-meta">Data se nepodařilo načíst.</p>'; return; }
  nastavPortrety(pRes?.portrety);
  nastavBudovy(pRes?.budovy);
  nastavSlovnik(tRes);
  document.body.insertAdjacentHTML('afterbegin', kresbyDefs());
  document.querySelectorAll('[data-nv-ik]').forEach(n => { n.insertAdjacentHTML('afterbegin', ikona(n.dataset.nvIk)); });
  const today = new Date().toISOString().slice(0, 10);
  if (document.getElementById('nvDatum')) document.getElementById('nvDatum').textContent = datumSlovy(today);
  const stav = document.getElementById('nvTemaStav');
  if (stav) stav.textContent = `Titulky načteny ${fmtDate(String(deb.generated_at).slice(0, 10))}`;
  const osobyById = new Map((hlasy.osoby ?? []).map(o => [o.id, o]));
  const ctx = {
    zdrojeById: new Map((hlasy.zdroje ?? []).map(z => [z.id, z])), osobyById,
    indicatorsById: new Map((ind?.indicators ?? []).map(i => [i.id, i])),
    articlesById: new Map((art?.articles ?? []).map(a => [a.id, a])), now: new Date(),
  };
  const titulky = deb.polozky.filter(p => p.kdy <= today);
  const q = new URLSearchParams(location.search);
  const tag = slovnik.byId.get(q.get('tag') ?? '');
  const osoba = osobyById.get(q.get('osoba') ?? '');
  const h1 = document.getElementById('hlHeading');
  const pod = document.getElementById('nvTemaPod');
  if (q.get('pohled') === 'kdo-o-cem') {
    document.title = 'Kdo o čem mluví · Zdravotnictví dnes · HSPA Monitor';
    if (h1) h1.textContent = 'Kdo o čem mluví';
    if (pod) pod.textContent = 'Členové Výboru pro zdravotnictví a témata, ke kterým se ozývají';
    el.innerHTML = '<p class="nv-perex">Řádek je člen výboru, sloupec téma. Číslo říká, kolikrát k tématu vystoupil na plénu nebo ho jmenoval titulek. Čím tmavší pole, tím víc.</p>'
      + renderMatice(maticeTemat((pro?.projevy ?? []).filter(p => p.datum <= today), titulky, hlasy.osoby))
      + '<p class="nv-dalsi"><a class="hl-tab" href="hlasy-tema.html">Rejstřík všech tagů</a> <a class="hl-tab" href="hlasy.html">Zdravotnictví dnes</a></p>';
    return;
  }
  if (!tag && !osoba?.jmeno) {
    el.innerHTML = (q.get('tag') || q.get('osoba') ? '<p class="nv-meta">Takový tag ve slovníku není. Tady je celý rejstřík.</p>' : '')
      + `<p class="nv-perex">Každý titulek dostane při sběru tagy podle slovníku: kauzu, téma, nemoc nebo instituci. Tag otevře všechno, co k němu máme, seřazené v čase: titulky, texty s daty i vystoupení ve Sněmovně. Číslo u tagu je počet titulků v archivu a datum posledního.</p>`
      + '<p class="nv-dalsi"><a class="hl-tab" href="hlasy-tema.html?pohled=kdo-o-cem">Kdo o čem mluví: členové výboru podle témat</a></p>'
      + renderRejstrikTagu(pocetTagu(titulky));
    return;
  }
  const sedi = tag ? ids => ids.includes(tag.id) : null;
  const osa = [
    ...titulky.filter(p => (tag ? p.tagy?.includes(tag.id) : p.osoby?.includes(osoba.id)))
      .map(p => ({ druh: 'titulek', kdy: p.kdy, klic: p.url, tagy: p.tagy ?? [], osoby: p.osoby ?? [], html: `<ul class="nv-osa-titulek">${renderPolozka(p, ctx)}</ul>` })),
    ...(hlasy.zaznamy ?? []).filter(z => (tag ? sedi(tagyZaznamu(z)) : z.osoba === osoba.id))
      .map(z => ({ druh: 'text', kdy: z.kdy, klic: z.id, tagy: tagyZaznamu(z), osoby: [z.osoba], html: renderZaznam(z, ctx) })),
    ...(pro?.projevy ?? []).filter(p => p.datum <= today && (tag ? sedi(tagyProjevu(p)) : p.osoba === osoba.id))
      .map(p => ({ druh: 'projev', kdy: p.datum, klic: p.id, tagy: tagyProjevu(p), osoby: [p.osoba], html: `<ul class="nv-tvare nv-tvare-projevy">${renderProjev(p, osobyById, true)}</ul>` })),
  ];
  const nazev = tag ? tag.nazev : osoba.jmeno;
  document.title = `${nazev} · Zdravotnictví dnes · HSPA Monitor`;
  if (h1) h1.textContent = nazev;
  if (pod) pod.textContent = tag ? `${slovnik.druhy[tag.druh] ?? 'Tag'}: všechno, co k tomu máme, jak to šlo za sebou` : [osoba.funkce, osoba.instituce ?? osoba.klub].filter(Boolean).join(', ');
  const n = { titulek: 0, text: 0, projev: 0 };
  for (const p of osa) n[p.druh] += 1;
  const tydny = poTydnech(osa.map(p => p.kdy), today, 12);
  // Souběžné tagy a lidé: s čím a s kým se tag v archivu potkává.
  const spolu = pocetTagu(osa.map(p => ({ kdy: p.kdy, tagy: p.tagy.filter(id => id !== tag?.id) }))).filter(r => slovnik.byId.get(r.id)?.druh !== 'rutina').slice(0, 10);
  const lide = new Map();
  for (const p of osa) for (const id of p.osoby) if (osobyById.get(id)?.jmeno && id !== osoba?.id) lide.set(id, (lide.get(id) ?? 0) + 1);
  const lideTop = [...lide.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  el.innerHTML = `<div class="nv-tema-hlava">
      ${osoba?.jmeno && !tag ? portret(osoba, 'nv-portret-l') : ''}
      <dl class="nv-tema-cisla"><div><dt>Titulky</dt><dd>${n.titulek}</dd></div><div><dt>Texty s daty</dt><dd>${n.text}</dd></div><div><dt>Ve Sněmovně</dt><dd>${n.projev}</dd></div></dl>
      <figure class="nv-tema-graf"><figcaption class="nv-k">Posledních 12 týdnů</figcaption>${sloupky(tydny)}<span class="nv-meta">od ${escapeHtml(fmtDate(tydny[0].od))}, nejvíc ${Math.max(...tydny.map(t => t.n))} za týden</span></figure>
    </div>
    ${spolu.length ? `<p class="nv-tema-spolu"><span class="nv-k">${tag ? 'Objevuje se spolu s' : 'O čem mluví'}</span>${renderTagy(spolu.map(r => r.id), 10)}</p>` : ''}
    ${lideTop.length ? `<p class="nv-tema-spolu"><span class="nv-k">Kdo je u toho jmenován</span><span class="nv-tagy">${lideTop.map(([id, k]) => `<a class="nv-tag" href="${escapeHtml(osobaUrl(id))}">${escapeHtml(osobyById.get(id).jmeno)} ${k}</a>`).join('')}</span></p>` : ''}
    ${tag ? renderSpis(spisTagu(tag, { indikatory: ind?.indicators ?? [], clanky: art?.articles ?? [], legislativa: leg?.items ?? [], projevy: (pro?.projevy ?? []).filter(p => p.datum <= today), kauzy: kz?.kauzy ?? [], now: ctx.now })) : ''}
    <p class="nv-tema-odber"><a class="hl-tab" target="_blank" rel="noopener" href="${escapeHtml(feedUrl(tag ? 'tag' : 'osoba', tag ? tag.id : osoba.id))}">${ikona('noviny')}Odebírat přes RSS</a> <span class="nv-meta">Nové titulky a vystoupení k tomuto ${tag ? 'tagu' : 'jménu'} ve čtečce, bez e-mailu a bez registrace.</span></p>
    ${tag && tag.druh !== 'rutina' ? renderOdberForm(tag) : ''}
    ${osa.length ? renderOsa(casovaOsa(osa)) : '<p class="nv-meta">K tomuto tagu v archivu zatím nic není.</p>'}
    <p class="nv-dalsi"><a class="hl-tab" href="hlasy-tema.html">Rejstřík všech tagů</a> <a class="hl-tab" href="hlasy.html">Zdravotnictví dnes</a></p>`;
  const alt = document.createElement('link');
  alt.rel = 'alternate'; alt.type = 'application/rss+xml'; alt.title = `${nazev} · Zdravotnictví dnes`; alt.href = feedUrl(tag ? 'tag' : 'osoba', tag ? tag.id : osoba.id);
  document.head.appendChild(alt);
  zapojOdber(document.getElementById('nvOdber'));
  oziv();
}

async function init() {
  renderModuleNav('hlasy');
  renderMastheadDate();
  renderRelatedTools('hlasy');
  const bodEl = document.getElementById('nvBod');
  if (bodEl) { await initBod(bodEl).catch(err => { console.error('hlasy-snemovna load failed:', err); bodEl.innerHTML = '<p class="nv-meta">Vystoupení se nepodařilo načíst.</p>'; }); return; }
  const temaEl = document.getElementById('nvTema');
  if (temaEl) { await initTema(temaEl).catch(err => { console.error('hlasy-tema load failed:', err); temaEl.innerHTML = '<p class="nv-meta">Stránku tagu se nepodařilo načíst.</p>'; }); return; }
  const wrap = document.getElementById('hlasyList');
  if (!wrap) return;
  const empty = document.getElementById('hlasyEmpty');
  const badge = document.getElementById('hlasyCount');
  const zdrojeEl = document.getElementById('hlasyZdroje');
  try {
    const [hRes, iRes, aRes, pRes, tRes] = await Promise.all([
      fetch('data/hlasy.json'),
      fetch('data/indicators.json').catch(() => null),
      fetch('data/articles.json').catch(() => null),
      fetch('data/hlasy-portrety.json').catch(() => null),
      fetch('data/hlasy-tagy.json').catch(() => null),
    ]);
    if (!hRes.ok) throw new Error(`HTTP ${hRes.status}`);
    const data = await hRes.json();
    if (tRes?.ok) nastavSlovnik(await tRes.json());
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
    wrap.innerHTML = DL_HLAVA + zaznamy.map(z => renderZaznam(z, ctx)).join('');
    oziv();
  } catch (err) {
    console.error('hlasy load failed:', err);
    if (empty) { empty.textContent = 'Hlasy ze zdravotnictví se nepodařilo načíst.'; empty.classList.remove('hidden'); }
  }
}

if (typeof window !== 'undefined') init();
