import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickStarterCards, starterPoolFromJson, wantsStarter, STARTER_SWIPE, STARTER_PATTERN, STARTER_CLASSIC_AT } from './starter-feed.js';
import { mixClassics } from './classics-feed.js';

const item = (imageId, author) => ({ imageId, author, imageType: 'QI' });
const groups = {
  loved: ['L1', 'L2', 'L3', 'L4'],
  contest: ['C1', 'C2', 'C3', 'C4'],
  social: ['S1', 'S2', 'S3', 'S4'],
};
const pool = [
  ...groups.loved.map((id, i) => item(id, 'loved poet ' + i)),
  ...groups.contest.map((id, i) => item(id, 'contest poet ' + i)),
  ...groups.social.map((id, i) => item(id, 'social poet ' + i)),
  item('OTHER', 'someone else'),
];

test('starter cards ship switched on, classic at card 4, nine regular cards', () => {
  assert.equal(STARTER_SWIPE, true);
  assert.equal(STARTER_CLASSIC_AT, 4);
  assert.equal(STARTER_PATTERN.length, 9);
});

test('the shipped pool parses and has each group', () => {
  const groupsFromFile = starterPoolFromJson(JSON.parse(readFileSync(new URL('./starter-cards.json', import.meta.url), 'utf8')));
  for (const name of ['loved', 'contest', 'social']) assert.ok(groupsFromFile[name].length >= 5, name);
});

test('only new signed-out visitors on plain Swipe get starter cards', () => {
  const base = { mobileFeed: true, defaultDiscovery: true, discoveryLane: false, signedIn: false, starterSeen: false, look: 'book', servedCount: 0 };
  assert.equal(wantsStarter(base), true);
  assert.equal(wantsStarter({ ...base, signedIn: true }), false);
  assert.equal(wantsStarter({ ...base, starterSeen: true }), false);
  assert.equal(wantsStarter({ ...base, discoveryLane: true }), false);
  assert.equal(wantsStarter({ ...base, defaultDiscovery: false }), false);
  assert.equal(wantsStarter({ ...base, look: 'typewriter' }), false);
  assert.equal(wantsStarter({ ...base, servedCount: 10 }), false);
  assert.equal(wantsStarter({ ...base, on: false }), false);
});

test('a session follows the pattern across pages, one card per poet, then stops', () => {
  const served = [];
  const poets = [];
  const kinds = [];
  for (let page = 0; page < 5; page += 1) {
    const { items } = pickStarterCards(pool, { groups, servedIds: served, servedPoets: poets, limit: 3, seed: 'visitor' });
    for (const it of items) { served.push(it.imageId); poets.push(it.author); kinds.push(it.starter); }
  }
  assert.deepEqual(kinds, STARTER_PATTERN);
  assert.equal(new Set(poets).size, poets.length);
  assert.ok(!served.includes('OTHER'));
  const next = pickStarterCards(pool, { groups, servedIds: served, servedPoets: poets, limit: 3, seed: 'visitor' });
  assert.equal(next.items.length, 0);
  assert.equal(next.finished, true);
});

test('different visitors get different orders; voted, demoted and repeat poets are skipped', () => {
  const a = pickStarterCards(pool, { groups, limit: 9, seed: 'a' }).items.map(i => i.imageId);
  const b = pickStarterCards(pool, { groups, limit: 9, seed: 'b' }).items.map(i => i.imageId);
  assert.notDeepEqual(a, b);
  const twice = [...pool.filter(i => i.imageId !== 'L1'), item('L1', 'contest poet 0')];
  const picked = pickStarterCards(twice, { groups, limit: 9, seed: 'a', ratingsSummary: { L2: { staffDiscoveryDemoted: true } } }).items;
  assert.ok(!picked.some(i => i.imageId === 'L2'));
  assert.equal(new Set(picked.map(i => i.author)).size, picked.length);
});

test('a dry group borrows from the others', () => {
  const only = pool.filter(i => !i.imageId.startsWith('S'));
  const picked = pickStarterCards(only, { groups, limit: 9, seed: 'x' }).items;
  assert.equal(picked.length, 8);
});

test('classic lands at card 4 then every 10th when at = 4', () => {
  const classics = [{ imageId: 'PD-a', bookRelation: 'classic' }, { imageId: 'PD-b', bookRelation: 'classic' }];
  const page = (n) => ({ items: Array.from({ length: n }, (_, i) => ({ imageId: 'r' + i })), hasMore: true });
  const second = mixClassics(page(3), { classics, servedIds: ['a', 'b', 'c'], limit: 3, at: 4 });
  assert.equal(second.page.items[0].imageId.startsWith('PD-'), true);
  const old = mixClassics(page(3), { classics, servedIds: ['a', 'b', 'c'], limit: 3 });
  assert.equal(old.shown.length, 0);
  const later = mixClassics(page(3), { classics, servedIds: Array.from({ length: 13 }, (_, i) => 's' + i), limit: 3, at: 4 });
  assert.equal(later.page.items[0].imageId.startsWith('PD-'), true);
});
