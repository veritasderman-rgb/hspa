// Hlasování Poslanecké sněmovny z otevřených dat (https://www.psp.cz/sqw/hp.sqw?k=1302).
// Čistá logika nad řádky .unl; síť a soubory řeší ingest/fetchers/psp-hlasovani.js.
//
// Pořadí sloupců je zapsané podle dokumentace Sněmovny a z prostředí agenta ho nešlo
// ověřit na živých datech (psp.cz je odtud nedosažitelný). Proto se data ověřují sama
// o sebe: součet jmenovitých hlasů „ano“ a „ne“ musí u každého použitého hlasování
// sedět na souhrn, jméno poslance z otevřených dat na jméno v našem seznamu a název
// hlasování na název bodu pořadu. Když něco nesedí, běh spadne a nic nezapíše.
//
//   hlasování (hl<rok>s.unl): 0 id_hlasovani · 1 id_organ · 2 schuze · 3 cislo · 4 bod ·
//     5 datum · 6 cas · 7 pro · 8 proti · 9 zdrzel · 10 nehlasoval · 11 prihlaseno ·
//     12 kvorum · 13 druh · 14 vysledek · 15 nazev_dlouhy · 16 nazev_kratky
//   jmenovitě (hl<rok>h<n>.unl): 0 id_poslanec · 1 id_hlasovani · 2 vysledek
//   poslanec.unl: 0 id_poslanec · 1 id_osoba · 4 id_obdobi (orgán období)
//   osoby.unl: 0 id_osoba · 2 prijmeni · 3 jmeno

export const VOLBA = { A: 'ano', B: 'ne', N: 'ne', C: 'zdrzel', K: 'zdrzel', F: 'nehlasoval', '@': 'neprihlasen', M: 'omluven', W: 'pred-slibem' };
export const VOLBY = ['ano', 'ne', 'zdrzel', 'nehlasoval', 'neprihlasen', 'omluven', 'pred-slibem'];
export const VYSLEDEK = { A: 'prijato', R: 'zamitnuto' };

const bezDia = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const isoDatum = s => { const m = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(s ?? ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const slova = s => new Set(bezDia(s).match(/[a-z]{6,}/g) ?? []);

/** Číslo bodu pořadu z textu bodu ve stenoprotokolu („7. Vládní návrh…“). */
export const cisloBodu = bod => { const m = /^(\d+)\./.exec(String(bod ?? '')); return m ? Number(m[1]) : null; };

/** Sdílí název hlasování s názvem bodu aspoň jedno slovo o šesti a více písmenech? Obecná slova se nepočítají. */
const OBECNA = new Set(['navrh', 'zakona', 'zakon', 'vladni', 'kterym', 'znenim', 'zneni', 'pozdejsich', 'predpisu', 'nekterych', 'dalsich', 'souvisejicich', 'zakonu', 'snemovni', 'cteni', 'hlasovani', 'doplneni', 'poslancu', 'republiky']);
export function nazevSediNaBod(nazev, bod) {
  const b = slova(bod);
  for (const w of slova(nazev)) if (!OBECNA.has(w) && b.has(w)) return true;
  return false;
}

/** id osoby na psp.cz z adresy profilu (detail.sqw?id=6447). */
export const idOsobyZUrl = url => { const m = /[?&]id=(\d+)/.exec(String(url ?? '')); return m ? m[1] : null; };

/**
 * Poslanci ze seznamu (osoby s psp_url) → id_poslanec v daném období. Jméno z otevřených dat musí
 * sedět na příjmení v našem seznamu, jinak je sloupec nebo období špatně a běh má spadnout.
 */
export function mapaPoslancu(osoby, poslanecRows, osobyRows, organObdobi) {
  const jmena = new Map(osobyRows.map(r => [r[0], { prijmeni: r[2], jmeno: r[3] }]));
  const podleOsoby = new Map();
  for (const r of poslanecRows) if (r[4] === String(organObdobi)) podleOsoby.set(r[1], r[0]);
  const out = new Map();
  const chyby = [];
  for (const o of osoby) {
    const idOsoba = idOsobyZUrl(o.psp_url);
    if (!idOsoba) continue;
    const idPoslanec = podleOsoby.get(idOsoba);
    if (!idPoslanec) { chyby.push(`${o.id}: osoba ${idOsoba} není v poslanec.unl pro orgán ${organObdobi}`); continue; }
    const j = jmena.get(idOsoba);
    if (!j || !bezDia(o.jmeno).includes(bezDia(j.prijmeni))) { chyby.push(`${o.id}: jméno „${o.jmeno}“ nesedí na „${j?.jmeno ?? '?'} ${j?.prijmeni ?? '?'}“ z otevřených dat`); continue; }
    out.set(idPoslanec, o.id);
  }
  return { mapa: out, chyby };
}

/**
 * Hlasování k bodům, ke kterým členové výboru vystoupili.
 * @param body  [{schuze, cislo, bod}] — čísla bodů ze stenoprotokolu
 * @returns {{hlasovani: object[], chyby: string[], vynechano: object[]}}
 */
export function hlasovaniKBodum({ body, hlasovaniRows, jmenoviteRows, mapa, organObdobi, zmatecna = new Set() }) {
  const chci = new Map(body.map(b => [`${b.schuze}|${b.cislo}`, b]));
  const vybrana = new Map();
  const vynechano = [];
  for (const r of hlasovaniRows) {
    if (r[1] !== String(organObdobi)) continue;
    const b = chci.get(`${Number(r[2])}|${Number(r[4])}`);
    if (!b || !Number(r[4])) continue;
    if (zmatecna.has(r[0]) || !VYSLEDEK[r[14]]) { vynechano.push({ id: Number(r[0]), duvod: 'zmatečné nebo bez výsledku' }); continue; }
    const nazev = r[15] || r[16] || '';
    if (!nazevSediNaBod(nazev, b.bod)) { vynechano.push({ id: Number(r[0]), duvod: `název „${nazev}“ nesedí na bod ${b.schuze}/${b.cislo}` }); continue; }
    vybrana.set(r[0], {
      id: Number(r[0]), schuze: Number(r[2]), cislo: Number(r[3]), bod: Number(r[4]), datum: isoDatum(r[5]), nazev,
      vysledek: VYSLEDEK[r[14]], pro: Number(r[7]), proti: Number(r[8]), zdrzel: Number(r[9]), nehlasoval: Number(r[10]),
      url: `https://www.psp.cz/sqw/hlasy.sqw?g=${Number(r[0])}`, hlasy: {},
    });
  }
  const soucty = new Map([...vybrana.keys()].map(id => [id, { ano: 0, ne: 0 }]));
  const chyby = [];
  for (const r of jmenoviteRows) {
    const h = vybrana.get(r[1]);
    if (!h) continue;
    const volba = VOLBA[r[2]];
    if (!volba) { chyby.push(`hlasování ${r[1]}: neznámý kód hlasu „${r[2]}“`); continue; }
    if (volba === 'ano' || volba === 'ne') soucty.get(r[1])[volba] += 1;
    const osoba = mapa.get(r[0]);
    if (osoba) h.hlasy[osoba] = volba;
  }
  for (const [id, h] of vybrana) {
    const s = soucty.get(id);
    if (s.ano !== h.pro || s.ne !== h.proti) chyby.push(`hlasování ${id}: jmenovitě ${s.ano} pro a ${s.ne} proti, souhrn říká ${h.pro} a ${h.proti}`);
    if (!h.datum) chyby.push(`hlasování ${id}: datum se nepodařilo přečíst`);
  }
  const hlasovani = [...vybrana.values()].sort((a, b) => a.schuze - b.schuze || a.bod - b.bod || a.cislo - b.cislo);
  return { hlasovani, chyby, vynechano };
}
