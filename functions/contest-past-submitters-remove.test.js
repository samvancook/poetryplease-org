import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateRemovalPlan } from "./contest_past_submitters_remove.js";

test("bounced-removal plan holds doc ids only, no email addresses", () => {
  const raw = readFileSync(new URL("../docs/handoffs/past-submitters-remove-mailchimp-bounced-2026-12-14.json", import.meta.url), "utf8");
  assert.doesNotMatch(raw, /@/);
  const plan = validateRemovalPlan(JSON.parse(raw));
  assert.equal(plan.ids.length, 235);
});

test("removal plan validation", () => {
  assert.throws(() => validateRemovalPlan({ tag: "x", reason: "r", ids: ["someone@example.com"] }), /plan_ids_invalid/);
  assert.throws(() => validateRemovalPlan({ tag: "x", reason: "", ids: ["a".repeat(40)] }), /plan_reason_missing/);
  assert.equal(validateRemovalPlan({ tag: "x", reason: "r", ids: ["a".repeat(40), "a".repeat(40)] }).ids.length, 1);
});
