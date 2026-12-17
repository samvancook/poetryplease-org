import test from "node:test";
import assert from "node:assert/strict";
import { comingUpRows, currentContestPrograms, contestWorkFor, myAssignmentRows, contestReaderNotes, overviewPeople, contestReviewUrl } from "./assignment-hub.js";
import { habitsFromReads, minimumTextSeconds, habitNote } from "./reader-habits.js";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.parse("2026-12-15T18:00:00Z");

test("current contests: open, or closed within 45 days", () => {
  const programs = [{ id: "dec", closesAt: "2026-12-17T05:59:00Z" }, { id: "nov", closesAt: "2026-11-10T06:00:00Z" },
    { id: "fall", closesAt: "2026-10-06T04:59:00Z" }, { id: "none" }];
  assert.deepEqual(currentContestPrograms(programs, now).map((p) => p.id), ["dec", "nov", "none"]);
});

test("contest work: done, covered, open and gone per stage", () => {
  const submissionsById = new Map([
    ["a", { archived: false, reviewCount: 1, target: 3 }],
    ["b", { archived: false, reviewCount: 3, target: 3 }],
    ["c", { archived: true, reviewCount: 0, target: 3 }],
    ["d", { archived: false, reviewCount: 2, target: 3 }],
    ["f", { archived: false, reviewCount: 3, target: 3 }],
  ]);
  const work = contestWorkFor({ prelimIds: ["a", "b", "c", "d", "a"], spotIds: ["b", "f"],
    finals: [{ submissionId: "a", decision: "" }, { submissionId: "f", decision: "champion" }] },
  { submissionsById, respondedIds: new Set(["d", "b"]) });
  assert.deepEqual(work.prelims, { assigned: 4, done: 2, open: 1, covered: 0, gone: 1 });
  assert.deepEqual(work.spotChecks, { assigned: 2, done: 1, open: 1, covered: 0, gone: 0 });
  assert.deepEqual(work.finals, { assigned: 2, done: 1, open: 1, covered: 0, gone: 0 });
});

test("my rows: open work first, each linking to the tool's own screen", () => {
  const zero = { assigned: 0, done: 0, open: 0, covered: 0, gone: 0 };
  const rows = myAssignmentRows({
    pp: { assigned: 10, done: 10, open: 0, covered: 0, labels: ["Short excerpts: 1–6 words"] },
    contests: [{ programId: "dec", programName: "December", work: { prelims: { ...zero, assigned: 20, open: 12, done: 8 }, spotChecks: zero, finals: zero } }],
  });
  assert.deepEqual(rows.map((r) => [r.tool, r.open, r.link]), [
    ["contest-prelims", 12, contestReviewUrl("dec", "assigned")],
    ["pp-reads", 0, "/my-reads.html"],
  ]);
  assert.equal(rows[0].title, "December: Prelims");
  assert.deepEqual(myAssignmentRows({ pp: null, contests: [] }), []);
});

test("contest reader notes: Yes rate, generous or tough, too fast", () => {
  const long = Array(90).fill("word").join(" "); // 90 words: 6 seconds at 900 wpm
  const textById = new Map([...Array(30).keys()].map((i) => [`s${i}`, long]));
  const decisions = [];
  for (let i = 0; i < 25; i++) decisions.push({ reviewerEmail: "fast@x.com", decision: "yes", submissionId: `s${i}`, reviewedAtMs: now + i * 1000 });
  for (let i = 0; i < 25; i++) decisions.push({ reviewerEmail: "slow@x.com", decision: i % 5 ? "no" : "maybe", submissionId: `s${i}`, reviewedAtMs: now + i * 30000 });
  const { notes, team } = contestReaderNotes(decisions, textById);
  assert.equal(notes.get("fast@x.com").leaning, "generous");
  assert.equal(notes.get("fast@x.com").tooFastShare, 100);
  assert.equal(notes.get("slow@x.com").leaning, "tough");
  assert.equal(notes.get("slow@x.com").tooFastShare, 0);
  assert.equal(notes.get("slow@x.com").usualVote, 0.1);
  assert.equal(team, 0.55);
});

test("habits core: untimed reads are skipped; few reads give no verdict", () => {
  const h = habitsFromReads([{ reader: "a", id: "x", value: 1, time: 0 }, { reader: "a", id: "y", value: 0, time: 5 }], { minimumSeconds: () => 2 });
  assert.deepEqual(h.get("a"), { votes: 2, average: 0.5, timed: 0, tooFast: 0 });
  assert.deepEqual(habitNote(h.get("a"), 0.5), { reads: 2 });
  assert.equal(minimumTextSeconds("short poem"), 2);
});

test("overview: one row per person across tools, most open first", () => {
  const work = (open) => ({ prelims: { assigned: open + 1, done: 1, open, covered: 0, gone: 0 },
    spotChecks: { assigned: 0, done: 0, open: 0, covered: 0, gone: 0 }, finals: { assigned: 0, done: 0, open: 0, covered: 0, gone: 0 } });
  const people = overviewPeople({
    ppReaders: [{ email: "a@x.com", open: 3, done: 2, covered: 1, labels: ["Top books"] }],
    ppNotes: new Map([["c@x.com", { reads: 40, usualVote: 1.1, leaning: "middle", tooFastShare: 5 }]]),
    contests: [{ programId: "dec", programName: "December", workByEmail: new Map([["a@x.com", work(2)], ["b@x.com", work(9)]]),
      notes: new Map([["b@x.com", { reads: 30, usualVote: 0.4 }]]) }],
  });
  assert.deepEqual(people.map((p) => [p.email, p.open]), [["b@x.com", 9], ["a@x.com", 5], ["c@x.com", 0]]);
  assert.equal(people[0].notes.contests.dec.usualVote, 0.4);
  assert.equal(people[2].notes.pp.usualVote, 1.1);
});

test("coming up: dated shares first, then ones that wait for open reads", () => {
  const rows = comingUpRows([{ start: "afterOpen", label: "Top books", count: 20 }, { start: "at", startAtMs: 5, label: "Short excerpts", count: 30 }]);
  assert.deepEqual(rows.map((r) => [r.label, r.start]), [["Short excerpts", "at"], ["Top books", "afterOpen"]]);
  const people = overviewPeople({ plans: [{ email: "Z@x.com", count: 20 }] });
  assert.deepEqual(people.map((p) => [p.email, p.comingUp]), [["z@x.com", 20]]);
});

test("team view and reader notes: admins, Contest Admins and the assignable reader_notes role", async () => {
  const { TEAM_VIEW_ROLES } = await import("./assignment-hub.js");
  assert.deepEqual([...TEAM_VIEW_ROLES].sort(), ["admin", "contest_admin", "reader_notes"]);
  assert.ok(!TEAM_VIEW_ROLES.includes("team"));
});

test("all-staff list: active Team accounts signed in within 60 days, no test aliases", async () => {
  const { allStaffList } = await import("./assignment-hub.js");
  const now = Date.parse("2026-12-17T12:00:00Z");
  const recent = { toMillis: () => Date.parse("2026-12-10T00:00:00Z") };
  const users = [
    { email: "b@buttonpoetry.com", roles: ["user", "team"], status: "active", lastLoginAt: recent },
    { email: "A@buttonpoetry.com", roles: ["user", "team", "admin"], lastLoginAt: { _seconds: Date.parse("2026-11-01T00:00:00Z") / 1000 } },
    { email: "old@buttonpoetry.com", roles: ["team"], status: "active", lastLoginAt: { _seconds: Date.parse("2026-07-07T00:00:00Z") / 1000 } },
    { email: "never@buttonpoetry.com", roles: ["team"], status: "active" },
    { email: "x+test@buttonpoetry.com", roles: ["team"], status: "active", lastLoginAt: recent },
    { email: "off@buttonpoetry.com", roles: ["team"], status: "disabled", lastLoginAt: recent },
    { email: "reader@gmail.com", roles: ["team"], status: "active", lastLoginAt: recent },
    { email: "notteam@buttonpoetry.com", roles: ["user"], status: "active", lastLoginAt: recent },
  ];
  assert.deepEqual(allStaffList(users, now).map((p) => p.email), ["a@buttonpoetry.com", "b@buttonpoetry.com"]);
});
