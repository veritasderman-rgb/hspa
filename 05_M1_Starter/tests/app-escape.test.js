// src/app.js (stav.html, homepage): datová pole se do innerHTML vkládají jen přes
// sdílený escapeHtml z page-shared.js. Statická kontrola zdrojáku: hlídá, aby se
// do šablon nevrátila holá interpolace názvu, jednotky, zdroje nebo textu článku.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeHtml } from '../src/page-shared.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');

test('app.js: používá sdílený escapeHtml, žádné vlastní kopie', () => {
  assert.match(src, /import \{[^}]*\bescapeHtml\b[^}]*\} from '\.\/page-shared\.js'/);
  assert.doesNotMatch(src, /function (escapeHtml|escapeHtmlInner|escapeText)\s*\(/);
});

test('app.js: datová pole indikátorů a článků nejdou do HTML bez escapování', () => {
  const holé = [
    /\$\{ind\.(name|unit|area|domain|signal|year|value)\}/,
    /\$\{ind\.source\??\.name\}/,
    /\$\{indicator\.(unit|signal|value)\}/,
    /\$\{card\.(name|area|domain|definition|method_notes|limitations)\}/,
    /\$\{a\.(slug|title|perex|tag|number)\}/,
    /\$\{r\.(name|label)\}/,
    /\$\{o\.note\}/,
  ];
  for (const re of holé) assert.doesNotMatch(src, re, `holá interpolace ${re}`);
});

test('escapeHtml: escapuje i uvozovky pro hodnoty atributů', () => {
  assert.equal(escapeHtml('<img src=x onerror="a">\'&'), '&lt;img src=x onerror=&quot;a&quot;&gt;&#39;&amp;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(0), '0');
});
