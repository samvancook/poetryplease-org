// Release Weaver videos that are hidden only because imports start hidden (Sam, 2026-12-08:
// "Yes, release 21 + automate"). Same rule as the weavervideoautorelease trigger
// (weaver-video-release.js): verified hosted copy AND a valid caption readiness certificate,
// checked with the receipt route's own validator. Hidden-on-purpose videos are skipped.
//
//   node release_weaver_videos.js                 dry run: every hidden Weaver video with its result
//   node release_weaver_videos.js --apply         show the ready ones (reviewOnly -> false)
//   node release_weaver_videos.js --undo --apply  hide again the ones this job showed
//
// Prints ids, titles, authors and reasons only.
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { runInNewContext } from "node:vm";
import { toIso } from "./weaver-readiness-certify.js";
import { releaseDecision, releaseFields } from "./weaver-video-release.js";

const TAG = "weaver-video-release-2026-12-08";
const apply = process.argv.includes("--apply");
const undo = process.argv.includes("--undo");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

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

async function readiness(db, bucket, validate, doc) {
  const video = doc.data();
  const binding = video.weaverReadinessBinding;
  if (!binding) return null;
  const [asset, excerpt] = await Promise.all([
    db.collection("contentAssets").doc(binding.assetId || binding.renditionId).get(),
    db.collection("excerpts").doc(binding.canonicalExcerptId).get(),
  ]);
  let metadata = null;
  if (binding.mediaKind === "verified_hosted_copy") {
    if (!binding.storagePath || binding.storagePath !== asset.data()?.storagePath) return null;
    try { [metadata] = await bucket.file(binding.storagePath).getMetadata(); } catch (e) { if (Number(e.code) === 404) return null; throw e; }
  }
  return validate(doc.id, video, binding, asset.data(), excerpt.data(), new Date(), metadata);
}

async function main() {
  initializeApp({ storageBucket: "poetry-please.firebasestorage.app" });
  const db = getFirestore(undefined, "poetrypleasedatabase");
  const bucket = getStorage().bucket();
  const videos = db.collection("videos");
  const report = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "release", rows: [] };

  if (undo) {
    const snap = await videos.where("autoReleasedBy", "==", TAG).get();
    for (const doc of snap.docs) {
      const row = { id: doc.id, title: doc.get("title") || "", result: doc.get("reviewOnly") === false ? "hide_again" : "already_hidden" };
      if (apply && row.result === "hide_again") {
        await doc.ref.update({ reviewOnly: true, autoReleaseUndoneBy: `${TAG}:undo`, autoReleaseUndoneAt: new Date().toISOString(),
          updatedAt: FieldValue.serverTimestamp() }, { lastUpdateTime: doc.updateTime });
        row.written = true;
      }
      report.rows.push(row);
    }
  } else {
    const validate = loadValidator();
    const snap = await videos.where("sourceSystem", "==", "weaver").where("reviewOnly", "==", true).get();
    for (const doc of snap.docs) {
      const ready = doc.get("weaverReadinessBinding") ? await readiness(db, bucket, validate, doc) : null;
      const decision = releaseDecision(doc.data(), ready);
      const row = { id: doc.id, title: doc.get("title") || "", author: doc.get("author") || "", result: decision.release ? "release" : decision.reason };
      if (apply && decision.release) {
        await db.runTransaction(async (tx) => {
          const fresh = await tx.get(doc.ref);
          if (!releaseDecision(fresh.data() || {}, ready).release) { row.result = "changed_since_check"; return; }
          tx.update(doc.ref, { ...releaseFields(new Date().toISOString(), TAG), updatedAt: FieldValue.serverTimestamp() });
          row.written = true;
        });
      }
      report.rows.push(row);
    }
  }
  report.summary = report.rows.reduce((acc, r) => ({ ...acc, [r.result]: (acc[r.result] || 0) + 1 }), {});
  report.written = report.rows.filter((r) => r.written).length;
  if (apply && report.written) {
    await db.collection("systemState").doc("content-feed").set({ generation: FieldValue.increment(1),
      invalidatedAt: FieldValue.serverTimestamp(), builtAt: null, invalidationReason: `script:${TAG}`,
      invalidatedBy: "script", invalidationCaller: "" }, { merge: true });
  }
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => { console.error(err); process.exit(1); });
