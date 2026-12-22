// Hra Trasování v městečku (kurz-trasovani.html): vyhratelnost, šíření, meze pravomocí, data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as J from '../src/kurz-trasovani-jadro.js';
import { mistoV, cestaMezi, bodNaCeste, mapaSvg, IKONY } from '../src/kurz-trasovani-mapa.js';
import { trasovaniHtml, pohledSceny, stavCloveka, kdeJe, odpovedTelefon, sklon, POZNAMKA, LEKCE, strazVolby } from '../src/kurz-trasovani.js';
import { TYPY_STAVEB } from '../src/kurz-trasovani-stavebnice.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cti = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const data = JSON.parse(cti('data/kurz-trasovani.json'));
const UROVNE = data.urovne.map(u => u.id);
const prumer = a => a.reduce((x, y) => x + y, 0) / a.length;

test('trasování: data mají správný tvar, místa stavbu a domácnosti lidi', () => {
  assert.deepEqual(J.validujTrasovani(data), []);
  assert.equal(data.obyvatele.length, 41);
  for (const m of data.mista) assert.ok(TYPY_STAVEB.includes(m.typ), `${m.id}: typ ${m.typ} nemá stavbu`);
  for (const typ of ['skola', 'skolka', 'tovarna', 'hospoda', 'obchod', 'sal', 'hriste', 'ordinace', 'hygiena', 'laborator', 'nemocnice', 'zastavka', 'bytovka', 'dum']) assert.ok(data.mista.some(m => m.typ === typ), `chybí ${typ}`);
  for (const m of data.mista.filter(x => x.typ === 'dum')) assert.ok(data.obyvatele.some(o => o.domov === m.id), `${m.id} je prázdný`);
});

test('trasování: město hry stojí na městě z modulu 9 (stejné budovy na stejných místech)', () => {
  const mesto = JSON.parse(cti('data/kurz-mesto.json'));
  const ID = { domy: 'bytovka', 'praktik': 'praktik', tovarna: 'strojirna' };
  for (const b of mesto.budovy) {
    const m = data.mista.find(x => x.id === (ID[b.id] || b.id));
    assert.ok(m, `ve hře chybí ${b.id}`);
    assert.deepEqual(m.pozice, b.pozice, b.id);
  }
});

test('trasování: vzorová hra dává v každém ověřeném případu aspoň 90 bodů, náhodná výrazně méně', () => {
  for (const u of UROVNE) {
    assert.ok(data.overene[u].length >= 40, `${u}: málo ověřených případů`);
    const vzor = [], nahodne = [], nic = [];
    for (let s = 1; s <= 12; s++) {
      const p = J.novyPripad(data, s, u);
      assert.equal(p.pokus, data.overene[u][s - 1], `${u}/${s}: uložené číslo případu nesedí, spusťte scripts/build-trasovani-pripady.mjs`);
      // přehrání tahů řešitele dá totéž, tedy řešení je dosažitelné hráčem
      const h = J.prehraj(data, { seed: s, uroven: u, tahy: p.vzor.tahy });
      assert.ok(h.konec);
      assert.equal(J.obodovat(h).celkem, p.vzor.body.celkem);
      vzor.push(p.vzor.body.celkem);
      for (let k = 0; k < 4; k++) nahodne.push(J.nahodnaHra(data, p, k).body.celkem);
      const n = J.novaHra(data, p); J.proved(data, n, { typ: 'uzavrit' }); nic.push(J.obodovat(n).celkem);
    }
    assert.ok(Math.min(...vzor) >= 90, `${u}: vzor ${vzor}`);
    assert.ok(prumer(nahodne) <= 60, `${u}: náhodná hra ${prumer(nahodne)}`);
    assert.ok(prumer(vzor) - prumer(nahodne) >= 30, u);
    assert.ok(Math.max(...nic) <= 15, `${u}: nicnedělání ${Math.max(...nic)}`);
  }
});

test('trasování: řešitel čte jen to, co vidí hráč', () => {
  const h = J.novaHra(data, J.novyPripad(data, 1, 'stredni'));
  const slepa = { vi: h.vi, den: h.den, hodiny: h.hodiny, konec: h.konec };
  for (const k of ['skryte', 'pripad']) Object.defineProperty(slepa, k, { get() { throw new Error(`řešitel sáhl na ${k}`); } });
  assert.deepEqual(J.dalsiTah(slepa), J.dalsiTah(h));
});

test('trasování: rozpočet je jeden, neplatný tah nic nestojí a hra je opakovatelná', () => {
  const p = J.novyPripad(data, 3, 'stredni'), h = J.novaHra(data, p);
  assert.equal(h.hodiny, data.urovne.find(u => u.id === 'stredni').hodiny);
  const nem = Object.keys(h.vi.lide)[0];
  J.proved(data, h, { typ: 'rozhovor', id: nem });
  assert.equal(h.hodiny, p.u.hodiny - J.CENA.rozhovor);
  const pred = h.hodiny;
  assert.ok(J.proved(data, h, { typ: 'rozhovor', id: nem }).chyba);
  assert.equal(h.hodiny, pred);
  while (h.hodiny > 0) { const t = J.dovoleneTahy(h).find(x => J.CENA[x.typ]); if (!t) break; J.proved(data, h, t); }
  assert.ok(h.hodiny >= 0);
  J.proved(data, h, { typ: 'den' });
  assert.equal(h.hodiny, p.u.hodiny, 'hodiny se nepřevádějí');
  const znovu = J.prehraj(data, { seed: 3, uroven: 'stredni', tahy: h.tahy });
  assert.deepEqual([...znovu.skryte.nakazeni.keys()], [...h.skryte.nakazeni.keys()]);
  assert.deepEqual(znovu.vi, h.vi);
});

test('trasování: karanténa jen se známým stykem, izolace jen u nemocného', () => {
  const h = J.novaHra(data, J.novyPripad(data, 1, 'lehka'));
  const nem = Object.keys(h.vi.lide)[0], cizi = data.obyvatele.find(o => !h.vi.lide[o.id]).id;
  assert.match(J.procNe(h, { typ: 'karantena', id: cizi }), /nevíte/);
  assert.match(J.procNe(h, { typ: 'karantena', id: nem }), /izolace/);
  assert.equal(J.procNe(h, { typ: 'izolace', id: nem }), null);
  J.proved(data, h, { typ: 'rozhovor', id: nem });
  const kontakt = Object.keys(h.vi.lide).find(id => !J.jeNemocny(h.vi.lide[id]) && J.duvodyKontaktu(h.vi, id).length);
  assert.ok(kontakt);
  assert.equal(J.procNe(h, { typ: 'karantena', id: kontakt }), null);
  assert.match(J.procNe(h, { typ: 'izolace', id: kontakt }), /karanténu/);
  const bez = Object.keys(h.vi.lide).find(id => !J.jeNemocny(h.vi.lide[id]) && !J.duvodyKontaktu(h.vi, id).length);
  if (bez) assert.match(J.procNe(h, { typ: 'karantena', id: bez }), /bez důvodu/);
});

test('trasování: šíření respektuje opatření a průběh nemoci', () => {
  for (const u of UROVNE) {
    const p = J.novyPripad(data, 5, u), h = J.prehraj(data, { seed: 5, uroven: u, tahy: p.vzor.tahy });
    const lide = h.skryte.nakazeni;
    for (const n of lide.values()) {
      if (!n.od) { assert.equal(n.id, p.zdroj); continue; }
      const z = lide.get(n.od), r = n.den - (z.den + z.inkubace);
      assert.ok(r >= -J.NEMOC.nakazlivaPred && r <= J.NEMOC.nakazlivaPo, `${n.od} → ${n.id} mimo nakažlivost`);
      const s = h.skryte.historie.get(n.setkani);
      assert.ok(s.lide.includes(n.id) && s.lide.includes(n.od), 'nákaza vznikla na skutečném setkání');
      for (const id of [n.id, n.od]) for (const o of h.vi.lide[id]?.historie || []) if (n.den >= o.od && n.den <= o.do && o.od > p.start) assert.equal(s.typ, 'domov', 'kdo je v karanténě, nepotká nikoho mimo domácnost');
    }
    assert.ok(lide.size < p.bezZasahu.konec);
    // zdroj má příznaky první ze všech
    const zd = lide.get(p.zdroj);
    for (const n of lide.values()) if (n.id !== p.zdroj) assert.ok(n.den + n.inkubace > zd.den + zd.inkubace);
  }
});

test('trasování: test zachytí nákazu nejdřív druhý den, zpětné okno obsahuje den nákazy', () => {
  const p = J.novyPripad(data, 2, 'tezka'), h = J.prehraj(data, { seed: 2, uroven: 'tezka', tahy: p.vzor.tahy });
  for (const [id, c] of Object.entries(h.vi.lide)) {
    const n = h.skryte.nakazeni.get(id);
    for (const t of c.testy) if (t.vysledek) assert.ok(n && t.den - n.den >= J.NEMOC.testOd);
    if (n && c.priznaky !== null) { const o = J.okna(c); assert.ok(n.den >= o.zpetOd && n.den <= o.zpetDo, id); }
  }
});

test('trasování: křivka a strom přenosů sedí s počtem nakažených', () => {
  const p = J.novyPripad(data, 4, 'stredni'), h = J.prehraj(data, { seed: 4, uroven: 'stredni', tahy: p.vzor.tahy });
  const kr = J.krivka(data, h);
  assert.equal(kr.reduce((a, d) => a + d.skutecne, 0), h.skryte.nakazeni.size);
  assert.equal(kr.reduce((a, d) => a + d.bez, 0), p.bezZasahu.konec);
  const spocti = u => 1 + u.deti.reduce((a, d) => a + spocti(d), 0);
  assert.equal(spocti(J.stromPrenosu(h)), h.skryte.nakazeni.size);
  assert.equal(Object.values(J.VAHY).reduce((a, b) => a + b, 0), 100);
});

test('trasování: rozhraní má panel i mapu, stavy se liší tvarem a skutečnost neprosákne', () => {
  const html = trasovaniHtml();
  assert.match(html, /data-platno aria-hidden="true"/);
  assert.match(html, /aria-live="polite"/);
  assert.ok(html.includes(POZNAMKA) && /smyšlení/.test(POZNAMKA));
  assert.equal(new Set(Object.values(IKONY)).size, 6);
  const h = J.novaHra(data, J.novyPripad(data, 1, 'stredni'));
  const v = pohledSceny(data, h, null);
  const znami = Object.entries(v.lide).filter(([, l]) => l.stav).map(([id]) => id);
  assert.deepEqual(znami.sort(), Object.keys(h.vi.lide).sort(), 'před rozhovorem svítí jen ohlášení');
  assert.equal(stavCloveka(h, znami[0]), 'nemocny');
  for (const o of data.obyvatele) assert.ok(data.mista.some(m => m.id === kdeJe(data, h, o)));
  assert.match(mapaSvg(data, v), /role="img"/);
  J.proved(data, h, { typ: 'rozhovor', id: znami[0] });
  const jiny = Object.keys(h.vi.lide).find(id => J.procNe(h, { typ: 'telefon', id }) === null);
  J.proved(data, h, { typ: 'telefon', id: jiny });
  assert.ok(odpovedTelefon(data, h, jiny).length > 30);
  assert.equal(sklon(1, ['den', 'dny', 'dní']), '1 den'); assert.equal(sklon(3, ['den', 'dny', 'dní']), '3 dny'); assert.equal(sklon(5, ['den', 'dny', 'dní']), '5 dní');
});

test('trasování: cesty vedou po ulicích a končí v cíli', () => {
  const a = mistoV(data, 'd1', 0, 1, false), b = mistoV(data, 'sal', 0, 3, false), c = cestaMezi(data, a, b);
  assert.ok(c.delka > Math.hypot(a[0] - b[0], a[1] - b[1]));
  assert.deepEqual(bodNaCeste(c, 1).slice(0, 2).map(x => +x.toFixed(4)), b.map(x => +x.toFixed(4)));
});

test('trasování: v datech a textech nejsou postavy z předlohy a hra nesahá ven', () => {
  const vse = ['data/kurz-trasovani.json', 'src/kurz-trasovani.js', 'src/kurz-trasovani-jadro.js', 'src/kurz-trasovani-mapa.js', 'src/kurz-trasovani-scena.js', 'src/kurz-trasovani-stavebnice.js', 'kurz-trasovani.html'].map(cti).join('\n');
  assert.doesNotMatch(vse, /simpson|springfield|skinner|homer|quimby|krabappel|burns|\bduff\b|kwik|vočk/i);
  assert.doesNotMatch(vse, /document\.cookie|https?:\/\/(?!skorezdravotnictvi|www\.w3)/);
});

test('trasování: odkazy závěru vedou na existující lekce kurzu', () => {
  const kurz = JSON.parse(cti('data/kurz.json'));
  for (const l of Object.values(LEKCE)) {
    const m = kurz.moduly.find(x => x.id === l.modul);
    assert.ok(m, `modul ${l.modul} v kurzu není`);
    assert.equal(m.lekce[l.lekce - 1]?.nadpis, l.nadpis, `${l.modul} lekce ${l.lekce}`);
  }
});

test('trasování: z kurzu na hru vedou odkazy z lekce o ohnisku a z města, kód se načítá jen na stránce hry', async () => {
  const { LABORATORE, labyLekce } = await import('../src/kurz-lab-engine.js');
  const { labHtml } = await import('../src/kurz-lab.js');
  const { mestoHtml, validujMesto } = await import('../src/kurz-mesto.js');
  const kurz = JSON.parse(cti('data/kurz.json'));
  const lab = LABORATORE['kurz-trasovani'];
  assert.equal(lab.stranka, 'kurz-trasovani.html');
  assert.ok(fs.existsSync(path.join(ROOT, lab.stranka)));
  assert.equal(kurz.moduly.find(m => m.id === lab.modul).lekce[lab.lekce - 1].nadpis, LEKCE.ohnisko.nadpis, 'blok je u lekce o ohnisku');
  assert.ok(labyLekce(lab.modul, lab.lekce).includes('kurz-trasovani'));
  assert.match(labHtml('kurz-trasovani'), /href="kurz-trasovani\.html"[^>]*rel="noopener"/);
  assert.match(labHtml('kurz-trasovani'), /Na certifikát nemá vliv/);
  // město modulu 9
  const mesto = JSON.parse(cti('data/kurz-mesto.json'));
  assert.equal(mesto.modul, 'verejne-zdravi');
  assert.equal(mesto.hra.href, 'kurz-trasovani.html');
  assert.deepEqual(validujMesto(mesto, kurz.moduly.find(m => m.id === mesto.modul), kurz.moduly), []);
  assert.match(mestoHtml(mesto), /class="kur-mesto-hra"[\s\S]*href="kurz-trasovani\.html"/);
  assert.doesNotMatch(mestoHtml({ ...mesto, hra: undefined }), /kur-mesto-hra/);
  assert.match(validujMesto({ ...mesto, hra: { nazev: 'x', popis: 'Dost dlouhý popis hry pro kontrolu.', href: 'https://example.org/x.html' } }, kurz.moduly.find(m => m.id === mesto.modul), kurz.moduly).join('\n'), /místní stránka/);
  // stránka hry je noindex a mimo sitemapu; kurz hru ani three.js staticky nenačítá
  assert.match(cti('kurz-trasovani.html'), /<meta name="robots" content="noindex/);
  const { SITEMAP_EXCLUDED, STATIC_PAGES } = await import('../scripts/generate-sitemap.js');
  assert.equal(SITEMAP_EXCLUDED['/kurz-trasovani.html']?.typ, 'noindex');
  assert.ok(!STATIC_PAGES.some(p => p.loc === '/kurz-trasovani.html'));
  for (const f of ['kurz.html', 'kurz-laborator.html', 'src/kurz.js', 'src/kurz-lab.js', 'src/kurz-lab-engine.js', 'src/kurz-laborator.js', 'src/kurz-stab-registrace.js']) {
    const s = cti(f).replace(/import\(\s*['"][^'"]+['"]\s*\)/g, '');
    assert.doesNotMatch(s, /kurz-trasovani[a-z-]*\.(js|css)|vendor\/three|kurz-mesto-scena\.js/, `${f} nesmí hru ani three.js načítat staticky`);
  }
  // hra nesahá na postup kurzu ani na certifikát
  for (const f of ['src/kurz-trasovani.js', 'src/kurz-trasovani-jadro.js', 'src/kurz-trasovani-stranka.js', 'src/kurz-stab.js', 'src/kurz-stab-jadro.js']) {
    assert.doesNotMatch(cti(f), /KLIC_POSTUP|kurz-postup|kurz-certifikat|document\.cookie|sessionStorage/, `${f} sahá na postup kurzu, certifikát nebo cookies`);
  }
});

test('trasování: dokončené načtení 3D města nepřebije novější volbu mapy', async () => {
  // Hlídač: platí jen poslední žeton.
  const v = strazVolby();
  const a = v.novy();
  assert.ok(v.plati(a));
  const b = v.novy();
  assert.ok(!v.plati(a) && v.plati(b));
  // Průběh z nálezu: 3D se načítá, hráč přepne na mapu, import doběhne až potom.
  const stav = { svet: null, rezim: 'mapa', uvolneno: 0 };
  const volba = strazVolby();
  let dokonci;
  const nactiScenu = () => new Promise((r) => { dokonci = r; });
  const do3d = async () => {
    const z = volba.novy(); stav.rezim = 'nacita';
    const m = await nactiScenu();
    if (!volba.plati(z)) return;
    const scena = await m.spustScenu();
    if (!volba.plati(z)) { scena.zrus(); return; }
    stav.svet = scena; stav.rezim = '3d';
  };
  const doMapy = () => { volba.novy(); stav.svet = 'mapa'; stav.rezim = 'mapa'; };
  const beh = do3d();
  doMapy();
  dokonci({ spustScenu: async () => ({ zrus: () => { stav.uvolneno++; } }) });
  await beh;
  assert.deepEqual(stav, { svet: 'mapa', rezim: 'mapa', uvolneno: 0 });
  // Přepnutí až během stavby města: scéna vznikla, musí se uvolnit.
  let postav;
  const beh2 = do3d();
  dokonci({ spustScenu: () => new Promise((r) => { postav = r; }) });
  await new Promise(r => setTimeout(r, 0));
  doMapy();
  postav({ zrus: () => { stav.uvolneno++; } });
  await beh2;
  assert.deepEqual(stav, { svet: 'mapa', rezim: 'mapa', uvolneno: 1 });
  // A totéž drží skutečný kód: žeton v doMapy, kontrola po importu i po stavbě, uvolnění zastaralé scény.
  const kod = cti('src/kurz-trasovani.js');
  const mapa = kod.slice(kod.indexOf('const doMapy ='), kod.indexOf('const prepinac ='));
  const tri = kod.slice(kod.indexOf('const do3d ='), kod.indexOf('const aktualizujSvet ='));
  assert.match(mapa, /volba\.novy\(\)/);
  assert.match(tri, /const zeton = volba\.novy\(\)/);
  assert.match(tri, /await nactiScenu\(\);[\s\S]*?if \(!aktualni\(\)\) return;[\s\S]*?await m\.spustScenu[\s\S]*?if \(!aktualni\(\)\) \{ scena\?\.zrus\?\.\(\); return; \}[\s\S]*?svet = scena;/);
});

test('rozhraní: slovesa se skloňují podle jména, lomené tvary v textech hry nejsou', async () => {
  const { jeZena } = await import('../src/kurz-trasovani.js');
  // Pravidlo stojí na tom, že ženská příjmení ve Vymyšlově končí na -á a mužská ne.
  const zeny = ['Alena', 'Anežka', 'Ivana', 'Klára', 'Žofie', 'Dana', 'Libuše', 'Simona', 'Eva', 'Matylda', 'Hana', 'Lenka', 'Johana', 'Růžena', 'Marie', 'Jarmila', 'Tereza', 'Jitka', 'Bára', 'Nikola', 'Renata', 'Magda'];
  for (const o of data.obyvatele) assert.equal(jeZena(o.jmeno), zeny.includes(o.jmeno.split(' ')[0]), o.jmeno);
  const zdroj = fs.readFileSync(path.join(ROOT, 'src/kurz-trasovani.js'), 'utf8');
  assert.doesNotMatch(zdroj, /[a-zěé]l\/a\b|[a-z]n\/a\b/, 'lomený tvar (nakazil/a, neodhalen/a)');
  assert.doesNotMatch(zdroj, /první dva případy/, 'počet prvních hlášení se liší podle případu a obtížnosti');
});
