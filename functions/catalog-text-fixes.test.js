import test from "node:test";
import assert from "node:assert/strict";
import { containedShare, planTextUpdate, pickRow, newPoemDoc, slug, TAG } from "./catalog-text-fixes.js";

const full = "one line here\ntwo line there\n\nthree more lines\nfour at the end";
const poem = { poemKey: "BPP-00001", title: "On Job", text: full };

test("containedShare scores a partial copy 1 and a different poem 0", () => {
  assert.equal(containedShare("one line here\ntwo line there", full), 1);
  assert.equal(containedShare("something else\nentirely", full), 0);
});

test("planTextUpdate completes a partial poem and refuses others", () => {
  const out = planTextUpdate({ excerpt: "one line here", poemKey: "" }, poem);
  assert.equal(out.action, "update");
  assert.equal(out.fields.excerpt, full);
  assert.equal(out.fields.poemKeySource, TAG);
  assert.equal(planTextUpdate({ excerpt: "other words", poemKey: "" }, poem).reason, "text_does_not_match");
  assert.equal(planTextUpdate({ excerpt: "one line here", poemKey: "BPP-00009" }, poem).reason, "has_other_key");
  assert.equal(planTextUpdate({ excerpt: full, poemKey: "BPP-00001" }, poem).reason, "already_current");
  assert.equal(planTextUpdate({ excerpt: "one line here", catalogRetired: true }, poem).reason, "retired");
});

test("pickRow takes the key, else the best same-title visible copy", () => {
  const rows = [
    { id: "A", title: "On Job", excerpt: "unrelated\nwords" },
    { id: "B", title: "On Job", excerpt: "one line here\ntwo line there" },
    { id: "C", title: "On Job", excerpt: "one line here\ntwo line there", reviewOnly: true },
  ];
  assert.equal(pickRow(rows, poem).row.id, "B");
  assert.equal(pickRow([...rows, { id: "K", title: "x", poemKey: "BPP-00001" }], poem).row.id, "K");
  assert.equal(pickRow([{ id: "Z", title: "Other", excerpt: "" }], poem).reason, "no_pp_poem");
  const long = { ...poem, title: "I AM WORKING A NINE-MONTH CONTRACT AT A THEATRE IN LOUISVILLE AND MORE" };
  assert.equal(pickRow([{ id: "P", title: "I AM WORKING A NINE-MONTH CONTRACT AT A THEATRE IN", excerpt: "one line here" }], long).row.id, "P");
});

test("newPoemDoc copies book fields from a sibling", () => {
  const doc = newPoemDoc({ ...poem, title: "The First Joy", catalogId: 7 }, { book: "Tooth Gaps in the Archives", author: "F", bookShortener: "TGIT" }, "TGIT-FP-THE-FIRST-JOY");
  assert.equal(doc.book, "Tooth Gaps in the Archives");
  assert.equal(doc.imageType, "FP");
  assert.equal(doc.sourceRecordId, "catalog-poem:7");
  assert.equal(slug("The First Joy"), "THE-FIRST-JOY");
});
