// Stops imports from creating a second copy of content Poetry Please already has (Sam, 4 Dec 2026, after the
// duplicate cleanup: "Prevention next"). Every import saves through upsertContentLibraryItem; before it creates a
// NEW record, it asks findExistingCopy whether a record with the same Drive image (graphics) or the same text
// (excerpts, full poems) already exists. Updates to an existing record are never checked.
//
// Not a duplicate: a copy carrying a different poem key (the same poem printed in an anthology and in the poet's
// own book), or an item sent with allowDuplicate: true by an admin or by a caller that is deliberately replacing
// another copy (Weaver's promoted FPI duplicates).

const TEXT_TYPES = { excerpts: "EXC", fullPoems: "FP" };
const NON_GRAPHIC_TYPES = new Set(["EXC", "FP", "YT", "VV", "HV", "VID", "VIDEO"]);
const MIN_TEXT_LENGTH = 20;

export function duplicateTextKey(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function driveIdOf(item, extractDriveFileId) {
  return String(item?.sourceDriveFileId || "").trim() || extractDriveFileId(item?.driveLink || "") || "";
}

// The key two copies of the same piece share in a collection, or "" when the item can't be matched.
export function duplicateMatchKey(collection, item = {}, extractDriveFileId = () => "") {
  if (collection === "graphics") {
    const driveId = driveIdOf(item, extractDriveFileId);
    return driveId ? `drive:${driveId}` : "";
  }
  if (TEXT_TYPES[collection]) {
    const text = duplicateTextKey(item.excerpt);
    return text.length > MIN_TEXT_LENGTH ? `text:${text}` : "";
  }
  return "";
}

function inCollection(collection, cached) {
  const type = String(cached?.imageType || "").toUpperCase();
  if (collection === "graphics") return !!type && !NON_GRAPHIC_TYPES.has(type);
  return type === TEXT_TYPES[collection];
}

// Built once per content snapshot (the snapshot array is replaced, not mutated, when it refreshes).
const indexCache = new WeakMap();
function indexFor(items, collection, extractDriveFileId) {
  let byCollection = indexCache.get(items);
  if (!byCollection) indexCache.set(items, byCollection = new Map());
  let index = byCollection.get(collection);
  if (!index) {
    index = new Map();
    for (const cached of items) {
      if (!inCollection(collection, cached)) continue;
      const key = duplicateMatchKey(collection, cached, extractDriveFileId);
      if (key) index.set(key, [...(index.get(key) || []), cached]);
    }
    byCollection.set(collection, index);
  }
  return index;
}

// items: every content record (the content snapshot). Returns the existing copy, or null.
export function findExistingCopy({ collection, item = {}, docId = "", items = [], extractDriveFileId = () => "" }) {
  if (item.allowDuplicate === true) return null;
  const key = duplicateMatchKey(collection, item, extractDriveFileId);
  if (!key) return null;
  const incomingKey = String(item.poemKey || "").trim();
  for (const cached of indexFor(items, collection, extractDriveFileId).get(key) || []) {
    const id = String(cached?.id || cached?.imageId || "");
    if (!id || id === docId) continue;
    const cachedKey = String(cached.poemKey || "").trim();
    if (incomingKey && cachedKey && incomingKey !== cachedKey) continue;
    return { id, title: cached.title || "", author: cached.author || "", book: cached.book || "",
      driveLink: cached.driveLink || "", matchType: key.startsWith("drive:") ? "driveLink" : "text",
      hidden: cached.reviewOnly === true || cached.catalogRetired === true };
  }
  return null;
}
