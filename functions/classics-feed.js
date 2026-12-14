import { createHash } from 'node:crypto';

// Public-domain classics in Swipe (Sam, Dec 3 2026). A small set of pre-1931
// poems (functions/classics.json, built by scripts/dispenser-pool/build-classics-mix.js)
// is mixed into the default Swipe feed: one card in CLASSICS_EVERY, never two
// in a row. Votes go through the normal /vote route under PD- ids. Classics are
// not content items, so book, author, outreach and contest scores (which all
// join votes to content) never see them.
//
// Rest rule (Sam: "they can go into rest after 1-3 low ranked votes ... we can
// re-air them"): a classic rests after 2 low votes (Meh or Dislike) unless its
// Love/Like votes outnumber them, or after a Dislike with no Love/Like yet.
// Since Dec 9 the public Swipe card has only Love, so low votes are rare; a
// classic also rests once it has been shown SHOWS_WITHOUT_LOVE times since its
// last rest without a single Love or Like. The server counts showings.
// It re-airs after REST_DAYS with a fresh count; the second rest retires it.

export const CLASSICS_EVERY = 10;
export const REST_DAYS = 30;
export const SHOWS_WITHOUT_LOVE = 30;
export const CLASSIC_PREFIX = 'PD-';
const DAY_MS = 24 * 60 * 60 * 1000;

const keyOf = value => String(value || '').trim().toLowerCase();
const order = (seed, id) => createHash('sha256').update(String(seed).slice(0, 80) + '|' + keyOf(id)).digest('hex');

export function isClassicId(id) {
  return keyOf(id).startsWith(CLASSIC_PREFIX.toLowerCase());
}

// classics.json -> content-shaped items that mapToArr turns into feed rows.
export function classicsFromJson(json) {
  return (json?.poems || []).map(p => ({
    imageId: CLASSIC_PREFIX + String(p.id || '').replace(/^pd-/i, ''),
    imageType: 'FP',
    title: String(p.title || ''),
    author: String(p.author || ''),
    excerpt: String(p.text || ''),
    book: String(p.source || ''),
    bookRelation: 'classic',
  })).filter(item => item.imageId.length > CLASSIC_PREFIX.length && item.excerpt);
}

function counts(rating = {}) {
  const good = Number(rating.likes || 0) + Number(rating.movedMe || 0);
  const dislikes = Number(rating.dislikes || 0);
  const low = dislikes + Number(rating.meh || 0);
  return { good, low, dislikes };
}

export function shouldRest({ good, low, dislikes, shown = 0 }) {
  return (low >= 2 && low > good) || (dislikes >= 1 && good === 0)
    || (shown >= SHOWS_WITHOUT_LOVE && good === 0);
}

// `rating` is the poem's all-time ratingsSummary entry; `state` its saved rest
// record { rests, restUntil, base: {good, low, dislikes, shown} } (counts when it
// last rested); `shown` how many times the server has put it on a page.
// Returns { show, update } where update is a new record to save, if any.
export function classicStatus(rating, state = {}, nowMs = Date.now(), shown = 0) {
  const rests = Number(state.rests || 0);
  if (state.retired || rests >= 2) return { show: false, update: null };
  if (Number(state.restUntil || 0) > nowMs) return { show: false, update: null };
  const all = { ...counts(rating), shown: Number(shown) || 0 };
  const base = state.base || {};
  const round = { good: all.good - (base.good || 0), low: all.low - (base.low || 0),
    dislikes: all.dislikes - (base.dislikes || 0), shown: all.shown - (base.shown || 0) };
  if (!shouldRest(round)) return { show: true, update: null };
  const next = rests + 1;
  return {
    show: false,
    update: next >= 2
      ? { rests: next, retired: true, restedAtMs: nowMs, base: all }
      : { rests: next, restUntil: nowMs + REST_DAYS * DAY_MS, restedAtMs: nowMs, base: all },
  };
}

function ratingFor(ratingsSummary, id) {
  return ratingsSummary?.[id] || ratingsSummary?.[keyOf(id)] || {};
}

// Inserts classics into a mobile Swipe page. A card lands at every
// CLASSICS_EVERY-th position of the session (or at card `at`, then every
// CLASSICS_EVERY after it; new visitors' starter run uses at = 4) (servedIds counts what was shown),
// so classics never sit next to each other. Skips classics the reader voted on
// or already saw, and resting or retired ones. `shownCounts` maps id -> times
// shown. Returns { page, updates, shown } where shown lists the classics placed.
export function mixClassics(page, { classics = [], ratingsSummary = {}, restState = {}, shownCounts = {}, votedIds = new Set(),
  servedIds = [], limit = 3, seed = '', every = CLASSICS_EVERY, at = every, nowMs = Date.now() } = {}) {
  const updates = {};
  const items = page?.items || [];
  if (!classics.length || !items.length) return { page, updates, shown: [] };
  const size = Math.max(1, Math.min(24, Math.floor(Number(limit)) || 3));
  const served = (Array.isArray(servedIds) ? servedIds : []).filter(id => typeof id === 'string');
  const seen = new Set(served.map(keyOf));
  const waiting = [];
  for (const item of classics) {
    const status = classicStatus(ratingFor(ratingsSummary, item.imageId), restState[item.imageId], nowMs, shownCounts[item.imageId]);
    if (status.update) updates[item.imageId] = status.update;
    if (!status.show || votedIds.has(keyOf(item.imageId)) || seen.has(keyOf(item.imageId))) continue;
    waiting.push(item);
  }
  if (!waiting.length) return { page, updates, shown: [] };
  waiting.sort((a, b) => order(seed, a.imageId).localeCompare(order(seed, b.imageId)));
  const regular = items.slice();
  const out = [];
  for (let i = 0; i < size && (regular.length || waiting.length); i += 1) {
    const slot = (served.length + i) % every === (Math.max(1, Math.min(every, Number(at) || every)) - 1);
    if (slot && waiting.length) out.push(waiting.shift());
    else if (regular.length) out.push(regular.shift());
    else break;
  }
  const placed = out.filter(item => item.bookRelation === 'classic').map(item => item.imageId);
  if (!placed.length) return { page, updates, shown: [] };
  const hasMore = Boolean(page.hasMore) || regular.length > 0;
  return {
    page: { ...page, items: out, hasMore, nextCursor: hasMore ? 'mobile:' + keyOf(out.at(-1).imageId) : null },
    updates,
    shown: placed,
  };
}
