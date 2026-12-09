import test from "node:test";
import assert from "node:assert/strict";
import { inviteTimeIso, isOpenAuthorInvite, preferLaneInvite, canRetireAuthorInvite } from "./author-invite-admin.js";

const NOW = Date.parse("2026-12-09T19:30:00Z");

test("timestamps of every shape become ISO strings", () => {
  assert.equal(inviteTimeIso({ _seconds: 1796842800 }), new Date(1796842800000).toISOString());
  assert.equal(inviteTimeIso({ toDate: () => new Date("2026-12-09T16:33:50Z") }), "2026-12-09T16:33:50.000Z");
  assert.equal(inviteTimeIso(null), null);
});

test("open invites exclude tests, claimed, retired and expired", () => {
  const base = { status: "active", expiresAt: "2026-12-23T00:00:00Z" };
  assert.equal(isOpenAuthorInvite(base, NOW), true);
  assert.equal(isOpenAuthorInvite({ ...base, testOnly: true }, NOW), false);
  assert.equal(isOpenAuthorInvite({ ...base, claimedByUserId: "u1" }, NOW), false);
  assert.equal(isOpenAuthorInvite({ ...base, status: "retired" }, NOW), false);
  assert.equal(isOpenAuthorInvite({ ...base, expiresAt: "2026-12-01T00:00:00Z" }, NOW), false);
});

test("the lane prefers a sent invite over a newer unsent duplicate", () => {
  const sent = { id: "a", status: "active", deliveryStatus: "sent", createdAt: "2026-12-09T19:18:00Z" };
  const older = { id: "b", status: "active", createdAt: "2026-12-09T16:33:00Z" };
  const newer = { id: "c", status: "active", createdAt: "2026-12-09T20:00:00Z" };
  assert.equal(preferLaneInvite(older, sent).id, "a");
  assert.equal(preferLaneInvite(sent, newer).id, "a");
  assert.equal(preferLaneInvite(older, newer).id, "c");
});

test("only unsent real invites can be retired", () => {
  assert.equal(canRetireAuthorInvite({ status: "active" }), true);
  assert.equal(canRetireAuthorInvite({ status: "active", deliveryStatus: "sent" }), false);
  assert.equal(canRetireAuthorInvite({ status: "claimed" }), false);
  assert.equal(canRetireAuthorInvite({ status: "active", testOnly: true }), false);
});
