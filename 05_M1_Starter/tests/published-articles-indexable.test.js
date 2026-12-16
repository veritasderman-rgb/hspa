// Publikovaný článek musí být indexovatelný.
//
// Kontext: `scripts/publish-scheduled.js` (applyPublishToHtml) při publikaci
// srovnává <meta name="robots"> na "index, follow". Články, které se do
// korpusu dostaly mimo tuhle cestu, si ale draftový `noindex` nesly dál —
// na webu normálně visely, ale `scripts/generate-sitemap.js` je přes
// isIndexable vyřadil ze sitemapy a vyhledávače je ignorovaly. Noční sken
// tenhle stav nehledá (kouká na obsah, ne na hlavičku), takže to sedm článků
// vydrželo měsíce. Tenhle test drží korpus i po ručních publikacích.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractRobots } from '../ingest/validate-articles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('extractRobots čte obsah meta robots', () => {
  assert.equal(extractRobots('<meta name="robots" content="index, follow">'), 'index, follow');
  assert.equal(extractRobots('<meta name="robots" content="noindex, nofollow">'), 'noindex, nofollow');
  assert.equal(extractRobots('<meta name="description" content="x">'), null);
});

test('extractRobots nezávisí na pořadí ani počtu atributů', () => {
  // Prohlížeč tyhle zápisy respektuje stejně — kontrola je tedy musí vidět taky.
  const cases = [
    '<meta content="noindex, follow" name="robots">',
    "<meta name='robots' data-x='1' content='noindex'>",
    '<meta name="robots" data-injected content="noindex, follow">',
    '<meta   name = "ROBOTS"   content = "noindex" >',
    '<meta name="description" content="x"><meta name="robots" content="noindex">',
  ];
  for (const html of cases) {
    assert.match(extractRobots(html) ?? '', /noindex/i, `neodhaleno: ${html}`);
  }
});

test('žádný publikovaný článek nemá robots noindex', () => {
  const { articles } = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'data', 'articles.json'), 'utf8'),
  );
  const offenders = [];
  for (const a of articles) {
    if (a.published === false) continue;
    const file = path.join(ROOT, a.slug);
    if (!fs.existsSync(file)) continue; // existenci hlídá validate-articles.js
    const robots = extractRobots(fs.readFileSync(file, 'utf8'));
    if (robots && /noindex/i.test(robots)) offenders.push(`${a.slug} → "${robots}"`);
  }
  assert.deepEqual(
    offenders,
    [],
    `publikované články s noindex (vypadnou ze sitemapy i z vyhledávačů):\n  ${offenders.join('\n  ')}`,
  );
});

test('nepublikované drafty mají robots "noindex, nofollow"', () => {
  const articles = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/articles.json'), 'utf8'));
  const list = Array.isArray(articles) ? articles : articles.articles;
  const offenders = [];
  for (const a of list) {
    if (a.published !== false) continue;
    const file = path.join(ROOT, a.slug);
    if (!fs.existsSync(file)) continue;
    const robots = extractRobots(fs.readFileSync(file, 'utf8'));
    if (!(robots && /noindex/i.test(robots) && /nofollow/i.test(robots))) offenders.push(`${a.slug} → "${robots}"`);
  }
  assert.deepEqual(offenders, [], `drafty bez noindex, nofollow:\n  ${offenders.join('\n  ')}`);
});

test('applyPublishToHtml při publikaci přepne draft noindex, nofollow na index, follow', async () => {
  const { applyPublishToHtml } = await import('../scripts/publish-scheduled.js');
  const os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-'));
  const f = path.join(dir, 'clanek-x.html');
  fs.writeFileSync(f, '<head><meta name="robots" content="noindex, nofollow"><meta name="article:audit-status" content="draft"></head>');
  const changes = applyPublishToHtml(f);
  const html = fs.readFileSync(f, 'utf8');
  assert.equal(extractRobots(html), 'index, follow');
  assert.ok(changes.some(c => c.includes('robots')));
  assert.deepEqual(applyPublishToHtml(f), [], 'idempotentní');
  fs.rmSync(dir, { recursive: true });
});
