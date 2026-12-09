// Which staff-read pieces may appear in public discovery (Sam, 9 Dec 2026).
//
// Applied to excerpts (EXC): an excerpt goes public only once at least one
// staff member has read it, nobody on staff disliked it, and its staff votes
// sit at or above each reader's own usual vote. Readers use the buttons very
// differently (some tap Moved Me a third of the time, some never), so each
// vote is compared with that reader's habit rather than taken at face value.
// Pure; tested in staff-public-pass.test.js.

const VALUE = { "moved me": 2, movedme: 2, moved_me: 2, like: 1, meh: 0, dislike: -1 };

// latest: Map(itemId -> Map(person -> { value })), as latestStaffReviews builds.
export function staffPublicPassIds(latest) {
  const byPerson = new Map();
  for (const reviews of latest.values()) {
    for (const [person, { value }] of reviews) {
      if (!(value in VALUE)) continue;
      if (!byPerson.has(person)) byPerson.set(person, []);
      byPerson.get(person).push(VALUE[value]);
    }
  }
  const habit = new Map();
  for (const [person, values] of byPerson) {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const spread = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length) || 1;
    habit.set(person, { mean, spread });
  }
  const passing = new Set();
  for (const [id, reviews] of latest) {
    let sum = 0;
    let count = 0;
    let disliked = false;
    for (const [person, { value }] of reviews) {
      if (!(value in VALUE)) continue;
      if (VALUE[value] === -1) disliked = true;
      const { mean, spread } = habit.get(person);
      sum += (VALUE[value] - mean) / spread;
      count += 1;
    }
    if (count && !disliked && sum / count >= 0) passing.add(id);
  }
  return passing;
}

// The public-discovery rule for one item: only excerpts are held back.
export function heldForStaffRead(item, rating = {}) {
  return String(item?.imageType || "").toUpperCase() === "EXC" && rating.staffPublicPass !== true;
}

// Staff vote shapes used by proven-first Swipe (proven-feed.js), per item id:
// movedMeh = at least one Moved Me and one Meh, no Dislike (Sam's "some Moved Me,
// some disagreement" hypothesis); moved = at least one Moved Me, no Dislike.
export function staffVoteShapes(latest) {
  const movedMeh = new Set();
  const moved = new Set();
  for (const [id, reviews] of latest) {
    let lovedBy = 0;
    let mehBy = 0;
    let disliked = false;
    for (const { value } of reviews.values()) {
      if (VALUE[value] === 2) lovedBy += 1;
      else if (VALUE[value] === 0) mehBy += 1;
      else if (VALUE[value] === -1) disliked = true;
    }
    if (disliked || !lovedBy) continue;
    moved.add(id);
    if (mehBy) movedMeh.add(id);
  }
  return { movedMeh, moved };
}
