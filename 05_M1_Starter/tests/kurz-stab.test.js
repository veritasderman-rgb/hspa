// Krizový štáb (laboratoř kurzu): jádro převzaté z Tapíra, pravidla hry,
// vyvážení scénářů a právní část dat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  simulujSEIR, kalibrujBetu, sectiMatice, spektralniPolomer, vytvorRng,
  novaHra, odehrajKolo, simulujStrategii, souhrnHry, srovnani, znamky, STRATEGIE,
  lzeZapnout, vladaVyhlasi, snemovnaProdlouzi, zmenaDuvery, soulad, lokalizace, kapacitaLuzek,
  validujData, scenarPodleId, opatreniScenare, POCET_KOL, UROVNE,
} from '../src/kurz-stab-jadro.js';

const zde = path.dirname(fileURLToPath(import.meta.url));
const nacti = p => JSON.parse(readFileSync(path.join(zde, p), 'utf8'));
const data = nacti('../data/kurz-stab.json');
const ref = nacti('fixtures/kurz-stab-tapir.json');
const SEEDY = [1, 2, 3, 5, 8, 13, 21, 2026];
const blizko = (a, b, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b));

/* ---------- shoda s jádrem Tapíra ---------- */

for (const sada of ref.sady) {
  test(`jádro: shoda s Tapírem na sadě „${sada.nazev}“`, () => {
    const beh = simulujSEIR({ ...sada.scenar });
    assert.ok(blizko(beh.beta, sada.beta), `β ${beh.beta} × ${sada.beta}`);
    for (const s of sada.stavy) {
      const nase = beh.stavy[s.den].strata;
      s.strata.forEach((r, i) => {
        const [S, E, I, R, H, ICU, D] = r;
        for (const [k, v] of Object.entries({ S, E, I, R, H, ICU, D })) {
          assert.ok(blizko(nase[i][k], v), `den ${s.den}, stratum ${i}, ${k}: ${nase[i][k]} × ${v}`);
        }
      });
    }
    for (const m of sada.metriky) {
      const n = beh.metriky[m.den - 1];
      for (const k of ['Reff', 'newInfections', 'newDeaths', 'excessDeaths']) assert.ok(blizko(n[k], m[k]), `den ${m.den}, ${k}: ${n[k]} × ${m[k]}`);
    }
    assert.ok(blizko(beh.metriky.reduce((a, m) => a + m.newInfections, 0), sada.soucty.nakazeni));
    assert.ok(blizko(beh.metriky.reduce((a, m) => a + m.newDeaths, 0), sada.soucty.umrti));
  });
}

test('jádro: kalibrace β vrací zadané R0', () => {
  const m = scenarPodleId(data, 'respiracni').model;
  const matice = sectiMatice(m.contactMatrix);
  const beta = kalibrujBetu(m.epiConfig.R0, m.epiConfig.infectiousPeriod, matice, m.demographics);
  const N = m.demographics.ageFractions.map(f => f * m.demographics.totalPopulation);
  const M = matice.map((r, i) => r.map((c, j) => c * N[i] / N[j]));
  assert.ok(blizko(beta * m.epiConfig.infectiousPeriod * spektralniPolomer(M), m.epiConfig.R0, 1e-8));
});

test('jádro: generátor náhody je daný seedem', () => {
  const a = vytvorRng(42), b = vytvorRng(42), c = vytvorRng(43);
  const ra = [a.dalsi(), a.dalsi(), a.dalsi()];
  assert.deepEqual(ra, [b.dalsi(), b.dalsi(), b.dalsi()]);
  assert.notDeepEqual(ra, [c.dalsi(), c.dalsi(), c.dalsi()]);
  assert.ok(ra.every(x => x >= 0 && x < 1));
});

/* ---------- invarianty hry ---------- */

for (const sc of data.scenare) {
  for (const [jmeno, strategie] of Object.entries(STRATEGIE)) {
    test(`hra ${sc.id}/${jmeno}: populace se zachovává, vnímaví neklesají pod nulu, úmrtí jen přibývají`, () => {
      let stav = novaHra(data, sc.id, 7);
      const N = sc.model.demographics.totalPopulation;
      let predS = Infinity, predD = 0, predNakazeno = 0;
      while (!stav.konec) {
        stav = odehrajKolo(stav, data, strategie(stav, data)).stav;
        const celkem = stav.strata.reduce((a, s) => a + s.S + s.E + s.I + s.R, 0);
        assert.ok(Math.abs(celkem - N) < 1e-3, `populace ${celkem}`);
        for (const s of stav.strata) {
          for (const k of ['S', 'E', 'I', 'R', 'D']) assert.ok(s[k] >= 0 && Number.isFinite(s[k]), `${k} = ${s[k]}`);
          assert.ok(s.D <= s.R + 1e-6, 'zemřelých nemůže být víc než těch, kdo nákazou prošli');
        }
        const S = stav.strata.reduce((a, s) => a + s.S, 0);
        const D = stav.strata.reduce((a, s) => a + s.D, 0);
        if (!sc.opatreni.includes('mz_ockovani') || jmeno === 'nic') assert.ok(S <= predS + 1e-6, 'vnímavých nepřibývá');
        assert.ok(D >= predD - 1e-9, 'úmrtí neubývá');
        assert.ok(stav.kumul.nakazeno >= predNakazeno);
        assert.ok(stav.duvera >= 0 && stav.duvera <= 100);
        const h = stav.historie[stav.historie.length - 1];
        assert.ok(h.luzka <= h.kapacita * 1.2 + 1, 'obsazená lůžka nepřerostou kapacitu víc než o výpadek');
        assert.ok(h.hlaseno <= h.nakazeno * 14 + 1 && h.hlaseno >= 0);
        predS = S; predD = D; predNakazeno = stav.kumul.nakazeno;
      }
      assert.equal(stav.kolo, POCET_KOL);
      assert.equal(stav.historie.length, POCET_KOL);
    });
  }
}

test('hra: stejný seed dá stejnou hru, jiný seed jiné načasování událostí', () => {
  const a = simulujStrategii(data, 'respiracni', 11, STRATEGIE.rozumna);
  const b = simulujStrategii(data, 'respiracni', 11, STRATEGIE.rozumna);
  assert.deepEqual(a, b);
  const plany = new Set(SEEDY.map(s => JSON.stringify(novaHra(data, 'respiracni', s).plan)));
  assert.ok(plany.size >= 3, 'plán událostí se má mezi seedy lišit');
});

test('hra: stav jde uložit jako JSON a pokračovat', () => {
  let a = novaHra(data, 'respiracni', 5);
  for (let i = 0; i < 4; i++) a = odehrajKolo(a, data, STRATEGIE.rozumna(a, data)).stav;
  let b = JSON.parse(JSON.stringify(a));
  while (!a.konec) { a = odehrajKolo(a, data, STRATEGIE.rozumna(a, data)).stav; b = odehrajKolo(b, data, STRATEGIE.rozumna(b, data)).stav; }
  assert.deepEqual(a, b);
  assert.throws(() => odehrajKolo(a, data, STRATEGIE.nic()), /skončila/);
});

test('hra: odehrajKolo nemění vstupní stav', () => {
  const a = novaHra(data, 'respiracni', 5);
  const kopie = JSON.stringify(a);
  odehrajKolo(a, data, STRATEGIE.maximalni(a, data));
  assert.equal(JSON.stringify(a), kopie);
});

/* ---------- vyvážení ---------- */

for (const sc of data.scenare) {
  test(`vyvážení ${sc.id}: tři strategie leží v doložitelných řádech`, () => {
    const meze = sc.kalibrace.meze;
    const N = sc.model.demographics.totalPopulation;
    for (const seed of SEEDY) {
      const r = srovnani(data, sc.id, seed);
      assert.ok(r.nic.umrti >= meze.nic[0] && r.nic.umrti <= meze.nic[1], `seed ${seed}: bez opatření ${Math.round(r.nic.umrti)} úmrtí`);
      assert.ok(r.rozumna.umrti >= meze.rozumna[0] && r.rozumna.umrti <= meze.rozumna[1], `seed ${seed}: rozumná hra ${Math.round(r.rozumna.umrti)} úmrtí`);
      assert.ok(r.rozumna.umrti < r.nic.umrti * 0.75, `seed ${seed}: rozumná hra má být výrazně lepší než žádná`);
      assert.ok(r.maximalni.umrti < r.nic.umrti, `seed ${seed}: maximální hra nemá být horší než žádná`);
      // Všechno zapnuté napořád není zadarmo: důvěra se zhroutí a ekonomika platí nejvíc.
      assert.ok(r.maximalni.duvera < 25, `seed ${seed}: důvěra při maximální hře ${r.maximalni.duvera}`);
      assert.ok(r.maximalni.ekonomika > r.rozumna.ekonomika && r.rozumna.ekonomika > r.nic.ekonomika);
      for (const [jmeno, x] of Object.entries(r)) {
        // Žádné statisíce mrtvých a žádné tisíce mrtvých dětí.
        assert.ok(x.umrti < N * 0.011, `${jmeno}: úmrtí pod 1,1 % populace`);
        assert.ok(x.umrtiDeti <= meze.umrtiDetiMax, `seed ${seed}, ${jmeno}: úmrtí dětí ${Math.round(x.umrtiDeti)}`);
        assert.ok(x.umrti < 300 || x.umrtiDeti < x.umrti * 0.02, `${jmeno}: děti tvoří nejvýš dvě procenta úmrtí`);
        assert.ok(x.umrtiSeniori > x.umrti * 0.6, `${jmeno}: většina úmrtí připadá na seniory`);
        assert.ok(x.umrtiNavic <= x.umrti);
        assert.ok(x.podilNakazenych <= 0.9);
      }
    }
  });
}

test('vyvážení: nadměrná úmrtí z přetížení dopadají podle věku, ne plošně', () => {
  const st = simulujStrategii(data, 'respiracni', 3, STRATEGIE.nic);
  const s = souhrnHry(st, data);
  assert.ok(s.umrtiNavic > 1000, 'bez opatření se nemocnice přetíží');
  assert.ok(s.umrtiDeti / s.umrti < 0.005);
});

test('vyvážení: známky řadí maximální hru nejlíp ve zdraví a nejhůř v důvěře', () => {
  const sc = scenarPodleId(data, 'respiracni');
  const r = srovnani(data, 'respiracni', 3);
  const max = znamky(r.maximalni, r, sc), nic = znamky(r.nic, r, sc), roz = znamky(r.rozumna, r, sc);
  assert.equal(max.zdravi, 3); assert.equal(nic.zdravi, 0); assert.equal(roz.zdravi, 3);
  assert.equal(max.duvera, 0);
  assert.ok(nic.ekonomika > max.ekonomika);
  for (const z of [max, nic, roz]) for (const v of Object.values(z)) assert.ok(v >= 0 && v <= 3);
});

/* ---------- pravidla: kdo smí co ---------- */

test('pravidla: krizové opatření vlády nejde zapnout bez nouzového stavu', () => {
  const stav = novaHra(data, 'respiracni', 1);
  const pohyb = data.opatreni.find(o => o.id === 'vl_pohyb');
  assert.deepEqual(lzeZapnout(stav, pohyb), { lze: false, duvod: 'nouzovy-stav' });
  const { stav: po, hlaseni } = odehrajKolo(stav, data, { opatreni: ['vl_pohyb', 'mz_rousky'], nouzovyStav: true, zakony: [] });
  assert.deepEqual(hlaseni.opatreni, ['mz_rousky']);
  assert.deepEqual(hlaseni.odmitnuta, [{ id: 'vl_pohyb', duvod: 'nouzovy-stav' }]);
  assert.ok(hlaseni.udalosti.some(u => u.id === 'vlada_odmitla'), 'v prvním kole vláda důvod nevidí');
  assert.equal(po.nouzovyStav, null);
});

test('pravidla: vláda vyhlásí nouzový stav, až když vidí důvod, a platí 30 dnů (dvě kola)', () => {
  let stav = novaHra(data, 'respiracni', 1);
  let vyhlaseno = 0;
  while (!stav.konec && !vyhlaseno) {
    const r = odehrajKolo(stav, data, { opatreni: [], nouzovyStav: true, zakony: [] });
    stav = r.stav;
    if (r.hlaseni.udalosti.some(u => u.id === 'vlada_vyhlasila')) vyhlaseno = stav.kolo;
  }
  assert.ok(vyhlaseno >= 3, `vyhlášeno v kole ${vyhlaseno}`);
  assert.deepEqual(stav.nouzovyStav, { odKola: vyhlaseno, doKola: vyhlaseno + 1, prodlouzeni: 0 });
  assert.equal(lzeZapnout(stav, data.opatreni.find(o => o.id === 'vl_pohyb')).lze, true);
  // Druhé kolo nouzového stavu: opatření vlády platí.
  let r = odehrajKolo(stav, data, { opatreni: ['vl_pohyb'], nouzovyStav: false, zakony: [] });
  assert.ok(r.hlaseni.opatreni.includes('vl_pohyb'));
  // Třetí kolo: bez žádosti o prodloužení nouzový stav skončí.
  r = odehrajKolo(r.stav, data, { opatreni: [], nouzovyStav: false, zakony: [] });
  assert.ok(r.hlaseni.udalosti.some(u => u.id === 'nouzovy_stav_skoncil'));
  assert.equal(r.stav.nouzovyStav, null);
});

test('pravidla: prodloužení nouzového stavu závisí na Sněmovně (důvěra, nebo nemocnice na hraně)', () => {
  const sc = scenarPodleId(data, 'respiracni');
  const zaklad = { historie: [{ obsazenost: 0.2 }] };
  assert.equal(snemovnaProdlouzi({ ...zaklad, duvera: 60 }, sc).ano, true);
  assert.deepEqual(snemovnaProdlouzi({ ...zaklad, duvera: 30 }, sc), { ano: false, duvod: 'nizka-duvera' });
  assert.deepEqual(snemovnaProdlouzi({ duvera: 30, historie: [{ obsazenost: 0.9 }] }, sc), { ano: true, duvod: 'luzka' });
});

test('pravidla: vláda rozhoduje podle lůžek, hlášených případů a úmrtí', () => {
  const sc = scenarPodleId(data, 'respiracni');
  const h = x => ({ historie: [{ obsazenost: 0, hlaseno: 0, rust: 0, umrti: 0, ...x }] });
  assert.equal(vladaVyhlasi({ historie: [] }, sc).ano, false);
  assert.equal(vladaVyhlasi(h({}), sc).ano, false);
  assert.equal(vladaVyhlasi(h({ obsazenost: 0.4 }), sc).duvod, 'luzka');
  assert.equal(vladaVyhlasi(h({ hlaseno: 60000, rust: 0.5 }), sc).duvod, 'pripady');
  assert.equal(vladaVyhlasi(h({ hlaseno: 60000, rust: -0.5 }), sc).ano, false);
  assert.equal(vladaVyhlasi(h({ umrti: 400 }), sc).duvod, 'umrti');
});

test('pravidla: zákon je účinný až dvě kola po návrhu a pak platí sám', () => {
  let stav = novaHra(data, 'respiracni', 1);
  const kom = data.opatreni.find(o => o.id === 'zk_kompenzace');
  assert.equal(lzeZapnout(stav, kom).duvod, 'zakon-nenavrzen');
  let r = odehrajKolo(stav, data, { opatreni: [], nouzovyStav: false, zakony: ['zk_kompenzace'] });
  assert.ok(r.hlaseni.udalosti.some(u => u.id === 'zakon_navrzen'));
  assert.ok(!r.hlaseni.opatreni.includes('zk_kompenzace'));
  assert.equal(lzeZapnout(r.stav, kom).duvod, 'zakon-ceka');
  r = odehrajKolo(r.stav, data, STRATEGIE.nic());
  assert.ok(!r.hlaseni.opatreni.includes('zk_kompenzace'));
  r = odehrajKolo(r.stav, data, STRATEGIE.nic());
  assert.ok(r.hlaseni.udalosti.some(u => u.id === 'zakon_schvalen'));
  assert.ok(r.hlaseni.opatreni.includes('zk_kompenzace'));
  r = odehrajKolo(r.stav, data, STRATEGIE.nic());
  assert.ok(r.hlaseni.opatreni.includes('zk_kompenzace'), 'schválený zákon platí dál bez zásahu hráče');
});

test('pravidla: krajská opatření účinkují, dokud je nákaza v jednom kraji', () => {
  const sc = scenarPodleId(data, 'respiracni');
  const p = sc.pravidla;
  assert.equal(lokalizace({ kumul: { nakazeno: 0 } }, p), 1);
  assert.equal(lokalizace({ kumul: { nakazeno: 1e7 } }, p), p.lokalizaceMin);
  const khs = sc.pravidla.rozumna.zaklad.filter(id => id.startsWith('khs_'));
  const hraj = (opatreni, kol) => { let s = novaHra(data, 'respiracni', 1); for (let i = 0; i < kol; i++) s = odehrajKolo(s, data, { opatreni, nouzovyStav: false, zakony: [] }).stav; return s; };
  const bez = hraj([], 3), s = hraj(khs, 3);
  assert.ok(s.kumul.nakazeno < bez.kumul.nakazeno * 0.7, 'na začátku krajský zásah nákazu zřetelně brzdí');
  const pozde = hraj(khs, 12), nic = hraj([], 12);
  assert.ok(pozde.kumul.umrti > nic.kumul.umrti * 0.4, 'samotný kraj celostátní vlnu nezastaví');
});

test('pravidla: celostátní opatření překryje krajské téhož druhu', () => {
  const hraj = opatreni => { let s = novaHra(data, 'respiracni', 1); for (let i = 0; i < 2; i++) s = odehrajKolo(s, data, { opatreni, nouzovyStav: false, zakony: [] }).stav; return s.kumul.nakazeno; };
  assert.equal(hraj(['mz_skoly', 'khs_skoly']), hraj(['mz_skoly']));
});

test('pravidla: soulad klesá s důvěrou a s únavou, doporučení se dodržují méně', () => {
  const p = scenarPodleId(data, 'respiracni').pravidla;
  const narizeni = { kdo: 'mz' }, doporuceni = { kdo: 'bez', dobrovolne: true };
  assert.ok(soulad(80, 1, narizeni, p) > soulad(30, 1, narizeni, p));
  assert.ok(soulad(60, 1, narizeni, p) > soulad(60, 6, narizeni, p));
  assert.ok(soulad(60, 1, narizeni, p) > soulad(60, 1, doporuceni, p));
  assert.ok(soulad(0, 12, narizeni, p) > 0 && soulad(100, 1, narizeni, p) <= 1);
});

test('pravidla: důvěru berou omezení, úmrtí a přetížení; hrozba, která je vidět, cenu omezení snižuje', () => {
  const sc = scenarPodleId(data, 'respiracni');
  const katalog = opatreniScenare(data, sc);
  const zaklad = { duvera: 60, opatreni: katalog, kolAktivni: {}, obsaz: 0, umrtiKola: 0, pretizeno: false, rust: 0.5, kompenzace: false, pravidla: sc.pravidla, protest: false };
  const tvrda = ['mz_skoly', 'mz_stravovani', 'mz_prace'];
  const klid = zmenaDuvery({ ...zaklad, aktivni: tvrda });
  const plno = zmenaDuvery({ ...zaklad, aktivni: tvrda, obsaz: 0.9 });
  assert.ok(klid.delta < plno.delta && plno.delta < 0);
  assert.ok(zmenaDuvery({ ...zaklad, aktivni: tvrda, kompenzace: true }).delta > klid.delta);
  assert.ok(zmenaDuvery({ ...zaklad, aktivni: ['bz_kampan'] }).delta > 0);
  assert.ok(zmenaDuvery({ ...zaklad, aktivni: [], umrtiKola: 3000, pretizeno: true }).delta <= -8);
  const zbytecne = zmenaDuvery({ ...zaklad, aktivni: tvrda, rust: -0.2 });
  assert.ok(zbytecne.slozky.some(s => s.id === 'zbytecne') && zbytecne.delta < klid.delta);
  assert.equal(zmenaDuvery({ ...zaklad, aktivni: [], duvera: 40 }).slozky[0].id, 'klid');
});

test('pravidla: vyčlenění lůžek a pracovní povinnost zvyšují kapacitu, výpadek ji snižuje', () => {
  const sc = scenarPodleId(data, 'respiracni');
  const stav = novaHra(data, 'respiracni', 1);
  const z = kapacitaLuzek(stav, sc, data, [], 1);
  assert.equal(z, sc.model.luzka);
  assert.ok(kapacitaLuzek(stav, sc, data, ['mz_luzka'], 1) > z * 1.3);
  const s2 = { ...stav, vypadek: { doKola: 5, podil: 0.15 } };
  assert.ok(blizko(kapacitaLuzek(s2, sc, data, [], 5), z * 0.85));
  assert.equal(kapacitaLuzek(s2, sc, data, [], 6), z);
  assert.ok(kapacitaLuzek(s2, sc, data, ['vl_pracovni'], 5) > z, 'pracovní povinnost výpadek personálu ruší');
});

test('pravidla: soud zruší přísné opatření, které platí dlouho při prázdných lůžkách', () => {
  let stav = novaHra(data, 'chripka', 1);
  let zruseno = null;
  for (let i = 0; i < 8 && !zruseno; i++) {
    const r = odehrajKolo(stav, data, { opatreni: ['mz_skoly', 'mz_akce', 'mz_rousky', 'bz_kampan'], nouzovyStav: false, zakony: [] });
    stav = r.stav;
    zruseno = r.hlaseni.udalosti.find(u => u.id === 'soud') || null;
    if (zruseno) assert.ok(!r.hlaseni.opatreni.includes(zruseno.opatreni));
  }
  assert.ok(zruseno, 'soud má zasáhnout');
  assert.equal(zruseno.opatreni, 'mz_skoly');
  assert.equal(lzeZapnout(stav, data.opatreni.find(o => o.id === 'mz_skoly')).duvod, 'soud');
});

test('pravidla: hlášené případy jsou jen část skutečných a testy mají strop', () => {
  const st = simulujStrategii(data, 'respiracni', 3, STRATEGIE.nic);
  for (const h of st.historie) assert.ok(h.hlaseno < h.nakazeno || h.nakazeno < 1);
  assert.ok(st.historie.some(h => h.nasyceneTesty > 0), 'na vrcholu vlny testy nestačí');
  const s = souhrnHry(st, data);
  assert.ok(s.hlaseno < s.nakazeno * 0.4);
});

/* ---------- data a právo ---------- */

test('data: validátor nenajde chybu a pozná rozbitá data', () => {
  assert.deepEqual(validujData(data), []);
  const spatna = JSON.parse(JSON.stringify(data));
  spatna.opatreni.find(o => o.id === 'mz_skoly').pravo.zdroje = ['neexistuje'];
  delete spatna.opatreni.find(o => o.id === 'vl_pohyb').pravo;
  spatna.scenare[0].kalibrace.zdroje = [];
  const chyby = validujData(spatna);
  assert.ok(chyby.some(c => /mz_skoly: neznámý zdroj/.test(c)));
  assert.ok(chyby.some(c => /vl_pohyb: chybí právní základ/.test(c)));
  assert.ok(chyby.some(c => /chybí kalibrace/.test(c)));
});

test('data: úrovně pravomoci sedí na zdroje (kraj § 82, ministerstvo § 80, vláda krizový zákon)', () => {
  for (const o of data.opatreni) {
    assert.ok(UROVNE.includes(o.kdo));
    const z = o.pravo?.zdroje || [];
    if (o.kdo === 'khs') assert.ok(z.some(x => x.startsWith('ovz-82')), `${o.id}: krajské opatření má odkazovat na § 82`);
    if (o.kdo === 'mz') assert.ok(z.includes('ovz-80-1g'), `${o.id}: opatření ministerstva má odkazovat na § 80 odst. 1 písm. g)`);
    if (o.kdo === 'vlada') assert.ok(z.some(x => x.startsWith('kz-')) && z.includes('uzb-6'), `${o.id}: krizové opatření má odkazovat na krizový zákon a čl. 6`);
    if (o.kdo === 'zakon') assert.ok(z.includes('ust-15'));
    if (o.kdo === 'bez') assert.equal(o.pravo, undefined, `${o.id}: doporučení nemá právní akt`);
  }
});

test('data: texty neobsahují tvrzení, která posudek označil za zavádějící', () => {
  const vse = JSON.stringify(data);
  for (const zakazane of [/premiér přebírá/i, /podpis prezidenta/i, /Ústřední epidemiologick/i, /náčelník Generálního štábu/i, /MUDr\.|Ing\.|JUDr\.|Mgr\./]) {
    assert.ok(!zakazane.test(vse), `v datech je „${zakazane}“`);
  }
  assert.match(data.upozorneni, /smyšlen/);
  for (const sc of data.scenare) assert.match(sc.upozorneni, /smyšlen|neexistuje/);
  assert.equal(data.scenare.filter(s => s.fiktivni).length, 1);
  assert.ok(data.scenare.length <= 3);
});

test('data: každý scénář má všechny události popsané a každé opatření existuje', () => {
  for (const sc of data.scenare) {
    for (const u of sc.udalosti) assert.ok(data.texty.udalosti[u.id], `chybí text události ${u.id}`);
    assert.equal(opatreniScenare(data, sc).length, sc.opatreni.length);
  }
});
