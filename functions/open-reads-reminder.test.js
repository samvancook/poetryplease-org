import test from "node:test";
import assert from "node:assert/strict";
import { OPEN_READS_REMINDER, openLists, buildReaderReminder, buildSummary, readerHash, runOpenReadsReminder } from "./open-reads-reminder.js";

const person = (email, pp, contests = []) => ({ email, pp: pp === null ? null : { open: pp }, contests });
const december = (prelimsOpen, extra = {}) => ({ programId: "dec 26", programName: "December", prelimsOpen, spotOpen: 0, finalsOpen: 0, ...extra });
const on = { ...OPEN_READS_REMINDER, on: true };
const off = { ...OPEN_READS_REMINDER, on: false };

function fakes(people, { staff = people.map((p) => p.email), fail = [], claimed = false } = {}) {
  const log = { sent: [], finished: null, counted: 0 };
  return { log, deps: {
    people: async () => { log.counted++; return people; },
    staff: async () => new Map(staff.map((email) => [email, {}])),
    claim: async () => { if (claimed) return false; claimed = true; return true; },
    send: async (email, message) => { if (fail.includes(email)) throw new Error("down"); log.sent.push({ email, ...message }); return { status: "sent" }; },
    finish: async (result) => { log.finished = result; },
  } };
}

test("shipped settings: on, Mondays 10 AM Central, readers and Sam", () => {
  assert.equal(OPEN_READS_REMINDER.on, true);
  assert.equal(OPEN_READS_REMINDER.skipReaders.length, 1);
  assert.match(OPEN_READS_REMINDER.skipReaders[0], /^[0-9a-f]{64}$/);
  assert.equal(OPEN_READS_REMINDER.schedule, "0 10 * * 1");
  assert.equal(OPEN_READS_REMINDER.timeZone, "America/Chicago");
  assert.equal(OPEN_READS_REMINDER.emailReaders && OPEN_READS_REMINDER.emailSummary, true);
  assert.equal(OPEN_READS_REMINDER.summaryTo, "sam@buttonpoetry.com");
});

test("switched off: counts nothing, claims nothing, emails nobody", async () => {
  const { log, deps } = fakes([person("a@x.com", 5)]);
  assert.deepEqual(await runOpenReadsReminder({ ...deps, claim: () => assert.fail("claimed") }, off), { ran: false, reason: "off" });
  assert.deepEqual(log, { sent: [], finished: null, counted: 0 });
});

test("lists: only open work, most first, each linking to the reader's own list and never the hub", () => {
  const lists = openLists(person("a@x.com", 4, [december(100, { finalsOpen: 2 })]));
  assert.deepEqual(lists, [
    { title: "December, Prelims", open: 100, url: "https://poetryplease.org/contest-review.html?program=dec%2026&view=assigned" },
    { title: "Poetry Please reads", open: 4, url: "https://poetryplease.org/my-reads.html" },
    { title: "December, Finals", open: 2, url: "https://poetryplease.org/contest-review.html?program=dec%2026&view=finalist" },
  ]);
  const message = buildReaderReminder(lists);
  assert.equal(message.subject, "Poetry Please: 106 reads still open");
  assert.ok(!message.text.includes("assignments.html"));
  assert.equal(buildReaderReminder([{ title: "Poetry Please reads", open: 1, url: "u" }]).subject, "Poetry Please: 1 read still open");
});

test("on: one email per reader with open reads, then the summary; people with nothing open get none", async () => {
  const { log, deps } = fakes([person("a@x.com", 5), person("done@x.com", 0, [december(0)]), person("c@x.com", null, [december(7)])]);
  await runOpenReadsReminder(deps, on);
  assert.deepEqual(log.sent.map((m) => m.email), ["a@x.com", "c@x.com", "sam@buttonpoetry.com"]);
  assert.match(log.sent[2].text, /2 people have 12 reads open/);
  assert.ok(!log.sent[2].text.includes("done@x.com"));
  assert.deepEqual(log.finished.readers.map((r) => [r.email, r.open, r.status]), [["a@x.com", 5, "sent"], ["c@x.com", 7, "sent"]]);
});

test("a second run the same day sends nothing", async () => {
  const { log, deps } = fakes([person("a@x.com", 5)]);
  await runOpenReadsReminder(deps, on);
  assert.deepEqual(await runOpenReadsReminder(deps, on), { ran: false, reason: "already_ran" });
  assert.equal(log.sent.length, 2);
});

test("skip list and closed accounts get no email but stay in the summary; one failure doesn't stop the rest", async () => {
  const { log, deps } = fakes([person("gone@x.com", 9), person("skip@x.com", 8), person("bad@x.com", 7), person("ok@x.com", 6)],
    { staff: ["skip@x.com", "bad@x.com", "ok@x.com"], fail: ["bad@x.com"] });
  await runOpenReadsReminder(deps, { ...on, skipReaders: [readerHash("SKIP@x.com")] });
  assert.deepEqual(log.sent.map((m) => m.email), ["ok@x.com", "sam@buttonpoetry.com"]);
  assert.match(log.sent[1].text, /gone@x\.com: 9 \(no reminder, not an active staff account\)/);
  assert.match(log.sent[1].text, /skip@x\.com: 8 \(no reminder, on the skip list\)/);
  assert.match(log.sent[1].text, /bad@x\.com: 7 \(reminder not sent\)/);
});

test("if counting fails, the day is not claimed and nobody is emailed", async () => {
  const { log, deps } = fakes([]);
  await assert.rejects(runOpenReadsReminder({ ...deps, people: async () => { throw new Error("down"); }, claim: () => assert.fail("claimed") }, on));
  assert.equal(log.sent.length, 0);
});

test("summary only: readers get nothing; an empty week says so", async () => {
  const { log, deps } = fakes([person("a@x.com", 5)]);
  await runOpenReadsReminder(deps, { ...on, emailReaders: false });
  assert.deepEqual(log.sent.map((m) => m.email), ["sam@buttonpoetry.com"]);
  assert.match(buildSummary([]).text, /Nobody has open reads/);
});
