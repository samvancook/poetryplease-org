import test from "node:test";
import assert from "node:assert/strict";
import { releaseDecision, releaseFields, worthChecking } from "./weaver-video-release.js";

const ready = { media: { status: "verified" }, caption: { status: "approved" } };
const video = (extra = {}) => ({ sourceSystem: "weaver", reviewOnly: true, durableCopyStatus: "verified",
  weaverReadinessBinding: { schemaVersion: "1" }, ...extra });

test("a hidden Weaver video with a verified copy and a valid certificate is released", () => {
  assert.deepEqual(releaseDecision(video(), ready), { release: true, reason: "ready" });
  assert.deepEqual(releaseFields("2026-12-08T00:00:00Z"), { reviewOnly: false, autoReleasedBy: "weaver-video-auto-release", autoReleasedAt: "2026-12-08T00:00:00Z" });
});

test("anything short of both checks stays hidden", () => {
  assert.equal(releaseDecision(video({ durableCopyStatus: "pending" }), ready).reason, "copy_not_verified");
  assert.equal(releaseDecision(video({ weaverReadinessBinding: null }), ready).reason, "no_caption_certificate");
  assert.equal(releaseDecision(video(), null).reason, "media_not_ready");
  assert.equal(releaseDecision(video(), { media: { status: "verified" } }).reason, "caption_not_ready");
});

test("videos hidden on purpose are never released", () => {
  assert.equal(releaseDecision(video({ maintenanceDuplicateOf: "WEAVER-VV-X" }), ready).reason, "hidden_on_purpose");
  for (const flag of ["catalogRetired", "syntheticTest", "weaverPublicationRestricted", "flagged", "quarantined", "deleted", "hidden"]) {
    assert.equal(releaseDecision(video({ [flag]: true }), ready).reason, "restricted", flag);
  }
  assert.equal(releaseDecision(video({ weaverReleaseStatus: "held" }), ready).reason, "restricted");
  assert.equal(releaseDecision(video({ autoReleaseUndoneBy: "x" }), ready).reason, "release_undone");
  assert.equal(releaseDecision(video({ sourceSystem: "pig" }), ready).reason, "not_weaver");
  assert.equal(releaseDecision(video({ reviewOnly: false }), ready).reason, "already_visible");
});

test("the trigger only looks again when the copy or certificate changes", () => {
  const before = video({ durableCopyStatus: "copying", weaverReadinessBinding: { schemaVersion: "1" } });
  assert.equal(worthChecking(before, video()), true);
  assert.equal(worthChecking(null, video()), true);
  assert.equal(worthChecking(video(), video()), false);
  // A staff hide or an undo (reviewOnly back to true, nothing else changed) is left alone.
  assert.equal(worthChecking(video({ reviewOnly: false }), video()), false);
  assert.equal(worthChecking(video(), video({ reviewOnly: false })), false);
});
