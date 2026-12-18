import test from "node:test";
import assert from "node:assert/strict";
import { planBatchKey, planBatchUndo, validBatchItem, CATALOG_KEY_BATCH_TAG } from "./catalog-key-batch.js";

const hash = "a".repeat(64);
const yt = { collection: "videos", id: "YT-abc", imageType: "YT", youtubeId: "abcdefghijk", poemKey: "BPP-00001", source: "s" };
const vv = { collection: "videos", id: "X.mp4", imageType: "VV", poemKey: "BPP-00002", source: "s" };
const fill = { collection: "excerpts", id: "E1", excerptHash: hash, poemKey: "BPP-00003", source: "s" };
const fix = { ...fill, id: "E2", poemKey: "BPP-00004", expectPoemKey: "BPP-00009" };

test("plan items validate", () => {
  for (const item of [yt, vv, fill, fix]) assert.ok(validBatchItem(item));
  assert.ok(!validBatchItem({ ...yt, youtubeId: "bad" }));
  assert.ok(!validBatchItem({ ...vv, expectPoemKey: "BPP-00001" }));
  assert.ok(!validBatchItem({ ...fill, collection: "graphics" }));
});

test("fills only blank docs that still match", () => {
  assert.equal(planBatchKey({ imageType: "YT", youtubeId: "abcdefghijk" }, yt).fields.poemKey, "BPP-00001");
  assert.equal(planBatchKey({ imageType: "YT", youtubeId: "zzzzzzzzzzz" }, yt).reason, "youtube_id_changed");
  assert.equal(planBatchKey({ imageType: "VV" }, vv).fields.poemKeyAttachedBy, CATALOG_KEY_BATCH_TAG);
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "BPP-00005" }, fill).reason, "has_other_key");
  assert.equal(planBatchKey({ excerptHash: "b".repeat(64) }, fill).reason, "excerpt_changed");
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "", poemKeySource: "production_note_not_excerpt" }, fill).reason, "blank_on_purpose");
  const resolved = { ...fill, allowBlankSource: "ambiguous_catalog_match" };
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "", poemKeySource: "ambiguous_catalog_match" }, resolved).fields.poemKey, fill.poemKey);
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "", poemKeySource: "production_note_not_excerpt" }, resolved).reason, "blank_on_purpose");
  assert.equal(validBatchItem({ ...fill, allowBlankSource: "" }), false);
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "BPP-00003" }, fill).reason, "already_has_key");
});

test("corrections need the expected old key and can be undone", () => {
  assert.equal(planBatchKey({ excerptHash: hash, poemKey: "BPP-00008" }, fix).reason, "has_other_key");
  const out = planBatchKey({ excerptHash: hash, poemKey: "BPP-00009", poemKeySource: "catalog_seed_2026-10-15", poemKeyConfidence: 1 }, fix);
  assert.equal(out.fields.poemKey, "BPP-00004");
  const undo = planBatchUndo({ ...out.fields });
  assert.deepEqual(undo.restore, { poemKey: "BPP-00009", poemKeySource: "catalog_seed_2026-10-15", poemKeyConfidence: 1 });
  const blank = planBatchKey({ excerptHash: hash }, fill);
  assert.deepEqual(planBatchUndo(blank.fields).restore, { poemKey: null, poemKeySource: null, poemKeyConfidence: null });
  assert.equal(planBatchUndo({ poemKey: "BPP-00001" }).reason, "not_tagged");
});

test("excerpt guards accept non-hex PP excerptHash values", () => {
  const weaver = { ...fill, excerptHash: "weaver:row-10238" };
  assert.ok(validBatchItem(weaver));
  assert.ok(!validBatchItem({ ...fill, excerptHash: "" }));
  assert.equal(planBatchKey({ excerptHash: "weaver:row-10238" }, weaver).fields.poemKey, "BPP-00003");
});

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const source = readFileSync(new URL("./index.js", import.meta.url), "utf8");
const sha256 = value => createHash("sha256").update(value).digest("hex");
const normalizeText = value => String(value || "").trim();
const extract = (start, end) => source.slice(source.indexOf(start), source.indexOf(end)).replace(/^export /, "").trim();
const plan = new Function("sha256", "normalizeText", `return (${extract("export function planCatalogKeyMappings", "export async function applyCatalogKeyMapping")});`)(sha256, normalizeText);
const applySource = extract("export async function applyCatalogKeyMapping", "export function planExistingCatalogFullPoemUpdates");
const row = { id: "FP-1", book: "Book", author: "Author", title: "One", poemKey: "BPP-00001", excerpt: "one\ntwo", poemKeySource: "legacy", poemKeyConfidence: 0.5 };
const poem = { title: "One", poem_key: "BPP-00002", served_text: "one\ntwo" };
const mapping = { id: row.id, poemKey: poem.poem_key, expectedPoemKey: row.poemKey, expectedTitle: row.title, catalogTitle: poem.title, expectedTextHash: sha256(row.excerpt), sourceTextHash: sha256(poem.served_text) };
const record = { title: "Book", author: "Author" };

function mockApply(current = row, { collision = false, saved = false } = {}) {
  const writes = [];
  const collection = path => ({ doc: id => doc(`${path}/${id}`, id), where: () => ({ query: true, path }) });
  const doc = (path, id) => ({ path, id, collection: name => collection(`${path}/${name}`) });
  const db = { collection, runTransaction: fn => fn({
    get: async ref => {
      assert.equal(writes.length, 0, "all reads precede writes");
      if (ref.query) return { docs: collision ? [{ id: "OTHER", data: () => ({}) }] : [] };
      if (ref.path.startsWith("systemState/")) return { exists: saved };
      return { exists: true, data: () => current };
    },
    set: (ref, data) => writes.push({ kind: "backup", path: ref.path, data }),
    update: (ref, data) => writes.push({ kind: "update", path: ref.path, data }),
  }) };
  const apply = new Function("db", "COLLECTIONS", "sha256", "normalizeText", "FieldValue", `return (${applySource});`)(db, { fullPoems: "fullPoems", systemState: "systemState" }, sha256, normalizeText, { serverTimestamp: () => "SERVER_TIME" });
  return { apply, writes };
}

test("explicit rekey requires the exact old key and both text hashes", () => {
  assert.equal(plan([row], [poem], [mapping], record)[0].expectedPoemKey, row.poemKey);
  for (const altered of [
    { ...mapping, expectedPoemKey: "" }, { ...mapping, expectedPoemKey: "BPP-99999" },
    { ...mapping, expectedTextHash: "a".repeat(64) }, { ...mapping, sourceTextHash: "b".repeat(64) },
  ]) assert.throws(() => plan([row], [poem], [altered], record), /conflict/);
  assert.throws(() => plan([row], [poem], [{ ...mapping, expectedPoemKey: "bad" }], record), /invalid_key_mappings/);
});

test("rekey is record-specific and refuses an active destination owner", () => {
  const otherOld = { ...row, id: "OTHER" };
  assert.equal(plan([row, otherOld], [poem], [mapping], record).length, 1);
  assert.equal(otherOld.poemKey, "BPP-00001");
  assert.throws(() => plan([row, { ...otherOld, poemKey: poem.poem_key }], [poem], [mapping], record), /conflict/);
  assert.throws(() => plan([row], [poem, poem], [mapping], record), /conflict/);
  assert.equal(plan([{ ...row, poemKey: "" }], [poem], [{ ...mapping, expectedPoemKey: "" }], record).length, 1);
});

test("replacement atomically backs up the old record and never edits its text or votes", async () => {
  const m = mockApply();
  const receipt = await m.apply({ ...mapping, book: row.book, author: row.author });
  assert.equal(receipt.previousPoemKey, row.poemKey);
  assert.match(receipt.backupId, /^[a-f0-9]{64}$/);
  assert.deepEqual(m.writes.map(w => w.kind), ["backup", "update"]);
  assert.deepEqual(m.writes[0].data.before, row);
  assert.ok(m.writes[0].path.startsWith("systemState/catalog-key-replacements/rows/"));
  assert.equal(m.writes[1].path, "fullPoems/FP-1");
  assert.equal(m.writes[1].data.poemKey, poem.poem_key);
  assert.equal("excerpt" in m.writes[1].data, false);
  assert.equal(m.writes.some(w => w.path.includes("votes")), false);
});

test("transaction refuses changed keys, occupied targets and an existing backup; repeat is idempotent", async () => {
  const update = { ...mapping, book: row.book, author: row.author };
  for (const m of [mockApply({ ...row, poemKey: "BPP-99999" }), mockApply(row, { collision: true }), mockApply(row, { saved: true })]) {
    await assert.rejects(m.apply(update), /changed|backup_already_exists/);
    assert.equal(m.writes.length, 0);
  }
  const repeated = mockApply({ ...row, poemKey: poem.poem_key }, { saved: true });
  assert.deepEqual(await repeated.apply(update), { alreadyCurrent: true });
  assert.equal(repeated.writes.length, 0);
});
