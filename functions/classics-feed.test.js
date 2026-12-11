import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classicsFromJson, classicStatus, mixClassics, shouldRest, CLASSICS_EVERY, REST_DAYS } from './classics-feed.js';

const DAY = 24 * 60 * 60 * 1000;
const classics = classicsFromJson({ poems: Array.from({ length: 6 }, (_, i) => ({ id: `pd-poet-${i}`, title: `T${i}`, author: `Poet ${i}`, text: 'a line', source: 'died 1900 · public domain' })) });
const page = ids => ({ items: ids.map(id => ({ imageId: id })), hasMore: true, nextCursor: 'mobile:x', feedMode: 'mobile-community' });
const served = n => Array.from({ length: n }, (_, i) => `S${i}`);

test('the shipped classics load as full-poem items marked classic', () => {
  const items = classicsFromJson(JSON.parse(readFileSync(new URL('./classics.json', import.meta.url), 'utf8')));
  assert.equal(items.length, 50);
  for (const item of items) {
    assert.ok(item.imageId.startsWith('PD-') && !item.imageId.startsWith('PD-pd-'), item.imageId);
    assert.equal(item.imageType, 'FP');
    assert.equal(item.bookRelation, 'classic');
    assert.ok(item.excerpt && item.title && item.author && item.book);
  }
  assert.equal(new Set(items.map(i => i.imageId.toLowerCase())).size, items.length);
});

test('a classic takes every tenth card of the session, never two in a row', () => {
  const shown = [];
  let seen = [];
  for (let p = 0; p < 20; p += 1) {
    const regular = page([0, 1, 2].map(i => `R${p}-${i}`));
    const { page: out } = mixClassics(regular, { classics, servedIds: seen, limit: 3, seed: 's' });
    shown.push(...out.items);
    seen = [...seen, ...out.items.map(i => i.imageId)];
  }
  const flags = shown.map(i => i.bookRelation === 'classic');
  flags.forEach((f, i) => assert.equal(f, (i % CLASSICS_EVERY) === CLASSICS_EVERY - 1, `position ${i}`));
  const ids = shown.filter(i => i.bookRelation === 'classic').map(i => i.imageId);
  assert.equal(ids.length, 6);
  assert.equal(new Set(ids).size, ids.length, 'no repeats in a session');
});

test('pages without a classic slot, or with nothing eligible, are returned unchanged', () => {
  const regular = page(['A', 'B', 'C']);
  assert.equal(mixClassics(regular, { classics, servedIds: served(0), limit: 3 }).page, regular);
  const voted = new Set(classics.map(c => c.imageId.toLowerCase()));
  assert.equal(mixClassics(regular, { classics, servedIds: served(9), votedIds: voted, limit: 3 }).page, regular);
  const out = mixClassics(regular, { classics, servedIds: served(9), limit: 3 }).page;
  assert.equal(out.items[0].bookRelation, 'classic');
  assert.deepEqual(out.items.slice(1).map(i => i.imageId), ['A', 'B']);
  assert.equal(out.hasMore, true);
  assert.equal(out.nextCursor, 'mobile:b');
});

test('rest rule: 2 low votes, or a Dislike before any Love/Like', () => {
  assert.equal(shouldRest({ good: 0, low: 1, dislikes: 0 }), false, 'one Meh is not enough');
  assert.equal(shouldRest({ good: 0, low: 1, dislikes: 1 }), true, 'a Dislike before any Love/Like');
  assert.equal(shouldRest({ good: 1, low: 1, dislikes: 1 }), false);
  assert.equal(shouldRest({ good: 0, low: 2, dislikes: 0 }), true, 'two Mehs');
  assert.equal(shouldRest({ good: 1, low: 2, dislikes: 1 }), true);
  assert.equal(shouldRest({ good: 3, low: 2, dislikes: 1 }), false, 'Loves and Likes outnumber the low votes');
});

test('a rested classic re-airs after 30 days with a fresh count, and retires on its second rest', () => {
  const now = Date.UTC(2026, 11, 4);
  const first = classicStatus({ meh: 2 }, undefined, now);
  assert.equal(first.show, false);
  assert.equal(first.update.rests, 1);
  assert.equal(first.update.restUntil, now + REST_DAYS * DAY);
  assert.equal(classicStatus({ meh: 2 }, first.update, now + 10 * DAY).show, false, 'resting');
  const back = classicStatus({ meh: 2, likes: 1 }, first.update, now + 31 * DAY);
  assert.deepEqual(back, { show: true, update: null }, 'old low votes do not count again');
  const second = classicStatus({ meh: 4 }, first.update, now + 40 * DAY);
  assert.equal(second.update.retired, true);
  assert.equal(classicStatus({ meh: 4 }, second.update, now + 400 * DAY).show, false);
});

test('mixing reports new rests so the server can save them, and skips the rested poem', () => {
  const id = classics[0].imageId;
  const { page: out, updates } = mixClassics(page(['A', 'B', 'C']), {
    classics: [classics[0]], ratingsSummary: { [id]: { dislikes: 1 } }, servedIds: served(9), limit: 3,
  });
  assert.equal(updates[id].rests, 1);
  assert.ok(out.items.every(i => i.bookRelation !== 'classic'));
});

test('with a Love-only public card, a classic rests after 30 showings without a Love or Like', () => {
  const now = Date.UTC(2026, 11, 11);
  assert.equal(classicStatus({}, undefined, now, 29).show, true);
  const rest = classicStatus({}, undefined, now, 30);
  assert.equal(rest.show, false);
  assert.equal(rest.update.base.shown, 30);
  assert.equal(classicStatus({ movedMe: 1 }, undefined, now, 300).show, true, 'one Love keeps it in');
  assert.equal(classicStatus({}, rest.update, now + 31 * DAY, 45).show, true, 'showings before the rest do not count again');
  assert.equal(classicStatus({}, rest.update, now + 31 * DAY, 60).update.retired, true);
});

test('mixing reports which classics it placed, so showings can be counted', () => {
  const { shown } = mixClassics(page(['A', 'B', 'C']), { classics, servedIds: served(9), limit: 3, seed: 's' });
  assert.equal(shown.length, 1);
  assert.ok(shown[0].startsWith('PD-'));
  assert.deepEqual(mixClassics(page(['A', 'B', 'C']), { classics, servedIds: served(0), limit: 3 }).shown, []);
});
