// Builds each instructor's next class from the "2027 Workshop Planning" sheet (Sam's ask, 2026-12-09:
// every workshop clip links to the instructor's next class, refreshed on a schedule).
//   Tab "Button 101 Confirmed Course Info":  Intructor | Quarter | Date (M/D/YYYY) | ... | Title
//   Tab "Multi-Week Confirmed Course Info":  Dates ("Saturdays Jan 2nd - Jan 23") | Intructor | Quarter | Title
// Button Up: Poetry 101 classes share one page. Button University courses each have their own page;
// known pages are listed below (from the 2026-12-09 starter table), others are looked up by the usual
// address and fall back to the workshops page.
import { instructorKey, WORKSHOPS_PAGE_URL } from "./workshop-clips.js";

export const PLANNING_SHEETS = [{ id: "1BexwF1o1ybYzaC71jrpxYS3KCyIVK3FQr7ovYqK7j84", year: 2027 }];
export const POETRY_101_URL = "https://buttonpoetry.com/product/button-up-poetry-101/";
export const POETRY_101_FORMAT = "Button Up: Poetry 101";
export const UNIVERSITY_FORMAT = "Button University (4-week)";
// Pages whose address doesn't follow button-university-<name>-workshop.
export const UNIVERSITY_PAGES = {
  "chelsea-guevara": "https://buttonpoetry.com/product/button-university-chelsea-guavera-workshop/",
  "michael-lee-vikre": "https://buttonpoetry.com/product/button-university-michael-lee-workshop/",
};
export const universityGuess = (key) => UNIVERSITY_PAGES[key] || `https://buttonpoetry.com/product/button-university-${key}-workshop/`;

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, "0");
const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
// "NajyaWilliams" -> "Najya Williams"
export const cleanName = (v) => clean(v).replace(/([a-z])([A-Z])/g, "$1 $2");

export function parseSlashDate(value) {
  const m = clean(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${pad(m[1])}-${pad(m[2])}` : "";
}

// "Saturdays Jan 2nd - Jan 23" -> first day; year comes from the sheet.
export function parseRangeStart(value, year) {
  const m = clean(value).match(/^[A-Za-z]+days?\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})/);
  if (!m || !MONTHS[m[1].toLowerCase()]) return "";
  return `${year}-${pad(MONTHS[m[1].toLowerCase()])}-${pad(m[2])}`;
}

const headerIndex = (header, name) => header.findIndex((h) => clean(h).toLowerCase().replace(/^intructor$/, "instructor") === name);

// rows101 / rowsMulti: arrays of rows including the header row.
export function classesFromSheet({ rows101 = [], rowsMulti = [], year }) {
  const out = [];
  if (rows101.length) {
    const [h, ...rows] = rows101;
    const iName = headerIndex(h, "instructor"), iDate = headerIndex(h, "date"), iTitle = headerIndex(h, "title");
    for (const r of rows) {
      const instructor = cleanName(r[iName]);
      const date = parseSlashDate(r[iDate]);
      if (instructor && date) out.push({ instructor, date, title: clean(r[iTitle]), format: POETRY_101_FORMAT, url: POETRY_101_URL });
    }
  }
  if (rowsMulti.length) {
    const [h, ...rows] = rowsMulti;
    const iDates = headerIndex(h, "dates"), iName = headerIndex(h, "instructor"), iTitle = headerIndex(h, "title");
    for (const r of rows) {
      const instructor = cleanName(r[iName]);
      const date = parseRangeStart(r[iDates], year);
      if (instructor && date) out.push({ instructor, date, title: clean(r[iTitle]), format: UNIVERSITY_FORMAT,
        url: universityGuess(instructorKey(instructor)) });
    }
  }
  return out;
}

// Earliest class on or after today for each instructor.
export function nextClassByInstructor(classes, today) {
  const best = {};
  for (const c of classes) {
    if (c.date < today) continue;
    const key = instructorKey(c.instructor);
    if (!best[key] || c.date < best[key].date) best[key] = { ...c, instructorKey: key };
  }
  return Object.values(best).sort((a, b) => a.instructorKey.localeCompare(b.instructorKey));
}

// University pages that don't answer 200 fall back to the workshops page.
export async function checkUniversityPages(entries, fetcher = fetch) {
  const seen = new Map();
  for (const e of entries) {
    if (e.format !== UNIVERSITY_FORMAT) continue;
    if (!seen.has(e.url)) {
      let ok = false;
      try {
        const res = await fetcher(e.url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(15000) });
        ok = res.status === 200;
      } catch { ok = false; }
      seen.set(e.url, ok);
    }
    if (!seen.get(e.url)) { e.pageMissing = e.url; e.url = WORKSHOPS_PAGE_URL; }
  }
  return entries;
}
