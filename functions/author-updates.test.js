import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildAuthorRepairNoticePlan } from "./author-repair-notices.js";
import { buildAuthorUpdateMessage } from "./author-invite-mail.js";
import { AUTHOR_UPDATE_SENDS_ENABLED, authorUpdateDeliveryId, authorUpdateSendBlocker, authorUpdateTestMessage,
  buildAuthorUpdateQueue, canApproveAuthorUpdates, repairAlreadyAnnounced } from "./author-updates.js";

const users = [
  { id: "matt", email: "matt@example.com", roles: ["author"], status: "active", authorProfileId: "p-matt" },
  { id: "pages", email: "pages@example.com", roles: ["author"], status: "active", authorProfileId: "p-pages" },
];
const profiles = [
  { id: "p-matt", userId: "matt", displayName: "Matt Mason" },
  { id: "p-pages", userId: "pages", displayName: "PAGES Matam" },
];

const candidate = (requestId, author, title, book, extra = {}) => {
  const request = { status: "resolved", returnReviewStatus: "accepted", replacementActivated: true, imageId: `img-${requestId}`,
    replacementAssetLink: `https://example.com/${requestId}.png`, replacementActivatedAt: "2026-12-01T12:00:00Z", author, ...extra };
  const content = { imageType: "QI", author, title, book, imageUrl: `https://example.com/${requestId}.png`, activeRepairRequestId: requestId };
  try {
    return { requestId, request, plan: buildAuthorRepairNoticePlan({ requestId, request, content, profiles, users, votes: [] }) };
  } catch (error) {
    return { requestId, request, error: error.message };
  }
};

const sample = () => [
  candidate("r1", "Matt Mason", "North Of Omaha, 2am", "Roads"),
  candidate("r2", "PAGES Matam", "THEY// HE", "Living at Baggage Claim"),
  candidate("r3", "PAGES Matam", "My ex used to say I was their favorite piano", "Living at Baggage Claim"),
  candidate("r4", "PAGES Matam", "I grew my hair as a promise to the boy", "Living at Baggage Claim"),
  candidate("r5", "PAGES Matam", "The plantain speaks", "Living at Baggage Claim"),
  candidate("r6", "Buddy Wakefield", "AGE 41 - BOULDER, CO", "Some Book"),
];

test("fixes bundle into one email per author, unmatched authors are listed as skipped", () => {
  const { drafts, skipped } = buildAuthorUpdateQueue({ candidates: sample() });
  assert.deepEqual(drafts.map((draft) => [draft.recipient.name, draft.items.length]), [["Matt Mason", 1], ["PAGES Matam", 4]]);
  assert.deepEqual(skipped.map((row) => [row.requestId, row.reason]), [["r6", "author_recipient_not_verified"]]);
  const pages = drafts[1];
  assert.equal(pages.message.subject, "Poetry Please: 4 updated pieces from Living at Baggage Claim for your review");
  for (const item of pages.items) assert.ok(pages.message.text.includes(item.reviewUrl));
  assert.match(pages.message.text, /^Hi PAGES,/);
  // Problems go through Flag issue, never by replying (Sam, 9 Dec 2026).
  assert.match(pages.message.text, /tap Flag issue on that item/);
  assert.doesNotMatch(pages.message.text, /\breply\b/i);
  // One fix keeps the original single-item wording.
  assert.equal(drafts[0].message.subject, "Poetry Please: an updated graphic for your review");
});

test("already-announced repairs never come back, including ones sent by the old per-repair notice", () => {
  const rows = sample();
  rows[1].request.authorUpdateEmailId = "earlier";
  rows[2].request.authorNoticeDeliveries = { k: { testOnly: false, status: "uncertain" } };
  rows[3].request.authorNoticeDeliveries = { k: { testOnly: true, status: "sent" } };
  const { drafts } = buildAuthorUpdateQueue({ candidates: rows });
  assert.deepEqual(drafts[1].items.map((item) => item.requestId), ["r4", "r5"]);
  assert.equal(repairAlreadyAnnounced({ authorNoticeStatus: "sent" }), true);
  assert.equal(repairAlreadyAnnounced({}), false);
});

test("approval holds only for the exact text; holding or adding an item clears it", () => {
  const first = buildAuthorUpdateQueue({ candidates: sample() }).drafts[1];
  const approved = { pages: { approval: { draftHash: first.draftHash, approvedBy: "sam@buttonpoetry.com" } } };
  assert.ok(buildAuthorUpdateQueue({ candidates: sample(), states: approved }).drafts[1].approval);
  const held = { pages: { ...approved.pages, heldRequestIds: ["r5"] } };
  const heldDraft = buildAuthorUpdateQueue({ candidates: sample(), states: held }).drafts[1];
  assert.equal(heldDraft.items.length, 3);
  assert.equal(heldDraft.heldItems.length, 1);
  assert.equal(heldDraft.approval, null);
  assert.equal(heldDraft.staleApproval, true);
  const more = [...sample(), candidate("r7", "PAGES Matam", "Another", "Living at Baggage Claim")];
  assert.equal(buildAuthorUpdateQueue({ candidates: more, states: approved }).drafts[1].approval, null);
});

test("a real send needs both switches, no pause, the same text and an approval", () => {
  const draft = buildAuthorUpdateQueue({ candidates: sample(),
    states: { matt: { approval: { draftHash: "x" } } } }).drafts[0];
  const on = { authorUpdates: true, broader: true };
  const approvedDraft = { ...draft, approval: { approvedBy: "sam@buttonpoetry.com" } };
  assert.equal(authorUpdateSendBlocker({ draft: approvedDraft, requestedHash: draft.draftHash, switches: { authorUpdates: false, broader: true } }), "author_update_sends_switched_off");
  assert.equal(authorUpdateSendBlocker({ draft: approvedDraft, requestedHash: draft.draftHash, switches: { authorUpdates: true, broader: false } }), "author_update_sends_switched_off");
  assert.equal(authorUpdateSendBlocker({ draft: approvedDraft, requestedHash: draft.draftHash, switches: on, paused: true }), "author_updates_paused");
  assert.equal(authorUpdateSendBlocker({ draft: approvedDraft, requestedHash: "old", switches: on }), "draft_changed_preview_again");
  assert.equal(authorUpdateSendBlocker({ draft, requestedHash: draft.draftHash, switches: on }), "author_update_not_approved");
  assert.equal(authorUpdateSendBlocker({ draft: approvedDraft, requestedHash: draft.draftHash, switches: on, inFlight: true }), "author_update_send_in_flight");
  assert.equal(authorUpdateSendBlocker({ draft: approvedDraft, requestedHash: draft.draftHash, switches: on }), "");
  assert.notEqual(authorUpdateDeliveryId(draft, true), authorUpdateDeliveryId(draft, false));
});

test("ships switched off, only Sam approves, and tests name the intended author", () => {
  assert.equal(AUTHOR_UPDATE_SENDS_ENABLED, false);
  assert.equal(canApproveAuthorUpdates("Sam@ButtonPoetry.com"), true);
  assert.equal(canApproveAuthorUpdates("staff@buttonpoetry.com"), false);
  const draft = buildAuthorUpdateQueue({ candidates: sample() }).drafts[1];
  const message = authorUpdateTestMessage(draft, "sam@buttonpoetry.com");
  assert.match(message.subject, /^\[TEST\] /);
  assert.match(message.text, /Intended for: PAGES Matam <pages@example.com>, 4 fixes/);
});

test("mixed books are grouped under each book", () => {
  const message = buildAuthorUpdateMessage({ name: "Ann", items: [
    { title: "One", book: "First", reviewUrl: "https://poetryplease.org/app?item=a" },
    { title: "Two", book: "Second", reviewUrl: "https://poetryplease.org/app?item=b", hadEarlierVote: true },
  ] });
  assert.equal(message.subject, "Poetry Please: 2 updated pieces for your review");
  assert.match(message.text, /From First:\n- “One”/);
  assert.match(message.text, /From Second:\n- “Two”/);
  assert.match(message.text, /earlier vote stays in the history/);
  assert.throws(() => buildAuthorUpdateMessage({ name: "Ann", items: [{ title: "x", reviewUrl: "https://evil.example/" }] }), /invalid_repair_review_url/);
});

test("the old per-repair route no longer sends to authors; the bundled route checks approval inside its transaction", () => {
  const source = readFileSync(new URL("./index.js", import.meta.url), "utf8");
  const oldRoute = source.slice(source.indexOf('"/admin/contentRepairRequests/:requestId/authorNotice/send"'), source.indexOf("// ---- Author updates"));
  assert.match(oldRoute, /if \(!testOnly\) return res\.status\(409\)\.json\(\{ error: "repair_notices_moved_to_author_updates" \}\)/);
  const sendRoute = source.slice(source.indexOf('"/admin/authorUpdates/:userId/send"'), source.indexOf('"/internal/userCoverage"'));
  assert.match(sendRoute, /authorUpdateSendBlocker/);
  assert.match(sendRoute, /current\.approval\?\.draftHash !== draft\.draftHash/);
  assert.match(sendRoute, /author_updates_paused/);
});
