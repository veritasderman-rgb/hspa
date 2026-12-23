// Každá kořenová HTML stránka smí mít nejvýš jeden <link rel="canonical">
// a nejvýš jeden og:url, a oba musí mít tvar, který používá sitemap:
// SITE_BASE + cesta bez „.html" (vercel.json má cleanUrls, takže adresa
// s příponou jen přesměrovává). V 11/2026 mělo 57 článků dva různé canonicaly —
// ručně psaný s „.html" a injektovaný bez přípony.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_BASE, canonicalPath, buildRss } from '../scripts/generate-feed.js';
import { SITE_URL } from '../src/page-shared.js';
import { stripHandwrittenCanonical } from '../ingest/scripts/inject-article-seo.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bezKomentaru = (h) => h.replace(/<!--[\s\S]*?-->/g, '');
const tagy = (h, re) => [...bezKomentaru(h).matchAll(/<(?:link|meta)\b[^>]*>/gi)].map((m) => m[0]).filter((t) => re.test(t));
const CANON = /rel=["']canonical["']/i;
const OGURL = /property=["']og:url["']/i;
const hodnota = (t) => (t.match(/(?:href|content)=["']([^"']+)["']/) || [])[1];

test('žádná stránka nemá dva canonicaly ani dva og:url a tvar odpovídá sitemapě', () => {
  const chyby = [];
  for (const f of readdirSync(ROOT).filter((x) => x.endsWith('.html'))) {
    const html = readFileSync(resolve(ROOT, f), 'utf8');
    const ocekavana = `${SITE_BASE}${canonicalPath(f === 'index.html' ? '/' : `/${f}`)}`;
    for (const [nazev, re] of [['canonical', CANON], ['og:url', OGURL]]) {
      const nalezene = tagy(html, re);
      if (nalezene.length > 1) chyby.push(`${f}: ${nalezene.length}× ${nazev}`);
      for (const t of nalezene) {
        const u = hodnota(t);
        if (u && u.startsWith(SITE_BASE) && u !== ocekavana) chyby.push(`${f}: ${nazev} „${u}", čeká se „${ocekavana}"`);
      }
    }
  }
  assert.deepEqual(chyby, []);
});

test('stripHandwrittenCanonical odstraní ruční tagy a injektované nechá', () => {
  const html = [
    '<head>',
    '<meta property="og:url" content="https://skorezdravotnictvi.cz/clanek-x.html">',
    '<link rel="canonical" href="https://skorezdravotnictvi.cz/clanek-x.html">',
    '<link rel="stylesheet" href="src/styles.min.css">',
    '  <link rel="canonical" href="https://skorezdravotnictvi.cz/clanek-x" data-seo-injected="1">',
    '  <meta property="og:url" content="https://skorezdravotnictvi.cz/clanek-x" data-seo-injected="1">',
    '</head>',
  ].join('\n');
  const out = stripHandwrittenCanonical(html);
  assert.equal(tagy(out, CANON).length, 1);
  assert.equal(tagy(out, OGURL).length, 1);
  assert.match(out, /rel="stylesheet"/);
  assert.match(out, /data-seo-injected="1"/);
  assert.equal(stripHandwrittenCanonical(out), out, 'idempotentní');
});

test('kanonická doména je všude stejná: www, na kterou Vercel přesměrovává', () => {
  assert.equal(SITE_BASE, 'https://www.skorezdravotnictvi.cz');
  assert.equal(SITE_URL, SITE_BASE);
  const bezWww = /https:\/\/skorezdravotnictvi\.cz/;
  for (const f of ['sitemap.xml', 'robots.txt', 'llms.txt']) {
    assert.doesNotMatch(readFileSync(resolve(ROOT, f), 'utf8'), bezWww, f);
  }
  const chyby = readdirSync(ROOT).filter((f) => f.endsWith('.html') && bezWww.test(readFileSync(resolve(ROOT, f), 'utf8')));
  assert.deepEqual(chyby, []);
});

test('RSS: odkaz míří na www, identifikátor položky zůstává původní', () => {
  const xml = buildRss([{ slug: 'clanek-x.html', title: 'X', date: '2026-01-01' }], { today: '2026-01-02' });
  assert.match(xml, /<link>https:\/\/www\.skorezdravotnictvi\.cz\/clanek-x\.html<\/link>/);
  assert.match(xml, /<guid isPermaLink="true">https:\/\/skorezdravotnictvi\.cz\/clanek-x\.html<\/guid>/);
});

test('vercel.json · stará doména hspa-cesko.cz trvale přesměruje na stejnou cestu na www', () => {
  const { redirects } = JSON.parse(readFileSync(resolve(ROOT, 'vercel.json'), 'utf8'));
  const i = redirects.findIndex(r => r.source === '/:path*');
  const r = redirects[i];
  assert.equal(r.destination, 'https://www.skorezdravotnictvi.cz/:path*');
  assert.equal(r.permanent, true);
  // Pravidlo bez podmínky na hostitele by zacyklilo i hlavní web.
  assert.equal(r.has.length, 1);
  assert.equal(r.has[0].type, 'host');
  const host = new RegExp(`^${r.has[0].value}$`);
  for (const h of ['hspa-cesko.cz', 'www.hspa-cesko.cz']) assert.ok(host.test(h), h);
  for (const h of ['www.skorezdravotnictvi.cz', 'skorezdravotnictvi.cz', 'pohotovost.app', 'hspa-seven.vercel.app']) assert.ok(!host.test(h), h);
  // Vercel vzorem /:path* samotné „/“ nechytí (ověřeno na živém webu 23. 12. 2026).
  const uvod = redirects.find(x => x.source === '/');
  assert.equal(uvod?.destination, 'https://www.skorezdravotnictvi.cz/');
  assert.equal(uvod.permanent, true);
  assert.deepEqual(uvod.has, r.has);
  assert.equal(i, redirects.length - 1, 'poslední, aby pohotovosti šly ze staré domény rovnou na pohotovost.app');
});
