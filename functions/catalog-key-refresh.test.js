import test from "node:test";
import assert from "node:assert/strict";
import { indexCatalogRows, planKeyRefresh, planKeyRefreshUndo, loadCatalogIndex, runCatalogKeyRefresh, CATALOG_KEY_REFRESH_TAG } from "./catalog-key-refresh.js";

const H = (c) => c.repeat(64);
const index = indexCatalogRows([
  { excerpt_hash: H("a"), poem_key: "BPP-00001", current_poem_key: "BPP-00001" },
  { excerpt_hash: H("b"), poem_key: "BPP-00007", current_poem_key: "BPP-00002" },
  { excerpt_hash: H("c"), poem_key: "BPP-00003", current_poem_key: "BPP-00003" },
  { excerpt_hash: H("c"), poem_key: "BPP-00004", current_poem_key: "BPP-00004" },
  { excerpt_hash: H("d"), poem_key: null, current_poem_key: null },
  { excerpt_hash: H("g"), poem_key: "BPP-00008", current_poem_key: { poem_key: "BPP-00006", status: "active" } },
]);

test("reads current_poem_key as the catalog sends it (an object) or as a string", () => {
  assert.equal(planKeyRefresh({ excerptHash: H("g") }, index).poemKey, "BPP-00006");
  assert.equal(planKeyRefresh({ excerptHash: H("g"), poemKey: "BPP-00008" }, index).action, "follow_merge");
});

test("fills a blank key when the catalog has exactly one key for the text", () => {
  const out = planKeyRefresh({ excerptHash: H("a") }, index);
  assert.equal(out.action, "fill");
  assert.equal(out.fields.poemKey, "BPP-00001");
  assert.equal(out.fields.poemKeyAttachedBy, CATALOG_KEY_REFRESH_TAG);
  assert.deepEqual(out.fields.poemKeyRefreshPrevious, { poemKey: null, poemKeySource: null, poemKeyConfidence: null });
});

test("follows a duplicate merge but never overwrites a real disagreement", () => {
  assert.equal(planKeyRefresh({ excerptHash: H("b"), poemKey: "BPP-00007" }, index).action, "follow_merge");
  assert.equal(planKeyRefresh({ excerptHash: H("b"), poemKey: "BPP-00009" }, index).reason, "disagrees");
  assert.equal(planKeyRefresh({ excerptHash: H("a"), poemKey: "BPP-00001" }, index).reason, "in_step");
});

test("leaves blanks on purpose, unknown texts and ambiguous catalog texts alone", () => {
  assert.equal(planKeyRefresh({ excerptHash: H("a"), poemKeySource: "ambiguous_catalog_match" }, index).reason, "blank_on_purpose");
  assert.equal(planKeyRefresh({ excerptHash: H("e") }, index).reason, "not_in_catalog");
  assert.equal(planKeyRefresh({ excerptHash: H("c") }, index).reason, "catalog_several_keys");
  assert.equal(planKeyRefresh({ excerptHash: H("d") }, index).reason, "catalog_unkeyed");
  assert.equal(planKeyRefresh({}, index).reason, "no_hash");
});

test("a later run keeps the first prior value so undo returns to PP's original", () => {
  const first = planKeyRefresh({ excerptHash: H("b"), poemKey: "BPP-00007", poemKeySource: "pp" }, index).fields;
  const again = planKeyRefresh({ excerptHash: H("b"), ...first, poemKey: "BPP-00007" }, index);
  assert.equal("poemKeyRefreshPrevious" in again.fields, false);
  const undo = planKeyRefreshUndo({ ...first });
  assert.deepEqual(undo.restore, { poemKey: "BPP-00007", poemKeySource: "pp", poemKeyConfidence: null });
  assert.equal(planKeyRefreshUndo({ poemKey: "BPP-1" }).reason, "not_tagged");
});

test("pages through the catalog rows until next_after_id is null", async () => {
  const seen = [];
  const pages = { 0: { excerpts: [{ id: 1, excerpt_hash: H("a"), poem_key: "BPP-00001", current_poem_key: "BPP-00001" }], next_after_id: 1 },
    1: { excerpts: [{ id: 2, excerpt_hash: H("f"), poem_key: "BPP-00005", current_poem_key: "BPP-00005" }], next_after_id: null } };
  const { index: idx, rows } = await loadCatalogIndex(async (url) => { seen.push(url); return pages[new URL(url).searchParams.get("after_id")]; });
  assert.equal(rows, 2);
  assert.equal(idx.size, 2);
  assert.match(seen[0], /\/excerpts\/rows\?after_id=0&limit=5000$/);
});

test("a dry run writes nothing and reports counts", async () => {
  const docs = [
    { id: "x1", data: () => ({ excerptHash: H("a") }) },
    { id: "x2", data: () => ({ excerptHash: H("b"), poemKey: "BPP-00009" }) },
  ];
  const db = { collection: () => ({ select: () => ({ get: async () => ({ size: docs.length, docs: docs.map((d) => ({ ...d, ref: { update: () => { throw new Error("no writes"); } } })) }) }) }) };
  const fetchJson = async () => ({ excerpts: [{ excerpt_hash: H("a"), poem_key: "BPP-00001", current_poem_key: "BPP-00001" },
    { excerpt_hash: H("b"), poem_key: "BPP-00002", current_poem_key: "BPP-00002" }], next_after_id: null });
  const report = await runCatalogKeyRefresh({ db, FieldValue: { serverTimestamp: () => "ts" }, fetchJson });
  assert.deepEqual(report.counts, { fill: 1 });
  assert.deepEqual(report.skipped, { disagrees: 1 });
  assert.deepEqual(report.disagreeIds, ["x2"]);
  assert.equal(report.toWrite, 1);
});
