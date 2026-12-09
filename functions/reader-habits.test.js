import test from "node:test";
import assert from "node:assert/strict";
import { readerHabits, teamAverage, leaning, minimumReadSeconds } from "./reader-habits.js";

const words = (n) => Array.from({ length: n }, () => "word").join(" ");
const items = new Map([
  ["poem", { imageType: "FP", excerpt: words(150) }],   // 10 s at 900 words a minute
  ["quote", { imageType: "QI", excerpt: "" }],          // 2 s
  ["short", { imageType: "EXC", excerpt: words(12) }],  // 2 s
]);

test("minimum read time: 900 words a minute for 40+ word text, 2 seconds otherwise", () => {
  assert.equal(minimumReadSeconds(items.get("poem")), 10);
  assert.equal(minimumReadSeconds(items.get("quote")), 2);
  assert.equal(minimumReadSeconds(items.get("short")), 2);
  assert.equal(minimumReadSeconds(undefined), 2);
});

test("too fast counts gaps under the read time, skips a new sitting, and ignores old votes", () => {
  const now = 10 * 24 * 3600e3;
  const t = (s) => now - 3600e3 + s * 1000;
  const votes = [
    { imageId: "quote", voteType: "like", userId: "A@x.com", timestamp: t(0) },
    { imageId: "poem", voteType: "like", userId: "a@x.com", timestamp: t(3) },      // 3 s on a 10 s poem: too fast
    { imageId: "quote", voteType: "meh", userId: "a@x.com", timestamp: t(8) },      // 5 s on a quote: fine
    { imageId: "short", voteType: "moved me", userId: "a@x.com", timestamp: t(1000) }, // new sitting: not timed
    { imageId: "poem", voteType: "dislike", userId: "b@x.com", timestamp: t(0) },
    { imageId: "poem", voteType: "like", userId: "a@x.com", timestamp: now - 30 * 24 * 3600e3 }, // outside the week
    { imageId: "poem", voteType: "like", userId: "public", timestamp: t(5) },
  ];
  const habits = readerHabits(votes, { readerOf: (id) => (id.toLowerCase().endsWith("@x.com") ? id.toLowerCase() : ""), itemsById: items, nowMs: now });
  assert.deepEqual(habits.get("a@x.com"), { votes: 4, average: 1, timed: 2, tooFast: 1 });
  assert.deepEqual(habits.get("b@x.com"), { votes: 1, average: -1, timed: 0, tooFast: 0 });
  assert.equal(habits.has("public"), false);
  assert.equal(teamAverage(habits), 3 / 5);
});

test("leaning needs 20 votes and a 0.2 gap from the team average", () => {
  assert.equal(leaning({ votes: 19, average: 2 }, 0.8), "");
  assert.equal(leaning({ votes: 50, average: 1.1 }, 0.8), "generous");
  assert.equal(leaning({ votes: 50, average: 0.3 }, 0.8), "tough");
  assert.equal(leaning({ votes: 50, average: 0.9 }, 0.8), "middle");
});
