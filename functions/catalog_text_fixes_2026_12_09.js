// Catalog handoff "14 catalog poems completed or added, 4 excerpts rekeyed — 2026-12-09"
// (https://docs.google.com/document/d/1O2IFtBPVlkl0SRRNXcevsNg2zqWnjozDrZsdhlSx21o). Sam: "Ok fix all of this".
//
//   node catalog_text_fixes_2026_12_09.js                 dry run (read-only)
//   node catalog_text_fixes_2026_12_09.js --apply         write
//   node catalog_text_fixes_2026_12_09.js --undo [--apply] put back old text/keys; retire poems this job created
//
// 1. Refreshes full-poem text for the 14 keys from the public Catalog (only when the stored text is
//    contained in the Catalog text, i.e. PP held part of the same poem).
// 2. Creates the full poems PP does not have yet (The First Joy, and any of the 14 that are missing).
// 3. Switches excerpt keys by excerpt hash, only while the excerpt still holds the expected old key.
// 4. Reports, without changing, how many excerpts of these poems now appear in the new text.
// Old values are kept in systemState/catalog-text-fixes-2026-12-09/rows/{id}. One feed refresh.
// Prints ids, keys, titles, counts and line counts only, never poem text (this repository's logs are public).
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { TAG, pickRow, planTextUpdate, newPoemDoc, slug, containedShare, titleKey } from "./catalog-text-fixes.js";

const CATALOG_API = "https://button-poetry-catalog-350789123099.us-central1.run.app";
const POEMS = [
  ["BPP-00569", "good luck in the real world", "serenity"],
  ["BPP-02310", "Composition", "Black Rapture"],
  ["BPP-02425", "Urbanshee", "The OUTside & the INside of the Joke"],
  ["BPP-01572", "I'd Rather Be Destroyed", "NUREMBERG LAWS"],
  ["BPP-03764", "Patricide", "Patricide"],
  ["BPP-03774", "Patricide", "Universal experiences"],
  ["BPP-03816", "SINK", "Sink"],
  ["BPP-03802", "SINK", "Knots"],
  ["BPP-04280", "peluda", "Wolf Girl Suite"],
  ["BPP-02224", "Ephemera", "CHOICE"],
  ["BPP-02606", "A Peculiar People", "A Witness: Choose Your Own Adventure"],
  ["BPP-08124", "Tooth Gaps in the Archives", "The First Joy"],
  ["BPP-03693", "Even the Saints Audition", "On Job"],
  ["BPP-03125", "Please Come Off-Book", "I AM WORKING A NINE-MONTH CONTRACT AT A THEATRE IN LOUISVILLE"],
];
// Catalog excerpt ids 30698, 45373, 46564+46748 (46564 and 46748 share one hash).
const EXCERPT_KEYS = [
  { hash: "e63a63765ec58ecd37097a996b4a6b556013c23c47f9558fc6b06cf3667259f3", from: "BPP-02874", to: "BPP-03245" },
  { hash: "766d3e38e9054e3aae81d4dcb272717e76fa697d0fee8ad07fe16f1fa5b1ce4e", from: "", to: "BPP-00569" },
  { hash: "85d727ef444f909c94aa9fe50948e73b22b874fb0703432f7a1913fd6e4565bd", from: "BPP-00144", to: "BPP-08124" },
];
const apply = process.argv.includes("--apply");
const undo = process.argv.includes("--undo");
const bump = (map, key) => { map[key] = (map[key] || 0) + 1; };
const lineCount = (t) => String(t || "").split("\n").filter((l) => l.trim()).length;

async function catalogBook(book) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(`${CATALOG_API}/books/${encodeURIComponent(book)}/poems?limit=1000`, { signal: AbortSignal.timeout(60000) });
      if (res.status === 404 && book.includes("'")) return catalogBook(book.replace(/'/g, "\u2019"));
      if (!res.ok) throw new Error(`catalog_http_${res.status}`);
      const body = await res.json();
      return (Array.isArray(body) ? body : body.poems || []).map((p) => ({ catalogId: p.id, poemKey: p.poem_key,
        title: p.title, text: p.served_text || p.cleaned_text || p.text || "" }));
    } catch (error) {
      if (attempt === 2) return { error: error.message };
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
    }
  }
  return { error: "unreachable" };
}

async function main() {
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");
  const backups = db.collection("systemState").doc(TAG).collection("rows");
  const report = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "fix", poems: [], excerptKeys: [], skipped: {} };
  const writes = [];

  if (undo) {
    const snap = await backups.get();
    for (const b of snap.docs) {
      const prev = b.data();
      const ref = db.doc(prev.path);
      const doc = await ref.get();
      if (!doc.exists) { bump(report.skipped, "missing"); continue; }
      const now = doc.data();
      if (prev.created) {
        writes.push({ ref, patch: { catalogRetired: true, catalogRetiredReason: `undo:${TAG}` }, kind: "retire_created", id: doc.id });
      } else if (now.poemKey !== prev.after.poemKey || (prev.after.excerptLines !== undefined && lineCount(now.excerpt) !== prev.after.excerptLines)) {
        bump(report.skipped, "changed_since");
      } else {
        const patch = {};
        for (const [f, v] of Object.entries(prev.before)) patch[f] = v === null ? FieldValue.delete() : v;
        writes.push({ ref, patch, kind: "restore", id: doc.id });
      }
    }
  } else {
    const books = [...new Set(POEMS.map(([, book]) => book))];
    const catalog = new Map();
    for (const book of books) catalog.set(book, await catalogBook(book));
    const all = (await db.collection("fullPoems").get()).docs.map((d) => ({ id: d.id, ref: d.ref, updateTime: d.updateTime, ...d.data() }));
    const usedKeys = new Set(all.map((r) => String(r.poemKey || "").trim()).filter(Boolean));
    for (const [poemKey, book, title] of POEMS) {
      const line = { poemKey, book, title };
      report.poems.push(line);
      const cat = catalog.get(book);
      if (!Array.isArray(cat)) { line.result = `catalog_error:${cat.error}`; continue; }
      const poem = cat.find((p) => p.poemKey === poemKey);
      if (!poem || !String(poem.text).trim()) { line.result = "not_in_catalog_book"; continue; }
      line.catalogTitle = poem.title;
      line.catalogLines = lineCount(poem.text);
      const rows = all.filter((r) => titleKey(r.book) === titleKey(book));
      const pick = pickRow(rows, poem);
      if (pick.row) {
        const out = planTextUpdate(pick.row, poem);
        Object.assign(line, { id: pick.row.id, ppLines: lineCount(pick.row.excerpt), share: out.share, copies: pick.copies });
        if (out.action !== "update") { line.result = out.reason; continue; }
        line.result = "update_text";
        const before = {};
        for (const f of Object.keys(out.fields)) before[f] = f in pick.row ? pick.row[f] : null;
        writes.push({ ref: pick.row.ref, id: pick.row.id, kind: "update_text", updateTime: pick.row.updateTime,
          patch: { ...out.fields, updatedAt: FieldValue.serverTimestamp(), updatedBy: "catalog-sync", maintenanceTag: TAG },
          backup: { path: pick.row.ref.path, before, after: { poemKey, excerptLines: lineCount(poem.text) } } });
      } else if (pick.reason === "no_pp_poem") {
        if (usedKeys.has(poemKey)) { line.result = "key_used_elsewhere"; continue; }
        const lookalike = rows.find((r) => containedShare(r.excerpt, poem.text) >= 0.6);
        if (lookalike) { Object.assign(line, { result: "possible_existing", id: lookalike.id }); continue; }
        const sibling = rows.find((r) => r.bookShortener) || rows[0];
        if (!sibling) { line.result = "no_book_in_pp"; continue; }
        const id = `${sibling.bookShortener || "CAT"}-FP-${slug(poem.title)}`;
        if (all.some((r) => r.id === id)) { line.result = "id_taken"; line.id = id; continue; }
        Object.assign(line, { id, result: "create" });
        const ref = db.collection("fullPoems").doc(id);
        writes.push({ ref, id, kind: "create", create: { ...newPoemDoc(poem, sibling, id),
          createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() },
          backup: { path: ref.path, created: true, before: {}, after: { poemKey } } });
      } else line.result = pick.reason;
    }

    for (const fix of EXCERPT_KEYS) {
      const snap = await db.collection("excerpts").where("excerptHash", "==", fix.hash).get();
      for (const doc of snap.docs) {
        const d = doc.data();
        const current = String(d.poemKey || "").trim();
        const line = { id: doc.id, from: current, to: fix.to };
        report.excerptKeys.push(line);
        if (current === fix.to) { line.result = "already_has_key"; continue; }
        if (current !== fix.from) { line.result = "has_other_key"; continue; }
        line.result = "switch";
        const before = {};
        for (const f of ["poemKey", "poemKeySource", "poemKeyConfidence"]) before[f] = f in d ? d[f] : null;
        writes.push({ ref: doc.ref, id: doc.id, kind: "excerpt_key", updateTime: doc.updateTime,
          patch: { poemKey: fix.to, poemKeySource: TAG, poemKeyConfidence: 1, maintenanceTag: TAG },
          backup: { path: doc.ref.path, before, after: { poemKey: fix.to } } });
      }
      if (!snap.size) report.excerptKeys.push({ hash: fix.hash.slice(0, 12), result: "no_pp_excerpt" });
    }

    // Line-break re-check (report only): excerpts on these keys whose words are in the new text.
    const texts = new Map();
    for (const [poemKey, book] of POEMS) {
      const cat = catalog.get(book);
      const poem = Array.isArray(cat) && cat.find((p) => p.poemKey === poemKey);
      if (poem) texts.set(poemKey, poem.text);
    }
    report.excerptRecheck = {};
    for (const [poemKey, text] of texts) {
      const snap = await db.collection("excerpts").where("poemKey", "==", poemKey).limit(200).get();
      const shares = snap.docs.map((d) => containedShare(d.data().excerptOriginal || d.data().excerpt, text));
      report.excerptRecheck[poemKey] = { excerpts: snap.size, inNewText: shares.filter((s) => s >= 0.8).length };
    }
  }

  report.toWrite = writes.reduce((acc, w) => ({ ...acc, [w.kind]: (acc[w.kind] || 0) + 1 }), {});
  if (apply && writes.length) {
    report.written = 0;
    report.failedIds = [];
    for (const w of writes) {
      try {
        if (w.backup) await backups.doc(w.id).set({ ...w.backup, savedAt: FieldValue.serverTimestamp() });
        if (w.create) await w.ref.create(w.create);
        else if (w.updateTime) await w.ref.update(w.patch, { lastUpdateTime: w.updateTime });
        else await w.ref.update(w.patch);
        if (undo && w.kind === "restore") await backups.doc(w.id).delete();
        report.written += 1;
      } catch (error) {
        report.failedIds.push(`${w.id}:${error.code || error.message}`);
      }
    }
    await db.collection("systemState").doc("content-feed").set({
      generation: FieldValue.increment(1), invalidatedAt: FieldValue.serverTimestamp(), builtAt: null,
      invalidationReason: `script:${TAG}`, invalidatedBy: "script", invalidationCaller: "",
    }, { merge: true });
    report.contentFeedInvalidated = true;
    if (report.failedIds.length) process.exitCode = 1;
  }
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
