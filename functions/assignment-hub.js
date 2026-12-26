// One front door for assignments (Sam, 15 Dec 2026): each staff member sees everything assigned to them across
// Poetry Please reads and the contest (Prelims, spot checks, Finals) in one list, and admins see who has what
// open, with the same reader notes (usual vote, generous or tough, too-fast share) everywhere.
//
// Each tool keeps its own assign form and its own reading screen; this file only reads their records and links to
// them. Weaver video reviews live in Weaver's own database and are not shown until Weaver shares a read-only list.
// Assessment: https://claude.ai/artifact/UtJPvRGebRSniav7Lh3EzK

import { CONTEST_DECISION_VALUES, CONTEST_LEAN, habitNote, habitsFromReads, minimumTextSeconds, teamAverage } from "./reader-habits.js";

// A contest counts as current while it is open or closed within this many days (judging runs after it closes).
export const CURRENT_CONTEST_DAYS = 45;
const DAY_MS = 24 * 60 * 60 * 1000;
const OVERVIEW_CACHE_MS = 5 * 60 * 1000;
// Shares saved to start later or after a reader's open reads are done (scheduled-assignments work, PR #640).
// Who may see the team table and reader notes: admins, Contest Admins, and anyone given the
// assignable "reader_notes" role on the Admin page (Sam, Dec 15 2026).
export const TEAM_VIEW_ROLES = ["admin", "contest_admin", "reader_notes"];
export const WAITING_PLANS = "readAssignmentPlans";

const key = (value) => String(value ?? "").trim().toLowerCase();
const millis = (value) => {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Number(value) || 0;
};

export function currentContestPrograms(programs, nowMs = Date.now()) {
  return programs.filter((program) => {
    const closes = millis(program.closesAt);
    return !closes || closes >= nowMs - CURRENT_CONTEST_DAYS * DAY_MS;
  });
}

export const contestReviewUrl = (programId, view) =>
  `/contest-review.html?program=${encodeURIComponent(programId)}&view=${encodeURIComponent(view)}`;

const blank = () => ({ assigned: 0, done: 0, open: 0, covered: 0, gone: 0 });

// One reviewer's contest work in one program.
// submissionsById: Map id -> { archived, reviewCount, target }; respondedIds: Set of submission ids this reviewer
// has a Prelims or supplemental read on; finals: [{ submissionId, decision }].
export function contestWorkFor({ prelimIds = [], spotIds = [], finals = [] }, { submissionsById, respondedIds }) {
  const prelims = blank();
  for (const id of new Set(prelimIds)) {
    prelims.assigned++;
    const row = submissionsById.get(id);
    if (respondedIds.has(id)) prelims.done++;
    else if (!row || row.archived) prelims.gone++;
    else if (row.reviewCount >= row.target) prelims.covered++;
    else prelims.open++;
  }
  const spotChecks = blank();
  for (const id of new Set(spotIds)) {
    spotChecks.assigned++;
    const row = submissionsById.get(id);
    if (respondedIds.has(id)) spotChecks.done++;
    else if (!row || row.archived) spotChecks.gone++;
    else spotChecks.open++;
  }
  const finalsCounts = blank();
  for (const read of finals) {
    finalsCounts.assigned++;
    const row = submissionsById.get(read.submissionId);
    if (key(read.decision)) finalsCounts.done++;
    else if (!row || row.archived) finalsCounts.gone++;
    else finalsCounts.open++;
  }
  return { prelims, spotChecks, finals: finalsCounts };
}

// The rows of the "My assignments" list: one per tool and contest with work in it, open work first.
export function myAssignmentRows({ pp, contests = [] }) {
  const rows = [];
  if (pp && pp.assigned) {
    rows.push({ tool: "pp-reads", title: "Poetry Please reads", detail: (pp.labels || []).join(", "),
      open: pp.open, done: pp.done, covered: pp.covered, link: "/my-reads.html" });
  }
  for (const contest of contests) {
    const parts = [["contest-prelims", "Prelims", "assigned", contest.work.prelims],
      ["contest-spotcheck", "Spot check", "spotcheck", contest.work.spotChecks],
      ["contest-finals", "Finals", "finalist", contest.work.finals]];
    for (const [tool, stage, view, counts] of parts) {
      if (!counts.assigned) continue;
      rows.push({ tool, title: `${contest.programName}: ${stage}`, detail: "", programId: contest.programId,
        open: counts.open, done: counts.done, covered: counts.covered, link: contestReviewUrl(contest.programId, view) });
    }
  }
  return rows.sort((a, b) => (b.open > 0) - (a.open > 0) || b.open - a.open);
}

// "Coming up" lines from waiting plans: [{ start, startAtMs, label, count }].
export function comingUpRows(plans) {
  return plans.map((plan) => ({ label: plan.label || "Poetry Please reads", count: Number(plan.count) || 0,
    start: plan.start === "at" ? "at" : "afterOpen", startAtMs: Number(plan.startAtMs) || 0 }))
    .sort((a, b) => (a.start === "at" ? a.startAtMs : Infinity) - (b.start === "at" ? b.startAtMs : Infinity));
}

// Contest reader notes for one program: each reviewer's Prelims reads, Yes rate and too-fast share.
// decisions: [{ reviewerEmail, decision, submissionId, reviewedAtMs }]; textById: Map submission id -> poem text.
export function contestReaderNotes(decisions, textById) {
  const reads = decisions.map((row) => ({ reader: key(row.reviewerEmail), id: row.submissionId,
    value: CONTEST_DECISION_VALUES[key(row.decision)], time: row.reviewedAtMs }));
  const habits = habitsFromReads(reads, { minimumSeconds: (id) => minimumTextSeconds(textById.get(id)) });
  const team = teamAverage(habits);
  const notes = new Map();
  for (const [reader, habit] of habits) notes.set(reader, habitNote(habit, team, CONTEST_LEAN));
  return { notes, team: Math.round(team * 100) / 100 };
}

// Everyone with open work or recent reading, for the admin view.
export function overviewPeople({ ppReaders = [], ppNotes = new Map(), contests = [], plans = [] }) {
  const people = new Map();
  const person = (email) => {
    const id = key(email);
    if (!people.has(id)) people.set(id, { email: id, pp: null, contests: [], comingUp: 0, notes: { pp: ppNotes.get(id) || null, contests: {} } });
    return people.get(id);
  };
  for (const reader of ppReaders) {
    person(reader.email).pp = { open: reader.open, done: reader.done, covered: reader.covered, labels: reader.labels || [] };
  }
  for (const [email, note] of ppNotes) if (note.reads) person(email);
  for (const contest of contests) {
    for (const [email, work] of contest.workByEmail) {
      const open = work.prelims.open + work.spotChecks.open + work.finals.open;
      const assigned = work.prelims.assigned + work.spotChecks.assigned + work.finals.assigned;
      if (!assigned) continue;
      person(email).contests.push({ programId: contest.programId, programName: contest.programName, open,
        prelimsOpen: work.prelims.open, spotOpen: work.spotChecks.open, finalsOpen: work.finals.open,
        done: work.prelims.done + work.spotChecks.done + work.finals.done });
    }
    for (const [email, note] of contest.notes) person(email).notes.contests[contest.programId] = note;
  }
  for (const plan of plans) if (plan.email) person(plan.email).comingUp += Number(plan.count) || 0;
  const openOf = (p) => (p.pp?.open || 0) + p.contests.reduce((sum, c) => sum + c.open, 0);
  return [...people.values()].map((p) => ({ ...p, open: openOf(p) }))
    .sort((a, b) => b.open - a.open || a.email.localeCompare(b.email));
}

// Contest "All staff" list (Sam, Dec 17 2026): active Button Poetry accounts with the Team role that
// signed in within the last 60 days. Accounts with a "+" in the address (test aliases) are left out.
export const ALL_STAFF_DAYS = 60;

function millisOf(value) {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (typeof value._seconds === "number") return value._seconds * 1000;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

export function allStaffList(users, nowMs = Date.now(), days = ALL_STAFF_DAYS) {
  const since = nowMs - days * 86400000;
  const seen = new Set();
  const out = [];
  for (const user of users || []) {
    const email = key(user.email);
    if (!email.endsWith("@buttonpoetry.com") || email.includes("+") || seen.has(email)) continue;
    if (!(Array.isArray(user.roles) && user.roles.includes("team"))) continue;
    if ((user.status || "active") !== "active") continue;
    const lastLoginMs = millisOf(user.lastLoginAt);
    if (lastLoginMs < since) continue;
    seen.add(email);
    out.push({ email, name: String(user.displayName || "").trim(), lastLoginAt: new Date(lastLoginMs).toISOString() });
  }
  return out.sort((a, b) => a.email.localeCompare(b.email));
}

// Routes. deps come from index.js so this file does not reach into its internals:
//   db, getBoth, requireRole, ppReadsFor(email, uid) -> summary, ppProgress() -> { readers, habits: Map, teamUsualVote, habitsFrom }
export function registerAssignmentHubRoutes(app, deps) {
  const { db, getBoth, requireRole, ppReadsFor, ppProgress } = deps;
  const C = { programs: "submissionPrograms", submissions: "contentSubmissions", responses: "submissionResponses",
    prelims: "contestReviewAssignments", spot: "contestSpotChecks", finals: "contestFinalistReads" };

  async function waitingPlans() {
    try {
      const snap = await db.collection(WAITING_PLANS).where("status", "==", "waiting").get();
      return snap.docs.map((doc) => ({ ...(doc.data() || {}), email: key(doc.get("email")) }));
    } catch (error) {
      console.warn("assignment_hub_plans_failed", error?.message || error);
      return [];
    }
  }

  async function currentPrograms() {
    const snap = await db.collection(C.programs).limit(100).get();
    return currentContestPrograms(snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() || {}) })))
      .map((p) => ({ ...p, requiredReviewCount: Math.max(1, Number(p.requiredReviewCount) || 3) }));
  }
  const submissionRow = (data, program) => ({ archived: data?.contestArchived === true,
    reviewCount: Number(data?.contestReviewCount) || 0,
    target: Math.max(program.requiredReviewCount, Number(data?.contestReviewTarget) || 0), text: data?.text || "" });

  async function getAllDocs(refs) {
    const out = [];
    for (let i = 0; i < refs.length; i += 300) out.push(...(refs.length ? await db.getAll(...refs.slice(i, i + 300)) : []));
    return out;
  }

  // One reviewer's contest work, reading only their own records and the poems on them.
  async function contestWorkForReviewer(email, uid, programs) {
    const ids = new Set(programs.map((p) => p.id));
    const [prelimSnap, spotSnap, finalSnap] = await Promise.all([
      db.collection(C.prelims).where("reviewerEmail", "==", email).get(),
      db.collection(C.spot).where("reviewerEmail", "==", email).get(),
      db.collection(C.finals).where("reviewerEmail", "==", email).get(),
    ]);
    const byProgram = new Map(programs.map((p) => [p.id, { prelimIds: [], spotIds: [], finals: [] }]));
    for (const doc of prelimSnap.docs) if (ids.has(doc.get("programId"))) byProgram.get(doc.get("programId")).prelimIds.push(...(doc.get("submissionIds") || []));
    for (const doc of spotSnap.docs) if (ids.has(doc.get("programId"))) byProgram.get(doc.get("programId")).spotIds.push(...(doc.get("sampleIds") || []));
    for (const doc of finalSnap.docs) if (ids.has(doc.get("programId"))) byProgram.get(doc.get("programId")).finals.push(doc.data() || {});
    const contests = [];
    for (const program of programs) {
      const lists = byProgram.get(program.id);
      const submissionIds = [...new Set([...lists.prelimIds, ...lists.spotIds, ...lists.finals.map((r) => r.submissionId)])].filter(Boolean);
      if (!submissionIds.length) continue;
      const responseIds = [...new Set([...lists.prelimIds, ...lists.spotIds])].filter(Boolean);
      const [subs, responses] = await Promise.all([
        getAllDocs(submissionIds.map((id) => db.collection(C.submissions).doc(id))),
        uid ? getAllDocs(responseIds.flatMap((id) => [db.collection(C.responses).doc(`${id}__contest__${uid}`),
          db.collection(C.responses).doc(`${id}__contest_supplemental__${uid}`)])) : [],
      ]);
      const submissionsById = new Map(subs.filter((d) => d.exists).map((d) => [d.id, submissionRow(d.data(), program)]));
      const respondedIds = new Set(responses.filter((d) => d.exists).map((d) => d.get("submissionId")));
      contests.push({ programId: program.id, programName: program.name || program.id,
        work: contestWorkFor(lists, { submissionsById, respondedIds }) });
    }
    return contests;
  }

  // Every reviewer's work and reader notes in one program (admin view; the same reads the contest progress panel makes).
  async function contestProgramOverview(program) {
    const [subSnap, respSnap, prelimSnap, spotSnap, finalSnap] = await Promise.all([
      db.collection(C.submissions).where("submissionProgramId", "==", program.id).get(),
      db.collection(C.responses).where("submissionProgramId", "==", program.id).get(),
      db.collection(C.prelims).where("programId", "==", program.id).get(),
      db.collection(C.spot).where("programId", "==", program.id).get(),
      db.collection(C.finals).where("programId", "==", program.id).get(),
    ]);
    const submissionsById = new Map(subSnap.docs.filter((d) => d.get("contestSubmission") === true)
      .map((d) => [d.id, submissionRow(d.data(), program)]));
    const respondedByEmail = new Map();
    const decisions = [];
    for (const doc of respSnap.docs) {
      const row = doc.data() || {};
      if (!["contest_review", "contest_supplemental_review"].includes(row.responseType)) continue;
      const email = key(row.reviewerEmail);
      if (!respondedByEmail.has(email)) respondedByEmail.set(email, new Set());
      respondedByEmail.get(email).add(row.submissionId);
      if (row.responseType === "contest_review") decisions.push({ reviewerEmail: email, decision: row.decision,
        submissionId: row.submissionId, reviewedAtMs: millis(row.reviewedAt) });
    }
    const lists = new Map();
    const listFor = (email) => {
      if (!lists.has(email)) lists.set(email, { prelimIds: [], spotIds: [], finals: [] });
      return lists.get(email);
    };
    for (const doc of prelimSnap.docs) listFor(key(doc.get("reviewerEmail"))).prelimIds.push(...(doc.get("submissionIds") || []));
    for (const doc of spotSnap.docs) listFor(key(doc.get("reviewerEmail"))).spotIds.push(...(doc.get("sampleIds") || []));
    for (const doc of finalSnap.docs) listFor(key(doc.get("reviewerEmail"))).finals.push(doc.data() || {});
    const workByEmail = new Map();
    for (const [email, list] of lists) {
      if (!email) continue;
      workByEmail.set(email, contestWorkFor(list, { submissionsById, respondedIds: respondedByEmail.get(email) || new Set() }));
    }
    const textById = new Map([...submissionsById].map(([id, row]) => [id, row.text]));
    const { notes, team } = contestReaderNotes(decisions, textById);
    return { programId: program.id, programName: program.name || program.id, workByEmail, notes, teamYesRate: team };
  }

  let overviewCache = null;
  async function overview(force) {
    if (!force && overviewCache && Date.now() - overviewCache.at < OVERVIEW_CACHE_MS) return overviewCache.value;
    const [programs, pp, plans] = await Promise.all([currentPrograms(), ppProgress(), waitingPlans()]);
    const contests = await Promise.all(programs.map(contestProgramOverview));
    const value = {
      people: overviewPeople({ ppReaders: pp.readers, ppNotes: pp.notes, contests, plans }),
      programs: contests.map((c) => ({ id: c.programId, name: c.programName, teamYesRate: c.teamYesRate })),
      teamUsualVote: pp.teamUsualVote, habitsFrom: pp.habitsFrom, builtAt: new Date().toISOString(),
    };
    overviewCache = { at: Date.now(), value };
    return value;
  }

  app.get(getBoth("/assignments/mine"), async (req, res) => {
    const ctx = await requireRole(req, res, ["team", "admin", "contest_admin"]);
    if (!ctx) return;
    const email = key(ctx.decoded.email);
    try {
      const [pp, programs, plans] = await Promise.all([ppReadsFor(email, ctx.decoded.uid).catch((err) => {
        console.warn("assignment_hub_pp_failed", err?.message || err); return null; }), currentPrograms(), waitingPlans()]);
      const contests = await contestWorkForReviewer(email, ctx.decoded.uid, programs);
      res.set("Cache-Control", "private, no-store");
      res.json({ email, rows: myAssignmentRows({ pp, contests }), comingUp: comingUpRows(plans.filter((plan) => plan.email === email)),
        roles: ctx.userRecord?.roles || [] });
    } catch (error) {
      console.error("assignment_hub_mine_failed", error);
      res.status(500).json({ error: "assignments_unavailable" });
    }
  });

  app.get(getBoth("/contest/allStaff"), async (req, res) => {
    const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
    if (!ctx) return;
    try {
      const snap = await db.collection("users").where("roles", "array-contains", "team").get();
      const staff = allStaffList(snap.docs.map((doc) => doc.data() || {}));
      res.set("Cache-Control", "private, no-store");
      res.json({ days: ALL_STAFF_DAYS, staff });
    } catch (error) {
      console.error("contest_all_staff_failed", error);
      res.status(500).json({ error: "all_staff_unavailable" });
    }
  });

  app.get(getBoth("/assignments/overview"), async (req, res) => {
    const ctx = await requireRole(req, res, TEAM_VIEW_ROLES);
    if (!ctx) return;
    try {
      const value = await overview(String(req.query?.refresh || "") === "1");
      res.set("Cache-Control", "private, no-store");
      res.json(value);
    } catch (error) {
      console.error("assignment_hub_overview_failed", error);
      res.status(500).json({ error: "overview_unavailable" });
    }
  });

  // The weekly open-reads reminder uses the same numbers as the team table.
  return { assignmentOverview: overview };
}
