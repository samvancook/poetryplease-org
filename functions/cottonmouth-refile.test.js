import test from "node:test";
import assert from "node:assert/strict";
import { checkFullPoemPlan, planExcerptFix } from "./cottonmouth_refile_2026_12_01.js";
import { excerptHash } from "./excerpt-linebreaks.js";

const plan = {
  book: "Cottonmouth", fullPoemPlanHash: "abc",
  fullPoems: [{ poemKey: "BPP-00001", title: "One", change: "replaced" }, { poemKey: "BPP-00009", title: "Like God", change: "new" }],
};
const dry = { book: "Cottonmouth", planHash: "abc", updates: [{ id: "A", poemKey: "BPP-00001", title: "One" }],
  missing: [{ id: "CM-FP-LIKE-GOD", title: "Like God" }], skippedUpdates: [] };

test("full poem dry run must match the sheet exactly", () => {
  assert.deepEqual(checkFullPoemPlan(dry, plan, { requireHash: true }), []);
  assert.equal(checkFullPoemPlan({ ...dry, updates: [...dry.updates, { id: "B", poemKey: "BPP-00002", title: "Two" }] }, plan).length, 1);
  assert.equal(checkFullPoemPlan({ ...dry, missing: [] }, plan).length, 1);
  assert.equal(checkFullPoemPlan({ ...dry, book: "Other" }, plan).length, 1);
  assert.equal(checkFullPoemPlan({ ...dry, planHash: "zzz" }, plan, { requireHash: true }).length, 1);
  assert.equal(checkFullPoemPlan(dry, { ...plan, fullPoemPlanHash: "" }, { requireHash: true }).length, 1);
});

test("excerpt fixes match by hash and refuse unexpected keys", () => {
  const text = "a line from the poem";
  const fix = { excerptHash: excerptHash(text), currentPoemKey: "BPP-00001", correctPoemKey: "BPP-00002", correctTitle: "Two" };
  const fixes = new Map([[fix.excerptHash, fix]]);
  assert.equal(planExcerptFix({ excerpt: "something else" }, fixes), null);
  const set = planExcerptFix({ excerpt: text, poemKey: "BPP-00001", title: "One" }, fixes);
  assert.equal(set.action, "set_key");
  assert.equal(set.fields.poemKey, "BPP-00002");
  assert.equal(set.titleMatches, false);
  assert.equal(planExcerptFix({ excerpt: "x", masterExcerptHash: fix.excerptHash, poemKey: "BPP-00002", title: "Two" }, fixes).action, "already_correct");
  assert.equal(planExcerptFix({ excerpt: text, poemKey: "BPP-00777" }, fixes).action, "hold_unexpected_current_key");
  const note = new Map([[fix.excerptHash, { ...fix, correctPoemKey: "", correctTitle: "" }]]);
  const clear = planExcerptFix({ excerpt: text, poemKey: "BPP-00001" }, note);
  assert.equal(clear.action, "clear_key");
  assert.equal(clear.fields.poemKey, "");
  assert.equal(planExcerptFix({ excerpt: text, poemKey: "", poemKeySource: "production_note_not_excerpt" }, note).action, "already_correct");
});
