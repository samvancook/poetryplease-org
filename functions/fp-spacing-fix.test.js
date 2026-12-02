import test from "node:test";
import assert from "node:assert/strict";
import { blankAfterEveryLine, looksLikeProse, planSpacingFix, matchCatalogPoem, planHash } from "./fp_spacing_fix_2026_12_02.js";

const doubled = "one line\n\ntwo line\n\nthree line\n\nfour line";
const catalog = "one line\ntwo line\n\nthree line\nfour line";

test("spots a blank line after every line", () => {
  assert.equal(blankAfterEveryLine(doubled), true);
  assert.equal(blankAfterEveryLine("a\r\n\r\nb\r\n\r\nc"), true);
  assert.equal(blankAfterEveryLine(catalog), false);
  assert.equal(blankAfterEveryLine("a\n\nb"), false, "two lines are not enough to tell");
});

test("keeps the poem's own lines and takes stanza breaks from the Catalog", () => {
  assert.deepEqual(planSpacingFix(doubled, catalog), { action: "fix", text: catalog });
  assert.deepEqual(planSpacingFix("  one line  \n\ntwo line\n\nthree line\n\nfour line", "one line\ntwo line\nthree line\nfour line"),
    { action: "fix", text: "  one line\ntwo line\nthree line\nfour line" }, "indents stay, trailing spaces go");
});

test("changes nothing unless only blank lines differ", () => {
  assert.equal(planSpacingFix(catalog, catalog).reason, "not_double_spaced");
  assert.equal(planSpacingFix(doubled, doubled).reason, "catalog_also_double_spaced");
  assert.equal(planSpacingFix(doubled, "one line\ntwo lines\nthree line\nfour line").reason, "catalog_words_differ");
  assert.equal(planSpacingFix(doubled, "one line\ntwo line\nthree line").reason, "catalog_words_differ");
  assert.equal(planSpacingFix(doubled, "").reason, "no_catalog_text");
  const prose = ["x".repeat(130), "y".repeat(140), "z".repeat(150)].join("\n\n");
  assert.equal(looksLikeProse(prose), true);
  assert.equal(planSpacingFix(prose, prose.replace(/\n\n/g, "\n")).reason, "prose_paragraphs");
});

test("matches by poem key, else by a title unique on both sides", () => {
  const poems = [{ title: "One", poem_key: "BPP-1" }, { title: "Two", poem_key: "BPP-2" }, { title: "Two", poem_key: "BPP-3" }];
  assert.equal(matchCatalogPoem({ poemKey: "BPP-2", title: "Two" }, poems, []).poem.poem_key, "BPP-2");
  assert.equal(matchCatalogPoem({ poemKey: "BPP-9", title: "One" }, poems, []).reason, "key_not_in_catalog_book");
  const row = { title: "One" };
  assert.equal(matchCatalogPoem(row, poems, [row]).poem.poem_key, "BPP-1");
  assert.equal(matchCatalogPoem(row, poems, [row, { title: "one" }]).reason, "ambiguous_title");
  assert.equal(matchCatalogPoem({ title: "Two" }, poems, [{ title: "Two" }]).reason, "ambiguous_title");
  assert.equal(matchCatalogPoem({ title: "Three" }, poems, [{ title: "Three" }]).reason, "unmatched_title");
});

test("plan hash covers ids and both texts, in any order", () => {
  const a = { id: "A", before: "x", after: "y" }, b = { id: "B", before: "p", after: "q" };
  assert.equal(planHash([a, b]), planHash([b, a]));
  assert.notEqual(planHash([a, b]), planHash([a, { ...b, after: "r" }]));
});
