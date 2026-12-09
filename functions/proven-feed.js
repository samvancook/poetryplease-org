// Proven-first Swipe (Sam, 9 Dec 2026: "swipe could show very little.u proven
// work.if someone isn't coming in from a deep/guided link").
//
// Plain Swipe (no book, poet, lane, contest or shared-item context) shows only
// proven pieces, with one test card every PROVEN_TEST_EVERY cards so new work
// still gets seen. Deep and guided links are untouched: index.js applies this
// only to default discovery, never to discovery lanes or filtered feeds.
//
// OFF by default. Switch on for everyone with PROVEN_SWIPE = true. Until then a
// device can try it with /posts-swipe?proven=1 (or ?proven=broad for the wider
// definition); ?proven=0 turns it off on that device.
import { paginateMobileFeed } from './swipe-feed.js';

export const PROVEN_SWIPE = false;
// Which pieces count as proven. Swap the value to change the definition:
//   'social-or-moved-meh'  posted on social and did at least typical for its
//                          poem, OR staff gave it a Moved Me and a Meh and no
//                          Dislike (about 2,399 public pieces, 79 poets).
//   'social-or-moved'      social at least typical, OR any staff Moved Me and
//                          no Dislike (about 3,495 pieces, 114 poets).
export const PROVEN_DEFINITION = 'social-or-moved-meh';
export const PROVEN_DEFINITIONS = ['social-or-moved-meh', 'social-or-moved'];
// One card in this many is an unproven test card.
export const PROVEN_TEST_EVERY = 10;

const keyOf = value => String(value || '').trim().toLowerCase();
const poemKeyOf = value => String(value || '').trim().toUpperCase();

// Poem keys whose social posts did at least typical on average (mean lift >= 0;
// lift compares a post with the 30 posts nearest it in time on its platform).
// YouTube posts have no Catalog link, so they reach a poem through the PP video
// that carries the same youtubeId.
export function socialProvenPoemKeys(posts = [], content = []) {
  const youtubeKey = new Map();
  for (const item of content) {
    if (item?.youtubeId && item?.poemKey) youtubeKey.set(String(item.youtubeId).trim(), poemKeyOf(item.poemKey));
  }
  const lifts = new Map();
  for (const post of posts) {
    if (post?.lift === null || post?.lift === undefined || !Number.isFinite(Number(post.lift))) continue;
    let key = poemKeyOf(post.poemKey);
    if (!key && post.platform === 'youtube') key = youtubeKey.get(String(post.postId || '').trim()) || '';
    if (!key) continue;
    const entry = lifts.get(key) || { sum: 0, count: 0 };
    entry.sum += Number(post.lift);
    entry.count += 1;
    lifts.set(key, entry);
  }
  const proven = new Set();
  for (const [key, { sum, count }] of lifts) if (sum / count >= 0) proven.add(key);
  return proven;
}

export function isProven(item, rating = {}, socialKeys = new Set(), definition = PROVEN_DEFINITION) {
  if (socialKeys.has(poemKeyOf(item?.poemKey))) return true;
  return definition === 'social-or-moved' ? rating.staffMoved === true : rating.staffMovedMeh === true;
}

// Which definition a request asks for, or null when proven-first is off for it.
export function provenRequest(bodyValue, { forEveryone = PROVEN_SWIPE, definition = PROVEN_DEFINITION } = {}) {
  if (bodyValue === false || bodyValue === '0') return null;
  if (bodyValue === 'broad') return 'social-or-moved';
  if (PROVEN_DEFINITIONS.includes(bodyValue)) return bodyValue;
  if (bodyValue === true || bodyValue === '1' || forEveryone) return definition;
  return null;
}

// Same paging as paginateMobileFeed, run on the proven pieces, with test cards
// from the rest at every PROVEN_TEST_EVERY-th card of the session. When proven
// pieces run out, the rest fill the page so Swipe never just stops.
export function paginateProvenFeed(items, { ratingsSummary = {}, socialKeys = new Set(), definition = PROVEN_DEFINITION,
  testEvery = PROVEN_TEST_EVERY, servedIds = [], limit = 12, ...options } = {}) {
  const proven = [];
  const rest = [];
  for (const item of items) {
    const rating = ratingsSummary[keyOf(item.imageId)] || ratingsSummary[item.imageId] || {};
    (isProven(item, rating, socialKeys, definition) ? proven : rest).push(item);
  }
  const size = Math.max(1, Math.min(24, Math.floor(Number(limit)) || 12));
  const before = Array.isArray(servedIds) ? servedIds.length : 0;
  const testAt = new Set();
  for (let i = 0; i < size; i += 1) if (testEvery > 0 && (before + i + 1) % testEvery === 0) testAt.add(i);
  const shared = { ...options, ratingsSummary, servedIds };
  const empty = { items: [], hasMore: false };
  const main = size - testAt.size > 0 ? paginateMobileFeed(proven, { ...shared, limit: size - testAt.size }) : empty;
  const testCount = size - main.items.length;
  const test = testCount > 0 ? paginateMobileFeed(rest, { ...shared, limit: testCount, welcomeItems: [] }) : empty;
  const out = [];
  let m = 0;
  let t = 0;
  for (let i = 0; i < size; i += 1) {
    const fromTest = testAt.has(i) || m >= main.items.length;
    if (fromTest && t < test.items.length) out.push({ ...test.items[t++], provenTest: true });
    else if (m < main.items.length) out.push(main.items[m++]);
    else if (t < test.items.length) out.push({ ...test.items[t++], provenTest: true });
  }
  const hasMore = main.hasMore || test.hasMore || m < main.items.length || t < test.items.length;
  return {
    items: out,
    hasMore,
    feedMode: (main.items.length ? main.feedMode : test.feedMode) || 'mobile',
    proven: definition,
    nextCursor: hasMore && out.length ? 'mobile:' + keyOf(out.at(-1).imageId) : null,
  };
}
