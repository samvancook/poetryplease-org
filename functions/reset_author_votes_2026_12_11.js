// Give one author a fresh start on her own lane (Author Toolkit thread "Reset Aishatu's reviewed pieces", 2026-12-11).
//
// On her first visit she pressed the desktop "Poetry, Please" button to look through her pieces. For anyone who is
// not staff that button skips but saves a Meh vote (onSkip in public/app.js), so her whole lane was marked reviewed.
// The plan, docs/handoffs/reset-author-votes-plan-2026-12-11.json, lists every vote from that session. Each is set
// aside with supersededAt, the same mark the duplicate merge and the impossible-vote scrub use, so her lane, scores
// and the scoreboard stop counting it. Nothing is deleted. Undo clears every mark this script wrote.
//
//   node reset_author_votes_2026_12_11.js                   dry run (read-only): rechecks every vote live
//   node reset_author_votes_2026_12_11.js --apply           refuses unless the ready votes' hash equals approvedHash
//   node reset_author_votes_2026_12_11.js --undo [--apply]  put back every vote this script set aside
//   add --plan tgit-meh to run docs/handoffs/reset-author-meh-tgit-plan-2026-12-11.json instead (Sam, 2026-12-11:
//   "lets scrub the mehs for Francis"); it has its own tag, so its undo touches only its own votes.
//
// Prints counts and item ids only, never voter ids: this repository's logs are public.
import { readFileSync } from "node:fs";
import { checkVote, planHash } from "./scrub_impossible_votes_2026_12_09.js";

export const PLANS = {
  default: { tag: "maintenance:reset_author_votes_2026_12_11", reason: "author_requested_reset",
    file: new URL("../docs/handoffs/reset-author-votes-plan-2026-12-11.json", import.meta.url) },
  "tgit-meh": { tag: "maintenance:reset_author_meh_tgit_2026_12_11", reason: "author_skip_meh",
    file: new URL("../docs/handoffs/reset-author-meh-tgit-plan-2026-12-11.json", import.meta.url) },
};

export function pickPlan(argv = process.argv) {
  const at = argv.indexOf("--plan");
  const name = at >= 0 ? argv[at + 1] : "default";
  if (!PLANS[name]) throw new Error(`unknown plan ${name}`);
  return PLANS[name];
}

export function readPlan(plan = PLANS.default) {
  return JSON.parse(readFileSync(plan.file, "utf8"));
}

async function commitAll(db, writes) {
  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    for (const [ref, data] of writes.slice(i, i + 400)) batch.update(ref, data);
    await batch.commit();
  }
}

// Votes changed outside the API, so every vote-derived cache must rebuild. The per-user voted-ID cache in the
// function lives 10 minutes, so her lane refills within that.
async function invalidateCaches(db, FieldValue, TAG) {
  const state = db.collection("systemState");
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
  const { tag: TAG, reason: REASON } = pickPlan();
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
    await invalidateCaches(db, FieldValue, TAG);
    console.log(JSON.stringify({ restored: marked.length, cachesInvalidated: true }));
    return;
  }

  const plan = readPlan(pickPlan());
  const refs = plan.votes.map((vote) => db.collection("votes").doc(vote.id));
  const snaps = await db.getAll(...refs);
  const rows = plan.votes.map((vote, i) => ({ vote, ref: refs[i],
    reason: checkVote(vote, { exists: snaps[i].exists, data: snaps[i].exists ? snaps[i].data() : null }) }));
  const ready = rows.filter((row) => !row.reason);
  const held = rows.filter((row) => row.reason);
  const hash = planHash(ready.map((row) => row.vote.id));
  const count = (list, fn) => list.reduce((acc, row) => { const k = fn(row); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", operation: "set-aside",
    planVotes: plan.votes.length, ready: ready.length, readyByVote: count(ready, (row) => row.vote.voteType),
    itemsAffected: new Set(ready.map((row) => row.vote.imageId.toLowerCase())).size,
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
  await invalidateCaches(db, FieldValue, TAG);
  console.log(JSON.stringify({ setAside: ready.length, cachesInvalidated: true }));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => { console.error(error); process.exitCode = 1; });
