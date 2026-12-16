import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nextRoles, validateRolesPlan } from "./user_roles_change.js";

test("removes only the named role and keeps the rest", () => {
  assert.deepEqual(nextRoles(["user", "team", "contest_builder", "contest_admin"], { add: [], remove: ["contest_admin"] }),
    ["user", "team", "contest_builder"]);
});

test("plan rejects unknown roles, bad uids and add/remove conflicts", () => {
  const base = { tag: "t", reason: "r" };
  assert.throws(() => validateRolesPlan({ ...base, changes: [{ uid: "xxAXscbFS0Qs0XzecQgh2oE9Tk13", remove: ["owner"] }] }), /plan_role_invalid/);
  assert.throws(() => validateRolesPlan({ ...base, changes: [{ uid: "a@b", remove: ["team"] }] }), /plan_uid_invalid/);
  assert.throws(() => validateRolesPlan({ ...base, changes: [{ uid: "xxAXscbFS0Qs0XzecQgh2oE9Tk13", add: ["team"], remove: ["team"] }] }), /plan_role_conflict/);
});

test("the December 15 plan only removes Contest Admin", () => {
  const plan = validateRolesPlan(JSON.parse(readFileSync(new URL("../docs/handoffs/roles-remove-contest-admin-2026-12-15.json", import.meta.url), "utf8")));
  assert.equal(plan.changes.length, 1);
  assert.deepEqual(plan.changes[0].remove, ["contest_admin"]);
  assert.deepEqual(plan.changes[0].add, []);
});
