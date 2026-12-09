// Set aside staff votes cast faster than anyone could read the item (Sam, 2026-12-09, thread "Analyze Natalie's
// voting behavior": "Do the impossible ones for sure then let's talk").
//
// The plan, docs/handoffs/scrub-impossible-votes-plan-2026-12-09.json, lists votes saved less than 1 second after
// the same reader's previous vote (from the votes ledger's server timestamps). Each is set aside with supersededAt,
// the same mark the app and the duplicate merge use, so scores, the scoreboard, staff coverage and assigned-read
// progress stop counting it. Nothing is deleted. Undo clears every mark this script wrote.
//
//   node scrub_impossible_votes_2026_12_09.js                   dry run (read-only): rechecks every vote live
//   node scrub_impossible_votes_2026_12_09.js --apply           refuses unless the ready votes' hash equals approvedHash
//   node scrub_impossible_votes_2026_12_09.js --undo [--apply]  put back every vote this script set aside
//
// Prints counts and item ids only, never voter ids: this repository's logs are public.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const TAG = "maintenance:scrub_impossible_votes_2026_12_09";
const REASON = "too_fast_to_read";
const PLAN_FILE = new URL("../docs/handoffs/scrub-impossible-votes-plan-2026-12-09.json", import.meta.url);

export function planHash(ids) {
  return createHash("sha256").update(JSON.stringify([...ids].sort())).digest("hex").slice(0, 32);
}

const toMs = (value) => (value && typeof value.toMillis === "function" ? value.toMillis() : Number(value || 0));

// Why a planned vote can't be set aside now, or "" when it can. live: { exists, data }.
export function checkVote(planned, live) {
  if (!live?.exists) return "missing";
  const data = live.data || {};
  if (data.supersededAt) return "already_set_aside";
  if (String(data.imageId || "") !== planned.imageId) return "item_changed";
  if (String(data.voteType || "") !== planned.voteType) return "vote_changed";
  if (toMs(data.timestamp) !== planned.timestampMs) return "revoted";
  return "";
}

async function commitAll(db, writes) {
  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    for (const [ref, data] of writes.slice(i, i + 400)) batch.update(ref, data);
    await batch.commit();
  }
}

// Votes changed outside the API, so every vote-derived cache must rebuild: the votes ledger (full rescan),
// the ratings summary and the scoreboard.
async function invalidateCaches(db) {
  const state = db.collection("systemState");
  const { FieldValue } = await import("firebase-admin/firestore");
  const reason = `script:${TAG}`;
  await Promise.all([
    state.doc("votes-ledger").set({ resetAtMs: Date.now(), resetReason: reason }, { merge: true }),
    state.doc("ratings-summary").set({ invalidatedAt: FieldValue.serverTimestamp() }, { merge: true }),
    state.doc("scoreboard").set({ invalidatedAt: FieldValue.serverTimestamp(), invalidationReason: reason, builtAt: null }, { merge: true }),
  ]);
}

async function main() {
  const apply = process.argv.includes("--apply");
  const undo = process.argv.includes("--undo");
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");

  if (undo) {
    const marked = (await db.collection("votes").where("maintenanceSupersededBy", "==", TAG).get()).docs;
    console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", operation: "undo", votesToRestore: marked.length }));
    if (!apply) return;
    await commitAll(db, marked.map((doc) => [doc.ref, { supersededAt: FieldValue.delete(),
      supersededReason: FieldValue.delete(), maintenanceSupersededBy: FieldValue.delete() }]));
    await invalidateCaches(db);
    console.log(JSON.stringify({ restored: marked.length, cachesInvalidated: true }));
    return;
  }

  const plan = JSON.parse(readFileSync(PLAN_FILE, "utf8"));
  const refs = plan.votes.map((vote) => db.collection("votes").doc(vote.id));
  const snaps = [];
  for (let i = 0; i < refs.length; i += 300) snaps.push(...await db.getAll(...refs.slice(i, i + 300)));
  const rows = plan.votes.map((vote, i) => ({ vote, ref: refs[i],
    reason: checkVote(vote, { exists: snaps[i].exists, data: snaps[i].exists ? snaps[i].data() : null }) }));
  const ready = rows.filter((row) => !row.reason);
  const held = rows.filter((row) => row.reason);
  const hash = planHash(ready.map((row) => row.vote.id));
  const count = (list, fn) => list.reduce((acc, row) => { const k = fn(row); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", operation: "set-aside",
    planVotes: plan.votes.length, ready: ready.length, readyByReader: count(ready, (row) => row.vote.who),
    readyByVote: count(ready, (row) => row.vote.voteType), itemsAffected: new Set(ready.map((row) => row.vote.imageId.toLowerCase())).size,
    heldByReason: count(held, (row) => row.reason), planHash: hash, approvedHash: plan.approvedHash || null }, null, 2));
  for (const row of held) console.log(JSON.stringify({ held: row.reason, vote: row.vote.id, item: row.vote.imageId }));
  if (!apply) return;
  if (!plan.approvedHash || plan.approvedHash !== hash) {
    console.log(JSON.stringify({ stopped: "planHash does not match the plan file's approvedHash; nothing written" }));
    process.exitCode = 1;
    return;
  }
  await commitAll(db, ready.map((row) => [row.ref, { supersededAt: FieldValue.serverTimestamp(),
    supersededReason: REASON, maintenanceSupersededBy: TAG }]));
  await invalidateCaches(db);
  console.log(JSON.stringify({ setAside: ready.length, cachesInvalidated: true }));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => { console.error(error); process.exitCode = 1; });
