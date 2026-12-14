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
import { contestNoticeVariables, renderContestNotice, unknownNoticeVariables, MIN_GAP_BETWEEN_NOTICES_MS } from "./contest-invite-series.js";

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
  return { ...plan, subject, body, sendAt: new Date(when).toISOString() };
}

// Same rules as contestNotificationAudience in index.js.
export function buildAudience(programId, entrants, optOutEmails) {
  const norm = (v) => String(v || "").trim().replace(/\s+/g, " ").toLowerCase();
  const optedOut = new Set(optOutEmails.map(norm));
  const alreadyEntered = new Set(entrants.filter((r) => r.submissionProgramId === programId).map((r) => norm(r.email)));
  const byEmail = new Map();
  for (const row of entrants) {
    if (row.submissionProgramId === programId) continue;
    const email = norm(row.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) continue;
    if (!byEmail.has(email)) byEmail.set(email, { email, firstName: String(row.firstName || "").trim().slice(0, 80) || "there" });
  }
  const recipients = [...byEmail.values()].filter((r) => !optedOut.has(r.email) && !alreadyEntered.has(r.email));
  return { recipients, priorSubmitterCount: byEmail.size,
    optedOutCount: [...byEmail.keys()].filter((e) => optedOut.has(e)).length,
    alreadyEnteredCount: [...byEmail.keys()].filter((e) => alreadyEntered.has(e)).length };
}

export function renderNotice(plan, program, firstName) {
  const vars = { ...contestNoticeVariables(program, plan.programId, "notice"), firstName: firstName || "there", titles: "" };
  return { subject: renderContestNotice(plan.subject, vars), body: renderContestNotice(plan.body, vars) + FOOTER };
}

function escapeHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Copy of renderContestNotificationHtml in index.js, so the test looks like the real send
// (contest-scheduled-email.test.js checks the two stay the same).
export function renderContestNotificationHtml(body) {
  const lines = body.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const content = lines.map((line) => {
    if (/^https:\/\/poetryplease\.org\/contest-submit\.html\?/.test(line)) {
      const url = escapeHtml(line);
      return '<p style="margin:24px 0"><a href="' + url +
        '" style="display:inline-block;background:#28666b;color:#fff;text-decoration:none;padding:14px 22px;border-radius:8px;font-weight:700">Submit your poem</a></p>';
    }
    return '<p style="margin:0 0 16px;line-height:1.65">' + escapeHtml(line) + '</p>';
  }).join("");
  return '<!doctype html><html><body style="margin:0;background:#f8f5ee;color:#211e1a;font-family:Arial,sans-serif">' +
    '<div style="max-width:580px;margin:0 auto;padding:36px 24px">' +
    '<div style="font-family:Georgia,serif;font-size:28px;margin-bottom:24px">Poetry, Please</div>' +
    '<div style="background:#fff;border:1px solid #e6ded1;border-radius:12px;padding:28px">' + content +
    '</div><p style="color:#666;font-size:13px;line-height:1.5;margin-top:22px">Manage contest notifications: ' +
    '<a href="https://poetryplease.org/my-submissions.html" style="color:#28666b">Your account</a></p></div></body></html>';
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

  const [entrantSnap, optSnap, scheduleSnap, existing] = await Promise.all([
    fs.collection("submissionEntrants").get(),
    fs.collection("contestNotificationPreferences").where("notifyNextContest", "==", false).get(),
    fs.collection("contestScheduledEmails").where("programId", "==", plan.programId).get(),
    scheduleRef.get(),
  ]);
  const audience = buildAudience(plan.programId, entrantSnap.docs.map((d) => d.data() || {}),
    optSnap.docs.map((d) => d.data()?.email || ""));
  Object.assign(out, { recipientCount: audience.recipients.length, priorSubmitterCount: audience.priorSubmitterCount,
    optedOutCount: audience.optedOutCount, alreadyEnteredCount: audience.alreadyEnteredCount,
    closesAt: program.closesAt?.toDate?.().toISOString() || null, acceptingSubmissions: program.acceptingSubmissions ?? null });
  const when = Date.parse(plan.sendAt);
  out.nearbyEmails = scheduleSnap.docs.filter((d) => d.id !== plan.tag && ["scheduled", "sending"].includes(d.data()?.status) &&
    Math.abs(Date.parse(d.data()?.sendAt || "") - when) < MIN_GAP_BETWEEN_NOTICES_MS)
    .map((d) => ({ id: d.id, sendAt: d.data().sendAt, status: d.data().status }));
  out.preview = renderNotice(plan, program, "Sam");

  if (test) {
    const apiKey = process.env.MANDRILL_KEY;
    if (!apiKey) throw new Error("mandrill_key_missing");
    const { sendAuthorInviteWithMandrill } = await import("./author-invite-mail.js");
    const identity = program.mailIdentity || DEFAULT_IDENTITY;
    const msg = renderNotice(plan, program, "Sam");
    const delivery = await sendAuthorInviteWithMandrill({ apiKey, email: TEST_RECIPIENT,
      message: { subject: "[TEST] " + msg.subject, text: msg.body, html: renderContestNotificationHtml(msg.body) },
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
  } else if (!audience.recipients.length) {
    out.result = "no_recipients";
  } else {
    out.result = "schedule";
    if (apply) {
      await scheduleRef.create({
        programId: plan.programId, programName: String(program.name || plan.programId),
        subject: plan.subject, body: plan.body, sendAt: plan.sendAt, status: "scheduled",
        recipientCount: audience.recipients.length, priorSubmitterCount: audience.priorSubmitterCount,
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
