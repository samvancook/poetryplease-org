// Put Catalog poem keys on graphics (QI, INT, FPI) from the reviewed plan
// docs/handoffs/graphic-poem-key-plan-2026-12-02.json (Sam OK'd building this, 2026-12-02).
//
//   node backfill_graphic_poem_keys.js                    dry run: counts and ids only
//   node backfill_graphic_poem_keys.js --limit 25 --apply  write the first 25 writable rows (canary)
//   node backfill_graphic_poem_keys.js --apply             write every writable row
//   node backfill_graphic_poem_keys.js --undo [--apply]    remove the keys this job wrote
//
// Each row is rechecked against the live graphic first: same type, title and book as the
// plan, and no poem key yet. Existing keys are never overwritten. Every written doc carries
// poemKeyAttachedBy, so --undo removes exactly what this job wrote. Writes are guarded by
// the doc's update time. Prints ids and counts only (this repository's logs are public).
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { planGraphicPoemKey, planGraphicPoemKeyUndo, validPlanItem, GRAPHIC_POEM_KEY_TAG } from "./graphic-poem-keys.js";

const PLAN = new URL("../docs/handoffs/graphic-poem-key-plan-2026-12-02.json", import.meta.url);
const apply = process.argv.includes("--apply");
const undo = process.argv.includes("--undo");
const limitArg = process.argv.indexOf("--limit");
const limit = limitArg < 0 ? 0 : Number(process.argv[limitArg + 1]);
if (limitArg >= 0 && !(Number.isInteger(limit) && limit > 0)) throw new Error("limit must be a whole number above 0");

const bump = (map, key) => { map[key] = (map[key] || 0) + 1; };

async function main() {
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");
  const graphics = db.collection("graphics");
  const report = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "attach" };
  let writes = [];

  if (undo) {
    const snap = await graphics.where("poemKeyAttachedBy", "==", GRAPHIC_POEM_KEY_TAG).get();
    report.tagged = snap.size; report.skipped = {};
    for (const doc of snap.docs) {
      const out = planGraphicPoemKeyUndo(doc.data());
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
    report.skipped = {}; report.writableByType = {}; report.otherKeyIds = [];
    for (let offset = 0; offset < items.length; offset += 300) {
      const part = items.slice(offset, offset + 300);
      const docs = await db.getAll(...part.map((item) => graphics.doc(item.id)));
      docs.forEach((doc, i) => {
        const item = part[i];
        const out = planGraphicPoemKey(doc.exists ? doc.data() : null, item);
        if (out.reason) {
          bump(report.skipped, out.reason);
          if (out.reason === "has_other_key") report.otherKeyIds.push(item.id);
          return;
        }
        bump(report.writableByType, item.type);
        writes.push({ doc, patch: { ...out.fields, poemKeyAttachedAt: FieldValue.serverTimestamp() } });
      });
    }
    report.writable = writes.length;
    if (limit) writes = writes.slice(0, limit);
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
      invalidationReason: `script:${GRAPHIC_POEM_KEY_TAG}`, invalidatedBy: "script", invalidationCaller: "",
    }, { merge: true });
    report.contentFeedInvalidated = true;
    if (report.failedIds.length) process.exitCode = 1;
  }
  report.sampleIds = writes.slice(0, 25).map((w) => w.doc.id);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
