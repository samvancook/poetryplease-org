// Cottonmouth refile (handoff from the Poetry Database project, 2026-12-01):
// https://docs.google.com/document/d/1aAhs-gSBJKdeY-9WhTCwiDmt3eJf_iO2JG3CsRDWd68/edit
// Plan: docs/handoffs/cottonmouth-refile-plan-2026-12-01.json (built from the handoff's two sheets).
//
//   node cottonmouth_refile_2026_12_01.js --check-fp-plan dry.json [--require-hash]
//        checks a catalogFullPoemSync dry run against the 19-poem sheet (exit 1 on any difference)
//   node cottonmouth_refile_2026_12_01.js --expect-zero dry.json   post-apply check: nothing left to do
//   node cottonmouth_refile_2026_12_01.js --backup-fps [--apply]   keep the current text of the planned
//        full poems in systemState/cottonmouth-refile-fp-backup-2026-12-01 before the text sync
//   node cottonmouth_refile_2026_12_01.js --excerpts               dry run of the excerpt key fixes
//   node cottonmouth_refile_2026_12_01.js --excerpts --apply       write them
//   node cottonmouth_refile_2026_12_01.js --excerpts --undo [--apply]  put back what this script changed
//
// Prints ids, keys, titles and counts only, never poem or excerpt text: this repository's logs are public.
import { readFileSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { excerptHash } from "./excerpt-linebreaks.js";

const TAG = "maintenance:cottonmouth_refile_2026_12_01";
const NOTE_SOURCE = "production_note_not_excerpt";
const KEY_SOURCE = "catalog_cottonmouth_refile_2026-12-01";
const BACKUP_DOC = "cottonmouth-refile-fp-backup-2026-12-01";
const PLAN = JSON.parse(readFileSync(new URL("../docs/handoffs/cottonmouth-refile-plan-2026-12-01.json", import.meta.url), "utf8"));

const argv = process.argv.slice(2);
const has = (flag) => argv.includes(flag);
const arg = (flag) => { const i = argv.indexOf(flag); return i < 0 ? "" : argv[i + 1]; };
const apply = has("--apply");
const norm = (value) => String(value || "").normalize("NFKC").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .replace(/…/g, "...").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const out = (value) => console.log(JSON.stringify(value, null, 2));

export function checkFullPoemPlan(dry, plan = PLAN, { requireHash = false } = {}) {
  const problems = [];
  const replaced = new Set(plan.fullPoems.filter((p) => p.change === "replaced").map((p) => p.poemKey));
  const added = new Map(plan.fullPoems.filter((p) => p.change === "new").map((p) => [norm(p.title), p.poemKey]));
  if (dry.book !== plan.book) problems.push(`book is ${dry.book}, expected ${plan.book}`);
  const updateKeys = (dry.updates || []).map((u) => u.poemKey);
  for (const u of dry.updates || []) if (!replaced.has(u.poemKey)) problems.push(`update outside the sheet: ${u.id} ${u.poemKey} ${u.title}`);
  for (const key of replaced) if (!updateKeys.includes(key)) problems.push(`sheet poem not planned for update: ${key}`);
  if (new Set(updateKeys).size !== updateKeys.length) problems.push("the same key is planned twice");
  const missingTitles = (dry.missing || []).map((m) => norm(m.title));
  for (const m of dry.missing || []) if (!added.has(norm(m.title))) problems.push(`creation outside the sheet: ${m.id} ${m.title}`);
  for (const title of added.keys()) if (!missingTitles.includes(title)) problems.push(`new sheet poem not planned for creation: ${title}`);
  if ((dry.skippedUpdates || []).length) problems.push(`skipped/ambiguous matches: ${dry.skippedUpdates.length}`);
  if (requireHash && (!plan.fullPoemPlanHash || dry.planHash !== plan.fullPoemPlanHash)) {
    problems.push(`planHash ${dry.planHash} is not the approved ${plan.fullPoemPlanHash || "(none recorded)"}`);
  }
  return problems;
}

function readJson(path) { return JSON.parse(readFileSync(path, "utf8")); }

function db() {
  initializeApp();
  return getFirestore(undefined, "poetrypleasedatabase");
}

async function backupFullPoems() {
  const firestore = db();
  const keys = PLAN.fullPoems.filter((p) => p.change === "replaced").map((p) => p.poemKey);
  const rows = [];
  for (const key of keys) {
    const snap = await firestore.collection("fullPoems").where("poemKey", "==", key).get();
    snap.docs.forEach((doc) => rows.push({ id: doc.id, poemKey: key, title: doc.data().title || "", book: doc.data().book || "",
      excerpt: doc.data().excerpt || "" }));
  }
  const report = { mode: apply ? "apply" : "dry-run", operation: "backup-full-poems", found: rows.length,
    ids: rows.map((r) => `${r.id} ${r.poemKey}`), notCottonmouth: rows.filter((r) => r.book !== PLAN.book).map((r) => r.id) };
  if (apply) {
    const ref = firestore.collection("systemState").doc(BACKUP_DOC);
    if ((await ref.get()).exists) report.skipped = "backup already exists; kept the first one";
    else { await ref.set({ createdAt: FieldValue.serverTimestamp(), by: TAG, rows }); report.saved = `systemState/${BACKUP_DOC}`; }
  }
  out(report);
}

export function planExcerptFix(data, fixesByHash) {
  const hashes = [...new Set([excerptHash(data.excerpt || ""), data.excerptHash, data.masterExcerptHash]
    .map((h) => String(h || "").trim().toLowerCase()).filter(Boolean))];
  const fix = hashes.map((h) => fixesByHash.get(h)).find(Boolean);
  if (!fix) return null;
  const current = String(data.poemKey || "");
  const target = fix.correctPoemKey || "";
  const titleNow = data.poem || data.title || "";
  const row = { fix, current, target, titleNow, titleMatches: !target || norm(titleNow) === norm(fix.correctTitle) };
  if (current === target && (target || data.poemKeySource === NOTE_SOURCE)) return { ...row, action: "already_correct" };
  if (current && current !== fix.currentPoemKey && current !== target) return { ...row, action: "hold_unexpected_current_key" };
  return { ...row, action: target ? "set_key" : "clear_key",
    fields: target ? { poemKey: target, poemKeySource: KEY_SOURCE, poemKeyConfidence: 1 }
      : { poemKey: "", poemKeySource: NOTE_SOURCE, poemKeyConfidence: null } };
}

async function excerpts() {
  const firestore = db();
  const undo = has("--undo");
  const report = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "excerpt-keys" };
  const writes = [];
  if (undo) {
    const snap = await firestore.collection("excerpts").where("cottonmouthRefileBy", "==", TAG).get();
    for (const doc of snap.docs) {
      const data = doc.data(), before = data.cottonmouthRefileBefore || {};
      if (data.poemKey !== data.cottonmouthRefileApplied) { report.changedSince = [...(report.changedSince || []), doc.id]; continue; }
      writes.push({ ref: doc.ref, update: {
        poemKey: before.poemKey?.present ? before.poemKey.value : FieldValue.delete(),
        poemKeySource: before.poemKeySource?.present ? before.poemKeySource.value : FieldValue.delete(),
        poemKeyConfidence: before.poemKeyConfidence?.present ? before.poemKeyConfidence.value : FieldValue.delete(),
        cottonmouthRefileBy: FieldValue.delete(), cottonmouthRefileBefore: FieldValue.delete(), cottonmouthRefileApplied: FieldValue.delete() } });
    }
    report.toRestore = writes.length;
  } else {
    const fixesByHash = new Map(PLAN.excerptKeyFixes.map((f) => [f.excerptHash, f]));
    const snap = await firestore.collection("excerpts").get();
    report.excerptsScanned = snap.size;
    report.sheetRows = PLAN.excerptSheetRows;
    report.sheetDistinctExcerpts = fixesByHash.size;
    const seen = new Set();
    const rows = [];
    for (const doc of snap.docs) {
      const plan = planExcerptFix(doc.data(), fixesByHash);
      if (!plan) continue;
      seen.add(plan.fix.excerptHash);
      const data = doc.data();
      rows.push({ id: doc.id, type: String(data.imageType || "EXC").toUpperCase(), hidden: data.reviewOnly === true,
        book: data.book || "", action: plan.action, from: plan.current, to: plan.target,
        titleNow: plan.titleNow, correctTitle: plan.fix.correctTitle, titleMatches: plan.titleMatches, why: plan.fix.why });
      if (plan.fields) {
        const before = Object.fromEntries(["poemKey", "poemKeySource", "poemKeyConfidence"].map((k) =>
          [k, Object.hasOwn(data, k) ? { present: true, value: data[k] } : { present: false }]));
        writes.push({ ref: doc.ref, update: { ...plan.fields, cottonmouthRefileBy: TAG, cottonmouthRefileBefore: before,
          cottonmouthRefileApplied: plan.fields.poemKey, updatedAt: FieldValue.serverTimestamp(), updatedBy: TAG } });
      }
    }
    const count = (pick) => rows.reduce((acc, r) => ({ ...acc, [pick(r)]: (acc[pick(r)] || 0) + 1 }), {});
    report.ppExcerptsMatched = rows.length;
    report.byAction = count((r) => r.action);
    report.byBook = count((r) => r.book || "(none)");
    report.titleStillOldPoem = rows.filter((r) => r.to && !r.titleMatches).length;
    report.sheetExcerptsNotFoundInPP = PLAN.excerptKeyFixes.filter((f) => !seen.has(f.excerptHash))
      .map((f) => ({ excerptHash: f.excerptHash.slice(0, 12), book: f.book || "(note)", correctPoemKey: f.correctPoemKey,
        masterEntryIds: f.masterEntryIds.join(" ") }));
    report.rows = rows.sort((a, b) => a.book.localeCompare(b.book) || a.to.localeCompare(b.to) || a.id.localeCompare(b.id));
    report.toWrite = writes.length;
  }
  if (apply && writes.length) {
    for (let i = 0; i < writes.length; i += 400) {
      const batch = firestore.batch();
      writes.slice(i, i + 400).forEach(({ ref, update }) => batch.update(ref, update));
      await batch.commit();
    }
    report.written = writes.length;
    await firestore.collection("systemState").doc("content-feed").set({ invalidatedAt: FieldValue.serverTimestamp(), builtAt: null,
      invalidationReason: `script:${TAG}`, invalidatedBy: "script", invalidationCaller: "" }, { merge: true });
    report.contentFeedInvalidated = true;
  }
  out(report);
}

async function main() {
  if (arg("--check-fp-plan")) {
    const dry = readJson(arg("--check-fp-plan"));
    const problems = checkFullPoemPlan(dry, PLAN, { requireHash: has("--require-hash") });
    out({ book: dry.book, catalogPoemCount: dry.catalogPoemCount, existingFpCount: dry.existingFpCount,
      plannedUpdateCount: dry.plannedUpdateCount, missingFpCount: dry.missingFpCount, planHash: dry.planHash,
      updates: dry.updates, missing: dry.missing, skippedUpdates: (dry.skippedUpdates || []).length,
      matchesSheet: problems.length === 0, problems });
    if (problems.length) process.exitCode = 1;
  } else if (arg("--expect-zero")) {
    const dry = readJson(arg("--expect-zero"));
    const left = { plannedUpdateCount: dry.plannedUpdateCount, missingFpCount: dry.missingFpCount, skippedUpdates: (dry.skippedUpdates || []).length };
    out({ afterApply: left, done: Object.values(left).every((n) => n === 0) });
    if (!Object.values(left).every((n) => n === 0)) process.exitCode = 1;
  } else if (has("--backup-fps")) await backupFullPoems();
  else if (has("--excerpts")) await excerpts();
  else { console.error("usage: see header"); process.exitCode = 2; }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => { console.error(error); process.exitCode = 1; });
