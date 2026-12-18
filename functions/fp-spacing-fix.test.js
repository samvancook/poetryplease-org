import test from "node:test";
import assert from "node:assert/strict";
import { blankAfterEveryLine, looksLikeProse, planSpacingFix, matchCatalogPoem, planHash, validateScope, matchScopedPoem } from "./fp_spacing_fix_2026_12_02.js";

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

test("bounded Catalog returns reject ambiguous or unsafe manifests", () => {
  const item = { id: "ONE", book: "Book", poemKey: "BPP-1" };
  const scope = { backupDoc: "fp-spacing-fix-2026-12-17", items: [item] };
  assert.equal(validateScope(scope), scope);
  assert.throws(() => validateScope({ ...scope, items: [] }), /invalid_spacing_scope/);
  assert.throws(() => validateScope({ ...scope, items: [item, item] }), /invalid_spacing_scope_item/);
  assert.throws(() => validateScope({ ...scope, items: [{ ...item, id: "bad/path" }] }), /invalid_spacing_scope_item/);
  assert.throws(() => validateScope({ ...scope, items: [{ ...item, poemKey: "" }] }), /invalid_spacing_scope_item/);
  assert.throws(() => validateScope({ ...scope, backupDoc: "old-unrelated-backup" }), /invalid_spacing_scope/);
});

test("explicit source IDs never repair mismatched keys or held books", () => {
  const item = { id: "ONE", book: "Book", poemKey: "BPP-1" };
  const poem = { poem_key: "BPP-1", title: "Repeated title" };
  const row = { id: "ONE", book: "Book", poemKey: "BPP-1" };
  assert.equal(matchScopedPoem(row, item, [poem]).poem, poem);
  assert.equal(matchScopedPoem({ ...row, poemKey: "BPP-OLD" }, item, [poem]).reason, "scoped_identity_changed");
  assert.equal(matchScopedPoem({ ...row, book: "Living at Baggage Claim" }, item, [poem]).reason, "scoped_identity_changed");
  assert.equal(matchScopedPoem({ ...row, catalogRetired: true }, item, [poem]).reason, "scoped_identity_changed");
  assert.equal(matchScopedPoem({ ...row, id: "TWO" }, item, [poem]).reason, "scoped_identity_changed");
  assert.equal(matchScopedPoem(row, item, [poem, poem]).reason, "ambiguous_poem_key");
});

test("follow-up manifest retains the six verified occurrence keys and excludes held identities", async () => {
  const { readFile } = await import("node:fs/promises");
  const scope = validateScope(JSON.parse(await readFile(new URL("../docs/handoffs/fp-spacing-plan-2026-12-02.json", import.meta.url), "utf8")));
  assert.equal(scope.items.length, 6);
  assert.equal(scope.backupDoc, "fp-spacing-fix-2026-12-18");
  assert.deepEqual(Object.fromEntries(scope.items.map(item => [item.id, item.poemKey])), {
    "BP-FP-CHICAGO-HIGH-SCHOOL-LOVE-LETTERS": "BPP-04593",
    "BP-FP-CHICAGO-HIGH-SCHOOL-LOVE-LETTERS-2": "BPP-04592",
    "BP-FP-CHICAGO-HIGH-SCHOOL-LOVE-LETTERS-4": "BPP-04594",
    "TRAN-FP-ONCE": "BPP-04494",
    "TRAN-FP-ONCE-3": "BPP-04495",
    "TRAN-FP-ONCE-4": "BPP-04496",
  });
  assert.equal(scope.items.some(item => item.id.startsWith("LABC-")), false);
  assert.equal(scope.items.some(item => item.id === "BP-FP-PRAISE-SONG"), false);
  assert.match(scope.planHash, /^[a-f0-9]{64}$/);
});
