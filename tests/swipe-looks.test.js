"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const looks = () => import(pathToFileURL(path.join(__dirname, "../public/swipe-looks.js")).href);

test("Book page is the default look (Sam, Dec 11 2026)", async () => {
  const { lookState, LOOKS } = await looks();
  const s = lookState("", null);
  assert.equal(s.on, true);
  assert.equal(s.look, "book");
  assert.equal(LOOKS.find(l => l.id === "today").label, "Dark mode");
  // A device that picked the original look keeps it, now called Dark mode.
  assert.equal(lookState("", "today").look, "today");
  assert.equal(s.remember, undefined);
});

test("a remembered Book page choice sticks", async () => {
  const { lookState } = await looks();
  assert.equal(lookState("", "book").look, "book");
});

test("?look= picks a look and remembers it; unknown looks fall back", async () => {
  const { lookState } = await looks();
  assert.deepEqual([lookState("?look=book", "today").look, lookState("?look=book", "today").remember], ["book", "book"]);
  assert.equal(lookState("?look=neon", null).look, "book");
  assert.equal(lookState("", "neon").look, "book");
});

test("the off switch returns everyone to today's look", async () => {
  const { lookState } = await looks();
  assert.deepEqual(lookState("?look=book", "book", false), { on: false, look: "today", remember: undefined });
});

test("Typewriter is a look anyone can pick (Sam, Dec 9 2026)", async () => {
  const { lookState, LOOKS } = await looks();
  assert.deepEqual(LOOKS.map(l => l.id), ["book", "today", "typewriter"]);
  assert.equal(lookState("", "typewriter").look, "typewriter");
  assert.equal(lookState("?look=typewriter", "book").remember, "typewriter");
});

test("Book page excerpts: fill size picks the largest size that fits, within 17-30px", async () => {
  const { fitFontSize, FIT, EXCERPT_SIZE, EXCERPT_STYLE } = await looks();
  assert.equal(fitFontSize(size => size <= 24.3), 24);
  assert.equal(fitFontSize(() => true), FIT.max);
  assert.equal(fitFontSize(() => false), FIT.floor);
  assert.ok(["fill", "fill-dark", "up", "today"].includes(EXCERPT_SIZE));
  assert.ok(EXCERPT_SIZE === "today" || EXCERPT_STYLE[EXCERPT_SIZE]);
  // Only excerpts change: full poems keep their scrolling layout.
  for (const css of Object.values(EXCERPT_STYLE)) assert.match(css, /:not\(\.post-full-poem\)/);
});
