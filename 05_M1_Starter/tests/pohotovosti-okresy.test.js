// Okresní landing pages pohotovostí — builder a jeho výstupy.
//
// Záměrně se NEtestuje, že commitnuté stránky jsou bit po bitu synchronní
// s data/pohotovosti.json — přesně takový drift-test dělal z každého PR
// konflikt (viz CLAUDE.md o generovaných artefaktech). Synchronizaci
// obstarává týdenní cron; tady se hlídá, že builder produkuje validní
// stránky a manifest sedí na soubory.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { okresSlug } from '../src/pohotovosti-engine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.resolve(ROOT, 'data/pohotovosti-okresy.json'), 'utf8'));

test('okresy · manifest pokrývá republiku a soubory existují', () => {
  assert.ok(manifest.okresy.length >= 70, `jen ${manifest.okresy.length} okresů`);
  for (const o of manifest.okresy) {
    assert.equal(o.slug, okresSlug(o.okres), `${o.okres}: slug nesedí na sdílenou definici`);
    assert.ok(fs.existsSync(path.resolve(ROOT, `pohotovost-${o.slug}.html`)),
      `chybí pohotovost-${o.slug}.html`);
    assert.ok(o.places >= 1);
    assert.match(o.kraj_code ?? '', /^CZ0\d{2}$/);
  }
  // Slug je zároveň identita souboru — duplicitní slug by tiše přepsal cizí okres.
  const slugs = manifest.okresy.map(o => o.slug);
  assert.equal(new Set(slugs).size, slugs.length, 'duplicitní slug');
});

test('okresy · stránka nese statický obsah, JSON-LD s hodinami a canonical', () => {
  const sample = manifest.okresy.find(o => o.slug === 'klatovy') ?? manifest.okresy[0];
  const html = fs.readFileSync(path.resolve(ROOT, `pohotovost-${sample.slug}.html`), 'utf8');

  assert.match(html, /<meta name="robots" content="index, follow">/);
  assert.ok(html.includes(`rel="canonical" href="https://www.skorezdravotnictvi.cz/pohotovost-${sample.slug}"`));
  assert.ok(html.includes(`okrese ${sample.okres}`), 'h1/lead musí jmenovat okres');
  // Obsah je v HTML staticky — crawler nespouští JS.
  assert.match(html, /class="pokr-hours"|pokr-hours-none/);
  assert.match(html, /href="tel:\+420/);
  assert.match(html, /href="pohotovosti.html"/, 'odkaz na celostátní vyhledávání');

  const ldMatch = /<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/.exec(html);
  assert.ok(ldMatch, 'chybí JSON-LD');
  const ld = JSON.parse(ldMatch[1]);
  assert.equal(ld['@type'], 'ItemList');
  assert.equal(ld.itemListElement.length, sample.places);
  const withHours = ld.itemListElement.filter(i => i.item.openingHoursSpecification?.length);
  assert.ok(withHours.length >= 1, 'aspoň jedno pracoviště musí mít openingHoursSpecification');
  for (const spec of withHours.flatMap(i => i.item.openingHoursSpecification)) {
    assert.match(spec.opens, /^\d{2}:\d{2}$/);
    assert.match(spec.closes, /^\d{2}:\d{2}$/);
    assert.notEqual(spec.closes, '24:00', 'schema.org nezná 24:00 — mapuje se na 23:59');
  }
});

test('okresy · data-hours na kartách je parsovatelné (živé badge z něj čtou)', () => {
  const sample = manifest.okresy[0];
  const html = fs.readFileSync(path.resolve(ROOT, `pohotovost-${sample.slug}.html`), 'utf8');
  const attrs = [...html.matchAll(/data-hours="([^"]*)"/g)];
  assert.equal(attrs.length, sample.places);
  for (const [, raw] of attrs) {
    const decoded = raw.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    JSON.parse(decoded); // nesmí hodit
  }
});

test('okresy · hlavní sitemapa okresní stránky nevede (přesměrovány na pohotovost.app)', () => {
  const xml = fs.readFileSync(path.resolve(ROOT, 'sitemap.xml'), 'utf8');
  assert.ok(!/\/pohotovost-[a-z-]+</.test(xml), 'sitemap: okresní stránky patří do sitemapy pohotovost.app');
  assert.ok(!xml.includes('/pohotovosti<'), 'sitemap: /pohotovosti patří na pohotovost.app');
});

test('okresy · každá stará adresa má 301 na pohotovost.app', () => {
  const vercel = JSON.parse(fs.readFileSync(path.resolve(ROOT, 'vercel.json'), 'utf8'));
  const red = new Map((vercel.redirects ?? []).filter(r => !r.has).map(r => [r.source, r]));
  for (const src of ['/pohotovosti', '/pohotovosti.html']) {
    assert.equal(red.get(src)?.destination, 'https://pohotovost.app/', `${src} → pohotovost.app`);
    assert.equal(red.get(src)?.permanent, true);
  }
  for (const src of ['/pohotovost-:okres', '/pohotovost-:okres.html']) {
    assert.equal(red.get(src)?.destination, 'https://pohotovost.app/:okres', `${src} → pohotovost.app/:okres`);
    assert.equal(red.get(src)?.permanent, true);
  }
});

test('okresy · drift z týdenní kontroly se propíše i na statickou kartu', async () => {
  // Hlavní vyhledávání u driftu varuje; člověk z Googlu přistane rovnou na
  // okresní stránce a stejné varování si zaslouží tím spíš.
  const { placeHtml } = await import('../scripts/build-pohotovosti-okresy.js');
  const base = {
    name: 'Nemocnice X', workplace: 'Chirurgická ambulance',
    category: 'ambulance_denni', category_label: 'Denní ambulance',
    address: 'Ulice 1', phone: '+420111222333', walk_in: 'ano',
    hours: { week: { mon: [['07:00', '15:00']] } },
  };
  const sDrift = placeHtml({ ...base, hours_check: { status: 'drift', checked_at: '2026-09-01' } });
  assert.match(sDrift, /pokr-drift/);
  assert.match(sDrift, /se od našeho ověření změnila/);
  assert.match(sDrift, /zavolejte/i);

  const sOk = placeHtml({ ...base, hours_check: { status: 'ok', checked_at: '2026-09-01' } });
  assert.ok(!sOk.includes('pokr-drift'), '„ok“ nesmí strašit varováním');
  // Nedostupný web ≠ drift — o změně nevíme nic.
  const sUnreach = placeHtml({ ...base, hours_check: { status: 'nedostupne' } });
  assert.ok(!sUnreach.includes('pokr-drift'));
});
