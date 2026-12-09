import test from "node:test";
import assert from "node:assert/strict";
import { cardExportFields, enrichExportRow, CARD_EXPORT_HEADERS } from "./scoreboard-export.js";

const hosted = (n, tag = "a") => `https://firebasestorage.googleapis.com/v0/b/poetry-please.firebasestorage.app/o/content-library%2Fgraphics%2Fset%2F${tag}-card-${n}.png?alt=media`;
const card = (n, tag) => ({ index: n, role: "content", assetUrl: `https://drive.google.com/file/d/src${n}/view`, assetFileId: `src${n}`, assetPreviewUrl: hosted(n, tag) });

test("single graphic keeps the one-row contract", () => {
  const row = enrichExportRow({ imageId: "QI-1", fileLink: "old", cloudLink: "old" },
    { fileLink: hosted(1), cloudLink: hosted(1), driveLink: "https://drive.google.com/file/d/x/view", assetSet: null });
  assert.equal(row.cardCount, 1);
  assert.equal(row.cardLinks, "");
  assert.equal(row.cloudLink, hosted(1));
  assert.deepEqual(CARD_EXPORT_HEADERS, ["cardCount", "cardLinks", "cardSources"]);
});

test("three-card set exports every hosted card in order with its source", () => {
  const out = cardExportFields([card(3), card(1), card(2)]);
  assert.equal(out.cardCount, 3);
  assert.deepEqual(out.cardLinks.split("\n"), [`1: ${hosted(1)}`, `2: ${hosted(2)}`, `3: ${hosted(3)}`]);
  assert.deepEqual(out.cardSources.split("\n").map((l) => l.slice(0, 3)), ["1: ", "2: ", "3: "]);
  assert.equal(out.cardsMissingHosted, 0);
});

test("a repaired middle card exports its new copy and leaves its siblings alone", () => {
  const before = [card(1), card(2), card(3)];
  const after = [card(1), card(2, "repaired"), card(3)];
  const a = cardExportFields(before).cardLinks.split("\n");
  const b = cardExportFields(after).cardLinks.split("\n");
  assert.equal(b[0], a[0]);
  assert.equal(b[2], a[2]);
  assert.notEqual(b[1], a[1]);
  assert.match(b[1], /repaired-card-2/);
});

test("a card without a hosted copy is marked, not skipped", () => {
  const broken = { ...card(2), assetPreviewUrl: "" };
  const out = cardExportFields([card(1), broken, card(3)]);
  assert.equal(out.cardCount, 3);
  assert.equal(out.cardLinks.split("\n")[1], "2: MISSING hosted copy");
  assert.equal(out.cardsMissingHosted, 1);
});

test("fresh metadata wins over a stale scoreboard row", () => {
  const row = enrichExportRow({ imageId: "QI-2", cloudLink: hosted(1, "stale"), fileLink: hosted(1, "stale") },
    { cloudLink: hosted(1, "fresh"), fileLink: hosted(1, "fresh"), driveLink: "", assetSet: null });
  assert.match(row.cloudLink, /fresh/);
  assert.match(row.fileLink, /fresh/);
});

test("a row with no stored record is exported as it was", () => {
  const row = enrichExportRow({ imageId: "GONE", cloudLink: "x" }, null);
  assert.equal(row.cloudLink, "x");
  assert.equal(row.cardCount, 1);
});
