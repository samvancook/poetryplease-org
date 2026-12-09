import test from 'node:test';
import assert from 'node:assert/strict';
import { socialProvenPoemKeys, isProven, provenRequest, paginateProvenFeed, PROVEN_SWIPE, PROVEN_DEFINITION } from './proven-feed.js';
import { staffVoteShapes } from './staff-public-pass.js';

test('proven-first Swipe ships switched off, with the narrower definition', () => {
  assert.equal(PROVEN_SWIPE, false);
  assert.equal(PROVEN_DEFINITION, 'social-or-moved-meh');
});

test('social proof averages each poem\'s posts and reaches YouTube through the PP video', () => {
  const posts = [
    { platform: 'instagram', poemKey: 'BPP-00001', lift: 0.8 },
    { platform: 'tiktok', poemKey: 'bpp-00001', lift: -0.4 },
    { platform: 'instagram', poemKey: 'BPP-00002', lift: -0.2 },
    { platform: 'youtube', postId: 'yt1', poemKey: '', lift: 1.1 },
    { platform: 'instagram', poemKey: 'BPP-00004', lift: null },
  ];
  const keys = socialProvenPoemKeys(posts, [{ youtubeId: 'yt1', poemKey: 'BPP-00003' }]);
  assert.deepEqual([...keys].sort(), ['BPP-00001', 'BPP-00003']);
});

test('staff vote shapes: Moved Me plus Meh with no Dislike, and any Moved Me with no Dislike', () => {
  const latest = new Map([
    ['a', new Map([['p1', { value: 'moved me' }], ['p2', { value: 'meh' }]])],
    ['b', new Map([['p1', { value: 'moved me' }]])],
    ['c', new Map([['p1', { value: 'moved me' }], ['p2', { value: 'meh' }], ['p3', { value: 'dislike' }]])],
    ['d', new Map([['p1', { value: 'like' }]])],
  ]);
  const { movedMeh, moved } = staffVoteShapes(latest);
  assert.deepEqual([...movedMeh], ['a']);
  assert.deepEqual([...moved].sort(), ['a', 'b']);
});

test('definitions: narrow needs Moved Me + Meh, broad takes any Moved Me; social counts for both', () => {
  const social = new Set(['BPP-00009']);
  assert.equal(isProven({ poemKey: 'bpp-00009' }, {}, social), true);
  assert.equal(isProven({}, { staffMoved: true }, social, 'social-or-moved-meh'), false);
  assert.equal(isProven({}, { staffMoved: true }, social, 'social-or-moved'), true);
  assert.equal(isProven({}, { staffMovedMeh: true, staffMoved: true }, social), true);
});

test('requests: off unless the switch or a test link asks; broad and opt-out work', () => {
  assert.equal(provenRequest(undefined), null);
  assert.equal(provenRequest(true), 'social-or-moved-meh');
  assert.equal(provenRequest('broad'), 'social-or-moved');
  assert.equal(provenRequest(undefined, { forEveryone: true }), 'social-or-moved-meh');
  assert.equal(provenRequest(false, { forEveryone: true }), null);
});

const items = Array.from({ length: 30 }, (_, i) => ({ imageId: 'item-' + i, imageType: 'QI', title: 'T' + i }));
const ratings = Object.fromEntries(Array.from({ length: 10 }, (_, i) => ['item-' + i, { total: 2, movedMe: 1, meh: 1, staffMoved: true, staffMovedMeh: true }]));

test('proven pieces fill the page, with a test card at every tenth card of the session', () => {
  const served = Array.from({ length: 7 }, (_, i) => 'x' + i);
  const page = paginateProvenFeed(items, { ratingsSummary: ratings, servedIds: served, limit: 3, seed: 's' });
  assert.equal(page.items.length, 3);
  const proven = page.items.map((item) => Number(item.imageId.split('-')[1]) < 10);
  assert.deepEqual(proven, [true, true, false]);
  assert.equal(page.items[2].provenTest, true);
  assert.equal(page.hasMore, true);
  assert.equal(page.nextCursor, 'mobile:' + page.items[2].imageId);
});

test('when proven pieces run out, the rest keep Swipe going', () => {
  const served = Array.from({ length: 8 }, (_, i) => 'item-' + i);
  const page = paginateProvenFeed(items, { ratingsSummary: ratings, servedIds: served, limit: 3, seed: 's' });
  assert.equal(page.items.length, 3);
  assert.equal(page.items.filter((item) => item.provenTest).length, 1);
  const later = paginateProvenFeed(items, { ratingsSummary: ratings, servedIds: Array.from({ length: 10 }, (_, i) => 'item-' + i), limit: 3, seed: 's' });
  assert.equal(later.items.length, 3);
  assert.ok(later.items.every((item) => item.provenTest));
});

test('staff-weak pieces and unpassed excerpts stay out of test cards too', () => {
  const pool = [...items.slice(0, 2), { imageId: 'weak', imageType: 'QI' }, { imageId: 'exc', imageType: 'EXC' }];
  const r = { ...ratings, weak: { staffDiscoveryDemoted: true } };
  const page = paginateProvenFeed(pool, { ratingsSummary: r, servedIds: [], limit: 6, seed: 's', demoteStaffNegatives: true });
  assert.deepEqual(page.items.map((i) => i.imageId).sort(), ['item-0', 'item-1']);
});
