#!/usr/bin/env node
"use strict";

// Writes functions/classics.json, the public-domain classics the Swipe feed
// mixes in (functions/classics-feed.js).
//   node scripts/dispenser-pool/build-classics-mix.js
//
// Sources:
// - imports/dispenser-pool/classics-sample-2026-11-28.json: the 36 poems shown
//   to Sam on 28 Nov 2026. Each poet's death year or the book's printing year
//   was checked against the source linked in `checkedUrl`.
// - EXTRAS: 14 more poems (Dec 4 2026) taken only from the same pre-1931 books
//   as a checked sample poem by the same poet, so the same check covers them.
// At most MAX_PER_POET poems per poet.

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const SAMPLE = path.join(ROOT, "imports", "dispenser-pool", "classics-sample-2026-11-28.json");
const POOL = path.join(ROOT, "imports", "dispenser-pool", "pool.json");
const OUT = path.join(ROOT, "functions", "classics.json");
const MAX_PER_POET = 3;

const EXTRAS = [
  "pd-ralph-waldo-emerson-character",
  "pd-emily-dickinson-ix-have-you-got-a-brook-in-your-little-heart",
  "pd-emily-dickinson-a-rose",
  "pd-edna-st-vincent-millay-tavern",
  "pd-edna-st-vincent-millay-god-s-world",
  "pd-sara-teasdale-dusk-in-june",
  "pd-sara-teasdale-dooryard-roses",
  "pd-sarojini-naidu-palanquin-bearers",
  "pd-sarojini-naidu-song-of-a-dream",
  "pd-rumi-sorrow-turned-to-joy",
  "pd-adelaide-crapsey-snow",
  "pd-adelaide-crapsey-shadow",
  "pd-e-pauline-johnson-the-lost-lagoon",
  "pd-h-d-sea-rose",
];

function poolPoems(pool) {
  return Array.isArray(pool) ? pool : pool.poems;
}

// Each extra borrows the check of a sample poem by the same poet from the same book.
const bookKey = (source, author) => `${source}|${author}`;
// Section numbers the source books print before some titles ("IX. ...").
const cleanTitle = (title) => String(title).replace(/^[IVXLC]+\.\s+/, "");
function buildClassics(sample, pool) {
  const byId = new Map(poolPoems(pool).map((p) => [p.id, p]));
  const checkFor = new Map();
  for (const s of sample) {
    const src = byId.get(s.id)?.rights?.source;
    if (src) checkFor.set(bookKey(src, s.author), s);
  }
  const extras = EXTRAS.map((id) => {
    const p = byId.get(id);
    if (!p) throw new Error(`extra not in pool: ${id}`);
    const s = checkFor.get(bookKey(p.rights?.source, p.author));
    if (!s || !/gutenberg/i.test(p.rights.source)) throw new Error(`extra has no checked book: ${id}`);
    return { ...p, title: cleanTitle(p.title), checked: s.checked, checkedUrl: s.checkedUrl };
  });
  const poems = [...sample, ...extras];
  const perPoet = new Map();
  for (const p of poems) {
    perPoet.set(p.author, (perPoet.get(p.author) || 0) + 1);
    if (perPoet.get(p.author) > MAX_PER_POET) throw new Error(`more than ${MAX_PER_POET} poems by ${p.author}`);
  }
  if (new Set(poems.map((p) => p.id)).size !== poems.length) throw new Error("duplicate poem id");
  return {
    note: "Public-domain classics mixed into Swipe. Built by scripts/dispenser-pool/build-classics-mix.js.",
    poems: poems.map((p) => ({
      id: p.id,
      title: p.title,
      author: p.author,
      text: p.lines.join("\n"),
      source: `${p.checked} · public domain`,
      checkedUrl: p.checkedUrl,
    })),
  };
}

function readInputs() {
  return [JSON.parse(fs.readFileSync(SAMPLE, "utf8")), JSON.parse(fs.readFileSync(POOL, "utf8"))];
}

if (require.main === module) {
  const out = buildClassics(...readInputs());
  fs.writeFileSync(OUT, JSON.stringify(out) + "\n");
  console.log(`wrote ${out.poems.length} poems to ${path.relative(process.cwd(), OUT)}`);
}

module.exports = { buildClassics, readInputs, OUT, EXTRAS, MAX_PER_POET };
