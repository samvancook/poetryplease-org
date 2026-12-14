import test from "node:test";
import assert from "node:assert/strict";
import { indexExcerpts, planRetire, planHash } from "./retire_catalog_cleanup_2026_12_14.js";

const doc = (id, hash, data = {}) => ({ id, data: { excerptHash: hash, excerpt: "text", ...data } });
const live = (d) => d.liveHash ?? d.excerptHash;

test("a duplicate hides only when PP shows the clean copy", () => {
  const byHash = indexExcerpts([doc("dup", "d1"), doc("keep", "k1", { poemKey: "BPP-00001" }), doc("lonely", "d2")]);
  const plan = [{ hash: "d1", kind: "duplicate_wording", keepHashes: ["k1"] }, { hash: "d2", kind: "duplicate_near", keepHashes: ["k9"] }];
  const { hide, held } = planRetire(plan, byHash, live);
  assert.deepEqual(hide, [{ id: "dup", kind: "duplicate_wording", keep: "keep" }]);
  assert.deepEqual(held.map((h) => h.reason), ["only_copy_in_pp"]);
});

test("hidden kept copies don't count, and key conflicts are held", () => {
  const byHash = indexExcerpts([doc("a", "d1", { poemKey: "BPP-00002" }), doc("k", "k1", { poemKey: "BPP-00001" }),
    doc("b", "d2", { poemKey: "BPP-00003" }), doc("k2", "k2"), doc("c", "d3"), doc("k3", "k3", { reviewOnly: true })]);
  const plan = [{ hash: "d1", kind: "duplicate_near", keepHashes: ["k1"] }, { hash: "d2", kind: "duplicate_near", keepHashes: ["k2"] },
    { hash: "d3", kind: "duplicate_near", keepHashes: ["k3"] }];
  const { hide, held } = planRetire(plan, byHash, live);
  assert.equal(hide.length, 0);
  assert.deepEqual(held.map((h) => h.reason), ["copies_have_different_keys", "hidden_copy_has_the_key", "only_copy_in_pp"]);
});

test("notes hide; markers PP already filled stay; hidden and missing are held", () => {
  const byHash = indexExcerpts([doc("n", "n1"), doc("m", "m1", { liveHash: "other" }), doc("m2", "m2"), doc("h", "h1", { reviewOnly: true })]);
  const plan = [{ hash: "n1", kind: "production_note" }, { hash: "m1", kind: "start_end_shorthand" },
    { hash: "m2", kind: "start_end_shorthand_likely" }, { hash: "h1", kind: "production_note" }, { hash: "x", kind: "production_note" }];
  const { hide, held } = planRetire(plan, byHash, live);
  assert.deepEqual(hide.map((h) => h.id), ["n", "m2"]);
  assert.deepEqual(held.map((h) => h.reason), ["text_filled_in_pp", "already_hidden", "not_in_pp"]);
});

test("planHash ignores order", () => {
  const a = [{ id: "1", kind: "production_note", keep: "" }, { id: "2", kind: "duplicate_near", keep: "k" }];
  assert.equal(planHash(a), planHash([...a].reverse()));
});

test("ids on the hold list stay visible", () => {
  const byHash = indexExcerpts([doc("dup", "d1"), doc("keep", "k1"), doc("n", "n1")]);
  const plan = [{ hash: "d1", kind: "duplicate_near", keepHashes: ["k1"] }, { hash: "n1", kind: "production_note" }];
  const { hide, held } = planRetire(plan, byHash, live, new Set(["dup"]));
  assert.deepEqual(hide.map((h) => h.id), ["n"]);
  assert.deepEqual(held.map((h) => h.reason), ["held_for_review"]);
});
