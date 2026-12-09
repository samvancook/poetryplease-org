import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkVote, planHash } from "./scrub_impossible_votes_2026_12_09.js";

const planned = { id: "v1", imageId: "TGIT-FP-X", voteType: "like", timestampMs: 1789396132268 };
const live = (data) => ({ exists: true, data: { imageId: "TGIT-FP-X", voteType: "like",
  timestamp: { toMillis: () => 1789396132268 }, ...data } });

test("an unchanged vote is ready", () => {
  assert.equal(checkVote(planned, live({})), "");
});

test("held when the vote is gone, already set aside, moved, changed or recast", () => {
  assert.equal(checkVote(planned, { exists: false }), "missing");
  assert.equal(checkVote(planned, live({ supersededAt: 1 })), "already_set_aside");
  assert.equal(checkVote(planned, live({ imageId: "OTHER" })), "item_changed");
  assert.equal(checkVote(planned, live({ voteType: "meh" })), "vote_changed");
  assert.equal(checkVote(planned, live({ timestamp: { toMillis: () => 5 } })), "revoted");
});

test("the plan file's approvedHash matches its own vote list and every vote is under 1 second", () => {
  const plan = JSON.parse(readFileSync(new URL("../docs/handoffs/scrub-impossible-votes-plan-2026-12-09.json", import.meta.url), "utf8"));
  assert.equal(planHash(plan.votes.map((vote) => vote.id)), plan.approvedHash);
  assert.ok(plan.votes.every((vote) => vote.gapMs < 1000));
  assert.equal(new Set(plan.votes.map((vote) => vote.id)).size, plan.votes.length);
});
