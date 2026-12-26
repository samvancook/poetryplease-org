import test from "node:test";
import assert from "node:assert/strict";
import { BOOK_GROUPS, SHORT_FULL_POEM_IDS, TOP_BOOKS_TARGETED_IDS, normalizeEmailList, nextCatalog, readBucketItems, planReadAssignments, planDigest, readStatus, summarizeReader, splitReaderAccounts, planReadRemoval, buildReadAssignmentMessage } from "./read-assignments.js";

const matches = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
const items = [
  { imageId: "A", releaseCatalog: "Fall 2026", imageType: "QI", book: "Roads", title: "a" },
  { imageId: "B", releaseCatalog: "Fall 2026", imageType: "INT", book: "Roads", title: "b" },
  { imageId: "C", releaseCatalog: "Spring 2027", imageType: "EXC", book: "Worm Girl", title: "c" },
  { imageId: "D", releaseCatalog: "Fall 2025", imageType: "QI", book: "Old", title: "d" },
  { imageId: "E", releaseCatalog: "Fall 2026", imageType: "BC", book: "Roads", title: "cover" },
  { imageId: "F", releaseCatalog: "Fall 2026", imageType: "QI", book: "Roads", title: "full" },
];
const ratings = { a: { total: 4 }, B: { total: 0 }, c: { total: 2 }, f: { total: 5 } };

test("emails and seasons", () => {
  assert.deepEqual(normalizeEmailList("X@b.com, y@b.com;x@b.com bad"), ["x@b.com", "y@b.com"]);
  assert.equal(nextCatalog("Fall 2026"), "Spring 2027");
  assert.equal(nextCatalog("Spring 2027"), "Fall 2027");
  assert.equal(nextCatalog("Contest"), "");
});

test("bucket keeps chosen catalogs under the target, fewest votes first", () => {
  const bucket = readBucketItems(items, ratings, { catalogs: ["Fall 2026", "Spring 2027"], catalogMatches: matches,
    pendingByItem: new Map([["c", 1]]) });
  assert.deepEqual(bucket.map(r => [r.id, r.votes, r.needed]), [["B", 0, 5], ["C", 2, 2], ["A", 4, 1]]);
});

test("plan splits evenly, one read per reader per item, skipping voted and held items", () => {
  const bucket = readBucketItems(items, ratings, { catalogs: ["Fall 2026", "Spring 2027"], catalogMatches: matches });
  const readers = [
    { email: "p@x.com", votedIds: new Set(["a"]), heldIds: new Set() },
    { email: "q@x.com", votedIds: new Set(), heldIds: new Set(["c"]) },
    { email: "r@x.com", votedIds: new Set(), heldIds: new Set() },
  ];
  const plan = planReadAssignments(bucket, readers);
  const by = Object.fromEntries(plan.readers.map(r => [r.email, r.itemIds]));
  for (const ids of Object.values(by)) assert.equal(new Set(ids).size, ids.length);
  assert.ok(!by["p@x.com"].includes("A"));
  assert.ok(!by["q@x.com"].includes("C"));
  // B needs 5 but only 3 readers; C needs 3 but q holds it.
  assert.equal(plan.assigned, 3 + 2 + 1);
  assert.equal(plan.unplaced, 2 + 1);
  const counts = plan.readers.map(r => r.itemIds.length).sort();
  assert.ok(counts[2] - counts[0] <= 1);
  assert.equal(planDigest(plan), planDigest(planReadAssignments(bucket, readers)));
});

test("book bucket matches books loosely and honors a lower target", () => {
  const list = [...items, { imageId: "G", releaseCatalog: "Fall 2019", imageType: "QI", book: "I’ll Fly Away", title: "g" },
    { imageId: "H", releaseCatalog: "Fall 2019", imageType: "QI", book: "I'll Fly Away", title: "h" }];
  const bucket = readBucketItems(list, { h: { total: 1 } }, { books: ["I'll Fly Away", "Roads"], target: 1, catalogMatches: matches });
  assert.deepEqual(bucket.map(r => [r.id, r.catalog, r.needed]), [["G", "I'll Fly Away", 1], ["A", "Roads", 1], ["B", "Roads", 1], ["F", "Roads", 1]]);
});

test("cap limits each reader", () => {
  const bucket = readBucketItems(items, ratings, { catalogs: ["Fall 2026", "Spring 2027"], catalogMatches: matches });
  const plan = planReadAssignments(bucket, [{ email: "p@x.com", votedIds: new Set(), heldIds: new Set() }], { cap: 2 });
  assert.deepEqual(plan.readers[0].itemIds, ["B", "C"]);
});

test("status: done, covered by others, gone, open", () => {
  const context = { votedIds: new Set(["a"]), ratings: { b: { total: 5 }, c: { total: 1 } }, liveIds: new Set(["a", "b", "c"]) };
  assert.equal(readStatus("A", context), "done");
  assert.equal(readStatus("B", context), "covered");
  assert.equal(readStatus("C", context), "open");
  assert.equal(readStatus("Z", context), "gone");
  const summary = summarizeReader(["A", "B", "C", "Z"], context);
  assert.deepEqual([summary.done, summary.covered, summary.open, summary.gone, summary.openIds], [1, 1, 1, 1, ["C"]]);
});

test("notice email", () => {
  const message = buildReadAssignmentMessage({ label: "Fall 2026 + Spring 2027", addedCount: 1, openCount: 4 });
  assert.match(message.subject, /1 read assigned/);
  assert.match(message.text, /4 reads are waiting/);
  assert.match(message.text, /my-reads\.html/);
  assert.match(message.text, /from Fall 2026 and Spring 2027/);
  assert.match(message.text, /Moved Me: a favorite/);
  assert.match(message.text, /Flag a problem/);
});

test("an item-list group reads exactly its items, whatever their book or catalog", () => {
  const list = [
    { imageId: "SW-FP-ONE", releaseCatalog: "Fall 2018", imageType: "FP", book: "Stunt Water", title: "one" },
    { imageId: "SW-FP-TWO", releaseCatalog: "Fall 2018", imageType: "FP", book: "Stunt Water", title: "two" },
    { imageId: "X-FP-THREE", releaseCatalog: "Spring 2020", imageType: "FP", book: "Other", title: "three" },
  ];
  const bucket = readBucketItems(list, { "sw-fp-two": { total: 5 } },
    { itemIds: ["sw-fp-one", "SW-FP-TWO", "X-FP-THREE"], label: "Short full poems", catalogMatches: matches });
  assert.deepEqual(bucket.map((row) => [row.id, row.catalog, row.needed]).sort(),
    [["SW-FP-ONE", "Short full poems", 5], ["X-FP-THREE", "Short full poems", 5]]);
});

test("the short full poems group lists distinct full-poem ids", () => {
  const group = BOOK_GROUPS["short-full-poems"];
  assert.equal(group.itemIds, SHORT_FULL_POEM_IDS);
  assert.ok(SHORT_FULL_POEM_IDS.length >= 100);
  assert.equal(new Set(SHORT_FULL_POEM_IDS.map((id) => id.toLowerCase())).size, SHORT_FULL_POEM_IDS.length);
  assert.ok(SHORT_FULL_POEM_IDS.every((id) => /-FP-/.test(id)));
});

test("era target: 3 for backlist, 5 for 2026 and later", async () => {
  const { eraTarget, ERA_TARGET } = await import("./read-assignments.js");
  assert.equal(eraTarget("Fall 2026"), 5);
  assert.equal(eraTarget("Spring 2027"), 5);
  assert.equal(eraTarget("Fall 2025"), 3);
  assert.equal(eraTarget(""), 3);
  const bucket = readBucketItems(items, ratings, { catalogs: ["Fall 2026", "Fall 2025"], target: ERA_TARGET, catalogMatches: matches });
  assert.deepEqual(bucket.map(r => [r.id, r.needed]), [["B", 5], ["D", 3], ["A", 1]]);
  const targets = new Map([["d", 3]]);
  assert.equal(readStatus("D", { votedIds: new Set(), ratings: { d: { total: 3 } }, targets }), "covered");
});

test("notice email states the real vote target", async () => {
  const { readTargetSentence } = await import("./read-assignments.js");
  assert.equal(readTargetSentence([5]), "Please help each one reach five staff reviews.");
  assert.equal(readTargetSentence([3]), "Please help each one reach three staff reviews.");
  assert.equal(readTargetSentence([1]), "Please help each one reach one staff review.");
  assert.equal(readTargetSentence([5, 3, 3]), "Please help each one reach three staff reviews (five staff reviews for pieces from 2026 and later).");
  assert.match(buildReadAssignmentMessage({ label: "Short full poems", addedCount: 2, openCount: 2, targets: [3] }).text, /reach three staff reviews\./);
  assert.match(buildReadAssignmentMessage({ label: "x", addedCount: 2, openCount: 2 }).text, /reach five staff reviews\./);
});

test("top books targeted group is a fixed, de-duplicated item list", () => {
  const group = BOOK_GROUPS["top-books-targeted"];
  assert.equal(group.itemIds, TOP_BOOKS_TARGETED_IDS);
  assert.ok(TOP_BOOKS_TARGETED_IDS.length >= 1000);
  assert.equal(new Set(TOP_BOOKS_TARGETED_IDS.map((id) => id.toLowerCase())).size, TOP_BOOKS_TARGETED_IDS.length);
});

test("a share's fixed target keeps a backlist read open past 3 votes", () => {
  const targets = new Map([["d", 3]]);
  const own = { get: id => (id === "d" ? 5 : targets.get(id)) };
  const ctx = { votedIds: new Set(), ratings: { d: { total: 3 } } };
  assert.equal(readStatus("D", { ...ctx, targets }), "covered");
  assert.equal(readStatus("D", { ...ctx, targets: own }), "open");
});

test("short excerpt tiers pick live excerpts by word count", async () => {
  const { shortExcerptIds, BOOK_GROUPS } = await import("./read-assignments.js");
  const items = [
    { imageId: "A", imageType: "EXC", excerpt: "one two three" },
    { imageId: "B", imageType: "exc", excerpt: "one two three four five six seven" },
    { imageId: "C", imageType: "FP", excerpt: "one two" },
    { imageId: "D", imageType: "EXC", excerpt: "" },
  ];
  assert.deepEqual(shortExcerptIds(items, BOOK_GROUPS["short-excerpts-1-6"].excerptWords), ["A"]);
  assert.deepEqual(shortExcerptIds(items, BOOK_GROUPS["short-excerpts-7-10"].excerptWords), ["B"]);
});

test("start times are Central wall-clock times", async () => {
  const { centralStartMs, readPlanStart } = await import("./read-assignments.js");
  assert.equal(new Date(centralStartMs("2026-12-17", "09:00")).toISOString(), "2026-12-17T15:00:00.000Z");
  assert.equal(new Date(centralStartMs("2027-07-01", "9:30")).toISOString(), "2027-07-01T14:30:00.000Z");
  assert.equal(centralStartMs("2026-02-30", "09:00"), 0);
  assert.equal(centralStartMs("", "09:00"), 0);
  assert.equal(readPlanStart("afterOpen"), "afterOpen");
  assert.equal(readPlanStart("whenever"), "now");
});

test("due plans: set times by group, follow-ons one per reader once their list is clear", async () => {
  const { dueReadPlans, followOnReaders } = await import("./read-assignments.js");
  const plans = [
    { id: "a1", status: "waiting", start: "at", startAtMs: 100, groupId: "g1", email: "a@b.com", createdAtMs: 1 },
    { id: "a2", status: "waiting", start: "at", startAtMs: 100, groupId: "g1", email: "c@b.com", createdAtMs: 1 },
    { id: "a3", status: "waiting", start: "at", startAtMs: 500, groupId: "g2", email: "a@b.com", createdAtMs: 2 },
    { id: "f2", status: "waiting", start: "afterOpen", email: "a@b.com", createdAtMs: 9 },
    { id: "f1", status: "waiting", start: "afterOpen", email: "a@b.com", createdAtMs: 3 },
    { id: "f3", status: "waiting", start: "afterOpen", email: "c@b.com", createdAtMs: 4 },
    { id: "x", status: "cancelled", start: "at", startAtMs: 1, email: "a@b.com" },
  ];
  assert.deepEqual(followOnReaders(plans), ["a@b.com", "c@b.com"]);
  const noCheck = dueReadPlans(plans, { now: 200 });
  assert.deepEqual(noCheck.map(g => [g.start, g.plans.map(p => p.id)]), [["at", ["a1", "a2"]]]);
  const checked = dueReadPlans(plans, { now: 200, openByEmail: new Map([["a@b.com", 0], ["c@b.com", 4]]) });
  assert.deepEqual(checked.map(g => [g.start, g.plans.map(p => p.id)]), [["at", ["a1", "a2"]], ["afterOpen", ["f1"]]]);
});

test("voted ids by email match the email or the account uid", async () => {
  const { votedIdsByEmail } = await import("./read-assignments.js");
  const rows = [{ userId: "A@b.com", imageId: "X1" }, { userId: "uid9", imageId: "x2" }, { userId: "other", imageId: "x3" }];
  const out = votedIdsByEmail(rows, new Map([["a@b.com", ["a@b.com", "uid9"]], ["c@b.com", ["c@b.com", undefined]]]));
  assert.deepEqual([...out.get("a@b.com")].sort(), ["x1", "x2"]);
  assert.equal(out.get("c@b.com").size, 0);
});

test("an inactive account keeps its finished reads done, and is not staff", () => {
  const users = [
    { uid: "u1", email: "Left@buttonpoetry.com", status: "disabled", roles: ["team"] },
    { uid: "u2", email: "here@buttonpoetry.com", status: "active", roles: ["team"] },
    { uid: "u3", email: "reader@example.com", status: "active", roles: ["user"] },
    { uid: "old", email: "back@buttonpoetry.com", status: "disabled", roles: ["team"] },
    { uid: "new", email: "back@buttonpoetry.com", status: "active", roles: ["team"] },
    { uid: "u4", email: "" },
  ];
  const { staff, all } = splitReaderAccounts(users, (user) => user.roles.includes("team"));
  assert.deepEqual([...staff.keys()].sort(), ["back@buttonpoetry.com", "here@buttonpoetry.com"]);
  assert.equal(all.get("left@buttonpoetry.com").uid, "u1");
  assert.equal(all.get("back@buttonpoetry.com").uid, "new");
  assert.equal(all.has(""), false);
  // Their votes come from `all`, so a read they finished is done and only the unread one is open.
  const votes = { u1: new Set(["a"]) };
  const counts = summarizeReader(["a", "b"], { votedIds: votes[all.get("left@buttonpoetry.com").uid], ratings: {}, target: 3 });
  assert.deepEqual([counts.done, counts.open], [1, 1]);
});

test("removing open reads leaves finished ones and says which pieces are short of readers", () => {
  const docs = [{ id: "one", itemIds: ["A", "B", "C"] }, { id: "two", itemIds: ["B", "D"] }, { id: "three", itemIds: ["A"] }];
  const votes = { b: 1, c: 1 };
  const { openIds, done } = summarizeReader(["a", "b", "c", "d"], { votedIds: new Set(["a"]), liveIds: new Set(["a", "b", "c"]),
    ratings: { b: { total: 1 }, c: { total: 1 } }, target: 3 });
  assert.equal(done, 1);
  const plan = planReadRemoval(docs, openIds, { votesOf: id => votes[id] || 0, targetOf: () => 3, pendingOf: id => id === "b" ? 2 : 1 });
  assert.deepEqual(plan.lists, [{ id: "one", itemIds: ["B", "C"] }, { id: "two", itemIds: ["B"] }]);
  assert.deepEqual([plan.removed, plan.enoughReaders, plan.needReaders], [2, 1, 1]);
});
