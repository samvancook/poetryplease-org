// Take past submitters out of the contest tool's list (contestPastSubmitters) without losing them:
// each row moves to contestPastSubmittersRemoved with the plan's tag and reason, and --undo moves
// it back. Removed people drop out of contestNotificationAudience at once, including from a send
// that is under way. Sam, 2026-12-14: take out the addresses Mailchimp confirmed as bounces.
//
// The plan file lists doc ids only (sha256 of the email, see pastSubmitterDocId), never addresses:
// the repo is public.
//
//   node contest_past_submitters_remove.js PLAN                 dry run: counts only
//   node contest_past_submitters_remove.js PLAN --apply         moves the rows aside
//   node contest_past_submitters_remove.js PLAN --undo --apply  puts this tag's rows back
import { readFileSync } from "node:fs";
import { PAST_SUBMITTERS_COLLECTION } from "./contest-past-submitters.js";

export const REMOVED_COLLECTION = "contestPastSubmittersRemoved";

export function validateRemovalPlan(plan) {
  if (!plan || !/^[a-z0-9-]+$/.test(plan.tag || "")) throw new Error("plan_tag_invalid");
  if (!String(plan.reason || "").trim()) throw new Error("plan_reason_missing");
  const ids = [...new Set(plan.ids || [])];
  if (!ids.length || ids.some((id) => !/^[0-9a-f]{40}$/.test(id))) throw new Error("plan_ids_invalid");
  return { tag: plan.tag, reason: String(plan.reason).trim(), ids };
}

async function run() {
  const argv = process.argv.slice(2);
  const file = argv.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("usage: node contest_past_submitters_remove.js PLAN [--apply] [--undo]");
  const plan = validateRemovalPlan(JSON.parse(readFileSync(file, "utf8")));
  const apply = argv.includes("--apply"), undo = argv.includes("--undo");
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp();
  const fs = getFirestore(undefined, "poetrypleasedatabase");
  const live = fs.collection(PAST_SUBMITTERS_COLLECTION), removed = fs.collection(REMOVED_COLLECTION);
  const out = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "remove", tag: plan.tag, ids: plan.ids.length };
  const from = undo ? removed : live, to = undo ? live : removed;
  const snaps = [];
  for (let i = 0; i < plan.ids.length; i += 300) snaps.push(...await fs.getAll(...plan.ids.slice(i, i + 300).map((id) => from.doc(id))));
  const found = snaps.filter((s) => s.exists && (!undo || s.data()?.removedTag === plan.tag));
  out.found = found.length;
  out.byGroup = found.reduce((acc, s) => ({ ...acc, [s.data()?.group || "?"]: (acc[s.data()?.group || "?"] || 0) + 1 }), {});
  if (apply) {
    for (let i = 0; i < found.length; i += 200) {
      const batch = fs.batch();
      for (const snap of found.slice(i, i + 200)) {
        const data = { ...snap.data() };
        if (undo) { delete data.removedTag; delete data.removedReason; delete data.removedAt; }
        else Object.assign(data, { removedTag: plan.tag, removedReason: plan.reason, removedAt: FieldValue.serverTimestamp() });
        batch.set(to.doc(snap.id), data);
        batch.delete(snap.ref);
      }
      await batch.commit();
    }
    out.moved = found.length;
    out.listAfter = (await live.count().get()).data().count;
  }
  console.log(JSON.stringify(out, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) run().catch((err) => { console.error(err); process.exit(1); });
