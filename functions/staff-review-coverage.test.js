import test from "node:test";
import assert from "node:assert/strict";
import { summarizeLaneCoverage } from "./staff-review-coverage.js";

test("lane coverage splits votes needed into already assigned and not assigned yet, per book", () => {
  const summary = summarizeLaneCoverage([
    { book: "WASH", votes: 0, needed: 5, pending: 2 },
    { book: "WASH", votes: 1, needed: 4, pending: 0 },
    { book: "Roads", votes: 4, needed: 1, pending: 3 },
    { book: "", votes: 3, needed: 2, pending: 0 },
  ]);
  assert.deepEqual({ ...summary, books: undefined }, { open: 4, noVotes: 1, oneOrTwo: 1, threeOrMore: 2,
    votesNeeded: 12, assigned: 3, notAssigned: 9, books: undefined });
  assert.deepEqual(summary.books.map((b) => [b.book, b.votesNeeded, b.assigned, b.notAssigned]),
    [["WASH", 9, 2, 7], ["(no book)", 2, 0, 2], ["Roads", 1, 1, 0]]);
});

test("an empty lane has nothing open", () => {
  assert.deepEqual(summarizeLaneCoverage([]), { open: 0, noVotes: 0, oneOrTwo: 0, threeOrMore: 0,
    votesNeeded: 0, assigned: 0, notAssigned: 0, books: [] });
});
