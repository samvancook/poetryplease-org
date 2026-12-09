import test from "node:test";
import assert from "node:assert/strict";
import { duplicateMatchKey, findExistingCopy } from "./duplicate-guard.js";

const drive = (link) => (/\/d\/([\w-]+)/.exec(link || "") || [])[1] || "";
const link = (id) => `https://drive.google.com/file/d/${id}/view`;
const items = [
  { id: "SWAL-QI-MONDEGREEN", imageType: "QI", title: "Mondegreen", driveLink: link("1abcdefghijklmnopqrstuvwx") },
  { id: "AFTE-EXC-DENVER-2", imageType: "EXC", excerpt: "Hope doesn't always make sense, is irrational and stubborn" },
  { id: "DBAT-FP-PATRICK-ROCHE", imageType: "FP", poemKey: "BPP-00372", excerpt: "A poem to be read forward and backward, the whole text here" },
];
const find = (collection, item, docId = "NEW") => findExistingCopy({ collection, item, docId, items, extractDriveFileId: drive });

test("a new graphic pointing at an existing Drive image is refused", () => {
  assert.equal(find("graphics", { imageType: "QI", driveLink: link("1abcdefghijklmnopqrstuvwx") })?.id, "SWAL-QI-MONDEGREEN");
  assert.equal(find("graphics", { sourceDriveFileId: "1abcdefghijklmnopqrstuvwx" })?.matchType, "driveLink");
  assert.equal(find("graphics", { driveLink: link("1zzzzzzzzzzzzzzzzzzzzzzzz") }), null);
});

test("a new excerpt with the same words is refused, ignoring punctuation and case", () => {
  assert.equal(find("excerpts", { excerpt: "hope doesnt always make sense is irrational and stubborn" })?.id, "AFTE-EXC-DENVER-2");
  assert.equal(find("excerpts", { excerpt: "Hope is something else entirely, a different line" }), null);
  assert.equal(find("fullPoems", { excerpt: "hope doesnt always make sense is irrational and stubborn" }), null, "other collection");
});

test("the same record, a different poem key, an admin override, or too little to match is let through", () => {
  assert.equal(find("graphics", { driveLink: link("1abcdefghijklmnopqrstuvwx") }, "SWAL-QI-MONDEGREEN"), null);
  assert.equal(find("fullPoems", { poemKey: "BPP-02885", excerpt: "A poem to be read forward and backward, the whole text here" }), null);
  assert.equal(find("fullPoems", { poemKey: "BPP-00372", excerpt: "A poem to be read forward and backward, the whole text here" })?.id, "DBAT-FP-PATRICK-ROCHE");
  assert.equal(find("graphics", { allowDuplicate: true, driveLink: link("1abcdefghijklmnopqrstuvwx") }), null);
  assert.equal(duplicateMatchKey("excerpts", { excerpt: "Too short" }), "");
  assert.equal(duplicateMatchKey("videos", { driveLink: link("1abcdefghijklmnopqrstuvwx") }), "");
});
