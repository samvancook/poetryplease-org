// Weaver videos go live once checked (Sam, 2026-12-08, thread "Execute the pending handoffs":
// "Yes, release 21 + automate").
//
// A Weaver import starts hidden (reviewOnly) until Poetry Please has its own verified copy
// (weaver-video-intake.js). Nothing used to clear that flag, so finished videos stayed hidden
// (My First Restraining Order needed a hand repair on 2026-12-07). Now a Weaver video is shown
// once BOTH checks pass: its hosted copy is verified and its caption readiness certificate is
// valid (the same buildWeaverVideoReadiness the Weaver/Calendar receipt uses). Videos hidden on
// purpose (duplicates, retired, restricted, flagged) are never released.

export const RELEASE_TAG = "weaver-video-auto-release";

const text = (v) => String(v ?? "").trim();

export function releaseDecision(video = {}, readiness = null) {
  if (text(video.sourceSystem).toLowerCase() !== "weaver") return { release: false, reason: "not_weaver" };
  if (video.reviewOnly !== true) return { release: false, reason: "already_visible" };
  if (text(video.maintenanceHiddenBy) || text(video.maintenanceDuplicateOf)) return { release: false, reason: "hidden_on_purpose" };
  if (video.catalogRetired === true || video.syntheticTest === true || video.weaverPublicationRestricted === true ||
      text(video.weaverReleaseStatus) || video.flagged === true || video.quarantined === true || video.deleted === true ||
      video.hidden === true) return { release: false, reason: "restricted" };
  if (text(video.autoReleaseUndoneBy)) return { release: false, reason: "release_undone" };
  if (text(video.durableCopyStatus).toLowerCase() !== "verified") return { release: false, reason: "copy_not_verified" };
  if (!video.weaverReadinessBinding) return { release: false, reason: "no_caption_certificate" };
  if (readiness?.media?.status !== "verified") return { release: false, reason: "media_not_ready" };
  if (readiness?.caption?.status !== "approved") return { release: false, reason: "caption_not_ready" };
  return { release: true, reason: "ready" };
}

// Fields written when a video is released; undo puts reviewOnly back and keeps a note.
export function releaseFields(nowIso, by = RELEASE_TAG) {
  return { reviewOnly: false, autoReleasedBy: by, autoReleasedAt: nowIso };
}

// Cheap pre-check before any extra reads: only a write that could newly make a hidden Weaver
// video ready (binding or verified copy appeared/changed) is worth checking.
export function worthChecking(before = null, after = null) {
  if (!after || after.reviewOnly !== true || text(after.sourceSystem).toLowerCase() !== "weaver") return false;
  if (!after.weaverReadinessBinding || text(after.durableCopyStatus).toLowerCase() !== "verified") return false;
  if (!before) return true;
  return JSON.stringify(before.weaverReadinessBinding || null) !== JSON.stringify(after.weaverReadinessBinding || null) ||
    text(before.durableCopyStatus) !== text(after.durableCopyStatus) ||
    text(before.durableChecksum) !== text(after.durableChecksum);
  // A write that only sets reviewOnly back to true (a staff hide or an undo) is never undone here.
}
