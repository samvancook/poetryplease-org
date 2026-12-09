// Poet discovery in Swipe (Sam, 9 Dec 2026: "Find your next favorite poet").
//
// weaveLovedPoet: every WEAVE_EVERY cards, swap the last card of a page for a
// piece by a poet the reader loved earlier (on this device), so the feed keeps
// coming back to poets they like without them asking. Pure; tested in
// poet-discovery.test.js.

import { heldForStaffRead } from './staff-public-pass.js';
import { EXCERPTS_NEED_STAFF_PASS } from './swipe-feed.js';

export const WEAVE_EVERY = 6;
const keyOf = (value) => String(value || '').trim().toLowerCase();

export function weaveLovedPoet(items, { pool = [], lovedPoets = [], servedIds = [], wovenAt = 0,
  votedIds = new Set(), ratingsSummary = {}, seed = '' } = {}) {
  const poets = (Array.isArray(lovedPoets) ? lovedPoets : []).filter((name) => typeof name === 'string' && name.trim()).slice(0, 12);
  const served = Array.isArray(servedIds) ? servedIds.length : 0;
  if (!items?.length || !poets.length || served - (Number(wovenAt) || 0) < WEAVE_EVERY) return { items, woven: [] };
  const wanted = new Map(poets.map((name, index) => [keyOf(name), index]));
  const skip = new Set([...(servedIds || []), ...items.map((item) => item.imageId)].map(keyOf));
  const candidates = pool.filter((item) => {
    const id = keyOf(item.imageId);
    const rating = ratingsSummary[id] || ratingsSummary[item.imageId] || {};
    return wanted.has(keyOf(item.author)) && !skip.has(id) && !votedIds.has(id)
      && !rating.authorExcluded && rating.staffDiscoveryDemoted !== true
      && !(EXCERPTS_NEED_STAFF_PASS && heldForStaffRead(item, rating));
  });
  if (!candidates.length) return { items, woven: [] };
  // Prefer the most recently loved poet, then well-liked pieces; a small
  // seeded shuffle among the top few keeps it from always picking the same one.
  const scored = candidates.map((item) => {
    const rating = ratingsSummary[keyOf(item.imageId)] || ratingsSummary[item.imageId] || {};
    const recency = wanted.get(keyOf(item.author));
    return { item, score: -recency * 2 + Number(rating.movedMe || 0) * 0.5 + Number(rating.score || 0) * 0.1 };
  }).sort((a, b) => b.score - a.score).slice(0, 5);
  let hash = 0;
  for (const ch of String(seed) + served) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const pick = scored[hash % scored.length].item;
  const next = [...items.slice(0, -1), pick];
  return { items: next, woven: [{ id: pick.imageId, poet: pick.author }] };
}
