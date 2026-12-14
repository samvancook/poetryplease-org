// Past contest submitters who entered before Poetry Please (old Google Form contests),
// kept in Firestore `contestPastSubmitters` so the contest tool's "Scheduled contest
// notifications" can mail them alongside Poetry Please entrants (Sam, 2026-12-14:
// "put my past short form contest submitters in to my short form contest tool").
//
// Doc id: same hash as contestNotificationPreferences (sha256(email) first 40 hex).
// Fields: email, firstName, group ("recent" = last entered 2024-2026, "older" = 2018-2021), latestContest,
// importTag, importedAt. Opt-outs and "already entered" work exactly as for entrants.
import { constants, createCipheriv, createDecipheriv, createHash, generateKeyPairSync, privateDecrypt, publicEncrypt, randomBytes } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";

export const PAST_SUBMITTERS_COLLECTION = "contestPastSubmitters";
export const PAST_SUBMITTER_GROUPS = ["recent", "older"]; // last entered 2024-2026 vs 2018-2021

const norm = (value) => String(value || "").trim().replace(/\s+/g, " ").toLowerCase();
const validEmail = (email) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);

export function pastSubmitterDocId(email) {
  return createHash("sha256").update(norm(email)).digest("hex").slice(0, 40);
}

// The contest tool's audience: earlier contests' Poetry Please entrants plus imported
// past submitters, minus contest-notification opt-outs, minus anyone already entered here.
// Year someone last entered: a Firestore timestamp / ISO date for PP entrants, or a label
// like "2020 Short Form" / "2025-02 Valentine" for past submitters. Unknown = 0.
export function entryYearOf(value) {
  if (value && typeof value.toDate === "function") return value.toDate().getUTCFullYear();
  if (value && Number.isFinite(value._seconds)) return new Date(value._seconds * 1000).getUTCFullYear();
  const match = String(value || "").match(/\b(20\d\d)\b/);
  return match ? Number(match[1]) : 0;
}

// One batch of a scheduled email (Sam, 2026-12-14: "send out say the first set of 10k" with
// the priorities first). Newest entrants first; minEntryYear drops older ones; maxRecipients caps
// the batch; anyone already sent an email with the same waveKey (an earlier batch) is skipped.
// A schedule without these fields keeps the old behaviour: the whole audience.
export function selectScheduleBatch(recipients, schedule = {}, alreadyInWave = new Set()) {
  const minYear = Number(schedule.minEntryYear) || 0;
  const max = Number(schedule.maxRecipients) || 0;
  if (!minYear && !max && !schedule.waveKey) return recipients;
  const eligible = recipients.filter((row) => (row.entryYear || 0) >= minYear && !alreadyInWave.has(row.email))
    .sort((a, b) => (b.entryYear || 0) - (a.entryYear || 0) || a.email.localeCompare(b.email));
  return max > 0 ? eligible.slice(0, max) : eligible;
}

export function buildContestNotificationAudience(programId, entrants = [], optOutEmails = [], pastSubmitters = []) {
  const optedOut = new Set(optOutEmails.map(norm));
  const alreadyEntered = new Set(entrants.filter((row) => row.submissionProgramId === programId).map((row) => norm(row.email)));
  const byEmail = new Map();
  for (const row of entrants) {
    if (row.submissionProgramId === programId) continue;
    const email = norm(row.email);
    if (!validEmail(email)) continue;
    const year = entryYearOf(row.createdAt);
    const known = byEmail.get(email);
    if (!known) byEmail.set(email, {
      email, firstName: String(row.firstName || "").trim().replace(/\s+/g, " ").slice(0, 80) || "there", entryYear: year,
    });
    else if (year > known.entryYear) known.entryYear = year;
  }
  const entrantCount = byEmail.size;
  for (const row of pastSubmitters) {
    const email = norm(row.email);
    if (!validEmail(email) || byEmail.has(email)) continue;
    byEmail.set(email, { email, firstName: String(row.firstName || "").trim().slice(0, 80) || "there",
      entryYear: entryYearOf(row.latestContest) });
  }
  const recipients = [...byEmail.values()].filter((row) => !optedOut.has(row.email) && !alreadyEntered.has(row.email))
    .sort((a, b) => a.email.localeCompare(b.email));
  return { recipients, priorSubmitterCount: byEmail.size, pastSubmitterCount: byEmail.size - entrantCount,
    optedOutCount: [...byEmail.keys()].filter((email) => optedOut.has(email)).length,
    alreadyEnteredCount: [...byEmail.keys()].filter((email) => alreadyEntered.has(email)).length };
}

// Import payload: gzip JSON rows, AES-256-GCM, base64 "iv.tag.data". The repo is public,
// so the list only ever travels encrypted; the key is the CONTEST_PAST_SUBMITTERS_KEY
// GitHub secret (64 hex chars).
export function encryptPayload(rows, keyHex) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), iv);
  const data = Buffer.concat([cipher.update(gzipSync(JSON.stringify(rows))), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64")).join(".");
}

export function decryptPayload(payload, keyHex) {
  const [iv, tag, data] = String(payload || "").trim().split(".").map((part) => Buffer.from(part, "base64"));
  if (!iv || !tag || !data) throw new Error("payload_malformed");
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), iv);
  decipher.setAuthTag(tag);
  return JSON.parse(gunzipSync(Buffer.concat([decipher.update(data), decipher.final()])).toString("utf8"));
}

// Without a GitHub secret: the import job makes an RSA key pair, keeps the private half in
// Firestore (systemState/contestPastSubmittersImportKey, server-only) and prints the public
// half. Chunks are then "wrappedKey.iv.tag.data": a fresh AES key per chunk, wrapped with RSA-OAEP.
export const IMPORT_KEY_DOC = ["systemState", "contestPastSubmittersImportKey"];

export function makeImportKeyPair() {
  return generateKeyPairSync("rsa", { modulusLength: 3072,
    publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
}

export function encryptPayloadForPublicKey(rows, publicKeyPem) {
  const aesKey = randomBytes(32);
  const wrapped = publicEncrypt({ key: publicKeyPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, aesKey);
  return wrapped.toString("base64") + "." + encryptPayload(rows, aesKey.toString("hex"));
}

export function decryptPayloadWithPrivateKey(payload, privateKeyPem) {
  const parts = String(payload || "").trim().split(".");
  if (parts.length !== 4) throw new Error("payload_malformed");
  const aesKey = privateDecrypt({ key: privateKeyPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    Buffer.from(parts[0], "base64"));
  return decryptPayload(parts.slice(1).join("."), aesKey.toString("hex"));
}

// Rows arrive as [email, group, latestContest]. Returns clean rows, one per email.
export function cleanImportRows(rows) {
  const seen = new Set();
  const out = [];
  const rejected = { invalid: 0, duplicate: 0, badGroup: 0 };
  for (const row of rows || []) {
    const [rawEmail, group, latestContest] = Array.isArray(row) ? row : [];
    const email = norm(rawEmail);
    if (!validEmail(email)) { rejected.invalid += 1; continue; }
    if (!PAST_SUBMITTER_GROUPS.includes(group)) { rejected.badGroup += 1; continue; }
    if (seen.has(email)) { rejected.duplicate += 1; continue; }
    seen.add(email);
    out.push({ email, group, latestContest: String(latestContest || "").slice(0, 80) });
  }
  return { rows: out, rejected };
}
