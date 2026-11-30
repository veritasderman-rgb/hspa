// Parsery zpráv o síti zdravotních pojišťoven (§ 52a zákona č. 48/1997 Sb.).
//
// Vstup: text z `pdftotext` (ingest/fetchers/pojistovny_zpravy_siti.js) a surové odpovědi reportu
// ZP MV ČR (pojistovny_zpravy_siti_zpmv.js). Výstup: řádky v jednom tvaru na pojišťovnu.
// Čisté funkce bez I/O; každý parser hlásí řádky, kterým nerozuměl, do pole `nerozpoznano`,
// aby tichá ztráta dat neprošla (transform na neprázdné pole spadne).

/** „5 384,9“ → 5384.9, „-0,2“ → -0.2, „1 302“ → 1302; nečíslo → null. */
export function cislo(s) {
  if (s == null) return null;
  const t = String(s).replace(/[\s ]/g, '').replace(',', '.').replace('−', '-');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

/** Klíč pro párování názvů území napříč pojišťovnami (bez diakritiky, mezer a interpunkce). */
export function klic(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

const KRAJ_RE = /^(Hlavní město Praha|Kraj Vysočina|.+ kraj)$/;

// ---------------------------------------------------------------------------------------------
// VZP (111) — pdftotext -layout, jeden obor = jeden soubor
// ---------------------------------------------------------------------------------------------

/**
 * Řádek tabulky: název území, pracoviště loni a letos, změna, úvazky loni a letos, změna,
 * pojištěnci, zájem (ANO/NE), potřebné úvazky („0“, „1“, „3 a více“).
 */
export function parseVzp(text) {
  const radky = [];
  const nerozpoznano = [];
  const hlava = text.slice(0, text.indexOf('Vývoj počtu pracovišť a úvazků - členění'));
  const obor = (text.match(/^\s*Obor (.+?)\s*$/m) || [])[1] || null;
  const stavK = (text.match(/Zpráva o síti k (\d+)\. (\d+)\. (\d{4})/) || []).slice(1);
  const veta = hlava.replace(/\s+/g, ' ');
  const kody = [...new Set(((veta.match(/pracovišti odbornost\S* (.+?)\. Vývoj/) || [])[1] || '').match(/\b\d{3}\b/g) || [])];
  const urovenText = (text.match(/členění dle (správních obvodů ORP|území okresů|území krajů)/) || [])[1] || '';
  const uroven = urovenText.includes('ORP') ? 'orp' : urovenText.includes('okres') ? 'okres' : urovenText.includes('kraj') ? 'kraj' : null;

  const souhrnRadek = (popis) => {
    const m = hlava.match(new RegExp(`^\\s*${popis}\\S*\\s{2,}(\\S.*?)\\s{2,}(\\S.*?)\\s{2,}(\\S.*?)\\s*$`, 'm'));
    return m ? { predtim: cislo(m[1]), nyni: cislo(m[2]), zmena: cislo(m[3]) } : null;
  };
  const souhrn = { pojistenci: souhrnRadek('Počet pojištěnců'), pracoviste: souhrnRadek('Počet pracovišť'), uvazky: souhrnRadek('Počet úvazků') };
  const poznamky = {
    pojistenci: ((hlava.match(/¹ (.+)/) || [])[1] || '').trim(),
    uvazky: ((hlava.match(/² (.+)/) || [])[1] || '').trim(),
  };

  let kraj = null;
  // za tabulkou může být výčet „Konkrétní obce se zhoršenou dostupností“ (kraj, ORP, obce) — jde zvlášť
  const [teloTab, teloObce = ''] = text.slice(text.indexOf('Vývoj počtu pracovišť a úvazků - členění')).split(/^\s*Konkrétní obce se zhoršenou dostupností zdravotních služeb\s*$/m);
  const obce = [];
  for (const raw of teloObce.split('\n')) {
    const t = raw.replace(/\f/g, '').trim().split(/\s{2,}/);
    if (t.length === 3 && KRAJ_RE.test(t[0])) obce.push({ kraj: t[0], orp: t[1], obce: t[2].split(/,\s*/) });
  }
  const telo = teloTab;
  for (const raw of telo.split('\n')) {
    const line = raw.replace(/\f/g, '').trim();
    if (!line) continue;
    if (KRAJ_RE.test(line) && uroven !== 'kraj') { kraj = line; continue; }
    if (/^(Vývoj počtu|Zpráva o síti|Obor |Počet pracovišť|Název |[³⁴⁵⁶⁷]|Zpracovatel|Vytvořeno|\d{4}\s+\d{4})/.test(line)) continue;
    const t = line.split(/\s{2,}/);
    if (/^⁸|^obcích se zhoršenou/.test(line)) continue;
    const jenObce = /⁸$/.test(t[8] || '');
    if (jenObce) t[8] = t[8].slice(0, -1);
    if (t.length !== 10 || !/^(ANO|NE)$/.test(t[8])) { nerozpoznano.push(line); continue; }
    const n = t.slice(1, 8).map(cislo);
    if (n.some((x) => x == null)) { nerozpoznano.push(line); continue; }
    const jeKraj = uroven === 'kraj';
    radky.push({
      uzemi: t[0],
      kraj: jeKraj ? t[0] : (t[0] === 'Praha' && !kraj ? 'Hlavní město Praha' : kraj),
      pracoviste_predtim: n[0], pracoviste: n[1], uvazky_predtim: n[3], uvazky: n[4],
      pojistenci: n[6], zajem: t[8] === 'ANO', potreba: t[9], ...(jenObce ? { jen_obce: true } : {}),
    });
  }
  return { obor, kody, uroven, stav_k: stavK.length === 3 ? `${stavK[2]}-${stavK[1].padStart(2, '0')}-${stavK[0].padStart(2, '0')}` : null, souhrn, poznamky, radky, obce, nerozpoznano };
}

// ---------------------------------------------------------------------------------------------
// ČPZP (205) — pdftotext -raw, jedna odbornost = jeden soubor
// ---------------------------------------------------------------------------------------------

const CPZP_SUM = /^(legenda mapy|M_legenda|■|©|Feedback|kód |Počet pracovišť|počet pojištěnců)|^(ORP|okres|kraj|pojištěnců|nová|smlouva)$/;
const CPZP_ZAZNAM = /^(.*?)\s*\b(CZ[0-9A-Z]{3,4}|\d{1,4}) (?:(\d+,\d\d) )?(\d+) (\d+) (\d+) (ANO|NE)$/;

/** Tabulka odbornosti: území, kód území, úvazky (CT a MR je nemají), IČZ, IČP, pojištěnci, zájem. */
export function parseCpzp(text) {
  const prvni = text.split('\n')[0];
  const m = prvni.match(/podle (ORP|okresů|krajů)(?: – odbornost (\S+))?/);
  const uroven = !m ? null : m[1] === 'ORP' ? 'orp' : m[1] === 'okresů' ? 'okres' : 'kraj';
  const kody = m && m[2] ? m[2].split('/') : [(prvni.match(/\(IČP\) (CT|MR) /) || [])[1]].filter(Boolean);
  const radky = [];
  const nerozpoznano = [];
  let buf = [];
  let celkem = null;
  const poznamka = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\f/g, '').trim();
    if (!line) continue;
    const c = line.match(/^Celkem (?:(\d+,\d\d) )?(\d+) (\d+) (\d+)(?: (?:ANO|NE))?$/);
    if (c) { celkem = { uvazky: cislo(c[1]), icz: Number(c[2]), icp: Number(c[3]), pojistenci: Number(c[4]) }; buf = []; continue; }
    if (CPZP_SUM.test(line)) { buf = []; continue; }
    const z = line.match(CPZP_ZAZNAM);
    if (z) {
      const uzemi = (z[1] || buf.join(' ')).replace(/- /g, '-').trim();
      if (!uzemi) nerozpoznano.push(line);
      else radky.push({ uzemi, kod_uzemi: z[2], uvazky: cislo(z[3]), icz: Number(z[4]), icp: Number(z[5]), pojistenci: Number(z[6]), zajem: z[7] === 'ANO' });
      buf = [];
      continue;
    }
    if (/\d/.test(line) && !/^[^\d]+$/.test(line) && !/[a-zá-ž]{3}/i.test(line)) { nerozpoznano.push(line); continue; }
    buf.push(line);
  }
  // text za posledním záznamem je slovní poznámka pojišťovny (proč v oboru nehledá nové smlouvy apod.)
  if (buf.join(' ').length > 30) poznamka.push(...buf);
  return { kody, uroven, radky, celkem, poznamka: poznamka.join(' ') || null, nerozpoznano };
}

/** Změny v síti ČPZP: odbornost × okres → nové a ukončené smlouvy za 10/předchozí–09/aktuální rok. */
export function parseCpzpZmeny(text) {
  const radky = [];
  const nerozpoznano = [];
  let kod = null;
  let buf = [];
  const obdobi = (text.match(/za období (\S+ - \S+)/) || [])[1] || null;
  for (const raw of text.split('\n').slice(1)) {
    const line = raw.replace(/\f/g, '').trim();
    if (!line || /^(Odbornost |Počet$|nových$|smluv$|ukončených$|Změna počtu|\(meziročně\))/.test(line)) continue;
    let rest = line;
    const k = rest.match(/^(\d{3}(?:\/\d{3})?|CT|MR)(?: (.*))?$/);
    if (k) { kod = k[1]; rest = k[2] || ''; buf = []; if (!rest) continue; }
    const z = rest.match(/^(.*?) ?(\d+) (\d+) (-?\d+)$/);
    if (!z) { buf.push(rest); continue; }
    if (!kod) { nerozpoznano.push(line); continue; }
    // před čísly je „název odbornosti okres“; název odbornosti psaný malým, okres začíná velkým písmenem
    const pred = [...buf, z[1]].join(' ').trim();
    const o = pred.match(/(?:^| )(\p{Lu}.*)$/u);
    if (!o) { nerozpoznano.push(line); continue; }
    radky.push({ kody: kod.split('/'), okres: o[1].trim(), nove: Number(z[2]), ukoncene: Number(z[3]), zmena: Number(z[4]) });
    buf = [];
    kod = k ? kod : null;
    if (k) kod = null;
  }
  return { obdobi, radky, nerozpoznano };
}

/** Počty pojištěnců ČPZP podle ORP, okresů a krajů (tři oddíly jednoho souboru). */
export function parseCpzpPojistenci(text) {
  const out = { orp: [], okres: [], kraj: [] };
  let cast = null;
  let buf = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\f/g, '').trim();
    const h = line.match(/^Počet pojištěnců podle (ORP|okresů|krajů)/);
    if (h) { cast = h[1] === 'ORP' ? 'orp' : h[1] === 'okresů' ? 'okres' : 'kraj'; buf = []; continue; }
    if (!line || !cast || CPZP_SUM.test(line) || /^Celkem/.test(line)) { if (!/^[A-ZÁ-Ž]/.test(line) || CPZP_SUM.test(line) || /^Celkem/.test(line)) buf = []; continue; }
    const z = line.match(/^(.*?) ?(\d+)$/);
    if (z && !/[–-] *\d+$/.test(line)) { out[cast].push({ uzemi: (z[1] || buf.join(' ')).replace(/- /g, '-').replace(/ CZ\d{3}$/, '').trim(), pojistenci: Number(z[2]) }); buf = []; } else buf.push(line);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// OZP (207) — pdftotext -layout, tři souhrnné tabulky (ORP, okres, kraj) + seznam oblastí zájmu
// ---------------------------------------------------------------------------------------------

export const KRAJE = ['Hlavní město Praha', 'Středočeský kraj', 'Jihočeský kraj', 'Plzeňský kraj', 'Karlovarský kraj', 'Ústecký kraj', 'Liberecký kraj',
  'Královéhradecký kraj', 'Pardubický kraj', 'Kraj Vysočina', 'Jihomoravský kraj', 'Olomoucký kraj', 'Zlínský kraj', 'Moravskoslezský kraj'];

/**
 * Sedm čísel na konci řádku (PZS, pracoviště, lékaři, úvazek lékařů, ostatní, úvazek ostatních, pojištěnci).
 * V -raw je mezi sloupci i v tisících jedna mezera („854 1 651 1 782 1 305,12 556 448,66 273 947“),
 * proto se zkouší všechna rozdělení a berou jen ta, která dávají smysl: PZS ≤ pracoviště,
 * úvazky nejvýš 1,5× (lékaři) a 2× (ostatní) počtu osob. Vrací pole možných rozdělení (0 = nečitelné, 2+ = nejednoznačné).
 */
export function ozpCisla(s) {
  const tok = s.trim().split(/ +/);
  const out = [];
  const jeDes = [false, false, false, true, false, true, false];
  const rek = (i, hotovo) => {
    const k = hotovo.length;
    if (k === 7) { if (i === tok.length) out.push(hotovo); return; }
    for (let n = 1; i + n <= tok.length && n <= 3; n++) {
      const cast = tok.slice(i, i + n);
      // první skupina 1–3 číslice, další přesně 3; desetinná čárka jen v poslední skupině
      const ok = cast.every((t, j) => (j === 0 ? /^\d{1,3}/.test(t) : /^\d{3}/.test(t)) && (j === n - 1 ? (jeDes[k] ? /^\d+,\d\d$/.test(t) : /^\d+$/.test(t)) : /^\d+$/.test(t)));
      if (!ok || (n > 1 && cast[0] === '0')) continue;
      rek(i + n, [...hotovo, cislo(cast.join(''))]);
    }
  };
  rek(0, []);
  return out.filter((c) => c[0] <= c[1] && c[3] <= c[2] * 1.5 + 0.001 && c[5] <= c[4] * 2 + 0.001);
}

/**
 * Tabulka OZP v -raw: „[kraj území] kód popis datum + 7 čísel“. Každé území × odbornost je dvakrát:
 * stav k 1. 10. a k 30. 9. předchozího roku. Když se loňský řádek od letošního neliší územím ani
 * odborností, PDF je slévá a na řádku zbude jen datum a čísla (dědí se z předchozího řádku);
 * zalomený název území je na řádcích nad záznamem.
 */
export function parseOzpTabulka(text, uroven) {
  const radky = [];
  const nerozpoznano = [];
  const nejednoznacne = [];
  let buf = [];
  let minuly = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\f/g, '').trim();
    if (!line) continue;
    const m = line.match(/^(.*?) ?(\d{2})\.(\d{2})\.(\d{4}) ([\d ,]+)$/);
    if (!m) {
      if (/^(Počet|PZS|pracovišť|lékařů|Úvazek|ostatních|pojištěnců|Počty pracovišť|Stránka|\d+$)|Popis odbornosti/.test(line)) buf = []; else buf.push(line);
      continue;
    }
    const moznosti = ozpCisla(m[5]);
    let vlevo = [...buf, m[1]].join(' ').trim();
    buf = [];
    let zaklad;
    if (!vlevo) zaklad = minuly;
    else {
      const o = vlevo.match(/^(.*?) ?(\d{3}(?:, ?\d{3})*) (\D+)$/);
      const kraj = o && KRAJE.find((k) => o[1].startsWith(k));
      if (!o || !kraj) { nerozpoznano.push(line); continue; }
      zaklad = { kraj, uzemi: uroven === 'kraj' ? kraj : o[1].slice(kraj.length).trim(), kody: o[2].split(/, ?/), popis: o[3].trim() };
    }
    if (!zaklad || !zaklad.uzemi || !moznosti.length) { nerozpoznano.push(line); continue; }
    if (vlevo) minuly = zaklad;
    const r = (c) => ({ ...zaklad, datum: `${m[4]}-${m[3]}-${m[2]}`, pzs: c[0], pracoviste: c[1], lekaru: c[2], uvazky_lekaru: c[3], ostatnich: c[4], uvazky_ostatnich: c[5], pojistenci: c[6] });
    if (moznosti.length > 1) nejednoznacne.push({ line, moznosti: moznosti.map(r) });
    else radky.push(r(moznosti[0]));
  }
  // nejednoznačné dělení čísel rozhodne počet pojištěnců: je v daném území a dni u všech odborností stejný
  const poj = new Map(radky.map((x) => [`${x.uzemi}|${x.datum}`, x.pojistenci]));
  for (const n of nejednoznacne) {
    const shoda = n.moznosti.filter((x) => poj.get(`${x.uzemi}|${x.datum}`) === x.pojistenci);
    if (shoda.length === 1) radky.push(shoda[0]); else nerozpoznano.push(n.line);
  }
  return { uroven, radky, nerozpoznano };
}

/** Oblasti zájmu OZP: kód, popis, obec, okres, kraj; sloupce podle pozic v záhlaví každé strany. */
export function parseOzpZajem(text) {
  const radky = [];
  const nerozpoznano = [];
  let poz = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\f/g, '');
    if (/^\s*Kód\s+Popis odbornosti/.test(line)) { poz = { obec: line.indexOf('Obec'), okres: line.indexOf('Okres'), kraj: line.indexOf('Kraj') }; continue; }
    if (!line.trim() || /Informace o oblastech|^\s*\d{1,2}\s*$/.test(line)) continue;
    const m = line.match(/^(\d{3})\s+(\S.*)$/);
    if (!m || !poz) { nerozpoznano.push(line.trim()); continue; }
    const bunky = [...line.matchAll(/\S+(?: \S+)*/g)].map((b) => ({ text: b[0], od: b.index }));
    const r = { kod: m[1], popis: bunky[1]?.text || '', obec: null, okres: null, kraj: null };
    // za popisem jsou 1–3 buňky: [obec] [okres] kraj; u dvou rozhodne pozice první z nich vůči záhlaví „Okres“
    const zb = bunky.slice(2);
    if (!zb.length || zb.length > 3) { nerozpoznano.push(line.trim()); continue; }
    r.kraj = zb[zb.length - 1].text;
    if (zb.length === 3) { r.obec = zb[0].text; r.okres = zb[1].text; }
    if (zb.length === 2) r[zb[0].od < poz.okres - 12 ? 'obec' : 'okres'] = zb[0].text;
    if (!KRAJE.includes(r.kraj)) { nerozpoznano.push(line.trim()); continue; }
    radky.push(r);
  }
  return { radky, nerozpoznano };
}

// ---------------------------------------------------------------------------------------------
// ZP MV ČR (211) — odpověď reportu Power BI (formát DSR)
// ---------------------------------------------------------------------------------------------

/**
 * Rozbalí odpověď Power BI na ploché řádky {jméno sloupce: hodnota}; jeden řádek = jeden list
 * nejhlubší úrovně tabulky, hodnoty nadřazených úrovní (kraj, okres…) se do něj propisují.
 * Zvládá vnořené členy („M“), slovníky hodnot (DN/ValueDicts), opakování z předchozího řádku
 * (bitmaska „R“), prázdné hodnoty („Ø“) a sloupcovou osu („X“: hodnoty jdou do pole `X`, poslední
 * prvek je součet řádku). Schéma úrovně je v odpovědi jen u jejího prvního výskytu, proto se drží
 * podle jména úrovně. Mezisoučty reportu (SubtotalMember) se přeskakují.
 * Vrací { radky, uplne } — `uplne` je false, když report vrátil jen první okno dat.
 */
export function dsrRadky(odpoved) {
  const data = odpoved?.results?.[0]?.result?.data;
  const ds = data?.dsr?.DS?.[0];
  if (!ds) return { radky: [], uplne: false };
  const jmeno = Object.fromEntries((data.descriptor?.Select || []).map((s) => [s.Value, s.Name]));
  const mezisoucty = new Set((data.descriptor?.Expressions?.Primary?.Groupings || []).map((g) => g.SubtotalMember).filter(Boolean));
  const dict = ds.ValueDicts || {};
  const schemata = {};
  const minule = {};
  const radky = [];
  const projdi = (uroven, cleny, kontext) => {
    if (mezisoucty.has(uroven)) return;
    for (const clen of cleny) {
      if (clen.S) schemata[uroven] = clen.S;
      const schema = schemata[uroven] || [];
      const r = { ...kontext };
      const hodnoty = [];
      let ci = 0;
      schema.forEach((s, i) => {
        let v;
        if (clen[s.N] !== undefined) v = clen[s.N];
        else if (clen.R & (1 << i)) v = minule[uroven]?.[i];
        else if (clen['Ø'] & (1 << i)) v = null;
        else if (clen.C) v = clen.C[ci++];
        hodnoty[i] = v;
        let h = v;
        if (s.DN && typeof v === 'number') h = dict[s.DN]?.[v];
        else if ((s.T === 3 || s.T === 4) && typeof h === 'string') h = Number(h);
        if (jmeno[s.N]) r[jmeno[s.N]] = h;
      });
      minule[uroven] = hodnoty;
      if (clen.X) r.X = clen.X.map((x) => { const k = Object.keys(x).find((n) => n !== 'S'); const v = k ? x[k] : null; return typeof v === 'string' ? Number(v) : v; });
      const deti = (clen.M || []).flatMap((x) => Object.entries(x)).filter(([n, d]) => Array.isArray(d) && !mezisoucty.has(n));
      if (deti.length) deti.forEach(([n, d]) => projdi(n, d, r)); else if (Object.keys(r).length) radky.push(r);
    }
  };
  for (const ph of ds.PH || []) for (const [n, cleny] of Object.entries(ph)) if (Array.isArray(cleny)) projdi(n, cleny, {});
  return { radky, uplne: !ds.RT };
}
