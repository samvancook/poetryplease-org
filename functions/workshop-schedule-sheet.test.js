import test from "node:test";
import assert from "node:assert/strict";
import { classesFromSheet, nextClassByInstructor, parseRangeStart, parseSlashDate, cleanName, checkUniversityPages,
  POETRY_101_URL, UNIVERSITY_FORMAT } from "./workshop-schedule-sheet.js";
import { WORKSHOPS_PAGE_URL } from "./workshop-clips.js";

const rows101 = [["Intructor", "Quarter", "Date", "x", "y", "Title"],
  ["Pages Matam", "Q1", "2/4/2027", "", "", ""], ["", "Q2", "6/10/2027"], ["NajyaWilliams", "Q3", "9/30/2027"],
  ["Matt Mason", "Q1", "1/21/2027", "", "", "Writing Light in Darkness"]];
const rowsMulti = [["Dates", "Intructor", "Quarter", "Title"],
  ["Sundays Jan 3 - Jan 24", "Pages Matam", "Q1", "THE SHAPE OF SHADOWS"],
  ["Saturdays July 3 - July 24 \nAT 7 PM CT", "Adrienne Novy ", "Q3", "Punk"],
  ["Sundays Apr 4 - Apr 25", "Michael Lee Vikre", "Q2", "Metaphor"],
  [], ["Potential sub list: ", "(more on next tab!)"], ["Stevie Edwards?", "only available Saturdays"]];

test("parses both tabs and skips notes below the table", () => {
  assert.equal(parseSlashDate("1/7/2027"), "2027-01-07");
  assert.equal(parseRangeStart("Saturdays Jan 2nd - Jan 23", 2027), "2027-01-02");
  assert.equal(parseRangeStart("Saturdays June 5 - June 26", 2027), "2027-06-05");
  assert.equal(parseRangeStart("Stevie Edwards?", 2027), "");
  assert.equal(cleanName("NajyaWilliams"), "Najya Williams");
  const classes = classesFromSheet({ rows101, rowsMulti, year: 2027 });
  assert.equal(classes.length, 6);
  assert.equal(classes.find((c) => c.instructor === "Matt Mason").url, POETRY_101_URL);
  assert.match(classes.find((c) => c.instructor === "Michael Lee Vikre").url, /michael-lee-workshop/);
});

test("earliest upcoming class per instructor wins", () => {
  const next = nextClassByInstructor(classesFromSheet({ rows101, rowsMulti, year: 2027 }), "2027-01-01");
  const pages = next.find((c) => c.instructorKey === "pages-matam");
  assert.equal(pages.date, "2027-01-03");
  assert.equal(pages.format, UNIVERSITY_FORMAT);
  assert.ok(next.find((c) => c.instructorKey === "najya-williams"));
  assert.equal(nextClassByInstructor(classesFromSheet({ rows101, rowsMulti, year: 2027 }), "2027-01-22")
    .find((c) => c.instructorKey === "pages-matam").date, "2027-02-04");
});

test("missing course pages fall back to the workshops page", async () => {
  const entries = [{ format: UNIVERSITY_FORMAT, url: "https://buttonpoetry.com/product/a/" },
    { format: UNIVERSITY_FORMAT, url: "https://buttonpoetry.com/product/b/" }];
  await checkUniversityPages(entries, async (url) => ({ status: url.endsWith("/a/") ? 200 : 404 }));
  assert.equal(entries[0].url, "https://buttonpoetry.com/product/a/");
  assert.equal(entries[1].url, WORKSHOPS_PAGE_URL);
});
