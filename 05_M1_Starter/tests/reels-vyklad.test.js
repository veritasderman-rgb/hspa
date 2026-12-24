// Videa ke kurzu (styl vyklad): scénáře v social/reels/kurz/ musí projít validací
// stylu. Hlasové stopy v repu nejsou, proto se tu validuje bez pole `voice`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, compile, frameSvg, sentences, TYPES, ICONS, SCENES, VARIANTY, SEMAFOR, pismoNa, anchorsOf } from '../social/reels/lib/vyklad-scene.js';
import { sceneSvg, icon } from '../social/reels/lib/vyklad-kresby.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'social', 'reels', 'kurz');
const scripts = fs.readdirSync(DIR).filter(f => /^kurz-.*\.json$/.test(f)).sort();
const bezHlasu = s => ({ ...s, beats: s.beats.map(({ voice, ...b }) => b) });

test('vyklad: věty se nedělí za zkratkou ani za řadovou číslovkou', () => {
  assert.deepEqual(sentences('Zaplatily 504,6 mld. Kč. K 31. březnu 1998 jich bylo deset. Platí § 21c zákona č. 592/1992 Sb. Konec.'),
    ['Zaplatily 504,6 mld. Kč.', 'K 31. březnu 1998 jich bylo deset.', 'Platí § 21c zákona č. 592/1992 Sb.', 'Konec.']);
});

test('vyklad: číslo mimo citace validátor odmítne', () => {
  const s = { slug: 'x', style: 'vyklad', format: 'landscape', source_line: 'Zdroj', facts: [{ quote: JSON.parse(fs.readFileSync(path.join(DIR, 'kurz-penize-l1-a.json'), 'utf8')).facts.find(x => x.quote.includes('13,5')).quote }],
    beats: [{ type: 'cislo', dur: 5, title: 'Sazba', value: '14,5 %', line: 'Sazba je vyšší.' }, { type: 'outro', dur: 4, punch: 'Konec.' }] };
  assert.ok(validate(s).errors.some(e => e.includes('14,5')));
  s.beats[0].value = '13,5 %';
  assert.deepEqual(validate(s).errors, []);
});

for (const f of scripts) {
  test(`vyklad: ${f} projde validací a vykreslí se`, () => {
    const s = bezHlasu(JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));
    const { errors } = validate(s);
    assert.deepEqual(errors, []);
    assert.equal(s.slug, f.replace(/\.json$/, ''));
    assert.ok(s.module && s.lesson && s.video, 'chybí module / lesson / video');
    const tl = compile(s);
    for (const b of tl.beats) assert.ok(frameSvg(tl, (b.t0 + b.t1) / 2).startsWith('<svg'));
  });
}

test('vyklad: výjimka pro starší znění platí jen pro video, které je v evidenci', () => {
  const { citace } = JSON.parse(fs.readFileSync(path.join(DIR, 'puvodni-citace.json'), 'utf8'));
  // evidence bývá i prázdná (všechna videa přetočená): pak neplatná citace nesmí projít nikomu
  const slug = citace[0]?.slug || 'kurz-penize-l1-a';
  const s = bezHlasu(JSON.parse(fs.readFileSync(path.join(DIR, `${slug}.json`), 'utf8')));
  assert.deepEqual(validate(s).errors, []);
  if (!citace.length) s.facts = [{ quote: 'Tahle věta v kurzu není.' }];
  assert.ok(validate({ ...s, slug: 'nove-video' }).errors.some(e => e.includes('citace není doslova')));
});

test('vyklad: evidence původních citací nemá zbytečné ani osiřelé záznamy', () => {
  const kurz = JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'kurz.json'), 'utf8')));
  const { citace } = JSON.parse(fs.readFileSync(path.join(DIR, 'puvodni-citace.json'), 'utf8'));
  for (const { slug, quote } of citace) {
    assert.ok(!kurz.includes(JSON.stringify(quote).slice(1, -1)), `${slug}: citace je v kurzu platná, záznam patří pryč`);
    const s = JSON.parse(fs.readFileSync(path.join(DIR, `${slug}.json`), 'utf8'));
    assert.ok(s.facts.some(f => f.quote === quote), `${slug}: scénář už citaci nepoužívá`);
  }
});

test('vyklad: hodnota, která řídí délku sloupce, musí odpovídat popisku', () => {
  const s = bezHlasu(JSON.parse(fs.readFileSync(path.join(DIR, 'kurz-penize-l3-a.json'), 'utf8')));
  const b = s.beats.find(x => x.type === 'sloupce');
  b.bars[0].value = 9999;
  assert.ok(validate(s).errors.some(e => e.includes('9999')));
});

// ───────────── nové typy: organigram, cesta, stupne, vyjev, ikony ─────────────

const FAKTA = JSON.parse(fs.readFileSync(path.join(DIR, 'kurz-primarni-pece-prevence-l2-a.json'), 'utf8')).facts;
const VETY = 'První věta. Druhá věta. Třetí věta.';
const scenar = beat => ({ slug: 'kurz-primarni-pece-prevence-l2-a', style: 'vyklad', format: 'landscape', source_line: 'Zdroj', facts: FAKTA,
  beats: [{ dur: 8, title: 'Nadpis', line: VETY, ...beat }, { type: 'outro', dur: 4, punch: 'Konec.' }] });
const chyby = beat => validate(scenar(beat)).errors;
const ORG = () => ({ type: 'organigram', nodes: [
  { id: 'mz', label: 'Ministerstvo', icon: 'urad', s: 1 },
  { id: 'khs', label: 'Hygienická stanice', sub: 'dozor', parent: 'mz', icon: 'stit', s: 2 },
  { id: 'zu', label: 'Zdravotní ústav', sub: 'laboratoře', parent: 'mz', icon: 'laborator', s: 2 },
  { id: 'pl', label: 'Praktický lékař', parent: 'khs', icon: 'lekar', hi: true, s: 3 },
], edges: [{ from: 'zu', to: 'khs', label: 'měří pro', dash: true, s: 3 }] });
const CESTA = () => ({ type: 'cesta', token: { label: 'hlášení', icon: 'obalka' }, stops: [
  { label: 'Lékař', sub: 'hlásí', icon: 'lekar', s: 1 }, { label: 'Hygiena', sub: 'nařizuje', icon: 'urad', s: 2 }, { label: 'Laboratoř', sub: 'měří', icon: 'laborator', s: 3 }] });
const STUPNE = variant => ({ type: 'stupne', variant, steps: [
  { tag: 'A', label: 'první', s: 1 }, { tag: 'B', label: 'druhý', sub: 'podrobnost', hi: true, s: 2 }, { tag: 'C', label: 'třetí', s: 3 }] });
const VYJEV = () => ({ type: 'vyjev', scene: 'ordinace', labels: [{ text: 'lékař', at: 'lekar', s: 1 }, { text: 'pacient', at: 'pacient', s: 2 }, { text: 'karta', at: [0.32, 0.5], s: 3 }] });

test('vyklad: nové typy jsou v seznamu a mají knihovny', () => {
  for (const t of ['organigram', 'cesta', 'stupne', 'vyjev']) assert.ok(TYPES.includes(t));
  assert.equal(TYPES[TYPES.length - 1], 'outro');
  assert.deepEqual(SCENES, ['ordinace', 'detska-ordinace', 'hygiena', 'laborator', 'firma', 'jidelna', 'obchod', 'domacnost', 'kongres', 'komise']);
  assert.deepEqual(ICONS, ['lekar', 'pacient', 'dite', 'urad', 'laborator', 'tovarna', 'skola', 'talir', 'lahev', 'cigareta', 'voda', 'dum', 'koruna', 'dokument', 'lupa', 'obalka', 'pilulka', 'darek', 'podium', 'vaha', 'stit']);
  assert.deepEqual(VARIANTY, ['schody', 'pyramida', 'skala']);
});

test('vyklad: platné scény nových typů projdou validací a vykreslí se', () => {
  for (const beat of [ORG(), CESTA(), STUPNE('schody'), STUPNE('pyramida'), STUPNE('skala'), VYJEV()]) {
    const s = scenar(beat);
    assert.deepEqual(validate(s).errors, [], beat.type);
    const tl = compile(s);
    for (const t of [0.1, 1, 3, 5, 7.5]) assert.ok(frameSvg(tl, t).startsWith('<svg'));
  }
});

test('vyklad: kreslení nových typů je deterministické a v čase se mění', () => {
  for (const beat of [ORG(), CESTA(), STUPNE('skala'), VYJEV()]) {
    const a = compile(scenar(beat)), b = compile(scenar(beat));
    for (const t of [0.4, 0.9, 2.5, 4.4, 7]) {
      assert.equal(frameSvg(a, t), frameSvg(b, t), `${beat.type} @ ${t}`);
      assert.equal(frameSvg(a, t), frameSvg(a, t));
    }
    assert.notEqual(frameSvg(a, 0.9), frameSvg(a, 4.4), `${beat.type}: obraz se s časem nestaví`);
    assert.ok(!/NaN|undefined|Infinity/.test(frameSvg(a, 0.9) + frameSvg(a, 4.4) + frameSvg(a, 7)), beat.type);
  }
});

test('vyklad: organigram hlídá počet uzlů, úrovně, rodiče, ikony a délku textů', () => {
  const o = ORG(); o.edges = [];
  o.nodes = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}`, label: 'Uzel', parent: i ? 'n0' : undefined }));
  assert.ok(chyby(o).some(e => e.includes('2 až 9')));
  const p = ORG(); p.nodes[1].parent = 'neni';
  assert.ok(chyby(p).some(e => e.includes('neznámého rodiče')));
  const i = ORG(); i.nodes[0].icon = 'jednorozec';
  assert.ok(chyby(i).some(e => e.includes('neznámá ikona „jednorozec“')));
  const c = ORG(); c.nodes[0].parent = 'pl';
  assert.ok(chyby(c).some(e => e.includes('kruh')));
  const l = ORG(); l.edges = []; l.nodes = ['a', 'b', 'c', 'd', 'e'].map((id, k, all) => ({ id, label: 'Uzel', parent: all[k - 1] }));
  assert.ok(chyby(l).some(e => e.includes('úrovní')));
  const w = ORG(); w.edges = []; w.nodes = [{ id: 'r', label: 'Kořen' }, ...['a', 'b', 'c', 'd', 'e', 'f'].map(id => ({ id, label: 'List', parent: 'r' }))];
  assert.ok(chyby(w).some(e => e.includes('moc široký')));
  const t = ORG(); t.nodes[3].label = 'Praktický lékař pro dospělé jako registrující poskytovatel zdravotních služeb v primární péči';
  assert.ok(chyby(t).some(e => e.includes('nevejde')));
  const e = ORG(); e.edges[0].to = 'neni';
  assert.ok(chyby(e).some(x => x.includes('neznámý uzel')));
  const d = ORG(); d.nodes[2].id = 'khs';
  assert.ok(chyby(d).some(x => x.includes('dvakrát')));
});

test('vyklad: cesta hlídá počet stanovišť, ikony, žeton a délku textů', () => {
  const m = CESTA(); m.stops = m.stops.slice(0, 2);
  assert.ok(chyby(m).some(e => e.includes('3 až 5')));
  const v = CESTA(); v.stops = [...v.stops, ...v.stops];
  assert.ok(chyby(v).some(e => e.includes('3 až 5')));
  const i = CESTA(); i.stops[1].icon = 'raketa';
  assert.ok(chyby(i).some(e => e.includes('neznámá ikona „raketa“')));
  const z = CESTA(); z.token.icon = 'raketa';
  assert.ok(chyby(z).some(e => e.includes('žeton')));
  const zl = CESTA(); zl.token.label = 'povinné hlášení infekčního onemocnění';
  assert.ok(chyby(zl).some(e => e.includes('žetonu')));
  const t = CESTA(); t.stops[0].label = 'Registrující praktický lékař pro děti a dorost v malé obci na venkově';
  assert.ok(chyby(t).some(e => e.includes('nevejde')));
});

test('vyklad: stupne hlídají počet, variantu, značky škály a délku textů', () => {
  const m = STUPNE('schody'); m.steps = m.steps.slice(0, 2);
  assert.ok(chyby(m).some(e => e.includes('3 až 5')));
  const v = STUPNE('schody'); v.steps = [...v.steps, ...v.steps];
  assert.ok(chyby(v).some(e => e.includes('3 až 5')));
  assert.ok(chyby(STUPNE('zebrik')).some(e => e.includes('neznámá variant')));
  const s = STUPNE('skala'); delete s.steps[0].tag;
  assert.ok(chyby(s).some(e => e.includes('potřebuje tag')));
  const g = STUPNE('skala'); g.steps[0].tag = 'ABCD';
  assert.ok(chyby(g).some(e => e.includes('nejvýš 3 znaky')));
  const h = STUPNE('skala'); h.steps[0].hi = true;
  assert.ok(chyby(h).some(e => e.includes('jen jeden')));
  const r = STUPNE('skala'); r.ramp = 'duha';
  assert.ok(chyby(r).some(e => e.includes('neznámá ramp')));
  for (const variant of VARIANTY) {
    const t = STUPNE(variant); t.steps[0].label = 'Velmi dlouhý popisek stupně, který se do vyhrazeného místa nemůže vejít ani na dva řádky, natož na jeden, ať je vyhrazené místo jakkoli široké, protože je prostě moc dlouhý';
    assert.ok(chyby(t).some(e => e.includes('nevejde')), variant);
  }
  const n = STUPNE('schody'); n.steps[0].sub = 'tři dlouhé řádky podrobností tři dlouhé řádky podrobností tři dlouhé řádky podrobností tři řádky';
  assert.ok(chyby(n).some(e => e.includes('nevejde') || e.includes('na výšku')));
});

test('vyklad: vyjev hlídá neznámý výjev, kotvu, počet a délku popisků', () => {
  const s = VYJEV(); s.scene = 'hospoda';
  assert.ok(chyby(s).some(e => e.includes('neznámý výjev „hospoda“')));
  const k = VYJEV(); k.labels[0].at = 'sestra';
  assert.ok(chyby(k).some(e => e.includes('nemá kotvu „sestra“')));
  const x = VYJEV(); x.labels[2].at = [1.2, 0.5];
  assert.ok(chyby(x).some(e => e.includes('0 až 1')));
  const p = VYJEV(); p.labels = Object.keys(anchorsOf('ordinace')).map(at => ({ text: 'věc', at }));
  assert.equal(p.labels.length, 6);
  assert.ok(chyby(p).some(e => e.includes('nejvýš 5')));
  const d = VYJEV(); d.labels[1].at = 'lekar';
  assert.ok(chyby(d).some(e => e.includes('už popisek má')));
  const t = VYJEV(); t.labels[0].text = 'registrující poskytovatel zdravotních služeb v oboru všeobecné praktické lékařství pro dospělé';
  assert.ok(chyby(t).some(e => e.includes('3 řádky')));
  const r = VYJEV(); r.labels = [{ text: 'registrující praktický lékař pro dospělé', at: 'lekar' }, { text: 'zdravotní karta každého pacienta', at: 'karta' }, { text: 'pracovní stůl lékaře', at: 'stul' }];
  assert.ok(chyby(r).some(e => e.includes('dohromady')));
});

test('vyklad: `s` mimo věty titulků, číslo mimo citace a neznámá ikona v kartě jsou chyby', () => {
  const o = ORG(); o.nodes[3].s = 7;
  assert.ok(chyby(o).some(e => e.includes('neodpovídá žádné větě')));
  const c = CESTA(); c.stops[2].sub = 'do 48 hodin';
  assert.ok(chyby(c).some(e => e.includes('48')));
  const v = VYJEV(); v.labels[0].text = 'lékař 1234';
  assert.ok(chyby(v).some(e => e.includes('1234')));
  const k = { type: 'karty', cards: [{ title: 'Kdo', text: 'lékař', icon: 'lekar' }, { title: 'Co', text: 'hlásí', icon: 'raketa' }] };
  assert.ok(chyby(k).some(e => e.includes('neznámá ikona „raketa“')));
  k.cards[1].icon = 'obalka';
  assert.deepEqual(chyby(k), []);
});

test('vyklad: každý výjev se dokreslí, má 4 až 6 kotev pod pruhem vodicích linek a unese popisek na každé', () => {
  for (const scene of SCENES) {
    const a = anchorsOf(scene), names = Object.keys(a);
    assert.ok(names.length >= 4 && names.length <= 6, `${scene}: ${names.length} kotev`);
    for (const [n, [x, y]] of Object.entries(a)) assert.ok(x >= 0 && x <= 1000 && y >= 175 && y <= 540, `${scene}.${n} leží mimo plátno nebo v pruhu vodicích linek`);
    const hotovo = sceneSvg(scene, 0, 0, 1), pul = sceneSvg(scene, 0, 0, 0.5);
    assert.equal(sceneSvg(scene, 0, 0, 0), '');
    assert.ok(pul.includes('stroke-dasharray') && !hotovo.includes('stroke-dasharray') && pul !== sceneSvg(scene, 0, 0, 0.8), scene);
    assert.equal(hotovo, sceneSvg(scene, 0, 0, 1));
    assert.ok(!/<text|NaN|undefined/.test(hotovo), `${scene}: výjev nemá nést text`);
    for (let i = 0; i < names.length; i += 3) {
      const s = scenar({ type: 'vyjev', scene, labels: names.slice(i, i + 3).map(at => ({ text: 'věc', at })) });
      assert.deepEqual(validate(s).errors, [], scene);
      assert.ok(frameSvg(compile(s), 6).includes('věc'));
    }
  }
});

test('vyklad: každý piktogram se vykreslí, neznámý je prázdný', () => {
  for (const n of ICONS) assert.ok(icon(n, 0, 0, 64).startsWith('<g '), n);
  assert.equal(icon('raketa', 0, 0, 64), '');
});

test('vyklad: žeton na cestě dojede od prvního stanoviště k poslednímu a scéna nehraje žádný zvuk navíc', () => {
  const tl = compile(scenar(CESTA()));
  const x = t => Number(frameSvg(tl, t).match(/<g opacity="[\d.]+" transform="translate\(([\d.]+) [\d.]+\)"><path d="M-13/)?.[1] ?? frameSvg(tl, t).match(/transform="translate\(([\d.]+) [\d.]+\)"><path d="M-13/)[1]);
  const xs = [0.6, 3.2, 4.2, 7.5].map(x);
  assert.ok(xs[0] < xs[1] || xs[1] < xs[2], 'žeton se nehýbe');
  assert.ok(xs[3] - xs[0] > 1000, 'žeton nedojel na konec');
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] >= xs[i - 1], 'žeton couvá');
  assert.ok(!/sfx\.|whoosh/.test(fs.readFileSync(path.join(ROOT, 'social', 'reels', 'lib', 'vyklad-scene.js'), 'utf8').replace(/import \{ track, sfx \}/, '')));
});

test('vyklad: ramp „semafor“ má skutečné barvy A až E, čitelná písmena a červená není nikde jinde', () => {
  const kontrast = (a, b) => { const L = h => { const [r, g, bl] = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; }; const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  assert.deepEqual(SEMAFOR, ['#038141', '#85BB2F', '#FECB02', '#EE8100', '#E63E11']);
  for (const c of SEMAFOR) assert.ok(kontrast(c, pismoNa(c)) >= 3, `písmeno na ${c} má kontrast ${kontrast(c, pismoNa(c)).toFixed(2)}`);
  const beat = { type: 'stupne', variant: 'skala', ramp: 'semafor', steps: ['A', 'B', 'C', 'D', 'E'].map((tag, i) => ({ tag, label: 'stupeň', hi: i === 3, s: i === 3 ? 2 : undefined })) };
  assert.deepEqual(validate(scenar(beat)).errors, []);
  const tl = compile(scenar(beat)), svg = frameSvg(tl, 7);
  for (const c of SEMAFOR) assert.ok(svg.includes(`fill="${c}"`), `chybí ${c}`);
  // ukazatel dojede na zvýrazněný stupeň stejně jako u ostatních ramp
  const px = (s, t) => Number(frameSvg(compile(scenar(s)), t).match(/<path d="M-24 -40[^>]*translate\(([\d.]+)/)[1]);
  assert.ok(px(beat, 7) - px(beat, 1) > 500);
  assert.equal(px(beat, 7), px({ ...beat, ramp: undefined }, 7));
  // bez `ramp: "semafor"` červená ve scéně není: výchozí škála, ostatní typy ani výjevy ji nenesou
  const cervena = /#E63E11|#B8361E/i;
  assert.ok(!cervena.test(frameSvg(compile(scenar({ ...beat, ramp: undefined })), 7)));
  assert.ok(!cervena.test(frameSvg(compile(scenar({ ...beat, ramp: 'neutral' })), 7)));
  for (const b of [ORG(), CESTA(), STUPNE('schody'), STUPNE('pyramida'), VYJEV()]) assert.ok(!cervena.test(frameSvg(compile(scenar(b)), 7)), b.type);
  for (const scene of SCENES) assert.ok(!cervena.test(sceneSvg(scene, 0, 0, 1)), scene);
  for (const n of ICONS) assert.ok(!cervena.test(icon(n, 0, 0, 64)), n);
});
