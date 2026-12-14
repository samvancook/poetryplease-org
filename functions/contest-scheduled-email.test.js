import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateEmailPlan, buildAudience, renderNotice } from "./contest_scheduled_email.js";
import { renderContestNotificationHtml, contestUnsubscribeUrl } from "./contest-invite-series.js";

const plan = JSON.parse(readFileSync(new URL("../docs/handoffs/contest-email-december-2026-extended.json", import.meta.url), "utf8"));
const NOW = Date.parse("2026-12-14T07:00:00Z");

test("December plan is valid and renders the new deadline", () => {
  const p = validateEmailPlan(plan, NOW);
  const out = renderNotice(p, { name: "Button Poetry's December 2026 Short Form Contest", opensAt: "2026-12-10T06:00:00Z",
    closesAt: "2026-12-17T05:59:00Z", shortFormRules: true }, "Sam");
  assert.equal(out.subject, "Send us your short poem by Wednesday");
  assert.match(out.body, /^Hi Sam,/);
  assert.match(out.body, /extended the deadline to Wednesday, December 16, at 11:59 p\.m\. Central\./);
  assert.match(out.body, /\nhttps:\/\/poetryplease\.org\/contest-submit\.html\?program=button-poetry-s-december-2026-short-form-contest-501e841f&/);
  assert.match(out.body, /Manage contest notifications: https:\/\/poetryplease\.org\/my-submissions\.html$/);
  assert.doesNotMatch(out.body + out.subject, /{{/);
});

test("plan validation rejects bad input", () => {
  assert.throws(() => validateEmailPlan({ ...plan, body: "Hi {{nope}}" }, NOW), /plan_unknown_variables/);
  assert.throws(() => validateEmailPlan({ ...plan, subject: "a\nb" }, NOW), /plan_subject_invalid/);
  assert.throws(() => validateEmailPlan({ ...plan, sendAt: "2027-03-01T00:00:00Z" }, NOW), /plan_send_at_too_far/);
});

test("audience matches the contest tool's rules", () => {
  const P = "dec", rows = [
    { email: "A@x.com", firstName: "Ann", submissionProgramId: "nov" },
    { email: "a@x.com ", firstName: "Dup", submissionProgramId: "fall" },
    { email: "b@x.com", firstName: "", submissionProgramId: "nov" },
    { email: "c@x.com", submissionProgramId: "nov" },
    { email: "c@x.com", submissionProgramId: "dec" },
    { email: "d@x.com", submissionProgramId: "nov" },
    { email: "bad", submissionProgramId: "nov" },
  ];
  const a = buildAudience(P, rows, ["D@x.com"]);
  assert.deepEqual(a.recipients.map((r) => [r.email, r.firstName]), [["a@x.com", "Ann"], ["b@x.com", "there"]]);
  assert.equal(a.priorSubmitterCount, 4);
  assert.equal(a.optedOutCount, 1);
  assert.equal(a.alreadyEnteredCount, 1);
});

test("email HTML: submit button, account link and per-person unsubscribe link", () => {
  const url = contestUnsubscribeUrl("a".repeat(40), "b".repeat(32));
  const html = renderContestNotificationHtml("Hi\nhttps://poetryplease.org/contest-submit.html?program=x\n\nManage contest notifications: https://poetryplease.org/my-submissions.html", url);
  assert.match(html, /Submit your poem/);
  assert.match(html, /Unsubscribe from contest emails/);
  assert.match(html, /api\/contestUnsubscribe\?n=a{40}&amp;t=b{32}/);
  assert.equal((html.match(/Manage contest notifications/g) || []).length, 1);
  assert.doesNotMatch(renderContestNotificationHtml("Hi"), /Unsubscribe/);
});

test("batch fields validate", () => {
  assert.equal(validateEmailPlan({ ...plan, waveKey: "dec-2026", minEntryYear: 2020, maxRecipients: 12000 }, NOW).minEntryYear, 2020);
  assert.throws(() => validateEmailPlan({ ...plan, waveKey: "Bad Key" }, NOW), /plan_wave_key_invalid/);
  assert.throws(() => validateEmailPlan({ ...plan, maxRecipients: 0 }, NOW), /plan_max_invalid/);
});

test("manual batch email adds the staff-managed submission links before the sign-off", () => {
  const p = validateEmailPlan(plan, NOW);
  const promo = [{ text: "Our Chapbook Contest is open too.", url: "https://buttonpoetry.com/chapbook/", places: ["emails"] }];
  const out = renderNotice(p, { name: "Button Poetry's December 2026 Short Form Contest", opensAt: "2026-12-10T06:00:00Z",
    closesAt: "2026-12-17T05:59:00Z", shortFormRules: true }, "Sam", promo);
  assert.match(out.body, /We'd love to read what you make\.\n\nOur Chapbook Contest is open too: https:\/\/buttonpoetry\.com\/chapbook\/\n\nThank you,\nButton Poetry\n\nManage contest notifications/);
  assert.doesNotMatch(renderNotice(p, { name: "X", closesAt: "2026-12-17T05:59:00Z" }, "Sam").body, /Chapbook/);
});
