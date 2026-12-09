import test from 'node:test';
import assert from 'node:assert/strict';
import { staffPublicPassIds, heldForStaffRead } from './staff-public-pass.js';
import { paginateMobileFeed } from './swipe-feed.js';
import { weaveLovedPoet } from './poet-discovery.js';

const reviews = (entries) => new Map(Object.entries(entries).map(([person, value]) => [person, { value }]));

test('an item passes when staff read it, nobody disliked it, and it sits at or above its readers\' habits', () => {
  // "generous" taps Moved Me a lot, so their Like is below their habit; "tough" rarely does.
  const latest = new Map([
    ['a', reviews({ generous: 'moved me', tough: 'like' })],
    ['b', reviews({ generous: 'moved me', tough: 'meh' })],
    ['c', reviews({ generous: 'moved me', tough: 'like' })],
    ['d', reviews({ generous: 'like', tough: 'like' })],
    ['e', reviews({ generous: 'moved me', tough: 'dislike' })],
    ['f', reviews({ generous: 'like' })],
    ['g', reviews({ tough: 'like' })],
    ['h', new Map()],
  ]);
  const passing = staffPublicPassIds(latest);
  assert.ok(passing.has('a'));
  assert.ok(passing.has('c'));
  assert.ok(passing.has('g'), 'a Like from a tough reader is above their habit');
  assert.ok(!passing.has('f'), 'a Like from a generous reader is below their habit');
  assert.ok(!passing.has('e'), 'any staff Dislike holds it back');
  assert.ok(!passing.has('h'), 'unread items never pass');
});

test('only excerpts are held back until they pass', () => {
  assert.equal(heldForStaffRead({ imageType: 'EXC' }, {}), true);
  assert.equal(heldForStaffRead({ imageType: 'exc' }, { staffPublicPass: true }), false);
  assert.equal(heldForStaffRead({ imageType: 'QI' }, {}), false);
  assert.equal(heldForStaffRead({ imageType: 'FP' }, {}), false);
});

test('public Swipe discovery leaves out excerpts that have not passed; poet lanes for authors keep them', () => {
  const content = [
    { imageId: 'exc-new', imageType: 'EXC' },
    { imageId: 'exc-pass', imageType: 'EXC' },
    { imageId: 'qi-new', imageType: 'QI' },
  ];
  const ratingsSummary = { 'exc-pass': { total: 2, likes: 2, staffPublicPass: true } };
  const page = paginateMobileFeed(content, { ratingsSummary, limit: 12, seed: 's', demoteStaffNegatives: true });
  assert.deepEqual(page.items.map(item => item.imageId).sort(), ['exc-pass', 'qi-new']);
  const authorReview = paginateMobileFeed(content, { ratingsSummary, limit: 12, seed: 's', demoteStaffNegatives: true, authorReview: true });
  assert.equal(authorReview.items.length, 3);
  const scopedLane = paginateMobileFeed(content, { ratingsSummary, limit: 12, seed: 's' });
  assert.equal(scopedLane.items.length, 3, 'filtered lanes (type, book, contest) are unchanged');
});

test('poet discovery never weaves in an excerpt that has not passed', () => {
  const page = Array.from({ length: 12 }, (_, i) => ({ imageId: 'p' + i, imageType: 'QI', author: 'Someone' }));
  const pool = [{ imageId: 'r1', imageType: 'EXC', author: 'Rudy Francisco' }];
  const servedIds = Array.from({ length: 9 }, (_, i) => 's' + i);
  assert.equal(weaveLovedPoet(page, { pool, lovedPoets: ['Rudy Francisco'], servedIds, ratingsSummary: {} }).woven.length, 0);
  assert.equal(weaveLovedPoet(page, { pool, lovedPoets: ['Rudy Francisco'], servedIds,
    ratingsSummary: { r1: { staffPublicPass: true } } }).woven.length, 1);
});
