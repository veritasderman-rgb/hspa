// Samostatný web pohotovostí (scripts/build-pohotovosti-site.js → dist-pohotovosti/).
// Hlídá: odlehčený shell bez navigace/newsletteru, absolutní odkazy zpět na HSPA,
// canonical na vlastní doméně, service worker s cestami samostatného webu,
// sitemap + manifest, a že shell modul pokrývá vše, co si stránky berou z page-shared.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { build, loadConfig, rewriteLinks } from '../scripts/build-pohotovosti-site.js';
import { buildModel, hoursSummary, rangesText, mestoZObce, mestoZOkresu, slozPopis, TYPY, RESERVED } from '../scripts/pohotovosti-seo.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'poh-site-'));
const cfg = loadConfig();
const summary = build({ out: OUT, quiet: true });
const read = (rel) => fs.readFileSync(path.join(OUT, rel), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.resolve(ROOT, 'data/pohotovosti-okresy.json'), 'utf8'));
const json = (f) => JSON.parse(fs.readFileSync(path.resolve(ROOT, 'data', f), 'utf8'));
const pohData = json('pohotovosti.json');
const seo = json('pohotovosti-seo.json');
const model = buildModel(pohData, json('obce-gps.json'), seo, json('cz-regions.geojson'));
const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Názvy importované z './page-shared.js' v daném modulu. */
function pageSharedImports(file) {
  const src = fs.readFileSync(path.resolve(ROOT, 'src', file), 'utf8');
  const m = /import\s*\{([^}]*)\}\s*from\s*'\.\/page-shared\.js'/.exec(src);
  return m ? m[1].split(',').map(s => s.trim().split(/\s+as\s+/)[0]).filter(Boolean) : [];
}

test('site · konfigurace nese doménu, název a odkaz zpět na provozovatele', () => {
  assert.match(cfg.host, /^[a-z0-9.-]+\.[a-z]+$/);
  assert.equal(cfg.url, `https://${cfg.host}`);
  assert.ok(cfg.name && cfg.short_name && cfg.tagline);
  assert.match(cfg.operator.url, /^https:\/\/www\.skorezdravotnictvi\.cz/);
  assert.ok(cfg.hspa_links.length >= 1 && cfg.hspa_links.every(l => /^https:\/\//.test(l.href)));
});

test('site · build vyrobí index, stránky měst a typů a servisní soubory', () => {
  assert.deepEqual(summary.okresMissing, [], 'každý okres hlavního webu má město nebo přesměrování');
  for (const f of ['index.html', '404.html', 'sw-pohotovosti.js', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml', 'vercel.json',
    'src/pohotovosti.js', 'src/pohotovosti-engine.js', 'src/pohotovost-okres.js', 'src/page-shared.js', 'src/analytics.js', 'src/styles.min.css', 'src/pohotovosti-seo.css',
    'data/pohotovosti.json', 'data/pohotovosti-okresy.json', 'data/obce-gps.json', 'assets/vendor/echarts.min.js', 'assets/brand/favicon.svg',
    'mesta.html', 'poplatek.html', 'nez-vyrazite.html', ...TYPY.filter(t => t.hub).map(t => `${t.hub}.html`)]) {
    assert.ok(fs.existsSync(path.join(OUT, f)), `chybí ${f}`);
  }
  for (const p of summary.pages) assert.ok(fs.existsSync(path.join(OUT, `${p.slice(1)}.html`)), `chybí ${p}`);
  assert.ok(summary.mesta >= 100 && summary.typy >= 100);
});

test('site · index: odlehčený shell, canonical na vlastní doméně, žádná navigace dashboardu ani newsletter', () => {
  const html = read('index.html');
  assert.ok(html.includes(`<link rel="canonical" href="${cfg.url}/">`));
  assert.ok(html.includes('window.POH_SITE={"standalone":true'));
  assert.match(html, /<main id="content">/);
  assert.match(html, /id="toolSiblings"/);
  assert.match(html, /href="tel:155"/);
  assert.match(html, /application\/ld\+json/, 'FAQ JSON-LD musí zůstat');
  for (const forbidden of ['id="moduleNav"', 'masthead-strip', 'newsletter', 'href="index.html"', 'href="pohotovosti.html', 'src="src/', 'href="src/']) {
    assert.ok(!html.includes(forbidden), `index.html nesmí obsahovat ${forbidden}`);
  }
  assert.ok(html.includes(`href="${cfg.operator.url}`), 'odkaz zpět na HSPA Monitor');
});

test('site · stránka města: canonical, nadpis = dotaz, pracoviště z dat, JSON-LD, žádný relativní odkaz', () => {
  const html = read('klatovy.html');
  assert.ok(html.includes(`<link rel="canonical" href="${cfg.url}/klatovy">`));
  assert.match(html, /<title>Pohotovost Klatovy – /);
  assert.match(html, /<h1[^>]*>Pohotovost Klatovy<\/h1>/);
  assert.equal((html.match(/<h1/g) || []).length, 1);
  assert.match(html, /href="\/"/, 'odkaz na celostátní vyhledávání vede na /');
  assert.match(html, /href="tel:155"/);
  assert.match(html, /<script type="module" src="\/src\/pohotovost-okres\.js">/);
  const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
  const types = ld['@graph'].map(g => g['@type']);
  assert.deepEqual(types, ['BreadcrumbList', 'ItemList', 'FAQPage']);
  const klatovy = pohData.places.filter(p => mestoZObce(p.obec) === 'Klatovy');
  assert.equal(ld['@graph'][1].itemListElement.length, klatovy.length);
  assert.equal((html.match(/class="pokr-place"/g) || []).length, klatovy.length);
  for (const p of klatovy) if (p.phone) assert.ok(html.includes(`href="tel:${p.phone}"`), `telefon ${p.name}`);
  const rel = [...html.matchAll(/href="([a-z0-9-]+\.html[^"]*)"/g)].map(m => m[1]);
  assert.deepEqual(rel, [], `relativní odkazy: ${rel.join(', ')}`);
});

test('site · každá stránka: jeden h1, unikátní title a description, canonical, 155, vnitřní odkazy vedou na existující stránky', () => {
  const titles = new Map(); const descs = new Map();
  const known = new Set(['/', ...summary.pages]);
  for (const p of summary.pages) {
    const html = read(`${p.slice(1)}.html`);
    assert.equal((html.match(/<h1/g) || []).length, 1, `${p}: právě jeden h1`);
    const title = /<title>([^<]*)<\/title>/.exec(html)[1];
    const desc = /<meta name="description" content="([^"]*)"/.exec(html)[1];
    assert.ok(title.length >= 20 && title.length <= 75, `${p}: délka titulku ${title.length}`);
    assert.ok(desc.length >= 50 && desc.length <= 165, `${p}: délka popisku ${desc.length}`);
    assert.ok(!titles.has(title), `${p}: titulek se opakuje (${titles.get(title)})`); titles.set(title, p);
    assert.ok(!descs.has(desc), `${p}: popisek se opakuje (${descs.get(desc)})`); descs.set(desc, p);
    assert.ok(html.includes(`<link rel="canonical" href="${cfg.url}${p}">`), `${p}: canonical`);
    assert.ok(html.includes('href="tel:155"'), `${p}: 155`);
    for (const m of html.matchAll(/href="(\/[a-z0-9-]*)(?:[?#][^"]*)?"/g)) {
      assert.ok(known.has(m[1]), `${p}: odkaz ${m[1]} nikam nevede`);
    }
    for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
  }
});

test('site · stránka typu vzniká jen tam, kde ve městě takové pracoviště je', () => {
  for (const m of model.mesta) {
    for (const t of TYPY.filter(x => x.slug)) {
      const ma = pohData.places.some(p => t.cats.includes(p.category) && mestoZObce(p.obec) === m.name);
      assert.equal(summary.pages.includes(`/${t.slug}-${m.slug}`), ma, `${t.slug}-${m.slug}`);
    }
  }
  const zub = read('zubni-pohotovost-brno.html');
  assert.match(zub, /<h1[^>]*>Zubní pohotovost Brno<\/h1>/);
  assert.ok(!/LPS - dospělí/.test(text(zub).split('Časté otázky')[0].split('Kam s tím')[0]), 'stránka zubní pohotovosti nevypisuje pohotovost pro dospělé');
});

test('site · město bez pracoviště to říká a ukazuje nejbližší se vzdáleností; nic neslibuje v titulku', () => {
  const m = model.mesta.find(x => !x.places.length && x.demand);
  assert.ok(m, 'v seznamu poptávaných měst je aspoň jedno bez pracoviště');
  const html = read(`${m.slug}.html`);
  assert.match(html, /<title>Pohotovost [^<]* – nejbližší pohotovost/);
  assert.match(text(html), /stálé pracoviště pohotovostní služby v přehledu zdravotní pojišťovny a kraje není/);
  assert.match(text(html), /\d+ km vzdušnou čarou/);
  assert.ok(!html.includes('class="pokr-place"'));
  assert.ok(!/"ItemList"/.test(html), 'bez pracoviště žádný ItemList ve strukturovaných datech');
});

test('site · model měst: městské části a okresy se skládají do jména, které lidé hledají', () => {
  assert.equal(mestoZObce('Praha 4'), 'Praha');
  assert.equal(mestoZObce('Příbram 1'), 'Příbram');
  assert.equal(mestoZObce('Karviná - Ráj'), 'Karviná');
  assert.equal(mestoZObce('Ostrava-Poruba'), 'Ostrava');
  assert.equal(mestoZObce('Moravská Ostrava a Přívoz'), 'Ostrava');
  assert.equal(mestoZObce('Plzeň-město'), 'Plzeň');
  assert.equal(mestoZObce('Frýdek-Místek'), 'Frýdek-Místek');
  assert.equal(mestoZObce('Ústí nad Labem'), 'Ústí nad Labem');
  assert.equal(mestoZOkresu('Hlavní město Praha'), 'Praha');
  assert.equal(mestoZOkresu('Brno-venkov'), 'Brno');
  assert.equal(mestoZOkresu('Frýdek-Místek'), 'Frýdek-Místek');
  const vMestech = model.mesta.reduce((n, m) => n + m.places.length, 0);
  assert.equal(vMestech, pohData.places.filter(p => p.obec).length, 'každé pracoviště patří právě jednomu městu');
  for (const m of model.mesta) assert.ok(!RESERVED.has(m.slug) && m.lat != null && m.kraj, `${m.name}: slug, poloha, kraj`);
  for (const t of seo.demand_towns.items) assert.ok(model.bySlug.has(model.mesta.find(m => m.name === t.name)?.slug), `poptávané město ${t.name} má stránku`);
});

test('site · hodiny slovy a skládání popisku', () => {
  const w = (o) => ({ week: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [], holiday: [], ...o } });
  const d = [['17:00', '22:00']], v = [['08:00', '20:00']], n = [['00:00', '24:00']];
  assert.equal(rangesText([['00:00', '07:00'], ['18:00', '24:00']]), '0:00–7:00 a 18:00–24:00');
  assert.equal(rangesText([]), null);
  assert.equal(hoursSummary(w({ mon: d, tue: d, wed: d, thu: d, fri: d, sat: v, sun: v, holiday: v })), 'po–pá 17:00–22:00, so–ne a svátky 8:00–20:00');
  assert.equal(hoursSummary(w({ sat: v, sun: v })), 'so–ne 8:00–20:00');
  assert.equal(hoursSummary(w({ sat: v, holiday: d })), 'so 8:00–20:00, svátky 17:00–22:00');
  assert.equal(hoursSummary(w({ mon: n, tue: n, wed: n, thu: n, fri: n, sat: n, sun: n, holiday: n })), 'nepřetržitě, každý den včetně svátků');
  assert.equal(hoursSummary(null), null);
  assert.equal(slozPopis(['a'.repeat(100), 'b'.repeat(100), 'c'.repeat(20)]), `${'a'.repeat(100)} ${'c'.repeat(20)}`);
});

test('site · statické stránky nenesou data střídavých služeb ani radu podle příznaků', () => {
  const rotDates = new Set(pohData.rotations.flatMap(r => r.dates));
  for (const p of summary.pages) {
    const t = text(read(`${p.slice(1)}.html`));
    for (const d of rotDates) assert.ok(!t.includes(d), `${p}: datum střídavé služby ${d}`);
    assert.ok(!/horečk|teplot[aěu] nad|paracetamol|ibuprofen/i.test(t), `${p}: text vypadá jako rada podle příznaků`);
  }
});

test('site · úvodní stránka má seznam měst a typů ve statickém HTML', () => {
  const html = read('index.html');
  assert.match(html, /<title>Pohotovost: /);
  const links = /<ul class="poh-okres-links" id="pohOkresLinks">([\s\S]*?)<\/ul>/.exec(html)[1];
  assert.equal((links.match(/<li>/g) || []).length, model.mesta.filter(m => m.places.length).length);
  for (const t of TYPY.filter(x => x.hub)) assert.ok(html.includes(`href="/${t.hub}"`));
  assert.match(fs.readFileSync(path.resolve(ROOT, 'src/pohotovosti.js'), 'utf8'), /POH_SITE\?\.standalone === true\) return;/, 'JS na samostatném webu seznam nepřepisuje');
});

test('site · rewriteLinks: pohotovosti → /, okres → /<slug>, HSPA stránky absolutně, assets od kořene', () => {
  const out = rewriteLinks('<a href="pohotovosti.html#pohRozH">a</a><a href="pohotovost-klatovy.html">b</a><a href="index.html">c</a><a href="indicator.html?id=dojezd_zzs">d</a><img src="assets/x.png"><link href="src/styles.min.css">', cfg);
  assert.equal(out, `<a href="/#pohRozH">a</a><a href="/klatovy">b</a><a href="${cfg.operator.url}/">c</a><a href="${cfg.operator.url}/indicator?id=dojezd_zzs">d</a><img src="/assets/x.png"><link href="/src/styles.min.css">`);
});

test('site · shell modul exportuje vše, co si stránky berou z page-shared.js', async () => {
  const shell = await import('../src/pohotovosti-shell.js');
  for (const file of ['pohotovosti.js', 'pohotovost-okres.js']) {
    for (const name of pageSharedImports(file)) {
      assert.equal(typeof shell[name], 'function', `${file} importuje ${name}, shell ho nemá`);
    }
  }
  assert.equal(read('src/page-shared.js'), fs.readFileSync(path.resolve(ROOT, 'src/pohotovosti-shell.js'), 'utf8'));
});

test('site · service worker: cesty samostatného webu, precache existuje, články mimo', () => {
  const code = read('sw-pohotovosti.js');
  const ctx = { self: { addEventListener() {}, location: { origin: cfg.url } }, caches: {}, fetch() {}, Response: class {}, Headers: class {}, URL };
  vm.createContext(ctx);
  vm.runInContext(`${code}\n;this.__PRECACHE = PRECACHE; this.__ALLOW = ALLOW; this.__VERSION = VERSION;`, ctx);
  const allowed = (p) => ctx.__ALLOW.some(re => re.test(p));
  for (const p of ['/', '/klatovy', '/klatovy.html', '/data/pohotovosti.json', '/data/pohotovosti-akutni.json', '/data/obce-gps.json', '/src/pohotovosti.js', '/assets/vendor/echarts.min.js']) {
    assert.ok(allowed(p), `SW má obsluhovat ${p}`);
  }
  for (const p of ['/data/articles.json', '/data/indicators.json', '/clanek/x', '/api/subscribe']) {
    assert.ok(!allowed(p), `SW nemá obsluhovat ${p}`);
  }
  for (const p of ctx.__PRECACHE) {
    const rel = p === '/' ? 'index.html' : p.replace(/^\//, '');
    assert.ok(fs.existsSync(path.join(OUT, rel)), `precache ${p} musí ve výstupu existovat`);
  }
  assert.match(ctx.__VERSION, /^standalone-\d{4}-\d{2}-\d{2}$/);
  assert.ok(!code.includes("'/pohotovosti'"), 'fallback navigace musí vést na /');
});

test('site · sitemap, robots, manifest a vercel.json jsou konzistentní s doménou', () => {
  const sm = read('sitemap.xml');
  assert.equal((sm.match(/<url>/g) || []).length, 1 + summary.pages.length);
  assert.ok(sm.includes(`<loc>${cfg.url}/</loc>`) && sm.includes(`<loc>${cfg.url}/klatovy</loc>`) && sm.includes(`<loc>${cfg.url}/zubni-pohotovost-brno</loc>`));
  assert.ok(read('robots.txt').includes(`Sitemap: ${cfg.url}/sitemap.xml`));
  const wm = JSON.parse(read('manifest.webmanifest'));
  assert.equal(wm.name, cfg.name); assert.equal(wm.scope, '/'); assert.equal(wm.start_url, '/');
  const vercel = JSON.parse(read('vercel.json'));
  assert.equal(vercel.cleanUrls, true);
  const all = vercel.headers.find(h => h.source === '/(.*)');
  assert.ok(all.headers.some(h => h.key === 'Permissions-Policy' && /geolocation=\(self\)/.test(h.value)), 'geolokace musí být povolená');
  assert.ok(all.headers.some(h => h.key === 'Content-Security-Policy'));
  assert.ok(vercel.headers.some(h => h.source === '/sw-pohotovosti.js'));
  assert.match(read('404.html'), /noindex/);
  // Staré adresy: okres, který se nejmenuje jako město, a cesty z hlavního webu.
  const red = (src) => vercel.redirects.find(r => r.source === src)?.destination;
  assert.equal(red('/pohotovosti'), '/');
  assert.equal(red('/brno-mesto'), '/brno');
  assert.equal(red('/pohotovost-plzen-mesto'), '/plzen');
  assert.equal(red('/pohotovost-:slug'), '/:slug');
  for (const o of manifest.okresy) assert.ok(fs.existsSync(path.join(OUT, `${o.slug}.html`)) || red(`/${o.slug}`), `okres ${o.slug} má kam dojít`);
});

test('site · kořenový vercel.json nese pravidla distu pro hostitele pohotovost.app', () => {
  // Vercel čte vercel.json z Root Directory projektu (05_M1_Starter), ne z výstupního
  // adresáře. Vygenerovaný dist-pohotovosti/vercel.json se proto na pohotovost.app
  // neuplatní: jeho přesměrování a hlavičky musí být v kořenovém vercel.json
  // s podmínkou na hostitele, jinak tam platí hlavičky HSPA (geolocation=()).
  const dist = JSON.parse(read('vercel.json'));
  const root = JSON.parse(fs.readFileSync(path.resolve(ROOT, 'vercel.json'), 'utf8'));
  // Stará doména HSPA má vlastní podmínku na hostitele a hlídá ji canonical-jednoznacny.test.js.
  root.redirects = root.redirects.filter(r => !r.has?.some(c => c.type === 'host' && c.value.includes('hspa-cesko')));
  const hostValues = new Set([...root.redirects, ...root.headers]
    .flatMap(r => [...(r.has ?? []), ...(r.missing ?? [])]).filter(c => c.type === 'host').map(c => c.value));
  assert.equal(hostValues.size, 1, 'jedna sdílená podmínka na hostitele');
  const [HOST] = hostValues;
  const re = new RegExp(`^${HOST}$`);
  for (const h of ['pohotovost.app', 'pohotovost-app.vercel.app', 'pohotovost-app-git-main-veritasderman-3065s-projects.vercel.app']) {
    assert.ok(re.test(h), `podmínka musí chytit ${h}`);
  }
  for (const h of ['skorezdravotnictvi.cz', 'www.skorezdravotnictvi.cz', 'hspa-cesko.cz', 'hspa-seven.vercel.app', 'www.pohotovost.app.evil.cz']) {
    assert.ok(!re.test(h), `podmínka nesmí chytit ${h}`);
  }
  const onHost = (r) => (r.has ?? []).some(c => c.type === 'host' && c.value === HOST);
  const offHost = (r) => (r.missing ?? []).some(c => c.type === 'host' && c.value === HOST);
  const strip = ({ has, missing, ...rest }) => rest;
  assert.deepEqual(root.redirects.filter(onHost).map(strip), dist.redirects.map(strip), 'přesměrování distu');
  assert.deepEqual(root.headers.filter(onHost).map(strip), dist.headers.map(strip), 'hlavičky distu');
  // Bezpečnostní hlavičky a přesměrování HSPA na pohotovost.app platit nesmí.
  for (const h of root.headers.filter(h => !onHost(h))) {
    if (h.headers.some(x => /Content-Security-Policy|Permissions-Policy|X-Frame-Options/.test(x.key))) {
      assert.ok(offHost(h), `${h.source}: bezpečnostní hlavičky HSPA musí mít missing host`);
    }
  }
  for (const r of root.redirects.filter(r => !onHost(r))) assert.ok(offHost(r), `${r.source}: přesměrování HSPA musí mít missing host`);
  // Na pohotovost.app vyhrává pravidlo distu: jeho přesměrování jsou v seznamu dřív.
  const firstHspa = root.redirects.findIndex(r => !onHost(r));
  assert.ok(root.redirects.slice(0, firstHspa).length === dist.redirects.length, 'pravidla distu stojí na začátku');
});

test('site · měření podle konfigurace: Vercel Web Analytics přes vlastní doménu', () => {
  const js = read('src/analytics.js');
  if (cfg.analytics?.vercel_web_analytics === true) {
    assert.match(js, /\/_vercel\/insights\/script\.js/);
    assert.match(js, /localhost/, 'lokálně se neměří');
    assert.match(js, /doNotTrack === '1' \|\| navigator\.globalPrivacyControl === true/, 'odmítnutí měření platí i tady');
  } else {
    assert.doesNotMatch(js, /_vercel\/insights/);
  }
  if (!cfg.analytics?.plausible_domain) assert.doesNotMatch(js, /plausible\.io/);
  assert.doesNotMatch(js, /googletagmanager|gtag/, 'samostatný web nepoužívá GA4');
});

test('site · registrace SW ve zdrojích zná samostatný režim (scope /)', () => {
  for (const f of ['src/pohotovosti.js', 'src/pohotovost-okres.js']) {
    const src = fs.readFileSync(path.resolve(ROOT, f), 'utf8');
    assert.match(src, /POH_SITE\?\.standalone === true/, `${f} musí rozlišit samostatný web`);
    assert.match(src, /'\/sw-pohotovosti\.js'/);
  }
});
