// Read-only look at the Mandrill (Mailchimp Transactional) account: account state, and what happened
// to the December 2026 contest invite (tag poetry-please-contest-notification) after Mailchimp
// suspended sending on 2026-12-14 ~22:19Z for bulk mail. Prints counts only, never addresses.
//   MANDRILL_KEY=... node mandrill_status.js
const API = "https://mandrillapp.com/api/1.0/";
async function call(path, body = {}) {
  const res = await fetch(API + path, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ key: process.env.MANDRILL_KEY, ...body }), signal: AbortSignal.timeout(30000) });
  const json = await res.json().catch(() => ({}));
  return res.ok ? json : { error: json?.message || res.status, name: json?.name };
}
const pick = (row) => row && !row.error ? { time: row.time, sent: row.sent, hard_bounces: row.hard_bounces,
  soft_bounces: row.soft_bounces, rejects: row.rejects, complaints: row.complaints, unsubs: row.unsubs,
  opens: row.opens, unique_opens: row.unique_opens, clicks: row.clicks, unique_clicks: row.unique_clicks } : row;

async function run() {
  if (!process.env.MANDRILL_KEY) throw new Error("mandrill_key_missing");
  const out = {};
  const user = await call("users/info");
  out.account = user.error ? user : { reputation: user.reputation, hourly_quota: user.hourly_quota, backlog: user.backlog,
    today: pick(user.stats?.today), last_7_days: pick(user.stats?.last_7_days) };
  out.ping = await call("users/ping2");
  for (const tag of ["poetry-please-contest-notification", "poetry-please-author-invite", "poetry-please-contest-notification-test"]) {
    const info = await call("tags/info", { tag });
    const series = await call("tags/time-series", { tag });
    out[tag] = { total: pick(info), lastHours: Array.isArray(series) ? series.slice(-10).map(pick) : series };
  }
  // State of messages Mandrill holds for the invite, by state (sent / bounced / rejected / queued ...).
  const found = await call("messages/search", { query: "tags:poetry-please-contest-notification",
    date_from: "2026-12-14", date_to: "2026-12-16", limit: 1000 });
  if (Array.isArray(found)) {
    out.searchSample = { returned: found.length, byState: found.reduce((a, m) => ({ ...a, [m.state]: (a[m.state] || 0) + 1 }), {}),
      byRejectReason: found.reduce((a, m) => (m.reject_reason ? { ...a, [m.reject_reason]: (a[m.reject_reason] || 0) + 1 } : a), {}),
      byHour: found.reduce((a, m) => { const h = new Date(m.ts * 1000).toISOString().slice(0, 13); a[h] = a[h] || {}; a[h][m.state] = (a[h][m.state] || 0) + 1; return a; }, {}) };
  } else out.searchSample = found;
  // One fresh test to Sam is NOT sent here: sending is what is suspended. Read-only.
  console.log(JSON.stringify(out, null, 2));
}
run().catch((err) => { console.error(err); process.exit(1); });
