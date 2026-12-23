// Zprávy o síti zdravotních pojišťoven (§ 52a zákona č. 48/1997 Sb.) → data/pojistovny-zpravy-siti.json
//
// Vstup:  ingest/manual/pojistovny/zpravy-o-siti-<rok>/{vzp,cpzp,ozp}/*.txt (pdftotext, viz
//         fetchers/pojistovny_zpravy_siti.js), rbp/*.csv a zps/*.csv (XLSX; u RBP i webový filtr) a zpmv/T_*.json (snímek reportu Power BI,
//         fetchers/pojistovny_zpravy_siti_zpmv.js); ingest/mapping/pojistovny_zpravy_siti.json
//         (kde která pojišťovna zprávu má, aliasy území).
// Výstup: jeden dataset obor × pojišťovna × území pro stránku pojistovny-zpravy-siti.html.
//
// ZÁSADY (čte je i validátor a stránka):
//  1. Číselník oborů a úroveň území (ORP / okres / kraj) udává zpráva VZP; kopíruje nařízení vlády
//     č. 307/2012 Sb. Ostatní pojišťovny se na něj mapují kódem odbornosti.
//  2. Nic se nedopočítává přes hranici toho, co zpráva říká. Jemnější členění se sečte nahoru
//     (okresy → kraj), hrubší se dolů nerozpadá. Sloučené odbornosti (ČPZP 209/409) zůstanou
//     sloučené u první z nich a druhá na ni odkáže.
//  3. Čísla různých pojišťoven NEJSOU kapacita „na pojištěnce“: tentýž lékař má smlouvu se všemi.
//     Srovnávat jde šíři sítě (kolik pracovišť z těch, co má VZP), co pojišťovna o síti říká
//     a kde hlásí zájem o novou smlouvu.
//  4. Parser, který řádku nerozumí, shodí běh. Kontrolní součty proti řádkům „Celkem“ a souhrnům
//     ve zprávách jdou do bloku `kvalita`.
//
// Druhý výstup data/pojistovny-mapy-siti.json (stránka pojistovny-mapy-siti.html): loňský stav sítě po území
// (VZP, OZP, RBP), průměrný věk nositelů výkonu po území (ZP MV ČR) a odpovědi pojišťoven a ministerstva
// na žádosti podle zák. 106/1999 Sb. (ruční přepis v ingest/mapping/pojistovny_zpravy_siti_odpovedi.json).
//
// Spuštění: node ingest/transform_pojistovny_zpravy_siti.js [--rok 2026]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KRAJE, klic, parseVzp, parseCpzp, parseCpzpZmeny, parseCpzpPojistenci, parseOzpTabulka, parseOzpZajem, dsrRadky, dsrOkna, parseVozp, parseVozpLokality, parseZps } from './lib/zpravy-siti-parse.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAPPING_FILE = path.resolve(__dirname, 'mapping', 'pojistovny_zpravy_siti.json');
const OUT_FILE = path.resolve(__dirname, '..', 'data', 'pojistovny-zpravy-siti.json');
const OUT_MAPY = path.resolve(__dirname, '..', 'data', 'pojistovny-mapy-siti.json');
const ODPOVEDI_FILE = path.resolve(__dirname, 'mapping', 'pojistovny_zpravy_siti_odpovedi.json');
const OBCE_FILE = path.resolve(__dirname, '..', 'data', 'obce-uzemi.json');
const UROVNE = ['orp', 'okres', 'kraj'];
/** Průměrný věk se neuvádí tam, kde ho tvoří méně lidí: v malém území by ukazoval na konkrétního lékaře. */
export const VEK_MIN_OSOB = 5;
const DOJEZD = { 1: 35, 2: 45, 3: 60, 4: 90, 5: 120 };
const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
const soucet = (pole, f) => pole.reduce((s, x) => s + (f(x) || 0), 0);
const velke = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * ORP → okres, do kterého spadá většina jeho obcí (jen Turnov leží ve více okresech). Vazba je z ČSÚ
 * (data/obce-uzemi.json). Potřebuje ji zájem ZP MV ČR: pojišťovna ho uvádí po okresech a v odpovědi
 * z 15. 12. 2026 píše, že platí pro všechna ORP okresu.
 */
export function orpDoOkresu(obce) {
  const pocty = new Map();
  for (const [, ok, orp] of obce.obce) { const m = pocty.get(obce.orp[orp]) || new Map(); m.set(obce.okres[ok], (m.get(obce.okres[ok]) || 0) + 1); pocty.set(obce.orp[orp], m); }
  return new Map([...pocty].map(([orp, m]) => [klic(orp), [...m].sort((a, b) => b[1] - a[1])[0][0]]));
}

/** Sestaví dataset z adresáře se zdroji; čistá funkce nad soubory (testy ji volají přímo). */
export function sestav(srcDir, mapping, obce = JSON.parse(fs.readFileSync(OBCE_FILE, 'utf8'))) {
  const cti = (...p) => fs.readFileSync(path.join(srcDir, ...p), 'utf8');
  const soubory = (zp) => fs.readdirSync(path.join(srcDir, zp)).sort();
  const chyby = [];
  const kvalita = { kontroly: [], nezarazeno: [], mimo_narizeni: {} };
  const nerozpoznano = (zp, soubor, pole) => { if (pole.length) chyby.push(`${zp}/${soubor}: ${pole.length} nerozpoznaných řádků, např. „${pole[0].slice(0, 120)}“`); };
  const kontrola = (zp, co, ocekavano, spocteno, tol = 0) => {
    const ok = ocekavano != null && Math.abs(ocekavano - spocteno) <= tol;
    kvalita.kontroly.push({ zp, co, ocekavano, spocteno: r2(spocteno), ok });
  };

  // ---- 1. VZP: číselník oborů a kanonická území -------------------------------------------------
  const vzp = soubory('vzp').map((f) => ({ f, ...parseVzp(cti('vzp', f)) }));
  vzp.forEach((v) => nerozpoznano('vzp', v.f, v.nerozpoznano));
  const obory = vzp.map((v) => ({
    id: v.kody[0], nazev: velke(v.obor), kody: v.kody, uroven: v.uroven,
    dojezd_min: DOJEZD[(v.f.match(/_a_(\d)_/) || [])[1]] || null,
  }));
  const oborPodleKodu = (kod) => obory.find((o) => o.kody.includes(kod)) || null;

  const cpzpOrp = parseCpzp(cti('cpzp', '001_ICP_ORP_2026.txt'));
  const vzpOkres = vzp.find((v) => v.uroven === 'okres');
  const vzpOrp = vzp.find((v) => v.uroven === 'orp');
  const alias = Object.fromEntries(Object.entries(mapping.aliasy_uzemi).filter(([k]) => !k.startsWith('_')));
  const kanon = { kraj: new Map(KRAJE.map((k) => [klic(k), k])), okres: new Map(), orp: new Map() };
  const krajUzemi = { okres: new Map(), orp: new Map() };
  for (const r of vzpOkres.radky) { kanon.okres.set(klic(r.uzemi), r.uzemi); krajUzemi.okres.set(r.uzemi, r.kraj); }
  // ORP: plné názvy má ČPZP (VZP je zkracuje), kraj k nim dodá VZP
  for (const r of cpzpOrp.radky) { const n = alias[klic(r.uzemi)] || r.uzemi; kanon.orp.set(klic(n), n); }
  const nenalezeno = new Set();
  const uzemi = (nazev, uroven, zp, mekce = false) => {
    let k = klic(nazev);
    if (uroven !== 'kraj' && alias[k]) k = klic(alias[k]);
    const m = kanon[uroven];
    if (m.has(k)) return m.get(k);
    if (/\.$/.test(nazev.trim())) { // VZP zkracuje dlouhé názvy tečkou: „Brandýs nad Labem-Stará Bol.“
      const kand = [...m.keys()].filter((x) => x.startsWith(k));
      if (kand.length === 1) return m.get(kand[0]);
    }
    if (!mekce) nenalezeno.add(`${zp}: ${uroven} „${nazev}“`);
    return null;
  };
  // VZP píše v tabulce ORP „Královehradecký kraj“ — kraj se srovná na kanonický název
  const kanonKraj = (k) => KRAJE.find((x) => klic(x) === klic(k || '')) || k;
  for (const r of vzpOrp.radky) { const u = uzemi(r.uzemi, 'orp', '111'); if (u) krajUzemi.orp.set(u, kanonKraj(r.kraj)); }
  const krajOkresu = (okres) => krajUzemi.okres.get(okres);

  const poradiKraje = new Map(KRAJE.map((k, i) => [k, i]));
  const seznamUzemi = {
    kraj: KRAJE.map((k) => ({ u: k, k })),
    okres: vzpOkres.radky.map((r) => ({ u: r.uzemi, k: r.kraj })),
    orp: [...kanon.orp.values()].map((u) => ({ u, k: krajUzemi.orp.get(u) })).sort((a, b) => poradiKraje.get(a.k) - poradiKraje.get(b.k) || a.u.localeCompare(b.u, 'cs')),
  };
  const seznamUzemiNazvy = (uroven) => seznamUzemi[uroven].map((x) => x.u);

  // ---- společný zápis ---------------------------------------------------------------------------
  // data[oborId][zp] = { cr: {...}, uroven, uzemi: Map(název → {p,u,poj,z,...}), pozn: [] }
  const data = Object.fromEntries(obory.map((o) => [o.id, {}]));
  const zaznam = (oborId, zp) => (data[oborId][zp] ||= { cr: {}, uroven: null, uzemi: new Map(), pozn: [] });
  /** Sečte okresní řádky do krajů (zájem = aspoň v jednom okrese kraje). */
  const doKraju = (mapa) => {
    const out = new Map();
    for (const [okres, v] of mapa) {
      const k = krajOkresu(okres);
      const c = out.get(k) || { p: 0, u: v.u == null ? null : 0, poj: 0, z: false, z_cast: 0 };
      c.p += v.p || 0; if (c.u != null) c.u = r2(c.u + (v.u || 0)); c.poj += v.poj || 0;
      if (v.z) { c.z = true; c.z_cast += 1; }
      out.set(k, c);
    }
    return out;
  };

  // ---- 2. VZP -----------------------------------------------------------------------------------
  for (const v of vzp) {
    const o = oborPodleKodu(v.kody[0]);
    const z = zaznam(o.id, '111');
    z.uroven = v.uroven;
    for (const r of v.radky) {
      const u = uzemi(r.uzemi, v.uroven, '111');
      if (u) z.uzemi.set(u, { p: r.pracoviste, u: r.uvazky, poj: r.pojistenci, z: r.zajem, potreba: r.potreba === '0' ? null : r.potreba, p0: r.pracoviste_predtim, u0: r.uvazky_predtim, ...(r.jen_obce ? { jen_obce: true } : {}) });
    }
    z.cr = {
      pracoviste: v.souhrn.pracoviste.nyni, uvazky: v.souhrn.uvazky.nyni, pojistenci: v.souhrn.pojistenci.nyni,
      pracoviste_predtim: v.souhrn.pracoviste.predtim, uvazky_predtim: v.souhrn.uvazky.predtim,
      pojistenci_skupina: v.poznamky.pojistenci.replace(/^Počet pojištěnců VZP ČR /, '').replace(/\.$/, ''),
      uvazky_koho: v.poznamky.uvazky.replace(/^Počet úvazků /, '').replace(/\.$/, ''),
    };
    if (v.obce.length) z.obce = v.obce;
    kontrola('111', `${o.id} pracoviště: součet území = souhrn`, v.souhrn.pracoviste.nyni, soucet(v.radky, (r) => r.pracoviste), 1);
    kontrola('111', `${o.id} úvazky: součet území = souhrn`, v.souhrn.uvazky.nyni, soucet(v.radky, (r) => r.uvazky), Math.max(1.5, v.radky.length * 0.05));
  }

  // ---- 3. ČPZP ----------------------------------------------------------------------------------
  const cpzpSoubory = soubory('cpzp').filter((f) => /_ICP_/.test(f));
  for (const f of cpzpSoubory) {
    const c = parseCpzp(cti('cpzp', f));
    nerozpoznano('cpzp', f, c.nerozpoznano);
    const ctmr = ['CT', 'MR'].includes(c.kody[0]);
    const o = ctmr ? oborPodleKodu('810') : oborPodleKodu(c.kody[0]);
    if (!o) { kvalita.nezarazeno.push({ zp: '205', soubor: f, duvod: 'odbornost není v číselníku oborů' }); continue; }
    let mapa = new Map();
    for (const r of c.radky) { const u = uzemi(r.uzemi, c.uroven, '205'); if (u) mapa.set(u, { p: r.icp, u: r.uvazky, poj: r.pojistenci, z: r.zajem, icz: r.icz }); }
    let uroven = c.uroven;
    if (UROVNE.indexOf(uroven) < UROVNE.indexOf(o.uroven)) {
      if (uroven !== 'okres' || o.uroven !== 'kraj') { kvalita.nezarazeno.push({ zp: '205', soubor: f, duvod: `úroveň ${uroven} nejde sečíst na ${o.uroven}` }); continue; }
      mapa = doKraju(mapa); uroven = 'kraj';
    }
    const z = zaznam(o.id, '205');
    kontrola('205', `${f.replace('_ICP', '').replace('_2026.txt', '')} IČP: součet území = Celkem`, c.celkem?.icp, soucet(c.radky, (r) => r.icp));
    if (c.celkem?.uvazky != null) kontrola('205', `${f.replace('_ICP', '').replace('_2026.txt', '')} úvazky: součet území = Celkem`, c.celkem.uvazky, soucet(c.radky, (r) => r.uvazky), 0.06);
    if (ctmr && z.uroven) { // druhý ze souborů CT a MR: přičíst k prvnímu
      for (const [u, v] of mapa) { const s = z.uzemi.get(u); s.p += v.p; s.z = s.z || v.z; }
      z.cr.pracoviste += c.celkem.icp;
    } else {
      z.uroven = uroven; z.uzemi = mapa;
      z.cr = { pracoviste: c.celkem.icp, uvazky: c.celkem.uvazky, pojistenci: c.celkem.pojistenci, uvazky_koho: 'nositelů výkonu' };
    }
    if (ctmr) { z.cr.uvazky = null; if (!z.pozn.length) z.pozn.push('ČPZP uvádí CT a MR ve dvou tabulkách po okresech a bez úvazků; pracoviště jsou sečtená.'); }
    if (c.kody.length > 1) {
      z.pozn.push(`ČPZP uvádí odbornosti ${c.kody.join(' a ')} dohromady.`);
      for (const dalsi of c.kody.slice(1)) { const od = oborPodleKodu(dalsi); if (od && od.id !== o.id) zaznam(od.id, '205').viz = o.id; }
    }
    if (c.poznamka) z.pozn.push(c.poznamka);
  }
  const cz = parseCpzpZmeny(cti('cpzp', 'zmeny_site.txt'));
  nerozpoznano('cpzp', 'zmeny_site.txt', cz.nerozpoznano);
  const cpzpZmeny = {};
  for (const r of cz.radky) {
    const o = ['CT', 'MR'].includes(r.kody[0]) ? oborPodleKodu('810') : oborPodleKodu(r.kody[0]);
    if (!o) { kvalita.nezarazeno.push({ zp: '205', soubor: 'zmeny_site.txt', duvod: `odbornost ${r.kody.join('/')} není v číselníku oborů` }); continue; }
    const s = (cpzpZmeny[o.id] ||= { nove: 0, ukoncene: 0 });
    s.nove += r.nove; s.ukoncene += r.ukoncene;
  }
  const cpzpPoj = parseCpzpPojistenci(cti('cpzp', 'pojistenci.txt'));

  // ---- 4. OZP -----------------------------------------------------------------------------------
  const NELEKARI = /^9/; // 901 psychologie, 902 fyzioterapie, 903 logopedie, 925 domácí péče: nositelem není lékař
  let ozpPoj = null;
  for (const [f, uroven] of [['ORP.txt', 'orp'], ['okres.txt', 'okres'], ['kraj.txt', 'kraj']]) {
    const t = parseOzpTabulka(cti('ozp', f), uroven);
    nerozpoznano('ozp', f, t.nerozpoznano);
    const data1 = [...new Set(t.radky.map((r) => r.datum))].sort();
    const [predtim, nyni] = [data1[0], data1[data1.length - 1]];
    if (uroven === 'kraj') ozpPoj = soucet(t.radky.filter((r) => r.datum === nyni && r.kody[0] === t.radky[0].kody[0]), (r) => r.pojistenci);
    const skupiny = new Map();
    for (const r of t.radky) { const k = r.kody.join(','); if (!skupiny.has(k)) skupiny.set(k, []); skupiny.get(k).push(r); }
    for (const [kody, rr] of skupiny) {
      const o = oborPodleKodu(rr[0].kody[0]);
      if (!o || o.uroven !== uroven) { kvalita.nezarazeno.push({ zp: '207', soubor: f, duvod: `odbornost ${kody} (${rr[0].popis}) je v tabulce „${uroven}“, ${o ? `obor ${o.nazev} se ale sleduje na úrovni „${o.uroven}“` : 'v číselníku oborů není'}` }); continue; }
      const z = zaznam(o.id, '207');
      const uv = (r) => (NELEKARI.test(o.id) ? r.uvazky_ostatnich : r.uvazky_lekaru);
      z.uroven = uroven;
      const stare = new Map(rr.filter((r) => r.datum === predtim).map((r) => [uzemi(r.uzemi, uroven, '207'), r]));
      for (const r of rr.filter((x) => x.datum === nyni)) {
        const u = uzemi(r.uzemi, uroven, '207');
        if (!u) continue;
        const s = stare.get(u);
        z.uzemi.set(u, { p: r.pracoviste, u: uv(r), poj: r.pojistenci, z: false, pzs: r.pzs, p0: s?.pracoviste ?? null, u0: s ? uv(s) : null });
      }
      const dnes = rr.filter((r) => r.datum === nyni);
      const loni = rr.filter((r) => r.datum === predtim);
      z.cr = {
        pracoviste: soucet(dnes, (r) => r.pracoviste), uvazky: r2(soucet(dnes, uv)), pojistenci: soucet(dnes, (r) => r.pojistenci),
        pracoviste_predtim: soucet(loni, (r) => r.pracoviste), uvazky_predtim: r2(soucet(loni, uv)),
        uvazky_koho: NELEKARI.test(o.id) ? 'ostatních pracovníků (nelékařů)' : 'lékařů',
      };
    }
  }
  // CT a MR vede OZP uvnitř radiologie (odpověď na žádost podle zák. 106/1999 Sb. ze 17. 12. 2026), ne samostatně
  if (data['810'] && data['809']?.['207'] && !data['810']['207']) {
    zaznam('810', '207').viz = '809';
    zaznam('809', '207').pozn.push('OZP: výkony CT a magnetické rezonance jsou v odbornosti 809 (odpověď pojišťovny ze 17. 12. 2026).');
  }
  const oz = parseOzpZajem(cti('ozp', 'oblasti_zajmu.txt'));
  nerozpoznano('ozp', 'oblasti_zajmu.txt', oz.nerozpoznano);
  for (const r of oz.radky) {
    const o = oborPodleKodu(r.kod);
    if (!o) { const k = `${r.kod} ${r.popis}`; kvalita.mimo_narizeni[k] = (kvalita.mimo_narizeni[k] || 0) + 1; continue; }
    const z = zaznam(o.id, '207');
    const oznac = (u, cast) => { const s = u && z.uzemi.get(u); if (s) { s.z = true; if (cast) s.z_cast = (s.z_cast || 0) + 1; } return Boolean(s); };
    let ok = false;
    if (o.uroven === 'orp') ok = r.obec ? oznac(uzemi(r.obec, 'orp', '207 zájem', true)) : false; // OZP jmenuje obce; ne každá je sídlem ORP
    else if (o.uroven === 'okres') ok = r.okres ? oznac(uzemi(r.okres, 'okres', '207 zájem')) : false;
    else ok = oznac(r.kraj, Boolean(r.okres)); // krajský obor: OZP často jmenuje jen okres v kraji
    if (!ok) (z.zajem_jinak ||= []).push([r.obec, r.okres, r.kraj].filter(Boolean).join(', '));
  }

  // ---- 5. ZP MV ČR ------------------------------------------------------------------------------
  const pbi = (t) => { const d = dsrRadky(JSON.parse(cti('zpmv', `T_${t}.json`))); return d; };
  const mira = (r, co) => r[Object.keys(r).find((k) => k.startsWith(`Míry.${co}`))];
  const kodZ = (s) => (String(s || '').match(/\d{3}/) || [])[0];
  const mvCr = new Map(); // kód → { p, u, osob }
  // výčet regionů se zájmem (T 3.1–T 3.4) pokrývá praktiky, zubaře, ambulantní specialisty a „ostatní
  // ambulantní péči“; u gynekologie, komplementu a domácí péče report zájem neuvádí (není to nula)
  const mvRozsahZajmu = new Set(['001', '002', '014', '015']);
  const pricti = (kod, r) => { const s = mvCr.get(kod) || { p: 0, u: 0, osob: 0 }; s.p += mira(r, 'Počet IČP') || 0; s.u += mira(r, 'Počet úvazků') || 0; s.osob += mira(r, 'Počet pracovníků') || 0; mvCr.set(kod, s); };
  for (const t of ['2.6', '2.7', '2.8', '2.10']) {
    const d = pbi(t);
    if (!d.uplne) chyby.push(`zpmv/T_${t}: neúplná odpověď`);
    for (const r of d.radky) { const kod = kodZ(r['XLS_vybrane_odbornosti.pzs_odb_text']); pricti(kod, r); if (t === '2.6' || t === '2.8') mvRozsahZajmu.add(kod); }
  }
  const t20 = pbi('2.0');
  const mvSlouceno = {};
  for (const r of t20.radky) {
    const kody = String(r['XLS_vybrane_odbornosti.Odbornost'] || '').match(/\d{3}/g) || [];
    if (!kody.length || mvCr.has(kody[0]) && !['001', '002', '014', '603', '015'].includes(kody[0])) continue;
    if (['001', '002', '014', '603', '015'].includes(kody[0])) { pricti(kody[0], r); if (kody.length > 1) mvSlouceno[kody[0]] = kody; }
  }
  const mvPoj = pbi('1.2');
  const mvPojOkres = new Map();
  for (const r of mvPoj.radky) { if (r['DAX_region.Okres'] === 'Nezařazeno') continue; const u = uzemi(r['DAX_region.Okres'], 'okres', '211 pojištěnci'); if (u) mvPojOkres.set(u, r.X[r.X.length - 1]); }
  const mvPojCelkem = soucet(mvPoj.radky, (r) => r.X[r.X.length - 1]);
  for (const [kod, s] of mvCr) {
    const o = oborPodleKodu(kod);
    if (!o) { kvalita.mimo_narizeni[`ZP MV ${kod}`] = 1; continue; }
    const z = zaznam(o.id, '211');
    if (z.cr.pracoviste != null) { z.cr.pracoviste += s.p; z.cr.uvazky = r2(z.cr.uvazky + s.u); z.pozn.push(`ZP MV ČR: sečteny odbornosti ${o.kody.join(' a ')}.`); continue; }
    z.cr = { pracoviste: s.p, uvazky: r2(s.u), pojistenci: mvPojCelkem, uvazky_koho: 'nositelů výkonu', osob: s.osob };
    if (mvSlouceno[kod]) { z.pozn.push(`ZP MV ČR uvádí odbornosti ${mvSlouceno[kod].join(' a ')} dohromady.`); for (const d of mvSlouceno[kod].slice(1)) { const od = oborPodleKodu(d); if (od && od.id !== o.id) zaznam(od.id, '211').viz = o.id; } }
  }
  // ---- území sítě: všechna okna tabulek (pohled REGIONY tam, kde ho report má) --------------------
  const okna = (t) => { const d = dsrOkna(JSON.parse(cti('zpmv', `T_${t}.okna.json`))); if (!d.uplne) chyby.push(`zpmv/T_${t}.okna: tabulka není dorolovaná do konce`); return d; };
  const icp = (r) => mira(r, 'Počet IČP') || 0;
  const uvz = (r) => mira(r, 'Počet úvazků') || 0;
  // pojištěnci po ORP (T 1.3)
  const mvPojOrp = new Map();
  for (const r of okna('1.3').radky) {
    if (r['DAX_region.ORP'] === 'Nezařazeno' || !r['DAX_region.ORP']) continue;
    const u = uzemi(r['DAX_region.ORP'], 'orp', '211 pojištěnci');
    if (u) mvPojOrp.set(u, (mvPojOrp.get(u) || 0) + r.X[r.X.length - 1]);
  }
  kontrola('211', 'pojištěnci: součet ORP + nezařazení = součet okresů', mvPojCelkem, soucet(okna('1.3').radky, (r) => r.X[r.X.length - 1]));
  const mvPojKraj = new Map([...doKraju(new Map([...mvPojOkres].map(([u, poj]) => [u, { p: 0, u: 0, poj }])))].map(([k, v]) => [k, v.poj]));
  // a) obory po ORP: praktici, PLDD, zubaři, gynekologie (T 2.1–T 2.5)
  const mvOrp = (t) => {
    const mapa = new Map(); let mimo = 0; let mimoU = 0;
    for (const r of okna(t).radky) {
      if (r['d_uj_zp_orp_obec.ORP'] === 'Nezařazeno') { mimo += icp(r); mimoU = r2(mimoU + uvz(r)); continue; } // v součtu ČR jsou, v území ne
      const u = uzemi(r['d_uj_zp_orp_obec.ORP'], 'orp', `211 T ${t}`);
      if (!u) continue;
      const x = mapa.get(u) || { p: 0, u: 0 };
      x.p += icp(r); x.u = r2(x.u + uvz(r));
      mapa.set(u, x);
    }
    return { mapa, mimo, mimoU };
  };
  // T 2.4 je „ambulantní gynekologie“ = 603 + 604 dohromady, T 2.5 je samotná 604: 603 = rozdíl
  const gyn = mvOrp('2.4'); const detGyn = mvOrp('2.5');
  for (const [u, x] of detGyn.mapa) {
    const g = gyn.mapa.get(u);
    if (!g || g.p < x.p) { chyby.push(`zpmv: ${u} má víc pracovišť dětské gynekologie (T 2.5) než gynekologie celkem (T 2.4)`); continue; }
    g.p -= x.p; g.u = r2(Math.max(0, g.u - x.u));
  }
  const zapisOrp = (kod, { mapa, mimo, mimoU }, pozn) => {
    const z = zaznam(kod, '211');
    z.uroven = 'orp'; delete z.viz;
    if (mimo) z.cr.mimo_uzemi = mimo;
    for (const u of seznamUzemiNazvy('orp')) { const x = mapa.get(u) || { p: 0, u: 0 }; z.uzemi.set(u, { p: x.p, u: x.u, poj: mvPojOrp.get(u) ?? null, z: null }); }
    if (pozn) z.pozn.push(pozn);
    const soucetP = soucet([...mapa.values()], (x) => x.p) + mimo;
    kontrola('211', `${kod} IČP: součet ORP = souhrn (T 2.0)`, z.cr.pracoviste, soucetP);
    kontrola('211', `${kod} úvazky: součet ORP = souhrn (T 2.0)`, z.cr.uvazky, soucet([...mapa.values()], (x) => x.u) + mimoU, Math.max(0.5, mapa.size * 0.02));
  };
  // 604 má vlastní obor (krajská úroveň): ze souhrnu 603+604 se odečte
  const cr604 = { p: soucet([...detGyn.mapa.values()], (x) => x.p) + detGyn.mimo, u: r2(soucet([...detGyn.mapa.values()], (x) => x.u) + detGyn.mimoU) };
  { const z603 = zaznam('603', '211'); z603.cr.pracoviste -= cr604.p; z603.cr.uvazky = r2(z603.cr.uvazky - cr604.u); z603.pozn = z603.pozn.filter((x) => !/dohromady/.test(x)); }
  zapisOrp('001', mvOrp('2.1'));
  zapisOrp('002', mvOrp('2.2'));
  zapisOrp('014', mvOrp('2.3'));
  zapisOrp('603', gyn, 'ZP MV ČR uvádí gynekologii včetně dětské (T 2.4); dětská gynekologie z T 2.5 je odečtena.');
  { // dětská gynekologie: zpráva ji má po ORP, obor se sleduje po krajích
    const o604 = oborPodleKodu('604');
    if (o604) {
      const z = zaznam(o604.id, '211'); delete z.viz;
      z.cr = { pracoviste: cr604.p, uvazky: cr604.u, pojistenci: mvPojCelkem, uvazky_koho: 'nositelů výkonu' };
      z.uroven = o604.uroven;
      const poKrajich = new Map();
      for (const r of okna('2.5').radky) { // kraj bere z řádku reportu
        if (r['d_uj_zp_orp_obec.ORP'] === 'Nezařazeno') continue;
        const k = KRAJE.find((x) => klic(x) === klic(r['d_uj_zp_okres.Kraj'] || ''));
        if (!k) { chyby.push(`zpmv T 2.5: neznámý kraj „${r['d_uj_zp_okres.Kraj']}“`); continue; }
        const c = poKrajich.get(k) || { p: 0, u: 0 }; c.p += icp(r); c.u = r2(c.u + uvz(r)); poKrajich.set(k, c);
      }
      if (detGyn.mimo) z.cr.mimo_uzemi = detGyn.mimo;
      for (const k of KRAJE) { const x = poKrajich.get(k) || { p: 0, u: 0 }; z.uzemi.set(k, { p: x.p, u: x.u, poj: mvPojKraj.get(k) ?? null, z: null }); }
      z.pozn.push('ZP MV ČR uvádí dětskou gynekologii po ORP (T 2.5); sečteno do krajů.');
    }
  }
  // b) obory po okresech a krajích: pohled REGIONY (odbornost × kraj × okres × typ poskytovatele)
  const mvOkres = new Map(); // oborId → Map(okres → {p,u})
  const mvOkresMimo = new Map(); const mvOkresMimoU = new Map();
  for (const t of ['2.6', '2.7', '2.8', '2.9', '2.10']) {
    for (const r of okna(t).radky) {
      const o = oborPodleKodu(kodZ(r['XLS_vybrane_odbornosti.pzs_odb_text']));
      if (!o) continue;
      if (r['d_uj_zp_okres.Okres'] === 'Nezařazeno' || !r['d_uj_zp_okres.Okres']) { mvOkresMimo.set(o.id, (mvOkresMimo.get(o.id) || 0) + icp(r)); mvOkresMimoU.set(o.id, r2((mvOkresMimoU.get(o.id) || 0) + uvz(r))); continue; }
      const okres = uzemi(r['d_uj_zp_okres.Okres'], 'okres', `211 T ${t}`);
      if (!okres) continue;
      if (!mvOkres.has(o.id)) mvOkres.set(o.id, new Map());
      const x = mvOkres.get(o.id).get(okres) || { p: 0, u: 0 };
      x.p += icp(r); x.u = r2(x.u + uvz(r));
      mvOkres.get(o.id).set(okres, x);
    }
  }
  for (const [oborId, mapa] of mvOkres) {
    const o = obory.find((x) => x.id === oborId);
    const z = zaznam(oborId, '211');
    if (z.viz || z.uroven === 'orp') continue;
    z.uroven = o.uroven;
    if (mvOkresMimo.get(oborId)) z.cr.mimo_uzemi = mvOkresMimo.get(oborId);
    const radky = new Map(seznamUzemiNazvy('okres').map((u) => { const x = mapa.get(u) || { p: 0, u: 0 }; return [u, { p: x.p, u: x.u, poj: mvPojOkres.get(u) ?? null, z: null }]; }));
    z.uzemi = o.uroven === 'kraj' ? new Map([...doKraju(radky)].map(([k, v]) => [k, { p: v.p, u: v.u, poj: v.poj, z: null }])) : radky;
    kontrola('211', `${oborId} IČP: součet okresů = souhrn`, z.cr.pracoviste, soucet([...mapa.values()], (x) => x.p) + (mvOkresMimo.get(oborId) || 0));
    kontrola('211', `${oborId} úvazky: součet okresů = souhrn`, z.cr.uvazky, soucet([...mapa.values()], (x) => x.u) + (mvOkresMimoU.get(oborId) || 0), Math.max(0.5, mapa.size * 0.02));
  }
  // průměrný věk nositelů výkonu (jen ZP MV ČR): vážený počtem pracovníků přes typy poskytovatelů a okresy kraje
  const vek = {};
  for (const t of ['2.1', '2.2', '2.3', '2.4', '2.5', '2.6', '2.7', '2.8', '2.9', '2.10']) {
    const pevny = { 2.1: '001', 2.2: '002', 2.3: '014', 2.4: '603', 2.5: '604' }[t];
    for (const r of okna(t).radky) {
      const o = oborPodleKodu(pevny || kodZ(r['XLS_vybrane_odbornosti.pzs_odb_text']));
      const [osob, prumer] = [mira(r, 'Počet pracovníků'), mira(r, 'Průměrný věk')];
      if (!o || !osob || prumer == null) continue;
      const nazev = o.uroven === 'orp' || t === '2.5' ? r['d_uj_zp_orp_obec.ORP'] : r['d_uj_zp_okres.Okres'];
      if (!nazev || nazev === 'Nezařazeno') continue;
      const zaklad = t === '2.5' ? null : uzemi(nazev, o.uroven === 'orp' ? 'orp' : 'okres', `211 věk T ${t}`);
      const u = t === '2.5' ? KRAJE.find((x) => klic(x) === klic(r['d_uj_zp_okres.Kraj'] || '')) : o.uroven === 'kraj' ? krajOkresu(zaklad) : zaklad; // T 2.5 je po ORP, kraj nese řádek
      if (!u) continue;
      const x = ((vek[o.id] ||= {})[u] ||= [0, 0]);
      x[0] += Number(prumer) * osob; x[1] += osob;
    }
  }
  const vekOut = Object.fromEntries(Object.entries(vek).map(([id, m]) => {
    const vse = Object.values(m); const lidi = soucet(vse, (x) => x[1]);
    const radky = Object.entries(m).filter(([, x]) => x[1] >= VEK_MIN_OSOB).map(([u, x]) => [u, [Math.round((x[0] / x[1]) * 10) / 10, x[1]]]);
    return [id, { cr: Math.round((soucet(vse, (x) => x[0]) / lidi) * 10) / 10, osob: lidi, potlaceno: vse.length - radky.length, uzemi: Object.fromEntries(radky) }];
  }));
  // T 2.4 počítá 603 a 604 dohromady; lidi odečíst nejde (tentýž lékař může mít obě odbornosti), proto jen popisek
  if (vekOut['603']) vekOut['603'].pozn = 'Věk zahrnuje i dětskou gynekologii, zpráva ho za samotnou gynekologii a porodnictví neuvádí.';

  // zájem o smlouvu: u všech oborů po okresech
  const okresOrp = orpDoOkresu(obce);
  const mvZajem = new Map(); // oborId → Set(okres)
  for (const t of ['3.1', '3.2', '3.3', '3.4']) {
    for (const r of pbi(t).radky) {
      const o = oborPodleKodu(kodZ(r['XLS_vybrane_odbornosti.pzs_odb_text'] || r['t_pzs_sit_zprava_t3.Odbornost']));
      const okres = uzemi(r['t_pzs_sit_zprava_t3.Okres'] || r['t_pzs_sit_zprava_t3.t3_okres_nazev'] || '', 'okres', '211 zájem');
      if (!o || !okres) continue;
      if (!mvZajem.has(o.id)) mvZajem.set(o.id, new Set());
      mvZajem.get(o.id).add(okres);
    }
  }
  for (const o of obory) {
    const z = data[o.id]['211'];
    if (!z || z.viz) continue;
    // Obor, který ve výčtu regionů není, znamená „zájem nemáme“: pojišťovna to potvrdila v odpovědi z 15. 12. 2026.
    if (!o.kody.some((k) => mvRozsahZajmu.has(k))) z.pozn.push('ZP MV ČR obor ve výčtu regionů nemá; podle odpovědi z 15. 12. 2026 zveřejnila jen obory, kde zájem má.');
    const okresy = new Set(mvZajem.get(o.id) || []);
    z.zajem_okresy = okresy.size;
    if (o.uroven === 'orp') { // zájem v okrese platí podle téže odpovědi pro všechna ORP, která pod něj spadají
      z.zajem_uroven = 'okres';
      for (const u of seznamUzemiNazvy('orp')) {
        const ok = okresOrp.get(klic(u));
        if (!ok || !kanon.okres.has(klic(ok))) { chyby.push(`211 zájem: ORP „${u}“ nemá okres`); continue; }
        const x = z.uzemi.get(u); if (x) x.z = okresy.has(kanon.okres.get(klic(ok)));
      }
      continue;
    }
    if (!z.uroven) z.uroven = o.uroven;
    if (o.uroven === 'okres') {
      for (const u of seznamUzemiNazvy('okres')) { const x = z.uzemi.get(u) || { p: 0, u: 0, poj: mvPojOkres.get(u) ?? null }; x.z = okresy.has(u); z.uzemi.set(u, x); }
    } else {
      for (const k of KRAJE) { const x = z.uzemi.get(k) || { p: 0, u: 0, poj: mvPojKraj.get(k) ?? null }; const cast = [...okresy].filter((ok) => krajOkresu(ok) === k).length; x.z = cast > 0; if (cast) x.z_cast = cast; z.uzemi.set(k, x); }
    }
  }

  // ---- 6. RBP -----------------------------------------------------------------------------------
  // Tabulky XLSX (převedené na CSV): území; kód území; odbornost; název; počet PZS; úvazky; změna počtu; změna úvazků.
  // Sloupec se jmenuje „počet PZS“, podle odpovědi RBP z 21. 12. 2026 jde o ZAŘÍZENÍ (IČZ), ne pracoviště. Území bez poskytovatele v tabulce chybí → nula.
  const csvRadky = (f) => cti('rbp', f).trim().split('\n').slice(1).map((l) => l.split(';'));
  const zmenaCislo = (t) => (t ? Number(String(t).replace(/[^\d,.-]/g, '').replace(',', '.')) || 0 : 0);
  const rbpPoj = { kraj: new Map(), okres: new Map(), orp: new Map() };
  for (const r of csvRadky('pojistenci.csv')) {
    [['kraj', 0], ['okres', 2], ['orp', 4]].forEach(([ur, i]) => { if (r[i] && !/^Zahraničí/.test(r[i])) { const u = uzemi(r[i], ur, '213 pojištěnci'); if (u) rbpPoj[ur].set(u, Number(r[i + 1])); } });
  }
  const rbpPojCelkem = soucet([...rbpPoj.kraj.values()], (x) => x);
  kontrola('213', 'pojištěnci: součet okresů = součet krajů', rbpPojCelkem, soucet([...rbpPoj.okres.values()], (x) => x));
  kontrola('213', 'pojištěnci: součet ORP = součet krajů', rbpPojCelkem, soucet([...rbpPoj.orp.values()], (x) => x));
  for (const [f, uroven] of [['orp.csv', 'orp'], ['okres.csv', 'okres'], ['kraj.csv', 'kraj']]) {
    for (const r of csvRadky(f)) {
      const o = oborPodleKodu(r[2]);
      if (!o || o.uroven !== uroven) { kvalita.nezarazeno.push({ zp: '213', soubor: f, duvod: `odbornost ${r[2]} (${r[3]}) ${o ? `je v tabulce „${uroven}“, obor se sleduje na úrovni „${o.uroven}“` : 'není v číselníku oborů'}` }); continue; }
      const u = uzemi(r[0], uroven, '213');
      if (!u) continue;
      const z = zaznam(o.id, '213');
      if (!z.uroven) {
        z.uroven = uroven;
        z.cr = { pracoviste: 0, uvazky: 0, pojistenci: rbpPojCelkem, pracoviste_predtim: 0, uvazky_predtim: 0, uvazky_koho: 'nositelů výkonu', jednotka: 'zařízení' };
        for (const x of seznamUzemiNazvy(uroven)) z.uzemi.set(x, { p: 0, u: 0, poj: rbpPoj[uroven].get(x) || 0, z: null, p0: 0, u0: 0 });
      }
      const [pzs, uv, dp, du] = [Number(r[4]) || 0, Number(r[5]) || 0, zmenaCislo(r[6]), zmenaCislo(r[7])];
      const v = z.uzemi.get(u);
      v.p += pzs; v.u = r2(v.u + uv); v.p0 += pzs - dp; v.u0 = r2(v.u0 + uv - du);
      z.cr.pracoviste += pzs; z.cr.uvazky = r2(z.cr.uvazky + uv); z.cr.pracoviste_predtim += pzs - dp; z.cr.uvazky_predtim = r2(z.cr.uvazky_predtim + uv - du);
    }
  }
  // území zájmu: webový filtr po oborech, vždy až na ORP; u okresních a krajských oborů se sčítá nahoru
  const rbpFiltr = new Set();
  for (const r of csvRadky('zajem.csv')) {
    const kod = r[2] || mapping.rbp_filtr[r[0]];
    const o = kod && oborPodleKodu(kod);
    if (!o) { kvalita.nezarazeno.push({ zp: '213', soubor: 'zajem.csv', duvod: `obor filtru „${r[1]}“ nemá kód odbornosti` }); continue; }
    const z = data[o.id]['213'];
    if (!z) continue;
    if (!rbpFiltr.has(o.id)) { rbpFiltr.add(o.id); for (const v of z.uzemi.values()) v.z = false; }
    if (!r[3]) continue; // obor ve filtru je, území žádné
    const u = o.uroven === 'kraj' ? uzemi(r[3], 'kraj', '213 zájem') : o.uroven === 'okres' ? uzemi(r[4], 'okres', '213 zájem') : uzemi(r[5], 'orp', '213 zájem');
    const v = u && z.uzemi.get(u);
    if (v) { v.z = true; if (o.uroven !== 'orp') v.z_cast = (v.z_cast || 0) + 1; }
  }

  // Obor bez filtru = RBP v něm zájem nemá (odpověď z 21. 12. 2026), ne „neuvádí“.
  for (const o of obory) {
    const z = data[o.id]['213'];
    if (!z || z.viz || rbpFiltr.has(o.id)) continue;
    for (const v of z.uzemi.values()) v.z = false;
    z.pozn.push('RBP u oboru žádné území neuvádí; podle odpovědi z 21. 12. 2026 to znamená, že k 1. 10. 2026 zájem neměla.');
  }

  // ---- 7. VoZP ----------------------------------------------------------------------------------
  // Přehled po odbornostech: pracoviště (IČP), úvazky, pojištěnci. ORP ležící ve dvou okresech je ve zprávě
  // dvakrát (po částech) a sčítá se. Zájem je ve třech přehledech preferovaných lokalit.
  const okresyNazvy = vzpOkres.radky.map((r) => r.uzemi);
  let vozpPoj = null;
  for (const f of soubory('vozp').filter((x) => /prehled-smluvnich/.test(x))) {
    const v = parseVozp(cti('vozp', f), okresyNazvy);
    nerozpoznano('vozp', f, v.nerozpoznano);
    const o = oborPodleKodu(v.kody[0]);
    if (!o || o.uroven !== v.uroven) { kvalita.nezarazeno.push({ zp: '201', soubor: f, duvod: o ? `členění „${v.uroven}“, obor se sleduje na úrovni „${o.uroven}“` : `odbornost ${v.kody[0]} není v číselníku oborů` }); continue; }
    if (v.radky.length < { orp: 206, okres: 77, kraj: 14 }[v.uroven]) chyby.push(`vozp/${f}: jen ${v.radky.length} řádků`);
    const z = zaznam(o.id, '201');
    z.uroven = v.uroven;
    for (const r of v.radky) {
      const u = uzemi(r.uzemi, v.uroven, '201');
      if (!u) continue;
      const c = z.uzemi.get(u) || { p: 0, u: 0, poj: 0, z: null };
      c.p += r.pracoviste; c.u = r2(c.u + r.uvazky); c.poj += r.pojistenci;
      z.uzemi.set(u, c);
    }
    const poj = soucet(v.radky, (r) => r.pojistenci);
    if (v.uroven === 'kraj') vozpPoj = poj;
    z.cr = { pracoviste: soucet(v.radky, (r) => r.pracoviste), uvazky: r2(soucet(v.radky, (r) => r.uvazky)), pojistenci: poj, uvazky_koho: 'zpráva neuvádí kterých pracovníků' };
  }
  for (const f of soubory('vozp').filter((x) => /preferovane-lokality/.test(x))) {
    const l = parseVozpLokality(cti('vozp', f));
    nerozpoznano('vozp', f, l.nerozpoznano);
    for (const kod of l.kody) { const o = oborPodleKodu(kod); const z = o && data[o.id]['201']; if (z && z.uroven === l.uroven) for (const v of z.uzemi.values()) if (v.z == null) v.z = false; }
    for (const r of l.radky) {
      for (const kod of r.kody) {
        const o = oborPodleKodu(kod);
        const z = o && data[o.id]['201'];
        if (!z || z.uroven !== l.uroven) { kvalita.nezarazeno.push({ zp: '201', soubor: f, duvod: `preferovaná lokalita pro odbornost ${kod} mimo členění oboru` }); continue; }
        const v = z.uzemi.get(uzemi(r.uzemi, l.uroven, '201 zájem'));
        if (v) v.z = true;
      }
    }
  }

  // ---- 8. ZPŠ -----------------------------------------------------------------------------------
  // Tabulky XLSX (CSV): území, pojištěnci, [odbornost], poskytovatelé, úvazky, zájem. Jednotkou je POSKYTOVATEL.
  // Zájem má tři hodnoty; do území se zájmem jde jen ANO, „individuální zajištění“ se počítá zvlášť.
  let zpsPoj = null;
  let zpsDuplicity = 0;
  for (const f of soubory('zps')) {
    const uroven = f.startsWith('orp') ? 'orp' : f.replace('.csv', '');
    const t = parseZps(cti('zps', f), (f.match(/^orp-(\d{3})/) || [])[1] || null);
    nerozpoznano('zps', f, t.nerozpoznano);
    const videno = new Set();
    for (const r of t.radky) {
      const o = oborPodleKodu(r.kod);
      if (!o || o.uroven !== uroven) { kvalita.nezarazeno.push({ zp: '209', soubor: f, duvod: `odbornost ${r.kod} ${o ? `je v tabulce „${uroven}“, obor se sleduje na úrovni „${o.uroven}“` : 'není v číselníku oborů'}` }); continue; }
      const u = uzemi(r.uzemi, uroven, '209');
      if (!u) continue;
      const klicRadku = `${o.id}|${u}|${r.poskytovatelu}|${r.uvazky}|${r.pojistenci}|${r.zajem}`;
      if (videno.has(klicRadku)) { zpsDuplicity += 1; continue; } // tentýž řádek ve zprávě dvakrát
      videno.add(klicRadku);
      const z = zaznam(o.id, '209');
      if (!z.uroven) { z.uroven = uroven; z.cr = { pracoviste: 0, uvazky: 0, pojistenci: 0, uvazky_koho: 'nositelů výkonu', jednotka: 'poskytovatelé', zajem_individualne: 0 }; }
      const c = z.uzemi.get(u) || { p: 0, u: 0, poj: 0, z: false };
      c.p += r.poskytovatelu; c.u = r2(c.u + r.uvazky); c.poj += r.pojistenci; c.z = c.z || r.zajem === 'ano';
      if (r.stav) c.stav = r.stav.replace(/\s+/g, ' ').trim();
      z.uzemi.set(u, c);
      z.cr.pracoviste += r.poskytovatelu; z.cr.uvazky = r2(z.cr.uvazky + r.uvazky); z.cr.pojistenci += r.pojistenci;
      if (r.zajem === 'individualne') z.cr.zajem_individualne += 1;
    }
  }
  zpsPoj = data['015']?.['209']?.cr.pojistenci ?? null;
  if (zpsDuplicity) kvalita.duplicity_zps = zpsDuplicity;
  for (const o of obory) { const z = data[o.id]['209']; if (z && !z.cr.zajem_individualne) delete z.cr.zajem_individualne; }

  if (nenalezeno.size) chyby.push(`Nespárovaná území (${nenalezeno.size}): ${[...nenalezeno].slice(0, 12).join('; ')}`);
  if (chyby.length) throw new Error(`Zprávy o síti: ${chyby.length} chyb\n  ${chyby.join('\n  ')}`);

  // ---- 9. výstup --------------------------------------------------------------------------------
  const ZP = ['111', '201', '205', '207', '209', '211', '213'];
  const outObory = obory.map((o) => {
    const cr = {};
    const uzemiZp = [];
    for (const zp of ZP) {
      const z = data[o.id][zp];
      if (!z) continue;
      if (z.viz) { cr[zp] = { viz: z.viz }; continue; }
      const naUrovni = z.uroven === o.uroven && z.uzemi.size > 0;
      const hodnoty = [...z.uzemi.values()];
      cr[zp] = {
        ...z.cr, uvazky: r2(z.cr.uvazky),
        ...(naUrovni ? { uzemi: hodnoty.length } : {}),
        ...(naUrovni && hodnoty.some((v) => v.z != null) ? { uzemi_zajem: hodnoty.filter((v) => v.z).length } : {}),
        ...(z.jen_zajem ? { jen_zajem: true } : {}),
        ...(z.zajem_okresy != null ? { zajem_okresy: z.zajem_okresy } : {}),
        ...(z.zajem_uroven ? { zajem_uroven: z.zajem_uroven } : {}),
        ...(z.zajem_jinak ? { zajem_jinak: z.zajem_jinak } : {}),
        ...(z.obce ? { obce: z.obce } : {}),
        ...(z.pozn.length ? { pozn: z.pozn } : {}),
      };
      if (naUrovni) uzemiZp.push(zp);
    }
    // řádek území: [pracoviště, úvazky, pojištěnci, zájem 0/1/null, potřeba úvazků (jen VZP)]
    const radky = seznamUzemi[o.uroven].map(({ u, k }) => {
      const r = { u, ...(o.uroven === 'kraj' ? {} : { k }) };
      let hlasu = 0;
      for (const zp of uzemiZp) {
        const v = data[o.id][zp].uzemi.get(u);
        if (!v) continue;
        r[zp] = [v.p, v.u == null ? null : r2(v.u), v.poj, v.z == null ? null : v.z ? 1 : 0, ...(v.potreba ? [v.potreba] : [])];
        if (v.z) hlasu += 1;
      }
      r.z = hlasu;
      return r;
    });
    const zpSeZajmem = uzemiZp.filter((zp) => { const z = data[o.id][zp]; return [...z.uzemi.values()].some((v) => v.z != null); });
    return { ...o, cr, uzemi_zp: uzemiZp, zajem_zp: zpSeZajmem, uzemi: radky };
  });

  // souhrn po pojišťovnách: v kolika územích (na úrovni oboru) hlásí zájem; jen obory, kde zájem po území uvádí
  const souhrn = {};
  for (const zp of ZP) {
    let uz = 0; let zj = 0; let oboru = 0; let oboruSUzemim = 0;
    for (const o of outObory) {
      const c = o.cr[zp];
      if (!c || c.viz) continue;
      oboru += 1;
      if (c.uzemi_zajem != null) { oboruSUzemim += 1; uz += c.uzemi; zj += c.uzemi_zajem; }
    }
    souhrn[zp] = { oboru, oboru_s_uzemim: oboruSUzemim, uzemi: uz, uzemi_zajem: zj, podil_zajem: uz ? r2((zj / uz) * 100) : null };
  }
  souhrn['111'].pojistenci = data['001'] && vzp.find((v) => v.kody[0] === '103').souhrn.pojistenci.nyni;
  souhrn['205'].pojistenci = soucet(cpzpPoj.kraj, (x) => x.pojistenci);
  souhrn['207'].pojistenci = ozpPoj;
  souhrn['211'].pojistenci = mvPojCelkem;
  souhrn['213'].pojistenci = rbpPojCelkem;
  souhrn['201'].pojistenci = vozpPoj;
  souhrn['209'].pojistenci = zpsPoj;

  // žebříček okresů: v kolika okresních oborech a u kolika pojišťoven je okres označen
  const okresniObory = outObory.filter((o) => o.uroven === 'okres');
  const zebricek = seznamUzemi.okres.map(({ u, k }) => {
    const r = { u, k, celkem: 0, oboru_shoda2: 0, oboru_shoda3: 0, oboru_vetsina: 0 };
    for (const zp of ZP) r[zp] = 0;
    for (const o of okresniObory) {
      const radek = o.uzemi.find((x) => x.u === u);
      for (const zp of o.zajem_zp) if (radek[zp]?.[3] === 1) { r[zp] += 1; r.celkem += 1; }
      if (radek.z >= 2) r.oboru_shoda2 += 1;
      if (radek.z >= 3) r.oboru_shoda3 += 1;
      if (radek.z > o.zajem_zp.length / 2) r.oboru_vetsina += 1; // většina pojišťoven, které u oboru zájem po území uvádějí
    }
    return r;
  }).sort((a, b) => b.oboru_vetsina - a.oboru_vetsina || b.oboru_shoda3 - a.oboru_shoda3 || b.oboru_shoda2 - a.oboru_shoda2 || b.celkem - a.celkem || a.u.localeCompare(b.u, 'cs'));

  // ---- náležitosti § 52a: co z povinného obsahu jsme ve zprávě našli ---------------------------------
  const N = mapping.nalezitosti;
  const nalezitosti = { pozadavky: N.pozadavky, zp: {} };
  for (const zp of Object.keys(mapping.zpravy)) {
    const rucne = N.rucne[zp] || {};
    const ma = ZP.includes(zp);
    const moje = outObory.filter((o) => o.cr[zp]);
    const chybi = outObory.filter((o) => !o.cr[zp]).map((o) => o.nazev);
    const vlastni = moje.filter((o) => !o.cr[zp].viz);
    const bezUvazku = vlastni.filter((o) => o.cr[zp].uvazky == null).map((o) => o.nazev);
    const bezCleneni = vlastni.filter((o) => !o.uzemi_zp.includes(zp) || o.cr[zp].jen_zajem).map((o) => o.nazev);
    const bezZajmu = vlastni.filter((o) => !o.zajem_zp.includes(zp) && o.cr[zp].zajem_okresy == null).map((o) => o.nazev);
    const vycet = (pole) => `${pole.slice(0, 6).join(', ')}${pole.length > 6 ? ` a ${pole.length - 6} dalších` : ''}`;
    const auto = {
      obory: { stav: chybi.length ? 'castecne' : 'ano', pozn: chybi.length ? `Ve zprávě je ${moje.length} ze ${outObory.length} oborů; chybí ${vycet(chybi)}.` : `Všech ${outObory.length} oborů.` },
      domaci: { stav: outObory.find((o) => o.id === '925').cr[zp] ? 'ano' : 'ne', pozn: outObory.find((o) => o.id === '925').cr[zp] ? 'Odbornost 925.' : 'Domácí péči jsme ve zprávě nenašli.' },
      uvazky: { stav: bezUvazku.length ? 'castecne' : 'ano', pozn: bezUvazku.length ? `Úvazky chybí u: ${vycet(bezUvazku)}.` : 'U všech oborů zprávy.' },
      cleneni: { stav: bezCleneni.length ? 'castecne' : 'ano', pozn: bezCleneni.length ? `V požadovaném členění jsme síť načetli u ${vlastni.length - bezCleneni.length} z ${vlastni.length} oborů.` : 'U všech oborů zprávy v členění podle dojezdové doby (nebo jemnějším).' },
    };
    const out = {};
    for (const pz of N.pozadavky) {
      if (!ma && !rucne[pz.id]) { out[pz.id] = { stav: 'nelze', pozn: 'Zprávu jsme na webu pojišťovny nenašli.' }; continue; }
      out[pz.id] = rucne[pz.id] ? { ...rucne[pz.id] } : { ...auto[pz.id], auto: true };
      if (!out[pz.id].stav) chyby.push(`náležitosti ${zp}/${pz.id}: chybí hodnocení`);
      if (pz.id === 'zajem' && ma && bezZajmu.length) out[pz.id].spocteno = `Území zájmu chybí u ${bezZajmu.length} oborů: ${vycet(bezZajmu)}.`;
      if (pz.id === 'cleneni' && rucne[pz.id]) out[pz.id].spocteno = auto.cleneni.pozn;
    }
    nalezitosti.zp[zp] = out;
  }
  if (chyby.length) throw new Error(`Zprávy o síti: ${chyby.join('; ')}`);

  kvalita.kontroly_celkem = kvalita.kontroly.length;
  kvalita.kontroly_ok = kvalita.kontroly.filter((k) => k.ok).length;
  kvalita.kontroly = kvalita.kontroly.filter((k) => !k.ok); // do datasetu jen neshody

  // loňský stav sítě po území: jen pojišťovny, které ho ve zprávě uvádějí
  const loni = {};
  for (const o of outObory) {
    for (const zp of o.uzemi_zp) {
      const m = data[o.id][zp].uzemi;
      if (![...m.values()].some((v) => v.p0 != null)) continue;
      (loni[o.id] ||= {})[zp] = Object.fromEntries([...m].filter(([, v]) => v.p0 != null).map(([u, v]) => [u, [v.p0, r2(v.u0)]]));
    }
  }

  return {
    mapy: { loni, vek: { zp: '211', min_osob: VEK_MIN_OSOB, obory: vekOut } },
    version: '1.0',
    rok: mapping.rok,
    stav_k: mapping.stav_k,
    lhuta: mapping.lhuta,
    pravni_zaklad: mapping.pravni_zaklad,
    zpravy: mapping.zpravy,
    zp_s_daty: ZP,
    nalezitosti,
    jednotky: { radek_uzemi: ['pracoviště', 'úvazky', 'pojištěnci', 'zájem o novou smlouvu (1 = ano)', 'potřebné úvazky (jen VZP)'] },
    souhrn,
    obory: outObory,
    okresni_obory: okresniObory.length,
    zebricek_okresu: zebricek,
    zmeny_cpzp: { obdobi: cz.obdobi, obory: cpzpZmeny, nove: soucet(cz.radky, (r) => r.nove), ukoncene: soucet(cz.radky, (r) => r.ukoncene) },
    kvalita,
  };
}

function main() {
  const i = process.argv.indexOf('--rok');
  const mapping = JSON.parse(fs.readFileSync(MAPPING_FILE, 'utf8'));
  const rok = i > 0 ? process.argv[i + 1] : String(mapping.rok);
  const srcDir = path.resolve(__dirname, 'manual', 'pojistovny', `zpravy-o-siti-${rok}`);
  const out = sestav(srcDir, mapping);
  const manifest = JSON.parse(fs.readFileSync(path.join(srcDir, 'manifest.json'), 'utf8'));
  const zpmv = JSON.parse(fs.readFileSync(path.join(srcDir, 'zpmv', 'zdroj.json'), 'utf8'));
  out.zdroje = {
    ...Object.fromEntries(Object.values(manifest.zdroje).map((z) => [z.kod, { stazeno: z.stazeno, souboru: z.soubory.length, stran: z.soubory.reduce((s, x) => s + (x.stran || 0), 0) || undefined }])),
    [zpmv.kod]: { stazeno: zpmv.stazeno, tabulek: zpmv.zalozky.length },
  };
  // generated_at = den stažení zdrojů, aby opakovaný běh nad stejnými zdroji nedělal diff
  out.generated_at = [...Object.values(out.zdroje).map((z) => z.stazeno)].sort().pop();
  const { mapy } = out;
  delete out.mapy;
  fs.writeFileSync(OUT_FILE, `${JSON.stringify(out)}\n`);
  const odpovedi = JSON.parse(fs.readFileSync(ODPOVEDI_FILE, 'utf8'));
  delete odpovedi._doc;
  fs.writeFileSync(OUT_MAPY, `${JSON.stringify({ version: '1.0', stav_k: out.stav_k, generated_at: odpovedi.stav_k, ...mapy, ...odpovedi })}\n`);
  const s = out.souhrn;
  console.log(`pojistovny-zpravy-siti.json: ${out.obory.length} oborů, kontroly ${out.kvalita.kontroly_ok}/${out.kvalita.kontroly_celkem}, nezařazeno ${out.kvalita.nezarazeno.length}`);
  for (const zp of out.zp_s_daty) console.log(`  ${zp}: ${s[zp].oboru} oborů, zájem v ${s[zp].uzemi_zajem} z ${s[zp].uzemi} území (${s[zp].podil_zajem} %)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
