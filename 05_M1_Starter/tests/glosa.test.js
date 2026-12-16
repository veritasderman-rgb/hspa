// Glosy (persona Ignác): vlastní kolej ve vydávání a zpětný odkaz až po vydání.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isGlosa, publishedTodayCount, pickGlosyToPublish } from '../scripts/publish-scheduled.js';
import { findPublishedGlosa } from '../src/page-shared.js';

const clanek = { id: 'mamografy', slug: 'clanek-mamografy.html', published: true, date: '2026-12-10' };
const glosa = (over = {}) => ({
  id: 'glosa-mamografy', slug: 'clanek-glosa-mamografy.html', creation_phase: 'glosa',
  glosa_k: 'mamografy', published: false, ready_since: '2026-12-15', title: 'T', ...over,
});

test('isGlosa: pozná glosu podle creation_phase i glosa_k', () => {
  assert.equal(isGlosa(glosa()), true);
  assert.equal(isGlosa({ glosa_k: 'x' }), true);
  assert.equal(isGlosa(clanek), false);
  assert.equal(isGlosa(null), false);
});

test('publishedTodayCount: dnes vydaná glosa neubírá z kvóty článků', () => {
  const dnes = '2026-12-16';
  const all = [{ ...clanek, date: dnes }, glosa({ published: true, date: dnes })];
  assert.equal(publishedTodayCount(all, dnes), 1);
});

test('pickGlosyToPublish: vydá glosu jen k už vydanému článku', () => {
  const dnes = '2026-12-16';
  const g = glosa();
  assert.deepEqual(pickGlosyToPublish([g], [clanek, g], dnes), [g]);
  const nevydany = { ...clanek, published: false };
  assert.deepEqual(pickGlosyToPublish([g], [nevydany, g], dnes), []);
});

test('pickGlosyToPublish: nejvýš jedna denně, nejdéle připravená první', () => {
  const dnes = '2026-12-16';
  const druhy = { id: 'kyla', slug: 'clanek-kyla.html', published: true, date: '2026-12-11' };
  const g1 = glosa({ ready_since: '2026-12-15' });
  const g2 = glosa({ id: 'glosa-kyla', slug: 'clanek-glosa-kyla.html', glosa_k: 'kyla', ready_since: '2026-12-14' });
  assert.deepEqual(pickGlosyToPublish([g1, g2], [clanek, druhy, g1, g2], dnes), [g2]);
  const vysla = glosa({ id: 'glosa-x', glosa_k: 'kyla', published: true, date: dnes });
  assert.deepEqual(pickGlosyToPublish([g1], [clanek, druhy, g1, vysla], dnes), []);
});

test('findPublishedGlosa: článek odkáže jen na vydanou glosu', () => {
  const ted = new Date(2026, 11, 16, 12, 0, 0);
  const vydana = glosa({ published: true, date: '2026-12-16' });
  assert.equal(findPublishedGlosa([clanek, vydana], '/clanek-mamografy', ted), vydana);
  assert.equal(findPublishedGlosa([clanek, vydana], '/clanek-mamografy.html', ted), vydana);
});

test('findPublishedGlosa: glosa ve frontě ani v karanténě se neprozradí', () => {
  const ted = new Date(2026, 11, 16, 12, 0, 0);
  assert.equal(findPublishedGlosa([clanek, glosa()], '/clanek-mamografy', ted), null);
  const karantena = glosa({ _review_note: 'glosa — čeká na schválení vydavatele' });
  assert.equal(findPublishedGlosa([clanek, karantena], '/clanek-mamografy', ted), null);
  const zitra = glosa({ published: true, date: '2026-12-17' });
  assert.equal(findPublishedGlosa([clanek, zitra], '/clanek-mamografy', ted), null);
});

test('findPublishedGlosa: glosa sama na sebe ani na jinou glosu neodkazuje', () => {
  const ted = new Date(2026, 11, 16, 12, 0, 0);
  const vydana = glosa({ published: true, date: '2026-12-16' });
  assert.equal(findPublishedGlosa([clanek, vydana], '/clanek-glosa-mamografy', ted), null);
});
