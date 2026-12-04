import test from "node:test";
import assert from "node:assert/strict";
import { planGraphicPoemKey, planGraphicPoemKeyUndo, validPlanItem, GRAPHIC_POEM_KEY_TAG } from "./graphic-poem-keys.js";

const item = { id: "TF-QI-MOVE-IN-DAY", type: "QI", expectTitle: "“Move-In Day”", expectBook: "The Future", poemKey: "BPP-03982" };
const doc = { imageType: "QI", title: "“Move-In Day”", book: "The Future" };

test("plan items must be well formed", () => {
  assert.equal(validPlanItem(item), true);
  assert.equal(validPlanItem({ ...item, poemKey: "BPP-1" }), false);
  assert.equal(validPlanItem({ ...item, id: "a/b" }), false);
  assert.equal(validPlanItem({ ...item, type: "EXC" }), false);
});

test("writes the key when title and book are unchanged and no key exists", () => {
  const out = planGraphicPoemKey(doc, item);
  assert.deepEqual(out.fields, { poemKey: "BPP-03982", poemKeySource: "catalog_book_title", poemKeyConfidence: 1, poemKeyAttachedBy: GRAPHIC_POEM_KEY_TAG });
});

test("title comparison ignores quotes, case and spacing", () => {
  assert.ok(planGraphicPoemKey({ ...doc, title: "MOVE-IN  DAY" }, item).fields);
  assert.ok(planGraphicPoemKey({ ...doc, title: "", poem: "Move-In Day" }, item).fields);
});

test("never overwrites an existing key", () => {
  assert.equal(planGraphicPoemKey({ ...doc, poemKey: "BPP-01757" }, item).reason, "has_other_key");
  assert.equal(planGraphicPoemKey({ ...doc, poemKey: "BPP-03982" }, item).reason, "already_current");
});

test("skips a graphic that changed since the plan", () => {
  assert.equal(planGraphicPoemKey(null, item).reason, "not_found");
  assert.equal(planGraphicPoemKey({ ...doc, title: "Another Poem" }, item).reason, "title_changed");
  assert.equal(planGraphicPoemKey({ ...doc, book: "The Future: Limited Edition" }, item).reason, "book_changed");
  assert.equal(planGraphicPoemKey({ ...doc, imageType: "BC" }, item).reason, "type_changed");
  assert.equal(planGraphicPoemKey({ ...doc, catalogRetired: true }, item).reason, "hidden");
});

test("undo removes only keys this job wrote", () => {
  const written = { ...doc, poemKey: "BPP-03982", poemKeySource: "catalog_book_title", poemKeyConfidence: 1, poemKeyAttachedBy: GRAPHIC_POEM_KEY_TAG };
  assert.ok(planGraphicPoemKeyUndo(written).remove.includes("poemKey"));
  assert.equal(planGraphicPoemKeyUndo({ ...written, poemKeyAttachedBy: "" }).reason, "not_ours");
  assert.equal(planGraphicPoemKeyUndo({ ...written, poemKeySource: "catalog_full_poem_sync" }).reason, "changed_since");
});
