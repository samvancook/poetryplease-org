// Retire the excerpts the catalog labelled as not-clean (catalog PR #170, Excerpt Database 1.0, 2026-12-13).
//
// The catalog labels 17,257 rows of its Excerpt Database as duplicates, start...end markers or photo notes. Most of
// them (13,604 exact repeats) share a text hash with a clean row, and Poetry Please keeps one excerpt per hash, so
// they never reached PP as extra copies. The plan, docs/handoffs/catalog-cleanup-plan-2026-12-14.json, lists the
// 2,842 labelled texts whose hash belongs to NO clean catalog row:
//   duplicate_wording / duplicate_near  same words with a production tag or punctuation, or a near copy; the plan
//                                       names the clean text it duplicates (keepHashes)
//   production_note                     a photo or layout instruction, not a quote (cover shots, "Red background")
//   start_end_shorthand(_likely)        "first words ... last words" markers for a page photo
//
// For each PP excerpt (joined on excerptHash, never excerptId) with one of those hashes:
//   duplicate  hidden (reviewOnly) only when PP shows the clean copy too; its votes move there the same way as the
//              2026-12-04 duplicate merge (each voter keeps one vote, their latest, on the kept copy; older ones are
//              set aside with supersededAt, never deleted). If PP has no clean copy it is PP's only copy and stays.
//   note / marker  hidden (reviewOnly); votes stay where they are. A marker whose text PP has since filled from
//              the book (its text no longer hashes to the marker) is left alone.
// Nothing is deleted. Undo puts back every hidden flag, vote and superseded mark this changed.
//
//   node retire_catalog_cleanup_2026_12_14.js                   dry run (read-only)
//   node retire_catalog_cleanup_2026_12_14.js --apply           apply; refuses unless planHash equals approvedHash
//   node retire_catalog_cleanup_2026_12_14.js --undo [--apply]  put back everything this script changed
//
// Prints ids, kinds and counts only, never excerpt text or voter ids: this repository's logs are public.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { excerptHash } from "./excerpt-linebreaks.js";
import { planVotes } from "./merge_duplicates_2026_12_04.js";

export const TAG = "maintenance:retire_catalog_cleanup_2026_12_14";
const PLAN_FILE = new URL("../docs/handoffs/catalog-cleanup-plan-2026-12-14.json", import.meta.url);
const MARKERS = new Set(["start_end_shorthand", "start_end_shorthand_likely"]);
const clean = (v) => String(v ?? "").trim();
const hidden = (d) => d.reviewOnly === true || d.catalogRetired === true || d.syntheticTest === true;
const isDup = (kind) => kind.startsWith("duplicate_");

// docs: [{ id, data }] for every PP excerpt. Returns { byHash, ...helpers }.
export function indexExcerpts(docs) {
  const byHash = new Map();
  for (const doc of docs) {
    const hash = clean(doc.data?.excerptHash).toLowerCase();
    if (!hash) continue;
    byHash.set(hash, [...(byHash.get(hash) || []), doc]);
  }
  return byHash;
}

// Prefer a kept copy with a poem key, then the shortest id.
function pickKeep(candidates) {
  return [...candidates].sort((a, b) => (clean(b.data.poemKey) ? 1 : 0) - (clean(a.data.poemKey) ? 1 : 0)
    || a.id.length - b.id.length || (a.id < b.id ? -1 : 1))[0];
}

// plan: [{ hash, kind, keepHashes }]; holdIds: PP ids Sam's review keeps out (same poem in two books, poet mismatch,
// copy with the book). Returns { hide: [{ id, kind, keep }], held: [{ id?, hash, kind, reason }] }.
export function planRetire(plan, byHash, liveHash = (d) => excerptHash(d.excerpt), holdIds = new Set()) {
  const hide = [];
  const held = [];
  for (const item of plan) {
    const docs = byHash.get(item.hash) || [];
    if (!docs.length) { held.push({ hash: item.hash, kind: item.kind, reason: "not_in_pp" }); continue; }
    for (const doc of docs) {
      const base = { id: doc.id, kind: item.kind };
      if (hidden(doc.data)) { held.push({ ...base, reason: "already_hidden" }); continue; }
      if (holdIds.has(doc.id)) { held.push({ ...base, reason: "held_for_review" }); continue; }
      if (MARKERS.has(item.kind) && liveHash(doc.data) !== item.hash) { held.push({ ...base, reason: "text_filled_in_pp" }); continue; }
      if (!isDup(item.kind)) { hide.push({ ...base, keep: "" }); continue; }
      const keeps = (item.keepHashes || []).flatMap((h) => byHash.get(h) || []).filter((d) => !hidden(d.data) && d.id !== doc.id);
      if (!keeps.length) { held.push({ ...base, reason: "only_copy_in_pp" }); continue; }
      const keep = pickKeep(keeps);
      const mine = clean(doc.data.poemKey);
      const theirs = clean(keep.data.poemKey);
      if (mine && theirs && mine !== theirs) { held.push({ ...base, reason: "copies_have_different_keys" }); continue; }
      if (mine && !theirs) { held.push({ ...base, reason: "hidden_copy_has_the_key" }); continue; }
      hide.push({ ...base, keep: keep.id });
    }
  }
  return { hide, held };
}

export function planHash(hide) {
  const rows = hide.map((row) => [row.id, row.kind, row.keep]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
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

const count = (rows, fn) => rows.reduce((acc, row) => { const k = fn(row); acc[k] = (acc[k] || 0) + 1; return acc; }, {});

async function main() {
  const apply = process.argv.includes("--apply");
  const undo = process.argv.includes("--undo");
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");

  if (undo) {
    const content = (await db.collection("excerpts").where("maintenanceHiddenBy", "==", TAG).get()).docs;
    const moved = (await db.collection("votes").where("maintenanceMovedBy", "==", TAG).get()).docs;
    const superseded = (await db.collection("votes").where("maintenanceSupersededBy", "==", TAG).get()).docs;
    console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", operation: "undo",
      hidden: content.length, votesMoved: moved.length, votesSuperseded: superseded.length }));
    if (!apply) return;
    await commitAll(db, [
      ...content.map((doc) => [doc.ref, { reviewOnly: doc.get("maintenancePreviousReviewOnly") === true,
        maintenancePreviousReviewOnly: FieldValue.delete(), maintenanceHiddenBy: FieldValue.delete(),
        maintenanceHiddenNote: FieldValue.delete(), maintenanceDuplicateOf: FieldValue.delete(),
        catalogCleanupKind: FieldValue.delete() }]),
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
  const snap = await db.collection("excerpts").get();
  const docs = snap.docs.map((doc) => ({ id: doc.id, ref: doc.ref, data: doc.data() }));
  const byHash = indexExcerpts(docs);
  const { hide, held } = planRetire(plan.items, byHash, undefined, new Set(Object.keys(plan.holdIds || {})));
  const refs = new Map(docs.map((doc) => [doc.id, doc]));

  // Votes: one set per kept copy (every duplicate hidden into it), as in merge_duplicates_2026_12_04.js.
  const sets = new Map();
  for (const row of hide) if (row.keep) sets.set(row.keep, [...(sets.get(row.keep) || []), row.id]);
  const voteWork = await inChunks([...sets.entries()], 10, async ([keep, ids]) => {
    const votes = await votesFor(db, [keep, ...ids]);
    const { move, supersede } = planVotes(keep, votes);
    const byId = new Map(votes.map((vote) => [vote.id, vote]));
    return { keep, votes: votes.length, move: move.map((id) => byId.get(id)), supersede: supersede.map((id) => byId.get(id)) };
  });
  const noteVotes = await inChunks(hide.filter((row) => !row.keep), 10, async (row) => (await votesFor(db, [row.id])).length);
  const hash = planHash(hide);
  const sum = (rows, fn) => rows.reduce((n, row) => n + fn(row), 0);
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", operation: "retire",
    ppExcerpts: docs.length, planTexts: plan.items.length, planByKind: count(plan.items, (i) => i.kind),
    toHide: hide.length, toHideByKind: count(hide, (r) => r.kind), keptCopies: sets.size,
    heldByReason: count(held, (r) => r.reason), heldInPpByKind: count(held.filter((r) => r.id), (r) => `${r.kind}:${r.reason}`),
    votesOnDuplicateSets: sum(voteWork, (w) => w.votes), votesToMove: sum(voteWork, (w) => w.move.length),
    votesToSetAside: sum(voteWork, (w) => w.supersede.length), votesStayingOnHiddenNotes: sum(noteVotes, (n) => n),
    planHash: hash, approvedHash: plan.approvedHash || null }, null, 2));
  for (const row of hide) console.log(JSON.stringify({ hide: row.id, kind: row.kind, keep: row.keep || null }));
  for (const row of held.filter((r) => r.id && r.reason !== "already_hidden")) console.log(JSON.stringify({ held: row.reason, id: row.id, kind: row.kind }));
  if (!apply) return;
  if (!plan.approvedHash || plan.approvedHash !== hash) {
    console.log(JSON.stringify({ stopped: "planHash does not match the plan file's approvedHash; nothing written" }));
    process.exitCode = 1;
    return;
  }
  const writes = [
    ...hide.map((row) => {
      const doc = refs.get(row.id);
      return [doc.ref, { reviewOnly: true, maintenancePreviousReviewOnly: doc.data.reviewOnly === true,
        maintenanceHiddenBy: TAG, maintenanceDuplicateOf: row.keep, catalogCleanupKind: row.kind,
        maintenanceHiddenNote: row.keep
          ? "Catalog marks this a duplicate of the kept copy (Excerpt Database cleanup 2026-12-13); votes moved to it."
          : "Catalog marks this a photo note or start...end marker, not an excerpt (Excerpt Database cleanup 2026-12-13)." }];
    }),
    ...voteWork.flatMap((w) => [
      ...w.move.map((vote) => [vote.ref, { imageId: w.keep, maintenanceMovedFrom: vote.imageId, maintenanceMovedBy: TAG }]),
      ...w.supersede.map((vote) => [vote.ref, { supersededAt: FieldValue.serverTimestamp(),
        supersededReason: "duplicate_merged", maintenanceSupersededBy: TAG }]),
    ]),
  ];
  await commitAll(db, writes);
  await invalidateCaches(db, FieldValue);
  console.log(JSON.stringify({ hidden: hide.length, votesMoved: sum(voteWork, (w) => w.move.length),
    votesSetAside: sum(voteWork, (w) => w.supersede.length), cachesInvalidated: true }));
}

// Votes changed outside the API, so every vote-derived cache must rebuild, plus the content feed.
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
