// Point assigned reads at the kept copy of a hidden duplicate (thread "Make assigning reads easy", 2026-12-04).
//
// The three duplicate jobs of 2026-12-04 hid extra copies and moved their votes to the kept copy. Read assignment
// lists (readAssignments.itemIds) still name the hidden copies, so those reads show as Removed and are no longer
// assigned to anyone. This swaps each hidden id for its kept copy in the same list, unless that list already has
// the kept copy. A reader's vote already moved with the copy, so a read they finished shows as done again.
// No email is sent. Each changed list records its swaps in duplicateSwaps, which undo reverses.
//
//   node swap_assigned_duplicates_2026_12_04.js                   dry run (read-only)
//   node swap_assigned_duplicates_2026_12_04.js --apply           swap
//   node swap_assigned_duplicates_2026_12_04.js --undo [--apply]  put the hidden ids back
//
// Prints counts only, never reader emails: this repository's logs are public.
import { readFileSync } from "node:fs";

// --round dec14 is the second round (2026-12-14): the catalog cleanup (excerpts; kept copy read from the hidden
// record's maintenanceDuplicateOf) and the keyed leftovers plan. It keeps its swaps in their own fields, so each
// round undoes separately, and it also changes lists the first round already changed.
const ROUND = process.argv.includes("--round") ? process.argv[process.argv.indexOf("--round") + 1] : "dec4";
const ROUNDS = {
  dec4: { tag: "maintenance:swap_assigned_duplicates_2026_12_04", swaps: "duplicateSwaps", by: "duplicateSwapsBy",
    plans: ["duplicate-hide-plan-2026-12-04.json", "duplicate-merge-plan-2026-12-04.json", "duplicate-merge-same-image-plan-2026-12-04.json"],
    hideTags: ["maintenance:hide_duplicates_2026_12_04", "maintenance:merge_duplicates_2026_12_04",
      "maintenance:merge_duplicates_same_image_2026_12_04"], lookupExcerpts: false },
  dec14: { tag: "maintenance:swap_assigned_duplicates_2026_12_14", swaps: "duplicateSwaps20261214", by: "duplicateSwapsBy20261214",
    plans: ["duplicate-merge-keyed-plan-2026-12-14.json"],
    hideTags: ["maintenance:merge_duplicates_keyed_2026_12_14", "maintenance:retire_catalog_cleanup_2026_12_14"], lookupExcerpts: true },
};
if (!ROUNDS[ROUND]) throw new Error(`unknown --round ${ROUND}`);
const { tag: TAG, swaps: SWAPS, by: BY, plans: PLANS, lookupExcerpts: LOOKUP_EXCERPTS } = ROUNDS[ROUND];
const HIDE_TAGS = new Set(ROUNDS[ROUND].hideTags);

export function keptCopyByHiddenId(plans) {
  const out = new Map();
  for (const plan of plans) for (const set of plan.sets) for (const id of set.hide) out.set(id, { keep: set.keep, collection: set.collection });
  return out;
}

// itemIds: one list. Returns { itemIds, swaps: [{ from, to }], skipped } with each hidden id replaced by its kept
// copy in place, unless the list already holds that kept copy (or an earlier swap put it there).
export function swapList(itemIds, keptById, confirmedHidden) {
  const present = new Set(itemIds);
  const swaps = [];
  let skipped = 0;
  const next = itemIds.map((id) => {
    const kept = keptById.get(id);
    if (!kept || !confirmedHidden.has(id)) return id;
    if (present.has(kept.keep)) { skipped += 1; return id; }
    present.add(kept.keep);
    swaps.push({ from: id, to: kept.keep });
    return kept.keep;
  });
  return { itemIds: next, swaps, skipped };
}

async function main() {
  const apply = process.argv.includes("--apply");
  const undo = process.argv.includes("--undo");
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");
  const shares = (await db.collection("readAssignments").get()).docs;

  if (undo) {
    const changed = shares.filter((doc) => doc.get(BY) === TAG);
    let restored = 0;
    const writes = changed.map((doc) => {
      const back = new Map((doc.get(SWAPS) || []).map((s) => [s.to, s.from]));
      restored += back.size;
      return [doc.ref, { itemIds: (doc.get("itemIds") || []).map((id) => back.get(id) || id),
        [SWAPS]: FieldValue.delete(), [BY]: FieldValue.delete() }];
    });
    console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", operation: "undo", lists: changed.length, restored }));
    if (!apply) return;
    const batch = db.batch();
    for (const [ref, data] of writes) batch.update(ref, data);
    if (writes.length) await batch.commit();
    console.log(JSON.stringify({ undone: true }));
    return;
  }

  const keptById = keptCopyByHiddenId(PLANS.map((file) =>
    JSON.parse(readFileSync(new URL(`../docs/handoffs/${file}`, import.meta.url), "utf8"))));
  const allAssigned = [...new Set(shares.flatMap((doc) => doc.get("itemIds") || []))];
  if (LOOKUP_EXCERPTS) {
    // Catalog cleanup has no set list: the hidden excerpt names its kept copy. Only assigned ids are read.
    await Promise.all(allAssigned.filter((id) => !keptById.has(id)).map(async (id) => {
      const snap = await db.collection("excerpts").doc(id).get();
      const keep = snap.exists ? String(snap.get("maintenanceDuplicateOf") || "") : "";
      if (keep && HIDE_TAGS.has(snap.get("maintenanceHiddenBy"))) keptById.set(id, { keep, collection: "excerpts" });
    }));
  }
  const assigned = allAssigned.filter((id) => keptById.has(id));
  // Only swap ids that really are hidden now as a duplicate of that kept copy (an undo may have put one back).
  const confirmedHidden = new Set();
  await Promise.all(assigned.map(async (id) => {
    const { keep, collection } = keptById.get(id);
    const snap = await db.collection(collection).doc(id).get();
    if (snap.exists && snap.get("reviewOnly") === true && HIDE_TAGS.has(snap.get("maintenanceHiddenBy"))
      && snap.get("maintenanceDuplicateOf") === keep) confirmedHidden.add(id);
  }));
  const writes = [];
  let swapped = 0;
  let skipped = 0;
  for (const doc of shares) {
    if (doc.get(BY)) continue;
    const result = swapList(doc.get("itemIds") || [], keptById, confirmedHidden);
    skipped += result.skipped;
    if (!result.swaps.length) continue;
    swapped += result.swaps.length;
    writes.push([doc.ref, { itemIds: result.itemIds, [SWAPS]: result.swaps, [BY]: TAG,
      updatedAt: FieldValue.serverTimestamp() }]);
  }
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", lists: shares.length, listsChanged: writes.length,
    assignedHiddenCopies: assigned.length, confirmedHidden: confirmedHidden.size, swapped,
    keptCopyAlreadyInList: skipped }));
  if (!apply || !writes.length) return;
  const batch = db.batch();
  for (const [ref, data] of writes) batch.update(ref, data);
  await batch.commit();
  console.log(JSON.stringify({ swapped, listsChanged: writes.length, emailsSent: 0 }));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => { console.error(error); process.exitCode = 1; });
