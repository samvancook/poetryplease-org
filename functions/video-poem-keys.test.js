import test from "node:test";
import assert from "node:assert/strict";
import { planVideoPoemKey, planVideoPoemKeyUndo, validPlanItem, VIDEO_POEM_KEY_SOURCE, VIDEO_POEM_KEY_TAG } from "./video-poem-keys.js";

const item = { id: "YT-1", youtubeId: "V5rU76g_czQ", poemKey: "BPP-00164" };

test("valid plan items", () => {
  assert.equal(validPlanItem(item), true);
  assert.equal(validPlanItem({ ...item, poemKey: "x" }), false);
  assert.equal(validPlanItem({ ...item, youtubeId: "short" }), false);
});

test("writes a key only on a keyless YouTube video with the same id", () => {
  const out = planVideoPoemKey({ imageType: "YT", youtubeId: "V5rU76g_czQ" }, item);
  assert.deepEqual(out.fields, { poemKey: "BPP-00164", poemKeySource: VIDEO_POEM_KEY_SOURCE, poemKeyAttachedBy: VIDEO_POEM_KEY_TAG });
  assert.equal(planVideoPoemKey(null, item).reason, "missing");
  assert.equal(planVideoPoemKey({ imageType: "VV", youtubeId: "V5rU76g_czQ" }, item).reason, "not_youtube");
  assert.equal(planVideoPoemKey({ imageType: "YT", youtubeId: "other123456" }, item).reason, "youtube_id_changed");
  assert.equal(planVideoPoemKey({ imageType: "YT", youtubeId: "V5rU76g_czQ", poemKey: "BPP-00164" }, item).reason, "already_has_key");
  assert.equal(planVideoPoemKey({ imageType: "YT", youtubeId: "V5rU76g_czQ", poemKey: "BPP-00999" }, item).reason, "has_other_key");
});

test("undo removes only this job's keys", () => {
  assert.equal(planVideoPoemKeyUndo({ poemKeyAttachedBy: "other" }).reason, "not_tagged");
  assert.equal(planVideoPoemKeyUndo({ poemKeyAttachedBy: VIDEO_POEM_KEY_TAG, poemKeySource: "manual" }).reason, "key_changed_since");
  assert.deepEqual(planVideoPoemKeyUndo({ poemKeyAttachedBy: VIDEO_POEM_KEY_TAG, poemKeySource: VIDEO_POEM_KEY_SOURCE }).remove,
    ["poemKey", "poemKeySource", "poemKeyAttachedBy", "poemKeyAttachedAt"]);
});
