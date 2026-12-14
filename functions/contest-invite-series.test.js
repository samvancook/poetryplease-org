import assert from "node:assert/strict";
import test from "node:test";
import {
  INVITE_SERIES_STEPS, centralWallTime, contestNoticeVariables, contestShortName, planInviteSeries,
  renderContestNotice, seriesSendBlocked, syncInviteSeries, unknownNoticeVariables,
} from "./contest-invite-series.js";

const december = {
  name: "Button Poetry's December 2026 Short Form Contest", acceptingSubmissions: true, shortFormRules: true,
  opensAt: "2026-12-10T06:00:00Z", closesAt: "2026-12-15T05:59:00Z",
};
const id = "button-poetry-s-december-2026-short-form-contest-501e841f";
const iso = (plan) => Object.fromEntries(plan.map((row) => [row.step, row.sendAt.toISOString()]));

test("Central wall time handles standard and daylight time", () => {
  assert.equal(centralWallTime(2026, 12, 14, 10).toISOString(), "2026-12-14T16:00:00.000Z");
  assert.equal(centralWallTime(2026, 7, 1, 9).toISOString(), "2026-07-01T14:00:00.000Z");
});

test("plans open 9 AM, midpoint 10 AM and last day 10 AM Central", () => {
  assert.deepEqual(iso(planInviteSeries(december)), {
    open: "2026-12-10T15:00:00.000Z", midpoint: "2026-12-12T16:00:00.000Z", lastDay: "2026-12-14T16:00:00.000Z",
  });
});

test("a contest closing at midnight ends the day before (November)", () => {
  const november = { ...december, opensAt: "2026-11-05T06:00:00Z", closesAt: "2026-11-10T06:00:00Z" };
  assert.deepEqual(iso(planInviteSeries(november)), {
    open: "2026-11-05T15:00:00.000Z", midpoint: "2026-11-07T16:00:00.000Z", lastDay: "2026-11-09T16:00:00.000Z",
  });
  assert.equal(contestNoticeVariables(november, id).closesOn, "Monday, November 9");
  assert.equal(contestNoticeVariables(november, id).closeTime, "midnight Central");
});

test("short contests skip the midpoint; one-day contests only get the opening", () => {
  const two = { ...december, closesAt: "2026-12-12T05:59:00Z" };
  assert.deepEqual(Object.keys(iso(planInviteSeries(two))), ["open", "lastDay"]);
  const one = { ...december, closesAt: "2026-12-11T05:59:00Z" };
  assert.deepEqual(Object.keys(iso(planInviteSeries(one))), ["open"]);
  assert.deepEqual(planInviteSeries({ ...december, closesAt: null }), []);
});

test("an afternoon opening sends at the opening time", () => {
  const fall = { ...december, opensAt: "2026-09-25T15:58:00Z", closesAt: "2026-10-06T04:59:00Z" };
  assert.equal(iso(planInviteSeries(fall)).open, "2026-09-25T15:58:00.000Z");
});

test("wording fills in names, dates, time and link with no month hard-coded", () => {
  const vars = { ...contestNoticeVariables(december, id, "lastDay"), firstName: "Sam" };
  assert.equal(contestShortName(december.name), "December Short Form Contest");
  assert.equal(vars.dateRange, "December 10–14");
  assert.equal(vars.closesOn, "Monday, December 14");
  assert.equal(vars.closeTime, "11:59 p.m. Central");
  const last = INVITE_SERIES_STEPS.find((row) => row.step === "lastDay");
  const body = renderContestNotice(last.body, vars);
  assert.match(body, /Our December Short Form Contest closes tonight at 11:59 p\.m\. Central\./);
  assert.match(body, /\nhttps:\/\/poetryplease\.org\/contest-submit\.html\?program=button-poetry-s-december-2026-short-form-contest-501e841f&utm_source=poetryplease&utm_medium=email&utm_campaign=december_2026_short_form_contest_lastday\n/);
  assert.doesNotMatch(body, /{{|November/);
  for (const step of INVITE_SERIES_STEPS) {
    assert.deepEqual(unknownNoticeVariables(step.subject + step.body), []);
    assert.doesNotMatch(renderContestNotice(step.subject + step.body, vars), /{{/);
  }
  assert.deepEqual(unknownNoticeVariables("Hi {{ name }}"), ["name"]);
});

test("a future contest gets three scheduled emails", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  const result = syncInviteSeries({ program: december, now });
  assert.deepEqual(result.creates.map((row) => [row.seriesStep, row.status]),
    [["open", "scheduled"], ["midpoint", "scheduled"], ["lastDay", "scheduled"]]);
  assert.deepEqual(result.updates, []);
});

test("a contest that already opened never starts a series (December stays manual)", () => {
  const now = Date.parse("2026-12-14T06:00:00Z");
  assert.deepEqual(syncInviteSeries({ program: december, now }), { creates: [], updates: [], cancels: [] });
});

test("a deadline extension moves unsent emails and leaves sent ones alone", () => {
  const now = Date.parse("2026-12-11T00:00:00Z");
  const existing = [
    { id: "o", seriesStep: "open", status: "sent", sendAt: "2026-12-10T15:00:00.000Z" },
    { id: "m", seriesStep: "midpoint", status: "scheduled", sendAt: "2026-12-12T16:00:00.000Z" },
    { id: "l", seriesStep: "lastDay", status: "scheduled", sendAt: "2026-12-14T16:00:00.000Z" },
  ];
  const extended = { ...december, closesAt: "2026-12-17T05:59:00Z" };
  const result = syncInviteSeries({ program: extended, existing, state: {}, now });
  assert.deepEqual(result.updates, [
    { id: "m", sendAt: "2026-12-13T16:00:00.000Z" }, { id: "l", sendAt: "2026-12-16T16:00:00.000Z" },
  ]);
  assert.deepEqual(result.creates, []);
  assert.deepEqual(result.cancels, []);
  assert.equal(contestNoticeVariables(extended, id).closesOn, "Wednesday, December 16");
});

test("staff-moved times, canceled emails and canceled series are respected", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  const existing = [
    { id: "o", seriesStep: "open", status: "canceled", sendAt: "2026-12-10T15:00:00.000Z" },
    { id: "m", seriesStep: "midpoint", status: "scheduled", sendAt: "2026-12-12T20:00:00.000Z", sendAtLocked: true },
    { id: "l", seriesStep: "lastDay", status: "scheduled", sendAt: "2026-12-14T16:00:00.000Z" },
  ];
  assert.deepEqual(syncInviteSeries({ program: december, existing, state: {}, now }), { creates: [], updates: [], cancels: [] });
  const canceled = syncInviteSeries({ program: december, existing, state: { canceled: true }, now });
  assert.deepEqual(canceled.cancels, [{ id: "m", reason: "series_canceled" }, { id: "l", reason: "series_canceled" }]);
});

test("turning submissions off or shortening the contest cancels what no longer fits", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  const existing = [
    { id: "m", seriesStep: "midpoint", status: "scheduled", sendAt: "2026-12-12T16:00:00.000Z" },
    { id: "l", seriesStep: "lastDay", status: "scheduled", sendAt: "2026-12-14T16:00:00.000Z" },
  ];
  const off = syncInviteSeries({ program: { ...december, acceptingSubmissions: false }, existing, state: {}, now });
  assert.equal(off.cancels.length, 2);
  const short = syncInviteSeries({ program: { ...december, closesAt: "2026-12-12T05:59:00Z" }, existing, state: {}, now });
  assert.deepEqual(short.cancels, [{ id: "m", reason: "step_no_longer_fits_dates" }]);
  assert.deepEqual(short.updates, [{ id: "l", sendAt: "2026-12-11T16:00:00.000Z" }]);
});

test("sending is blocked outside the contest window", () => {
  assert.equal(seriesSendBlocked(december, Date.parse("2026-12-12T16:00:00Z")), "");
  assert.equal(seriesSendBlocked(december, Date.parse("2026-12-16T00:00:00Z")), "contest_closed");
  assert.equal(seriesSendBlocked({ ...december, acceptingSubmissions: false }, Date.parse("2026-12-12T16:00:00Z")), "contest_not_accepting");
});

test("restarting a canceled series brings its emails back", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  const existing = [
    { id: "o", seriesStep: "open", status: "canceled", cancelReason: "series_canceled", sendAt: "2026-12-10T15:00:00.000Z" },
    { id: "m", seriesStep: "midpoint", status: "canceled", sendAt: "2026-12-12T16:00:00.000Z" },
  ];
  const result = syncInviteSeries({ program: december, existing, state: { canceled: false }, now });
  assert.deepEqual(result.creates.map((row) => row.seriesStep), ["open", "lastDay"]);
});
