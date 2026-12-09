// Pure helpers for backfill_catalog_key_batch.js: Catalog-checked poem keys for PP videos and
// excerpts (catalog answers of 2026-12-02 + excerpt master 2026-11-24-a). See the plan file.
export const CATALOG_KEY_BATCH_TAG = "catalog-key-batch-2026-12-02";
const KEY = /^BPP-\d{5}$/;

export function validBatchItem(item) {
  if (!item || typeof item.id !== "string" || !item.id || !KEY.test(String(item.poemKey || ""))) return false;
  if (item.expectPoemKey && !KEY.test(item.expectPoemKey)) return false;
  if (typeof item.source !== "string" || !item.source) return false;
  if (item.allowBlankSource !== undefined && (typeof item.allowBlankSource !== "string" || !item.allowBlankSource)) return false;
  if (item.collection === "videos") {
    if (item.imageType === "YT") return /^[A-Za-z0-9_-]{11}$/.test(String(item.youtubeId || "")) && !item.expectPoemKey;
    return item.imageType === "VV" && !item.expectPoemKey;
  }
  // PP excerptHash is usually sha-256 hex, but Weaver and early imports hold other ids; the live doc must still match it.
  if (item.collection === "excerpts") return typeof item.excerptHash === "string" && item.excerptHash.trim().length > 0;
  return false;
}

// Decide whether one live doc may get the planned key. Only writes when the doc still holds the
// key the plan expects (blank for fills, the old key for corrections); never touches anything else.
export function planBatchKey(data, item) {
  if (!data) return { reason: "missing" };
  if (item.collection === "videos") {
    const type = String(data.imageType || "").toUpperCase();
    if (item.imageType === "YT") {
      if (type !== "YT") return { reason: "not_youtube" };
      if (String(data.youtubeId || "").trim() !== item.youtubeId) return { reason: "youtube_id_changed" };
    } else if (type === "YT") return { reason: "now_youtube" };
  } else if (String(data.excerptHash || "") !== item.excerptHash) return { reason: "excerpt_changed" };
  const current = String(data.poemKey || "").trim();
  if (current === item.poemKey) return { reason: "already_has_key" };
  if (current !== (item.expectPoemKey || "")) return { reason: current ? "has_other_key" : "key_removed_since" };
  // A blank key with a source was left blank on purpose; a plan row may name the one source a
  // person has since resolved (e.g. ambiguous_catalog_match settled by a catalog verdict).
  if (!current && data.poemKeySource && data.poemKeySource !== item.allowBlankSource) return { reason: "blank_on_purpose" };
  const previous = {};
  for (const f of ["poemKey", "poemKeySource", "poemKeyConfidence"]) previous[f] = f in data ? data[f] : null;
  return { fields: { poemKey: item.poemKey, poemKeySource: item.source, poemKeyAttachedBy: CATALOG_KEY_BATCH_TAG,
    poemKeyBatchPrevious: previous } };
}

// Undo only what this job wrote, and only while the key is still the one it wrote.
export function planBatchUndo(data) {
  if (!data || data.poemKeyAttachedBy !== CATALOG_KEY_BATCH_TAG || !data.poemKeyBatchPrevious) return { reason: "not_tagged" };
  const prev = data.poemKeyBatchPrevious;
  const restore = {};
  for (const f of ["poemKey", "poemKeySource", "poemKeyConfidence"]) restore[f] = prev[f] === null || prev[f] === undefined ? null : prev[f];
  return { restore, remove: ["poemKeyAttachedBy", "poemKeyAttachedAt", "poemKeyBatchPrevious"] };
}
