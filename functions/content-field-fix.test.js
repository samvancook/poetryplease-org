import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validatePlan, planRecordFix, planRecordUndo, excerptFingerprint } from "./content_field_fix.js";

const plan = JSON.parse(readFileSync(new URL("../docs/handoffs/content-field-fix-2026-12-08.json", import.meta.url), "utf8"));

test("the Dec 8 plan is valid and touches only the two records", () => {
  validatePlan(plan);
  assert.deepEqual(plan.items.map((i) => i.id), ["BPLCC-EXC-KINDNESS", "UN-EXC-TATTOOS"]);
});

test("Kindness keeps the event and gets the book", () => {
  const item = { ...plan.items[0], tag: plan.tag };
  const current = { ...item.expect, poemKey: "BPP-07992", sourceEvent: undefined, sourceEventLabel: undefined };
  const out = planRecordFix(item, current);
  assert.equal(out.set.book, "Hated for the Gods");
  assert.equal(out.set.sourceEvent, "BPL Charm City 2026");
  assert.equal(out.previous.book, "BPL Charm City 2026");
  assert.equal(out.previous.sourceEvent, null);
  assert.equal("poemKey" in out.set, false);
});

test("tattoos gets the approved text and a matching fingerprint", () => {
  const item = { ...plan.items[1], tag: plan.tag };
  const out = planRecordFix(item, { excerpt: item.expect.excerpt });
  assert.match(out.set.excerpt, /~not~/);
  assert.equal(out.set.excerptFingerprint, excerptFingerprint(out.set.excerpt));
  assert.equal(out.previous.excerpt, item.expect.excerpt);
});

test("a record changed since the plan is left alone; a fixed one is not fixed twice", () => {
  const item = { ...plan.items[1], tag: plan.tag };
  assert.equal(planRecordFix(item, { excerpt: "edited by someone" }).skip, "current_value_changed");
  assert.equal(planRecordFix(item, { fieldFixBy: plan.tag }).skip, "already_fixed");
  assert.equal(planRecordFix(item, null).skip, "record_missing");
});

test("undo restores only what this plan saved", () => {
  assert.deepEqual(planRecordUndo(plan.tag, { fieldFixBy: plan.tag, fieldFixPrevious: { book: "x" } }).restore, { book: "x" });
  assert.equal(planRecordUndo(plan.tag, { fieldFixBy: "other" }).skip, "not_fixed_by_this_plan");
});

test("plans cannot touch ids, keys, votes or visibility", () => {
  for (const field of ["imageId", "poemKey", "reviewOnly", "votes"]) {
    assert.throws(() => validatePlan({ tag: "t", items: [{ collection: "excerpts", id: "X", expect: { [field]: 1 }, set: { [field]: 2 } }] }));
  }
});
