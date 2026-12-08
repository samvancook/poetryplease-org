// Small reviewed field fixes on existing content records, from a plan file Sam OK'd.
// First use (2026-12-08, Weaver duplicate holds, Sam's answers in thread "Execute the pending handoffs"):
//   - BPLCC-EXC-KINDNESS: "BPL Charm City 2026" is the event, not the book. Book becomes Hated for the Gods,
//     the event stays as sourceEvent. Same ID, key, votes and approval.
//   - UN-EXC-TATTOOS: switch to Weaver's approved text (struck-through "not", punctuation outside italics).
//
//   node content_field_fix.js PLAN                  dry run (read-only): shows each field before -> after
//   node content_field_fix.js PLAN --apply          writes; a record whose current value differs from the
//                                                   plan's "expect" is skipped untouched
//   node content_field_fix.js PLAN --undo [--apply] puts back the saved values where nothing changed since
//
// Each changed record keeps its previous values in fieldFixPrevious and is tagged fieldFixBy.
// Prints ids, field names and short value previews; the plan file itself is in the public repo.
import { readFileSync } from "node:fs";

export const COLLECTIONS = new Set(["graphics", "excerpts", "fullPoems", "videos"]);
const PROTECTED = new Set(["imageId", "imageID", "contentId", "poemKey", "votes", "reviewOnly", "fieldFixPrevious", "fieldFixBy", "fieldFixAt"]);

export const excerptFingerprint = (value) => String(value || "").trim().normalize("NFKC").replace(/\s+/g, " ").toLowerCase();
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const preview = (v) => (typeof v === "string" ? (v.length > 60 ? `${v.slice(0, 57)}...` : v) : v ?? null);

export function validatePlan(plan) {
  if (!plan || typeof plan.tag !== "string" || !/^[a-z0-9-]+$/.test(plan.tag)) throw new Error("plan_tag_invalid");
  if (!Array.isArray(plan.items) || !plan.items.length || plan.items.length > 50) throw new Error("plan_items_invalid");
  const seen = new Set();
  for (const item of plan.items) {
    if (!COLLECTIONS.has(item.collection) || !item.id || seen.has(`${item.collection}/${item.id}`)) throw new Error(`plan_item_invalid:${item.id}`);
    seen.add(`${item.collection}/${item.id}`);
    const keys = Object.keys(item.set || {});
    if (!keys.length || keys.some((k) => PROTECTED.has(k))) throw new Error(`plan_fields_invalid:${item.id}`);
    if (keys.some((k) => !(k in (item.expect || {})))) throw new Error(`plan_expect_missing:${item.id}`);
  }
  return plan;
}

// The full update for one record, or a skip reason. excerptFingerprint follows a changed excerpt.
export function planRecordFix(item, current) {
  if (!current) return { skip: "record_missing" };
  if (current.fieldFixBy === item.tag) return { skip: "already_fixed" };
  const differs = Object.keys(item.expect).filter((k) => !same(current[k] ?? null, item.expect[k]));
  if (differs.length) return { skip: "current_value_changed", fields: differs };
  const set = { ...item.set };
  if ("excerpt" in set && item.collection === "excerpts") set.excerptFingerprint = excerptFingerprint(set.excerpt);
  const previous = Object.fromEntries(Object.keys(set).map((k) => [k, current[k] ?? null]));
  return { set, previous };
}

export function planRecordUndo(tag, current) {
  if (!current || current.fieldFixBy !== tag || !current.fieldFixPrevious) return { skip: "not_fixed_by_this_plan" };
  return { restore: current.fieldFixPrevious };
}

async function firestore() {
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp();
  return { fs: getFirestore(undefined, "poetrypleasedatabase"), FieldValue };
}

async function run() {
  const argv = process.argv.slice(2);
  const file = argv.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("usage: node content_field_fix.js PLAN [--apply] [--undo]");
  const plan = validatePlan(JSON.parse(readFileSync(new URL(file, `file://${process.cwd()}/`), "utf8")));
  const apply = argv.includes("--apply");
  const undo = argv.includes("--undo");
  const { fs, FieldValue } = await firestore();
  const rows = [];
  let written = 0;
  for (const raw of plan.items) {
    const item = { ...raw, tag: plan.tag };
    const ref = fs.collection(item.collection).doc(item.id);
    const row = { id: item.id, collection: item.collection };
    await fs.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? snap.data() : null;
      if (undo) {
        const u = planRecordUndo(plan.tag, current);
        if (u.skip) { row.result = u.skip; return; }
        row.result = "undo";
        row.fields = Object.keys(u.restore);
        if (apply) {
          tx.update(ref, { ...u.restore, fieldFixBy: FieldValue.delete(), fieldFixPrevious: FieldValue.delete(),
            fieldFixAt: FieldValue.delete(), updatedAt: new Date().toISOString(), updatedBy: `maintenance:${plan.tag}:undo` },
            { lastUpdateTime: snap.updateTime });
        }
        return;
      }
      const f = planRecordFix(item, current);
      if (f.skip) { row.result = f.skip; if (f.fields) row.fields = f.fields; return; }
      row.result = "fix";
      row.changes = Object.fromEntries(Object.keys(f.set).map((k) => [k, { before: preview(f.previous[k]), after: preview(f.set[k]) }]));
      if (apply) {
        tx.update(ref, { ...f.set, fieldFixPrevious: f.previous, fieldFixBy: plan.tag, fieldFixAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(), updatedBy: `maintenance:${plan.tag}` }, { lastUpdateTime: snap.updateTime });
      }
    });
    if (apply && ["fix", "undo"].includes(row.result)) {
      const after = (await ref.get()).data() || {};
      const target = undo ? null : raw.set;
      row.readback = target ? Object.keys(target).every((k) => same(after[k], target[k])) : after.fieldFixBy === undefined;
      written += 1;
    }
    rows.push(row);
  }
  if (apply && written) {
    await fs.collection("systemState").doc("content-feed").set({ generation: FieldValue.increment(1),
      invalidatedAt: FieldValue.serverTimestamp(), builtAt: null, invalidationReason: `script:${plan.tag}`,
      invalidatedBy: "script", invalidationCaller: "" }, { merge: true });
  }
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "fix", tag: plan.tag, written, rows }, null, 2));
  if (rows.some((r) => r.readback === false)) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) run().catch((err) => { console.error(err); process.exit(1); });
