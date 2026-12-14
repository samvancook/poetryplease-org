// Automatic past-submitter invite series for contests (Sam, 14 Dec 2026).
//
// When a contest is saved with open and close dates, Poetry Please sets up three
// emails to the contest notice list: an opening invite, a midpoint reminder and a
// last-day reminder. Sam chose (14 Dec 2026) that they send on their own unless a
// contest admin cancels them in Contest Review. Only contests whose opening invite is
// still ahead get a series, so saving a running contest never mails anyone. Dates and links are
// filled in at send time from the live contest, so a deadline extension moves the
// unsent emails and updates their wording.
//
// This file holds only the pure planning and wording logic; Firestore and Mandrill
// wiring live in index.js.

export const CONTEST_TIME_ZONE = "America/Chicago";
export const SERIES_PENDING_STATUSES = ["scheduled"];
// Two pending emails for the same contest closer than this are refused (manual sends).
export const MIN_GAP_BETWEEN_NOTICES_MS = 12 * 3600 * 1000;

export const INVITE_SERIES_STEPS = [
  {
    step: "open",
    label: "Opening invite",
    subject: "The {{shortName}} is here",
    // November's opening email (Madison, 5 Nov) with the dates filled in.
    body: "Hello,\n\nButton Poetry’s {{shortName}} is open {{dateRange}}. Send us one original poem or excerpt of {{maxCharacters}} characters or fewer, including spaces, punctuation, and any title. Entry is free.\n\nSubmit your poem:\n{{submitLink}}\n\nWe’d love to read what you make.\n\nButton Poetry",
  },
  {
    step: "midpoint",
    label: "Midpoint reminder",
    subject: "There’s still time to enter the {{shortName}}",
    // Built from November's last-day email.
    body: "Hi {{firstName}},\n\nThank you for sharing your work with us last time. Button Poetry’s {{shortName}} is open until {{closesOn}} at {{closeTime}}.\n\nHave a poem of {{maxCharacters}} characters or fewer? We’d love to read it. Entry is free.\n\nSubmit your poem:\n{{submitLink}}\n\nThank you,\nButton Poetry",
  },
  {
    step: "lastDay",
    label: "Last-day reminder",
    subject: "Last day to send us your short poem",
    // November's last-day email (Madison, 9 Nov) with the month and time filled in.
    body: "Hi {{firstName}},\n\nThank you for sharing your work with us last time. Our {{shortName}} closes tonight at {{closeTime}}.\n\nHave a poem of {{maxCharacters}} characters or fewer? We’d love to read it. Entry is free.\n\nSubmit your poem:\n{{submitLink}}\n\nThank you,\nButton Poetry",
  },
];

export const NOTICE_VARIABLES = ["firstName", "programName", "titles", "shortName", "dateRange",
  "opensOn", "closesOn", "closeTime", "maxCharacters", "submitLink"];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
  "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value.toDate === "function") return value.toDate();
  if (typeof value === "object" && Number.isFinite(value._seconds)) return new Date(value._seconds * 1000);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// Wall-clock parts of a moment in Central time.
export function centralParts(date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: CONTEST_TIME_ZONE, year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", hourCycle: "h23",
  }).formatToParts(date).filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)]));
  return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour % 24, minute: parts.minute };
}

// The moment when Central wall-clock time reads year-month-day hour:minute.
export function centralWallTime(year, month, day, hour, minute = 0) {
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let guess = target + 6 * 3600 * 1000;
  for (let i = 0; i < 3; i += 1) {
    const p = centralParts(new Date(guess));
    const seen = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    guess += target - seen;
  }
  return new Date(guess);
}

function dayNumber(p) { return Math.round(Date.UTC(p.year, p.month - 1, p.day) / 86400000); }
function fromDayNumber(n) {
  const d = new Date(n * 86400000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() };
}

// A contest that closes at exactly midnight Central ends on the day before.
function lastDayOf(closesAt) {
  const p = centralParts(closesAt);
  const n = dayNumber(p);
  return p.hour === 0 && p.minute === 0 ? n - 1 : n;
}

export function contestShortName(name) {
  const cleaned = String(name || "").replace(/^Button Poetry[’']s\s+/i, "").replace(/\b20\d\d\s+/, "").trim();
  return cleaned || "contest";
}

function formatTime(date) {
  const p = centralParts(date);
  if (p.hour === 0 && p.minute === 0) return "midnight Central";
  const hour12 = p.hour % 12 || 12;
  return hour12 + ":" + String(p.minute).padStart(2, "0") + " " + (p.hour < 12 ? "a.m." : "p.m.") + " Central";
}

function formatDay(n) {
  const d = fromDayNumber(n);
  return WEEKDAYS[d.weekday] + ", " + MONTHS[d.month - 1] + " " + d.day;
}

function formatRange(openDay, lastDay) {
  const a = fromDayNumber(openDay);
  const b = fromDayNumber(lastDay);
  if (openDay === lastDay) return MONTHS[a.month - 1] + " " + a.day;
  if (a.month === b.month) return MONTHS[a.month - 1] + " " + a.day + "–" + b.day;
  return MONTHS[a.month - 1] + " " + a.day + "–" + MONTHS[b.month - 1] + " " + b.day;
}

export function contestSubmitLink(programId, step) {
  const campaign = String(programId || "").replace(/-[0-9a-f]{8}$/, "").replace(/^button-poetry-s-/, "")
    .replace(/[^a-z0-9]+/gi, "_").slice(0, 60) + "_" + (step || "notice");
  return "https://poetryplease.org/contest-submit.html?program=" + encodeURIComponent(programId) +
    "&utm_source=poetryplease&utm_medium=email&utm_campaign=" + encodeURIComponent(campaign.toLowerCase());
}

// Values for the {{...}} placeholders, read from the live contest record.
export function contestNoticeVariables(program = {}, programId = "", step = "notice") {
  const opensAt = toDate(program.opensAt);
  const closesAt = toDate(program.closesAt);
  const openDay = opensAt ? dayNumber(centralParts(opensAt)) : null;
  const lastDay = closesAt ? lastDayOf(closesAt) : null;
  return {
    programName: String(program.name || programId),
    shortName: contestShortName(program.name || programId),
    dateRange: openDay != null && lastDay != null ? formatRange(openDay, lastDay) : "",
    opensOn: openDay != null ? formatDay(openDay) : "",
    closesOn: lastDay != null ? formatDay(lastDay) : "",
    closeTime: closesAt ? formatTime(closesAt) : "",
    maxCharacters: String(program.shortFormRules ? 250 : (Number(program.maxCharacters) || 250)),
    submitLink: contestSubmitLink(programId, step),
  };
}

export function renderContestNotice(template, variables) {
  return String(template || "").replace(/{{\s*([A-Za-z]+)\s*}}/g, (match, key) =>
    (NOTICE_VARIABLES.includes(key) && variables[key] != null ? String(variables[key]) : match));
}

export function unknownNoticeVariables(text) {
  return [...String(text || "").matchAll(/{{\s*([^{}]*?)\s*}}/g)].map((m) => m[1])
    .filter((key) => !NOTICE_VARIABLES.includes(key));
}

// When each email of the series should go out, or [] if the contest has no dates.
export function planInviteSeries(program = {}) {
  const opensAt = toDate(program.opensAt);
  const closesAt = toDate(program.closesAt);
  if (!opensAt || !closesAt || closesAt <= opensAt) return [];
  const openDay = dayNumber(centralParts(opensAt));
  const lastDay = lastDayOf(closesAt);
  const at = (n, hour) => { const d = fromDayNumber(n); return centralWallTime(d.year, d.month, d.day, hour); };
  const plan = [];
  const latest = closesAt.getTime() - 2 * 3600 * 1000;
  const openAt = new Date(Math.max(opensAt.getTime(), at(openDay, 9).getTime()));
  if (openAt.getTime() < latest) plan.push({ step: "open", sendAt: openAt });
  if (lastDay - openDay >= 2) {
    const mid = openDay + Math.floor((lastDay - openDay) / 2);
    plan.push({ step: "midpoint", sendAt: at(mid, 10) });
  }
  if (lastDay > openDay) {
    const lastAt = at(lastDay, 10);
    if (lastAt.getTime() < latest) plan.push({ step: "lastDay", sendAt: lastAt });
  }
  return plan;
}

function stepOf(step) { return INVITE_SERIES_STEPS.find((row) => row.step === step); }

// Decide what to create, move or cancel so the stored series matches the contest.
// existing: [{ id, seriesStep, status, sendAt, sendAtLocked }] for this contest's series.
// state: the contest's series record ({ canceled }) or null.
// Returns { creates, updates, cancels } without touching anything.
export function syncInviteSeries({ program = {}, existing = [], state = null, now = Date.now() }) {
  const creates = [];
  const updates = [];
  const cancels = [];
  // Emails canceled only because the whole series or the contest was switched off come
  // back if it is switched on again.
  if (state?.canceled !== true) {
    existing = existing.filter((row) => !(row.status === "canceled" &&
      ["series_canceled", "contest_not_open"].includes(row.cancelReason)));
  }
  const pending = existing.filter((row) => SERIES_PENDING_STATUSES.includes(row.status));
  const closesAt = toDate(program.closesAt);
  const inactive = program.acceptingSubmissions !== true || state?.canceled === true ||
    !closesAt || closesAt.getTime() <= now;
  if (inactive) {
    const reason = state?.canceled ? "series_canceled" : "contest_not_open";
    for (const row of pending) cancels.push({ id: row.id, reason });
    return { creates, updates, cancels };
  }
  const plan = planInviteSeries(program);
  const planned = new Map(plan.map((row) => [row.step, row]));
  // A series is only started for a contest whose opening invite is still ahead, so
  // saving a contest that is already running never mails anyone by surprise.
  const started = existing.length > 0 || state != null;
  if (!started && !(planned.get("open")?.sendAt.getTime() > now + 60 * 1000)) {
    return { creates, updates, cancels };
  }
  for (const row of plan) {
    const current = existing.find((doc) => doc.seriesStep === row.step);
    const iso = row.sendAt.toISOString();
    if (!current) {
      if (row.sendAt.getTime() > now + 60 * 1000) {
        const template = stepOf(row.step);
        creates.push({ seriesStep: row.step, sendAt: iso, subject: template.subject, body: template.body,
          status: "scheduled" });
      }
      continue;
    }
    if (!SERIES_PENDING_STATUSES.includes(current.status) || current.sendAtLocked) continue;
    if (row.sendAt.getTime() <= now) {
      // A date change put this email in the past; don't let it fire late.
      cancels.push({ id: current.id, reason: "send_time_passed" });
    } else if (current.sendAt !== iso) {
      updates.push({ id: current.id, sendAt: iso });
    }
  }
  for (const row of pending) {
    if (!planned.has(row.seriesStep)) cancels.push({ id: row.id, reason: "step_no_longer_fits_dates" });
  }
  return { creates, updates, cancels };
}

// Whether an automatic series email may still go out for this contest right now.
export function seriesSendBlocked(program, now = Date.now()) {
  if (!program || program.acceptingSubmissions !== true) return "contest_not_accepting";
  const opensAt = toDate(program.opensAt);
  const closesAt = toDate(program.closesAt);
  if (opensAt && opensAt.getTime() > now) return "contest_not_open_yet";
  if (closesAt && closesAt.getTime() <= now) return "contest_closed";
  return "";
}

export function seriesStepLabel(step) { return stepOf(step)?.label || ""; }

function escapeHtmlText(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// One-click unsubscribe link for a contest notice (notice id + its random token).
export function contestUnsubscribeUrl(noticeId, token) {
  return "https://poetryplease.org/api/contestUnsubscribe?n=" + encodeURIComponent(noticeId) + "&t=" + encodeURIComponent(token);
}

// HTML for a contest notification email. With unsubscribeUrl, the footer also links to it.
// promoLines (contest-promos.js) turn "Text Link text: url" lines into real links.
export function renderContestNotificationHtml(body, unsubscribeUrl = "", promoLines = []) {
  const lines = String(body).split(/\n+/).map((line) => line.trim()).filter(Boolean)
    .filter((line) => !/^Manage contest notifications:/.test(line));
  const content = lines.map((line) => {
    if (/^https:\/\/poetryplease\.org\/contest-submit\.html\?/.test(line)) {
      const url = escapeHtmlText(line);
      return '<p style="margin:24px 0"><a href="' + url +
        '" style="display:inline-block;background:#28666b;color:#fff;text-decoration:none;padding:14px 22px;border-radius:8px;font-weight:700">Submit your poem</a></p>';
    }
    const promo = (promoLines || []).find((row) => row.url && line.endsWith(row.url));
    if (promo) {
      const open = '<a href="' + escapeHtmlText(promo.url) + '" style="color:#28666b;font-weight:700">';
      // No link words: the whole sentence is the link.
      return '<p style="margin:0 0 16px;line-height:1.65">' + (promo.linkText
        ? escapeHtmlText(promo.text) + ' ' + open + escapeHtmlText(promo.linkText) + '</a>'
        : open + escapeHtmlText(promo.text) + '</a>') + '</p>';
    }
    return '<p style="margin:0 0 16px;line-height:1.65">' + escapeHtmlText(line) + '</p>';
  }).join("");
  return '<!doctype html><html><body style="margin:0;background:#f8f5ee;color:#211e1a;font-family:Arial,sans-serif">' +
    '<div style="max-width:580px;margin:0 auto;padding:36px 24px">' +
    '<div style="font-family:Georgia,serif;font-size:28px;margin-bottom:24px">Poetry, Please</div>' +
    '<div style="background:#fff;border:1px solid #e6ded1;border-radius:12px;padding:28px">' + content +
    '</div><p style="color:#666;font-size:13px;line-height:1.5;margin-top:22px">Manage contest notifications: ' +
    '<a href="https://poetryplease.org/my-submissions.html" style="color:#28666b">Your account</a>' +
    (unsubscribeUrl ? ' · <a href="' + escapeHtmlText(unsubscribeUrl) + '" style="color:#28666b">Unsubscribe from contest emails</a>' : "") +
    '</p></div></body></html>';
}
