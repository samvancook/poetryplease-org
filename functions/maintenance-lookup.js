// Weaver's authenticated contentById lookup (Weaver handoff 2026-12-04,
// "PP survivor pointer missing from authenticated lookup").
//
// Duplicate maintenance hides a copy (reviewOnly) and stores the kept copy in
// maintenanceDuplicateOf. The public lookup only sees visible content, so a
// hidden id answers 404 and Weaver cannot find the survivor. With a valid
// Poetry Please API key the lookup now reads the stored record directly and
// returns only its identity and the pointer, never the hidden text or media.
// Anonymous requests are unchanged.

export const CONTENT_COLLECTIONS = ["graphics", "excerpts", "fullPoems", "videos"];
const MAX_ID_LENGTH = 300;

const text = (value) => (typeof value === "string" ? value.trim() : "");

export function validLookupId(id) {
  const value = text(id);
  return !!value && value.length <= MAX_ID_LENGTH && !value.includes("/");
}

// Every stored record for one id, by document id first and the imageId field
// second. At most 8 document reads, and only for keyed requests.
export async function readContentRecords(db, id) {
  if (!validLookupId(id)) return [];
  const value = text(id);
  const direct = await Promise.all(CONTENT_COLLECTIONS.map((name) => db.collection(name).doc(value).get()));
  let found = direct.map((snap, i) => (snap.exists ? { collection: CONTENT_COLLECTIONS[i], id: snap.id, data: snap.data() || {} } : null))
    .filter(Boolean);
  if (found.length) return found;
  const queried = await Promise.all(CONTENT_COLLECTIONS.map((name) =>
    db.collection(name).where("imageId", "==", value).limit(2).get()));
  found = [];
  queried.forEach((snap, i) => snap.forEach((doc) => found.push({ collection: CONTENT_COLLECTIONS[i], id: doc.id, data: doc.data() || {} })));
  return found;
}

// Hidden duplicate: the exact requested identity plus the stored pointer.
// Returns null when there is no single record carrying a pointer.
export function hiddenDuplicateLookup(id, records = []) {
  if (records.length !== 1) return null;
  const { collection, data } = records[0];
  const keep = text(data.maintenanceDuplicateOf);
  if (!keep) return null;
  return {
    imageId: text(data.imageId) || text(id),
    contentId: text(data.contentId),
    imageType: text(data.imageType),
    collection,
    hidden: true,
    reviewOnly: data.reviewOnly === true,
    maintenanceDuplicateOf: keep,
    maintenanceHiddenBy: text(data.maintenanceHiddenBy),
    poemKey: text(data.poemKey),
    ...(text(data.sourceContentId) ? { sourceContentId: text(data.sourceContentId) } : {}),
  };
}

// Extra fields for a visible record, for keyed callers only.
export function survivorExtras(records = [], item = {}) {
  const wanted = text(item.imageId);
  const match = records.filter((row) => !wanted || text(row.data.imageId) === wanted || row.id === wanted);
  if (match.length !== 1) return {};
  const data = match[0].data;
  return {
    reviewOnly: data.reviewOnly === true,
    ...(text(data.maintenanceHiddenBy) ? { maintenanceHiddenBy: text(data.maintenanceHiddenBy) } : {}),
    ...(text(data.maintenanceDuplicateOf) ? { maintenanceDuplicateOf: text(data.maintenanceDuplicateOf) } : {}),
    ...(text(data.sourceContentId) ? { sourceContentId: text(data.sourceContentId) } : {}),
  };
}
