"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const looks = () => import(pathToFileURL(path.join(__dirname, "../public/swipe-looks.js")).href);
const none = { beta: null, look: null };

test("live site shows today's look and no switcher by default", async () => {
  const { lookState } = await looks();
  const s = lookState("", "poetryplease.org", none);
  assert.equal(s.beta, false);
  assert.equal(s.look, "today");
});

test("a remembered look is ignored when the beta is off", async () => {
  const { lookState } = await looks();
  assert.equal(lookState("", "poetryplease.org", { beta: null, look: "book" }).look, "today");
});

test("test links always show the switcher", async () => {
  const { lookState, isTestHost } = await looks();
  assert.equal(isTestHost("poetryplease-org--claude-project-thread-bdvrhg-abc123.web.app"), true);
  assert.equal(isTestHost("poetry-please.web.app"), false);
  assert.equal(lookState("", "poetryplease-org--x-1.web.app", none).beta, true);
});

test("?looks=beta turns the beta on and is remembered; ?looks=off forgets it", async () => {
  const { lookState } = await looks();
  const on = lookState("?looks=beta&look=book", "poetryplease.org", none);
  assert.deepEqual([on.beta, on.look, on.remember.beta, on.remember.look], [true, "book", "1", "book"]);
  const off = lookState("?looks=off", "poetryplease.org", { beta: "1", look: "book" });
  assert.deepEqual([off.beta, off.look, off.remember.beta], [false, "today", null]);
});

test("unknown looks fall back to today", async () => {
  const { lookState } = await looks();
  assert.equal(lookState("?look=neon", "poetryplease-org--x-1.web.app", none).look, "today");
  assert.equal(lookState("", "poetryplease-org--x-1.web.app", { beta: null, look: "neon" }).look, "today");
});
