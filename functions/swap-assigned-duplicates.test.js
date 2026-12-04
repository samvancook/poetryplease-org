import test from "node:test";
import assert from "node:assert/strict";
import { keptCopyByHiddenId, swapList } from "./swap_assigned_duplicates_2026_12_04.js";

const kept = keptCopyByHiddenId([{ sets: [{ collection: "graphics", keep: "K1", hide: ["H1", "H2"] }, { collection: "excerpts", keep: "K3", hide: ["H3"] }] }]);

test("hidden copies are swapped for the kept copy in place", () => {
  assert.deepEqual(swapList(["A", "H3", "B"], kept, new Set(["H3"])), { itemIds: ["A", "K3", "B"], swaps: [{ from: "H3", to: "K3" }], skipped: 0 });
});

test("no swap when the list already has the kept copy, or the copy is not confirmed hidden", () => {
  assert.deepEqual(swapList(["K1", "H1"], kept, new Set(["H1"])), { itemIds: ["K1", "H1"], swaps: [], skipped: 1 });
  assert.deepEqual(swapList(["H1", "H2"], kept, new Set(["H1", "H2"])).itemIds, ["K1", "H2"]);
  assert.deepEqual(swapList(["H3"], kept, new Set()).swaps, []);
});
