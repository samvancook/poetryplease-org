// Hide obvious exact duplicates (Sam OK'd a dry run, 2026-12-04; thread "Make assigning reads easy").
//
// The plan, docs/handoffs/duplicate-hide-plan-2026-12-04.json, lists sets of copies of the same piece:
// every copy has the same type, title, author and book, and they share one image file (graphics) or
// identical text (excerpts, full poems). In each set one copy is kept and the others are hidden with the
// admin Content Library's reviewOnly flag, the same way hide_broken_short_full_poems.js hides records.
// Nothing is deleted and no votes move: a hidden copy must have no votes. Undo puts back what this changed.
//
//   node hide_duplicates_2026_12_04.js                   dry run (read-only): rechecks every set live
//   node hide_duplicates_2026_12_04.js --apply           hide; refuses unless the dry run's planHash equals
//                                                        the plan file's approvedHash
//   node hide_duplicates_2026_12_04.js --undo [--apply]  unhide everything this script hid
//
// Prints ids, types and counts only, never poem text: this repository's logs are public.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const TAG = "maintenance:hide_duplicates_2026_12_04";
const PLAN_FILE = new URL("../docs/handoffs/duplicate-hide-plan-2026-12-04.json", import.meta.url);
const COLLECTIONS = ["graphics", "excerpts", "fullPoems"];

const norm = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const fileKey = (value) => String(value ?? "").toLowerCase().replace(/\.(png|jpe?g)$/, "").trim();

// Why a set can't be hidden as planned right now, or "" when it can.
// docs: { keep, hide: [...] } of plain objects ({ exists, data }); votes: Map id -> live vote count.
export function checkSet(set, docs, votes) {
  const all = [docs.keep, ...docs.hide];
  if (all.some((doc) => !doc?.exists)) return "missing";
  const data = all.map((doc) => doc.data);
  if (data.some((d) => d.reviewOnly === true || d.catalogRetired === true)) return "already_hidden";
  const same = (fn) => new Set(data.map(fn)).size === 1;
  if (!same((d) => String(d.imageType || "").toUpperCase()) || !same((d) => norm(d.title))
    || !same((d) => norm(d.author)) || !same((d) => norm(d.book))) return "details_differ";
  if (set.match === "file" ? !same((d) => fileKey(d.sourceFileName)) || !fileKey(data[0].sourceFileName)
    : !same((d) => norm(d.excerpt)) || norm(data[0].excerpt).length <= 20) return "content_differs";
  if (set.hide.some((id) => (votes.get(id) || 0) > 0)) return "hidden_copy_has_votes";
  return "";
}

export function planHash(sets) {
  const rows = sets.map((set) => [set.collection, set.keep, [...set.hide].sort()]);
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex").slice(0, 32);
}

async function voteCount(db, id) {
  const ids = [...new Set([id, id.toLowerCase()])];
  const counts = await Promise.all(ids.map((value) => db.collection("votes").where("imageId", "==", value).count().get()));
  return counts.reduce((sum, snap) => sum + Number(snap.data().count || 0), 0);
}

async function inChunks(list, size, fn) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(...await Promise.all(list.slice(i, i + size).map(fn)));
  return out;
}

async function main() {
  const apply = process.argv.includes("--apply");
  const undo = process.argv.includes("--undo");
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");

  if (undo) {
    const snaps = await Promise.all(COLLECTIONS.map((name) => db.collection(name).where("maintenanceHiddenBy", "==", TAG).get()));
    const docs = snaps.flatMap((snap) => snap.docs);
    console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", operation: "undo", hidden: docs.length }));
    if (apply) {
      for (let i = 0; i < docs.length; i += 400) {
        const batch = db.batch();
        for (const doc of docs.slice(i, i + 400)) {
          batch.update(doc.ref, { reviewOnly: doc.get("maintenancePreviousReviewOnly") === true,
            maintenancePreviousReviewOnly: FieldValue.delete(), maintenanceHiddenBy: FieldValue.delete(),
            maintenanceHiddenNote: FieldValue.delete(), maintenanceDuplicateOf: FieldValue.delete() });
        }
        await batch.commit();
      }
      await invalidateFeed(db, FieldValue);
      console.log(JSON.stringify({ unhidden: docs.length }));
    }
    return;
  }

  const plan = JSON.parse(readFileSync(PLAN_FILE, "utf8"));
  const read = async (collection, id) => {
    const snap = await db.collection(collection).doc(id).get();
    return { exists: snap.exists, data: snap.exists ? snap.data() : null, ref: snap.ref };
  };
  const checked = await inChunks(plan.sets, 20, async (set) => {
    const [keep, ...hide] = await Promise.all([set.keep, ...set.hide].map((id) => read(set.collection, id)));
    const votes = new Map(await Promise.all(set.hide.map(async (id) => [id, await voteCount(db, id)])));
    return { set, docs: { keep, hide }, reason: checkSet(set, { keep, hide }, votes) };
  });
  const ok = checked.filter((row) => !row.reason);
  const held = checked.filter((row) => row.reason);
  const hash = planHash(ok.map((row) => row.set));
  const count = (rows, fn) => rows.reduce((acc, row) => { const k = fn(row); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", operation: "hide",
    planSets: plan.sets.length, readySets: ok.length, copiesToHide: ok.reduce((n, row) => n + row.set.hide.length, 0),
    readyByType: count(ok, (row) => row.set.type), heldByReason: count(held, (row) => row.reason),
    planHash: hash, approvedHash: plan.approvedHash || null }, null, 2));
  for (const row of held) console.log(JSON.stringify({ held: row.reason, collection: row.set.collection, keep: row.set.keep, hide: row.set.hide }));
  for (const row of ok) console.log(JSON.stringify({ keep: row.set.keep, hide: row.set.hide }));
  if (!apply) return;
  if (!plan.approvedHash || plan.approvedHash !== hash) {
    console.log(JSON.stringify({ stopped: "planHash does not match the plan file's approvedHash; nothing written" }));
    process.exitCode = 1;
    return;
  }
  const writes = ok.flatMap((row) => row.docs.hide.map((doc) => ({ doc, keep: row.set.keep })));
  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    for (const { doc, keep } of writes.slice(i, i + 400)) {
      batch.update(doc.ref, { reviewOnly: true, maintenancePreviousReviewOnly: doc.data.reviewOnly === true,
        maintenanceHiddenBy: TAG, maintenanceDuplicateOf: keep,
        maintenanceHiddenNote: "Exact duplicate of the kept copy; hidden per Sam 2026-12-04." });
    }
    await batch.commit();
  }
  await invalidateFeed(db, FieldValue);
  console.log(JSON.stringify({ hidden: writes.length, contentFeedInvalidated: true }));
}

async function invalidateFeed(db, FieldValue) {
  await db.collection("systemState").doc("content-feed").set({
    // The generation bump is what tells warm servers their copy is stale.
    generation: FieldValue.increment(1), invalidatedAt: FieldValue.serverTimestamp(), builtAt: null,
    invalidationReason: `script:${TAG}`, invalidatedBy: "script", invalidationCaller: "" }, { merge: true });
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => { console.error(error); process.exitCode = 1; });
