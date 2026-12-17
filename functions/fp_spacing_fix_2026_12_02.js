// Full-poem spacing fix (Sam OK'd building it with a dry run first, 2026-12-02; thread "Fix double-spaced full poems").
//
// Many full poems still carry a blank line after every line. They came from an early Catalog EPUB reader that
// read ordinary line spacing as stanza breaks (Catalog docs/reports/2026-10-20-poem-spacing-assessment.md).
// The Catalog fixed its text (EPUB sweep 2026-10-17, PRs #63/#69), but Poetry Please only re-synced the books
// named in the Oct 20-23 handoffs (docs/CATALOG_HANDOFF_2026-10-22.md, docs/CATALOG_FULLTEXT_SYNC_2026-10-23.md).
//
// This job changes blank lines only. A poem is fixed only when all of these hold:
//   - its stored text has a blank line between every pair of lines (3+ lines),
//   - it is not a prose poem (long paragraph lines keep their paragraph gaps),
//   - its Catalog poem (same poem key, else the only same-title poem in the book) is NOT spaced that way,
//   - the Catalog poem has exactly the same lines, word for word.
// The new text is the poem's own lines, with blank lines only where the Catalog has stanza breaks.
//
//   node fp_spacing_fix_2026_12_02.js                    dry run (read-only)
//   node fp_spacing_fix_2026_12_02.js --apply            write; refuses unless the dry run's planHash equals
//                                                        docs/handoffs/fp-spacing-plan-2026-12-02.json planHash
//   node fp_spacing_fix_2026_12_02.js --undo [--apply]   put back the old text where it has not changed since
//
// Prints ids, books, titles, keys and counts only, never poem text: this repository's logs are public.
// Old text is kept under the reviewed manifest's backupDoc (legacy: fp-spacing-fix-2026-12-02).
// December 17's manifest names only the exact-ID/key verified subset of Catalog's return.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const TAG = "maintenance:fp_spacing_fix_2026_12_02";
const BACKUP_DOC = "fp-spacing-fix-2026-12-02";
const CATALOG_API = "https://button-poetry-catalog-350789123099.us-central1.run.app";
const PLAN_FILE = new URL("../docs/handoffs/fp-spacing-plan-2026-12-02.json", import.meta.url);

// A reviewed manifest bounds later Catalog returns without sweeping in held books.
export function validateScope(scope) {
  if (!Array.isArray(scope?.items) || !scope.items.length || !/^fp-spacing-fix-\d{4}-\d{2}-\d{2}$/.test(scope.backupDoc || "")) {
    throw new Error("invalid_spacing_scope");
  }
  const ids = new Set();
  for (const item of scope.items) {
    if (typeof item.id !== "string" || !item.id || item.id.includes("/")
      || typeof item.book !== "string" || !item.book.trim()
      || typeof item.poemKey !== "string" || !item.poemKey.trim() || ids.has(item.id)) throw new Error("invalid_spacing_scope_item");
    ids.add(item.id);
  }
  return scope;
}

export function matchScopedPoem(row, item, poems) {
  if (!row || row.id !== item.id || row.book !== item.book || row.catalogRetired === true
    || (row.poemKey && row.poemKey !== item.poemKey)) return { reason: "scoped_identity_changed" };
  return matchCatalogPoem({ ...row, poemKey: item.poemKey }, poems, []);
}

const clean = (value) => String(value || "").replace(/\r\n?/g, "\n");
const isBlank = (line) => !line.trim();
const squash = (line) => line.trim().replace(/\s+/g, " ");
const titleKey = (value) => String(value || "").normalize("NFKC").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const sha = (value) => createHash("sha256").update(value).digest("hex");

// True when every line is followed by a blank line (the double-spaced look on Swipe).
export function blankAfterEveryLine(text) {
  const lines = clean(text).split("\n");
  const filled = lines.map((line, i) => (isBlank(line) ? -1 : i)).filter((i) => i >= 0);
  if (filled.length < 3) return false;
  for (let k = 1; k < filled.length; k += 1) if (filled[k] - filled[k - 1] < 2) return false;
  return true;
}

// Prose poems: paragraphs, not lines. At least a third of the lines run past 120 characters.
export function looksLikeProse(text) {
  const filled = clean(text).split("\n").filter((line) => !isBlank(line));
  return filled.filter((line) => line.trim().length > 120).length >= Math.max(1, Math.floor(filled.length / 3));
}

// Returns { action: "fix", text } or { action: "skip", reason }.
export function planSpacingFix(storedText, catalogText) {
  const stored = clean(storedText);
  if (!blankAfterEveryLine(stored)) return { action: "skip", reason: "not_double_spaced" };
  if (looksLikeProse(stored)) return { action: "skip", reason: "prose_paragraphs" };
  const catalog = clean(catalogText);
  if (!catalog.trim()) return { action: "skip", reason: "no_catalog_text" };
  if (blankAfterEveryLine(catalog)) return { action: "skip", reason: "catalog_also_double_spaced" };
  const ours = stored.split("\n").filter((line) => !isBlank(line));
  const theirs = catalog.split("\n");
  const theirFilled = theirs.filter((line) => !isBlank(line));
  if (ours.length !== theirFilled.length || ours.some((line, i) => squash(line) !== squash(theirFilled[i]))) {
    return { action: "skip", reason: "catalog_words_differ" };
  }
  // Where does the Catalog put a stanza break? After filled line n when a blank line follows it.
  const breakAfter = new Set();
  let n = -1;
  for (let i = 0; i < theirs.length; i += 1) {
    if (!isBlank(theirs[i])) n += 1;
    else if (n >= 0 && n < theirFilled.length - 1) breakAfter.add(n);
  }
  const out = [];
  ours.forEach((line, i) => {
    out.push(line.replace(/\s+$/, ""));
    if (breakAfter.has(i)) out.push("");
  });
  const text = out.join("\n");
  if (text === stored) return { action: "skip", reason: "already_current" };
  return { action: "fix", text };
}

// Same matching rule as catalogFullPoemSync: poem key first, else a title unique on both sides.
export function matchCatalogPoem(row, catalogPoems, bookRows) {
  const key = String(row.poemKey || "").trim();
  if (key) {
    const hits = catalogPoems.filter((p) => String(p.poem_key || "").trim() === key);
    return hits.length === 1 ? { poem: hits[0] } : { reason: hits.length ? "ambiguous_poem_key" : "key_not_in_catalog_book" };
  }
  const t = titleKey(row.title);
  const ours = bookRows.filter((r) => titleKey(r.title) === t);
  const hits = catalogPoems.filter((p) => titleKey(p.title) === t);
  if (ours.length !== 1 || hits.length !== 1) return { reason: hits.length ? "ambiguous_title" : "unmatched_title" };
  return { poem: hits[0] };
}

export function planHash(fixes) {
  return sha(JSON.stringify(fixes.map((f) => [f.id, sha(f.before), sha(f.after)]).sort((a, b) => a[0].localeCompare(b[0]))));
}

const out = (value) => console.log(JSON.stringify(value, null, 2));
const count = (rows, pick) => rows.reduce((acc, r) => ({ ...acc, [pick(r)]: (acc[pick(r)] || 0) + 1 }), {});

async function fetchCatalogBook(book) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(`${CATALOG_API}/books/${encodeURIComponent(book)}/poems?limit=1000`, { signal: AbortSignal.timeout(60000) });
      if (res.status === 404) return { error: "catalog_book_not_found" };
      if (!res.ok) throw new Error(`catalog_http_${res.status}`);
      const body = await res.json();
      const poems = Array.isArray(body) ? body : (body.poems || []);
      return { poems: poems.map((p) => ({ title: p.title, poem_key: p.poem_key, text: p.served_text || p.cleaned_text || p.text || "" })) };
    } catch (error) {
      if (attempt === 2) return { error: error.message };
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
    }
  }
  return { error: "unreachable" };
}

async function firestore() {
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp();
  return { fs: getFirestore(undefined, "poetrypleasedatabase"), FieldValue };
}

async function invalidate(fs, FieldValue) {
  const now = FieldValue.serverTimestamp();
  await fs.collection("systemState").doc("content-feed").set({ generation: FieldValue.increment(1), invalidatedAt: now,
    builtAt: null, invalidationReason: `script:${TAG}`, invalidatedBy: "script", invalidationCaller: "" }, { merge: true });
  await fs.collection("systemState").doc("scoreboard").set({ invalidatedAt: now, builtAt: null,
    invalidationReason: `script:${TAG}` }, { merge: true });
}

async function plan(fs, scope) {
  const docs = scope ? await fs.getAll(...scope.items.map(item => fs.collection("fullPoems").doc(item.id)))
    : (await fs.collection("fullPoems").get()).docs;
  if (scope && docs.some(doc => !doc.exists)) throw new Error("scoped_record_missing");
  const rows = docs.map((doc) => ({ id: doc.id, ref: doc.ref, updateTime: doc.updateTime, ...doc.data() }));
  const scopedItems = new Map((scope?.items || []).map(item => [item.id, item]));
  const candidates = rows.filter((r) => r.catalogRetired !== true && blankAfterEveryLine(r.excerpt));
  const byBook = new Map();
  for (const r of rows) if (r.catalogRetired !== true) byBook.set(r.book || "", [...(byBook.get(r.book || "") || []), r]);
  const books = [...new Set(candidates.map((r) => r.book || ""))].sort();
  const catalog = new Map();
  for (const book of books) catalog.set(book, book ? await fetchCatalogBook(book) : { error: "no_book" });
  const fixes = [];
  const skipped = [];
  for (const r of candidates) {
    const base = { id: r.id, book: r.book || "", title: r.title || "", poemKey: r.poemKey || "" };
    const cat = catalog.get(r.book || "");
    if (cat.error) { skipped.push({ ...base, reason: cat.error }); continue; }
    const match = scope ? matchScopedPoem(r, scopedItems.get(r.id), cat.poems)
      : matchCatalogPoem(r, cat.poems, byBook.get(r.book || "") || []);
    if (!match.poem) { skipped.push({ ...base, reason: match.reason }); continue; }
    const result = planSpacingFix(r.excerpt, match.poem.text);
    if (result.action !== "fix") { skipped.push({ ...base, reason: result.reason }); continue; }
    fixes.push({ ...base, catalogPoemKey: match.poem.poem_key || "", reviewOnly: r.reviewOnly === true, ref: r.ref,
      updateTime: r.updateTime, before: String(r.excerpt), after: result.text,
      linesBefore: clean(r.excerpt).split("\n").length, linesAfter: result.text.split("\n").length });
  }
  return { totalFullPoems: rows.length, candidates, fixes, skipped,
    unreachableBooks: books.filter((b) => catalog.get(b).error).map((b) => ({ book: b, error: catalog.get(b).error })) };
}

async function run() {
  const argv = process.argv.slice(2);
  const apply = argv.includes("--apply");
  const approvedPlan = JSON.parse(readFileSync(PLAN_FILE, "utf8"));
  const scope = approvedPlan.items ? validateScope(approvedPlan) : null;
  const { fs, FieldValue } = await firestore();
  const backup = fs.collection("systemState").doc(scope?.backupDoc || BACKUP_DOC);

  if (argv.includes("--undo")) {
    const saved = await backup.collection("rows").get();
    const writes = [];
    const changedSince = [];
    for (const doc of saved.docs) {
      const { before, after } = doc.data();
      const ref = fs.collection("fullPoems").doc(doc.id);
      const current = await ref.get();
      if (String(current.data()?.excerpt || "") !== after) { changedSince.push(doc.id); continue; }
      writes.push({ ref, update: { excerpt: before, updatedAt: FieldValue.serverTimestamp(), updatedBy: `${TAG}:undo` }, time: current.updateTime });
    }
    const report = { mode: apply ? "apply" : "dry-run", operation: "undo", saved: saved.size, toRestore: writes.length, changedSince };
    if (apply && writes.length) {
      for (let i = 0; i < writes.length; i += 400) {
        const batch = fs.batch();
        writes.slice(i, i + 400).forEach(({ ref, update, time }) => batch.update(ref, update, { lastUpdateTime: time }));
        await batch.commit();
      }
      await invalidate(fs, FieldValue);
      report.restored = writes.length;
    }
    out(report);
    return;
  }

  const result = await plan(fs, scope);
  const hash = planHash(result.fixes);
  const report = {
    mode: apply ? "apply" : "dry-run",
    scope: scope ? { items: scope.items.length, backupDoc: scope.backupDoc } : null,
    totalFullPoems: result.totalFullPoems,
    doubleSpaced: result.candidates.length,
    toFix: result.fixes.length,
    toFixStaffOnly: result.fixes.filter((f) => f.reviewOnly).length,
    skippedByReason: count(result.skipped, (r) => r.reason),
    toFixByBook: count(result.fixes, (f) => f.book),
    skippedByBook: count(result.skipped, (r) => `${r.book} | ${r.reason}`),
    unreachableBooks: result.unreachableBooks,
    planHash: hash,
    fixes: result.fixes.map((f) => ({ id: f.id, book: f.book, title: f.title, poemKey: f.poemKey || f.catalogPoemKey,
      lines: `${f.linesBefore}->${f.linesAfter}` })),
    skipped: result.skipped,
  };
  if (apply) {
    const approved = approvedPlan.planHash;
    if (!approved || approved !== hash) {
      out({ ...report, refused: `planHash ${hash} is not the approved ${approved || "(none recorded)"}` });
      process.exitCode = 1;
      return;
    }
    if ((await backup.get()).exists) {
      out({ ...report, refused: "a backup from an earlier apply already exists; run --undo first or check it" });
      process.exitCode = 1;
      return;
    }
    await backup.set({ createdAt: FieldValue.serverTimestamp(), by: TAG, planHash: hash, count: result.fixes.length });
    for (let i = 0; i < result.fixes.length; i += 200) {
      const chunk = result.fixes.slice(i, i + 200);
      const saveBatch = fs.batch();
      chunk.forEach((f) => saveBatch.set(backup.collection("rows").doc(f.id), { before: f.before, after: f.after, book: f.book, title: f.title }));
      await saveBatch.commit();
      const batch = fs.batch();
      chunk.forEach((f) => batch.update(f.ref, { excerpt: f.after, updatedAt: FieldValue.serverTimestamp(), updatedBy: TAG },
        { lastUpdateTime: f.updateTime }));
      await batch.commit();
    }
    await invalidate(fs, FieldValue);
    report.written = result.fixes.length;
  }
  out(report);
}

if (import.meta.url === `file://${process.argv[1]}`) run().catch((error) => { console.error(error); process.exitCode = 1; });
