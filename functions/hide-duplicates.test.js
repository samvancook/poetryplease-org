import test from "node:test";
import assert from "node:assert/strict";
import { checkSet, planHash } from "./hide_duplicates_2026_12_04.js";

const doc = (data) => ({ exists: true, data: { imageType: "QI", title: "Mondegreen", author: "Brenna Twohy", book: "Swallowtail",
  sourceFileName: "Twohy - Swallowtail - Quote Image - I cannot edit.png", ...data } });
const set = { match: "file", collection: "graphics", keep: "A", hide: ["B"] };

test("an exact duplicate with no votes on the hidden copy is ready", () => {
  assert.equal(checkSet(set, { keep: doc(), hide: [doc()] }, new Map()), "");
});

test("held when a copy changed, is gone, is hidden, or the hidden copy has votes", () => {
  assert.equal(checkSet(set, { keep: doc(), hide: [{ exists: false }] }, new Map()), "missing");
  assert.equal(checkSet(set, { keep: doc(), hide: [doc({ reviewOnly: true })] }, new Map()), "already_hidden");
  assert.equal(checkSet(set, { keep: doc(), hide: [doc({ title: "Swallowtail" })] }, new Map()), "details_differ");
  assert.equal(checkSet(set, { keep: doc(), hide: [doc({ sourceFileName: "other.png" })] }, new Map()), "content_differs");
  assert.equal(checkSet(set, { keep: doc(), hide: [doc()] }, new Map([["B", 1]])), "hidden_copy_has_votes");
});

test("text sets compare the words, not punctuation or case", () => {
  const text = { match: "text", collection: "excerpts", keep: "A", hide: ["B"] };
  const exc = (excerpt) => doc({ imageType: "EXC", sourceFileName: "", excerpt });
  assert.equal(checkSet(text, { keep: exc("Hope doesn't always make sense, is irrational"), hide: [exc("hope doesnt always make sense is irrational")] }, new Map()), "");
  assert.equal(checkSet(text, { keep: exc("Hope doesn't always make sense, is irrational"), hide: [exc("Hope is different")] }, new Map()), "content_differs");
});

test("plan hash ignores hide order", () => {
  assert.equal(planHash([{ collection: "graphics", keep: "A", hide: ["B", "C"] }]), planHash([{ collection: "graphics", keep: "A", hide: ["C", "B"] }]));
});
