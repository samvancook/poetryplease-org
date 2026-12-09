// Author Command Center helpers (Author Toolkit, 9 Dec 2026).

// Firestore Timestamp, Date, {_seconds} or ISO string -> ISO string (or null).
export function inviteTimeIso(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value === "object" && Number.isFinite(value._seconds)) return new Date(value._seconds * 1000).toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

// An invite an author could still claim: real (not a test), active, unclaimed, not expired.
export function isOpenAuthorInvite(invite = {}, nowMs = Date.now()) {
  if (!invite || invite.testOnly === true) return false;
  if ((invite.status || "active") !== "active") return false;
  if (invite.claimedByUserId || invite.claimedAt) return false;
  const expires = inviteTimeIso(invite.expiresAt);
  return !expires || Date.parse(expires) > nowMs;
}

function laneRank(invite = {}) {
  if (invite.status === "claimed" || invite.claimedByUserId) return 3;
  if (["sent", "sending", "uncertain"].includes(invite.deliveryStatus)) return 2;
  if ((invite.status || "active") === "active") return 1;
  return 0;
}

// When an author has several invites, the lane shows the claimed one, else the sent one, else the newest.
export function preferLaneInvite(current, candidate) {
  if (!current) return candidate;
  if (!candidate) return current;
  const byRank = laneRank(candidate) - laneRank(current);
  if (byRank) return byRank > 0 ? candidate : current;
  const a = Date.parse(inviteTimeIso(current.createdAt) || 0) || 0;
  const b = Date.parse(inviteTimeIso(candidate.createdAt) || 0) || 0;
  return b > a ? candidate : current;
}

// Only an unsent, unclaimed, real invite can be retired (its link stops working).
export function canRetireAuthorInvite(invite = {}) {
  if (!invite || invite.testOnly === true) return false;
  if (invite.status === "claimed" || invite.claimedByUserId) return false;
  if (invite.status === "retired") return false;
  return !["sending", "sent", "uncertain"].includes(invite.deliveryStatus);
}
