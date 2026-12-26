// Assigned staff reads for a bucket of Poetry Please content (for example the
// current and next catalogs). Modeled on the contest Finals assign form: list
// emails, the reads an item still needs are split across them, nobody gets an
// item they already voted on, and the admin sees a preview before anything is
// saved or emailed. Assignments are advisory: any vote counts, and an item
// that reaches the target from other votes drops out of everyone's queue.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { centralWallTime } from "./contest-invite-series.js";

export const READ_ASSIGNMENT_TARGET = 5;
// Sam's rule (Dec 2 2026): 3 reads for backlist, 5 for things in 2026 and beyond.
export const BACKLIST_READ_TARGET = 3;
export const ERA_TARGET = "era";
export function eraTarget(releaseCatalog) {
  const year = Number((/\b(20\d\d)\b/.exec(String(releaseCatalog || "")) || [])[1] || 0);
  return year >= 2026 ? READ_ASSIGNMENT_TARGET : BACKLIST_READ_TARGET;
}
export const READ_ASSIGNMENT_MAX_READERS = 20;
export const READ_ASSIGNMENT_URL = "https://poetryplease.org/my-reads.html";

const key = (value) => String(value ?? "").trim().toLowerCase();

export function normalizeEmailList(value) {
  const list = Array.isArray(value) ? value : String(value || "").split(/[\s,;]+/);
  return [...new Set(list.map(key).filter((email) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)))];
}

// Next season after a "Fall 2026" / "Spring 2027" label.
export function nextCatalog(catalog) {
  const match = /^(Spring|Fall)\s+(\d{4})$/.exec(String(catalog || "").trim());
  if (!match) return "";
  return match[1] === "Fall" ? `Spring ${Number(match[2]) + 1}` : `Fall ${match[2]}`;
}

// "Top books": the anchor tier from the Calendar Command Center backlist tier
// refresh (button-calendar-command-center docs/backlist-history-refresh-2026-10-02.md):
// the three unchanged anchors plus the twelve new anchors (handoff item 2.1, which
// the Dec 1 hand back records as approved Oct 9-10). The Future is left out: the
// Oct 11 limited-edition fold moved it to soft. The 19 tier moves from 2021-22
// history (Oct 11) live only in Command Center project files and are not reflected.
// Command Center owns tiers; update this list from there, never by judgement here.
export const TOP_BOOKS = Object.freeze([
  "Wild/Hurt", "Shapeshifter", "Forgotten Necessities",
  "Helium", "I'll Fly Away", "Forgive Yourself These Tiny Acts of Self Destruction",
  "You Better Be Lightning", "What I Learned from the Trees", "Afterwards",
  "Swallowtail", "BUTCHER", "Excuse Me As I Kiss The Sky", "Sweet, Young, & Worried",
  "If My Body Could Speak", "Nothing Is Okay",
]);
// A fixed list of items picked by measurement rather than by book. Short full poems:
// full poems that fit one typical Swipe phone screen (Dec 2 2026 sizing work).
export const SHORT_FULL_POEM_IDS = Object.freeze(
  JSON.parse(readFileSync(new URL("./short-full-poems-swipe-fit.json", import.meta.url), "utf8")).itemIds);
// Top books, targeted: a fixed list inside the Top books where a read decides something
// (proven-on-social poems with no PP votes, early hits to confirm, one unread item per
// never-posted poem; early stinkers left out). Built Dec 2 2026 from the Command Center's
// Performance Hub poem scores; see the note in the JSON file.
export const TOP_BOOKS_TARGETED_IDS = Object.freeze(
  JSON.parse(readFileSync(new URL("./top-books-targeted.json", import.meta.url), "utf8")).itemIds);
export const BOOK_GROUPS = Object.freeze({
  "top-books": { label: "Top books", description: "Command Center anchor tier", books: TOP_BOOKS },
  "top-books-targeted": { label: "Top books, targeted", description: "Top-book items where a read decides something",
    itemIds: TOP_BOOKS_TARGETED_IDS },
  "short-full-poems": { label: "Short full poems", description: "Full poems that fit one phone screen in Swipe",
    itemIds: SHORT_FULL_POEM_IDS },
  // The lanes of Staff review priorities (Dec 4 2026). Their pieces change with the season, so the server
  // fills them in from the staff review queue when the group is picked.
  "lane-video-excerpts": { label: "Staff review: Video excerpts", description: "The Video excerpts lane of Staff review priorities",
    lane: "videoExcerpts" },
  "lane-new-full-poems": { label: "Staff review: New full poems", description: "The New full poems lane of Staff review priorities",
    lane: "fullPoems" },
  "lane-frontlist": { label: "Staff review: Frontlist marketing", description: "The Frontlist marketing lane of Staff review priorities",
    lane: "frontlist" },
  // Very short excerpts for a quality check (Sam, Dec 9 2026): weed out broken fragments and find the few short
  // gems. Tiers by word count, shortest (most often broken) first; built from the live excerpts when picked.
  "short-excerpts-1-6": { label: "Short excerpts: 1–6 words", description: "Live excerpts of 1 to 6 words, for a quality check",
    excerptWords: [1, 6] },
  "short-excerpts-7-10": { label: "Short excerpts: 7–10 words", description: "Live excerpts of 7 to 10 words, for a quality check",
    excerptWords: [7, 10] },
  "short-excerpts-11-13": { label: "Short excerpts: 11–13 words", description: "Live excerpts of 11 to 13 words, for a quality check",
    excerptWords: [11, 13] },
  "short-excerpts-14-16": { label: "Short excerpts: 14–16 words", description: "Live excerpts of 14 to 16 words, for a quality check",
    excerptWords: [14, 16] },
});

// Ids of the live excerpts whose text has between min and max words (inclusive).
export function shortExcerptIds(items, [min, max]) {
  const ids = [];
  for (const item of items) {
    if (String(item?.imageType || "").trim().toUpperCase() !== "EXC") continue;
    const words = String(item.excerpt || "").split(/\s+/).filter(Boolean).length;
    if (words >= min && words <= max) ids.push(item.imageId);
  }
  return ids;
}
const bookKey = (value) => String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Items in the chosen catalogs (or, with `books`, the chosen books, or with `itemIds` + `label`,
// exactly those items) that have fewer than `target` votes.
// `ratings` is the ratings summary ({ [imageId]: { total } }).
// `target` is a number, or ERA_TARGET for 3 on backlist and 5 on 2026+ (by release catalog).
// `pendingByItem` maps item id -> number of open assigned reads already waiting.
export function readBucketItems(items, ratings, { catalogs = [], books = null, itemIds = null, label = "", target = READ_ASSIGNMENT_TARGET, catalogMatches, pendingByItem = new Map() }) {
  const bookByKey = books ? new Map(books.map((book) => [bookKey(book), book])) : null;
  const idSet = itemIds ? new Set(itemIds.map(key)) : null;
  const groups = idSet ? [label] : books || catalogs;
  const lowerRatings = new Map(Object.entries(ratings || {}).map(([id, value]) => [key(id), value]));
  const rows = [];
  const seen = new Set();
  for (const item of items) {
    const id = key(item.imageId);
    if (!id || seen.has(id)) continue;
    const catalog = idSet ? (idSet.has(id) ? label : "")
      : bookByKey ? bookByKey.get(bookKey(item.book)) : catalogs.find((value) => catalogMatches(item.releaseCatalog, value));
    if (!catalog) continue;
    const type = String(item.imageType || "").trim().toUpperCase();
    if (type === "BC") continue; // book covers are not read for votes
    seen.add(id);
    const votes = Number(lowerRatings.get(id)?.total || 0);
    const itemTarget = target === ERA_TARGET ? eraTarget(item.releaseCatalog) : target;
    if (votes >= itemTarget) continue;
    const pending = pendingByItem.get(id) || 0;
    rows.push({ id: item.imageId, key: id, type, title: item.title || "", author: item.author || "",
      book: item.book || "", catalog, votes, pending, target: itemTarget, needed: Math.max(0, itemTarget - votes - pending) });
  }
  rows.sort((a, b) => a.votes - b.votes || groups.indexOf(a.catalog) - groups.indexOf(b.catalog)
    || a.book.localeCompare(b.book) || a.title.localeCompare(b.title) || a.key.localeCompare(b.key));
  return rows;
}

// Split the reads each item still needs across the readers. Each reader gets
// at most one read of an item, never one they voted on or already hold, and
// the work stays as even as possible. `cap` limits each reader's new reads.
// readers: [{ email, votedIds: Set<lowercase id>, heldIds: Set<lowercase id> }]
export function planReadAssignments(bucket, readers, { cap = 0 } = {}) {
  const limit = Number(cap) > 0 ? Math.floor(Number(cap)) : Infinity;
  const plan = readers.map((reader) => ({ email: reader.email, itemIds: [] }));
  let unplaced = 0;
  let unplacedItems = 0;
  for (const row of bucket) {
    let placed = 0;
    for (let slot = 0; slot < row.needed; slot++) {
      let best = -1;
      for (let i = 0; i < readers.length; i++) {
        const reader = readers[i];
        if (plan[i].itemIds.length >= limit) continue;
        if (reader.votedIds.has(row.key) || reader.heldIds.has(row.key)) continue;
        if (plan[i].itemIds.includes(row.id)) continue;
        if (best === -1 || plan[i].itemIds.length < plan[best].itemIds.length) best = i;
      }
      if (best === -1) break;
      plan[best].itemIds.push(row.id);
      placed++;
    }
    if (placed < row.needed) {
      unplaced += row.needed - placed;
      unplacedItems++;
    }
  }
  return { readers: plan, unplaced, unplacedItems,
    assigned: plan.reduce((sum, reader) => sum + reader.itemIds.length, 0) };
}

export function planDigest(plan) {
  return createHash("sha256").update(JSON.stringify(plan.readers.map((r) => [r.email, r.itemIds]))).digest("hex").slice(0, 32);
}

// Where one assigned read stands now. `targets` (lowercase id -> votes needed) overrides `target`.
export function readStatus(itemId, { votedIds, ratings, target = READ_ASSIGNMENT_TARGET, targets, liveIds }) {
  const id = key(itemId);
  if (votedIds.has(id)) return "done";
  if (liveIds && !liveIds.has(id)) return "gone"; // retired, flagged or broken since
  const votes = Number(ratings?.[id]?.total || 0);
  return votes >= (targets?.get(id) ?? target) ? "covered" : "open";
}

// users: [{ uid, email, status, ... }]. `staff` is who can be assigned and emailed now; `all` also keeps inactive
// and former accounts, so the votes they already cast still count. An active staff account wins a shared email.
export function splitReaderAccounts(users, isStaff) {
  const staff = new Map();
  const all = new Map();
  for (const user of users) {
    const email = key(user.email);
    if (!email) continue;
    const account = { uid: user.uid, email };
    if (user.status !== "disabled" && isStaff(user)) staff.set(email, account);
    if (!all.has(email)) all.set(email, account);
  }
  for (const [email, account] of staff) all.set(email, account);
  return { staff, all };
}

export function summarizeReader(itemIds, context) {
  const counts = { assigned: itemIds.length, done: 0, open: 0, covered: 0, gone: 0 };
  const open = [];
  for (const id of itemIds) {
    const status = readStatus(id, context);
    counts[status]++;
    if (status === "open") open.push(id);
  }
  return { ...counts, openIds: open };
}

// Take a reader's open reads off their lists. docs: that reader's [{ id, itemIds }]; openIds from summarizeReader, so
// finished reads are never included. Returns the ids to take off each list, as stored.
// `votesOf`, `targetOf` and `pendingOf` say how each piece stands: votes in, votes needed, open reads other people hold.
export function planReadRemoval(docs, openIds, { votesOf, targetOf, pendingOf }) {
  const open = new Set(openIds.map(key));
  const lists = docs.map((doc) => ({ id: doc.id, itemIds: (doc.itemIds || []).filter((id) => open.has(key(id))) }))
    .filter((list) => list.itemIds.length);
  const short = [...open].filter((id) => votesOf(id) + pendingOf(id) < targetOf(id));
  return { lists, removed: open.size, enoughReaders: open.size - short.length, needReaders: short.length };
}

// Wording comes from existing Poetry Please text: the staff review page ("Help
// each item reach five staff reviews"), the contest assignment email (sign-in
// and reply lines), the app's vote button labels and author review guide, and
// the app's "Flag issue with this content" prompt.
// `targets`: the distinct vote targets of the assigned items (default [5]); a mix of 3 and 5
// comes from the era rule (3 backlist, 5 for 2026 and later).
export function readTargetSentence(targets = [READ_ASSIGNMENT_TARGET]) {
  const words = ["zero", "one", "two", "three", "four", "five"];
  const reviews = (n) => `${words[n] || n} staff review${n === 1 ? "" : "s"}`;
  const list = [...new Set(targets.map(Number).filter((n) => n > 0))].sort((a, b) => a - b);
  if (!list.length) return `Please help each one reach ${reviews(READ_ASSIGNMENT_TARGET)}.`;
  if (list.length === 2 && list[0] === BACKLIST_READ_TARGET && list[1] === READ_ASSIGNMENT_TARGET) {
    return `Please help each one reach ${reviews(BACKLIST_READ_TARGET)} (${reviews(READ_ASSIGNMENT_TARGET)} for pieces from 2026 and later).`;
  }
  return `Please help each one reach ${reviews(list[list.length - 1])}.`;
}

export function buildReadAssignmentMessage({ label, addedCount, openCount, targets, url = READ_ASSIGNMENT_URL }) {
  const plural = (n) => `${n} read${n === 1 ? "" : "s"}`;
  return {
    subject: `Poetry Please: ${plural(addedCount)} assigned to you`,
    text: [
      "Hi,",
      "",
      `We've assigned you ${addedCount} piece${addedCount === 1 ? "" : "s"}${label ? ` from ${label.replace(/ \+ /g, " and ")}` : ""}. ${readTargetSentence(targets)}`,
      ...(openCount > addedCount ? ["", `With earlier assignments, ${plural(openCount)} are waiting for you.`] : []),
      "",
      `Open your reads: ${url}`,
      "Sign in with the Button Poetry email address that received this message.",
      "",
      "For each piece, choose:",
      "- Moved Me: a favorite, one you want in prominent positions and more places",
      "- Like: use this item",
      "- Meh: no strong preference",
      "- Dislike: do not use this item",
      "",
      "If something is wrong with a piece, press Flag a problem and add a short note for review. It comes off your list and out of the regular feed until it's reviewed.",
      "",
      "Questions? Reply to this email.",
      "",
      "Button Poetry",
    ].join("\n"),
  };
}

// Assignments that start later (Sam, Dec 15 2026). An admin saves the same choices as an
// assign action, plus when it starts. Nothing is put on anyone's list or emailed before then;
// at start the split is worked out again from the votes at that time.
// Each waiting share is its own readAssignmentPlans doc (one reader), so the assignment hub
// can list what is coming up for each person:
//   { tool: "pp-reads", email, label, start, startAtMs, groupId, request, count, status, createdAtMs, createdBy }
// - start "at": shares saved together (same groupId) start together at a set Central time and
//   are split across those readers then.
// - start "afterOpen": the reader's share starts once every read open on their list is done
//   (voted, covered by other votes, or removed), up to `count` reads. Several wait in line, oldest first.
export const READ_PLANS = "readAssignmentPlans";
export const READ_PLAN_TOOL = "pp-reads";
export const READ_PLAN_STARTS = Object.freeze(["now", "at", "afterOpen"]);
export const READ_PLAN_MAX_DAYS_AHEAD = 90;

export function readPlanStart(value) {
  return READ_PLAN_STARTS.includes(String(value || "")) ? String(value) : "now";
}

// "2026-12-17" + "09:00" in Central time -> ms, or 0 when the text is not a real date and time.
export function centralStartMs(date, time) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || "").trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(String(time || "").trim());
  if (!d || !t) return 0;
  const [year, month, day, hour, minute] = [d[1], d[2], d[3], t[1], t[2]].map(Number);
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59) return 0;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return 0;
  return centralWallTime(year, month, day, hour, minute).getTime();
}

const planOrder = (a, b) => Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0) || String(a.id).localeCompare(String(b.id));

// The waiting shares that start now, as start groups: [{ start, plans: [...] }].
// "at" shares group by groupId. `openByEmail` (email -> open reads now) is given only on runs
// that check readers; an "afterOpen" reader missing from it is not checked this run.
export function dueReadPlans(plans, { now = Date.now(), openByEmail = null } = {}) {
  const groups = new Map();
  const firstWaiting = new Map();
  for (const plan of [...plans].sort(planOrder)) {
    if (plan.status !== "waiting") continue;
    if (plan.start === "at") {
      if (!(Number(plan.startAtMs || 0) <= now)) continue;
      const id = plan.groupId || plan.id;
      if (!groups.has(id)) groups.set(id, { start: "at", plans: [] });
      groups.get(id).plans.push(plan);
    } else if (plan.start === "afterOpen" && !firstWaiting.has(plan.email)) {
      firstWaiting.set(plan.email, plan);
    }
  }
  const due = [...groups.values()];
  if (openByEmail) {
    for (const [email, plan] of firstWaiting) if (openByEmail.get(email) === 0) due.push({ start: "afterOpen", plans: [plan] });
  }
  return due;
}

// Readers with a waiting "afterOpen" share (the ones a run needs to check).
export function followOnReaders(plans) {
  return [...new Set(plans.filter((plan) => plan.status === "waiting" && plan.start === "afterOpen").map((plan) => plan.email))];
}

// Each listed email's active votes from vote rows ({ userId, imageId }), as lowercase item ids.
// `idsByEmail` maps email -> the vote user ids that belong to it (email and account uid).
export function votedIdsByEmail(rows, idsByEmail) {
  const owner = new Map();
  for (const [email, ids] of idsByEmail) for (const id of ids) if (id) owner.set(key(id), email);
  const out = new Map([...idsByEmail.keys()].map((email) => [email, new Set()]));
  for (const row of rows) {
    const email = owner.get(key(row.userId));
    if (email && row.imageId) out.get(email).add(key(row.imageId));
  }
  return out;
}
