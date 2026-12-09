import test from "node:test";
import assert from "node:assert/strict";
import { classesFromProducts, nextClassByInstructor, plainText, POETRY_101_FORMAT, UNIVERSITY_FORMAT } from "./workshop-schedule-site.js";

const p101 = { slug: "button-up-poetry-101", permalink: "https://buttonpoetry.com/product/button-up-poetry-101/",
  short_description: "<p><strong>December Sessions:</strong><br />\n12/10/2026 &#8211; <strong>Hailey Tran</strong><br />\n12/17/2026 &#8211; <strong>Ollie Schminkey</strong></p><p>January Sessions:<br/>01/07/2027 &#8211; Topaz Winters<br/>02/04/2027 &#8211; PAGES Matam</p>",
  description: "<p>12/10/2026 - Hailey Tran - The Makings of A Place With Poetry - Think about places.</p>" };
const pages = { slug: "button-university-pages-matam-workshop", name: "Button University: PAGES Matam Workshop",
  permalink: "https://buttonpoetry.com/product/button-university-pages-matam-workshop/",
  short_description: "<p><strong>THE SHAPE OF SHADOWS</strong> is a 4-week online writing course</p><p>Sundays in January 2:00pm CT | January 03 &#8211; January 24, 2027<br/>Sundays in June | June 06 &#8211; June 26, 2027</p>",
  description: "<p>Sundays in January | January 03 - January 24, 2027</p>" };
const aly = { slug: "button-university-a-workshop", name: "Button University: Aly Acevedo Workshop",
  permalink: "https://buttonpoetry.com/product/button-university-a-workshop/", short_description: "<p>Sundays in August | August 01 – August 22, 2027</p>" };
const bundle = { slug: "button-university-workshop-bundle", name: "Button University: Workshop Bundle", short_description: "" };
const rudy = { slug: "x", name: "(Recording Only) Button University: Rudy Francisco Workshop", short_description: "July 1 – July 2, 2027" };

test("reads Poetry 101 sessions with titles where the page has them", () => {
  const c = classesFromProducts([p101]);
  assert.equal(c.length, 4);
  assert.deepEqual(c[0], { instructor: "Hailey Tran", date: "2026-12-10", format: POETRY_101_FORMAT,
    url: p101.permalink, title: "The Makings of A Place With Poetry" });
  assert.equal(c[2].title, "");
  assert.ok(plainText("a<br/>b").length === 2);
});

test("reads Button University runs, title and the page's own address", () => {
  const c = classesFromProducts([pages, aly, bundle, rudy]);
  assert.deepEqual(c.map((x) => [x.instructor, x.date]), [["PAGES Matam", "2027-01-03"], ["PAGES Matam", "2027-06-06"], ["Aly Acevedo", "2027-08-01"]]);
  assert.equal(c[0].title, "THE SHAPE OF SHADOWS");
  assert.equal(c[0].format, UNIVERSITY_FORMAT);
  assert.equal(c[2].url, aly.permalink);
});

test("earliest upcoming class per instructor wins", () => {
  const next = nextClassByInstructor(classesFromProducts([p101, pages, aly]), "2026-12-11");
  assert.equal(next.find((c) => c.instructorKey === "pages-matam").date, "2027-01-03");
  assert.equal(next.find((c) => c.instructorKey === "hailey-tran"), undefined);
  assert.equal(next.find((c) => c.instructorKey === "ollie-schminkey").date, "2026-12-17");
});
