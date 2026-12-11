import test from "node:test";
import assert from "node:assert/strict";
import { planHash } from "./scrub_impossible_votes_2026_12_09.js";
import { readPlan, pickPlan, PLANS } from "./reset_author_votes_2026_12_11.js";

for (const [name, entry] of Object.entries(PLANS)) test(`plan ${name}: approvedHash matches its own vote list, no duplicates`, () => {
  const plan = readPlan(entry);
  assert.equal(planHash(plan.votes.map((vote) => vote.id)), plan.approvedHash);
  assert.equal(new Set(plan.votes.map((vote) => vote.id)).size, plan.votes.length);
});

for (const [name, entry] of Object.entries(PLANS)) test(`plan ${name}: no voter ids or email addresses (repository logs are public)`, () => {
  const plan = readPlan(entry);
  assert.ok(plan.votes.every((vote) => !("userId" in vote) && Number.isFinite(vote.timestampMs)));
  assert.ok(!JSON.stringify(plan).includes("@"));
});

test("--plan picks a plan with its own tag; default stays the first reset", () => {
  assert.equal(pickPlan(["node", "x"]).tag, "maintenance:reset_author_votes_2026_12_11");
  assert.equal(pickPlan(["node", "x", "--plan", "tgit-meh"]).tag, "maintenance:reset_author_meh_tgit_2026_12_11");
  assert.throws(() => pickPlan(["node", "x", "--plan", "nope"]));
  assert.ok(readPlan(PLANS["tgit-meh"]).votes.every((vote) => vote.voteType === "meh"));
});
