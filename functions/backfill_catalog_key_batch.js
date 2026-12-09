// Put Catalog-checked poem keys on PP videos and excerpts from the reviewed plan (2026-12-09: +34 rows,
// catalog verdicts of 2026-12-08 and the newly minted BPP-09059, both OK'd by Sam)
// docs/handoffs/catalog-key-batch-plan-2026-12-02.json:
//   361 videos (catalog answer of 2026-12-02), 1,493 blank excerpt keys from excerpt master
//   2026-11-24-a (title-checked), 14 excerpt keys switched per the catalog's use_file verdicts.
//
//   node backfill_catalog_key_batch.js                 dry run: counts and ids only
//   node backfill_catalog_key_batch.js --apply         write every writable row
//   node backfill_catalog_key_batch.js --undo --apply  put back what this job changed
//
// Each row is rechecked against the live doc first (same YouTube id / excerpt text, and still the
// key the plan expects). Written docs carry poemKeyAttachedBy plus the prior key fields, so --undo
// restores exactly what was there. Writes are guarded by the doc's update time. One content-feed
// refresh after an apply. Prints ids and counts only (this repository's logs are public).
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { planBatchKey, planBatchUndo, validBatchItem, CATALOG_KEY_BATCH_TAG } from "./catalog-key-batch.js";

const PLAN = new URL("../docs/handoffs/catalog-key-batch-plan-2026-12-02.json", import.meta.url);
const apply = process.argv.includes("--apply");
const undo = process.argv.includes("--undo");
const bump = (map, key) => { map[key] = (map[key] || 0) + 1; };

async function main() {
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");
  const report = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "attach", skipped: {}, byCollection: {} };
  const writes = [];

  if (undo) {
    for (const name of ["videos", "excerpts"]) {
      const snap = await db.collection(name).where("poemKeyAttachedBy", "==", CATALOG_KEY_BATCH_TAG).get();
      for (const doc of snap.docs) {
        const out = planBatchUndo(doc.data());
        if (out.reason) { bump(report.skipped, out.reason); continue; }
        const patch = Object.fromEntries(out.remove.map((f) => [f, FieldValue.delete()]));
        for (const [f, v] of Object.entries(out.restore)) patch[f] = v === null ? FieldValue.delete() : v;
        writes.push({ doc, patch });
        bump(report.byCollection, name);
      }
    }
  } else {
    const raw = readFileSync(PLAN);
    const plan = JSON.parse(raw);
    report.planSha256 = createHash("sha256").update(raw).digest("hex");
    const items = plan.items || [];
    const ids = new Set(items.map((i) => `${i.collection}/${i.id}`));
    if (plan.tag !== CATALOG_KEY_BATCH_TAG || items.length !== plan.count || !items.every(validBatchItem) || ids.size !== items.length) {
      throw new Error("invalid_plan");
    }
    report.planRows = items.length;
    report.otherKeyIds = [];
    for (let offset = 0; offset < items.length; offset += 300) {
      const part = items.slice(offset, offset + 300);
      const docs = await db.getAll(...part.map((item) => db.collection(item.collection).doc(item.id)));
      docs.forEach((doc, i) => {
        const item = part[i];
        const out = planBatchKey(doc.exists ? doc.data() : null, item);
        if (out.reason) {
          bump(report.skipped, `${item.collection}:${out.reason}`);
          if (out.reason === "has_other_key") report.otherKeyIds.push(item.id);
          return;
        }
        bump(report.byCollection, `${item.collection}:${item.expectPoemKey ? "switch" : "fill"}`);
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
      invalidationReason: `script:${CATALOG_KEY_BATCH_TAG}`, invalidatedBy: "script", invalidationCaller: "",
    }, { merge: true });
    report.contentFeedInvalidated = true;
    if (report.failedIds.length) process.exitCode = 1;
  }
  report.sampleIds = writes.slice(0, 25).map((w) => w.doc.id);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
