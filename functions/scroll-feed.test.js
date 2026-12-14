import { matchesBookReviewGroup } from './book-review-groups.js';
import { provenRequest, paginateProvenFeed, PROVEN_DEFINITION } from './proven-feed.js';
import { pickStarterCards, wantsStarter, STARTER_CLASSIC_AT } from './starter-feed.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { isStaffAuthorPreviewRequest } from './staff-author-preview.js';
import { paginateScrollFeed } from './scroll-feed.js';
import { paginateMobileFeed } from './swipe-feed.js';
import { preferTypewriter } from './typewriter-feed.js';
import { classicsFromJson, mixClassics } from './classics-feed.js';
import { ScrollFeedPager, safeMediaUrl, normalizeScrollItem, originalViewerUrl, arrivalCampaign, campaignBookUrl } from '../public/scroll-feed-core.js';

const content = (count) => Array.from({ length: count }, (_, i) => ({ imageId: 'item-' + i, imageType: 'EXC', title: 'Poem ' + i, book: 'Roads', excerpt: 'line one\nline two' }));
// Excerpts in public Swipe discovery need a staff pass (Dec 9 2026); these fixtures have one.
const passed = Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['item-' + i, { staffPublicPass: true }]));
const row = (id) => ['Author', 'Title', 'Book', id, '', '', '', 'EXC', 'one\ntwo'];

test('keyset pages visit every item once even when earlier voted items disappear', () => {
  const all = content(87);
  const seen = new Set();
  let cursor = '';
  let remaining = all;
  for (let i = 0; i < 20; i++) {
    const page = paginateScrollFeed(remaining, { seed: 'session', after: cursor, limit: 12 });
    for (const item of page.items) { assert.ok(!seen.has(item.imageId)); seen.add(item.imageId); }
    if (!page.hasMore) break;
    cursor = page.nextCursor;
    remaining = all.filter((item) => !seen.has(item.imageId));
  }
  assert.equal(seen.size, 87);
});

test('a removed cursor anchor still advances, duplicate IDs and page size are bounded', () => {
  const all = content(40);
  const first = paginateScrollFeed(all, { seed: 'same', limit: 5 });
  const gone = all.filter((item) => !first.items.includes(item));
  const next = paginateScrollFeed(gone, { seed: 'same', after: first.nextCursor, limit: 5 });
  assert.equal(next.items.length, 5);
  assert.ok(next.items.every((item) => !first.items.includes(item)));
  const duplicates = paginateScrollFeed([...all, { ...all[0], imageId: ' ITEM-0 ' }], { limit: 999999 });
  assert.equal(duplicates.items.length, 24);
  assert.equal(paginateScrollFeed([], {}).hasMore, false);
  assert.equal(paginateScrollFeed(all, { limit: 'not-a-number' }).items.length, 12);
});

test('session order is stable but changes between sessions', () => {
  const all = content(20);
  const a = paginateScrollFeed(all, { seed: 'a' });
  assert.deepEqual(a, paginateScrollFeed(all.slice().reverse(), { seed: 'a' }));
  assert.notDeepEqual(a.items, paginateScrollFeed(all, { seed: 'b' }).items);
});

test('front-end pager coalesces repeated triggers and appends no duplicate cards', async () => {
  let resolve;
  let calls = 0;
  const appended = [];
  const pager = new ScrollFeedPager({ fetchPage: () => { calls++; return new Promise((done) => { resolve = done; }); }, append: (items) => appended.push(...items), changed() {}, clear() {} });
  const first = pager.reset({ type: 'EXC' });
  await pager.loadMore(); await pager.loadMore();
  assert.equal(calls, 1);
  resolve({ newGraphics: [row('A'), row('a'), row('B')], hasMore: true, nextCursor: 'page2' });
  await first;
  assert.deepEqual(appended.map((item) => item.id), ['A', 'B']);
  const second = pager.loadMore();
  resolve({ newGraphics: [row('A'), row('C')], hasMore: false, nextCursor: null });
  await second;
  assert.deepEqual(appended.map((item) => item.id), ['A', 'B', 'C']);
  await pager.loadMore();
  assert.equal(calls, 2);
});

test('changing a filter cancels and ignores a stale response', async () => {
  const pending = [];
  const shown = [];
  const pager = new ScrollFeedPager({ fetchPage: (context, signal) => new Promise((resolve) => pending.push({ context, signal, resolve })), append: (items) => shown.push(...items), changed() {}, clear() { shown.length = 0; } });
  const old = pager.reset({ book: 'Old' });
  const fresh = pager.reset({ book: 'New' });
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve({ newGraphics: [row('new')], hasMore: false });
  await fresh;
  pending[0].resolve({ newGraphics: [row('old')], hasMore: false });
  await old;
  assert.deepEqual(shown.map((item) => item.id), ['new']);
  assert.equal(pager.hasMore, false);
});

test('failed pages retain cards and retry the same cursor; non-advancing cursors stop', async () => {
  const seen = [];
  const cursors = [];
  let n = 0;
  const pager = new ScrollFeedPager({ fetchPage: async (context) => {
    cursors.push(context.cursor);
    n++;
    if (n === 1) return { newGraphics: [row('a')], hasMore: true, nextCursor: 'two' };
    if (n === 2) throw new Error('offline');
    return { newGraphics: [row('b')], hasMore: true, nextCursor: 'two' };
  }, append: (items) => seen.push(...items), changed() {}, clear() {} });
  await pager.reset({}); await pager.loadMore();
  assert.match(pager.error.message, /offline/);
  assert.equal(seen.length, 1);
  await pager.loadMore();
  assert.match(pager.error.message, /retry/);
  assert.deepEqual(cursors, [null, 'two', 'two']);
  assert.equal(seen.length, 1);
});

test('scrolling fetches pages only; it never sends a vote', async () => {
  const calls = [];
  const pager = new ScrollFeedPager({ fetchPage: async (body) => { calls.push(body); return { newGraphics: [row('one')], hasMore: false }; }, append() {}, changed() {}, clear() {} });
  await pager.reset({ type: 'EXC', scrollSeed: 'one' });
  await pager.loadMore();
  assert.deepEqual(calls, [{ type: 'EXC', scrollSeed: 'one', cursor: null }]);
  assert.ok(!('voteType' in calls[0]));
});

test('metadata and text remain plain strings and media URLs require HTTPS', () => {
  assert.equal(safeMediaUrl('javascript:alert(1)'), '');
  assert.equal(safeMediaUrl('http://example.com/a.png'), '');
  const item = normalizeScrollItem(['A', '<script>bad</script>', 'Book', 'id', 'https://example.com/a.png', '', '', 'EXC', 'first\n\nlast']);
  assert.equal(item.text, 'first\n\nlast');
  assert.equal(item.title, '<script>bad</script>');
  const url = new URL(originalViewerUrl(item, { author: 'A', book: 'Book', authorPreview: '1' }), 'https://poetryplease.org');
  assert.equal(url.searchParams.get('item'), 'id');
  assert.equal(url.searchParams.get('book'), 'Book');
  assert.equal(url.searchParams.get('authorPreview'), '1');
});

const source = readFileSync(new URL('./index.js', import.meta.url), 'utf8');
function routeHarness(customContent, ratings = {}, votedIds = ['item-0'], bootstrap = false, starterPool = null) {
  let handler;
  const all = customContent || [...content(30), { imageId: 'flagged', imageType: 'EXC', book: 'Roads' }, { imageId: 'broken', broken: true, imageType: 'EXC', book: 'Roads' }, { imageId: 'private', imageType: 'FP', book: 'Roads' }];
  const context = vm.createContext({ app: { post: (_p, fn) => { handler = fn; } }, getBoth: (p) => p, matchesBookReviewGroup, isStaffAuthorPreviewRequest,
    verifyIdTokenFromHeader: async (req) => req.decoded, normalizeText: (v) => String(v || '').trim(), normalizeKey: (v) => String(v || '').trim().toLowerCase(),
    getAllContentCached: async () => all, getFlaggedContentIds: async () => new Set(['flagged']), getRatingsSummaryCached: async () => ratings,
    getUniqueVotedImageIdsByUser: async () => new Set(votedIds), canSeeFullPoemsInReview: async (decoded) => decoded?.staff === true,
    excludeBrokenContent: (items) => items.filter((i) => !i.broken), excludeFlaggedContent: (items, ids) => items.filter((i) => !ids.has(i.imageId)),
    reviewVisibleContent: (items, full) => items.filter((i) => full || i.imageType !== 'FP'),
    parseOptionalCount: (value) => value == null ? null : Number(value), parseBoolean: (value) => value === true,
    sampleItems: (items, limit) => items.slice(0, limit), mapToCounterArr: (i) => i.imageId, mapToArr: (i) => row(i.imageId), paginateScrollFeed, paginateMobileFeed,
    preferTypewriter, TYPEWRITER_QI_IDS: new Set(['item-7', 'item-8', 'item-9']),
    mixClassics, CLASSICS: classicsFromJson({ poems: [{ id: 'pd-a', title: 'A', author: 'Poet A', text: 'x', source: 'died 1900 · public domain' }] }),
    CLASSICS_FOR_EVERYONE: false, getClassicsRestState: async () => ({ poems: {}, shown: {} }), classicsShownCounts: (state) => state.shown, saveClassicsRestUpdates() {},
    provenRequest, paginateProvenFeed, getSocialProvenKeys: async () => new Set(['BPP-00005']),
    PROVEN_DEFINITION, pickStarterCards, STARTER_CLASSIC_AT, STARTER_POOL: starterPool || {},
    // Starter cards are off in the harness unless a test passes a pool.
    wantsStarter: (ctx) => wantsStarter({ ...ctx, on: !!starterPool }),
  });
  vm.runInContext(source.slice(source.indexOf('function prioritizeVisualContent('), source.indexOf('function matchesFilterValue(')) + '\n' +
    source.slice(source.indexOf('function matchesFilterValue('), source.indexOf('function firstNonEmpty(')) + '\n' +
    (bootstrap
      ? source.slice(source.indexOf('app.post(getBoth("/bootstrap")'), source.indexOf('app.post(getBoth("/fetchFiltered")'))
      : source.slice(source.indexOf('app.post(getBoth("/fetchFiltered")'), source.indexOf('app.get(getBoth("/embedBookLead")'))), context);
  return async (body, decoded) => {
    let status = 200; let data;
    await handler({ body, decoded }, { set() { return this; }, status(code) { status = code; return this; }, json(value) { data = JSON.parse(JSON.stringify(value)); } });
    return { status, data };
  };
}

test('scroll mode retains feed visibility, flags, broken-media and existing-vote exclusions', async () => {
  const call = routeHarness();
  assert.equal((await call({ scroll: true })).status, 400);
  const result = (await call({ scroll: true, anonId: 'test', book: 'Roads', limit: 12, scrollSeed: 'test' })).data;
  assert.deepEqual(result.allGraphics, []);
  assert.equal(result.newGraphics.length, 12);
  assert.equal(result.domainRemainingImagesCount, 29);
  assert.equal(result.hasMore, true);
  const ids = result.newGraphics.map((r) => r[3]);
  assert.ok(!ids.some((id) => ['flagged', 'broken', 'private', 'item-0'].includes(id)));
  const full = (await call({ scroll: true, type: 'FP', anonId: 'test' }, { email: 'staff@example.com', staff: true })).data;
  assert.equal(full.newGraphics[0][3], 'private');
  const hidden = (await call({ scroll: true, type: 'FP', anonId: 'test' })).data;
  assert.equal(hidden.newGraphics.length, 0);
});

test('legacy filtered-feed callers retain the same response shape and metadata', async () => {
  const data = (await routeHarness()({ anonId: 'test', book: 'Roads', limit: 10 })).data;
  assert.equal(data.allGraphics.length, 30);
  assert.equal(data.newGraphics.length, 10);
  assert.equal(data.hasMore, undefined);
  assert.equal(data.nextCursor, undefined);
});

test('Swipe leads with top QI and continues without serving the same IDs', async () => {
  const all = content(36).map((item, i) => ({ ...item, imageType: i < 18 ? 'QI' : i < 27 ? 'INT' : 'EXC', book: 'Book ' + i }));
  const ratings = Object.fromEntries(all.map((item, i) => [item.imageId, { total: 4, movedMe: 4, score: 100 - i }]));
  const call = routeHarness(all, ratings);
  const request = { scroll: true, feedPolicy: 'mobile', welcome: false, anonId: 'reader', type: 'PROMO', scrollSeed: 'session', limit: 3 };
  const first = (await call(request)).data;
  assert.equal(first.feedMode, 'mobile-welcome');
  // Equal vote quality uses a stable identity tie-break, not accumulated score.
  assert.deepEqual(first.newGraphics.map(row => row[3]), ['item-1', 'item-10', 'item-11']);
  const servedIds = first.newGraphics.map(row => row[3]);
  const second = (await call({ ...request, cursor: first.nextCursor, servedIds })).data;
  assert.ok(second.newGraphics.every(row => !servedIds.includes(row[3])));
  assert.ok(!second.newGraphics.some(row => row[3] === 'item-0'), 'existing votes stay excluded');
});

test('saved review history controls signed-in newcomer eligibility; anonymous readers retain the showcase', async () => {
  const request = { scroll: true, feedPolicy: 'mobile', anonId: 'reader', type: 'PROMO', limit: 3 };
  const signedIn = { email: 'new@example.com' };
  const few = routeHarness(undefined, {}, ['item-0']);
  assert.equal((await few(request, signedIn)).data.feedMode, 'mobile-welcome');
  const experienced = routeHarness(undefined, {}, Array.from({ length: 8 }, (_, i) => 'past-' + i));
  assert.equal((await experienced(request, signedIn)).data.feedMode, 'mobile-community');
  assert.equal((await experienced(request)).data.feedMode, 'mobile-welcome');
});

test('Swipe ranking keeps existing exclusions and author graphics-first review scope', async () => {
  const all = [...content(5), { imageId: 'own-graphic', imageType: 'QI', book: 'Roads', author: 'Poet' },
    { imageId: 'flagged', imageType: 'QI' }, { imageId: 'broken', imageType: 'QI', broken: true }, { imageId: 'private', imageType: 'FP' }];
  const call = routeHarness(all, { 'own-graphic': { authorExcluded: true } });
  const normal = (await call({ scroll: true, feedPolicy: 'mobile', anonId: 'reader', type: 'PROMO' })).data;
  assert.ok(normal.newGraphics.every(row => !['flagged', 'broken', 'private', 'item-0', 'own-graphic'].includes(row[3])));
  const own = (await call({ scroll: true, feedPolicy: 'mobile', anonId: 'author', author: 'Poet', type: 'PROMO' })).data;
  assert.equal(own.feedMode, 'author-review');
  assert.deepEqual(own.newGraphics.map(row => row[3]), ['own-graphic']);
});

test('classics join the default Swipe feed only when asked for (test link), at the tenth card', async () => {
  const call = routeHarness(undefined, passed);
  const served = Array.from({ length: 9 }, (_, i) => 'seen-' + i);
  const body = { scroll: true, feedPolicy: 'mobile', anonId: 'reader', type: 'PROMO', limit: 3, servedIds: served, scrollSeed: 's' };
  const off = (await call(body)).data.newGraphics.map(r => r[3]);
  assert.ok(!off.includes('PD-a'));
  const on = (await call({ ...body, classics: true })).data.newGraphics.map(r => r[3]);
  assert.equal(on[0], 'PD-a');
  assert.equal(on.length, 3);
  const lane = (await call({ ...body, classics: true, type: 'QI' })).data.newGraphics.map(r => r[3]);
  assert.ok(!lane.includes('PD-a'), 'not in lanes or filtered feeds');
});

test('only Swipe requests mobile ranking and sends all already-shown IDs on the next page', async () => {
  const client = readFileSync(new URL('../public/scroll.js', import.meta.url), 'utf8');
  const block = client.slice(client.indexOf('const pager = new ScrollFeedPager('), client.indexOf('function restartFeed()'));
  for (const swipeVariant of [false, true]) {
    const requests = [];
    const context = vm.createContext({ ScrollFeedPager, swipeVariant, contestReading: false, linkedItemId: '', anonymousId: 'reader', auth: { currentUser: null }, sessionVotes: 0, welcomeCalibrated: false, starterSeen: false, feedLook: () => undefined, classicsTest: false, provenTest: null, discover: null, wovenAt: 0, linkedConsumed: false,
      renderCard() {}, loader: { update() {} }, discardReading() {}, closePostDetails() {}, resetSwipeReview() {}, postVariant: true, $: () => ({ replaceChildren() {} }),
      api: async (path, body) => { requests.push({ path, body }); return { newGraphics: requests.length === 1 ? [row('A'), row('B')] : [row('C')], hasMore: requests.length === 1, nextCursor: requests.length === 1 ? 'next' : null }; },
    });
    vm.runInContext(block + '\nglobalThis.testPager = pager;', context);
    await context.testPager.reset({ type: 'PROMO', scrollSeed: 'seed' });
    await context.testPager.loadMore();
    assert.equal(requests[0].body.feedPolicy, swipeVariant ? 'mobile' : undefined);
    if (swipeVariant) {
      assert.deepEqual(Array.from(requests[0].body.servedIds), []);
      assert.deepEqual(Array.from(requests[1].body.servedIds), ['a', 'b']);
      assert.equal(requests[1].body.welcome, true);
    }
  }
});


test('a linked poem opens first and the normal Swipe feed follows it', async () => {
  const client = readFileSync(new URL('../public/scroll.js', import.meta.url), 'utf8');
  const block = client.slice(client.indexOf('const pager = new ScrollFeedPager('), client.indexOf('function restartFeed()'));
  const requests = [];
  const context = vm.createContext({ ScrollFeedPager, swipeVariant: true, contestReading: false, anonymousId: 'reader', auth: { currentUser: null }, sessionVotes: 0, welcomeCalibrated: false, starterSeen: false, feedLook: () => undefined, classicsTest: false, provenTest: null, discover: null, wovenAt: 0, linkedConsumed: false,
    renderCard() {}, loader: { update() {} }, discardReading() {}, closePostDetails() {}, resetSwipeReview() {}, postVariant: false, $: () => ({ replaceChildren() {} }),
    URLSearchParams,
    linkedItemPage: async (id, fetchItem) => { const result = await fetchItem(id); return { newGraphics: [result.item], hasMore: false, nextCursor: null }; },
    api: async (path, body) => {
      requests.push({ path, body });
      if (path.startsWith('contentById')) return { item: row('Linked') };
      return { newGraphics: requests.length === 2 ? [row('A'), row('Linked')] : [row('C')], hasMore: requests.length === 2, nextCursor: requests.length === 2 ? 'mobile:a' : null };
    },
  });
  vm.runInContext(block + '\nglobalThis.testPager = pager;', context);
  await context.testPager.reset({ type: 'PROMO', linkedItemId: 'Linked', scrollSeed: 'seed' });
  assert.equal(context.testPager.hasMore, true);
  await context.testPager.loadMore();
  await context.testPager.loadMore();
  assert.deepEqual(requests.map(request => request.path), ['contentById?id=Linked', 'fetchFiltered', 'fetchFiltered']);
  assert.equal(requests[1].body.cursor, null);
  assert.equal(requests[1].body.linkedItemId, undefined);
  assert.equal(requests[1].body.feedPolicy, 'mobile');
  assert.deepEqual(Array.from(requests[1].body.servedIds), ['linked']);
  assert.equal(requests[2].body.cursor, 'mobile:a');
  assert.deepEqual([...context.testPager.seen], ['linked', 'a', 'c']);
});

test('event reading returns every eligible graphic from only the selected contest, including prior votes', async () => {
  const event = "Button Poetry's Fall 2026 Short Form Contest";
  const eight = content(8).map((item) => ({ ...item, imageType: 'QI', book: '', releaseCatalog: 'Contest', sourceEvent: event }));
  const call = routeHarness([...eight,
    { ...eight[0], imageId: 'spring', sourceEvent: 'Spring contest' },
    { ...eight[0], imageId: 'flagged' }, { ...eight[0], imageId: 'broken', broken: true },
    { ...eight[0], imageId: 'private', imageType: 'FP' }]);
  const request = { eventReading: true, anonId: 'reader', catalog: 'Contest', type: 'QI', event };
  const result = (await call(request)).data;
  assert.equal(result.feedMode, 'event-reading');
  assert.equal(result.collectionSize, 8);
  assert.deepEqual(result.newGraphics.map((r) => r[3]), eight.map((item) => item.imageId));
  assert.ok(result.newGraphics.some((r) => r[3] === 'item-0'), 'prior votes must not remove an item from a reading collection');
  assert.equal((await call({ ...request, event: 'Spring contest' })).data.collectionSize, 1);
  assert.ok(eight.every((item) => item.book === ''), 'reading must not invent book metadata');
});

test('event reading opt-in does not change ordinary or incompatible review requests', async () => {
  const all = content(3).map((item) => ({ ...item, imageType: 'QI', releaseCatalog: 'Contest', sourceEvent: 'Fall contest' }));
  const call = routeHarness(all);
  for (const request of [
    { catalog: 'Contest', type: 'QI', event: 'Fall contest' },
    { eventReading: true, catalog: 'Contest', type: 'QI' },
    { eventReading: true, catalog: 'Contest', type: 'QI', event: 'Fall contest', book: 'Roads' },
  ]) {
    const data = (await call({ ...request, anonId: 'reviewer' })).data;
    assert.equal(data.feedMode, undefined);
    assert.ok(!data.newGraphics.some((r) => r[3] === 'item-0'));
  }
});

test('reading navigation visits all eight once, ends without a refill, and records no skip votes', async () => {
  const appSource = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const q = Array.from({ length: 8 }, (_, i) => ({ id: 'graphic-' + i }));
  const shown = [q[0].id];
  const context = vm.createContext({ eventReadingMode: true, queue: q, idx: 0, currentItem: q[0],
    IS_EMBED_UI: false, isTransitioning: false, historyStack: [], PRELOAD_AHEAD: 2,
    safePreload() {}, renderWhenReady(i) { shown.push(q[i].id); context.currentItem = q[i]; },
    renderEmptyFilterState() { context.currentItem = null; context.ended = true; },
    submitVote() { throw new Error('reading must not record a skip vote'); },
    refillCurrentViewWithRetry() { throw new Error('reading must not refill the completed set'); },
  });
  vm.runInContext(appSource.slice(appSource.indexOf('async function advanceEventReading()'), appSource.indexOf('function setVoteButtonsDisabled(')) +
    appSource.slice(appSource.indexOf('async function onSkip(){'), appSource.indexOf('function onGoBack(){')), context);
  for (let i = 0; i < 8; i++) await context.onSkip();
  assert.deepEqual(shown, q.map((item) => item.id));
  assert.equal(context.ended, true);
  assert.equal(context.historyStack.length, 8);
  assert.equal(context.queue.length, 8, 'retain items for Back navigation');
});


test('winner lane intersects book/year/type and excludes existing votes through the normal API', async () => {
  const base = { book: 'Glandscapes', author: 'Mickie Kennedy', imageType: 'FP' };
  const call = routeHarness([
    { ...base, imageId: 'already-voted' }, { ...base, imageId: 'unseen' },
    { ...base, imageId: 'graphic', imageType: 'QI' },
    { ...base, imageId: 'wrong-author', author: 'Another poet' },
    { imageId: 'other-year', imageType: 'FP', book: 'Smut Psalm', author: 'Josh Tvrdy' },
    { imageId: 'runner', imageType: 'FP', book: 'Both True', author: 'Kristina Percy' },
    { ...base, imageId: 'flagged' }, { ...base, imageId: 'broken', broken: true },
  ], {}, ['already-voted']);
  const body = { anonId: 'test', type: 'FP', bookGroup: 'chapbook-winners', contestYear: '2024', book: 'Glandscapes' };
  const result = (await call(body, { staff: true, email: 'staff@example.com' })).data;
  assert.deepEqual(result.newGraphics.map(row => row[3]), ['unseen']);
  assert.equal(result.domainTotalImages, 2);
  assert.equal(result.domainVotedImagesCount, 1);
  assert.equal((await call(body)).data.newGraphics.length, 0);
  const graphic = (await call({ ...body, type: 'QI' }, {staff: true})).data;
  assert.deepEqual(graphic.newGraphics.map(row => row[3]), ['graphic']);
});


test('compact welcome bootstrap keeps the same top cards and only their ratings', async () => {
  const all = content(36).map((item, index) => ({
    ...item, book: 'Book ' + index, imageType: ['QI', 'INT', 'EXC'][index % 3],
  }));
  const ratings = Object.fromEntries(all.map((item, index) => [
    item.imageId, { total: 10, score: index, movedMe: index, authorExcluded: index === 35 },
  ]));
  ratings.unrelated = { total: 100, score: 10000 };
  const call = routeHarness(all, ratings, ['item-34'], true);
  const request = { anonId: 'startup-test', welcome: true, limit: 12 };
  const full = (await call(request)).data;
  const compact = (await call({ ...request, includeRatingsSummary: false })).data;
  assert.equal(compact.feedMode, 'welcome');
  assert.deepEqual(compact.newGraphics, full.newGraphics);
  const selected = new Set(compact.newGraphics.map(item => item[3]));
  assert.equal(selected.size, 12);
  assert.ok(!selected.has('item-34') && !selected.has('item-35'));
  assert.deepEqual(Object.keys(compact.ratingsSummary).sort(), [...selected].sort());
  for (const id of selected) assert.deepEqual(compact.ratingsSummary[id], full.ratingsSummary[id]);
  assert.equal(Object.keys(full.ratingsSummary).length, 37);
});

test('compact bootstrap without welcome rankings retains its response and vote exclusions', async () => {
  const compact = await routeHarness(undefined, {}, ['item-0'], true)({
    anonId: 'startup-test', limit: 10, includeRatingsSummary: false,
  });
  assert.equal(compact.status, 200);
  assert.equal(compact.data.newGraphics.length, 10);
  assert.ok(compact.data.newGraphics.every(item => item[3] !== 'item-0'));
  assert.equal(compact.data.ratingsSummary, undefined);
});

test('a single graphic carries its light preview; asset sets, text and unsafe URLs do not', () => {
  const row = (type, extra = {}) => {
    const r = ['A', 'T', 'Book', 'id', 'https://example.com/full.png', '', '', type, ''];
    r[17] = extra.assetSet || null;
    if ('preview' in extra) r[19] = extra.preview;
    return r;
  };
  assert.equal(normalizeScrollItem(row('QI', { preview: 'https://example.com/small.png' })).previewUrl, 'https://example.com/small.png');
  assert.equal(normalizeScrollItem(row('QI')).previewUrl, '');
  assert.equal(normalizeScrollItem(row('QI', { preview: 'http://example.com/small.png' })).previewUrl, '');
  assert.equal(normalizeScrollItem(row('EXC', { preview: 'https://example.com/small.png' })).previewUrl, '');
  assert.equal(normalizeScrollItem(row('QI', { preview: 'https://example.com/small.png', assetSet: { assets: [] } })).previewUrl, '');
  assert.equal(normalizeScrollItem(row('QI', { preview: 'https://example.com/small.png' })).mediaUrl, 'https://example.com/full.png');
});

test('book links carry the arrival campaign tags to buttonpoetry.com only', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  const sms = arrivalCampaign('?item=EMAI-FP-NOW-I-ONLY&utm_source=mailchimp&utm_medium=sms&utm_campaign=2026-11_poem-text-rudy', storage);
  assert.deepEqual(sms, { utm_source: 'mailchimp', utm_medium: 'sms', utm_campaign: '2026-11_poem-text-rudy' });
  // A later page in the same visit, without tags in its address, still has them.
  assert.deepEqual(arrivalCampaign('?item=OTHER', storage), sms);
  assert.equal(campaignBookUrl('https://buttonpoetry.com/product/excuse-me-as-i-kiss-the-sky/', sms),
    'https://buttonpoetry.com/product/excuse-me-as-i-kiss-the-sky/?utm_source=mailchimp&utm_medium=sms&utm_campaign=2026-11_poem-text-rudy');
  // Unchanged: other hosts, links that already carry tags, visits without tags, unsafe links.
  assert.equal(campaignBookUrl('https://bit.ly/rudykissthesky', sms), 'https://bit.ly/rudykissthesky');
  assert.equal(campaignBookUrl('https://buttonpoetry.com/product/x/?utm_source=ig', sms), 'https://buttonpoetry.com/product/x/?utm_source=ig');
  assert.equal(campaignBookUrl('https://buttonpoetry.com/product/x/', {}), 'https://buttonpoetry.com/product/x/');
  assert.equal(campaignBookUrl('http://buttonpoetry.com/product/x/', sms), '');
});

test('campaign capture survives storage that throws', () => {
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.deepEqual(arrivalCampaign('?utm_source=mailchimp', blocked), { utm_source: 'mailchimp' });
  assert.deepEqual(arrivalCampaign('?item=X', blocked), {});
});

test('typewriter mode leads Swipe pages with typewriter quote images; other readers are unchanged', async () => {
  const call = routeHarness(undefined, passed);
  const request = { scroll: true, feedPolicy: 'mobile', anonId: 'reader', type: 'PROMO', limit: 3, scrollSeed: 'seed' };
  const plain = (await call(request)).data.newGraphics.map(r => r[3]);
  const first = (await call({ ...request, look: 'typewriter' })).data;
  const ids = first.newGraphics.map(r => r[3]);
  assert.equal(ids.length, 3);
  assert.ok(['item-7', 'item-8', 'item-9'].includes(ids[0]) && ['item-7', 'item-8', 'item-9'].includes(ids[1]));
  assert.equal(new Set(ids).size, 3);
  const second = (await call({ ...request, look: 'typewriter', servedIds: ids })).data.newGraphics.map(r => r[3]);
  assert.ok(['item-7', 'item-8', 'item-9'].includes(second[0]));
  assert.ok(second.every(id => !ids.includes(id)));
  // Lanes (an author or book) never switch to typewriter ordering.
  const lane = (await call({ ...request, type: '', book: 'Roads', look: 'typewriter' })).data.newGraphics.map(r => r[3]);
  assert.deepEqual(lane, (await call({ ...request, type: '', book: 'Roads' })).data.newGraphics.map(r => r[3]));
  assert.equal(plain.length, 3);
});

test('Swipe asks for typewriter mode only when it is on', async () => {
  const client = readFileSync(new URL('../public/scroll.js', import.meta.url), 'utf8');
  assert.match(client, /look: feedLook\(\)/);
  assert.match(client, /window\.ppFeedLook \|\| \(initial\.get\('intro'\) === 'typewriter'/);
});

test('public Swipe discovery leaves out excerpts staff have not passed', async () => {
  const call = routeHarness(undefined, { 'item-3': { staffPublicPass: true } });
  const ids = (await call({ scroll: true, feedPolicy: 'mobile', anonId: 'reader', type: 'PROMO', limit: 12, scrollSeed: 's' })).data.newGraphics.map(r => r[3]);
  assert.deepEqual(ids, ['item-3']);
  const lane = (await call({ scroll: true, feedPolicy: 'mobile', anonId: 'reader', type: '', book: 'Roads', limit: 12, scrollSeed: 's' })).data.newGraphics.map(r => r[3]);
  assert.ok(lane.length > 1, 'filtered lanes keep every excerpt');
});

test('proven-first Swipe (test link) leads with proven pieces and leaves lanes alone', async () => {
  const all = content(30).map((item, i) => ({ ...item, imageType: 'QI', ...(i === 5 ? { poemKey: 'BPP-00005' } : {}) }));
  const ratings = { 'item-3': { total: 2, movedMe: 1, meh: 1, staffMovedMeh: true, staffMoved: true }, 'item-4': { total: 1, movedMe: 1, staffMoved: true } };
  const call = routeHarness(all, ratings);
  const base = { scroll: true, feedPolicy: 'mobile', anonId: 'reader', type: 'PROMO', limit: 3, scrollSeed: 's' };
  const ids = async (body) => (await call(body)).data.newGraphics.map(r => r[3]);
  assert.deepEqual((await ids({ ...base, proven: true })).slice(0, 2).sort(), ['item-3', 'item-5']);
  assert.deepEqual((await ids({ ...base, proven: 'broad' })).sort(), ['item-3', 'item-4', 'item-5']);
  const off = await ids(base);
  assert.notDeepEqual(off.slice().sort(), ['item-3', 'item-4', 'item-5']);
  const lane = await ids({ ...base, type: '', book: 'Roads', proven: true, limit: 12 });
  assert.equal(lane.length, 12, 'book links are not limited to proven pieces');
});

test('starter cards: a new signed-out visitor gets the pool first, one per poet, then the regular feed', async () => {
  const all = [...content(20).map((item, i) => ({ ...item, imageType: 'QI', author: 'Poet ' + (i % 10) }))];
  const pool = { loved: ['item-3', 'item-13'], contest: ['item-5'], social: ['item-7', 'item-17'] };
  const call = routeHarness(all, {}, [], false, pool);
  const request = { scroll: true, feedPolicy: 'mobile', anonId: 'reader', type: 'PROMO', limit: 3, servedIds: [] };
  const first = (await call(request)).data;
  assert.equal(first.feedMode, 'starter');
  const ids = first.newGraphics.map((r) => r[3]);
  // Loved, contest, social: one from each group, three different poets.
  assert.ok(pool.loved.includes(ids[0]) && pool.contest.includes(ids[1]) && pool.social.includes(ids[2]), ids.join());
  // The other loved and social cards share a poet with the ones shown, so the run
  // ends and the regular feed fills in without repeating anything.
  const second = (await call({ ...request, servedIds: ids })).data;
  const next = second.newGraphics.map((r) => r[3]);
  assert.equal(next.length, 3);
  assert.ok(next.every((id) => !ids.includes(id) && !Object.values(pool).flat().includes(id)), next.join());
  // Signed in, a lane, or a visitor who has seen the starter cards: no starter.
  assert.notEqual((await call(request, { email: 'a@example.com' })).data.feedMode, 'starter');
  assert.notEqual((await call({ ...request, starterSeen: true })).data.feedMode, 'starter');
  assert.notEqual((await call({ ...request, author: 'Poet 3', lane: 'poet' })).data.feedMode, 'starter');
});
