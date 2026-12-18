// Five reviewed primary-book key replacements via the existing PP receiver.
// No text, vote, anthology or global alias writes. All output is metadata only.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const PLAN_FILE = new URL("../docs/handoffs/catalog-fp-key-replacements.json", import.meta.url);
const ENDPOINT = "https://poetryplease.org/api/internal/catalogFullPoemSync";
const HASH = /^[a-f0-9]{64}$/;
const KEY = /^BPP-\d{5}$/;
const FIELDS = ["id", "poemKey", "expectedPoemKey", "expectedTitle", "catalogTitle", "expectedTextHash", "sourceTextHash"];
const pick = item => Object.fromEntries(FIELDS.map(key => [key, item[key]]));
const fail = message => { throw new Error(message); };
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function scopeHash(plan) {
  const rows = plan.items.map(item => ({ book: item.book, author: item.author, ...pick(item) }))
    .sort((a, b) => a.id.localeCompare(b.id));
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex");
}

export function validatePlan(plan, apply = false) {
  if (plan?.version !== 1 || !Array.isArray(plan.items) || plan.items.length !== 5) fail("invalid_fp_key_scope");
  const ids = new Set(), keys = new Set(), books = new Map();
  for (const item of plan.items) {
    if (!item || typeof item.id !== "string" || !item.id || item.id.includes("/") || item.id.startsWith("DBAT-")
      || typeof item.book !== "string" || !item.book.trim()
      || item.book.toLowerCase().replace(/[^a-z]/g, "") === "dontbeafraidtobebad"
      || typeof item.author !== "string" || !item.author.trim()
      || !KEY.test(item.poemKey) || !KEY.test(item.expectedPoemKey) || item.poemKey === item.expectedPoemKey
      || typeof item.expectedTitle !== "string" || !item.expectedTitle
      || typeof item.catalogTitle !== "string" || !item.catalogTitle
      || !HASH.test(item.expectedTextHash) || !HASH.test(item.sourceTextHash)
      || ids.has(item.id) || keys.has(item.poemKey)) fail("invalid_fp_key_item");
    ids.add(item.id); keys.add(item.poemKey);
    books.set(item.book, [...(books.get(item.book) || []), item]);
  }
  if ([...books.values()].some(items => items.length > 2)) fail("fp_key_book_batch_too_large");
  if (apply) {
    const hash = scopeHash(plan);
    for (const gate of [plan.catalogConfirmation, plan.applyApproval]) {
      if (!gate || gate.scopeHash !== hash || typeof gate.receiptUrl !== "string"
        || !/^https:\/\/docs\.google\.com\/document\/d\/[^/]+/.test(gate.receiptUrl)) fail("fp_key_apply_not_authorized");
    }
    if (plan.catalogConfirmation.preserveDbat !== true) fail("fp_key_dbat_preservation_not_confirmed");
    for (const book of books.keys()) if (!HASH.test(plan.planHashes?.[book] || "")) fail("fp_key_plan_hash_not_reviewed");
  }
  return books;
}

function checkMappings(response, book, items) {
  if (response?.ok !== true || response.mode !== "key_only" || response.book !== book
    || !HASH.test(response.planHash || "") || response.errorCount !== 0
    || !Array.isArray(response.mappings) || response.mappings.length !== items.length) fail("fp_key_response_scope_mismatch");
  const seen = new Set();
  for (const item of response.mappings) {
    const expected = items.find(row => row.id === item.id);
    if (!expected || seen.has(item.id) || !equal(pick(item), pick(expected))
      || item.book !== expected.book || item.author !== expected.author
      || typeof item.alreadyCurrent !== "boolean") fail("fp_key_response_identity_mismatch");
    seen.add(item.id);
  }
}

function checkPreview(response, book, items) {
  checkMappings(response, book, items);
  const remaining = response.mappings.filter(item => !item.alreadyCurrent).length;
  if (response.plannedUpdateCount !== remaining || response.appliedCount !== 0
    || !Array.isArray(response.results) || response.results.length !== 0) fail("fp_key_invalid_preview");
  return remaining;
}

function checkApply(response, book, items, previewHash) {
  checkMappings(response, book, items);
  if (response.planHash !== previewHash || !Array.isArray(response.results)
    || response.results.length !== items.length) fail("fp_key_apply_receipt_unconfirmed");
  const seen = new Set();
  for (const result of response.results) {
    const item = items.find(row => row.id === result.id);
    if (!item || seen.has(result.id) || result.ok !== true || result.created === true
      || (result.alreadyCurrent !== true && (result.previousPoemKey !== item.expectedPoemKey
        || !HASH.test(result.backupId || "")))) fail("fp_key_apply_receipt_unconfirmed");
    seen.add(result.id);
  }
  if (response.appliedCount !== response.results.filter(row => !row.alreadyCurrent).length) fail("fp_key_apply_receipt_unconfirmed");
}

export async function executePlan(plan, { apply = false, post, emit = () => {} } = {}) {
  const books = validatePlan(plan, apply); // Apply gates run before any network call.
  const previews = [];
  for (const [book, items] of books) {
    const request = { book, updateExisting: true, addMissing: false, preserveReviews: true, keyMappings: items.map(pick) };
    const response = await post(request);
    const remaining = checkPreview(response, book, items);
    if (apply && response.planHash !== plan.planHashes[book]) fail("fp_key_live_plan_changed");
    previews.push({ book, items, request, response, remaining });
  }
  const preview = { mode: apply ? "apply" : "dry-run", scopeHash: scopeHash(plan), items: plan.items.length,
    planned: previews.reduce((n, row) => n + row.remaining, 0),
    books: previews.map(row => ({ book: row.book, planHash: row.response.planHash, remaining: row.remaining,
      ids: row.items.map(item => item.id) })) };
  emit({ phase: "preview", ...preview });
  if (!apply) return preview;
  let written = 0;
  for (const row of previews) {
    if (!row.remaining) continue;
    emit({ phase: "apply_started", book: row.book, ids: row.items.map(item => item.id) });
    let receipt;
    try { receipt = await post({ ...row.request, apply: true, planHash: row.response.planHash }); }
    catch { fail(`fp_key_apply_unconfirmed:${row.book};reconcile_before_retry`); }
    checkApply(receipt, row.book, row.items, row.response.planHash);
    written += receipt.appliedCount;
    emit({ phase: "applied", book: row.book, results: receipt.results.map(result => ({ id: result.id,
      alreadyCurrent: result.alreadyCurrent === true, backupId: result.backupId || null })) });
  }
  for (const row of previews) {
    const after = await post(row.request);
    if (checkPreview(after, row.book, row.items) !== 0 || after.planHash !== row.response.planHash) fail("fp_key_readback_not_current");
  }
  return { mode: "apply", scopeHash: preview.scopeHash, items: plan.items.length, written, remaining: 0 };
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.some(arg => arg !== "--apply")) fail("unsupported_argument");
  const plan = JSON.parse(readFileSync(PLAN_FILE, "utf8"));
  const apply = argv.includes("--apply");
  validatePlan(plan, apply);
  const key = process.env.POETRY_PLEASE_API_KEY;
  if (!key) fail("missing_existing_pp_api_key");
  const post = async body => {
    const response = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": key },
      body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
    if (!response.ok) fail(`fp_key_receiver_http_${response.status}`);
    return response.json();
  };
  const result = await executePlan(plan, { apply, post, emit: value => console.log(JSON.stringify(value)) });
  console.log(JSON.stringify({ phase: "complete", ...result }));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(error => { console.error(error.message); process.exitCode = 1; });
