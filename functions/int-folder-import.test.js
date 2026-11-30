import test from "node:test";
import assert from "node:assert/strict";
import {
  driveFolderIdFromLink,
  imageDimensionsFromBuffer,
  intPhotoNumber,
  isFourByFive,
  pairIntPhotosWithRequestRows,
  shortenerFromIntFolderName,
  spreadsheetIdFromLink,
} from "./int-folder-import.js";

const HEADER = ["Book", "Author", "Poem Title", "First line/last line", "Full page or Excerpt", "Page Number"];

test("parses folder, sheet and book code", () => {
  assert.equal(driveFolderIdFromLink("https://drive.google.com/drive/folders/1jNj9sGEriP8rxurOYK_UyVLIWHvwb0Gk?usp=sharing"), "1jNj9sGEriP8rxurOYK_UyVLIWHvwb0Gk");
  assert.equal(spreadsheetIdFromLink("https://docs.google.com/spreadsheets/d/1TxllABbeSEyrug9Nt1K0o-cQZ_7WGflGb_4RJhSKbLA/edit#gid=1"), "1TxllABbeSEyrug9Nt1K0o-cQZ_7WGflGb_4RJhSKbLA");
  assert.equal(shortenerFromIntFolderName("Florence - UN - INT"), "UN");
  assert.equal(shortenerFromIntFolderName("Covers"), "");
  assert.equal(intPhotoNumber("UN - INT - hi-09.jpg"), 9);
  assert.equal(intPhotoNumber("UN - INT - hi-16.jpg"), 16);
});

test("pairs numbered photos with sheet rows in order and skips covers", () => {
  const files = [
    { id: "c1", name: "UN - COV - hi-1.jpg", mimeType: "image/jpeg" },
    { id: "p10", name: "UN - INT - hi-10.jpg", mimeType: "image/jpeg" },
    { id: "p2", name: "UN - INT - hi-2.jpg", mimeType: "image/jpeg" },
    { id: "p1", name: "UN - INT - hi-1.jpg", mimeType: "image/jpeg" },
    { id: "p9", name: "UN - INT - hi-09.jpg", mimeType: "image/jpeg" },
  ];
  const titles = ["origin", "safe space", "a", "b", "c", "d", "e", "f", "wellness check", "love is blind"];
  const values = [HEADER, ...titles.map((t, i) => ["UN", "FLORENCE", t, "x / y", "excerpt", String(i + 1)])];
  // Only 4 INT photos for 10 rows: the gap must be reported.
  const { rows, warnings, skippedFiles } = pairIntPhotosWithRequestRows({ files, values });
  assert.deepEqual(skippedFiles, ["UN - COV - hi-1.jpg"]);
  assert.deepEqual(rows.map((r) => [r.title, r.fileName]), [
    ["origin", "UN - INT - hi-1.jpg"],
    ["safe space", "UN - INT - hi-2.jpg"],
    ["a", "UN - INT - hi-09.jpg"],
    ["b", "UN - INT - hi-10.jpg"],
  ]);
  assert.ok(warnings.some((w) => /missing from the folder: 3, 4, 5, 6, 7, 8/.test(w)));
  assert.ok(warnings.some((w) => /4 INT photos but the sheet tab has 10 rows/.test(w)));
  assert.equal(rows[0].driveLink, "https://drive.google.com/file/d/p1/view?usp=drivesdk");
  assert.equal(rows[0].pageNumber, "1");
});

test("a file name already in the sheet wins over order", () => {
  const files = [
    { id: "p1", name: "X - INT - hi-1.jpg", mimeType: "image/jpeg" },
    { id: "p2", name: "X - INT - hi-2.jpg", mimeType: "image/jpeg" },
  ];
  const values = [
    [...HEADER, "File Name", "Drive Link"],
    ["X", "A", "first", "", "excerpt", "1", "X - INT - hi-2.jpg", ""],
    ["X", "A", "second", "", "excerpt", "2", "", ""],
  ];
  const { rows, warnings } = pairIntPhotosWithRequestRows({ files, values });
  assert.deepEqual(rows.map((r) => [r.title, r.fileName, r.pairedBy]), [
    ["first", "X - INT - hi-2.jpg", "sheet file name"],
    ["second", "X - INT - hi-1.jpg", "order"],
  ]);
  assert.deepEqual(warnings, []);
});

test("reads image sizes and checks 4:5", () => {
  const png = Buffer.alloc(24);
  png.writeUInt32BE(0x89504e47, 0);
  png.writeUInt32BE(1080, 16);
  png.writeUInt32BE(1350, 20);
  assert.deepEqual(imageDimensionsFromBuffer(png), { width: 1080, height: 1350 });

  // Minimal JPEG: SOI, APP0 (len 4), SOF0 with height 2659 width 2127.
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x0a, 0x63, 0x08, 0x4f, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(imageDimensionsFromBuffer(jpeg), { width: 2127, height: 2659 });

  assert.equal(isFourByFive({ width: 2127, height: 2659 }), true);
  assert.equal(isFourByFive({ width: 1763, height: 2204 }), true);
  assert.equal(isFourByFive({ width: 1080, height: 1620 }), false);
  assert.equal(isFourByFive({}), null);
});
