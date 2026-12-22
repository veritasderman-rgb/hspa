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

/* ---------- poradci a brífinky ---------- */

import {
  novyStab, vymenyKola, brifinky, zapisRozhodnuti, doporuceni, vyhovel, kosRole, textVymeny, vsechnyVety, validujBrifinky, ZAVAZNOST,
  pohnuloSe, BEZE_ZMENY,
} from '../src/kurz-stab-brifinky.js';

const brif = nacti('../data/kurz-stab-brifinky.json');

/** Hráč, který každé kolo udělá přesně to, co mu poradci řeknou. */
function poslusna(stav, _data, karty) {
  const vyber = new Set(Object.keys(stav.aktivni).filter(id => data.opatreni.find(o => o.id === id).kdo !== 'zakon'));
  const zakony = [];
  let nouze = false;
  for (const k of karty) {
    const d = k.doporuceni;
    if (!d.opatreni) continue;
    const o = data.opatreni.find(x => x.id === d.opatreni);
    if (d.typ === 'ubrat') vyber.delete(d.opatreni);
    else if (o.kdo === 'zakon') zakony.push(o.id);
    else { vyber.add(o.id); if (o.kdo === 'vlada') nouze = true; }
  }
  return { opatreni: [...vyber], nouzovyStav: nouze, zakony };
}
const HRACI = { ...STRATEGIE, poslusna };

/** Odehraje hru i se štábem; vrací brífinky všech kol. */
function hraSeStabem(scenarId, seed, hrac) {
  let stav = novaHra(data, scenarId, seed);
  let stab = novyStab(brif, seed);
  const kola = [];
  while (!stav.konec) {
    const v = vymenyKola(stab, stav, brif);
    stab = v.stab;
    const b = brifinky(stab, stav, data, brif);
    stab = b.stab;
    const roz = hrac(stav, data, b.karty);
    kola.push({ kolo: stav.kolo + 1, karty: b.karty, vymena: v.vymena, stavPred: stav, roz });
    stab = zapisRozhodnuti(stab, b.karty, roz, stav, data);
    stav = odehrajKolo(stav, data, roz).stav;
  }
  return { stav, stab, kola };
}

test('brífinky: banka vět je úplná, bez duplicit, bez čísel a bez titulů', () => {
  assert.deepEqual(validujBrifinky(brif, data), []);
  assert.equal(brif.role.length, 5);
  for (const r of brif.role) {
    const lide = brif.osoby.filter(o => o.role === r.id);
    assert.ok(lide.length >= 2 && lide.length <= 3, `${r.id}: 2 až 3 osoby`);
    assert.deepEqual(Object.keys(ZAVAZNOST[r.id]).sort(), r.kose.slice().sort());
  }
  const vety = vsechnyVety(brif);
  assert.equal(new Set(vety.map(v => v.id)).size, vety.length, 'id vět jsou jedinečná');
  assert.ok(vety.length >= 500);
  const jmena = brif.osoby.map(o => o.jmeno);
  assert.equal(new Set(jmena).size, jmena.length);
});

for (const sc of data.scenare) {
  for (const [jmeno, hrac] of Object.entries(HRACI)) {
    test(`brífinky ${sc.id}/${jmeno}: 12 kol, žádná věta dvakrát, každý brífink odpovídá stavu`, () => {
      for (const seed of SEEDY) {
        const { kola, stab } = hraSeStabem(sc.id, seed, hrac);
        assert.equal(kola.length, POCET_KOL);
        const videno = new Map();
        for (const k of kola) {
          assert.equal(k.karty.length, 5);
          assert.deepEqual(k.karty.map(x => x.role), brif.role.map(r => r.id));
          for (const karta of k.karty) {
            assert.ok(karta.vety.length >= 1 && karta.vety.length <= 4, `seed ${seed}, kolo ${k.kolo}, ${karta.osoba}: ${karta.vety.length} vět`);
            assert.ok(karta.data.length > 10);
            for (const v of karta.vety) {
              assert.ok(!videno.has(v.text), `seed ${seed}: věta „${v.text}“ zazněla v kole ${videno.get(v.text)} i ${k.kolo}`);
              videno.set(v.text, k.kolo);
              assert.ok(v.id.startsWith(`${karta.osoba}/`), 'poradce říká jen své věty');
            }
            // Věta o stavu patří do koše, který odpovídá stavu hry.
            const kos = kosRole(karta.role, k.stavPred, sc);
            assert.equal(karta.kos, kos);
            for (const v of karta.vety.filter(x => x.druh === 'stav')) assert.ok(v.id.startsWith(`${karta.osoba}/stav/${kos}/`), `${v.id} × koš ${kos}`);
            if (k.kolo === 1) assert.equal(karta.vety[0].druh, 'uvod');
            else assert.ok(karta.vety.some(v => v.druh === 'stav' || v.druh === 'obecne' || v.druh === 'pohyb'), `kolo ${k.kolo}, ${karta.osoba}: chybí věta o stavu`);
            // Když se číslo v datovém řádku od minula pohnulo, nesmí zaznít „beze změny“ ani jiná věta, že se nic nezměnilo.
            if (pohnuloSe(karta.role, k.stavPred)) {
              for (const v of karta.vety.filter(x => x.druh === 'obecne')) {
                assert.ok(!BEZE_ZMENY.test(v.text), `seed ${seed}, kolo ${k.kolo}, ${karta.osoba}: „${v.text}“ zaznělo, i když se číslo pohnulo (${karta.data})`);
              }
              assert.ok(!karta.vety.some(v => /beze změny/i.test(v.text) && v.druh !== 'doporuceni'), `seed ${seed}, kolo ${k.kolo}, ${karta.osoba}: „beze změny“ při změně hodnoty`);
            }
            for (const v of karta.vety.filter(x => x.druh === 'pohyb')) {
              assert.ok(v.id.startsWith(`${karta.osoba}/pohyb/`));
            }
            if (karta.novy) assert.equal(karta.vety[0].druh, 'nastup');
            // Doporučení dává smysl: přidat jde jen to, co neplatí, ubrat jen to, co platí.
            const d = karta.doporuceni;
            const aktivni = Object.keys(k.stavPred.aktivni);
            if (d.typ === 'pridat') { assert.ok(sc.opatreni.includes(d.opatreni)); assert.ok(!aktivni.includes(d.opatreni), `${karta.osoba} chce přidat platné ${d.opatreni}`); }
            if (d.typ === 'ubrat') assert.ok(aktivni.includes(d.opatreni), `${karta.osoba} chce ubrat neplatné ${d.opatreni}`);
            if (d.typ === 'drzet') assert.equal(d.opatreni, null);
            const dopVeta = karta.vety.find(v => v.druh === 'doporuceni');
            if (dopVeta && d.typ === 'pridat' && !d.dalsi) assert.ok(dopVeta.id.includes(`/pridat/${d.opatreni}/`));
            if (dopVeta && d.typ !== 'pridat') assert.ok(dopVeta.id.includes(`/${d.typ}/`));
          }
        }
        // Výměny: aspoň jedna, nejvýš tři, každá role jednou, ne v prvních dvou kolech.
        const v = stab.vymeny;
        assert.ok(v.length >= 1 && v.length <= brif.pravidla.maxVymen, `seed ${seed}: ${v.length} výměn`);
        assert.equal(new Set(v.map(x => x.role)).size, v.length);
        for (const x of v) {
          assert.ok(x.kolo > brif.pravidla.bezVymenyDoKola);
          const s = brif.osoby.find(o => o.id === x.stary), n = brif.osoby.find(o => o.id === x.novy);
          assert.equal(s.role, x.role); assert.equal(n.role, x.role); assert.notEqual(s.id, n.id);
          const t = textVymeny(x, brif);
          assert.ok(t.text.includes(s.jmeno) && t.text.includes(n.jmeno) && !/\{/.test(t.text));
          const kolo = kola.find(k => k.kolo === x.kolo);
          assert.equal(kolo.karty.find(c => c.role === x.role).osoba, x.novy, 'nový poradce mluví hned v kole výměny');
        }
      }
    });
  }
}

test('brífinky: stejný seed dá stejné texty, různé seedy různé hry', () => {
  const text = seed => hraSeStabem('respiracni', seed, STRATEGIE.rozumna).kola.map(k => k.karty.map(c => c.vety.map(v => v.text).join(' ')).join('|')).join('\n');
  assert.equal(text(5), text(5));
  const hry = SEEDY.map(text);
  assert.equal(new Set(hry).size, SEEDY.length, 'žádné dvě hry nemají stejný text');
  const prvni = new Set(SEEDY.map(s => Object.values(novyStab(brif, s).sestava).join(',')));
  assert.ok(prvni.size >= 4, 'úvodní sestava štábu se mezi hrami mění');
  // Ani první kolo, kdy je stav hry vždy stejný, nezní pokaždé stejně.
  assert.ok(new Set(hry.map(h => h.split('\n')[0])).size >= 4);
});

test('brífinky: poradci si odporují a hráč nemůže vyhovět všem', () => {
  let spory = 0;
  for (const seed of SEEDY) {
    for (const k of hraSeStabem('respiracni', seed, STRATEGIE.rozumna).kola) {
      const typy = new Set(k.karty.map(c => c.doporuceni.typ));
      if (typy.has('pridat') && typy.has('ubrat')) spory++;
    }
  }
  assert.ok(spory >= SEEDY.length, `kol, kde jeden chce přidat a druhý ubrat: ${spory}`);
});

test('brífinky: nevyslyšená rada vede k rezignaci, propad důvěry k odvolání', () => {
  const duvody = new Set();
  for (const seed of SEEDY) for (const hrac of Object.values(HRACI)) for (const v of hraSeStabem('respiracni', seed, hrac).stab.vymeny) duvody.add(v.duvod);
  for (const d of ['rezignace', 'odvolani_duvera', 'odvolani_nemocnice', 'rotace']) assert.ok(duvody.has(d), `ve vzorových hrách chybí výměna z důvodu ${d}`);
  for (const d of duvody) assert.ok(brif.vymeny[d]);
});

test('brífinky: vyhovět radě znamená zapnout, vypnout, navrhnout zákon nebo nouzový stav', () => {
  assert.equal(vyhovel({ typ: 'drzet', opatreni: null }, { opatreni: [] }, data), null);
  assert.equal(vyhovel({ typ: 'pridat', opatreni: 'mz_rousky' }, { opatreni: ['mz_rousky'] }, data), true);
  assert.equal(vyhovel({ typ: 'pridat', opatreni: 'mz_rousky' }, { opatreni: [] }, data), false);
  assert.equal(vyhovel({ typ: 'ubrat', opatreni: 'mz_rousky' }, { opatreni: [] }, data), true);
  assert.equal(vyhovel({ typ: 'pridat', opatreni: 'zk_kompenzace' }, { opatreni: [], zakony: ['zk_kompenzace'] }, data), true);
  assert.equal(vyhovel({ typ: 'pridat', opatreni: 'vl_vojaci' }, { opatreni: [], nouzovyStav: true }, data), true);
  assert.equal(vyhovel({ typ: 'pridat', opatreni: 'vl_vojaci' }, { opatreni: [], nouzovyStav: false }, data), false);
});

test('brífinky: doporučení je čistá funkce stavu a brifinky nemění vstup', () => {
  const stav = novaHra(data, 'respiracni', 3);
  const stab = novyStab(brif, 3);
  const kopie = JSON.stringify(stab);
  const a = brifinky(stab, stav, data, brif), b = brifinky(stab, stav, data, brif);
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(stab), kopie);
  for (const o of brif.osoby) assert.deepEqual(doporuceni(o, stav, data), doporuceni(o, stav, data));
});

test('brífinky: věta „beze změny“ nezazní v kole, kdy se číslo poradce pohnulo', () => {
  // Banka: každý poradce má věty pro pohyb uvnitř pásma a seznam obecných vět, které o změně nic netvrdí.
  for (const o of brif.osoby) {
    assert.ok(o.vety.pohyb.length >= 8, `${o.id}: věty pro pohyb`);
    assert.ok(o.vety.obecne_vzdy.length >= 1);
    o.vety.obecne.forEach((t, i) => assert.equal(BEZE_ZMENY.test(t), !o.vety.obecne_vzdy.includes(i), `${o.id}/obecne/${i}: „${t}“ musí být buď věta beze změny, nebo v obecne_vzdy`));
    for (const t of o.vety.pohyb) assert.ok(!/beze změny/i.test(t), `${o.id}: věta o pohybu říká beze změny`);
  }
  // Nové věty nejsou namluvené: přehrávač je podle manifestu nenajde, a tedy nepustí cizí nahrávku.
  const hlas = nacti('../data/kurz-stab-hlas.json');
  assert.ok(!Object.keys(hlas.vety).some(id => id.includes('/pohyb/')), 'věty o pohybu nemají zvuk, dokud je vydavatel nenechá namluvit');
  assert.equal(brif.hlas.zaklad, null);
  // pohnuloSe měří to, co hráč vidí v datovém řádku.
  const zaklad = { historie: [{ rust: 0, zmenaDuvery: 0, obsazenost: 0.3, luzka: 100, cenaEkonomika: 0.5, trasovaniStiha: 1, nasyceneTesty: 0 }, { rust: 0.004, zmenaDuvery: 0.04, obsazenost: 0.3, luzka: 100, cenaEkonomika: 0.5, trasovaniStiha: 1, nasyceneTesty: 0 }] };
  for (const r of brif.role) assert.equal(pohnuloSe(r.id, zaklad), false, `${r.id}: nic se nepohnulo`);
  const pohyb = { historie: [zaklad.historie[0], { rust: -0.12, zmenaDuvery: -9.3, obsazenost: 0.34, luzka: 113, cenaEkonomika: 0.62, trasovaniStiha: 0.91, nasyceneTesty: 2 }] };
  for (const r of brif.role) assert.equal(pohnuloSe(r.id, pohyb), true, `${r.id}: číslo se pohnulo`);
  assert.equal(pohnuloSe('komunikace', { historie: [] }), false);
  // Hra: po vyčerpání koše a pohybu čísla přijde věta o pohybu, ne obecná věta beze změny.
  let pohybu = 0, bezeZmeny = 0;
  for (const sc of data.scenare) for (const [, hrac] of Object.entries(HRACI)) for (const seed of SEEDY) {
    const { kola } = hraSeStabem(sc.id, seed, hrac);
    for (const k of kola) for (const karta of k.karty) {
      const hnulo = pohnuloSe(karta.role, k.stavPred);
      for (const v of karta.vety) {
        if (v.druh === 'pohyb') { pohybu++; assert.ok(hnulo, `${v.id}: věta o pohybu zazněla, i když se číslo nepohnulo`); }
        if (v.druh === 'obecne' && BEZE_ZMENY.test(v.text)) { bezeZmeny++; assert.ok(!hnulo, `seed ${seed}, kolo ${k.kolo}: „${v.text}“ při pohybu čísla (${karta.data})`); }
      }
    }
  }
  assert.ok(pohybu > 0, 'věty o pohybu se ve hře opravdu používají');
});

test('brífinky: manifest zvuku odkazuje jen na existující věty a zvuk je ve výchozím stavu vypnutý', () => {
  const hlas = nacti('../data/kurz-stab-hlas.json');
  const texty = new Map(vsechnyVety(brif).map(v => [v.id, v.text]));
  const ids = new Set(texty.keys());
  for (const [id, z] of Object.entries(hlas.vety)) {
    assert.ok(ids.has(id), `manifest zná neexistující větu ${id}`);
    // Nahrávka říká přesně ten text, který hra ukazuje. Po přepsání věty v bance
    // se její záznam přesune do `vyrazeno` (a věta se namluví znovu), jinak by zněl starý text.
    assert.equal(z.text, texty.get(id), `${id}: text věty se liší od namluveného, přesuňte záznam do vyrazeno`);
    assert.match(z.soubor, /^[a-z0-9_-]+\.mp3$/);
    assert.ok(z.delka > 0.5 && z.delka < 12);
  }
  for (const [id, z] of Object.entries(hlas.vyrazeno || {})) {
    assert.ok(!hlas.vety[id], `${id}: vyřazená věta nesmí zůstat mezi přehrávanými`);
    assert.ok(ids.has(id) && z.namluveno && z.namluveno !== texty.get(id) && z.duvod, `${id}: vyřazení má říct, co bylo namluveno a proč neplatí`);
  }
  assert.equal(brif.hlas.zaklad, null, 'zvuk zůstává vypnutý, dokud nahrávky neposlechne vydavatel');
  for (const o of brif.osoby) assert.ok(brif.hlas.hlasy[o.id]?.voice_id, `${o.id}: chybí zvolený hlas`);
  assert.equal(new Set(Object.values(brif.hlas.hlasy).map(h => h.voice_id)).size, brif.osoby.length, 'každý poradce má jiný hlas');
  assert.ok(!Object.values(brif.hlas.hlasy).some(h => h.voice_id === '3HGyMAGE3hJLkGVcCeFP'), 'hlas vydavatele se nepoužívá');
});

test('Krizový štáb je zapsaný mezi laboratořemi kurzu a kód se načítá až po kliknutí', async () => {
  const fs2 = await import('node:fs');
  const { LABORATORE, labyLekce, validujLaboratore } = await import('../src/kurz-lab-engine.js');
  const { STAB } = await import('../src/kurz-stab-registrace.js');
  const kurz = nacti('../data/kurz.json');
  const cti = f => fs2.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const lab = LABORATORE[STAB.id];
  assert.ok(lab && lab.vlastniData, 'hra je v seznamu LABORATORE');
  const modul = kurz.moduly.find(m => m.id === lab.modul);
  assert.ok(modul && modul.lekce[lab.lekce - 1], 'hra patří k existující lekci');
  assert.ok(labyLekce(lab.modul, lab.lekce).includes(STAB.id));
  const data = nacti('../data/kurz-laboratore.json');
  assert.deepEqual(data.laboratore[STAB.id], {}, 'v datech laboratoří má hra jen prázdný záznam');
  assert.deepEqual(validujLaboratore(data), []);
  assert.match(validujLaboratore({ laboratore: { ...data.laboratore, [STAB.id]: { nazev: 'x' } } }).join('\n'), /prázdný záznam/);
  // Registrace nic staticky neimportuje a hru nenačítá úvodní stránka kurzu ani blok lekce před kliknutím.
  assert.ok(!/^\s*import\s/m.test(cti('src/kurz-stab-registrace.js')), 'registrace bez statických importů');
  for (const f of ['src/kurz.js', 'src/kurz-lab.js', 'src/kurz-lab-engine.js', 'src/kurz-laborator.js', 'kurz.html', 'kurz-laborator.html']) {
    const s = cti(f);
    assert.ok(!/from\s+['"]\.\/kurz-stab(-jadro|-brifinky)?\.js['"]/.test(s) && !/kurz-stab(-jadro|-brifinky)?\.(js|css)["']/.test(s.replace(/import\(['"][^'"]+['"]\)/g, '')), `${f} nesmí hru načítat staticky`);
  }
  assert.ok(!fs2.existsSync(new URL('../kurz-stab.html', import.meta.url)), 'samostatná stránka hry už není, vstup je kurz-laborator.html?lab=krizovy-stab');
});
