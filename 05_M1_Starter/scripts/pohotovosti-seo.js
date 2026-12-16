// Stránky samostatného webu pohotovostí podle toho, co lidé opravdu hledají.
//
// PROČ: rešerše našeptávače (data/pohotovosti-seo.json) ukázala, že dotaz má
// tvar [typ] + [město] — „pohotovost Brno“, „zubní pohotovost Ostrava“,
// „dětská pohotovost Plzeň“, „pohotovostní lékárna Liberec“ — s přívlastky
// otevírací doba, kontakt, dnes, víkend, svátek, cena. Okres ani kraj nikdo
// nehledá. Web proto staví stránku pro každé MĚSTO (ne okres) a pro každý
// typ ve městě, kde takové pracoviště v datech je.
//
// PRAVIDLA, která tu drží obsah poctivý:
//   · Stránka typu vzniká jen tam, kde ve městě pracoviště toho typu je.
//     Kde není, řekne to stránka města a ukáže nejbližší se vzdáleností.
//   · Nadpis neslibuje nic, co na stránce není.
//   · Všechna čísla (hodiny, vzdálenosti, poplatek) se počítají z dat při
//     buildu; žádný text nenese ručně psané číslo.
//   · Rozpisy střídavých služeb se do statických stránek nepečou (stárnou po
//     dnech) — stránka odkáže na vyhledávání, které je čte živě.
//   · Žádná rada podle příznaků (GOVERNANCE.md). Kam s čím patří, říká jen
//     rozcestník z oficiálních zdrojů.
//
// Modul je čistý (žádné čtení souborů, žádné Date.now): vstup data, výstup
// seznam stránek { path, title, description, main, ld }. Do shellu je balí
// scripts/build-pohotovosti-site.js.

import { haversineKm, formatDistance, okresSlug, regionCodeAt } from '../src/pohotovosti-engine.js';
import { placeHtml, rozcestnikHtml, openingSpec, SCHEMA_TYPE, fmtPhone } from './build-pohotovosti-okresy.js';

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const slugify = okresSlug;

/**
 * Typy služeb. `slug` mají jen typy se samostatnou stránkou ve městě; oddíl
 * pro dospělé a denní ambulance žijí na stránce města (stejný záměr hledání
 * jako „pohotovost {město}“ — vlastní stránka by si s ní jen konkurovala).
 */
export const TYPY = [
  { id: 'dospeli', cats: ['lps_dospeli'], slug: null, hub: 'lekarska-pohotovost', nazev: 'Lékařská pohotovost', kratce: 'pro dospělé',
    h2: (m) => `Lékařská pohotovost ${m} pro dospělé`,
    popis: 'Lékařská pohotovostní služba (LPS, dříve LSPP) pro dospělé: potíže, které nepočkají do rána, ale neohrožují život.' },
  { id: 'detska', cats: ['lps_deti'], slug: 'detska-pohotovost', hub: 'detska-pohotovost', nazev: 'Dětská pohotovost', kratce: 'dětská',
    h2: (m) => `Dětská pohotovost ${m}`,
    popis: 'Lékařská pohotovostní služba pro děti a dorost.' },
  { id: 'zubni', cats: ['zubni'], slug: 'zubni-pohotovost', hub: 'zubni-pohotovost', nazev: 'Zubní pohotovost', kratce: 'zubní',
    h2: (m) => `Zubní pohotovost ${m}`,
    popis: 'Zubní (stomatologická) pohotovost: akutní bolest a úrazy zubů mimo ordinační dobu zubaře.' },
  { id: 'lekarna', cats: ['lekarna'], slug: 'pohotovostni-lekarna', hub: 'pohotovostni-lekarna', nazev: 'Pohotovostní lékárna', kratce: 'lékárna',
    h2: (m) => `Pohotovostní lékárna ${m}`,
    popis: 'Lékárenská pohotovostní služba: lékárna otevřená večer, v noci, o víkendu a ve svátek.' },
  { id: 'ambulance', cats: ['ambulance_denni'], slug: null, hub: null, nazev: 'Denní nemocniční ambulance', kratce: 'denní ambulance',
    h2: (m) => `Denní úrazová a chirurgická ambulance ${m}`,
    popis: 'Běžná ambulance nemocnice v denní době. Není to pohotovostní služba podle vyhlášky; před cestou zavolejte.' },
];
const TYP = Object.fromEntries(TYPY.map(t => [t.id, t]));
const typPlace = (p) => TYPY.find(t => t.cats.includes(p.category))?.id ?? null;

/** Slugy, které nesmí obsadit město (stránky webu a typů). */
export const RESERVED = new Set(['index', '404', 'mesta', 'poplatek', 'nez-vyrazite', 'src', 'data', 'assets',
  ...TYPY.map(t => t.hub).filter(Boolean)]);

// ─────────────────────────────────────────────────────────────────────────
// Město z dat
// ─────────────────────────────────────────────────────────────────────────

/** „Praha 4“, „Příbram 1“, „Karviná - Ráj“, „Ostrava-Poruba“, „Plzeň-město“ → jméno města, které lidé píšou. */
export function mestoZObce(obec) {
  let s = String(obec ?? '').trim();
  if (/^Moravská Ostrava/.test(s) || /^Ostrava\s*-/.test(s)) return 'Ostrava';
  s = s.replace(/\s+\d+$/, '').replace(/\s+-\s+.*$/, '').replace(/-město$/, '');
  if (/^Brandýs nad Labem/.test(s)) return 'Brandýs nad Labem';
  return s;
}

/** Okres → okresní město („Brno-venkov“ → Brno, „Hlavní město Praha“ → Praha). */
export function mestoZOkresu(okres) {
  const s = String(okres ?? '').trim();
  if (/^Hlavní město Praha$/i.test(s)) return 'Praha';
  return s.replace(/-(město|venkov|jih|sever|východ|západ)$/, '');
}

const plural = (n, one, few, many) => `${n} ${n === 1 ? one : (n >= 2 && n <= 4 ? few : many)}`;
const pracovist = (n) => plural(n, 'pracoviště', 'pracoviště', 'pracovišť');
const rokDat = (data) => String(data.generated_at ?? '').slice(0, 4);

// ─────────────────────────────────────────────────────────────────────────
// Hodiny slovy
// ─────────────────────────────────────────────────────────────────────────

const DNY = [['mon', 'po'], ['tue', 'út'], ['wed', 'st'], ['thu', 'čt'], ['fri', 'pá'], ['sat', 'so'], ['sun', 'ne']];
const cas = (t) => String(t).replace(/^0(\d)/, '$1');

/** [["00:00","07:00"],["18:00","24:00"]] → „0:00–7:00 a 18:00–24:00“; celý den → „nepřetržitě“; nic → null. */
export function rangesText(ranges) {
  if (!ranges?.length) return null;
  return ranges.map(([a, b]) => (a === '00:00' && b === '24:00') ? 'nepřetržitě' : `${cas(a)}–${cas(b)}`).join(' a ');
}

/**
 * Týdenní rozpis jednou větou: „po–pá 17:00–22:00, so–ne a svátky 8:00–20:00“.
 * Sousední dny se stejnými hodinami se slučují; zavřené dny se vynechávají.
 */
export function hoursSummary(hours) {
  const week = hours?.week;
  if (!week) return null;
  const groups = [];
  for (const [key, label] of DNY) {
    const text = rangesText(week[key]);
    const last = groups[groups.length - 1];
    if (last && last.text === text) last.to = label;
    else groups.push({ from: label, to: label, text });
  }
  const svatek = rangesText(week.holiday);
  const open = groups.filter(g => g.text);
  if (open.length === 1 && open[0].from === 'po' && open[0].to === 'ne' && svatek === open[0].text) {
    return open[0].text === 'nepřetržitě' ? 'nepřetržitě, každý den včetně svátků' : `každý den včetně svátků ${open[0].text}`;
  }
  const parts = open.map(g => ({ label: g.from === g.to ? g.from : `${g.from}–${g.to}`, text: g.text, endsSun: g.to === 'ne' }));
  if (svatek) {
    const tail = parts[parts.length - 1];
    if (tail && tail.endsSun && tail.text === svatek) tail.label += ' a svátky';
    else parts.push({ label: 'svátky', text: svatek });
  }
  return parts.length ? parts.map(p => `${p.label} ${p.text}`).join(', ') : null;
}

// ─────────────────────────────────────────────────────────────────────────
// Model: města, jejich pracoviště a sousedé
// ─────────────────────────────────────────────────────────────────────────

/**
 * @param {object} data       data/pohotovosti.json
 * @param {object} gazetteer  data/obce-gps.json
 * @param {object} seo        data/pohotovosti-seo.json
 * @param {object} [geojson]  data/cz-regions.geojson (kraj města bez pracoviště)
 */
export function buildModel(data, gazetteer, seo, geojson = null) {
  const obce = gazetteer?.obce ?? [];
  const gps = (name, okres) => {
    const hits = obce.filter(o => o[0] === name);
    const hit = hits.find(o => o[3] === okres) ?? hits.find(o => mestoZOkresu(o[3]) === name) ?? (hits.length === 1 ? hits[0] : null);
    return hit ? { lat: hit[1], lon: hit[2], okres: hit[3] || null } : null;
  };
  const krajName = new Map((data.regions ?? []).map(r => [r.kraj_code, r.kraj]));

  const mesta = new Map();
  const ensure = (name, okres) => {
    const slug = slugify(name);
    if (!slug || RESERVED.has(slug)) return null;
    if (!mesta.has(slug)) mesta.set(slug, { name, slug, okres: okres ?? null, kraj: null, kraj_code: null, lat: null, lon: null, places: [], demand: false });
    return mesta.get(slug);
  };

  for (const p of data.places ?? []) {
    if (!p.obec) continue;
    const m = ensure(mestoZObce(p.obec), p.okres);
    if (!m) continue;
    m.places.push(p);
    m.kraj ??= p.kraj; m.kraj_code ??= p.kraj_code;
  }
  // Okresní města a poptávaná města bez vlastního pracoviště.
  const okresy = [...new Set([...obce.map(o => o[3]), ...(data.places ?? []).map(p => p.okres)].filter(Boolean))];
  for (const okres of okresy) ensure(mestoZOkresu(okres), okres);
  for (const t of seo?.demand_towns?.items ?? []) { const m = ensure(t.name, t.okres); if (m) m.demand = true; }

  const withPos = (data.places ?? []).filter(p => p.lat != null);
  for (const m of mesta.values()) {
    const g = gps(m.name, m.okres);
    if (g) { m.lat = g.lat; m.lon = g.lon; }
    else if (m.places.length) {
      const ps = m.places.filter(p => p.lat != null);
      if (ps.length) { m.lat = ps.reduce((s, p) => s + p.lat, 0) / ps.length; m.lon = ps.reduce((s, p) => s + p.lon, 0) / ps.length; }
    }
    if (!m.kraj_code && m.lat != null && geojson) {
      m.kraj_code = regionCodeAt(geojson, m.lat, m.lon) ?? null;
      m.kraj = krajName.get(m.kraj_code) ?? null;
    }
    m.byTyp = Object.fromEntries(TYPY.map(t => [t.id, m.places.filter(p => t.cats.includes(p.category))]));
  }
  // Město bez polohy a bez pracoviště nemá co ukázat.
  for (const [slug, m] of [...mesta]) if (m.lat == null) mesta.delete(slug);

  const all = [...mesta.values()].sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  const sData = all.filter(m => m.places.length);
  for (const m of all) {
    // Nejbližší cizí pracoviště každého typu a nejbližší města s pohotovostí.
    m.nejblizsi = {};
    for (const t of TYPY) {
      if (!t.hub) continue;
      m.nejblizsi[t.id] = withPos
        .filter(p => t.cats.includes(p.category) && slugify(mestoZObce(p.obec)) !== m.slug)
        .map(p => ({ place: p, km: haversineKm(m, p), mesto: slugify(mestoZObce(p.obec)) }))
        .sort((a, b) => a.km - b.km).slice(0, 3);
    }
    m.okoli = sData.filter(o => o.slug !== m.slug)
      .map(o => ({ mesto: o, km: haversineKm(m, o) }))
      .sort((a, b) => a.km - b.km).slice(0, 6);
  }
  const rotace = new Map();
  for (const r of data.rotations ?? []) {
    const typ = TYPY.find(t => t.cats.includes(r.category))?.id;
    if (typ) rotace.set(`${r.kraj_code}|${typ}`, r);
  }
  return { mesta: all, bySlug: mesta, rotace, practical: data.practical ?? {}, generatedAt: data.generated_at ?? '', adviceByKraj: new Map((data.online?.advice_lines ?? []).map(l => [l.kraj_code, l])), rok: rokDat(data) };
}

// ─────────────────────────────────────────────────────────────────────────
// Stavební kameny stránky
// ─────────────────────────────────────────────────────────────────────────

const triage = `
  <aside class="poh-triage" role="note" aria-label="Kdy volat záchrannou službu">
    <p class="poh-triage-lead">
      <strong>Jde o život?</strong> Bezvědomí, dušnost, silná bolest na hrudi, křeče, silné krvácení,
      podezření na mrtvici nebo infarkt&nbsp;— <strong>nehledejte pohotovost</strong>
      a volejte <a href="tel:155" class="poh-triage-call">155</a> (nebo <a href="tel:112">112</a>).
    </p>
  </aside>`;

function crumbsHtml(items) {
  return `
  <nav class="pseo-crumbs" aria-label="Kde jste">
    <ol>${items.map((c, i) => i < items.length - 1
      ? `<li><a href="${esc(c.path)}">${esc(c.name)}</a></li>`
      : `<li aria-current="page">${esc(c.name)}</li>`).join('')}</ol>
  </nav>`;
}

function crumbsLd(items, base) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${base}${c.path === '/' ? '/' : c.path}` })),
  };
}

function placesLd(name, url, places) {
  return {
    '@type': 'ItemList', name, url,
    itemListElement: places.map((p, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: {
        '@type': SCHEMA_TYPE[p.category] ?? 'MedicalClinic',
        name: p.workplace ? `${p.name} — ${p.workplace}` : p.name,
        description: p.category_label,
        address: p.address ? { '@type': 'PostalAddress', streetAddress: p.address, addressLocality: p.obec ?? undefined, postalCode: p.psc ?? undefined, addressCountry: 'CZ' } : undefined,
        geo: p.lat != null ? { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lon } : undefined,
        telephone: p.phone ?? undefined,
        url: p.web ?? undefined,
        openingHoursSpecification: openingSpec(p.hours),
      },
    })),
  };
}

const faqLd = (faq) => ({
  '@type': 'FAQPage',
  mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
});

function faqHtml(faq, id = 'pseoFaqH') {
  if (!faq.length) return '';
  return `
  <section class="pseo-faq" aria-labelledby="${id}">
    <h2 class="pseo-h2" id="${id}">Časté otázky</h2>
    ${faq.map(f => `<details class="pseo-q"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('\n    ')}
  </section>`;
}

const jmeno = (p) => p.workplace ? `${p.name} (${p.workplace})` : p.name;
const kmText = (km) => `${formatDistance(km)} vzdušnou čarou`;

/** Tabulka „o víkendu a ve svátek“: pracoviště × sobota / neděle / svátek. */
function vikendHtml(places, nadpis) {
  const rows = places.filter(p => p.hours?.week).map(p => {
    const w = p.hours.week;
    const c = (k) => esc(rangesText(w[k]) ?? 'zavřeno');
    return `<tr><th scope="row">${esc(jmeno(p))}<span class="pseo-sub">${esc(TYP[typPlace(p)]?.kratce ?? '')}</span></th><td>${c('sat')}</td><td>${c('sun')}</td><td>${c('holiday')}</td></tr>`;
  });
  if (!rows.length) return '';
  return `
  <section class="pseo-sec" id="vikend" aria-labelledby="pseoVikH">
    <h2 class="pseo-h2" id="pseoVikH">${esc(nadpis)}</h2>
    <div class="pseo-scroll"><table class="pseo-table">
      <thead><tr><th scope="col">Pracoviště</th><th scope="col">Sobota</th><th scope="col">Neděle</th><th scope="col">Svátek</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table></div>
    <p class="pseo-note">Rozpis podle zdravotní pojišťovny a kraje. Mění se dovolenými a zástupy, před cestou zavolejte.</p>
  </section>`;
}

function poplatekHtml(practical, jenLekarna = false) {
  const fee = practical?.fee;
  if (!fee) return '';
  return `
  <section class="pseo-sec" id="poplatek" aria-labelledby="pseoFeeH">
    <h2 class="pseo-h2" id="pseoFeeH">Kolik stojí pohotovost</h2>
    <p class="pseo-p">${jenLekarna ? esc(fee.note) : `${esc(fee.text)} ${esc(fee.note)}`}
      <a href="/poplatek">Kdo poplatek neplatí →</a></p>
  </section>`;
}

/** Odstavec o typu, který ve městě chybí: nejbližší pracoviště a případná střídavá služba v kraji. */
function chybiHtml(m, t, model) {
  const near = m.nejblizsi[t.id] ?? [];
  const rot = model.rotace.get(`${m.kraj_code}|${t.id}`);
  const items = near.map(n => {
    const mesto = model.bySlug.get(n.mesto);
    const href = mesto ? (t.slug ? `/${t.slug}-${mesto.slug}` : `/${mesto.slug}`) : null;
    const label = `${jmeno(n.place)}, ${mesto?.name ?? n.place.obec}`;
    return `<li>${href ? `<a href="${href}">${esc(label)}</a>` : esc(label)} · ${esc(kmText(n.km))}${
      n.place.phone ? ` · <a href="tel:${esc(n.place.phone)}">${esc(fmtPhone(n.place.phone))}</a>` : ''}${
      hoursSummary(n.place.hours) ? `<span class="pseo-sub">${esc(hoursSummary(n.place.hours))}</span>` : ''}</li>`;
  }).join('');
  return `
    <p class="pseo-p">${m.places.length ? `Stálé pracoviště tohoto typu přímo pro ${esc(m.name)} v přehledu zdravotní pojišťovny a kraje není.` : ''}${
      rot ? ` V kraji slouží ${esc(t.nazev.toLowerCase())} střídavě různé ordinace podle rozpisu: kdo má službu dnes, ukáže <a href="/?q=${encodeURIComponent(m.name)}">vyhledávání podle města</a>${
        rot.index_url ? ` nebo <a href="${esc(rot.index_url)}" target="_blank" rel="noopener">rozpis pojišťovny</a>` : ''}.` : ''}</p>
    ${items ? `<p class="pseo-p pseo-p-tight">Nejbližší stálá pracoviště:</p><ul class="pseo-near">${items}</ul>` : ''}`;
}

function okoliHtml(m) {
  if (!m.okoli.length) return '';
  return `
  <section class="pseo-sec" id="okoli" aria-labelledby="pseoOkoH">
    <h2 class="pseo-h2" id="pseoOkoH">Nejbližší pohotovosti v okolí</h2>
    <ul class="pseo-chips">${m.okoli.map(o => `<li><a href="/${o.mesto.slug}">Pohotovost ${esc(o.mesto.name)}<span>${esc(formatDistance(o.km))}</span></a></li>`).join('')}</ul>
    <p class="pseo-note">Vzdálenost vzdušnou čarou mezi středy obcí. Podle vaší přesné polohy hledá <a href="/">vyhledávání na úvodní stránce</a>.</p>
  </section>`;
}

function metodaHtml(model) {
  const day = String(model.generatedAt).slice(0, 10);
  return `
  <section class="poh-method" aria-labelledby="pseoMetH">
    <h2 class="ed-areas-h" id="pseoMetH">Odkud data jsou</h2>
    <p class="poh-context-p">
      Rozpisy hodin pocházejí z celostátního přehledu VZP a otevřených dat krajů, adresy a polohy
      z registru poskytovatelů ÚZIS; denní nemocniční ambulance jsou ručně ověřené proti webu nemocnice
      a při každé obnově automaticky kontrolované. Seznam obnovujeme jednou za čtvrtletí, mezi obnovami
      se hodiny mohou změnit: před cestou zavolejte. Stav k ${esc(day)}. Web není oficiálním zdrojem Ministerstva
      zdravotnictví, pojišťoven ani záchranné služby.
    </p>
  </section>`;
}

/** Popisek do výsledku vyhledávání: přidá každou větu, která se ještě vejde do ~158 znaků. */
export function slozPopis(vety, max = 158) {
  let out = '';
  for (const v of vety.filter(Boolean)) {
    const next = out ? `${out} ${v}` : v;
    if (next.length > max && out) continue;
    out = next;
  }
  return out;
}

const ctxPlace = (model) => ({ generatedAt: model.generatedAt, feedback: model.practical?.feedback });

// ─────────────────────────────────────────────────────────────────────────
// Stránka města: „Pohotovost {město}“
// ─────────────────────────────────────────────────────────────────────────

export function faqMesto(m, model) {
  const fee = model.practical?.fee;
  const faq = [];
  const hlavni = [...m.byTyp.dospeli, ...m.byTyp.detska, ...m.byTyp.zubni, ...m.byTyp.lekarna];
  if (hlavni.length) {
    faq.push({ q: `Kde je pohotovost ${m.name}?`,
      a: hlavni.slice(0, 5).map(p => `${jmeno(p)}${p.address ? `, ${p.address}` : ''} (${TYP[typPlace(p)].kratce})`).join('; ') + '.' });
    const sHod = hlavni.filter(p => hoursSummary(p.hours)).slice(0, 4);
    if (sHod.length) faq.push({ q: `Jakou má pohotovost ${m.name} otevírací dobu?`,
      a: sHod.map(p => `${jmeno(p)}: ${hoursSummary(p.hours)}`).join('; ') + '. Před cestou zavolejte, rozpis se mění dovolenými a zástupy.' });
    const sTel = hlavni.filter(p => p.phone).slice(0, 5);
    if (sTel.length) faq.push({ q: `Jaké je telefonní číslo na pohotovost ${m.name}?`,
      a: sTel.map(p => `${jmeno(p)}: ${fmtPhone(p.phone)}`).join('; ') + '. V ohrožení života volejte 155.' });
  } else {
    const n = (m.nejblizsi.dospeli ?? [])[0];
    if (n) faq.push({ q: `Kde je nejbližší pohotovost pro ${m.name}?`,
      a: `Přímo pro ${m.name} stálé pracoviště v přehledu zdravotní pojišťovny a kraje není. Nejbližší lékařská pohotovost pro dospělé: ${jmeno(n.place)}, ${n.place.address ?? n.place.obec}, ${kmText(n.km)}${n.place.phone ? `, telefon ${fmtPhone(n.place.phone)}` : ''}.` });
  }
  for (const id of ['zubni', 'detska', 'lekarna']) {
    const t = TYP[id];
    if (m.byTyp[id].length) continue;
    const n = (m.nejblizsi[id] ?? [])[0];
    if (!n) continue;
    faq.push({ q: `Kde je ${t.nazev.toLowerCase()} pro ${m.name}?`,
      a: `Stálé pracoviště přímo pro ${m.name} v datech není. Nejbližší: ${jmeno(n.place)}, ${n.place.address ?? n.place.obec}, ${kmText(n.km)}${hoursSummary(n.place.hours) ? `; ${hoursSummary(n.place.hours)}` : ''}.` });
  }
  if (fee) faq.push({ q: 'Kolik stojí ošetření na pohotovosti?', a: `${fee.text} ${fee.note}` });
  return faq;
}

export function strankaMesta(m, model, cfg) {
  const path = `/${m.slug}`;
  const maData = m.places.length > 0;
  const typyTu = TYPY.filter(t => m.byTyp[t.id].length);
  const title = maData
    ? `Pohotovost ${m.name} – otevírací doba, adresa a telefon`
    : `Pohotovost ${m.name} – nejbližší pohotovost a otevírací doba`;
  const prvni = [...m.byTyp.dospeli, ...m.byTyp.detska, ...m.places][0];
  const description = maData
    ? slozPopis([
      `Pohotovost ${m.name}: ${pracovist(m.places.length)} (${typyTu.map(t => t.kratce).join(', ')}).`,
      prvni && hoursSummary(prvni.hours) ? `${prvni.name}: ${hoursSummary(prvni.hours)}.` : null,
      'Adresy, telefony, víkend a svátky, poplatek.',
    ])
    : slozPopis([
      `Pohotovost ${m.name}: stálé pracoviště tu v přehledu pojišťovny není.`,
      m.nejblizsi.dospeli?.[0] ? `Nejbližší: ${m.nejblizsi.dospeli[0].place.name} (${mestoZObce(m.nejblizsi.dospeli[0].place.obec)}), ${formatDistance(m.nejblizsi.dospeli[0].km)}.` : null,
      'Otevírací doba, telefon, zubní a dětská pohotovost, lékárna.',
    ]);
  const crumbs = [{ name: cfg.name, path: '/' }, { name: 'Města', path: '/mesta' }, { name: m.name, path }];
  const faq = faqMesto(m, model);

  const chips = [
    ...TYPY.filter(t => t.hub).map(t => `<li><a href="#${t.id}">${esc(t.id === 'dospeli' ? 'Pro dospělé' : t.nazev)}</a></li>`),
    maData ? '<li><a href="#vikend">Víkend a svátek</a></li>' : '',
    '<li><a href="#poplatek">Poplatek</a></li>',
  ].join('');

  const sekce = TYPY.map(t => {
    const ps = m.byTyp[t.id];
    if (!ps.length && !t.hub) return '';
    const vlastni = t.slug && ps.length ? `<p class="pseo-more"><a href="/${t.slug}-${m.slug}">${esc(t.nazev)} ${esc(m.name)} na samostatné stránce →</a></p>` : '';
    return `
  <section class="pseo-sec" id="${t.id}" aria-labelledby="pseoH-${t.id}">
    <h2 class="pseo-h2" id="pseoH-${t.id}">${esc(t.h2(m.name))}</h2>
    <p class="pseo-p pseo-p-tight">${esc(t.popis)}</p>
    ${ps.length
      ? `<div class="pokr-list">${ps.map(p => placeHtml(p, ctxPlace(model))).join('\n')}</div>${vlastni}`
      : chybiHtml(m, t, model)}
  </section>`;
  }).join('');

  const main = `<main id="content">
${triage}
${crumbsHtml(crumbs)}
  <section class="ed-hero ed-hero-slim" aria-labelledby="pseoH">
    <div class="ed-hero-content">
      <div class="ed-kicker">Pohotovost${m.kraj ? ` · ${esc(m.kraj)}` : ''}</div>
      <h1 class="ed-hero-headline" id="pseoH">Pohotovost ${esc(m.name)}</h1>
      <p class="ed-hero-lead">${maData
        ? `${esc(m.name)}: ${pracovist(m.places.length)} pohotovostní a akutní péče (${esc(typyTu.map(t => t.kratce).join(', '))}). U každého otevírací doba, adresa, telefon a stav „teď otevřeno“.`
        : `Přímo pro ${esc(m.name)} stálé pracoviště pohotovostní služby v přehledu zdravotní pojišťovny a kraje není. Níže jsou nejbližší pracoviště podle typu, se vzdáleností, otevírací dobou a telefonem.`}
        Před cestou vždy zavolejte.</p>
      <ul class="pseo-chips pseo-chips-nav">${chips}</ul>
      <p class="poh-hero-note"><a href="/?q=${encodeURIComponent(m.name)}">→ Hledat podle přesné polohy a ukázat, co má otevřeno právě teď</a></p>
    </div>
  </section>
${sekce}
${vikendHtml(m.places, `Pohotovost ${m.name} o víkendu a ve svátek`)}
${poplatekHtml(model.practical)}
${okoliHtml(m)}
${rozcestnikHtml(model.practical, model.adviceByKraj.get(m.kraj_code) ?? null)}
${faqHtml(faq)}
${metodaHtml(model)}
</main>`;

  const graph = [crumbsLd(crumbs, cfg.url)];
  if (maData) graph.push(placesLd(`Pohotovost ${m.name}`, `${cfg.url}${path}`, m.places));
  if (faq.length) graph.push(faqLd(faq));
  return { path, kind: 'mesto', title, description, main, ld: { '@context': 'https://schema.org', '@graph': graph }, priority: maData ? '0.8' : '0.5' };
}

// ─────────────────────────────────────────────────────────────────────────
// Stránka typu ve městě: „Zubní pohotovost {město}“
// ─────────────────────────────────────────────────────────────────────────

export function strankaTypu(m, t, model, cfg) {
  const ps = m.byTyp[t.id];
  const path = `/${t.slug}-${m.slug}`;
  const title = `${t.nazev} ${m.name} – otevírací doba, adresa a telefon`;
  const p0 = ps[0];
  const description = slozPopis([
    `${t.nazev} ${m.name}: ${ps.length === 1 ? `${p0.name}${p0.address ? `, ${p0.address}` : ''}` : pracovist(ps.length)}.`,
    hoursSummary(p0.hours) ? `Otevřeno ${hoursSummary(p0.hours)}.` : null,
    p0.phone ? `Telefon ${fmtPhone(p0.phone)}.` : null,
    t.id === 'lekarna' ? 'Víkend a svátky.' : 'Víkend, svátky, poplatek.',
  ]);
  const crumbs = [{ name: cfg.name, path: '/' }, { name: t.nazev, path: `/${t.hub}` }, { name: m.name, path }];
  const fee = model.practical?.fee;
  const faq = [
    { q: `Kde je ${t.nazev.toLowerCase()} ${m.name}?`, a: ps.slice(0, 5).map(p => `${jmeno(p)}${p.address ? `, ${p.address}` : ''}`).join('; ') + '.' },
    ...(ps.some(p => hoursSummary(p.hours)) ? [{ q: `Kdy má ${t.nazev.toLowerCase()} ${m.name} otevřeno?`,
      a: ps.filter(p => hoursSummary(p.hours)).slice(0, 4).map(p => `${jmeno(p)}: ${hoursSummary(p.hours)}`).join('; ') + '. Před cestou zavolejte.' }] : []),
    ...(ps.some(p => p.phone) ? [{ q: `Na jakém čísle je ${t.nazev.toLowerCase()} ${m.name}?`,
      a: ps.filter(p => p.phone).slice(0, 5).map(p => `${jmeno(p)}: ${fmtPhone(p.phone)}`).join('; ') + '.' }] : []),
    ...(fee ? [{ q: t.id === 'lekarna' ? 'Platí se v pohotovostní lékárně poplatek?' : `Kolik stojí ${t.nazev.toLowerCase()}?`,
      a: t.id === 'lekarna' ? fee.note : `${fee.text} ${fee.note}` }] : []),
  ];
  const dalsi = (m.nejblizsi[t.id] ?? []).map(n => {
    const mesto = model.bySlug.get(n.mesto);
    return mesto ? `<li><a href="/${t.slug}-${mesto.slug}">${esc(t.nazev)} ${esc(mesto.name)}<span>${esc(formatDistance(n.km))}</span></a></li>` : '';
  }).filter((x, i, a) => x && a.indexOf(x) === i).join('');
  const rot = model.rotace.get(`${m.kraj_code}|${t.id}`);

  const main = `<main id="content">
${triage}
${crumbsHtml(crumbs)}
  <section class="ed-hero ed-hero-slim" aria-labelledby="pseoH">
    <div class="ed-hero-content">
      <div class="ed-kicker">${esc(t.nazev)}${m.kraj ? ` · ${esc(m.kraj)}` : ''}</div>
      <h1 class="ed-hero-headline" id="pseoH">${esc(t.nazev)} ${esc(m.name)}</h1>
      <p class="ed-hero-lead">${esc(t.popis)} ${esc(m.name)}: ${pracovist(ps.length)} s otevírací dobou, adresou, telefonem a stavem „teď otevřeno“. Před cestou vždy zavolejte.</p>
      <p class="poh-hero-note"><a href="/${m.slug}">→ Všechny pohotovosti: ${esc(m.name)}</a> (pro dospělé, dětská, zubní, lékárna)</p>
    </div>
  </section>
  <section class="pseo-sec" aria-label="${esc(t.nazev)} ${esc(m.name)}: pracoviště">
    <div class="pokr-list">${ps.map(p => placeHtml(p, ctxPlace(model))).join('\n')}</div>
    ${rot ? `<p class="pseo-p">Vedle stálých pracovišť slouží v kraji ${esc(t.nazev.toLowerCase())} i střídavě další ordinace podle rozpisu: kdo má službu dnes, ukáže <a href="/?q=${encodeURIComponent(m.name)}">vyhledávání podle města</a>.</p>` : ''}
  </section>
${vikendHtml(ps, `${t.nazev} ${m.name} o víkendu a ve svátek`)}
${poplatekHtml(model.practical, t.id === 'lekarna')}
${dalsi ? `
  <section class="pseo-sec" aria-labelledby="pseoDalH">
    <h2 class="pseo-h2" id="pseoDalH">${esc(t.nazev)} v okolí</h2>
    <ul class="pseo-chips">${dalsi}</ul>
    <p class="pseo-note">Vzdálenost vzdušnou čarou. <a href="/${t.hub}">${esc(t.nazev)} v celé ČR →</a></p>
  </section>` : ''}
${rozcestnikHtml(model.practical, model.adviceByKraj.get(m.kraj_code) ?? null)}
${faqHtml(faq)}
${metodaHtml(model)}
</main>`;

  return { path, kind: 'typ', title, description, main, priority: '0.7',
    ld: { '@context': 'https://schema.org', '@graph': [crumbsLd(crumbs, cfg.url), placesLd(`${t.nazev} ${m.name}`, `${cfg.url}${path}`, ps), faqLd(faq)] } };
}

// ─────────────────────────────────────────────────────────────────────────
// Rozcestníky: typ v celé ČR, seznam měst
// ─────────────────────────────────────────────────────────────────────────

const HUB_TEXT = {
  'lekarska-pohotovost': {
    title: 'Lékařská pohotovost (LPS, LSPP) – kde má otevřeno',
    h1: 'Lékařská pohotovost pro dospělé',
    lead: 'Lékařská pohotovostní služba, zkráceně LPS a dříve LSPP, ošetřuje mimo ordinační dobu praktických lékařů potíže, které nepočkají do rána, ale neohrožují život. Od 1. ledna 2026 ji zajišťují zdravotní pojišťovny.',
  },
  'detska-pohotovost': {
    title: 'Dětská pohotovost – kde má otevřeno, adresy a telefony',
    h1: 'Dětská pohotovost',
    lead: 'Lékařská pohotovostní služba pro děti a dorost: večer, o víkendu a ve svátek, kdy má dětský lékař zavřeno.',
  },
  'zubni-pohotovost': {
    title: 'Zubní pohotovost – kde má otevřeno, adresy a telefony',
    h1: 'Zubní pohotovost',
    lead: 'Zubní pohotovost ošetřuje akutní bolest a úrazy zubů mimo ordinační dobu zubaře. Ve většině krajů mimo velká města slouží střídavě různé ordinace; stálá pracoviště jsou níže.',
  },
  'pohotovostni-lekarna': {
    title: 'Pohotovostní lékárna – nonstop a večerní lékárny v ČR',
    h1: 'Pohotovostní lékárna',
    lead: 'Lékárenská pohotovostní služba: lékárny otevřené večer, v noci, o víkendu a ve svátek. Regulační poplatek se v nich neplatí.',
  },
};

export function strankaHubu(t, model, cfg) {
  const txt = HUB_TEXT[t.hub];
  const path = `/${t.hub}`;
  const mesta = model.mesta.filter(m => m.byTyp[t.id].length);
  const pocet = mesta.reduce((n, m) => n + m.byTyp[t.id].length, 0);
  const kraje = new Map();
  for (const m of mesta) { const k = m.kraj ?? 'Ostatní'; if (!kraje.has(k)) kraje.set(k, []); kraje.get(k).push(m); }
  const rotKraje = [...model.rotace.entries()].filter(([k]) => k.endsWith(`|${t.id}`)).map(([, r]) => r);
  const crumbs = [{ name: cfg.name, path: '/' }, { name: txt.h1, path }];
  const fee = model.practical?.fee;
  const faq = [
    ...(fee ? [{ q: t.id === 'lekarna' ? 'Platí se v pohotovostní lékárně poplatek?' : `Kolik stojí ${t.nazev.toLowerCase()}?`, a: t.id === 'lekarna' ? fee.note : `${fee.text} ${fee.note}` }] : []),
    ...(model.practical?.triage ?? []).filter(r => r.urgent && r.faq?.q).slice(0, 1).map(r => ({ q: r.faq.q, a: r.faq.a })),
  ];
  const description = slozPopis([
    `${txt.h1}: ${pracovist(pocet)} v ${plural(mesta.length, 'městě', 'městech', 'městech')} ČR.`,
    'Otevírací doba, adresa, telefon, víkend a svátky.',
    'Podle města i podle vaší polohy.',
  ]);
  const href = (m) => t.slug ? `/${t.slug}-${m.slug}` : `/${m.slug}`;
  const main = `<main id="content">
${triage}
${crumbsHtml(crumbs)}
  <section class="ed-hero ed-hero-slim" aria-labelledby="pseoH">
    <div class="ed-hero-content">
      <div class="ed-kicker">Celá ČR · ${pracovist(pocet)}</div>
      <h1 class="ed-hero-headline" id="pseoH">${esc(txt.h1)}</h1>
      <p class="ed-hero-lead">${esc(txt.lead)}</p>
      <p class="poh-hero-note"><a href="/">→ Najít nejbližší podle města nebo polohy, včetně toho, co má otevřeno právě teď</a></p>
    </div>
  </section>
${[...kraje.entries()].sort((a, b) => a[0].localeCompare(b[0], 'cs')).map(([kraj, ms]) => `
  <section class="pseo-sec" aria-label="${esc(kraj)}">
    <h2 class="pseo-h2">${esc(txt.h1)} · ${esc(kraj)}</h2>
    <ul class="pseo-hub">${ms.map(m => `<li><a href="${href(m)}">${esc(t.nazev)} ${esc(m.name)}</a>${
      m.byTyp[t.id].map(p => `<span class="pseo-sub">${esc(jmeno(p))}${hoursSummary(p.hours) ? ` · ${esc(hoursSummary(p.hours))}` : ''}</span>`).join('')}</li>`).join('')}</ul>
  </section>`).join('')}
${rotKraje.length ? `
  <section class="pseo-sec" aria-labelledby="pseoRotH">
    <h2 class="pseo-h2" id="pseoRotH">Kraje se střídavou službou</h2>
    <p class="pseo-p">V těchto krajích slouží ${esc(t.nazev.toLowerCase())} střídavě různé ordinace podle rozpisu. Kdo má službu dnes, ukáže <a href="/">vyhledávání</a> po zadání města.</p>
    <ul class="pseo-chips">${rotKraje.map(r => `<li><a href="${esc(r.index_url ?? '/')}" target="_blank" rel="noopener">${esc(r.kraj)}<span>rozpis</span></a></li>`).join('')}</ul>
  </section>` : ''}
${poplatekHtml(model.practical, t.id === 'lekarna')}
${faqHtml(faq)}
${metodaHtml(model)}
</main>`;
  return { path, kind: 'hub', title: txt.title, description, main, priority: '0.9',
    ld: { '@context': 'https://schema.org', '@graph': [crumbsLd(crumbs, cfg.url), ...(faq.length ? [faqLd(faq)] : [])] } };
}

/** Všechna města od A do Ž — vstup pro crawler i pro člověka, který nechce hledat. */
export function mestaListHtml(model) {
  const skupiny = new Map();
  for (const m of model.mesta) {
    const ch = m.name.slice(0, 2).toUpperCase() === 'CH' ? 'CH' : m.name[0].toUpperCase();
    if (!skupiny.has(ch)) skupiny.set(ch, []);
    skupiny.get(ch).push(m);
  }
  return [...skupiny.entries()].sort((a, b) => a[0].localeCompare(b[0], 'cs')).map(([ch, ms]) => `
    <div class="pseo-az"><h3>${esc(ch)}</h3><ul>${ms.map(m => `<li><a href="/${m.slug}">Pohotovost ${esc(m.name)}</a>${
      TYPY.filter(t => t.slug && m.byTyp[t.id].length).map(t => ` · <a href="/${t.slug}-${m.slug}">${esc(t.kratce)}</a>`).join('')}</li>`).join('')}</ul></div>`).join('');
}

export function strankaMest(model, cfg) {
  const path = '/mesta';
  const crumbs = [{ name: cfg.name, path: '/' }, { name: 'Města', path }];
  const sData = model.mesta.filter(m => m.places.length).length;
  const main = `<main id="content">
${triage}
${crumbsHtml(crumbs)}
  <section class="ed-hero ed-hero-slim" aria-labelledby="pseoH">
    <div class="ed-hero-content">
      <div class="ed-kicker">Celá ČR</div>
      <h1 class="ed-hero-headline" id="pseoH">Pohotovost podle města</h1>
      <p class="ed-hero-lead">${plural(model.mesta.length, 'město', 'města', 'měst')} od A do Ž; stálé pracoviště pohotovostní služby má ${sData} z nich, u ostatních ukazujeme nejbližší. U každého města otevírací doba, adresa a telefon.</p>
      <p class="poh-hero-note"><a href="/">→ Nebo napište obec do vyhledávání: zná všech 6 256 obcí ČR</a></p>
    </div>
  </section>
  <section class="pseo-sec" aria-label="Města">${mestaListHtml(model)}</section>
${metodaHtml(model)}
</main>`;
  return { path, kind: 'hub', title: 'Pohotovost podle města – seznam měst od A do Ž', priority: '0.6',
    description: slozPopis([`Pohotovost pro ${model.mesta.length} měst ČR: lékařská, dětská, zubní a lékárenská.`, 'Otevírací doba, adresa a telefon pro každé město.']),
    main, ld: { '@context': 'https://schema.org', '@graph': [crumbsLd(crumbs, cfg.url)] } };
}

// ─────────────────────────────────────────────────────────────────────────
// Poplatek a „než vyrazíte“ — jen z ověřených polí data.practical
// ─────────────────────────────────────────────────────────────────────────

const datumCz = (iso) => { const [y, mo, d] = String(iso ?? '').split('-').map(Number); return Number.isFinite(d) ? `${d}. ${mo}. ${y}` : ''; };
const zdrojHtml = (src, verified) => src?.url
  ? `<p class="pseo-note">Zdroj: <a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.name)}</a>${verified ? `, ověřeno ${esc(datumCz(verified))}` : ''}.</p>` : '';

export function strankaPoplatku(model, cfg) {
  const fee = model.practical?.fee;
  if (!fee) return null;
  const path = '/poplatek';
  const crumbs = [{ name: cfg.name, path: '/' }, { name: 'Poplatek', path }];
  const faq = [
    { q: `Kolik stojí pohotovost v roce ${model.rok}?`, a: fee.text },
    { q: 'Kdo poplatek na pohotovosti neplatí?', a: `Poplatek se neplatí, když: ${fee.exemptions.join('; ')}.` },
    { q: 'Platí se poplatek v pohotovostní lékárně nebo za záchranku?', a: fee.note },
  ];
  const main = `<main id="content">
${triage}
${crumbsHtml(crumbs)}
  <section class="ed-hero ed-hero-slim" aria-labelledby="pseoH">
    <div class="ed-hero-content">
      <div class="ed-kicker">${esc(fee.label)}</div>
      <h1 class="ed-hero-headline" id="pseoH">Poplatek na pohotovosti: ${esc(fee.amount_czk)} Kč</h1>
      <p class="ed-hero-lead">${esc(fee.text)} ${esc(fee.note)}</p>
    </div>
  </section>
  <section class="pseo-sec" aria-labelledby="pseoExH">
    <h2 class="pseo-h2" id="pseoExH">Kdo poplatek neplatí</h2>
    <ul class="pseo-list">${fee.exemptions.map(e => `<li>${esc(e)}</li>`).join('')}</ul>
    ${zdrojHtml(fee.source, fee.verified_at)}
  </section>
  <section class="pseo-sec" aria-labelledby="pseoKdeH">
    <h2 class="pseo-h2" id="pseoKdeH">Kde je nejbližší pohotovost</h2>
    <ul class="pseo-chips">${TYPY.filter(t => t.hub).map(t => `<li><a href="/${t.hub}">${esc(t.nazev)}</a></li>`).join('')}<li><a href="/mesta">Podle města</a></li><li><a href="/nez-vyrazite">Co s sebou</a></li></ul>
  </section>
${faqHtml(faq)}
${metodaHtml(model)}
</main>`;
  return { path, kind: 'info', title: `Poplatek na pohotovosti ${model.rok}: ${fee.amount_czk} Kč – kdo platí a kdo ne`, priority: '0.7',
    description: slozPopis([fee.text, `Kdo neplatí: ${fee.exemptions[0]} a další výjimky.`, fee.note]),
    main, ld: { '@context': 'https://schema.org', '@graph': [crumbsLd(crumbs, cfg.url), faqLd(faq)] } };
}

export function strankaNezVyrazite(model, cfg) {
  const kroky = model.practical?.before_you_go ?? [];
  const cekani = model.practical?.expectations ?? [];
  if (!kroky.length) return null;
  const path = '/nez-vyrazite';
  const crumbs = [{ name: cfg.name, path: '/' }, { name: 'Než vyrazíte', path }];
  const doklady = kroky.find(k => k.id === 'doklady');
  const poradi = kroky.find(k => k.id === 'poradi');
  const faq = [
    ...(doklady ? [{ q: 'Ošetří mě na pohotovosti bez kartičky pojištěnce?', a: doklady.text }] : []),
    ...(poradi ? [{ q: 'Proč se na pohotovosti čeká a jak se určuje pořadí?', a: poradi.text }] : []),
    ...(model.practical?.triage ?? []).filter(r => r.urgent && r.faq?.q).slice(0, 1).map(r => ({ q: r.faq.q, a: r.faq.a })),
  ];
  const main = `<main id="content">
${triage}
${crumbsHtml(crumbs)}
  <section class="ed-hero ed-hero-slim" aria-labelledby="pseoH">
    <div class="ed-hero-content">
      <div class="ed-kicker">Než vyrazíte</div>
      <h1 class="ed-hero-headline" id="pseoH">Co s sebou na pohotovost a co tam čekat</h1>
      <p class="ed-hero-lead">Šest věcí, které ušetří čas vám i ostatním, a co říkají oficiální zdroje o tom, jak pohotovost a urgentní příjem fungují.</p>
    </div>
  </section>
  <section class="pseo-sec" aria-labelledby="pseoSebH">
    <h2 class="pseo-h2" id="pseoSebH">Co si vzít a připravit</h2>
    <ol class="pseo-steps">${kroky.map(k => `<li><strong>${esc(k.title)}</strong><span>${esc(k.text)}</span></li>`).join('')}</ol>
  </section>
${cekani.length ? `
  <section class="pseo-sec" aria-labelledby="pseoCekH">
    <h2 class="pseo-h2" id="pseoCekH">Co na pohotovosti čekat</h2>
    ${cekani.map(c => `<div class="pseo-block"><h3>${esc(c.title)}</h3><p class="pseo-p pseo-p-tight">${esc(c.text)}</p>${zdrojHtml(c.source, c.verified_at)}</div>`).join('')}
  </section>` : ''}
${poplatekHtml(model.practical)}
${rozcestnikHtml(model.practical, null)}
${faqHtml(faq)}
${metodaHtml(model)}
</main>`;
  return { path, kind: 'info', title: 'Co s sebou na pohotovost: doklady, léky, čekání', priority: '0.6',
    description: slozPopis(['Co si vzít na pohotovost: kartička pojišťovny, seznam léků, poslední zprávy.', 'Ošetří vás i bez kartičky.', 'Proč se čeká a jak se určuje pořadí.']),
    main, ld: { '@context': 'https://schema.org', '@graph': [crumbsLd(crumbs, cfg.url), ...(faq.length ? [faqLd(faq)] : [])] } };
}

// ─────────────────────────────────────────────────────────────────────────
// Všechny stránky najednou
// ─────────────────────────────────────────────────────────────────────────

export function vsechnyStranky(model, cfg) {
  const pages = [];
  for (const m of model.mesta) {
    pages.push(strankaMesta(m, model, cfg));
    for (const t of TYPY) if (t.slug && m.byTyp[t.id].length) pages.push(strankaTypu(m, t, model, cfg));
  }
  for (const t of TYPY) if (t.hub) pages.push(strankaHubu(t, model, cfg));
  pages.push(strankaMest(model, cfg));
  for (const p of [strankaPoplatku(model, cfg), strankaNezVyrazite(model, cfg)]) if (p) pages.push(p);
  const seen = new Set();
  for (const p of pages) {
    if (seen.has(p.path)) throw new Error(`pohotovosti-seo: dvě stránky na adrese ${p.path}`);
    seen.add(p.path);
  }
  return pages;
}

/** Stará okresní adresa → adresa města (pro přesměrování z hlavního webu i uvnitř samostatného). */
export function okresRedirects(okresSlugs, model) {
  const out = [];
  for (const o of okresSlugs) {
    if (model.bySlug.has(o.slug)) continue;
    const target = slugify(mestoZOkresu(o.okres));
    if (model.bySlug.has(target)) out.push({ from: o.slug, to: target });
  }
  return out;
}

/** Odkazy na typy a města pro úvodní stránku (statické, aby je viděl crawler). */
export function uvodOdkazyHtml(model) {
  return `
    <ul class="pseo-chips pseo-chips-nav">${TYPY.filter(t => t.hub).map(t => `<li><a href="/${t.hub}">${esc(t.nazev)}</a></li>`).join('')}<li><a href="/poplatek">Poplatek</a></li><li><a href="/nez-vyrazite">Co s sebou</a></li><li><a href="/mesta">Všechna města</a></li></ul>
    <ul class="poh-okres-links" id="pohOkresLinks">${model.mesta.filter(m => m.places.length).map(m => `<li><a href="/${m.slug}">${esc(m.name)}</a></li>`).join('')}</ul>`;
}
