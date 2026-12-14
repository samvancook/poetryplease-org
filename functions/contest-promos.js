// Staff-managed "other submission" links shown to contest entrants (Contest Builder >
// "Links to our other submissions"). One stored list; each line says where it shows and
// can have an end date so a timed promo (for example the Chapbook Contest) turns itself off.
// Stored in Firestore systemState/contestPromos. Read at render/send time, so an edit
// changes every unsent email and every page without a deploy.

export const CONTEST_PROMO_DOC = "contestPromos";
export const CONTEST_PROMO_PLACES = ["emails", "submitPage", "thankYou", "mySubmissions"];
export const CONTEST_PROMO_PLACE_LABELS = {
  emails: "Contest emails (invites, reminders, results)",
  submitPage: "Contest submit page",
  thankYou: "Thank-you screen after submitting",
  mySubmissions: "My Submissions page",
};
const MAX_LINES = 8;

// Wording and links from Button Poetry's own pages and the November results emails.
export const DEFAULT_CONTEST_PROMO_LINES = [
  {
    id: "other-submissions",
    text: "Check out our other submission opportunities.",
    linkText: "",
    url: "https://buttonpoetry.com/submissions/",
    endsAt: null,
    enabled: true,
    places: [...CONTEST_PROMO_PLACES],
  },
  {
    id: "chapbook-2026",
    text: "Our 2026 Chapbook Contest is open until January 4.",
    linkText: "Check out our Submittable page for more information",
    url: "https://buttonpoetry.submittable.com/submit/370391/2026-button-poetry-chapbook-contest",
    // End of January 4, 2027 in Central time.
    endsAt: "2027-01-05T05:59:00.000Z",
    enabled: true,
    places: [...CONTEST_PROMO_PLACES],
  },
];

function cleanText(value, max) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function validUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

// Returns the cleaned list, or null if anything is invalid.
export function validateContestPromoLines(input) {
  if (!Array.isArray(input) || input.length > MAX_LINES) return null;
  const seen = new Set();
  const lines = [];
  for (const row of input) {
    if (!row || typeof row !== "object") return null;
    const text = cleanText(row.text, 240);
    const linkText = cleanText(row.linkText, 120);
    const url = validUrl(row.url);
    if (!text || !url) return null;
    let id = cleanText(row.id, 60).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
    if (!id) id = "line-" + (lines.length + 1);
    if (seen.has(id)) return null;
    seen.add(id);
    let endsAt = null;
    if (row.endsAt) {
      const when = new Date(row.endsAt);
      if (Number.isNaN(when.getTime())) return null;
      endsAt = when.toISOString();
    }
    const places = Array.isArray(row.places) ? CONTEST_PROMO_PLACES.filter((place) => row.places.includes(place)) : [];
    lines.push({ id, text, linkText, url, endsAt, enabled: row.enabled !== false, places });
  }
  return lines;
}

// The stored list, or the defaults when nothing has been saved yet.
export function contestPromoLines(stored) {
  return Array.isArray(stored?.lines) ? (validateContestPromoLines(stored.lines) || []) : DEFAULT_CONTEST_PROMO_LINES;
}

// Lines that should show in one place right now.
export function activeContestPromoLines(lines, place, now = Date.now()) {
  return (lines || []).filter((row) => row.enabled !== false && row.places?.includes(place) &&
    (!row.endsAt || Date.parse(row.endsAt) > now));
}

// Plain-text block for an email body. Skips a line whose link or sentence the email already has, so a
// saved template that already mentions the Chapbook Contest doesn't say it twice.
export function contestPromoEmailText(lines, body = "") {
  return (lines || []).filter((row) => !String(body).includes(row.url) && !String(body).includes(row.text))
    .map((row) => row.linkText ? row.text + " " + row.linkText + ": " + row.url : row.text.replace(/[.:]$/, "") + ": " + row.url)
    .join("\n\n");
}

export function appendContestPromos(body, lines) {
  const block = contestPromoEmailText(lines, body);
  if (!block) return body;
  // Put the lines before the sign-off ("The Button Poetry Team", "All the Best,"...), if there is one.
  const parts = String(body).split(/\n\n/);
  const last = parts[parts.length - 1] || "";
  const signOff = parts.length > 1 && last.length <= 80 && !/https?:\/\//.test(last) && !/[.!?]$/.test(last.trim());
  if (signOff) return [...parts.slice(0, -1), block, last].join("\n\n");
  return body + "\n\n" + block;
}

// For a page: only what the browser needs.
export function publicContestPromoLines(lines, now = Date.now()) {
  return Object.fromEntries(CONTEST_PROMO_PLACES.filter((place) => place !== "emails").map((place) => [place,
    activeContestPromoLines(lines, place, now).map(({ id, text, linkText, url }) => ({ id, text, linkText, url }))]));
}
