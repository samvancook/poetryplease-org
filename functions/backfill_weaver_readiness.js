// Certify 19 existing Weaver videos as caption-ready from docs/handoffs/weaver-readiness-plan-2026-12-04.json
// (Weaver handoff "EXECUTE — 18 video certificates + authorized Broken Oaths correction", 2026-12-04).
//
//   node backfill_weaver_readiness.js                 dry run: per-video result and receipt preview
//   node backfill_weaver_readiness.js --apply         write the bindings (and the one caption fix)
//   node backfill_weaver_readiness.js --undo --apply  remove the bindings this job wrote, restore the caption
//
// Writes only weaverReadinessBinding (+ a tag) on each video, and on Broken Oaths' caption only the
// text and its fingerprint, with the correction appended to captionCorrections. Every row is rechecked
// live first (Storage size/md5/generation, caption text, ids) and the binding must pass the same
// validator the receipt route uses, or nothing is written for that video. Never replaces an
// existing binding. No imports, no media changes, no Weaver writes.
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { runInNewContext } from "node:vm";
import {
  READINESS_TAG, validPlanItem, planCaptionCorrection, buildBinding, checkLive, planUndo, toIso,
} from "./weaver-readiness-certify.js";

const PLAN = new URL("../docs/handoffs/weaver-readiness-plan-2026-12-04.json", import.meta.url);
const apply = process.argv.includes("--apply");
const undo = process.argv.includes("--undo");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

// The receipt validator itself, so a binding is only written if the live receipt route will accept it.
function loadValidator() {
  const source = readFileSync(new URL("./index.js", import.meta.url), "utf8");
  const start = source.indexOf("function buildWeaverVideoReadiness(");
  const end = source.indexOf("async function readWeaverVideoReadiness(", start);
  if (start < 0 || end < 0) throw new Error("validator_not_found");
  return runInNewContext(source.slice(start, end) + ";buildWeaverVideoReadiness", {
    normalizeTimestamp: (value) => { const iso = toIso(value); return iso ? new Date(iso) : null; },
    normalizeText: (value) => String(value ?? "").trim(),
    buildExcerptFingerprint: (value) => String(value ?? "").trim().normalize("NFKC").replace(/\s+/g, " ").toLowerCase(),
    extractGoogleDriveFileId: (value) => String(value || "").match(/\/d\/([^/?#]+)/)?.[1] ||
      String(value || "").match(/[?&]id=([^&#]+)/)?.[1] || "",
    sha256, COLLECTIONS: { videos: "videos" },
  });
}

async function main() {
  initializeApp({ storageBucket: "poetry-please.firebasestorage.app" });
  const db = getFirestore(undefined, "poetrypleasedatabase");
  const bucket = getStorage().bucket();
  const videos = db.collection("videos");
  const excerpts = db.collection("excerpts");
  const assets = db.collection("contentAssets");
  const report = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "certify", rows: [] };

  if (undo) {
    const snap = await videos.where("weaverReadinessCertifiedBy", "==", READINESS_TAG).get();
    report.tagged = snap.size;
    const raw = JSON.parse(readFileSync(PLAN));
    const corrections = new Map(raw.items.filter((i) => i.correction).map((i) => [i.id, i]));
    for (const doc of snap.docs) {
      const out = planUndo(doc.data());
      const row = { id: doc.id, result: out.reason || "remove_binding" };
      if (!out.reason && apply) {
        await db.runTransaction(async (t) => {
          const item = corrections.get(doc.id);
          const ref = item ? excerpts.doc(item.canonicalExcerptId) : null;
          const [fresh, ex] = await Promise.all([t.get(doc.ref), ref ? t.get(ref) : null]);
          if (planUndo(fresh.data()).reason) throw new Error("changed_during_undo");
          t.update(doc.ref, Object.fromEntries(out.remove.map((f) => [f, FieldValue.delete()])));
          if (item) {
            if (ex?.data()?.excerpt === item.correction.after) {
              t.update(ref, {
                excerpt: item.correction.before,
                excerptFingerprint: String(item.correction.before).trim().normalize("NFKC").replace(/\s+/g, " ").toLowerCase(),
                captionCorrections: FieldValue.arrayUnion({ date: new Date().toISOString(), undoneBy: READINESS_TAG, restored: item.correction.before }),
                updatedAt: FieldValue.serverTimestamp(),
              });
              row.captionRestored = true;
            }
          }
        });
        row.written = true;
      }
      report.rows.push(row);
    }
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const raw = readFileSync(PLAN);
  const plan = JSON.parse(raw);
  report.planSha256 = sha256(raw);
  if (plan.items.length !== plan.count || !plan.items.every(validPlanItem) ||
      new Set(plan.items.map((i) => i.id)).size !== plan.items.length) throw new Error("invalid_plan");
  const validate = loadValidator();
  const certifiedAt = new Date().toISOString();
  let captionChanged = false;

  for (const item of plan.items) {
    const row = { id: item.id, title: item.title };
    report.rows.push(row);
    const [videoDoc, assetDoc, excerptDoc] = await Promise.all([
      videos.doc(item.id).get(), assets.doc(item.assetId).get(), excerpts.doc(item.canonicalExcerptId).get(),
    ]);
    let storageMetadata = null;
    try { [storageMetadata] = await bucket.file(item.storagePath).getMetadata(); } catch (error) {
      if (Number(error.code) !== 404) throw error;
    }
    const video = videoDoc.data(); const asset = assetDoc.data(); const excerpt = excerptDoc.data();
    const live = checkLive({ item, video, asset, excerpt, storageMetadata });
    if (live) { row.result = live; continue; }
    const correction = planCaptionCorrection(excerpt, item, sha256);
    if (correction.reason) { row.result = correction.reason; continue; }
    const captionAfter = correction.patch ? { ...excerpt, ...correction.patch } : excerpt;
    const binding = buildBinding({ item, video, asset, excerpt: captionAfter, certifiedAt, evidenceUrl: plan.handoff, sha256 });
    const receipt = validate(item.id, video, binding, asset, captionAfter, new Date(), storageMetadata);
    if (!receipt) { row.result = "validator_rejects"; continue; }
    row.result = "ok";
    row.captionCorrection = !!correction.patch;
    row.preview = {
      mediaStatus: receipt.media.status, assetId: receipt.media.assetId, outputFileId: receipt.media.outputFileId,
      canonicalExcerptId: receipt.caption.canonicalExcerptId, approvedAt: receipt.caption.approvedAt,
      fingerprintSha256: sha256(receipt.caption.fingerprint), fromMs: receipt.caption.fromMs, toMs: receipt.caption.toMs,
    };
    if (!apply) continue;
    await db.runTransaction(async (t) => {
      const [v, e] = await Promise.all([t.get(videoDoc.ref), t.get(excerptDoc.ref)]);
      if (v.data()?.weaverReadinessBinding) throw new Error("binding_appeared");
      if (String(e.data()?.excerpt || "") !== String(excerpt.excerpt || "")) throw new Error("caption_changed_during_write");
      if (correction.patch) {
        t.update(excerptDoc.ref, {
          ...correction.patch, captionCorrections: FieldValue.arrayUnion(correction.entry),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      t.update(videoDoc.ref, {
        weaverReadinessBinding: binding, weaverReadinessCertifiedBy: READINESS_TAG,
        weaverReadinessCertifiedAt: FieldValue.serverTimestamp(),
      });
    });
    if (correction.patch) captionChanged = true;
    // Read back through the validator, the same way the receipt route does.
    const [v2, e2] = await Promise.all([videos.doc(item.id).get(), excerpts.doc(item.canonicalExcerptId).get()]);
    const after = validate(item.id, v2.data(), v2.data().weaverReadinessBinding, asset, e2.data(), new Date(), storageMetadata);
    row.written = true;
    row.readback = after ? {
      checkedAt: after.checkedAt, sourceRecordId: after.sourceRecordId, canonicalVideoId: after.canonicalVideoId,
      assetId: after.media.assetId, outputFileId: after.media.outputFileId, canonicalExcerptId: after.caption.canonicalExcerptId,
      approvedAt: after.caption.approvedAt, fingerprintSha256: sha256(after.caption.fingerprint), certifiedAt: after.certifiedAt,
    } : "READBACK_FAILED";
    if (!after) process.exitCode = 1;
  }

  if (apply && captionChanged) {
    await db.collection("systemState").doc("content-feed").set({
      generation: FieldValue.increment(1), invalidatedAt: FieldValue.serverTimestamp(), builtAt: null,
      invalidationReason: `script:${READINESS_TAG}`, invalidatedBy: "script", invalidationCaller: "",
    }, { merge: true });
    report.contentFeedInvalidated = true;
  }
  report.summary = report.rows.reduce((acc, r) => { acc[r.result] = (acc[r.result] || 0) + 1; return acc; }, {});
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
