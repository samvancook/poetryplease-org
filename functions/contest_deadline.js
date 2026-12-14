// Move one contest's closing time, from a reviewed plan Sam asked for.
// First use (2026-12-14): Sam extended the December 2026 Short Form contest from
// Mon Dec 14 11:59 PM CT to Wed Dec 16 11:59 PM CT (thread "Invite past contest submitters").
//
//   node contest_deadline.js PLAN                   dry run (read-only): shows closesAt before -> after
//   node contest_deadline.js PLAN --apply           writes, only if closesAt still equals the plan's "expect"
//   node contest_deadline.js PLAN --undo [--apply]  puts back the saved closing time
//
// The previous value is kept in deadlineChangePrevious; the record is tagged deadlineChangeBy.
import { readFileSync } from "node:fs";

const iso = (v) => {
  if (!v) return null;
  if (typeof v.toDate === "function") return v.toDate().toISOString();
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};

export function validateDeadlinePlan(plan) {
  if (!plan || !/^[a-z0-9-]+$/.test(plan.tag || "")) throw new Error("plan_tag_invalid");
  if (!/^[a-z0-9-]+$/.test(plan.programId || "")) throw new Error("plan_program_invalid");
  const expect = iso(plan.expectClosesAt), next = iso(plan.closesAt);
  if (!expect || !next) throw new Error("plan_dates_invalid");
  const days = (Date.parse(next) - Date.parse(expect)) / 86400000;
  if (days <= 0 || days > 14) throw new Error("plan_extension_out_of_range");
  return { ...plan, expectClosesAt: expect, closesAt: next };
}

export function planDeadlineChange(plan, current) {
  if (!current) return { skip: "program_missing" };
  if (current.deadlineChangeBy === plan.tag) return { skip: "already_changed" };
  const now = iso(current.closesAt);
  if (now !== plan.expectClosesAt) return { skip: "current_value_changed", current: now };
  const opens = iso(current.opensAt);
  if (opens && Date.parse(opens) >= Date.parse(plan.closesAt)) return { skip: "opens_after_close" };
  return { before: now, after: plan.closesAt };
}

async function run() {
  const argv = process.argv.slice(2);
  const file = argv.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("usage: node contest_deadline.js PLAN [--apply] [--undo]");
  const plan = validateDeadlinePlan(JSON.parse(readFileSync(new URL(file, `file://${process.cwd()}/`), "utf8")));
  const apply = argv.includes("--apply"), undo = argv.includes("--undo");
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue, Timestamp } = await import("firebase-admin/firestore");
  initializeApp();
  const fs = getFirestore(undefined, "poetrypleasedatabase");
  const ref = fs.collection("submissionPrograms").doc(plan.programId);
  const out = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "extend", programId: plan.programId };
  await fs.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const cur = snap.exists ? snap.data() : null;
    out.acceptingSubmissions = cur?.acceptingSubmissions ?? null;
    if (undo) {
      if (!cur || cur.deadlineChangeBy !== plan.tag) { out.result = "not_changed_by_this_plan"; return; }
      out.result = "undo";
      out.before = iso(cur.closesAt);
      out.after = cur.deadlineChangePrevious;
      if (apply) tx.update(ref, { closesAt: Timestamp.fromDate(new Date(cur.deadlineChangePrevious)),
        deadlineChangeBy: FieldValue.delete(), deadlineChangePrevious: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(), updatedBy: `maintenance:${plan.tag}:undo` }, { lastUpdateTime: snap.updateTime });
      return;
    }
    const c = planDeadlineChange(plan, cur);
    if (c.skip) { out.result = c.skip; if (c.current) out.current = c.current; return; }
    Object.assign(out, { result: "extend", before: c.before, after: c.after });
    if (apply) tx.update(ref, { closesAt: Timestamp.fromDate(new Date(c.after)), deadlineChangePrevious: c.before,
      deadlineChangeBy: plan.tag, updatedAt: FieldValue.serverTimestamp(), updatedBy: `maintenance:${plan.tag}` },
      { lastUpdateTime: snap.updateTime });
  });
  if (apply && ["extend", "undo"].includes(out.result)) {
    out.readback = iso((await ref.get()).data()?.closesAt);
    if (out.readback !== out.after) process.exitCode = 1;
  }
  console.log(JSON.stringify(out, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) run().catch((err) => { console.error(err); process.exit(1); });
