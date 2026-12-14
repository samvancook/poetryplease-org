// Schedule one contest notification email (the same kind Contest Review > "Scheduled contest
// notifications" makes), from a reviewed plan Sam asked for.
// First use (2026-12-14): Sam asked to email past entrants that the December 2026 Short Form
// contest deadline moved to Wed Dec 16, 11:59 PM CT (thread "Invite past contest submitters").
//
//   node contest_scheduled_email.js PLAN                  dry run (read-only): audience count + rendered preview
//   node contest_scheduled_email.js PLAN --test           sends ONE copy, only to Sam, via Mandrill (MANDRILL_KEY env)
//   node contest_scheduled_email.js PLAN --apply          writes the contestScheduledEmails record (status "scheduled")
//   node contest_scheduled_email.js PLAN --undo --apply   cancels it, if it has not started sending
//
// The audience is the tool's own (contestNotificationAudience in index.js): earlier contests'
// entrants, minus contest-notification opt-outs, minus anyone already entered in this contest.
// The every-minute dispatcher (contestscheduledemailsdispatch) does the sending at sendAt.
// No email address is printed.
import { readFileSync } from "node:fs";
import { buildContestNotificationAudience, PAST_SUBMITTERS_COLLECTION, selectScheduleBatch } from "./contest-past-submitters.js";
import { CONTEST_PROMO_DOC, activeContestPromoLines, appendContestPromos, contestPromoLines } from "./contest-promos.js";
import { contestNoticeVariables, renderContestNotice, unknownNoticeVariables, MIN_GAP_BETWEEN_NOTICES_MS, renderContestNotificationHtml } from "./contest-invite-series.js";

export const TEST_RECIPIENT = "sam@buttonpoetry.com";
const DEFAULT_IDENTITY = { fromEmail: "no-reply@buttonpoetry.com", fromName: "Button Poetry Contests", replyTo: "support@buttonpoetry.com" };
const FOOTER = "\n\nManage contest notifications: https://poetryplease.org/my-submissions.html";

export function validateEmailPlan(plan, now = Date.now()) {
  if (!plan || !/^[a-z0-9-]+$/.test(plan.tag || "")) throw new Error("plan_tag_invalid");
  if (!/^[a-z0-9-]+$/.test(plan.programId || "")) throw new Error("plan_program_invalid");
  const subject = String(plan.subject || "").trim();
  const body = String(plan.body || "").trim();
  if (!subject || subject.length > 200 || /[\r\n]/.test(subject)) throw new Error("plan_subject_invalid");
  if (!body || body.length > 12000) throw new Error("plan_body_invalid");
  if (unknownNoticeVariables(subject + "\n" + body).length) throw new Error("plan_unknown_variables");
  const when = Date.parse(plan.sendAt || "");
  if (!Number.isFinite(when)) throw new Error("plan_send_at_invalid");
  if (when > now + 31 * 86400000) throw new Error("plan_send_at_too_far");
  const batch = {};
  if (plan.waveKey != null) { if (!/^[a-z0-9-]+$/.test(plan.waveKey)) throw new Error("plan_wave_key_invalid"); batch.waveKey = plan.waveKey; }
  if (plan.minEntryYear != null) { if (!(plan.minEntryYear >= 2000 && plan.minEntryYear <= 2100)) throw new Error("plan_min_year_invalid"); batch.minEntryYear = plan.minEntryYear; }
  if (plan.maxRecipients != null) { if (!(Number.isInteger(plan.maxRecipients) && plan.maxRecipients > 0)) throw new Error("plan_max_invalid"); batch.maxRecipients = plan.maxRecipients; }
  return { ...plan, ...batch, subject, body, sendAt: new Date(when).toISOString() };
}

// Same rules as contestNotificationAudience in index.js (shared builder).
export function buildAudience(programId, entrants, optOutEmails, pastSubmitters = []) {
  return buildContestNotificationAudience(programId, entrants, optOutEmails, pastSubmitters);
}

// promoLines: the staff-managed "Links to our other submissions" (Contest Builder, systemState/contestPromos),
// which the dispatcher adds before the sign-off; the preview and test add them the same way.
export function renderNotice(plan, program, firstName, promoLines = []) {
  const vars = { ...contestNoticeVariables(program, plan.programId, "notice"), firstName: firstName || "there", titles: "" };
  return { subject: renderContestNotice(plan.subject, vars),
    body: appendContestPromos(renderContestNotice(plan.body, vars), promoLines) + FOOTER };
}

async function run() {
  const argv = process.argv.slice(2);
  const file = argv.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("usage: node contest_scheduled_email.js PLAN [--test] [--apply] [--undo]");
  const plan = validateEmailPlan(JSON.parse(readFileSync(new URL(file, `file://${process.cwd()}/`), "utf8")));
  const apply = argv.includes("--apply"), undo = argv.includes("--undo"), test = argv.includes("--test");
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp();
  const fs = getFirestore(undefined, "poetrypleasedatabase");
  const programSnap = await fs.collection("submissionPrograms").doc(plan.programId).get();
  if (!programSnap.exists) throw new Error("program_missing");
  const program = programSnap.data() || {};
  const scheduleRef = fs.collection("contestScheduledEmails").doc(plan.tag);
  const out = { mode: test ? "test" : (apply ? "apply" : "dry-run"), operation: undo ? "undo" : "schedule",
    programId: plan.programId, sendAt: plan.sendAt };

  if (undo) {
    const snap = await scheduleRef.get();
    out.current = snap.exists ? snap.data().status : null;
    if (snap.exists && snap.data().status === "scheduled") {
      out.result = "cancel";
      if (apply) await scheduleRef.set({ status: "canceled", cancelReason: "maintenance_undo",
        updatedBy: `maintenance:${plan.tag}:undo`, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    } else out.result = "nothing_to_cancel";
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  const [entrantSnap, optSnap, scheduleSnap, existing, pastSnap] = await Promise.all([
    fs.collection("submissionEntrants").get(),
    fs.collection("contestNotificationPreferences").where("notifyNextContest", "==", false).get(),
    fs.collection("contestScheduledEmails").where("programId", "==", plan.programId).get(),
    scheduleRef.get(),
    fs.collection(PAST_SUBMITTERS_COLLECTION).get(),
  ]);
  const audience = buildAudience(plan.programId, entrantSnap.docs.map((d) => d.data() || {}),
    optSnap.docs.map((d) => d.data()?.email || ""), pastSnap.docs.map((d) => d.data() || {}));
  Object.assign(out, { recipientCount: audience.recipients.length, priorSubmitterCount: audience.priorSubmitterCount,
    optedOutCount: audience.optedOutCount, alreadyEnteredCount: audience.alreadyEnteredCount,
    pastSubmitterCount: audience.pastSubmitterCount, closesAt: program.closesAt?.toDate?.().toISOString() || null, acceptingSubmissions: program.acceptingSubmissions ?? null });
  const waveSnap = plan.waveKey ? await fs.collection("contestNotificationNotices").where("waveKey", "==", plan.waveKey).get() : { docs: [] };
  const inEarlierBatch = new Set(waveSnap.docs.filter((d) => d.data()?.scheduleId !== plan.tag).map((d) => d.data()?.email));
  const batch = selectScheduleBatch(audience.recipients, plan, inEarlierBatch);
  out.batch = { waveKey: plan.waveKey || null, minEntryYear: plan.minEntryYear || null, maxRecipients: plan.maxRecipients || null,
    earlierBatches: inEarlierBatch.size, recipients: batch.length,
    byEntryYear: batch.reduce((acc, r) => ({ ...acc, [r.entryYear || "unknown"]: (acc[r.entryYear || "unknown"] || 0) + 1 }), {}) };
  const when = Date.parse(plan.sendAt);
  out.nearbyEmails = scheduleSnap.docs.filter((d) => d.id !== plan.tag && ["scheduled", "sending"].includes(d.data()?.status) &&
    Math.abs(Date.parse(d.data()?.sendAt || "") - when) < MIN_GAP_BETWEEN_NOTICES_MS)
    .map((d) => ({ id: d.id, sendAt: d.data().sendAt, status: d.data().status }));
  const promoSnap = await fs.collection("systemState").doc(CONTEST_PROMO_DOC).get();
  const promoLines = activeContestPromoLines(contestPromoLines(promoSnap.exists ? promoSnap.data() : null), "emails");
  out.promoLines = promoLines.map((row) => row.text);
  out.preview = renderNotice(plan, program, "Sam", promoLines);

  if (test) {
    const apiKey = process.env.MANDRILL_KEY;
    if (!apiKey) throw new Error("mandrill_key_missing");
    const { sendAuthorInviteWithMandrill } = await import("./author-invite-mail.js");
    const identity = program.mailIdentity || DEFAULT_IDENTITY;
    const msg = renderNotice(plan, program, "Sam", promoLines);
    const delivery = await sendAuthorInviteWithMandrill({ apiKey, email: TEST_RECIPIENT,
      message: { subject: "[TEST] " + msg.subject, text: msg.body + "\nUnsubscribe from contest emails: (link for each person)",
        html: renderContestNotificationHtml(msg.body, "https://poetryplease.org/my-submissions.html", promoLines) },
      tag: "poetry-please-contest-notification-test", trackClicks: false, ...identity });
    out.result = "test_sent_to_sam";
    out.delivery = delivery.status;
  } else if (existing.exists) {
    out.result = "already_scheduled";
    out.current = { status: existing.data().status, sendAt: existing.data().sendAt };
  } else if (out.nearbyEmails.length) {
    out.result = "another_email_within_12_hours";
  } else if (when < Date.now() + 60 * 1000) {
    out.result = "send_time_passed";
  } else if (!batch.length) {
    out.result = "no_recipients";
  } else {
    out.result = "schedule";
    if (apply) {
      await scheduleRef.create({
        programId: plan.programId, programName: String(program.name || plan.programId),
        subject: plan.subject, body: plan.body, sendAt: plan.sendAt, status: "scheduled",
        recipientCount: batch.length, priorSubmitterCount: audience.priorSubmitterCount,
        ...(plan.waveKey ? { waveKey: plan.waveKey } : {}), ...(plan.minEntryYear ? { minEntryYear: plan.minEntryYear } : {}),
        ...(plan.maxRecipients ? { maxRecipients: plan.maxRecipients } : {}),
        optedOutCount: audience.optedOutCount, createdBy: `maintenance:${plan.tag}`,
        createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), sentCount: 0, uncertainCount: 0,
      });
      const back = (await scheduleRef.get()).data() || {};
      out.readback = { status: back.status, sendAt: back.sendAt, recipientCount: back.recipientCount };
    }
  }
  console.log(JSON.stringify(out, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) run().catch((err) => { console.error(err); process.exit(1); });
