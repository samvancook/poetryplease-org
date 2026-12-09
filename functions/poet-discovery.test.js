import test from 'node:test';
import assert from 'node:assert/strict';
import { weaveLovedPoet, WEAVE_EVERY } from './poet-discovery.js';

const page = [{ imageId: 'a', author: 'X' }, { imageId: 'b', author: 'Y' }, { imageId: 'c', author: 'Z' }];
const pool = [{ imageId: 'r1', author: 'Rudy Francisco' }, { imageId: 'r2', author: 'Rudy Francisco' }, { imageId: 'o', author: 'Other' }];
const served = (n) => Array.from({ length: n }, (_, i) => 's' + i);

test('a loved poet is woven in as the last card once enough cards have passed', () => {
  const out = weaveLovedPoet(page, { pool, lovedPoets: ['Rudy Francisco'], servedIds: served(WEAVE_EVERY) });
  assert.equal(out.items.length, 3);
  assert.equal(out.items[2].author, 'Rudy Francisco');
  assert.deepEqual(out.woven.map((w) => w.poet), ['Rudy Francisco']);
});

test('nothing is woven too soon, without loved poets, or from weak, voted or served pieces', () => {
  assert.equal(weaveLovedPoet(page, { pool, lovedPoets: ['Rudy Francisco'], servedIds: served(3) }).woven.length, 0);
  assert.equal(weaveLovedPoet(page, { pool, lovedPoets: [], servedIds: served(9) }).woven.length, 0);
  assert.equal(weaveLovedPoet(page, { pool, lovedPoets: ['Rudy Francisco'], servedIds: served(9), wovenAt: 5 }).woven.length, 0);
  const out = weaveLovedPoet(page, { pool, lovedPoets: ['rudy francisco'], servedIds: [...served(8), 'r1'],
    votedIds: new Set(['r2']), ratingsSummary: {} });
  assert.equal(out.woven.length, 0);
  const weak = weaveLovedPoet(page, { pool, lovedPoets: ['Rudy Francisco'], servedIds: served(9),
    ratingsSummary: { r1: { staffDiscoveryDemoted: true }, r2: { authorExcluded: true } } });
  assert.equal(weak.woven.length, 0);
});
