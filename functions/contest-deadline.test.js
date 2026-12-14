import test from "node:test";
import assert from "node:assert/strict";
import { validateDeadlinePlan, planDeadlineChange } from "./contest_deadline.js";

const plan = validateDeadlinePlan({ tag: "t", programId: "p", expectClosesAt: "2026-12-15T05:59:00Z", closesAt: "2026-12-17T05:59:00Z" });
const ts = (s) => ({ toDate: () => new Date(s) });

test("extends when the current close matches the plan", () => {
  assert.deepEqual(planDeadlineChange(plan, { closesAt: ts("2026-12-15T05:59:00Z"), opensAt: ts("2026-12-10T06:00:00Z") }),
    { before: "2026-12-15T05:59:00.000Z", after: "2026-12-17T05:59:00.000Z" });
});
test("skips when someone already changed the close", () => {
  assert.equal(planDeadlineChange(plan, { closesAt: ts("2026-12-16T05:59:00Z") }).skip, "current_value_changed");
});
test("skips when already applied", () => {
  assert.equal(planDeadlineChange(plan, { deadlineChangeBy: "t", closesAt: ts("2026-12-17T05:59:00Z") }).skip, "already_changed");
});
test("rejects shortening or huge moves", () => {
  assert.throws(() => validateDeadlinePlan({ tag: "t", programId: "p", expectClosesAt: "2026-12-17T05:59:00Z", closesAt: "2026-12-15T05:59:00Z" }));
  assert.throws(() => validateDeadlinePlan({ tag: "t", programId: "p", expectClosesAt: "2026-12-15T05:59:00Z", closesAt: "2027-02-15T05:59:00Z" }));
});
