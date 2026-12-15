// Add or remove staff roles on named accounts (users/{uid}.roles), the same field the Admin page's
// role checkboxes save. Each change records the account's previous roles under rolesChangeLog, so
// --undo puts them back. Sam, 2026-12-15: take Natalie Mazey off Contest Admin.
//
// The plan file names accounts by uid only (the repo is public).
//
//   node user_roles_change.js PLAN                 dry run: shows each account's roles before and after
//   node user_roles_change.js PLAN --apply         writes the change
//   node user_roles_change.js PLAN --undo --apply  restores the roles saved by this plan's tag
import { readFileSync } from "node:fs";

const MANAGED = new Set(["author", "team", "admin", "contest_builder", "contest_admin", "reader_notes"]);

export function validateRolesPlan(plan) {
  if (!plan || !/^[a-z0-9-]+$/.test(plan.tag || "")) throw new Error("plan_tag_invalid");
  if (!String(plan.reason || "").trim()) throw new Error("plan_reason_missing");
  const changes = (plan.changes || []).map((c) => ({
    uid: String(c.uid || ""),
    add: [...new Set(c.add || [])],
    remove: [...new Set(c.remove || [])],
  }));
  if (!changes.length) throw new Error("plan_changes_missing");
  for (const c of changes) {
    if (!/^[A-Za-z0-9]{20,40}$/.test(c.uid)) throw new Error("plan_uid_invalid");
    if ([...c.add, ...c.remove].some((r) => !MANAGED.has(r))) throw new Error("plan_role_invalid");
    if (c.add.some((r) => c.remove.includes(r))) throw new Error("plan_role_conflict");
  }
  return { tag: plan.tag, reason: String(plan.reason).trim(), changes };
}

export function nextRoles(current, change) {
  const roles = new Set(Array.isArray(current) ? current : []);
  change.add.forEach((r) => roles.add(r));
  change.remove.forEach((r) => roles.delete(r));
  roles.add("user");
  return [...roles];
}

async function run() {
  const argv = process.argv.slice(2);
  const file = argv.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("usage: node user_roles_change.js PLAN [--apply] [--undo]");
  const plan = validateRolesPlan(JSON.parse(readFileSync(file, "utf8")));
  const apply = argv.includes("--apply"), undo = argv.includes("--undo");
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp();
  const fs = getFirestore(undefined, "poetrypleasedatabase");
  const out = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "change", tag: plan.tag, accounts: [] };
  for (const change of plan.changes) {
    const ref = fs.collection("users").doc(change.uid);
    const snap = await ref.get();
    if (!snap.exists) { out.accounts.push({ uid: change.uid, error: "not_found" }); continue; }
    const data = snap.data() || {};
    const before = Array.isArray(data.roles) ? data.roles : [];
    const saved = (data.rolesChangeLog || {})[plan.tag];
    const after = undo ? (saved?.before || null) : nextRoles(before, change);
    if (!after) { out.accounts.push({ uid: change.uid, before, error: "nothing_to_undo" }); continue; }
    out.accounts.push({ uid: change.uid, before, after });
    if (!apply) continue;
    await ref.set({
      roles: after,
      updatedAt: FieldValue.serverTimestamp(),
      rolesChangeLog: { [plan.tag]: undo ? FieldValue.delete() : { before, after, reason: plan.reason, at: new Date().toISOString() } },
    }, { merge: true });
  }
  console.log(JSON.stringify(out, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) run().catch((error) => { console.error(error); process.exitCode = 1; });
