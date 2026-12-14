// Keep poemKey on Poetry Please excerpts in step with the catalog (handoff "Read keys and excerpt
// fixes from the catalog; send text fixes back to it — Poetry Please — 2026-12-13").
//
// The catalog's Excerpt Database 1.0 answers GET /excerpts/rows?after_id=&limit= (catalog PR #172,
// docs/EXCERPT_API.md). Each row carries excerpt_hash (PP's excerptHash), poem_key (after the
// catalog's checked corrections) and current_poem_key (poem_key followed through duplicate merges).
// PP is joined on excerptHash, never on excerptId (renumbered on every catalog rebuild).
//
// Only two kinds of change are written, both mechanical:
//   fill         PP has no key (and no source saying it was left blank on purpose); the catalog
//                has exactly one current key for that text.
//   follow_merge PP holds a key the catalog has since merged into another; the catalog's rows for
//                that text name PP's key as poem_key and the kept key as current_poem_key.
// Any other difference is a real disagreement: counted and listed by id, never written here.
// Pure helpers only (no Firestore, no network) so they can be tested.
export const CATALOG_KEY_REFRESH_TAG = "catalog-key-refresh";
export const CATALOG_API = "https://button-poetry-catalog-350789123099.us-central1.run.app";
export const CATALOG_KEY_REFRESH_STATE_DOC = "catalogKeyRefresh";
const KEY = /^BPP-\d{5}$/;
const KEY_FIELDS = ["poemKey", "poemKeySource", "poemKeyConfidence"];
const clean = (v) => String(v ?? "").trim();

// hash -> { current: Set of current keys, from: Set of pre-merge keys }
export function indexCatalogRows(rows = [], index = new Map()) {
  for (const row of rows) {
    const hash = clean(row?.excerpt_hash).toLowerCase();
    if (!hash) continue;
    const entry = index.get(hash) || { current: new Set(), from: new Set(), unkeyed: 0 };
    // The catalog returns current_poem_key as an object ({ poem_key, status, title, ... }); accept a plain string too.
    const cur = row.current_poem_key;
    const current = clean(cur && typeof cur === "object" ? cur.poem_key : cur);
    const key = clean(row.poem_key);
    if (KEY.test(current)) entry.current.add(current); else entry.unkeyed += 1;
    if (KEY.test(key) && key !== current) entry.from.add(key);
    index.set(hash, entry);
  }
  return index;
}

// What to do with one PP excerpt. Returns { action, poemKey?, fields? } or { reason }.
export function planKeyRefresh(data, index) {
  if (!data) return { reason: "missing" };
  const hash = clean(data.excerptHash).toLowerCase();
  if (!hash) return { reason: "no_hash" };
  const entry = index.get(hash);
  if (!entry) return { reason: "not_in_catalog" };
  if (entry.current.size === 0) return { reason: "catalog_unkeyed" };
  if (entry.current.size > 1) return { reason: "catalog_several_keys" };
  const target = [...entry.current][0];
  const current = clean(data.poemKey);
  if (current === target) return { reason: "in_step" };
  let action;
  if (!current) {
    // A blank key with a source was left blank on purpose (e.g. ambiguous_catalog_match).
    if (clean(data.poemKeySource) && data.poemKeyAttachedBy !== CATALOG_KEY_REFRESH_TAG) return { reason: "blank_on_purpose" };
    action = "fill";
  } else if (entry.from.has(current)) {
    action = "follow_merge";
  } else {
    return { reason: "disagrees", poemKey: current, catalogKey: target };
  }
  const fields = { poemKey: target, poemKeySource: `catalog_excerpt_api:${action}`, poemKeyAttachedBy: CATALOG_KEY_REFRESH_TAG };
  // Keep the very first prior value, so undo returns to what PP had before this job ever ran.
  if (data.poemKeyAttachedBy !== CATALOG_KEY_REFRESH_TAG || !data.poemKeyRefreshPrevious) {
    const previous = {};
    for (const f of KEY_FIELDS) previous[f] = f in data ? data[f] : null;
    fields.poemKeyRefreshPrevious = previous;
  }
  return { action, poemKey: target, fields };
}

// Undo only what this job wrote.
export function planKeyRefreshUndo(data) {
  if (!data || data.poemKeyAttachedBy !== CATALOG_KEY_REFRESH_TAG || !data.poemKeyRefreshPrevious) return { reason: "not_tagged" };
  const prev = data.poemKeyRefreshPrevious;
  const restore = {};
  for (const f of KEY_FIELDS) restore[f] = prev[f] === null || prev[f] === undefined ? null : prev[f];
  return { restore, remove: ["poemKeyAttachedBy", "poemKeyAttachedAt", "poemKeyRefreshPrevious"] };
}

// Page through the catalog's excerpt rows. fetchJson(url) must send the bearer and return parsed JSON.
export async function loadCatalogIndex(fetchJson, { base = CATALOG_API, limit = 5000, maxPages = 200 } = {}) {
  const index = new Map();
  let after = 0;
  let rows = 0;
  for (let page = 0; page < maxPages; page += 1) {
    const body = await fetchJson(`${base}/excerpts/rows?after_id=${after}&limit=${limit}`);
    const batch = Array.isArray(body?.excerpts) ? body.excerpts : [];
    indexCatalogRows(batch, index);
    rows += batch.length;
    if (body?.next_after_id === null || body?.next_after_id === undefined || !batch.length) return { index, rows };
    after = body.next_after_id;
  }
  throw new Error("catalog_rows_too_many_pages");
}

const bump = (map, key) => { map[key] = (map[key] || 0) + 1; };

// One run against Firestore. Read-only unless apply. Returns a report of counts and ids only.
export async function runCatalogKeyRefresh({ db, FieldValue, fetchJson, apply = false, undo = false, reason = "manual" }) {
  const report = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "refresh", reason, counts: {}, skipped: {} };
  const writes = [];
  const col = db.collection("excerpts");
  if (undo) {
    const snap = await col.where("poemKeyAttachedBy", "==", CATALOG_KEY_REFRESH_TAG).get();
    for (const doc of snap.docs) {
      const out = planKeyRefreshUndo(doc.data());
      if (out.reason) { bump(report.skipped, out.reason); continue; }
      const patch = Object.fromEntries(out.remove.map((f) => [f, FieldValue.delete()]));
      for (const [f, v] of Object.entries(out.restore)) patch[f] = v === null ? FieldValue.delete() : v;
      writes.push({ doc, patch });
      bump(report.counts, "undo");
    }
  } else {
    const { index, rows } = await loadCatalogIndex(fetchJson);
    report.catalogRows = rows;
    report.catalogTexts = index.size;
    const snap = await col.select("excerptHash", "poemKey", "poemKeySource", "poemKeyConfidence", "poemKeyAttachedBy", "poemKeyRefreshPrevious").get();
    report.ppExcerpts = snap.size;
    report.disagreeIds = [];
    for (const doc of snap.docs) {
      const out = planKeyRefresh(doc.data(), index);
      if (out.reason) {
        bump(report.skipped, out.reason);
        if (out.reason === "disagrees" && report.disagreeIds.length < 500) report.disagreeIds.push(doc.id);
        continue;
      }
      bump(report.counts, out.action);
      writes.push({ doc, patch: { ...out.fields, poemKeyAttachedAt: FieldValue.serverTimestamp() } });
    }
  }
  report.toWrite = writes.length;
  report.sampleIds = writes.slice(0, 25).map((w) => w.doc.id);
  if (!apply || !writes.length) return report;
  let written = 0;
  report.failedIds = [];
  for (let offset = 0; offset < writes.length; offset += 400) {
    const part = writes.slice(offset, offset + 400);
    const results = await Promise.allSettled(part.map(({ doc, patch }) => doc.ref.update(patch, { lastUpdateTime: doc.updateTime })));
    results.forEach((r, i) => { if (r.status === "fulfilled") written += 1; else report.failedIds.push(part[i].doc.id); });
  }
  report.written = written;
  return report;
}
