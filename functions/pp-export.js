// Nightly read-only export of Poetry Please content to BigQuery (handoff "Nightly read-only export of
// Poetry Please content to BigQuery", 2026-12-09, approved by Sam). Content metadata only: no poem
// text, no votes, no user data. Target table button-social-warehouse.pp_export.content, replaced
// each night. This file is pure (no Firestore, no network) so it can be tested.
export const PP_EXPORT_PROJECT = "button-social-warehouse";
export const PP_EXPORT_DATASET = "pp_export";
export const PP_EXPORT_TABLE = "content";
export const PP_EXPORT_COLLECTIONS = ["excerpts", "graphics", "fullPoems", "videos"];
// Fields read from Firestore (select keeps the transfer small; each doc is still one read).
export const PP_EXPORT_SELECT = ["imageId", "contentId", "imageType", "contentType", "poemKey", "poemKeySource",
  "excerptHash", "title", "poem", "author", "book", "bookShortener", "releaseCatalog", "sourceEvent", "hidden",
  "reviewOnly", "catalogRetired", "syntheticTest", "maintenanceDuplicateOf", "createdAt", "updatedAt",
  "imageUrl", "videoUrl", "youtubeId", "url"];

export const PP_EXPORT_SCHEMA = [
  ["id", "STRING", "REQUIRED"], ["collection", "STRING", "REQUIRED"], ["type", "STRING"], ["content_type", "STRING"],
  ["poem_key", "STRING"], ["poem_key_source", "STRING"], ["excerpt_hash", "STRING"], ["title", "STRING"],
  ["author", "STRING"], ["book", "STRING"], ["book_shortener", "STRING"], ["release_catalog", "STRING"],
  ["source_event", "STRING"], ["hidden", "BOOL"], ["review_only", "BOOL"], ["catalog_retired", "BOOL"],
  ["synthetic_test", "BOOL"], ["duplicate_of", "STRING"], ["created_at", "TIMESTAMP"], ["updated_at", "TIMESTAMP"],
  ["media_url", "STRING"], ["pp_url", "STRING"], ["exported_at", "TIMESTAMP"],
].map(([name, type, mode = "NULLABLE"]) => ({ name, type, mode }));

const str = (v) => (v === undefined || v === null ? null : String(v).trim() || null);
const isPublicUrl = (v) => /^https:\/\//i.test(String(v || "")) && !/drive\.google\.com|docs\.google\.com/i.test(String(v));

export function toIso(v) {
  if (!v) return null;
  if (typeof v.toDate === "function") return v.toDate().toISOString();
  if (typeof v._seconds === "number") return new Date(v._seconds * 1000).toISOString();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function exportRow(collection, id, data = {}, exportedAt = new Date().toISOString()) {
  const youtube = str(data.youtubeId);
  const media = youtube ? `https://www.youtube.com/watch?v=${youtube}`
    : [data.videoUrl, data.imageUrl, data.url].find(isPublicUrl) || null;
  return {
    id, collection,
    type: str(data.imageType), content_type: str(data.contentType),
    poem_key: str(data.poemKey), poem_key_source: str(data.poemKeySource), excerpt_hash: str(data.excerptHash),
    title: str(data.title) || str(data.poem), author: str(data.author), book: str(data.book), book_shortener: str(data.bookShortener),
    release_catalog: str(data.releaseCatalog), source_event: str(data.sourceEvent),
    hidden: data.hidden === true, review_only: data.reviewOnly === true, catalog_retired: data.catalogRetired === true,
    synthetic_test: data.syntheticTest === true, duplicate_of: str(data.maintenanceDuplicateOf),
    created_at: toIso(data.createdAt), updated_at: toIso(data.updatedAt),
    media_url: media, pp_url: `https://poetryplease.org/app?item=${encodeURIComponent(id)}`,
    exported_at: exportedAt,
  };
}

export function countRows(rows) {
  const out = {};
  for (const r of rows) {
    const key = `${r.collection}:${r.type || "?"}`;
    out[key] = (out[key] || 0) + 1;
  }
  return out;
}

// Inventory by type: items, items with a poem key, items with an excerpt hash, and items
// that are live (not hidden, review-only, retired, test or a duplicate copy).
export function inventoryRows(rows) {
  const out = {};
  for (const r of rows) {
    const t = r.type || "?";
    const c = out[t] || (out[t] = { items: 0, keyed: 0, hashed: 0, live: 0, liveKeyed: 0 });
    const live = !r.hidden && !r.review_only && !r.catalog_retired && !r.synthetic_test && !r.duplicate_of;
    c.items += 1;
    if (r.poem_key) c.keyed += 1;
    if (r.excerpt_hash) c.hashed += 1;
    if (live) c.live += 1;
    if (live && r.poem_key) c.liveKeyed += 1;
  }
  return out;
}

// Load-job configuration (newline-delimited JSON, table replaced each night).
export function loadJobConfig() {
  return { configuration: { load: {
    destinationTable: { projectId: PP_EXPORT_PROJECT, datasetId: PP_EXPORT_DATASET, tableId: PP_EXPORT_TABLE },
    sourceFormat: "NEWLINE_DELIMITED_JSON", writeDisposition: "WRITE_TRUNCATE", createDisposition: "CREATE_IF_NEEDED",
    schema: { fields: PP_EXPORT_SCHEMA },
  } } };
}

export const toNdjson = (rows) => rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
