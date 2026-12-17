import test from "node:test";
import assert from "node:assert/strict";
import { exportRow, countRows, loadJobConfig, toNdjson, PP_EXPORT_SCHEMA, toIso } from "./pp-export.js";

test("excerpt titles use the stored poem label without exporting body text", () => {
  const row = exportRow("excerpts", "A-EXC-1", { imageType: "EXC", poem: "Stored poem title", excerpt: "Private poem body" });
  assert.equal(row.title, "Stored poem title");
  assert.ok(!JSON.stringify(row).includes("Private poem body"));
  assert.equal(exportRow("excerpts", "a", { title: "Current title", poem: "Legacy title" }).title, "Current title");
  assert.equal(exportRow("excerpts", "b", { title: "  ", poem: "Stored title" }).title, "Stored title");
});

test("rows carry metadata only, never text or votes", () => {
  const row = exportRow("excerpts", "A-EXC-1", { imageType: "EXC", poemKey: "BPP-00001", excerptHash: "h", title: "T",
    author: "Au", excerpt: "poem text", likes: 3, reviewOnly: true, createdAt: { _seconds: 0 }, imageUrl: "https://x.test/a.png" }, "2026-12-09T00:00:00.000Z");
  assert.equal(row.poem_key, "BPP-00001");
  assert.equal(row.review_only, true);
  assert.equal(row.created_at, "1970-01-01T00:00:00.000Z");
  assert.equal(row.media_url, "https://x.test/a.png");
  assert.equal(row.pp_url, "https://poetryplease.org/app?item=A-EXC-1");
  assert.ok(!JSON.stringify(row).includes("poem text"));
  assert.deepEqual(Object.keys(row).sort(), PP_EXPORT_SCHEMA.map((f) => f.name).sort());
});

test("YouTube and Drive links", () => {
  assert.equal(exportRow("videos", "YT-x", { youtubeId: "abc" }).media_url, "https://www.youtube.com/watch?v=abc");
  assert.equal(exportRow("graphics", "G", { imageUrl: "https://drive.google.com/x" }).media_url, null);
  assert.equal(toIso("nope"), null);
});

test("counts, config and NDJSON", () => {
  const rows = [exportRow("videos", "a", { imageType: "YT" }), exportRow("videos", "b", { imageType: "YT" })];
  assert.deepEqual(countRows(rows), { "videos:YT": 2 });
  assert.equal(loadJobConfig().configuration.load.writeDisposition, "WRITE_TRUNCATE");
  assert.equal(toNdjson(rows).trim().split("\n").length, 2);
});

test("inventory counts keyed, hashed and live items by type", async () => {
  const { inventoryRows } = await import("./pp-export.js");
  const rows = [
    exportRow("excerpts", "a", { imageType: "EXC", poemKey: "BPP-00001", excerptHash: "h" }),
    exportRow("excerpts", "b", { imageType: "EXC", reviewOnly: true, poemKey: "BPP-00002" }),
    exportRow("videos", "c", { imageType: "YT" }),
  ];
  assert.deepEqual(inventoryRows(rows), {
    EXC: { items: 2, keyed: 2, hashed: 1, live: 1, liveKeyed: 1 },
    YT: { items: 1, keyed: 0, hashed: 0, live: 1, liveKeyed: 0 },
  });
});
