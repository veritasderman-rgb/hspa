// Tagy přehledu „Zdravotnictví dnes“: čistá logika nad slovníkem data/hlasy-tagy.json.
// Stejný kód používá sběrač (ingest/fetchers/hlasy.js) i stránka, aby titulek, text
// s daty a vystoupení ve Sněmovně dostaly tag podle jednoho pravidla. Bez jazykového
// modelu: tag = shoda vzoru ze slovníku s textem bez diakritiky.

export const MAX_TAGU = 6;

/** Text bez diakritiky a malými písmeny. */
export function bezDiakritiky(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Jedna část vzoru → regulární výraz: od začátku slova, „$“ na konci = celé slovo. */
function castNaRegex(cast) {
  const cele = cast.endsWith('$');
  const telo = esc(cele ? cast.slice(0, -1) : cast).replace(/ /g, '\\s+');
  return new RegExp(`(^|[^a-z0-9])${telo}${cele ? '(?![a-z0-9])' : ''}`);
}

/** Slovník připravený k použití: vzory přeložené na regulární výrazy, tagy podle id. */
export function sestavSlovnik(data) {
  const tagy = (data?.tagy ?? []).map(t => ({
    ...t,
    testy: (t.vzory ?? []).map(v => v.split('+').map(c => castNaRegex(c.trim()))),
  }));
  return { tagy, byId: new Map(tagy.map(t => [t.id, t])), druhy: data?.druhy ?? {}, zalozni: data?.zalozni ?? {} };
}

/** Tagy textu v pořadí slovníku (kauzy napřed); nic nesedí → záložní tag podle hrubého tématu. */
export function tagyTextu(text, slovnik, { tema = 'ostatni', max = MAX_TAGU, bez = [] } = {}) {
  const t = bezDiakritiky(text);
  const out = [];
  for (const tag of slovnik.tagy) {
    if (bez.includes(tag.druh)) continue;
    if (tag.testy.some(casti => casti.every(re => re.test(t)))) out.push(tag.id);
    if (out.length >= max) break;
  }
  // Úřední oznámení (výběrové řízení, pozvánka) kauzu nesleduje: jinak by devět výběrových řízení udělalo z jednodenní péče kauzu týdne.
  if (out.some(id => slovnik.byId.get(id).druh === 'rutina')) return out.filter(id => slovnik.byId.get(id).druh !== 'kauza');
  if (!out.length) {
    const z = slovnik.zalozni[tema] ?? slovnik.zalozni.ostatni;
    if (z && slovnik.byId.has(z)) out.push(z);
  }
  return out;
}

/** Rutinní úřední sdělení (výběrová řízení, volná místa, pozvánky): patří na úřední desku. */
export function jeRutina(tagy, slovnik) {
  return (tagy ?? []).some(id => slovnik.byId.get(id)?.druh === 'rutina');
}

/** Tagy položky, které stojí za sledování v čase (kauzy). */
export function kauzy(tagy, slovnik) {
  return (tagy ?? []).filter(id => slovnik.byId.get(id)?.druh === 'kauza');
}

export const tagUrl = id => `hlasy-tema.html?tag=${encodeURIComponent(id)}`;
export const osobaUrl = id => `hlasy-tema.html?osoba=${encodeURIComponent(id)}`;

/** Počty položek podle tagu, od nejčastějšího; `posledni` = nejnovější datum. */
export function pocetTagu(polozky, klicData = 'kdy') {
  const m = new Map();
  for (const p of polozky ?? []) {
    for (const id of p.tagy ?? []) {
      const r = m.get(id) ?? { id, n: 0, posledni: '' };
      r.n += 1;
      if ((p[klicData] ?? '') > r.posledni) r.posledni = p[klicData];
      m.set(id, r);
    }
  }
  return [...m.values()].sort((a, b) => b.n - a.n || b.posledni.localeCompare(a.posledni) || a.id.localeCompare(b.id));
}

/** Počet položek po týdnech (pondělí–neděle) za posledních `tydnu` týdnů do `today`; nejstarší první. */
export function poTydnech(data, today, tydnu = 12) {
  const d = new Date(`${today}T00:00:00Z`);
  const pondeli = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000);
  const out = Array.from({ length: tydnu }, (_, i) => ({ od: new Date(pondeli.getTime() - (tydnu - 1 - i) * 7 * 86400000).toISOString().slice(0, 10), n: 0 }));
  for (const k of data ?? []) {
    for (let i = out.length - 1; i >= 0; i--) {
      if (k >= out[i].od) { if (k <= today) out[i].n += 1; break; }
    }
  }
  return out;
}
