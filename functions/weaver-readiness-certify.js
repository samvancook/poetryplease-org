// Pure helpers for backfill_weaver_readiness.js (Weaver handoff "EXECUTE — 18 video certificates +
// authorized Broken Oaths correction", 2026-12-04). Each plan row names one existing video, its
// existing approved caption and the exact finished output that a transcript shows the caption in.
export const READINESS_TAG = "weaver-readiness-2026-12-04";
export const READINESS_METHOD = "transcript_match_on_exact_output";

const HEX64 = /^[a-f0-9]{64}$/;
const MD5B64 = /^[A-Za-z0-9+/]{22}==$/;

export function captionFingerprint(value) {
  return String(value || "").trim().normalize("NFKC").replace(/\s+/g, " ").toLowerCase();
}

export function toIso(value) {
  if (!value) return "";
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

export function validPlanItem(item) {
  return !!item && /^WEAVER-VV-[A-F0-9]{24}$/.test(item.id || "") &&
    typeof item.canonicalExcerptId === "string" && item.canonicalExcerptId.length > 0 && !item.canonicalExcerptId.includes("/") &&
    typeof item.assetId === "string" && item.assetId.length > 0 && !item.assetId.includes("/") &&
    ["durable_copy", "verified_hosted_copy"].includes(item.mediaKind) &&
    typeof item.outputFileId === "string" && item.outputFileId.length > 10 &&
    item.byteCount > 0 && MD5B64.test(item.checksum || "") && /^\d+$/.test(item.storageGeneration || "") &&
    HEX64.test(item.outputSha256 || "") && HEX64.test(item.transcriptSha256 || "") &&
    HEX64.test(item.captionFingerprintSha256 || "") && typeof item.captionText === "string" &&
    Number.isFinite(item.fromMs) && Number.isFinite(item.toMs) && item.toMs > item.fromMs &&
    Number.isFinite(item.durationSeconds) && item.toMs <= item.durationSeconds * 1000 + 1000 &&
    (!item.correction || (item.correction.after === item.captionText && typeof item.correction.before === "string" &&
      item.correction.before !== item.correction.after));
}

// The one authorized wording fix (Broken Oaths). Field-scoped: text and its fingerprint change,
// the approval time, ids and source stay; the authorization is appended, never replacing history.
export function planCaptionCorrection(excerpt, item, sha256) {
  if (!excerpt) return { reason: "caption_missing" };
  const text = String(excerpt.excerpt || "");
  if (!item.correction) {
    return text === item.captionText ? { patch: null } : { reason: "caption_text_changed" };
  }
  if (text === item.correction.after) return { patch: null };
  if (text !== item.correction.before) return { reason: "caption_text_changed" };
  const entry = {
    date: item.correction.date, before: item.correction.before, after: item.correction.after,
    change: item.correction.change, authorizedBy: item.correction.authorizedBy,
    instruction: item.correction.instruction, handoff: item.correction.handoff, appliedBy: READINESS_TAG,
    note: "Correction authorized 2026-12-04; the original approval time is kept and was not for these exact words.",
  };
  if (sha256(captionFingerprint(item.correction.after)) !== item.captionFingerprintSha256) return { reason: "plan_fingerprint_mismatch" };
  return {
    patch: { excerpt: item.correction.after, excerptFingerprint: captionFingerprint(item.correction.after) },
    entry,
  };
}

// Builds the binding the receipt validator (functions/index.js buildWeaverVideoReadiness) checks.
export function buildBinding({ item, video, asset, excerpt, certifiedAt, evidenceUrl, sha256 }) {
  const fingerprint = captionFingerprint(excerpt.excerpt);
  const binding = {
    schemaVersion: "1", mediaKind: item.mediaKind, canonicalVideoId: item.id,
    sourceRecordId: video.sourceRecordId, assetId: item.assetId, canonicalExcerptId: item.canonicalExcerptId,
    approvedSourceRecordId: excerpt.sourceRecordId, approvedAt: toIso(excerpt.approvedAt),
    author: excerpt.author, poem: excerpt.poem || excerpt.title, fingerprint,
    approvedTextHash: sha256(fingerprint), outputFileId: item.outputFileId,
    storagePath: asset.storagePath, byteCount: item.byteCount, checksum: item.checksum,
    renditionUpdatedAt: toIso(asset.updatedAt || asset.createdAt), certifiedAt,
    evidence: {
      url: evidenceUrl, method: READINESS_METHOD, matchedExactly: true, uniqueMatchesInOutput: 1,
      outputFileId: item.outputFileId, outputSha256: item.outputSha256, durationSeconds: item.durationSeconds,
      fromMs: item.fromMs, toMs: item.toMs, transcriptSha256: item.transcriptSha256,
      transcriptModel: item.transcriptModel, captionFingerprintSha256: item.captionFingerprintSha256,
      certifiedBy: READINESS_TAG,
      ...(item.correction ? { captionCorrection: { date: item.correction.date, authorizedBy: item.correction.authorizedBy } } : {}),
    },
  };
  if (item.mediaKind === "verified_hosted_copy") {
    binding.storageGeneration = item.storageGeneration;
    binding.sha256 = item.outputSha256;
    binding.evidence.mediaVerifiedAt = item.mediaVerifiedAt;
    binding.evidence.mediaVerificationUrl = evidenceUrl;
  }
  return binding;
}

// Live checks that must hold before a binding is written.
export function checkLive({ item, video, asset, excerpt, storageMetadata }) {
  if (!video) return "video_missing";
  if (video.weaverReadinessBinding) {
    return video.weaverReadinessCertifiedBy === READINESS_TAG ? "already_certified" : "has_other_binding";
  }
  if (!asset) return "asset_missing";
  if (asset.contentDocId !== item.id || asset.assetType !== "library_video") return "asset_mismatch";
  if (!excerpt) return "caption_missing";
  if (excerpt.sourceContentId !== item.id) return "caption_not_on_video";
  if (excerpt.sourceRecordId !== item.approvedSourceRecordId) return "caption_source_changed";
  if (!storageMetadata) return "storage_object_missing";
  if (storageMetadata.generation !== item.storageGeneration || storageMetadata.md5Hash !== item.checksum ||
      Number(storageMetadata.size) !== item.byteCount) return "storage_object_changed";
  if (asset.storagePath !== item.storagePath) return "storage_path_changed";
  return "";
}

export function planUndo(video) {
  if (!video || video.weaverReadinessCertifiedBy !== READINESS_TAG) return { reason: "not_tagged" };
  if (video.weaverReadinessBinding?.evidence?.certifiedBy !== READINESS_TAG) return { reason: "binding_changed_since" };
  return { remove: ["weaverReadinessBinding", "weaverReadinessCertifiedBy", "weaverReadinessCertifiedAt"] };
}
