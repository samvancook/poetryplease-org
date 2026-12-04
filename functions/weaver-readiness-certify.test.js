import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import {
  READINESS_TAG, validPlanItem, planCaptionCorrection, buildBinding, checkLive, planUndo, captionFingerprint,
} from "./weaver-readiness-certify.js";

const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const plan = JSON.parse(readFileSync(new URL("../docs/handoffs/weaver-readiness-plan-2026-12-04.json", import.meta.url)));

function validator() {
  const source = readFileSync(new URL("./index.js", import.meta.url), "utf8");
  const start = source.indexOf("function buildWeaverVideoReadiness(");
  const end = source.indexOf("async function readWeaverVideoReadiness(", start);
  return runInNewContext(source.slice(start, end) + ";buildWeaverVideoReadiness", {
    normalizeTimestamp: (value) => value ? new Date(value) : null,
    normalizeText: (value) => String(value || "").trim(),
    buildExcerptFingerprint: captionFingerprint,
    extractGoogleDriveFileId: (value) => String(value || "").match(/\/d\/([^/?#]+)/)?.[1] || "",
    sha256, COLLECTIONS: { videos: "videos" },
  });
}

function fixture(item) {
  const date = "2026-11-13T23:08:55.083Z";
  const driveLink = `https://drive.google.com/file/d/${item.outputFileId}/view`;
  const durable = item.mediaKind === "durable_copy";
  const video = {
    sourceRecordId: item.sourceRecordId, driveLink, videoUrl: "https://storage.example/v.mov",
    ...(durable ? { storageMode: "durable", durableCopyStatus: "verified", durableStoragePath: item.storagePath,
      durableByteCount: item.byteCount, durableChecksum: item.checksum } : {}),
  };
  const asset = {
    assetType: "library_video", contentCollection: "videos", contentDocId: item.id, storagePath: item.storagePath,
    fileSize: item.byteCount, publicUrl: video.videoUrl, sourceUrl: driveLink,
    ...(durable ? { status: "verified", checksum: item.checksum, sourceRecordId: item.sourceRecordId, updatedAt: date }
      : { status: "active", createdAt: date }),
  };
  const text = item.correction ? item.correction.before : item.captionText;
  const excerpt = {
    sourceSystem: "weaver", sourceContentId: item.id, sourceRecordId: item.approvedSourceRecordId,
    author: item.author, poem: item.title, approvedAt: date, excerpt: text, excerptFingerprint: captionFingerprint(text),
    sourceVideoFileId: "a-different-reviewed-file",
  };
  const storageMetadata = { generation: item.storageGeneration, md5Hash: item.checksum, size: String(item.byteCount) };
  return { video, asset, excerpt, storageMetadata };
}

test("plan: 19 valid rows, unique, fingerprints match their caption text", () => {
  assert.equal(plan.items.length, 19);
  assert.equal(plan.count, 19);
  assert.ok(plan.items.every(validPlanItem));
  assert.equal(new Set(plan.items.map((i) => i.id)).size, 19);
  for (const item of plan.items) assert.equal(sha256(captionFingerprint(item.captionText)), item.captionFingerprintSha256);
  const corrected = plan.items.filter((i) => i.correction);
  assert.equal(corrected.length, 1);
  assert.equal(corrected[0].title, "Broken Oaths");
  assert.equal(corrected[0].correction.after.replace(" all", ""), corrected[0].correction.before);
});

test("every planned binding passes the receipt validator; changes to media or caption revoke it", () => {
  const build = validator();
  for (const item of plan.items) {
    const { video, asset, excerpt, storageMetadata } = fixture(item);
    assert.equal(checkLive({ item, video, asset, excerpt, storageMetadata }), "", item.title);
    const corr = planCaptionCorrection(excerpt, item, sha256);
    assert.equal(corr.reason, undefined, item.title);
    const caption = corr.patch ? { ...excerpt, ...corr.patch } : excerpt;
    const binding = buildBinding({ item, video, asset, excerpt: caption, certifiedAt: "2026-12-04T18:00:00.000Z",
      evidenceUrl: plan.handoff, sha256 });
    const receipt = build(item.id, video, binding, asset, caption, new Date(), storageMetadata);
    assert.ok(receipt, item.title);
    assert.equal(receipt.caption.fromMs, item.fromMs);
    assert.equal(sha256(receipt.caption.fingerprint), item.captionFingerprintSha256);
    // Caption text edited later: certificate no longer holds.
    assert.equal(build(item.id, video, binding, asset, { ...caption, excerpt: caption.excerpt + " x" }, new Date(), storageMetadata), null);
    // Without the transcript evidence the old rule (caption approved on this file) still applies and fails here.
    const plain = { ...binding, evidence: { url: binding.evidence.url, method: "existing_approval_on_exact_output",
      mediaVerifiedAt: binding.evidence.mediaVerifiedAt, mediaVerificationUrl: binding.evidence.mediaVerificationUrl } };
    assert.equal(build(item.id, video, plain, asset, caption, new Date(), storageMetadata), null);
    for (const patch of [{ matchedExactly: false }, { uniqueMatchesInOutput: 2 }, { outputFileId: "other" },
      { toMs: item.durationSeconds * 1000 + 5000 }, { captionFingerprintSha256: "0".repeat(64) }, { transcriptSha256: "" }]) {
      assert.equal(build(item.id, video, { ...binding, evidence: { ...binding.evidence, ...patch } }, asset, caption, new Date(), storageMetadata), null);
    }
  }
});

test("live checks stop on changed storage, other bindings and moved captions", () => {
  const item = plan.items[0];
  const base = fixture(item);
  assert.equal(checkLive({ item, ...base, storageMetadata: { ...base.storageMetadata, generation: "1" } }), "storage_object_changed");
  assert.equal(checkLive({ item, ...base, video: { ...base.video, weaverReadinessBinding: {} } }), "has_other_binding");
  assert.equal(checkLive({ item, ...base, video: { ...base.video, weaverReadinessBinding: {}, weaverReadinessCertifiedBy: READINESS_TAG } }), "already_certified");
  assert.equal(checkLive({ item, ...base, excerpt: { ...base.excerpt, sourceContentId: "x" } }), "caption_not_on_video");
  assert.equal(checkLive({ item, ...base, storageMetadata: null }), "storage_object_missing");
});

test("Broken Oaths: only the authorized word changes, history is appended, unexpected text stops", () => {
  const item = plan.items.find((i) => i.correction);
  const { excerpt } = fixture(item);
  const out = planCaptionCorrection(excerpt, item, sha256);
  assert.deepEqual(Object.keys(out.patch).sort(), ["excerpt", "excerptFingerprint"]);
  assert.equal(out.patch.excerpt, "The system still has hurt in its grips and we're all more afraid of it than the illness.");
  assert.equal(out.entry.before, excerpt.excerpt);
  assert.equal(planCaptionCorrection({ ...excerpt, excerpt: item.correction.after }, item, sha256).patch, null);
  assert.equal(planCaptionCorrection({ ...excerpt, excerpt: "Something else" }, item, sha256).reason, "caption_text_changed");
  const other = plan.items.find((i) => !i.correction);
  assert.equal(planCaptionCorrection({ excerpt: other.captionText + "!" }, other, sha256).reason, "caption_text_changed");
});

test("undo removes only bindings this job wrote", () => {
  assert.equal(planUndo({}).reason, "not_tagged");
  assert.equal(planUndo({ weaverReadinessCertifiedBy: READINESS_TAG, weaverReadinessBinding: { evidence: {} } }).reason, "binding_changed_since");
  assert.ok(planUndo({ weaverReadinessCertifiedBy: READINESS_TAG, weaverReadinessBinding: { evidence: { certifiedBy: READINESS_TAG } } }).remove);
});
