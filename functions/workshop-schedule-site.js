// Each instructor's next class, read from the public "Writing Workshops" category on buttonpoetry.com
// (Sam, 2026-12-09: "skip the sheet and check the workshops category on the site"; only real, current
// workshops are public). Read through the shop's public Store API, which lists published, visible
// products only, once a day.
//   Button Up: Poetry 101 page: one line per session, "12/10/2026 – Hailey Tran"; this month's sessions
//     also carry a title in the long description, "12/10/2026 - Hailey Tran - The Makings of ... - ...".
//   Button University pages: "Button University: Jalen Eutsey Workshop", dates like
//     "January 2 – January 23, 2027" (a page can list two runs), title in <strong>…</strong> "is a 4-week".
import { instructorKey } from "./workshop-clips.js";

export const WORKSHOPS_STORE_API = "https://buttonpoetry.com/wp-json/wc/store/v1/products?category=2172&per_page=100";
export const POETRY_101_FORMAT = "Button Up: Poetry 101";
export const UNIVERSITY_FORMAT = "Button University (4-week)";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n) => String(n).padStart(2, "0");
const decode = (s) => String(s || "").replace(/&#8211;|&ndash;/g, "–").replace(/&#8217;|&rsquo;/g, "’")
  .replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
export const plainText = (html) => decode(String(html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li)>/gi, "\n")
  .replace(/<[^>]+>/g, "")).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

export function poetry101Classes(product) {
  const titles = new Map();
  for (const line of plainText(product.description)) {
    const m = line.match(/^(\d{2})\/(\d{2})\/(\d{4})\s*[-–]\s*(.+?)\s+[-–]\s+(.+?)\s+[-–]\s+/);
    if (m) titles.set(`${m[3]}-${m[1]}-${m[2]}|${instructorKey(m[4])}`, m[5].trim());
  }
  const out = [];
  for (const line of plainText(product.short_description)) {
    const m = line.match(/^(\d{2})\/(\d{2})\/(\d{4})\s*[-–]\s*(.+)$/);
    if (!m) continue;
    const instructor = m[4].trim();
    const date = `${m[3]}-${m[1]}-${m[2]}`;
    out.push({ instructor, date, format: POETRY_101_FORMAT, url: product.permalink,
      title: titles.get(`${date}|${instructorKey(instructor)}`) || "" });
  }
  return out;
}

export function universityClasses(product) {
  const name = decode(product.name).match(/^Button University:\s*(.+?)(?:\s+Workshop)?\s*$/i);
  if (!name || /bundle|template|recording/i.test(product.name)) return [];
  const instructor = name[1].trim();
  const text = plainText(`${product.short_description || ""}\n${product.description || ""}`).join("\n");
  const titleMatch = String(product.short_description || "").match(/<strong>([^<]+)<\/strong>\s*is a \d+-week/i);
  const title = titleMatch ? decode(titleMatch[1]).trim() : "";
  const seen = new Set();
  const out = [];
  const re = /\b([A-Z][a-z]{2,8})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\s*[–-]\s*[A-Z][a-z]{2,8}\.?\s+\d{1,2}(?:st|nd|rd|th)?,\s*(\d{4})/g;
  for (const m of text.matchAll(re)) {
    const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    if (month < 0) continue;
    const date = `${m[3]}-${pad(month + 1)}-${pad(m[2])}`;
    if (seen.has(date)) continue;
    seen.add(date);
    out.push({ instructor, date, format: UNIVERSITY_FORMAT, url: product.permalink, title });
  }
  return out;
}

export function classesFromProducts(products = []) {
  return products.flatMap((p) => (/poetry-101/.test(p.slug || "") ? poetry101Classes(p) : universityClasses(p)));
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
