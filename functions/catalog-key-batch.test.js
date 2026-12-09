import test from "node:test";
import assert from "node:assert/strict";
import { planBatchKey, planBatchUndo, validBatchItem, CATALOG_KEY_BATCH_TAG } from "./catalog-key-batch.js";

const hash = "a".repeat(64);
const yt = { collection: "videos", id: "YT-abc", imageType: "YT", youtubeId: "abcdefghijk", poemKey: "BPP-00001", source: "s" };
const vv = { collection: "videos", id: "X.mp4", imageType: "VV", poemKey: "BPP-00002", source: "s" };
const fill = { collection: "excerpts", id: "E1", excerptHash: hash, poemKey: "BPP-00003", source: "s" };
const fix = { ...fill, id: "E2", poemKey: "BPP-00004", expectPoemKey: "BPP-00009" };

test("plan items validate", () => {
  for (const item of [yt, vv, fill, fix]) assert.ok(validBatchItem(item));
  assert.ok(!validBatchItem({ ...yt, youtubeId: "bad" }));
  assert.ok(!validBatchItem({ ...vv, expectPoemKey: "BPP-00001" }));
  assert.ok(!validBatchItem({ ...fill, collection: "graphics" }));
});

test("fills only blank docs that still match", () => {
  assert.equal(planBatchKey({ imageType: "YT", youtubeId: "abcdefghijk" }, yt).fields.poemKey, "BPP-00001");
  assert.equal(planBatchKey({ imageType: "YT", youtubeId: "zzzzzzzzzzz" }, yt).reason, "youtube_id_changed");
  assert.equal(planBatchKey({ imageType: "VV" }, vv).fields.poemKeyAttachedBy, CATALOG_KEY_BATCH_TAG);
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "BPP-00005" }, fill).reason, "has_other_key");
  assert.equal(planBatchKey({ excerptHash: "b".repeat(64) }, fill).reason, "excerpt_changed");
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "", poemKeySource: "production_note_not_excerpt" }, fill).reason, "blank_on_purpose");
  const resolved = { ...fill, allowBlankSource: "ambiguous_catalog_match" };
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "", poemKeySource: "ambiguous_catalog_match" }, resolved).fields.poemKey, fill.poemKey);
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "", poemKeySource: "production_note_not_excerpt" }, resolved).reason, "blank_on_purpose");
  assert.equal(validBatchItem({ ...fill, allowBlankSource: "" }), false);
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "BPP-00003" }, fill).reason, "already_has_key");
});

test("corrections need the expected old key and can be undone", () => {
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "BPP-00008" }, fix).reason, "has_other_key");
  const out = planBatchKey({ excerptHash: hash, poemKey: "BPP-00009", poemKeySource: "catalog_seed_2026-10-15", poemKeyConfidence: 1 }, fix);
  assert.equal(out.fields.poemKey, "BPP-00004");
  const undo = planBatchUndo({ ...out.fields });
  assert.deepEqual(undo.restore, { poemKey: "BPP-00009", poemKeySource: "catalog_seed_2026-10-15", poemKeyConfidence: 1 });
  const blank = planBatchKey({ excerptHash: hash }, fill);
  assert.deepEqual(planBatchUndo(blank.fields).restore, { poemKey: null, poemKeySource: null, poemKeyConfidence: null });
  assert.equal(planBatchUndo({ poemKey: "BPP-00001" }).reason, "not_tagged");
});

test("excerpt guards accept non-hex PP excerptHash values", () => {
  const weaver = { ...fill, excerptHash: "weaver:row-10238" };
  assert.ok(validBatchItem(weaver));
  assert.ok(!validBatchItem({ ...fill, excerptHash: "" }));
  assert.equal(planBatchKey({ excerptHash: "weaver:row-10238" }, weaver).fields.poemKey, "BPP-00003");
});
