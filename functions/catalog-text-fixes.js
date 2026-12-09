// Pure helpers for catalog_text_fixes_2026_12_09.js (Catalog handoff "14 catalog poems completed or
// added, 4 excerpts rekeyed", 2026-12-09). No Firestore here, so it can be tested.
export const TAG = "catalog-text-fixes-2026-12-09";

const clean = (value) => String(value || "").replace(/\r\n?/g, "\n").trim();
const squash = (line) => String(line || "").normalize("NFKC").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .toLowerCase().replace(/[^a-z0-9']+/g, " ").trim();
export const titleKey = (value) => squash(value).replace(/'/g, "");
const lines = (text) => clean(text).split("\n").map(squash).filter(Boolean);

// Share of the stored poem's lines that appear, in order, in the Catalog text. A stored poem that is
// only the start of (or pieces of) the Catalog poem scores 1; a different poem scores near 0.
export function containedShare(storedText, catalogText) {
  const ours = lines(storedText);
  const theirs = lines(catalogText);
  if (!ours.length) return 0;
  const joined = theirs.join("\n");
  let at = 0;
  let found = 0;
  for (const line of ours) {
    const i = joined.indexOf(line, at);
    if (i >= 0) { found += 1; at = i + line.length; }
  }
  return found / ours.length;
}

// Decide one existing full poem. Returns { action: "update", fields } or { action: "skip", reason }.
export function planTextUpdate(row, poem, minShare = 0.6) {
  if (!row) return { action: "skip", reason: "no_pp_poem" };
  if (row.catalogRetired === true) return { action: "skip", reason: "retired" };
  const text = clean(poem?.text);
  if (!text) return { action: "skip", reason: "no_catalog_text" };
  const key = String(row.poemKey || "").trim();
  if (key && key !== poem.poemKey) return { action: "skip", reason: "has_other_key" };
  if (clean(row.excerpt) === text && key === poem.poemKey) return { action: "skip", reason: "already_current" };
  const share = containedShare(row.excerpt, text);
  if (share < minShare) return { action: "skip", reason: "text_does_not_match", share };
  if (text.length < clean(row.excerpt).length) return { action: "skip", reason: "catalog_text_shorter", share };
  return { action: "update", share, fields: { excerpt: text, poemKey: poem.poemKey,
    poemKeySource: key ? row.poemKeySource || "catalog_full_poem_sync" : TAG, poemKeyConfidence: 1 } };
}

// Choose which PP full poem a Catalog poem refreshes: same key first, else same title in the same
// book; among several same-title copies the visible one whose text the Catalog poem contains best.
export function pickRow(rows, poem) {
  const keyed = rows.filter((r) => String(r.poemKey || "").trim() === poem.poemKey);
  if (keyed.length === 1) return { row: keyed[0] };
  if (keyed.length > 1) return { reason: "key_on_several" };
  const want = titleKey(poem.title);
  const open = rows.filter((r) => !String(r.poemKey || "").trim() && r.catalogRetired !== true);
  let same = open.filter((r) => titleKey(r.title) === want);
  // Long titles are sometimes cut short on one side: accept a prefix of 20+ characters.
  if (!same.length) same = open.filter((r) => { const t = titleKey(r.title);
    return Math.min(t.length, want.length) >= 20 && (t.startsWith(want) || want.startsWith(t)); });
  if (!same.length) return { reason: "no_pp_poem" };
  const visible = same.filter((r) => r.reviewOnly !== true);
  const pool = visible.length ? visible : same;
  const scored = pool.map((row) => ({ row, share: containedShare(row.excerpt, poem.text) }))
    .sort((a, b) => b.share - a.share);
  if (scored.length > 1 && scored[0].share === scored[1].share) {
    // Identical copies: refresh the first by id; the others are reported, not changed.
    if (clean(scored[0].row.excerpt) !== clean(scored[1].row.excerpt)) return { reason: "ambiguous_title" };
  }
  return { row: scored[0].row, copies: same.length };
}

// Fields for a new full poem, shaped like the ones catalogFullPoemSync creates, with book fields
// copied from a sibling poem in the same book.
export function newPoemDoc(poem, sibling, docId) {
  return {
    imageId: docId, imageID: docId, contentId: docId, imageType: "FP",
    sourceSystem: "button_poetry_catalog", sourceRecordId: poem.catalogId ? `catalog-poem:${poem.catalogId}` : "",
    poemKey: poem.poemKey, poemKeySource: TAG, poemKeyConfidence: 1,
    author: sibling.author || "", book: sibling.book, title: poem.title, excerpt: clean(poem.text),
    bookShortener: sibling.bookShortener || "", bookLink: sibling.bookLink || "",
    releaseCatalog: sibling.releaseCatalog || "", releaseYear: "", pageNumber: "",
    imageUrl: "", videoUrl: "", driveLink: "", url: "", sourceEvent: "", sourceEventLabel: "",
    updatedBy: "catalog-sync", maintenanceTag: TAG,
  };
}

export const slug = (value) => titleKey(value).replace(/'/g, "").replace(/\s+/g, "-").toUpperCase().slice(0, 90);
