import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import * as series from "./contest-invite-series.js";
import * as pastSubmitters from "./contest-past-submitters.js";
import * as promos from "./contest-promos.js";

// Runs the scheduled contest email routes against an in-memory database; nothing is sent.
const source = readFileSync(new URL("./index.js", import.meta.url), "utf8");

test("legacy bulk dispatcher cannot read its audience, retrieve a key or send Mandrill mail", async () => {
  const marker = 'export const contestscheduledemailsdispatch = onSchedule({';
  const start = source.indexOf(marker);
  const end = source.indexOf("\nexport const ", start + marker.length);
  assert.ok(start >= 0 && end > start);
  let dispatch;
  const events = [];
  const forbidden = () => { throw new Error("bulk delivery side effect"); };
  vm.runInNewContext(source.slice(start, end).replace("export const ", "const "), {
    onSchedule: (_options, callback) => { dispatch = callback; },
    MANDRILL_AUTHOR_INVITE_API_KEY_SECRET: { value: forbidden },
    db: { collection: forbidden, runTransaction: forbidden },
    sendAuthorInviteWithMandrill: forbidden,
    console: { info: (event) => events.push(event) },
  });
  await dispatch();
  assert.deepEqual(events, ["contest_bulk_notifications_disabled"]);
});
const routesSource = source.slice(source.indexOf("async function contestNotificationAudience("),
  source.indexOf('app.get(getBoth("/admin/contestOutcomeEmailPreview")'));
const programId = "button-poetry-s-january-2027-short-form-contest-0000abcd";
const plain = (value) => JSON.parse(JSON.stringify(value));

function harness(now) {
  const rows = new Map();
  const routes = new Map();
  const sent = [];
  let serial = 0;
  const put = (collection, id, data) => rows.set(`${collection}/${id}`, plain(data));
  const ref = (collection, id) => ({
    id,
    async get() { return snap(collection, id); },
    async set(data, options = {}) { put(collection, id, options.merge ? { ...rows.get(`${collection}/${id}`), ...data } : data); },
  });
  const snap = (collection, id) => ({ id, exists: rows.has(`${collection}/${id}`), data: () => rows.get(`${collection}/${id}`), ref: ref(collection, id) });
  const query = (collection, filters = []) => ({
    doc: (id = `auto-${++serial}`) => ref(collection, id),
    where: (field, op, value) => query(collection, [...filters, [field, op, value]]),
    async get() {
      return { docs: [...rows].filter(([key, value]) => key.startsWith(collection + "/") &&
        filters.every(([f, op, v]) => op === "in" ? v.includes(value[f]) : value[f] === v))
        .map(([key]) => snap(collection, key.slice(collection.length + 1))) };
    },
  });
  put("submissionPrograms", programId, { name: "Button Poetry's January 2027 Short Form Contest", acceptingSubmissions: true,
    shortFormRules: true, opensAt: "2027-01-08T06:00:00Z", closesAt: "2027-01-13T05:59:00Z" });
  put("submissionEntrants", "a", { submissionProgramId: "old", email: "a@example.com", firstName: "Ann" });
  put("submissionEntrants", "b", { submissionProgramId: "old", email: "b@example.com", firstName: "Bo" });
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
  const context = vm.createContext({
    createHash, db: { collection: query }, Date: FakeDate,
    app: { get: (route, fn) => routes.set("GET " + route, fn), post: (route, fn) => routes.set("POST " + route, fn) },
    getBoth: (v) => v,
    requireRole: async (req, res, allowed) => {
      if (!allowed.includes(req.role)) { res.status(403).json({ error: "forbidden" }); return null; }
      return { decoded: { uid: "admin-test", email: "sam@buttonpoetry.com", email_verified: true } };
    },
    normalizeText: (v) => String(v ?? "").trim(),
    normalizeTimestamp: (v) => (v ? new RealDate(v) : null),
    escapeHtml: (v) => String(v),
    COLLECTIONS: { submissionPrograms: "submissionPrograms", submissionEntrants: "submissionEntrants", systemState: "systemState" },
    FieldValue: { serverTimestamp: () => "timestamp" },
    MANDRILL_AUTHOR_INVITE_API_KEY_SECRET: { value: () => "fake" },
    contestMailIdentity: () => ({ fromEmail: "no-reply@buttonpoetry.com" }),
    sendAuthorInviteWithMandrill: async (args) => { sent.push(plain(args)); return { messageId: "m" }; },
    ...series,
    ...pastSubmitters,
    ...promos,
  });
  vm.runInContext(routesSource + "\nthis.syncContestInviteSeries = syncContestInviteSeries;", context);
  return { rows, sent, context, put,
    schedules: () => [...rows].filter(([k]) => k.startsWith("contestScheduledEmails/")).map(([k, v]) => ({ id: k.split("/")[1], ...v })),
    async call(method, route, body = {}, role = "admin", params = {}) {
      let code = 200; let data;
      const res = { status(v) { code = v; return this; }, json(v) { data = plain(v); return this; } };
      await routes.get(`${method} /admin/${route}`)({ body, query: body, role, params }, res);
      return { code, data };
    },
  };
}

test("saving a future contest schedules three emails that render with its dates", async () => {
  const h = harness(Date.parse("2027-01-01T00:00:00Z"));
  const result = await h.context.syncContestInviteSeries(programId);
  assert.deepEqual(plain(result), { created: 3, moved: 0, canceled: 0 });
  const rows = h.schedules();
  assert.deepEqual(rows.map((r) => [r.seriesStep, r.status, r.recipientCount]),
    [["open", "scheduled", 2], ["midpoint", "scheduled", 2], ["lastDay", "scheduled", 2]]);
  const list = await h.call("GET", "contestScheduledEmails", { programId });
  const last = list.data.schedules.find((r) => r.seriesStep === "lastDay");
  assert.equal(last.seriesLabel, "Last-day reminder");
  assert.match(last.previewBody, /Our January Short Form Contest closes tonight at 11:59 p\.m\. Central\./);
  assert.equal(h.sent.length, 0);
  assert.deepEqual(plain(await h.context.syncContestInviteSeries(programId)), { created: 0, moved: 0, canceled: 0 });
});

test("an extension moves unsent emails; cancel and restart the whole series", async () => {
  const h = harness(Date.parse("2027-01-01T00:00:00Z"));
  await h.context.syncContestInviteSeries(programId);
  h.put("submissionPrograms", programId, { ...h.rows.get("submissionPrograms/" + programId), closesAt: "2027-01-15T05:59:00Z" });
  assert.equal((await h.context.syncContestInviteSeries(programId)).moved, 2);
  assert.equal(h.schedules().find((r) => r.seriesStep === "lastDay").sendAt, "2027-01-14T16:00:00.000Z");
  const canceled = await h.call("POST", "contestInviteSeries/:programId", { action: "cancel" }, "admin", { programId });
  assert.equal(canceled.data.canceled, 3);
  assert.ok(h.schedules().every((r) => r.status === "canceled"));
  const restarted = await h.call("POST", "contestInviteSeries/:programId", { action: "restart" }, "admin", { programId });
  assert.equal(restarted.data.created, 3);
  assert.equal((await h.call("POST", "contestInviteSeries/:programId", { action: "cancel" }, "team", { programId })).code, 403);
  assert.equal(h.sent.length, 0);
});

test("a test send goes only to the signed-in staff member", async () => {
  const h = harness(Date.parse("2027-01-01T00:00:00Z"));
  await h.context.syncContestInviteSeries(programId);
  const open = h.schedules().find((r) => r.seriesStep === "open");
  const result = await h.call("POST", "contestScheduledEmails/:id", { action: "test" }, "admin", { id: open.id });
  assert.equal(result.data.testSentTo, "sam@buttonpoetry.com");
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].email, "sam@buttonpoetry.com");
  assert.match(h.sent[0].message.subject, /^\[Test\] The January Short Form Contest is here$/);
  assert.match(h.sent[0].message.text, /is open January 8–12\./);
});

test("a manual email can sit beside the series but not within 12 hours of one", async () => {
  const h = harness(Date.parse("2027-01-01T00:00:00Z"));
  await h.context.syncContestInviteSeries(programId);
  const base = { programId, subject: "Hello", body: "Closes {{closesOn}}", expectedRecipientCount: 2 };
  assert.equal((await h.call("POST", "contestScheduledEmails", { ...base, sendAt: "2027-01-08T18:00:00Z" })).code, 409);
  assert.equal((await h.call("POST", "contestScheduledEmails", { ...base, sendAt: "2027-01-11T16:00:00Z" })).code, 200);
  assert.equal((await h.call("POST", "contestScheduledEmails", { ...base, body: "Hi {{name}}", sendAt: "2027-01-03T16:00:00Z" })).code, 400);
  const mid = h.schedules().find((r) => r.seriesStep === "midpoint");
  await h.call("POST", "contestScheduledEmails/:id", { action: "update", subject: mid.subject, body: mid.body,
    sendAt: "2027-01-10T22:00:00Z" }, "admin", { id: mid.id });
  assert.equal(h.schedules().find((r) => r.id === mid.id).sendAtLocked, true);
});

test("emails carry the staff-managed submission links; saving the list changes unsent emails", async () => {
  const h = harness(Date.parse("2027-01-01T00:00:00Z"));
  await h.context.syncContestInviteSeries(programId);
  const open = () => h.call("GET", "contestScheduledEmails", { programId })
    .then((r) => r.data.schedules.find((row) => row.seriesStep === "open"));
  assert.match((await open()).previewBody, /Check out our other submission opportunities: https:\/\/buttonpoetry\.com\/submissions\//);
  assert.match((await open()).previewBody, /2026 Chapbook Contest is open until January 4/);
  const saved = await h.call("POST", "contestPromos", { lines: [{ text: "Only this.", url: "https://buttonpoetry.com/submissions/", places: ["emails"] }] }, "contest_builder");
  assert.equal(saved.code, 200);
  const body = (await open()).previewBody;
  assert.match(body, /Only this: https:\/\/buttonpoetry\.com\/submissions\//);
  assert.doesNotMatch(body, /Chapbook/);
  assert.equal((await h.call("POST", "contestPromos", { lines: [] }, "team")).code, 403);
  const test = await h.call("POST", "contestScheduledEmails/:id", { action: "test" }, "admin", { id: h.schedules().find((r) => r.seriesStep === "open").id });
  assert.equal(test.code, 200);
  assert.match(h.sent[0].message.html, /<a href="https:\/\/buttonpoetry\.com\/submissions\/"[^>]*>Only this\.<\/a>/);
});
