// Put Catalog poem keys on Poetry Please YouTube videos from the reviewed plan
// docs/handoffs/video-poem-key-plan-2026-12-02.json (Sam approved writing the 431, 2026-12-02).
// Source: button-poetry-catalog post_links/run-history-video-snapshot-2026-11-20.csv, exact YouTube id.
//
//   node backfill_video_poem_keys.js                 dry run: counts and ids only
//   node backfill_video_poem_keys.js --apply         write every writable row
//   node backfill_video_poem_keys.js --undo --apply  remove the keys this job wrote
//
// Each row is rechecked against the live video first: still YouTube, same YouTube id, no key yet.
// Existing keys are never overwritten. Written docs carry poemKeyAttachedBy, so --undo removes
// exactly what this job wrote. Writes are guarded by the doc's update time. One content-feed
// refresh after an apply. Prints ids and counts only (this repository's logs are public).
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { planVideoPoemKey, planVideoPoemKeyUndo, validPlanItem, VIDEO_POEM_KEY_TAG } from "./video-poem-keys.js";

const PLAN = new URL("../docs/handoffs/video-poem-key-plan-2026-12-02.json", import.meta.url);
const apply = process.argv.includes("--apply");
const undo = process.argv.includes("--undo");
const bump = (map, key) => { map[key] = (map[key] || 0) + 1; };

async function main() {
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");
  const videos = db.collection("videos");
  const report = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "attach", skipped: {} };
  const writes = [];

  if (undo) {
    const snap = await videos.where("poemKeyAttachedBy", "==", VIDEO_POEM_KEY_TAG).get();
    report.tagged = snap.size;
    for (const doc of snap.docs) {
      const out = planVideoPoemKeyUndo(doc.data());
      if (out.reason) { bump(report.skipped, out.reason); continue; }
      writes.push({ doc, patch: Object.fromEntries(out.remove.map((f) => [f, FieldValue.delete()])) });
    }
  } else {
    const raw = readFileSync(PLAN);
    const plan = JSON.parse(raw);
    report.planSha256 = createHash("sha256").update(raw).digest("hex");
    const items = plan.items || [];
    if (items.length !== plan.count || !items.every(validPlanItem) || new Set(items.map((i) => i.id)).size !== items.length) {
      throw new Error("invalid_plan");
    }
    report.planRows = items.length;
    report.otherKeyIds = [];
    for (let offset = 0; offset < items.length; offset += 300) {
      const part = items.slice(offset, offset + 300);
      const docs = await db.getAll(...part.map((item) => videos.doc(item.id)));
      docs.forEach((doc, i) => {
        const out = planVideoPoemKey(doc.exists ? doc.data() : null, part[i]);
        if (out.reason) {
          bump(report.skipped, out.reason);
          if (out.reason === "has_other_key") report.otherKeyIds.push(part[i].id);
          return;
        }
        writes.push({ doc, patch: { ...out.fields, poemKeyAttachedAt: FieldValue.serverTimestamp() } });
      });
    }
  }

  report.toWrite = writes.length;
  if (apply && writes.length) {
    let written = 0;
    report.failedIds = [];
    for (let offset = 0; offset < writes.length; offset += 400) {
      const part = writes.slice(offset, offset + 400);
      const results = await Promise.allSettled(part.map(({ doc, patch }) => doc.ref.update(patch, { lastUpdateTime: doc.updateTime })));
      results.forEach((r, i) => { if (r.status === "fulfilled") written += 1; else report.failedIds.push(part[i].doc.id); });
    }
    report.written = written;
    await db.collection("systemState").doc("content-feed").set({
      // The generation bump is what tells warm servers their copy is stale.
      generation: FieldValue.increment(1), invalidatedAt: FieldValue.serverTimestamp(), builtAt: null,
      invalidationReason: `script:${VIDEO_POEM_KEY_TAG}`, invalidatedBy: "script", invalidationCaller: "",
    }, { merge: true });
    report.contentFeedInvalidated = true;
    if (report.failedIds.length) process.exitCode = 1;
  }
  report.sampleIds = writes.slice(0, 25).map((w) => w.doc.id);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
