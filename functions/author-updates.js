import { createHash } from "node:crypto";
import { buildAuthorUpdateMessage } from "./author-invite-mail.js";

// Author updates: accepted fixes wait in a queue per author and go out as one email per author,
// only after an approver signs off on that exact draft. Nothing here sends on a timer.

// Its own off switch. The site-wide BROADER_EMAIL_SENDS_ENABLED gate in index.js must also be on.
// Turning this on needs Sam's explicit OK.
export const AUTHOR_UPDATE_SENDS_ENABLED = false;

// Only these accounts may approve an author update for sending. Admins can build drafts and send tests to Sam.
export const AUTHOR_UPDATE_APPROVERS = Object.freeze(["sam@buttonpoetry.com"]);

const ATTEMPTED = ["sending", "sent", "uncertain"];
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const lower = (value) => String(value || "").trim().toLowerCase();

export function canApproveAuthorUpdates(email) {
  return AUTHOR_UPDATE_APPROVERS.includes(lower(email));
}

// A repair already announced, by this queue or by the older one-per-repair notice, never comes back.
export function repairAlreadyAnnounced(request) {
  if (request?.authorUpdateEmailId) return true;
  if (request?.authorNoticeStatus === "sent") return true;
  return Object.values(request?.authorNoticeDeliveries || {})
    .some((delivery) => delivery && !delivery.testOnly && ATTEMPTED.includes(delivery.status));
}

// candidates: [{ requestId, request, plan?, error? }] where plan comes from buildAuthorRepairNoticePlan.
// states: { [recipientUserId]: { heldRequestIds?: string[], approval?: {...}, lastTest?: {...} } }
export function buildAuthorUpdateQueue({ candidates, states = {} }) {
  const byAuthor = new Map();
  const skipped = [];
  for (const { requestId, request, plan, error } of candidates) {
    if (repairAlreadyAnnounced(request)) continue;
    const label = { requestId, title: request?.acceptedCorrectedTitle || request?.title || request?.imageId || "",
      author: request?.author || "", book: request?.book || "" };
    if (error || !plan) { skipped.push({ ...label, reason: error || "plan_missing" }); continue; }
    const key = plan.recipient.userId;
    if (!byAuthor.has(key)) byAuthor.set(key, { recipient: plan.recipient, plans: [] });
    byAuthor.get(key).plans.push({ requestId, plan });
  }
  const drafts = [...byAuthor.values()].map(({ recipient, plans }) =>
    buildAuthorUpdateDraft({ recipient, plans, state: states[recipient.userId] || {} }))
    .sort((a, b) => a.recipient.name.localeCompare(b.recipient.name));
  return { drafts, skipped };
}

export function buildAuthorUpdateDraft({ recipient, plans, state = {} }) {
  const held = new Set(state.heldRequestIds || []);
  const toItem = ({ requestId, plan }) => ({
    requestId, imageId: plan.imageId, revision: plan.revision, reviewUrl: plan.reviewUrl,
    title: plan.item?.title || "", book: plan.item?.book || "", hadEarlierVote: Boolean(plan.item?.hadEarlierVote),
  });
  const sorted = [...plans].sort((a, b) => a.requestId.localeCompare(b.requestId));
  const items = sorted.filter(({ requestId }) => !held.has(requestId)).map(toItem);
  const heldItems = sorted.filter(({ requestId }) => held.has(requestId)).map(toItem);
  const firstName = String(recipient.name || "").split(/\s+/)[0] || "";
  const message = items.length ? buildAuthorUpdateMessage({ name: firstName, items }) : null;
  const draftHash = message ? hash([recipient.userId, recipient.email, items.map((item) => item.revision), message]) : "";
  const approval = state.approval?.draftHash && state.approval.draftHash === draftHash ? state.approval : null;
  return { recipient, items, heldItems, message, draftHash, approval,
    staleApproval: Boolean(state.approval?.draftHash && !approval), lastTest: state.lastTest || null };
}

// A real send needs both switches on, no pause, an approval of this exact text, and no send already in flight.
export function authorUpdateSendBlocker({ draft, requestedHash, switches, paused, inFlight }) {
  if (!switches.authorUpdates || !switches.broader) return "author_update_sends_switched_off";
  if (paused) return "author_updates_paused";
  if (!draft?.message) return "author_update_has_no_items";
  if (requestedHash !== draft.draftHash) return "draft_changed_preview_again";
  if (!draft.approval) return "author_update_not_approved";
  if (inFlight) return "author_update_send_in_flight";
  return "";
}

export function authorUpdateDeliveryId(draft, testOnly) {
  return hash([draft.draftHash, testOnly ? "test" : draft.recipient.email]).slice(0, 32);
}

export function authorUpdateTestMessage(draft, testEmail) {
  return {
    subject: `[TEST] ${draft.message.subject}`,
    text: `Test of an author update, sent only to ${testEmail}. Intended for: ${draft.recipient.name} <${draft.recipient.email}>, ${draft.items.length} fix${draft.items.length === 1 ? "" : "es"}.\n\n${draft.message.text}`,
  };
}
