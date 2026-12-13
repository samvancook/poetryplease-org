// Workshop clips: short teaching moments cut from Button workshops (Button Up:
// Poetry 101 and the multi-week courses). They are ordinary VV docs in the
// `videos` collection, marked with contentType "workshop_clip" and a `workshop`
// object holding the teaching notes. The lane link is sourceEvent
// "Workshop Clips" (`/app?event=Workshop%20Clips`).
//
// Each instructor's next class lives in one document,
// systemState/workshopSchedule, so a schedule refresh is one write and never
// touches the clips. Handoff: "HANDOFF — Add a workshop clips lane with
// teaching metadata — Poetry Please — 2026-12-02" (Drive).

export const WORKSHOP_CONTENT_TYPE = "workshop_clip";
export const WORKSHOP_EVENT = "Workshop Clips";
export const WORKSHOP_EVENT_LABEL = "Workshop clip";
export const WORKSHOP_SCHEDULE_DOC_ID = "workshopSchedule";
export const WORKSHOPS_PAGE_URL = "https://buttonpoetry.com/products/workshops/";

const text = (value, max = 2000) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value, max = 12) => (Array.isArray(value) ? value : String(value ?? "").split(";"))
  .map((entry) => text(entry, 200)).filter(Boolean).slice(0, max);
const isoDate = (value) => (/^\d{4}-\d{2}(-\d{2})?$/.test(text(value)) ? text(value) : "");

export function instructorKey(name) {
  return text(name).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// The catalog's performer key (BPF-#####) for the instructor, from the catalog's
// crosswalks/workshop-clip-keys.csv. Anything else is dropped.
export function performerKey(value) {
  const key = text(value, 20).toUpperCase();
  return /^BPF-\d{5}$/.test(key) ? key : "";
}

// Only https links to buttonpoetry.com are allowed on the class button.
export function safeClassUrl(value) {
  try {
    const url = new URL(text(value));
    const host = url.hostname.replace(/^www\./, "");
    return url.protocol === "https:" && host === "buttonpoetry.com" ? url.href : "";
  } catch {
    return "";
  }
}

// The teaching notes stored on a clip. Unknown keys are dropped.
export function normalizeWorkshopMeta(input = {}) {
  if (!input || typeof input !== "object") return null;
  const instructor = text(input.instructor, 120);
  if (!instructor) return null;
  return {
    instructor,
    instructorKey: instructorKey(input.instructorKey || instructor),
    performerKey: performerKey(input.performerKey),
    workshopTitle: text(input.workshopTitle, 200),
    sessionDate: isoDate(input.sessionDate),
    lessonSummary: text(input.lessonSummary, 600),
    promptText: text(input.promptText, 600),
    hookLine: text(input.hookLine, 300),
    craftTags: list(input.craftTags),
    referencedWorks: list(input.referencedWorks),
    lengthBand: text(input.lengthBand, 20),
    studentCheck: text(input.studentCheck, 300),
    careFlags: list(input.careFlags),
    batch: text(input.batch, 60),
    notesSource: text(input.notesSource, 120),
  };
}

export function normalizeWorkshopSchedule(input = {}) {
  const out = {};
  const entries = Array.isArray(input) ? input : Object.values(input || {});
  for (const entry of entries) {
    const key = instructorKey(entry?.instructorKey || entry?.instructor);
    const date = isoDate(entry?.date);
    if (!key || !date) continue;
    out[key] = {
      instructor: text(entry.instructor, 120),
      date,
      format: text(entry.format, 80),
      title: text(entry.title, 200),
      url: safeClassUrl(entry.url),
    };
  }
  return out;
}

export function isWorkshopClip(item = {}) {
  if (text(item.contentType) === WORKSHOP_CONTENT_TYPE) return true;
  if (text(item.sourceEvent) === WORKSHOP_EVENT) return true;
  return /vertical workshop (excerpt|shortform)/i.test(`${item.eventReleaseCatalog || ""} ${item.releaseCatalog || ""} ${item.id || ""}`);
}

// The instructor's next class, if it has not happened yet. `today` is an ISO
// date in Central time (when Button's classes are listed).
export function upcomingClass(schedule = {}, key = "", today = "") {
  const next = schedule?.[key];
  if (!next?.date || (today && next.date < today)) return null;
  return next;
}

export function centralDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(now);
}

const PERFORMANCE_TYPES = new Set(["VV", "YT"]);

// Up to `limit` performance videos by the instructor, most viewed first.
export function instructorPerformances(item = {}, all = [], limit = 2) {
  const author = text(item.author).toLowerCase();
  if (!author) return [];
  return all
    .filter((other) => text(other.author).toLowerCase() === author
      && PERFORMANCE_TYPES.has(text(other.imageType).toUpperCase())
      && !isWorkshopClip(other))
    .sort((a, b) => (Number(b.socialViews || 0) - Number(a.socialViews || 0))
      || text(a.title).localeCompare(text(b.title)))
    .slice(0, limit);
}

// What a reader sees in a clip's Info: the lesson, the prompt and a class button.
export function publicWorkshopInfo(item = {}, { schedule = {}, today = "" } = {}) {
  const meta = normalizeWorkshopMeta(item.workshop || {});
  if (!meta) return null;
  const next = upcomingClass(schedule, meta.instructorKey, today);
  return {
    instructor: meta.instructor,
    workshopTitle: meta.workshopTitle,
    sessionDate: meta.sessionDate,
    lessonSummary: meta.lessonSummary,
    promptText: meta.promptText,
    hookLine: meta.hookLine,
    craftTags: meta.craftTags,
    nextClass: next ? { date: next.date, format: next.format, title: next.title } : null,
    classUrl: (next && next.url) || WORKSHOPS_PAGE_URL,
  };
}

// The fields a backfill may set on an existing clip. Everything else on the
// doc (media, votes, book, catalog) is left alone.
export function workshopBackfillFields(update = {}) {
  const workshop = normalizeWorkshopMeta(update.workshop);
  if (!workshop) throw new Error("missing_workshop_meta");
  const fields = {
    contentType: WORKSHOP_CONTENT_TYPE,
    workshop,
    sourceEvent: WORKSHOP_EVENT,
    sourceEventLabel: WORKSHOP_EVENT_LABEL,
  };
  if (["related", "none"].includes(text(update.bookRelation))) fields.bookRelation = text(update.bookRelation);
  return fields;
}
