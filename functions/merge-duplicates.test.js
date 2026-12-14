import test from "node:test";
import assert from "node:assert/strict";
import { checkSet, planVotes, planHash } from "./merge_duplicates_2026_12_04.js";

const doc = (data) => ({ exists: true, data: { imageType: "QI", title: "Mondegreen", author: "Brenna Twohy", book: "Swallowtail",
  sourceFileName: "Twohy - Swallowtail - Quote Image - I cannot edit.png", ...data } });
const set = { match: "file", collection: "graphics", keep: "A", hide: ["B"], keepHasKey: true };

test("a copy with another title or book still merges into the keyed copy", () => {
  assert.equal(checkSet(set, { keep: doc({ poemKey: "BPP-1" }), hide: [doc({ title: "Wrong poem", book: "Other" })] }), "");
});

test("held when a copy is gone or hidden, the file differs, or the keys disagree", () => {
  const keep = doc({ poemKey: "BPP-1" });
  assert.equal(checkSet(set, { keep, hide: [{ exists: false }] }), "missing");
  assert.equal(checkSet(set, { keep, hide: [doc({ reviewOnly: true })] }), "already_hidden");
  assert.equal(checkSet(set, { keep, hide: [doc({ sourceFileName: "other.png" })] }), "content_differs");
  assert.equal(checkSet(set, { keep, hide: [doc({ imageType: "EXC" })] }), "type_differs");
  assert.equal(checkSet(set, { keep, hide: [doc({ poemKey: "BPP-2" })] }), "copies_have_different_keys");
  assert.equal(checkSet(set, { keep: doc(), hide: [doc()] }), "kept_copy_lost_its_key");
  assert.equal(checkSet({ ...set, keepHasKey: false }, { keep: doc(), hide: [doc({ poemKey: "BPP-1" })] }), "a_hidden_copy_has_the_key");
});

test("each voter keeps one vote, their latest, on the kept copy", () => {
  const votes = [
    { id: "v1", imageId: "A", userId: "u1", timestampMs: 100 },
    { id: "v2", imageId: "B", userId: "u1", timestampMs: 200 },
    { id: "v3", imageId: "B", userId: "u2", timestampMs: 50 },
    { id: "v4", imageId: "A", userId: "u3", timestampMs: 10 },
    { id: "v5", imageId: "b", userId: "U3", timestampMs: 5 },
  ];
  assert.deepEqual(planVotes("A", votes), { move: ["v2", "v3"], supersede: ["v1", "v5"] });
});

test("plan hash ignores hide order", () => {
  assert.equal(planHash([{ collection: "graphics", keep: "A", hide: ["B", "C"] }]), planHash([{ collection: "graphics", keep: "A", hide: ["C", "B"] }]));
});

test("same-image sets match on the Drive file id and title", () => {
  const drive = { ...set, match: "drive" };
  const link = (id) => `https://drive.google.com/file/d/${id}/view?usp=drivesdk`;
  const a = "1cw8s2dMo_7V75L_bC3qh3l23P81_8oWB";
  assert.equal(checkSet(drive, { keep: doc({ poemKey: "BPP-1", driveLink: link(a), sourceFileName: "" }), hide: [doc({ driveLink: link(a) })] }), "");
  assert.equal(checkSet(drive, { keep: doc({ poemKey: "BPP-1", driveLink: link(a) }), hide: [doc({ driveLink: link("1xxxxxxxxxxxxxxxxxxxxxxxxxxxx") })] }), "content_differs");
  assert.equal(checkSet(drive, { keep: doc({ poemKey: "BPP-1", driveLink: link(a) }), hide: [doc({ driveLink: link(a), title: "Other" })] }), "titles_differ");
});

test("keyed plan: same Drive file across INT and QI merges when keys agree", () => {
  const link = "https://drive.google.com/file/d/abcdefghijklmnopqrstuvwxyz/view";
  const doc = (data) => ({ exists: true, data: { driveLink: link, ...data } });
  const set = { match: "drive-key", poemKey: "BPP-00001" };
  assert.equal(checkSet(set, { keep: doc({ imageType: "INT", title: "A" }), hide: [doc({ imageType: "QI", title: "B", poemKey: "BPP-00001" })] }), "");
  assert.equal(checkSet(set, { keep: doc({ imageType: "INT", poemKey: "BPP-00002" }), hide: [doc({ imageType: "QI", poemKey: "BPP-00001" })] }), "copies_have_different_keys");
  assert.equal(checkSet(set, { keep: doc({ imageType: "INT" }), hide: [doc({ imageType: "QI" })] }), "copies_have_different_keys");
  assert.equal(checkSet(set, { keep: doc({ imageType: "INT", poemKey: "BPP-00001" }), hide: [doc({ imageType: "QI", reviewOnly: true })] }), "already_hidden");
});

test("keyed plan: same text in two books needs the same key and type", () => {
  const doc = (data) => ({ exists: true, data: { imageType: "FP", excerpt: "the same poem text in both books", poemKey: "BPP-00001", ...data } });
  const set = { match: "text-key", poemKey: "BPP-00001" };
  assert.equal(checkSet(set, { keep: doc({ book: "Own" }), hide: [doc({ book: "Anthology" })] }), "");
  assert.equal(checkSet(set, { keep: doc({}), hide: [doc({ excerpt: "a different poem text entirely here" })] }), "content_differs");
});
