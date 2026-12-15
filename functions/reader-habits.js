// Reader habits for the Assign reads progress table (Sam, 9 Dec 2026): each reader's usual vote over the last
// week (generous or tough next to the team) and how many of their votes came faster than anyone can read.
//
// "Too fast" follows the Dec 9 vote-speed review: the time a reader spent on a piece is the gap since their
// previous vote (gaps over 10 minutes start a new sitting and are not timed). A text piece of 40+ words is too
// fast when read above 900 words a minute; anything else (short text, graphics, videos) under 2 seconds.

export const VOTE_VALUES = Object.freeze({ "moved me": 2, like: 1, meh: 0, dislike: -1 });
export const HABIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const SITTING_GAP_MS = 10 * 60 * 1000;
const WORDS_PER_SECOND = 900 / 60;
const MIN_TEXT_WORDS = 40;
const MIN_SECONDS = 2;
const LEAN = 0.2; // how far from the team average a reader's usual vote must be to count as generous or tough
export const MIN_HABIT_VOTES = 20;

const key = (value) => String(value ?? "").trim().toLowerCase();

export function wordCount(text) {
  return String(text || "").split(/\s+/).filter(Boolean).length;
}

// The fewest seconds a careful read of this piece takes.
export function minimumReadSeconds(item) {
  const type = String(item?.imageType || "").toUpperCase();
  const words = type === "EXC" || type === "FP" ? wordCount(item?.excerpt) : 0;
  return words >= MIN_TEXT_WORDS ? words / WORDS_PER_SECOND : MIN_SECONDS;
}

// votes: [{ imageId, voteType, userId, timestamp (ms) }]; readerOf(userId) -> reader key or "" (staff only).
// itemsById: Map lowercase id -> content item. Returns Map reader -> { votes, average, timed, tooFast }.
export function readerHabits(votes, { readerOf, itemsById, nowMs = Date.now(), windowMs = HABIT_WINDOW_MS }) {
  const since = nowMs - windowMs;
  const reads = [];
  for (const vote of votes) {
    const time = Number(vote.timestamp) || 0;
    const value = VOTE_VALUES[key(vote.voteType)];
    const reader = readerOf(vote.userId);
    if (!reader || value === undefined || time < since) continue;
    reads.push({ reader, time, value, id: key(vote.imageId) });
  }
  return habitsFromReads(reads, { minimumSeconds: (id) => minimumReadSeconds(itemsById.get(id)) });
}

// The shared core, so contest reads and any other tool's reads are judged by the same speed rule.
// reads: [{ reader, id, value, time (ms) }]; minimumSeconds(id) -> fewest seconds a careful read of that piece takes.
export function habitsFromReads(reads, { minimumSeconds }) {
  const byReader = new Map();
  for (const read of reads) {
    if (!read.reader || !Number.isFinite(read.value)) continue;
    if (!byReader.has(read.reader)) byReader.set(read.reader, []);
    byReader.get(read.reader).push({ time: Number(read.time) || 0, value: read.value, id: read.id });
  }
  const out = new Map();
  for (const [reader, list] of byReader) {
    list.sort((a, b) => a.time - b.time);
    let timed = 0;
    let tooFast = 0;
    for (let i = 1; i < list.length; i++) {
      if (!list[i].time || !list[i - 1].time) continue;
      const gap = list[i].time - list[i - 1].time;
      if (gap > SITTING_GAP_MS) continue;
      timed++;
      if (gap / 1000 < minimumSeconds(list[i].id)) tooFast++;
    }
    out.set(reader, { votes: list.length, average: list.reduce((s, v) => s + v.value, 0) / list.length, timed, tooFast });
  }
  return out;
}

// Contest reads (Prelims Yes / Maybe / No): a reader's "usual vote" is their Yes rate, Maybe counting half.
export const CONTEST_DECISION_VALUES = Object.freeze({ yes: 1, maybe: 0.5, no: 0 });
// On that 0-1 scale, a reader 0.1 (ten points of Yes rate) from the team is generous or tough.
export const CONTEST_LEAN = 0.1;

// The fewest seconds a careful read of a contest poem takes (same rule as a text piece in Poetry Please).
export function minimumTextSeconds(text) {
  const words = wordCount(text);
  return words >= MIN_TEXT_WORDS ? words / WORDS_PER_SECOND : MIN_SECONDS;
}

// One reader's notes as shown wherever assignments are made: how many reads, usual vote, generous/tough, too-fast share.
export function habitNote(habit, team, lean = LEAN) {
  if (!habit || habit.votes < MIN_HABIT_VOTES) return { reads: habit?.votes || 0 };
  return { reads: habit.votes, usualVote: Math.round(habit.average * 100) / 100, leaning: leaning(habit, team, lean),
    tooFastShare: habit.timed ? Math.round(habit.tooFast / habit.timed * 100) : 0, timedReads: habit.timed };
}

// The team's average vote over the same votes, weighting every vote equally.
export function teamAverage(habits) {
  let sum = 0;
  let count = 0;
  for (const h of habits.values()) { sum += h.average * h.votes; count += h.votes; }
  return count ? sum / count : 0;
}

export function leaning(habit, team, lean = LEAN) {
  if (!habit || habit.votes < MIN_HABIT_VOTES) return "";
  if (habit.average >= team + lean) return "generous";
  if (habit.average <= team - lean) return "tough";
  return "middle";
}
