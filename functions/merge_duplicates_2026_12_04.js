// Merge the remaining exact duplicates (Sam, 2026-12-04, thread "Make assigning reads easy": "Votes move. Always
// go to the content with a connected poem id, book, etc.").
//
// The plan, docs/handoffs/duplicate-merge-plan-2026-12-04.json, lists sets of copies that share one image file
// (graphics) or identical text (excerpts, full poems) but were left out of hide_duplicates_2026_12_04.js because
// their titles or books disagree or more than one copy has votes. In each set the copy with a poem key (then a
// real book, author, ...) is kept and the others are hidden with reviewOnly, as hide_duplicates does. Votes move:
// each voter ends up with one vote on the kept copy. Their latest vote in the set is kept (moved onto the kept
// copy if it was on a hidden one); their older votes in the set are set aside with supersededAt, never deleted.
// Undo puts back every hidden flag, vote id and superseded mark this changed.
//
//   node merge_duplicates_2026_12_04.js                   dry run (read-only): rechecks every set live
//   node merge_duplicates_2026_12_04.js --apply           merge; refuses unless the dry run's planHash equals
//                                                         the plan file's approvedHash
//   node merge_duplicates_2026_12_04.js --undo [--apply]  put back everything this script changed
//   add --plan same-image to any of these for the second plan (same Drive image and title)
//
// Prints ids, types and counts only, never poem text or voter ids: this repository's logs are public.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

// --plan same-image runs the second plan (same Drive image, same title, found by Drive file id); its writes carry
// their own tag so each plan undoes separately.
const PLANS = {
  remaining: { tag: "maintenance:merge_duplicates_2026_12_04", file: "duplicate-merge-plan-2026-12-04.json" },
  "same-image": { tag: "maintenance:merge_duplicates_same_image_2026_12_04", file: "duplicate-merge-same-image-plan-2026-12-04.json" },
  // 2026-12-14 leftovers, matched by the catalog poem key: same Drive file (also INT+QI pairs) or same text in two
  // books, every keyed copy carrying the same key. A kept copy without the key gets it (undo takes it off again).
  keyed: { tag: "maintenance:merge_duplicates_keyed_2026_12_14", file: "duplicate-merge-keyed-plan-2026-12-14.json" },
};
const PLAN_NAME = process.argv.includes("--plan") ? process.argv[process.argv.indexOf("--plan") + 1] : "remaining";
const { tag: TAG, file: PLAN_NAME_FILE } = PLANS[PLAN_NAME] || {};
const PLAN_FILE = PLAN_NAME_FILE ? new URL(`../docs/handoffs/${PLAN_NAME_FILE}`, import.meta.url) : null;
const COLLECTIONS = ["graphics", "excerpts", "fullPoems"];

const norm = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const fileKey = (value) => String(value ?? "").toLowerCase().replace(/\.(png|jpe?g)$/, "").trim();
export const driveFileId = (link) => {
  const match = /\/d\/([\w-]{20,})|[?&]id=([\w-]{20,})/.exec(String(link || ""));
  return match ? match[1] || match[2] : "";
};

// Why a set can't be merged as planned right now, or "" when it can.
// docs: { keep, hide: [...] } of plain objects ({ exists, data }).
export function checkSet(set, docs) {
  const all = [docs.keep, ...docs.hide];
  if (all.some((doc) => !doc?.exists)) return "missing";
  const data = all.map((doc) => doc.data);
  if (data.some((d) => d.reviewOnly === true || d.catalogRetired === true)) return "already_hidden";
  const same = (fn) => new Set(data.map(fn)).size === 1;
  if (set.match === "drive-key" || set.match === "text-key") {
    if (set.match === "drive-key") {
      if (!same((d) => driveFileId(d.driveLink)) || !driveFileId(data[0].driveLink)) return "content_differs";
      if (data.some((d) => !["QI", "INT"].includes(String(d.imageType || "").toUpperCase()))) return "type_differs";
    } else {
      if (!same((d) => String(d.imageType || "").toUpperCase())) return "type_differs";
      if (!same((d) => norm(d.excerpt)) || norm(data[0].excerpt).length <= 20) return "content_differs";
    }
    const keys = new Set(data.map((d) => String(d.poemKey || "").trim()).filter(Boolean));
    if (keys.size !== 1 || !keys.has(set.poemKey)) return "copies_have_different_keys";
    return "";
  }
  if (!same((d) => String(d.imageType || "").toUpperCase())) return "type_differs";
  if (set.match === "drive") {
    if (!same((d) => driveFileId(d.driveLink)) || !driveFileId(data[0].driveLink)) return "content_differs";
    if (!same((d) => norm(d.title))) return "titles_differ";
  } else if (set.match === "file" ? !same((d) => fileKey(d.sourceFileName)) || !fileKey(data[0].sourceFileName)
    : !same((d) => norm(d.excerpt)) || norm(data[0].excerpt).length <= 20) return "content_differs";
  const keepKey = String(docs.keep.data.poemKey || "");
  if (set.keepHasKey && !keepKey) return "kept_copy_lost_its_key";
  const keys = new Set(data.map((d) => String(d.poemKey || "")).filter(Boolean));
  if (keys.size > 1) return "copies_have_different_keys";
  if (!keepKey && docs.hide.some((doc) => doc.data.poemKey)) return "a_hidden_copy_has_the_key";
  return "";
}

// votes: [{ id, imageId, userId, timestampMs }] — every active vote on any copy in the set.
// Returns { move: [voteId], supersede: [voteId] }: each voter keeps only their latest vote, on the kept copy.
export function planVotes(keepId, votes) {
  const byVoter = new Map();
  for (const vote of votes) {
    const key = String(vote.userId || `vote:${vote.id}`).trim().toLowerCase();
    byVoter.set(key, [...(byVoter.get(key) || []), vote]);
  }
  const move = [];
  const supersede = [];
  for (const list of byVoter.values()) {
    list.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0) || (a.id < b.id ? -1 : 1));
    const [latest, ...older] = list;
    if (latest.imageId !== keepId) move.push(latest.id);
    supersede.push(...older.map((vote) => vote.id));
  }
  return { move, supersede };
}

export function planHash(sets) {
  const rows = sets.map((set) => [set.collection, set.keep, [...set.hide].sort()]);
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex").slice(0, 32);
}

const toMs = (value) => (value && typeof value.toMillis === "function" ? value.toMillis() : Number(value || 0));

async function votesFor(db, ids) {
  const variants = [...new Set(ids.flatMap((id) => [id, id.toLowerCase()]))];
  const snaps = await Promise.all(variants.map((value) => db.collection("votes").where("imageId", "==", value).get()));
  const seen = new Map();
  for (const snap of snaps) {
    for (const doc of snap.docs) {
      if (doc.get("supersededAt")) continue;
      seen.set(doc.id, { id: doc.id, ref: doc.ref, imageId: String(doc.get("imageId") || ""),
        userId: doc.get("userId") || doc.get("email") || "", timestampMs: toMs(doc.get("timestamp")) });
    }
  }
  return [...seen.values()];
}

async function inChunks(list, size, fn) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(...await Promise.all(list.slice(i, i + size).map(fn)));
  return out;
}

async function commitAll(db, writes) {
  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    for (const [ref, data] of writes.slice(i, i + 400)) batch.update(ref, data);
    await batch.commit();
  }
}

async function main() {
  const apply = process.argv.includes("--apply");
  const undo = process.argv.includes("--undo");
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp();
  if (!TAG) throw new Error(`unknown --plan ${PLAN_NAME}`);
  const db = getFirestore(undefined, "poetrypleasedatabase");

  if (undo) {
    const contentSnaps = await Promise.all(COLLECTIONS.map((name) => db.collection(name).where("maintenanceHiddenBy", "==", TAG).get()));
    const content = contentSnaps.flatMap((snap) => snap.docs);
    const moved = (await db.collection("votes").where("maintenanceMovedBy", "==", TAG).get()).docs;
    const superseded = (await db.collection("votes").where("maintenanceSupersededBy", "==", TAG).get()).docs;
    const keyed = (await Promise.all(COLLECTIONS.map((name) => db.collection(name).where("maintenanceKeyCopiedBy", "==", TAG).get())))
      .flatMap((snap) => snap.docs);
    console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", operation: "undo", keysCopied: keyed.length,
      hidden: content.length, votesMoved: moved.length, votesSuperseded: superseded.length }));
    if (!apply) return;
    await commitAll(db, [
      ...content.map((doc) => [doc.ref, { reviewOnly: doc.get("maintenancePreviousReviewOnly") === true,
        maintenancePreviousReviewOnly: FieldValue.delete(), maintenanceHiddenBy: FieldValue.delete(),
        maintenanceHiddenNote: FieldValue.delete(), maintenanceDuplicateOf: FieldValue.delete() }]),
      ...keyed.map((doc) => [doc.ref, { poemKey: doc.get("maintenancePreviousPoemKey") || FieldValue.delete(),
        maintenancePreviousPoemKey: FieldValue.delete(), maintenanceKeyCopiedBy: FieldValue.delete() }]),
      ...moved.map((doc) => [doc.ref, { imageId: doc.get("maintenanceMovedFrom"),
        maintenanceMovedFrom: FieldValue.delete(), maintenanceMovedBy: FieldValue.delete() }]),
      ...superseded.map((doc) => [doc.ref, { supersededAt: FieldValue.delete(), supersededReason: FieldValue.delete(),
        maintenanceSupersededBy: FieldValue.delete() }]),
    ]);
    await invalidateCaches(db, FieldValue);
    console.log(JSON.stringify({ undone: true }));
    return;
  }

  const plan = JSON.parse(readFileSync(PLAN_FILE, "utf8"));
  const read = async (collection, id) => {
    const snap = await db.collection(collection).doc(id).get();
    return { exists: snap.exists, data: snap.exists ? snap.data() : null, ref: snap.ref };
  };
  const checked = await inChunks(plan.sets, 10, async (set) => {
    const [keep, ...hide] = await Promise.all([set.keep, ...set.hide].map((id) => read(set.collection, id)));
    const reason = checkSet(set, { keep, hide });
    if (reason) return { set, reason };
    const votes = await votesFor(db, [set.keep, ...set.hide]);
    const { move, supersede } = planVotes(set.keep, votes);
    const byId = new Map(votes.map((vote) => [vote.id, vote]));
    return { set, reason, keep, hide, votes: votes.length, move: move.map((id) => byId.get(id)), supersede: supersede.map((id) => byId.get(id)) };
  });
  const ok = checked.filter((row) => !row.reason);
  const held = checked.filter((row) => row.reason);
  const hash = planHash(ok.map((row) => row.set));
  const count = (rows, fn) => rows.reduce((acc, row) => { const k = fn(row); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  const sum = (fn) => ok.reduce((n, row) => n + fn(row), 0);
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", operation: "merge", plan: PLAN_NAME,
    planSets: plan.sets.length, readySets: ok.length, copiesToHide: sum((row) => row.set.hide.length),
    readyByType: count(ok, (row) => row.set.type), readyByGroup: count(ok, (row) => row.set.group || ""), heldByReason: count(held, (row) => row.reason),
    votesInReadySets: sum((row) => row.votes), votesToMove: sum((row) => row.move.length),
    votesToSetAside: sum((row) => row.supersede.length), planHash: hash, approvedHash: plan.approvedHash || null }, null, 2));
  for (const row of held) console.log(JSON.stringify({ held: row.reason, collection: row.set.collection, keep: row.set.keep, hide: row.set.hide }));
  for (const row of ok) console.log(JSON.stringify({ keep: row.set.keep, hide: row.set.hide, move: row.move.length, setAside: row.supersede.length }));
  if (!apply) return;
  if (!plan.approvedHash || plan.approvedHash !== hash) {
    console.log(JSON.stringify({ stopped: "planHash does not match the plan file's approvedHash; nothing written" }));
    process.exitCode = 1;
    return;
  }
  const writes = ok.flatMap((row) => [
    ...(row.set.poemKey && String(row.keep.data.poemKey || "").trim() !== row.set.poemKey
      ? [[row.keep.ref, { poemKey: row.set.poemKey, maintenancePreviousPoemKey: String(row.keep.data.poemKey || ""),
        maintenanceKeyCopiedBy: TAG }]] : []),
    ...row.hide.map((doc) => [doc.ref, { reviewOnly: true, maintenancePreviousReviewOnly: doc.data.reviewOnly === true,
      maintenanceHiddenBy: TAG, maintenanceDuplicateOf: row.set.keep,
      maintenanceHiddenNote: row.set.poemKey
        ? "Same poem key and same image or text as the kept copy; votes moved to it per Sam 2026-12-14."
        : "Duplicate of the kept copy; votes moved to it per Sam 2026-12-04." }]),
    ...row.move.map((vote) => [vote.ref, { imageId: row.set.keep, maintenanceMovedFrom: vote.imageId, maintenanceMovedBy: TAG }]),
    ...row.supersede.map((vote) => [vote.ref, { supersededAt: FieldValue.serverTimestamp(),
      supersededReason: "duplicate_merged", maintenanceSupersededBy: TAG }]),
  ]);
  await commitAll(db, writes);
  await invalidateCaches(db, FieldValue);
  console.log(JSON.stringify({ hidden: sum((row) => row.hide.length), votesMoved: sum((row) => row.move.length),
    votesSetAside: sum((row) => row.supersede.length), cachesInvalidated: true }));
}

// Votes changed outside the API, so every vote-derived cache must rebuild: the votes ledger (full rescan),
// the ratings summary and the scoreboard, plus the content feed for the hidden copies.
async function invalidateCaches(db, FieldValue) {
  const state = db.collection("systemState");
  const reason = `script:${TAG}`;
  await Promise.all([
    state.doc("content-feed").set({
      // The generation bump is what tells warm servers their copy is stale.
      generation: FieldValue.increment(1), invalidatedAt: FieldValue.serverTimestamp(), builtAt: null,
      invalidationReason: reason, invalidatedBy: "script", invalidationCaller: "" }, { merge: true }),
    state.doc("votes-ledger").set({ resetAtMs: Date.now(), resetReason: reason }, { merge: true }),
    state.doc("ratings-summary").set({ invalidatedAt: FieldValue.serverTimestamp() }, { merge: true }),
    state.doc("scoreboard").set({ invalidatedAt: FieldValue.serverTimestamp(), invalidationReason: reason, builtAt: null }, { merge: true }),
  ]);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => { console.error(error); process.exitCode = 1; });
