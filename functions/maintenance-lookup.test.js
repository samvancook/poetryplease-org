import test from "node:test";
import assert from "node:assert/strict";
import { readContentRecords, hiddenDuplicateLookup, survivorExtras, validLookupId } from "./maintenance-lookup.js";

const HIDDEN = "WEAVER-VEX-F1025F28EA6A8C4A1EB95141";
const KEPT = "WEAVER-VEX-40415390DEE420C988E4DC1D";
const VIDEO = "WEAVER-VV-50D25A1598998E65F852790C";

function fakeDb(collections) {
  let reads = 0;
  const db = {
    get reads() { return reads; },
    collection(name) {
      const rows = collections[name] || {};
      return {
        doc(id) { return { get: async () => { reads += 1; const data = rows[id]; return { exists: !!data, id, data: () => data }; } }; },
        where(field, op, value) {
          return { limit: () => ({ get: async () => {
            const docs = Object.entries(rows).filter(([, d]) => d[field] === value).map(([id, d]) => ({ id, data: () => d }));
            reads += Math.max(1, docs.length);
            return { forEach: (fn) => docs.forEach(fn) };
          } }) };
        },
      };
    },
  };
  return db;
}

const data = {
  excerpts: {
    [HIDDEN]: { imageId: HIDDEN, imageType: "EXC", reviewOnly: true, excerpt: "secret text",
      maintenanceDuplicateOf: KEPT, maintenanceHiddenBy: "maintenance:hide_duplicates_2026_12_04", sourceContentId: VIDEO },
    [KEPT]: { imageId: KEPT, imageType: "EXC", excerpt: "kept text", sourceContentId: VIDEO },
    "doc-with-other-id": { imageId: "QI-ALIAS", imageType: "QI", reviewOnly: true, maintenanceDuplicateOf: "QI-KEEP" },
  },
};

test("hidden duplicate returns its own identity and the stored pointer, not its text", async () => {
  const records = await readContentRecords(fakeDb(data), HIDDEN);
  const out = hiddenDuplicateLookup(HIDDEN, records);
  assert.equal(out.imageId, HIDDEN);
  assert.equal(out.maintenanceDuplicateOf, KEPT);
  assert.equal(out.hidden, true);
  assert.equal(out.reviewOnly, true);
  assert.equal(out.sourceContentId, VIDEO);
  assert.equal(JSON.stringify(out).includes("secret text"), false);
});

test("falls back to the imageId field when the document id differs", async () => {
  const out = hiddenDuplicateLookup("QI-ALIAS", await readContentRecords(fakeDb(data), "QI-ALIAS"));
  assert.equal(out.maintenanceDuplicateOf, "QI-KEEP");
});

test("no pointer, no record or several records give no answer", async () => {
  assert.equal(hiddenDuplicateLookup(KEPT, await readContentRecords(fakeDb(data), KEPT)), null);
  assert.equal(hiddenDuplicateLookup("MISSING", await readContentRecords(fakeDb(data), "MISSING")), null);
  const two = [{ collection: "graphics", id: "X", data: { maintenanceDuplicateOf: "A" } },
    { collection: "excerpts", id: "X", data: { maintenanceDuplicateOf: "B" } }];
  assert.equal(hiddenDuplicateLookup("X", two), null);
});

test("survivor extras carry visibility and video parent", async () => {
  const extras = survivorExtras(await readContentRecords(fakeDb(data), KEPT), { imageId: KEPT });
  assert.deepEqual(extras, { reviewOnly: false, sourceContentId: VIDEO });
});

test("bad ids are refused before any read", async () => {
  const db = fakeDb(data);
  for (const id of ["", "a/b", "x".repeat(301)]) {
    assert.equal(validLookupId(id), false);
    assert.deepEqual(await readContentRecords(db, id), []);
  }
  assert.equal(db.reads, 0);
});
