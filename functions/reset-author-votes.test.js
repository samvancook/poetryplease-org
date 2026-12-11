import test from "node:test";
import assert from "node:assert/strict";
import { planHash } from "./scrub_impossible_votes_2026_12_09.js";
import { readPlan } from "./reset_author_votes_2026_12_11.js";

test("the reset plan's approvedHash matches its own vote list, with no duplicates", () => {
  const plan = readPlan();
  assert.equal(planHash(plan.votes.map((vote) => vote.id)), plan.approvedHash);
  assert.equal(new Set(plan.votes.map((vote) => vote.id)).size, plan.votes.length);
});

test("the plan file holds no voter ids or email addresses (repository logs are public)", () => {
  const plan = readPlan();
  assert.ok(plan.votes.every((vote) => !("userId" in vote) && Number.isFinite(vote.timestampMs)));
  assert.ok(!JSON.stringify(plan).includes("@"));
});
