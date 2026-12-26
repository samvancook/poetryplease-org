// Weekly reminder about open assigned reads (Sam, Dec 26 2026: "create a reminder automation").
// Each reader with open reads gets their own list, and Sam gets a team summary, Mondays at 10 AM.
//
// Counts come from the assignment hub's overview (Poetry Please reads plus contest Prelims, spot checks and
// Finals), so the emails always match the "Who has what open" table on assignments.html. Submittable and
// Weaver are not included. Reader emails link to each reader's own lists, never to the hub page (Sam, Dec 15 2026).

import { createHash } from "node:crypto";
import { contestReviewUrl } from "./assignment-hub.js";
import { READ_ASSIGNMENT_URL } from "./read-assignments.js";

// Everything Sam may want to change is here.
export const OPEN_READS_REMINDER = Object.freeze({
  on: true,                        // Sam, Dec 26 2026; false counts nothing and emails nobody
  schedule: "0 10 * * 1",          // Mondays at 10:00 AM
  timeZone: "America/Chicago",
  emailReaders: true,              // each reader's own list
  emailSummary: true,              // the team summary
  summaryTo: "sam@buttonpoetry.com",
  // People who never get a reader email; the summary still lists them. This repository is public, so each entry is
  // readerHash(address), not the address.
  skipReaders: Object.freeze(["f4dbeb776021eef31a5555a3af1da43ab4f267965388421d659b017f2a186b91"]),
});

export const readerHash = (email) => createHash("sha256").update(String(email).trim().toLowerCase()).digest("hex");

const SITE = "https://poetryplease.org";
const count = (n) => n.toLocaleString("en-US");
const reads = (n) => `${count(n)} read${n === 1 ? "" : "s"}`;

// One person's open lists: [{ title, open, url }], most open first. `person` is an assignment hub overview row.
export function openLists(person) {
  const lists = [{ title: "Poetry Please reads", open: person.pp?.open || 0, url: READ_ASSIGNMENT_URL }];
  for (const contest of person.contests || []) {
    for (const [stage, view, open] of [["Prelims", "assigned", contest.prelimsOpen], ["Spot check", "spotcheck", contest.spotOpen],
      ["Finals", "finalist", contest.finalsOpen]]) {
      lists.push({ title: `${contest.programName}, ${stage}`, open: open || 0, url: SITE + contestReviewUrl(contest.programId, view) });
    }
  }
  return lists.filter((list) => list.open > 0).sort((a, b) => b.open - a.open);
}

export function buildReaderReminder(lists) {
  const total = lists.reduce((sum, list) => sum + list.open, 0);
  return {
    subject: `Poetry Please: ${reads(total)} still open`,
    text: ["Hi,", "", `You have ${reads(total)} still open in Poetry Please:`, "",
      ...lists.flatMap((list) => [`- ${list.title}: ${count(list.open)}`, `  ${list.url}`]),
      "", "Sign in with the Button Poetry email address that received this message.",
      "", "Questions? Reply to this email.", "", "Button Poetry"].join("\n"),
  };
}

const RESULT_NOTES = { not_sent: "reminder not sent", skipped: "no reminder, on the skip list",
  not_staff: "no reminder, not an active staff account" };

// rows: [{ email, lists, status }]; status is the reader email's result.
export function buildSummary(rows) {
  const total = rows.reduce((sum, row) => sum + row.lists.reduce((n, list) => n + list.open, 0), 0);
  return {
    subject: `Poetry Please: ${reads(total)} open across the team`,
    text: ["Hi,", "",
      rows.length ? `${rows.length} ${rows.length === 1 ? "person has" : "people have"} ${reads(total)} open in Poetry Please:` : "Nobody has open reads in Poetry Please.",
      ...(rows.length ? [""] : []),
      ...rows.flatMap((row) => [
        `- ${row.email}: ${count(row.lists.reduce((n, list) => n + list.open, 0))}${RESULT_NOTES[row.status] ? ` (${RESULT_NOTES[row.status]})` : ""}`,
        ...row.lists.map((list) => `  ${list.title}: ${count(list.open)}`)]),
      "", `Team assignments: ${SITE}/assignments.html`,
      "", "Submittable and Weaver are not included.", "", "Button Poetry"].join("\n"),
  };
}

// deps: people() -> overview rows; staff() -> Map of active staff emails; claim() -> false when this day already
// ran; send(email, message) -> { status }, throws on failure; finish(result) saves what happened.
export async function runOpenReadsReminder({ people, staff, claim, send, finish }, settings = OPEN_READS_REMINDER) {
  if (!settings.on) return { ran: false, reason: "off" };
  // Count first: if counting fails, the day is not claimed and nobody has been emailed.
  const [everyone, accounts] = await Promise.all([people(), staff()]);
  const skip = new Set(settings.skipReaders);
  const rows = everyone.map((person) => ({ email: person.email, lists: openLists(person), status: "" })).filter((row) => row.lists.length);
  if (!(await claim())) return { ran: false, reason: "already_ran" };
  const attempt = async (email, message) => {
    try { return (await send(email, message)).status || "sent"; }
    catch (error) {
      console.warn("open_reads_reminder_send_failed", { email, error: error?.message || error });
      return "not_sent";
    }
  };
  for (const row of rows) {
    if (!settings.emailReaders) continue;
    if (!accounts.has(row.email)) row.status = "not_staff";
    else if (skip.has(readerHash(row.email))) row.status = "skipped";
    else row.status = await attempt(row.email, buildReaderReminder(row.lists));
  }
  const summary = settings.emailSummary ? await attempt(settings.summaryTo, buildSummary(rows)) : "off";
  const result = { ran: true, summary, readers: rows.map((row) => ({ email: row.email,
    open: row.lists.reduce((n, list) => n + list.open, 0), status: row.status || "off" })) };
  await finish(result);
  return result;
}
