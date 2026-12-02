// Poem keys on graphics (QI, INT, FPI), from a reviewed plan file.
// The Catalog issues every poem key; this only copies a key the plan found for the
// graphic's exact book + title (same rule as new excerpts: catalog_book_title).
import { normalizePoemLabel } from "./excerpt-poem-keys.js";

export const GRAPHIC_POEM_KEY_TAG = "graphic_poem_keys_2026-12-02";
export const GRAPHIC_POEM_KEY_SOURCE = "catalog_book_title";
export const GRAPHIC_POEM_KEY_TYPES = new Set(["QI", "INT", "FPI"]);
const KEY = /^BPP-\d{5}$/;
const label = (value) => normalizePoemLabel(value).replace(/^"(.*)"$/, "$1").trim();

export function validPlanItem(item) {
  return !!item && typeof item === "object"
    && typeof item.id === "string" && item.id.trim() !== "" && !item.id.includes("/")
    && KEY.test(item.poemKey || "")
    && typeof item.expectTitle === "string" && typeof item.expectBook === "string"
    && GRAPHIC_POEM_KEY_TYPES.has(String(item.type || "").toUpperCase());
}

// Returns { fields } to write, or { reason } to skip. `data` is the live graphic doc (or null).
export function planGraphicPoemKey(data, item) {
  if (!data) return { reason: "not_found" };
  const type = String(data.imageType || "").toUpperCase();
  if (type !== String(item.type).toUpperCase()) return { reason: "type_changed" };
  const key = String(data.poemKey || "").trim();
  if (key) return { reason: key === item.poemKey ? "already_current" : "has_other_key" };
  if (label(data.title || data.poem) !== label(item.expectTitle)) return { reason: "title_changed" };
  if (normalizePoemLabel(data.book) !== normalizePoemLabel(item.expectBook)) return { reason: "book_changed" };
  if (data.catalogRetired === true || data.syntheticTest === true) return { reason: "hidden" };
  return {
    fields: {
      poemKey: item.poemKey,
      poemKeySource: GRAPHIC_POEM_KEY_SOURCE,
      poemKeyConfidence: 1,
      poemKeyAttachedBy: GRAPHIC_POEM_KEY_TAG,
    },
  };
}

// Undo only what this job wrote and nobody has changed since.
export function planGraphicPoemKeyUndo(data) {
  if (!data || data.poemKeyAttachedBy !== GRAPHIC_POEM_KEY_TAG) return { reason: "not_ours" };
  if (data.poemKeySource !== GRAPHIC_POEM_KEY_SOURCE || !KEY.test(data.poemKey || "")) return { reason: "changed_since" };
  return { remove: ["poemKey", "poemKeySource", "poemKeyConfidence", "poemKeyAttachedBy", "poemKeyAttachedAt"] };
}
