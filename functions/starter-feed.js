import { createHash } from 'node:crypto';

// Starter cards for new Swipe visitors (Sam, 14 Dec 2026: "Build it and turn it on").
// Before this, every signed-out visitor got the same first cards, picked only by
// our own vote scores, with some poets twice. Now a new visitor's first 10 cards
// (plain Swipe only: no book, poet, lane, shared-item or typewriter feed) come from
// a small pool in functions/starter-cards.json, in this pattern:
//   1 loved, 2 contest winner, 3 did well on social, 4 classic (classics-feed.js),
//   5 contest, 6 social, 7 loved, 8 contest, 9 social, 10 loved
// shuffled within each group per visitor, never the same poet twice. From card 11
// the visitor gets the proven-first feed (proven-feed.js). After the browser has
// shown card 10 it sends starterSeen, and later visits use the regular feed.
//
// OFF SWITCH: set STARTER_SWIPE = false. The feed then goes back to what it was
// before (classics at card 10, welcome order for signed-out visitors).
export const STARTER_SWIPE = true;
// The classic sits at this card (1-based) and then every CLASSICS_EVERY cards.
export const STARTER_CLASSIC_AT = 4;
// Regular (non-classic) starter cards, in order. With the classic at 4 that makes 10.
export const STARTER_PATTERN = ['loved', 'contest', 'social', 'contest', 'social', 'loved', 'contest', 'social', 'loved'];

const keyOf = value => String(value || '').trim().toLowerCase();
const poetOf = item => String(item?.author || '').trim().toLowerCase();
const order = (seed, id) => createHash('sha256').update(String(seed).slice(0, 80) + '|' + keyOf(id)).digest('hex');

export function starterPoolFromJson(json = {}) {
  const groups = {};
  for (const name of ['loved', 'contest', 'social']) {
    groups[name] = (Array.isArray(json[name]) ? json[name] : []).map(id => String(id || '').trim()).filter(Boolean);
  }
  return groups;
}

// Whether this request gets starter cards: a signed-out visitor on plain Swipe who
// has not seen them yet and is still in the first part of the session.
export function wantsStarter({ on = STARTER_SWIPE, mobileFeed, defaultDiscovery, discoveryLane, signedIn, starterSeen, look, servedCount = 0 } = {}) {
  return Boolean(on && mobileFeed && defaultDiscovery && !discoveryLane && !signedIn && !starterSeen
    && look !== 'typewriter' && servedCount < STARTER_PATTERN.length + 1);
}

// Picks the next starter cards for one page. `items` is the visitor's eligible
// feed pool (visible, not voted); `servedIds` what this session already showed;
// `servedPoets` the poets (lower-case) of the cards already shown.
// Returns the starter items for this page (possibly fewer than `limit`) and
// whether the starter run is over.
export function pickStarterCards(items, { groups = {}, servedIds = [], ratingsSummary = {}, servedPoets = [], limit = 3, seed = '' } = {}) {
  const served = (Array.isArray(servedIds) ? servedIds : []).filter(id => typeof id === 'string').map(keyOf);
  const seen = new Set(served);
  const eligible = new Map();
  for (const item of items) {
    const id = keyOf(item.imageId);
    const rating = ratingsSummary[id] || ratingsSummary[item.imageId] || {};
    if (!id || seen.has(id) || rating.authorExcluded || rating.staffDiscoveryDemoted) continue;
    eligible.set(id, item);
  }
  const groupOf = new Map();
  for (const [name, ids] of Object.entries(groups)) for (const id of ids) groupOf.set(keyOf(id), name);
  // Starter cards already shown decide where in the pattern this page starts.
  const done = served.filter(id => groupOf.has(id)).length;
  const usedPoets = new Set([...servedPoets].map(keyOf).filter(Boolean));
  const queues = {};
  for (const [name, ids] of Object.entries(groups)) {
    queues[name] = ids.map(keyOf).filter(id => eligible.has(id))
      .sort((a, b) => order(seed, a).localeCompare(order(seed, b)));
  }
  const take = (name) => {
    const queue = queues[name] || [];
    while (queue.length) {
      const item = eligible.get(queue.shift());
      if (!item || usedPoets.has(poetOf(item))) continue;
      return item;
    }
    return null;
  };
  const picked = [];
  let slot = done;
  while (picked.length < limit && slot < STARTER_PATTERN.length) {
    const wanted = STARTER_PATTERN[slot];
    // A group that has run dry borrows from the others so the run keeps its length.
    const item = take(wanted) || take('loved') || take('contest') || take('social');
    slot += 1;
    if (!item) continue;
    usedPoets.add(poetOf(item));
    picked.push({ ...item, starter: wanted });
  }
  return { items: picked, finished: slot >= STARTER_PATTERN.length };
}
