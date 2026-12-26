import { registerVideoRendition, verifyRenditionBytes } from './video-renditions.js';
import { isStaffAuthorPreviewRequest } from "./staff-author-preview.js";
import { inviteTimeIso, isOpenAuthorInvite, preferLaneInvite, canRetireAuthorInvite } from "./author-invite-admin.js";
import { createQiStatusHandler } from './pig-qi-status.js';
import { CARD_EXPORT_HEADERS, enrichExportRow } from "./scoreboard-export.js";
import { releaseDecision, releaseFields, worthChecking } from "./weaver-video-release.js";
import { createCaptionWorker } from './weaver-caption-worker.js';
import { videoNeedsCaptionCheck, matchOutputTranscript, CAPTION_TAG } from './weaver-caption-certification.js';
import { readContentRecords, hiddenDuplicateLookup, survivorExtras, validLookupId } from "./maintenance-lookup.js";
import { normalizeFootageConnections, mergeFootageConnections } from './footage-provenance.js';
import { bookReviewAttributes, matchesBookReviewGroup, bookReviewGroups } from './book-review-groups.js';
import { normalizeGraphicAssetSet, validateAffectedCardIndex, repairAssetSetUpdate, repairReplacementCard } from "./graphic-asset-set.js";
import { onRequest } from "firebase-functions/v2/https";
import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { onDocumentCreated, onDocumentWritten } from "firebase-functions/v2/firestore";
import { defineSecret } from "firebase-functions/params";
import express from "express";
import cors from "cors";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { GoogleAuth, Impersonated } from "google-auth-library";
import { paginateScrollFeed } from "./scroll-feed.js";
import { paginateMobileFeed } from "./swipe-feed.js";
import { weaveLovedPoet } from "./poet-discovery.js";
import { preferTypewriter, typewriterIdSet } from "./typewriter-feed.js";
import { classicsFromJson, mixClassics } from "./classics-feed.js";
import { relatedExcerptIds, resolvePoemRelations } from "./poem-relations.js";
import { registerImportJobRoutes } from "./import-jobs.js";
import { duplicateMatchKey, findExistingCopy } from "./duplicate-guard.js";
import { createManuscriptReconciliationPhase2App, verifyReviewerViaPoetryPleaseApi } from "./manuscript-reconciliation-phase2.js";
import { createManuscriptVisualReviewApp } from "./manuscript-reconciliation-phase4.js";
import { contentReleaseCatalogs, preservedEventReleaseCatalog } from "./catalog-identity.js";
import { WORKSHOPS_STORE_API, classesFromProducts, nextClassByInstructor } from "./workshop-schedule-site.js";
import { runCatalogKeyRefresh, CATALOG_KEY_REFRESH_STATE_DOC } from "./catalog-key-refresh.js";
import { PP_EXPORT_COLLECTIONS, PP_EXPORT_SELECT, PP_EXPORT_PROJECT, exportRow, countRows, inventoryRows, loadJobConfig, toNdjson } from "./pp-export.js";
import { WORKSHOP_CONTENT_TYPE, WORKSHOP_SCHEDULE_DOC_ID, centralDate, instructorPerformances, isWorkshopClip, normalizeWorkshopMeta, normalizeWorkshopSchedule, publicWorkshopInfo, workshopBackfillFields } from "./workshop-clips.js";
import { buildWeaverVideoIntake, weaverVideoDocId, mergeWeaverVideoContext, countReceivedWeaverVideoContext, buildWeaverVideoContextPatch, weaverVideoImportWarnings } from "./weaver-video-intake.js";
import { loadedSnapshotIsCurrent } from "./content-cache-policy.js";
import { shouldRefreshFeedAfterPreview, ensureDisplayPreview, graphicImageUrl, needsDisplayPreview, summarizeDisplayPreviews, DISPLAY_PREVIEW_STATUS_FIELDS } from "./display-preview.js";
import { restoreGraphicOriginal, reattachGraphicOriginal, relinkContentMedia, RESTORE_MAX_ITEMS } from "./restore-graphic-original.js";
import { retitleGraphic, validRetitleItem, RETITLE_MAX_ITEMS } from "./graphic-retitle.js";
import { fixGraphicTitle, validTitleFixItem, TITLE_FIX_MAX_ITEMS } from "./graphic-title-fix.js";
import { canClaimWeaverVideoCopy, weaverVideoCopyAttemptId } from "./weaver-video-copy.js";
import { lookupExcerptPoemKey, normalizePoemLabel } from "./excerpt-poem-keys.js";
import { buildExplorerYoutubeVideos } from "./explorer-youtube.js";
import { PAST_SUBMITTERS_COLLECTION, buildContestNotificationAudience, selectScheduleBatch } from "./contest-past-submitters.js";
import { INVITE_SERIES_STEPS, MIN_GAP_BETWEEN_NOTICES_MS, contestNoticeVariables, renderContestNotice, seriesSendBlocked, seriesStepLabel, syncInviteSeries, unknownNoticeVariables, renderContestNotificationHtml, contestUnsubscribeUrl } from "./contest-invite-series.js";
import { staffPublicPassIds, staffVoteShapes } from "./staff-public-pass.js";
import { CONTEST_PROMO_DOC, CONTEST_PROMO_PLACES, CONTEST_PROMO_PLACE_LABELS, activeContestPromoLines, appendContestPromos, contestPromoLines, publicContestPromoLines, validateContestPromoLines } from "./contest-promos.js";
import { paginateProvenFeed, provenRequest, socialProvenPoemKeys, PROVEN_DEFINITION } from "./proven-feed.js";
import { pickStarterCards, starterPoolFromJson, wantsStarter, STARTER_CLASSIC_AT } from "./starter-feed.js";
import { buildSocialTopPostsSql, rowsFromBigQuery, buildSocialTopPostsSnapshot, SOCIAL_TOP_POSTS_PATH } from "./social-top-posts.js";
import { AUTHOR_INVITE_IDENTITY, AUTHOR_MAIL_IDENTITY, authorInviteTestCanResend, buildAuthorInviteMessage, buildContestAssignmentMessage, sendAuthorInviteWithMandrill } from "./author-invite-mail.js";
import { READ_ASSIGNMENT_TARGET, READ_ASSIGNMENT_MAX_READERS, BOOK_GROUPS, ERA_TARGET, eraTarget, normalizeEmailList, nextCatalog, readBucketItems, planReadAssignments, planDigest, readStatus, summarizeReader, buildReadAssignmentMessage, shortExcerptIds, READ_PLANS, READ_PLAN_TOOL, READ_PLAN_MAX_DAYS_AHEAD, readPlanStart, centralStartMs, dueReadPlans, followOnReaders, votedIdsByEmail, splitReaderAccounts, planReadRemoval } from "./read-assignments.js";
import { summarizeLaneCoverage } from "./staff-review-coverage.js";
import { readerHabits, teamAverage, leaning, habitNote, MIN_HABIT_VOTES } from "./reader-habits.js";
import { registerAssignmentHubRoutes } from "./assignment-hub.js";
import { OPEN_READS_REMINDER, runOpenReadsReminder } from "./open-reads-reminder.js";
import { buildAuthorRepairNoticePlan, repairNoticeDeliveryKey, repairNoticeCanReserve } from "./author-repair-notices.js";
import { AUTHOR_UPDATE_SENDS_ENABLED, authorUpdateDeliveryId, authorUpdateSendBlocker, authorUpdateTestMessage,
  buildAuthorUpdateQueue, canApproveAuthorUpdates, repairAlreadyAnnounced } from "./author-updates.js";

// Firebase Admin v12 (modular)
import { initializeApp } from "firebase-admin/app";
import { getFunctions } from "firebase-admin/functions";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getStorage, getDownloadURL } from "firebase-admin/storage";
import { createSharedLoad, createInFlightShare } from "./shared-load.js";
import { driveFolderIdFromLink, spreadsheetIdFromLink, shortenerFromIntFolderName, pairIntPhotosWithRequestRows, imageDimensionsFromBuffer, isFourByFive } from "./int-folder-import.js";

/** ====== CONFIG / CONSTANTS ====== */
const POETRY_PLEASE_API_KEY_SECRET = defineSecret("POETRY_PLEASE_API_KEY");
const PIG_POETRY_PLEASE_API_KEY_SECRET = defineSecret("PIG_POETRY_PLEASE_API_KEY");
const CATALOG_RECONCILIATION_API_KEY_SECRET = defineSecret("CATALOG_RECONCILIATION_API_KEY");
const MANDRILL_AUTHOR_INVITE_API_KEY_SECRET = defineSecret("MANDRILL_AUTHOR_INVITE_API_KEY");
const BROADER_EMAIL_SENDS_ENABLED = false; // Enable only after final copy and recipient approval.
// Author invites only (Sam chose the in-app Send button, 9 Dec 2026). Each invite still needs an admin to click Send.
// Repair notices and other broader sends stay behind BROADER_EMAIL_SENDS_ENABLED.
const AUTHOR_INVITE_SENDS_ENABLED = true;
const CONTEST_ASSIGNMENT_EMAILS_ENABLED = true; // One-at-a-time notices for committed contest assignments.
const CONTEST_MAIL_IDENTITY = { fromEmail: "no-reply@buttonpoetry.com", fromName: "Button Poetry Contests", replyTo: "support@buttonpoetry.com" };

export function validateContestMailIdentity(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const { fromEmail, fromName, replyTo } = input;
  if (![fromEmail, fromName, replyTo].every((value) => typeof value === "string" && !/[\r\n\x00-\x1f\x7f]/.test(value))) return null;
  const identity = { fromEmail: fromEmail.trim().toLowerCase(), fromName: fromName.trim(), replyTo: replyTo.trim().toLowerCase() };
  const validMailbox = (value) => value.length <= 254 &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(value) &&
    !value.includes("..") && !value.startsWith(".") && !value.includes(".@") && value.split("@")[0].length <= 64;
  // Reuse the established Button Poetry sending domain; never accept an arbitrary From domain.
  if (!validMailbox(identity.fromEmail) || !identity.fromEmail.endsWith("@buttonpoetry.com") ||
      !identity.fromName || identity.fromName.length > 100 || !validMailbox(identity.replyTo)) return null;
  return identity;
}

function contestMailIdentity(program = {}) {
  if (program.mailIdentity == null) return { ...CONTEST_MAIL_IDENTITY };
  const identity = validateContestMailIdentity(program.mailIdentity);
  if (!identity) throw new Error("invalid_saved_contest_mail_identity");
  return identity;
}

function sameContestMailIdentity(program, identity) {
  return JSON.stringify(contestMailIdentity(program)) === JSON.stringify(identity);
}

function contestMailAddressOptions(program = {}, nextIdentity = contestMailIdentity(program)) {
  const previous = contestMailIdentity(program);
  const saved = program.mailAddressOptions || {};
  const addresses = (key, defaultAddress, currentAddress, nextAddress) => {
    const prior = Array.isArray(saved[key]) ? saved[key] : [];
    return [...new Set([defaultAddress, ...prior, currentAddress, nextAddress]
      .filter((address) => validateContestMailIdentity({ ...CONTEST_MAIL_IDENTITY, [key]: address }))
      .map((address) => address.trim().toLowerCase()))];
  };
  return {
    fromEmail: addresses("fromEmail", CONTEST_MAIL_IDENTITY.fromEmail, previous.fromEmail, nextIdentity.fromEmail),
    replyTo: addresses("replyTo", CONTEST_MAIL_IDENTITY.replyTo, previous.replyTo, nextIdentity.replyTo),
  };
}
const AUTHOR_INVITE_TEST_EMAIL = "sam@buttonpoetry.com";
// Addresses Sam named for author invite tests (9 Dec 2026: sdrayton@). Tests never go anywhere else.
const AUTHOR_INVITE_TEST_RECIPIENTS = Object.freeze([AUTHOR_INVITE_TEST_EMAIL, "sdrayton@buttonpoetry.com"]);
const COLLECTIONS = {
  graphics: "graphics",
  excerpts: "excerpts",
  fullPoems: "fullPoems",
  videos: "videos",
  votes: "votes",
  users: "users",
  authorProfiles: "authorProfiles",
  authorInvites: "authorInvites",
  authorAssets: "authorAssets",
  contentAssets: "contentAssets",
  contentClaims: "contentClaims",
  contentFlags: "contentFlags",
  contentRepairRequests: "contentRepairRequests",
  contentDuplicates: "contentDuplicates",
  excerptVideoOccurrences: "excerptVideoOccurrences",
  weaverImportLedger: "weaverImportLedger",
  contentSubmissions: "contentSubmissions",
  submissionEntrants: "submissionEntrants",
  submissionPrograms: "submissionPrograms",
  submissionResponses: "submissionResponses",
  contestReviewAssignments: "contestReviewAssignments",
  contestSpotChecks: "contestSpotChecks",
  contestReviewBulkActions: "contestReviewBulkActions",
  contestFinalistReads: "contestFinalistReads",
  contestAssignmentNotices: "contestAssignmentNotices",
  contestOutcomeNotices: "contestOutcomeNotices",
  importJobs: "importJobs",
  importJobItems: "importJobItems",
  systemState: "systemState",
};

const ADMIN_EMAILS = new Set([
  "sam@buttonpoetry.com",
]);

const FILE_SIZE_MB = 1024 * 1024;
const UPLOAD_RULES = {
  authorPhoto: {
    allowedMimeTypes: new Set(["image/jpeg", "image/png", "image/webp"]),
    maxBytes: 5 * FILE_SIZE_MB,
  },
  contestBanner: {
    allowedMimeTypes: new Set(["image/jpeg", "image/png", "image/webp"]),
    maxBytes: 5 * FILE_SIZE_MB,
  },
  replacementImage: {
    allowedMimeTypes: new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]),
    maxBytes: 10 * FILE_SIZE_MB,
  },
  libraryGraphic: {
    allowedMimeTypes: new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]),
    maxBytes: 15 * FILE_SIZE_MB,
  },
  libraryVideo: {
    allowedMimeTypes: new Set(["video/mp4", "video/quicktime", "video/webm", "video/ogg"]),
    maxBytes: 600 * FILE_SIZE_MB,
  },
  weaverVideoDurableCopy: {
    allowedMimeTypes: new Set(["video/mp4", "video/quicktime", "video/webm", "video/ogg"]),
    maxBytes: 8 * 1024 * FILE_SIZE_MB,
    downloadTimeoutMs: 25 * 60 * 1000,
    resumable: true,
    chunkSize: 8 * FILE_SIZE_MB,
    verifyStoredByteCount: true,
  },
  userSubmissionImage: {
    allowedMimeTypes: new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]),
    maxBytes: 10 * FILE_SIZE_MB,
  },
};

const USER_SUBMISSION_CATALOG = "User submitted";
const SHORT_FORM_FAQ_URL = "https://buttonpoetry.com/short-form-contest-faq/";
const USER_SUBMISSION_TITLE_MAX = 120;
const USER_SUBMISSION_TEXT_MAX = 2200;
const USER_SUBMISSION_IMAGE_NOTE_MAX = 600;
const USER_SUBMISSION_IMAGE_MAX_WIDTH = 3000;
const USER_SUBMISSION_IMAGE_MAX_HEIGHT = 3000;

/** ====== ADMIN INIT ====== */
const appAdmin = initializeApp({ storageBucket: "poetry-please.firebasestorage.app" });

// If your Firestore DB is the **default** "(default)", use: getFirestore(appAdmin)
// If your DB id is really "poetrypleasedatabase", keep the 2nd argument.
const db = getFirestore(appAdmin, "poetrypleasedatabase");
const auth = getAuth(appAdmin);
const storage = getStorage(appAdmin);
const qiLibraryYearQueue = getFunctions(appAdmin)
  .taskQueue("locations/us-central1/functions/qilibraryyearworker");
const weaverVideoDurableCopyQueue = getFunctions(appAdmin)
  .taskQueue("locations/us-central1/functions/weavervideodurablecopyworker");
const DRIVE_READ_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const runtimeCloudAuth = new GoogleAuth({
  scopes: ["https://www.googleapis.com/auth/cloud-platform"],
});
const directDriveReadAuth = new GoogleAuth({
  scopes: [DRIVE_READ_SCOPE],
});
const CONTENT_CACHE_TTL_MS = 15 * 60 * 1000;
const CONTENT_SNAPSHOT_TTL_MS = 24 * 60 * 60 * 1000;
const CONTENT_SNAPSHOT_DOC_ID = "content-feed";
const CONTENT_SNAPSHOT_PATH = "system/content-feed/latest.json";
const CONTENT_SNAPSHOT_VERSION = 5;
const FLAGGED_CONTENT_CACHE_TTL_MS = 2 * 60 * 1000;
// The flagged-content list is shared through one systemState document, so a
// 2-minute cache expiry costs one read instead of re-reading every author vote.
// Changes that can alter the list invalidate the document; this age is only
// the backstop for anything that does not (an account gaining the author role).
const FLAGGED_CONTENT_SNAPSHOT_DOC_ID = "flagged-content";
const FLAGGED_CONTENT_SNAPSHOT_VERSION = 1;
const FLAGGED_CONTENT_SNAPSHOT_TTL_MS = 6 * 60 * 60 * 1000;
const AUTHOR_VOTER_IDS_CACHE_TTL_MS = 10 * 60 * 1000;
const RATINGS_SNAPSHOT_DOC_ID = "ratings-summary";
const RATINGS_SNAPSHOT_PATH = "system/ratings-summary";
// 3 (Dec 9 2026): ratings carry staffPublicPass (staff-read excerpts that may go public).
// 4 (Dec 9 2026): ratings carry staffMoved / staffMovedMeh (proven-first Swipe).
const RATINGS_SNAPSHOT_VERSION = 4;
const SCOREBOARD_CACHE_TTL_MS = 5 * 60 * 1000;
const SCOREBOARD_SNAPSHOT_TTL_MS = 30 * 60 * 1000;
const SCOREBOARD_SNAPSHOT_DOC_ID = "scoreboard";
const SCOREBOARD_SNAPSHOT_PATH = "system/scoreboard/latest.json";
const SCOREBOARD_SNAPSHOT_VERSION = 4;
const RANKED_TEXT_SCORES_PATH = "system/scoreboard/ranked-text-scores.json";
const CANONICAL_CATALOG_API = "https://button-poetry-catalog-350789123099.us-central1.run.app";
const CATALOG_RECONCILIATION_PREVIEW_API = CANONICAL_CATALOG_API;
const CANONICAL_POEM_COUNT_TTL_MS = 6 * 60 * 60 * 1000;
const canonicalPoemCountCache = new Map();
let contentCache = {
  builtAt: 0,
  generation: null,
  payload: null,
  // The snapshot object the payload was loaded from, or published to.
  sourcePath: "",
  inFlight: null,
  inFlightGeneration: null,
  // When this instance first served content older than the shared generation.
  staleSince: 0,
  staleLoad: null,
  lastBuildFailedAt: 0,
};
let flaggedContentCache = {
  builtAt: 0,
  payload: null,
  inFlight: null,
  invalidatedAtMs: 0,
};
let ratingsCache = {
  builtAt: 0,
  basePayload: null,
  authorVoteUserIds: null,
  storagePath: "",
  inFlight: null,
  generation: 0,
};
let scoreboardCache = {
  builtAt: 0,
  payload: null,
  inFlight: null,
};
const scoreboardSnapshotLoad = createSharedLoad();
const rankedTextScoresLoad = createSharedLoad();

async function getCanonicalPoemCount(bookTitle) {
  const poems = await getCanonicalPoems(bookTitle);
  return poems === null ? null : poems.length;
}

async function getCanonicalPoems(bookTitle) {
  const key = normalizeCatalogLookupKey(bookTitle);
  if (!key || key === "short form 2026") return null;
  const cached = canonicalPoemCountCache.get(key);
  if (cached && Date.now() - cached.builtAt < CANONICAL_POEM_COUNT_TTL_MS) return cached.poems;

  try {
    const poems = await fetchCanonicalPoems(bookTitle);
    canonicalPoemCountCache.set(key, { builtAt: Date.now(), poems });
    return poems;
  } catch (err) {
    console.warn("canonical_poem_count_failed", bookTitle, err?.message || err);
    return null;
  }
}

async function fetchCanonicalPoems(bookTitle) {
  const response = await fetch(`${CANONICAL_CATALOG_API}/books/${encodeURIComponent(bookTitle)}/poems?limit=1000`, {
      signal: AbortSignal.timeout(5000),
  }
  );
  if (!response.ok) throw new Error(`catalog_poems_${response.status}`);
  const rows = await response.json();
  return (Array.isArray(rows) ? rows : []).filter((row) => (
    (
      (Number(row?.is_likely_poem) === 1 && normalizeKey(row?.content_kind) === "poem")
      || (normalizeCatalogLookupKey(bookTitle) === "roads"
        && normalizeCatalogLookupKey(row?.title) === "notes from the pandemic office")
      // Source-verified final-book handoff, Catalog PR #68. The Catalog's
      // automatic essay classification must not strand this existing FP.
      || (normalizeCatalogLookupKey(bookTitle) === "tooth gaps in the archives"
        && row?.poem_key === "BPP-00155")
    )
    && normalizeText(row?.title)
    && normalizeText(row?.served_text || row?.cleaned_text || row?.text)
  ));
}

const excerptPoemKeyCatalogCache = new Map();
async function fetchExcerptPoemKeyRows(book) {
  const key = normalizePoemLabel(book);
  const cached = excerptPoemKeyCatalogCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.promise;
  const entry = { expires: Date.now() + 30000, promise: null };
  entry.promise = fetchCanonicalPoems(book).then((rows) => {
    entry.expires = Date.now() + 5 * 60 * 1000;
    return rows;
  });
  excerptPoemKeyCatalogCache.set(key, entry);
  return entry.promise;
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const output = new Array(items.length);
  let nextIndex = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      output[index] = await mapper(items[index], index);
    }
  }));
  return output;
}
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BOOK_CATALOG_LOOKUP_ROWS = JSON.parse(
  readFileSync(path.join(__dirname, "book-catalog-lookup.json"), "utf8")
);
const TYPEWRITER_QI_IDS = typewriterIdSet(JSON.parse(
  readFileSync(path.join(__dirname, "typewriter-qi-ids.json"), "utf8")
));
// Public-domain classics mixed into Swipe (functions/classics-feed.js). On for
// everyone since 11 Dec 2026 (Sam). Set CLASSICS_FOR_EVERYONE to false to turn
// them off; requests sending `classics: true` (/posts-swipe?classics=1) still get them.
const CLASSICS = classicsFromJson(JSON.parse(
  readFileSync(path.join(__dirname, "classics.json"), "utf8")
));
const CLASSICS_FOR_EVERYONE = true;
// Starter cards for new Swipe visitors (functions/starter-feed.js; off switch STARTER_SWIPE there).
const STARTER_POOL = starterPoolFromJson(JSON.parse(
  readFileSync(path.join(__dirname, "starter-cards.json"), "utf8")
));
const CLASSICS_REST_DOC_ID = "classicsRest";
const CLASSICS_REST_TTL_MS = 10 * 60 * 1000;
const classicsRestCache = { atMs: 0, state: null, inFlight: null };

// One small systemState document holds each classic's rest record (`poems`)
// and how often the server has shown it (`shown`). It is read at most once per
// 10 minutes per instance. Showings are added up in memory and written at most
// once per 5 minutes per instance, so this adds almost nothing to Firestore use.
const CLASSICS_SHOWN_FLUSH_MS = 5 * 60 * 1000;
const classicsShown = { pending: {}, flushedAtMs: Date.now() };
async function getClassicsRestState() {
  if (classicsRestCache.state && Date.now() - classicsRestCache.atMs < CLASSICS_REST_TTL_MS) return classicsRestCache.state;
  if (!classicsRestCache.inFlight) {
    classicsRestCache.inFlight = db.collection(COLLECTIONS.systemState).doc(CLASSICS_REST_DOC_ID).get()
      .then((snap) => {
        const data = snap.exists ? snap.data() || {} : {};
        classicsRestCache.state = { poems: data.poems || {}, shown: data.shown || {} };
        classicsRestCache.atMs = Date.now();
        return classicsRestCache.state;
      })
      .finally(() => { classicsRestCache.inFlight = null; });
  }
  return classicsRestCache.inFlight;
}

// Saved showings plus the ones this instance has not written yet.
function classicsShownCounts(state) {
  const out = { ...(state?.shown || {}) };
  for (const [id, n] of Object.entries(classicsShown.pending)) out[id] = (Number(out[id]) || 0) + n;
  return out;
}

function saveClassicsRestUpdates(updates, shownIds = []) {
  for (const id of shownIds) classicsShown.pending[id] = (classicsShown.pending[id] || 0) + 1;
  const ids = Object.keys(updates || {});
  const flushShown = Date.now() - classicsShown.flushedAtMs >= CLASSICS_SHOWN_FLUSH_MS && Object.keys(classicsShown.pending).length;
  if (!ids.length && !flushShown) return;
  const write = {};
  if (ids.length) {
    if (classicsRestCache.state) classicsRestCache.state.poems = { ...classicsRestCache.state.poems, ...updates };
    console.info("classics_rest", { ids, retired: ids.filter((id) => updates[id].retired) });
    write.poems = updates;
  }
  if (flushShown) {
    const pending = classicsShown.pending;
    classicsShown.pending = {};
    classicsShown.flushedAtMs = Date.now();
    if (classicsRestCache.state) {
      const shown = { ...classicsRestCache.state.shown };
      for (const [id, n] of Object.entries(pending)) shown[id] = (Number(shown[id]) || 0) + n;
      classicsRestCache.state.shown = shown;
    }
    write.shown = Object.fromEntries(Object.entries(pending).map(([id, n]) => [id, FieldValue.increment(n)]));
  }
  db.collection(COLLECTIONS.systemState).doc(CLASSICS_REST_DOC_ID)
    .set({ ...write, updatedAt: FieldValue.serverTimestamp() }, { merge: true })
    .catch((err) => console.warn("Classics rest write failed", err));
}

const BROKEN_QI_MANIFEST = JSON.parse(
  readFileSync(path.join(__dirname, "broken-qi-ids.json"), "utf8")
);
const BOOK_CATALOG_LOOKUP = new Map();
const BOOK_CATALOG_SHORTENER_LOOKUP = new Map();
const BOOK_CATALOG_TITLE_BUCKETS = new Map();
const BOOK_RELEASE_CATALOG_KEYS = new Set(
  BOOK_CATALOG_LOOKUP_ROWS.map((record) => String(record?.releaseCatalog || "").trim().toLowerCase()).filter(Boolean)
);
const BROKEN_QI_IDS = new Set(
  Array.isArray(BROKEN_QI_MANIFEST?.ids) ? BROKEN_QI_MANIFEST.ids.map((value) => normalizeKey(value)) : []
);
const POETRY_PLEASE_API_KEYS = new Set(
  [
    process.env.POETRY_PLEASE_API_KEY,
    process.env.PIG_POETRY_PLEASE_API_KEY,
  ].map((value) => String(value || "").trim()).filter(Boolean)
);

for (const record of BOOK_CATALOG_LOOKUP_ROWS) {
  const authorKey = String(record?.authorKey || "").trim();
  const shortener = sanitizeDocIdSegment(record?.bookShortener || "");
  if (shortener) {
    BOOK_CATALOG_SHORTENER_LOOKUP.set(shortener, [
      ...(BOOK_CATALOG_SHORTENER_LOOKUP.get(shortener) || []),
      record,
    ]);
  }
  const titleKeys = Array.isArray(record?.titleKeys) ? record.titleKeys.filter(Boolean) : [];
  titleKeys.forEach((titleKey) => {
    [titleKey, titleKey.replace(/\s+/g, "")].filter(Boolean).forEach((key) => {
      BOOK_CATALOG_TITLE_BUCKETS.set(key, [
        ...(BOOK_CATALOG_TITLE_BUCKETS.get(key) || []),
        record,
      ]);
      if (authorKey) {
        BOOK_CATALOG_LOOKUP.set(`${authorKey}|${key}`, record);
      }
    });
  });
}

function inferBookShortenerFromFilename(fileName = "") {
  const upper = String(fileName || "").toUpperCase();
  const candidates = [...new Set((upper.match(/[A-Z0-9]{2,8}/g) || []).filter(Boolean))];
  return candidates.find((candidate) => BOOK_CATALOG_SHORTENER_LOOKUP.has(candidate)) || "";
}

function resolveCatalogBookRecord({ author = "", book = "", bookShortener = "", fileName = "" } = {}) {
  const normalizedShortener = sanitizeDocIdSegment(bookShortener || inferBookShortenerFromFilename(fileName));
  if (normalizedShortener && BOOK_CATALOG_SHORTENER_LOOKUP.has(normalizedShortener)) {
    const shortenerMatches = BOOK_CATALOG_SHORTENER_LOOKUP.get(normalizedShortener);
    const authorKey = normalizeCatalogLookupKey(author);
    if (!authorKey && shortenerMatches.length === 1) return shortenerMatches[0];
    const authorMatch = shortenerMatches.find((row) => (
      normalizeCatalogLookupKey(row.author) === authorKey
      || normalizeCatalogLookupKey(row.authorKey) === authorKey
    ));
    if (authorMatch) return authorMatch;
  }
  const authorKey = normalizeCatalogLookupKey(author);
  for (const titleKey of buildCatalogTitleLookupKeys(book)) {
    const bucket = BOOK_CATALOG_TITLE_BUCKETS.get(titleKey) || [];
    if (!bucket.length) continue;
    if (!authorKey) return bucket[0];
    const authorMatch = bucket.find((row) => (
      normalizeCatalogLookupKey(row.author) === authorKey
      || normalizeCatalogLookupKey(row.authorKey) === authorKey
    ));
    if (authorMatch) return authorMatch;
  }
  return null;
}

function canonicalizeAuthorName(value = "") {
  const author = normalizeText(value);
  const authorKey = normalizeKey(author);
  if (authorKey === "francis dylan waguespeck") return "Francis Dylan Waguespack";
  if (["guante", "kyle guante tran myhre", "kyle tran myhre"].includes(authorKey)) {
    return "Kyle Tran Myhre";
  }
  return author;
}

function resolveCanonicalCatalogMetadata(item = {}) {
  const match = resolveCatalogBookRecord({
    author: item.author || "",
    book: item.book || item.bookTitle || "",
    bookShortener: item.bookShortener || "",
    fileName: item.fileName || item.sourceFileName || item.updatedFileName || item.imageId || item.contentId || "",
  });
  const originalBook = normalizeText(item.book || item.bookTitle || "");
  const originalCatalog = normalizeText(item.releaseCatalog || "");
  const originalShortener = sanitizeDocIdSegment(item.bookShortener || "");
  const book = normalizeText(match?.title || originalBook);
  const releaseCatalog = normalizeText(match?.releaseCatalog || item.releaseCatalog || "");
  const bookShortener = sanitizeDocIdSegment(item.bookShortener || match?.bookShortener || "");
  const changedFields = [];
  if (book && normalizeCatalogLookupKey(book) !== normalizeCatalogLookupKey(originalBook)) changedFields.push("book");
  if (releaseCatalog && normalizeCatalogLookupKey(releaseCatalog) !== normalizeCatalogLookupKey(originalCatalog)) changedFields.push("releaseCatalog");
  if (bookShortener && bookShortener !== originalShortener) changedFields.push("bookShortener");
  return {
    matched: !!match,
    match,
    entityType: normalizeText(match?.entityType || "book"),
    canonicalSource: match?.entityType === "non_book_collection"
      ? "collection_exception_registry"
      : "book_catalog_lookup",
    book,
    releaseCatalog,
    bookShortener,
    bookLink: normalizeText(item.bookLink || match?.bookLink || ""),
    author: canonicalizeAuthorName(item.author || match?.author || ""),
    changedFields,
    matchReason: match
      ? (sanitizeDocIdSegment(item.bookShortener || inferBookShortenerFromFilename(item.fileName || item.sourceFileName || item.updatedFileName || item.imageId || item.contentId || "")) ? "matched_by_shortener" : "matched_by_author_title")
      : "unmatched",
  };
}

function canonicalizeContentRecord(item = {}) {
  const canonical = resolveCanonicalCatalogMetadata(item);
  const releaseCatalog = canonical.releaseCatalog || item.releaseCatalog || "";
  const eventReleaseCatalog = canonical.matched
    ? preservedEventReleaseCatalog(item, releaseCatalog, BOOK_RELEASE_CATALOG_KEYS)
    : "";
  return {
    ...item,
    author: canonical.author || canonicalizeAuthorName(item.author),
    ...(canonical.matched ? {
      book: canonical.book || item.book || item.bookTitle || "",
      releaseCatalog,
      bookShortener: canonical.bookShortener || item.bookShortener || "",
      bookLink: item.bookLink || canonical.bookLink || "",
      ...(eventReleaseCatalog ? { eventReleaseCatalog } : {}),
    } : {}),
  };
}

/** ====== EXPRESS / CORS ====== */
const app = express();
app.use(
  cors({
    origin: [
      "https://poetry-please.web.app",
      "https://poetry-please.firebaseapp.com",
      "https://poetryplease-org.web.app",
      "https://poetryplease-org.firebaseapp.com",
      "https://poetryplease.org",
      "https://www.poetryplease.org",
      "https://buttonpoetry.com",
    ],
    methods: ["GET", "POST", "OPTIONS"],
    credentials: false,
  })
);
app.use(express.json({ limit: "16mb" }));

/** ====== HELPERS ====== */
export function parseDoc(snap) {
  const d = snap.data() || {};
  const imageId = d.imageId || d.imageID || d.videoId || "";
  const contentId = d.contentId || snap.id || "";
  const imageUrl = d.imageUrl || d.thumbnailUrl || d.url || d.driveLink || d.videoUrl || "";
  return {
    author: d.author || "",
    title: d.title || d.poem || "",
    book: d.book || "",
    // "related": the poem is not in `book`; the book is another of the author's books. "none": no book to show.
    bookRelation: ["related", "none"].includes(String(d.bookRelation || "").trim().toLowerCase())
      ? String(d.bookRelation).trim().toLowerCase()
      : "",
    bookShortener: d.bookShortener || "",
    imageId,
    contentId,
    imageUrl,
    ...(d.displayPreviewUrl && d.displayPreviewSourceUrl === imageUrl
      ? { displayPreviewUrl: d.displayPreviewUrl }
      : {}),
    assetSet: d.assetSet || null,
    videoUrl: d.videoUrl || "",
    youtubeUrl: d.youtubeUrl || "",
    thumbnailUrl: d.thumbnailUrl || "",
    duration: d.duration || "",
    channel: d.channel || "",
    driveLink: d.driveLink || "",
    cloudLink: d.cloudLink || "",
    sourceFolderLink: d.sourceFolderLink || "",
    sourceFileName: d.sourceFileName || "",
    misc: d.misc || "",
    bookLink: d.bookLink || "",
    releaseCatalog: d.releaseCatalog || "",
    sourceEvent: d.sourceEvent || "",
    sourceEventLabel: d.sourceEventLabel || "",
    reviewOnly: d.reviewOnly === true,
    storageMode: d.storageMode || "",
    mediaStatus: d.mediaStatus || "",
    durableCopyStatus: d.durableCopyStatus || "",
    imageType: d.imageType || "",
    excerpt: d.excerpt || "",
    poemKey: d.poemKey || "",
    poemKeySource: d.poemKeySource || "",
    poemKeyConfidence: d.poemKeyConfidence ?? null,
    catalogRetired: d.catalogRetired === true,
    syntheticTest: d.syntheticTest === true,
    youtubeId: d.youtubeId || "",
    uploadTime: d.uploadTime || "",
    socialViews: Number(d.socialViews || 0) || 0,
    socialLikes: Number(d.socialLikes || 0) || 0,
    socialComments: Number(d.socialComments || 0) || 0,
    socialDislikes: Number(d.socialDislikes || 0) || 0,
    socialSyncSource: d.socialSyncSource || "",
    socialLastSyncedAt: d.socialLastSyncedAt || null,
    // Workshop clips (workshop-clips.js): teaching notes shown in Info.
    ...(d.contentType ? { contentType: String(d.contentType) } : {}),
    ...(d.workshop && typeof d.workshop === "object" ? { workshop: d.workshop } : {}),
  };
}

async function getAllFrom(collection, { stream = false } = {}) {
  const col = db.collection(collection);
  const out = [];
  if (stream) {
    for await (const doc of col.stream()) {
      out.push({ id: doc.id, ...parseDoc(doc) });
    }
    return out;
  }

  let page = await col.limit(1000).get();
  while (!page.empty) {
    page.forEach((doc) => out.push({ id: doc.id, ...parseDoc(doc) }));
    const last = page.docs[page.docs.length - 1];
    page = await col.startAfter(last).limit(1000).get();
  }
  return out;
}

function sampleItems(items, limit) {
  if (!Array.isArray(items)) return [];
  if (items.length <= limit) return items.slice();
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, limit);
}

function excludeBrokenContent(items = []) {
  return items.filter((item) => {
    if (item?.catalogRetired === true || item?.syntheticTest === true || item?.reviewOnly === true) return false;
    const imageId = normalizeKey(item?.imageId || "");
    if (!imageId) return true;
    return !BROKEN_QI_IDS.has(imageId) || item?.quarantineReleased === true;
  });
}


async function getAllContent() {
  const [g, e, fp, v] = await Promise.all([
    getAllFrom(COLLECTIONS.graphics),
    getAllFrom(COLLECTIONS.excerpts),
    getAllFrom(COLLECTIONS.fullPoems),
    getAllFrom(COLLECTIONS.videos),
  ]);
  return [...g, ...e, ...fp, ...v];
}

// Every invalidation records what asked for it, on the write it already makes,
// so a feed rebuild in the logs can be traced back to its cause at no extra read.
function contentInvalidationCaller() {
  const frames = String(new Error().stack || "").split("\n").slice(3, 5);
  return frames.map((line) => line.trim().replace(/^at\s+/, "")).join(" < ").slice(0, 300);
}

async function invalidateContentCache(options = {}) {
  const reason = normalizeText(typeof options === "string" ? options : options?.reason) || "unspecified";
  const caller = contentInvalidationCaller();
  const service = normalizeText(globalThis.process?.env?.K_SERVICE || globalThis.process?.env?.FUNCTION_TARGET || "");
  // The payload already in memory stays: it keeps serving until the rebuild
  // has finished, so feed requests never wait on one.
  contentCache.builtAt = 0;
  contentCache.generation = null;
  contentCache.sourcePath = "";
  contentCache.inFlight = null;
  contentCache.inFlightGeneration = null;
  console.info(JSON.stringify({ event: "content_cache_invalidated", reason, caller, service }));
  await db.collection(COLLECTIONS.systemState).doc(CONTENT_SNAPSHOT_DOC_ID).set({
    generation: FieldValue.increment(1),
    invalidatedAt: FieldValue.serverTimestamp(),
    invalidationReason: reason,
    invalidatedBy: service || "unknown",
    invalidationCaller: caller,
    builtAt: null,
  }, { merge: true });
}

async function readContentCacheMetadata() {
  const snap = await db.collection(COLLECTIONS.systemState).doc(CONTENT_SNAPSHOT_DOC_ID).get();
  return snap.data() || {};
}

async function downloadContentSnapshot(storagePath) {
  const [buffer] = await storage.bucket().file(storagePath).download();
  const payload = JSON.parse(buffer.toString("utf8"));
  if (!Array.isArray(payload)) return null;
  const hasIdentifiers = payload.length === 0 || payload.slice(0, 100).some((item) =>
    normalizeText(item?.id || item?.imageId || item?.contentId || "")
  );
  if (!hasIdentifiers) {
    console.warn("Content snapshot missing identifiers; rebuilding from Firestore");
    return null;
  }
  return payload;
}

async function readContentSnapshot(meta) {
  if (!meta) meta = await readContentCacheMetadata();
  const builtAtMs = timestampToMs(meta.builtAt);
  const storagePath = normalizeText(meta.storagePath || CONTENT_SNAPSHOT_PATH);
  if (!builtAtMs || !storagePath || Number(meta.version || 0) !== CONTENT_SNAPSHOT_VERSION) return null;
  const payload = await downloadContentSnapshot(storagePath);
  return payload ? { payload, builtAtMs, storagePath } : null;
}

function contentSnapshotIsUsable(meta, now) {
  const builtAtMs = timestampToMs(meta.builtAt);
  return !!builtAtMs && Number(meta.version || 0) === CONTENT_SNAPSHOT_VERSION && (now - builtAtMs) < CONTENT_SNAPSHOT_TTL_MS;
}

// An invalidation clears builtAt but leaves storagePath naming the last good
// snapshot, whose bytes stay in place until a newer one is published. A fresh
// instance (a deploy, a scale-out) serves those while it rebuilds.
async function loadStaleContentSnapshot(meta) {
  const storagePath = normalizeText(meta.storagePath || "");
  if (!storagePath || Number(meta.version || 0) !== CONTENT_SNAPSHOT_VERSION) return null;
  try {
    const payload = await downloadContentSnapshot(storagePath);
    return payload ? payload.map(canonicalizeContentRecord) : null;
  } catch (err) {
    console.warn("Stale content snapshot read failed", err?.message || err);
    return null;
  }
}

async function writeContentSnapshot(payload, generation) {
  const builtAtMs = Date.now();
  // Each build gets its own object: an older build must never overwrite the
  // bytes referenced by a newer snapshot's metadata.
  const storagePath = CONTENT_SNAPSHOT_PATH.replace("latest.json", `${randomBytes(16).toString("hex")}.json`);
  const file = storage.bucket().file(storagePath);
  await file.save(JSON.stringify(payload), {
    contentType: "application/json; charset=utf-8",
    resumable: false,
    metadata: { cacheControl: "no-store, max-age=0" },
  });
  const ref = db.collection(COLLECTIONS.systemState).doc(CONTENT_SNAPSHOT_DOC_ID);
  const published = await db.runTransaction(async (tx) => {
    const meta = (await tx.get(ref)).data() || {};
    if (Number(meta.generation || 0) !== generation) return false;
    tx.set(ref, {
      storagePath,
      version: CONTENT_SNAPSHOT_VERSION,
      builtAt: new Date(builtAtMs),
      contentCount: payload.length,
      updatedBy: "server",
    }, { merge: true });
    return { previousPath: normalizeText(meta.storagePath) };
  });
  if (!published) {
    await file.delete({ ignoreNotFound: true });
    return false;
  }
  if (published.previousPath && published.previousPath !== storagePath) {
    storage.bucket().file(published.previousPath).delete({ ignoreNotFound: true }).catch((err) => {
      console.warn("Previous content snapshot cleanup failed", err);
    });
  }
  return true;
}

// Requests keep getting the last good content for at most this long while a
// rebuild runs. Past it they wait for the rebuild, as before.
const CONTENT_MAX_STALE_MS = 10 * 60 * 1000;
// After a failed rebuild, stale content is served this long before retrying.
const CONTENT_REBUILD_RETRY_MS = 60 * 1000;

function contentRebuildTrigger({ forceRefresh, generation }) {
  if (forceRefresh) return "force_refresh";
  if (!contentCache.payload) return "cold_start";
  if (contentCache.generation !== generation) return "invalidated";
  return "ttl_expired";
}

function startContentBuild(meta, generation, { forceRefresh, trigger }) {
  const now = Date.now();
  const cause = {
    trigger,
    generation,
    invalidationReason: normalizeText(meta.invalidationReason || ""),
    invalidatedBy: normalizeText(meta.invalidatedBy || ""),
    invalidationCaller: normalizeText(meta.invalidationCaller || ""),
    invalidatedAtMs: timestampToMs(meta.invalidatedAt) || null,
  };
  const build = (async () => {
    const startedAt = Date.now();
    let payload = null;
    let sourcePath = "";
    let source = "snapshot";
    if (!forceRefresh) {
      try {
        const snapshot = await readContentSnapshot(meta);
        if (snapshot && (now - snapshot.builtAtMs) < CONTENT_SNAPSHOT_TTL_MS) {
          payload = snapshot.payload.map(canonicalizeContentRecord);
          sourcePath = snapshot.storagePath;
        }
      } catch (err) {
        console.warn("Content snapshot read failed; falling back to Firestore", err);
      }
    }

    if (!payload) {
      source = "firestore";
      console.info(JSON.stringify({ event: "content_cache_rebuild_started", ...cause }));
      payload = (await getAllContent()).map(canonicalizeContentRecord);
      try {
        if (!await writeContentSnapshot(payload, generation)) {
          return getAllContentCached({ allowStale: false });
        }
      } catch (err) {
        console.warn("Content snapshot write failed", err);
      }
    }
    // A repair can be accepted while the snapshot download or rebuild runs.
    // Discard that generation instead of publishing its old content locally.
    const current = await readContentCacheMetadata();
    if (Number(current.generation || 0) !== generation) {
      return getAllContentCached({ allowStale: false });
    }
    const staleForMs = contentCache.staleSince ? Date.now() - contentCache.staleSince : 0;
    contentCache.payload = payload;
    contentCache.builtAt = Date.now();
    contentCache.generation = generation;
    contentCache.staleSince = 0;
    contentCache.lastBuildFailedAt = 0;
    // After a rebuild from Firestore the metadata names the snapshot just published.
    contentCache.sourcePath = sourcePath || normalizeText(current.storagePath || "");
    console.info(JSON.stringify({
      event: "content_cache_loaded", ...cause, source, count: payload.length,
      durationMs: Date.now() - startedAt, staleForMs,
    }));
    return payload;
  })().finally(() => {
    if (contentCache.inFlight === build) {
      contentCache.inFlight = null;
      contentCache.inFlightGeneration = null;
    }
  });
  // Requests served stale content do not await this build; a failure is logged here.
  build.catch((err) => {
    contentCache.lastBuildFailedAt = Date.now();
    console.warn(JSON.stringify({ event: "content_cache_rebuild_failed", ...cause, error: String(err?.message || err).slice(0, 300) }));
  });
  contentCache.inFlight = build;
  contentCache.inFlightGeneration = generation;
  return build;
}

// Stale-while-revalidate: when the content changed or aged out, the last good
// content keeps serving while one rebuild runs, and the swap happens only once
// that rebuild has finished. forceRefresh and allowStale: false wait for it.
async function getAllContentCached({ forceRefresh = false, allowStale = true } = {}) {
  // This single shared-document read also checks warm instances. A local
  // invalidation alone cannot refresh the other instances serving the feed.
  const meta = await readContentCacheMetadata();
  const generation = Number(meta.generation || 0);
  const now = Date.now();
  if (!forceRefresh && contentCache.generation === generation && contentCache.payload && (now - contentCache.builtAt) < CONTENT_CACHE_TTL_MS) {
    return contentCache.payload;
  }
  // The 15 minute check: when the metadata still names the snapshot already
  // in memory, a reload would fetch the same bytes, so keep what is loaded.
  if (!forceRefresh && contentCache.generation === generation && contentCache.payload && loadedSnapshotIsCurrent({
    loadedPath: contentCache.sourcePath,
    metaPath: normalizeText(meta.storagePath || ""),
    snapshotBuiltAtMs: timestampToMs(meta.builtAt),
    now,
    snapshotTtlMs: CONTENT_SNAPSHOT_TTL_MS,
  })) {
    contentCache.builtAt = now;
    return contentCache.payload;
  }
  const serveStale = allowStale && !forceRefresh;
  const reuseInFlight = !forceRefresh && contentCache.inFlightGeneration === generation && contentCache.inFlight;
  const retryWait = serveStale && contentCache.payload && !reuseInFlight
    && contentCache.lastBuildFailedAt && (now - contentCache.lastBuildFailedAt) < CONTENT_REBUILD_RETRY_MS;
  if (retryWait) return contentCache.payload;
  const build = reuseInFlight
    ? contentCache.inFlight
    : startContentBuild(meta, generation, { forceRefresh, trigger: contentRebuildTrigger({ forceRefresh, generation }) });
  if (!serveStale) return build;

  if (contentCache.payload) {
    if (!contentCache.staleSince) contentCache.staleSince = now;
    if ((now - contentCache.staleSince) < CONTENT_MAX_STALE_MS) return contentCache.payload;
    console.warn(JSON.stringify({ event: "content_cache_stale_limit", generation, staleForMs: now - contentCache.staleSince }));
    return build;
  }
  // A fresh instance with a usable snapshot only downloads it, which is quick.
  if (contentSnapshotIsUsable(meta, now)) return build;
  if (!contentCache.staleLoad) {
    contentCache.staleLoad = loadStaleContentSnapshot(meta).then((stale) => {
      // The rebuild may have finished first; never replace its content.
      if (stale && !contentCache.payload) {
        contentCache.payload = stale;
        contentCache.builtAt = 0;
        contentCache.generation = null;
        contentCache.sourcePath = "";
        contentCache.staleSince = Date.now();
      }
      return stale;
    }).finally(() => { contentCache.staleLoad = null; });
  }
  await contentCache.staleLoad;
  return contentCache.payload || build;
}

async function findContentRecordByImageId(imageId) {
  const exactId = normalizeText(imageId);
  const normalized = normalizeKey(exactId);
  if (!normalized) return null;
  for (const collection of [COLLECTIONS.graphics, COLLECTIONS.excerpts, COLLECTIONS.fullPoems, COLLECTIONS.videos]) {
    const ref = db.collection(collection);
    const direct = await ref.doc(exactId).get();
    if (direct.exists) {
      const data = direct.data() || {};
      if (normalizeKey(data.imageId || data.imageID || data.videoId || direct.id) === normalized) {
        return { collection, docId: direct.id, data };
      }
    }
    for (const field of ["imageId", "imageID", "videoId"]) {
      const snap = await ref.where(field, "==", exactId).limit(1).get();
      const match = snap.docs[0];
      if (match) {
        return { collection, docId: match.id, data: match.data() || {} };
      }
    }
  }
  return null;
}

function extensionForUpload(fileName = "", mimeType = "") {
  const map = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "video/ogg": "ogg",
  };
  const mapped = map[String(mimeType || "").toLowerCase()];
  if (mapped) return mapped;
  const fileExt = (String(fileName || "").split(".").pop() || "").trim().toLowerCase();
  return fileExt || "jpg";
}

function parseContentDispositionFileName(value = "") {
  const raw = String(value || "");
  const utfMatch = raw.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim());
    } catch (_err) {}
  }
  const plainMatch = raw.match(/filename\s*=\s*"?([^\";]+)"?/i);
  return plainMatch?.[1]?.trim() || "";
}

function extractGoogleDriveFileId(url = "") {
  const raw = normalizeText(url);
  if (!raw) return "";
  const directMatch = raw.match(/\/file\/d\/([A-Za-z0-9_-]+)/i);
  if (directMatch?.[1]) return directMatch[1];
  try {
    const parsed = new URL(raw);
    if (!/(^|\.)drive\.google\.com$/i.test(parsed.hostname)) return "";
    const idParam = parsed.searchParams.get("id");
    if (idParam) return idParam;
    const parts = String(parsed.pathname || "").split("/").filter(Boolean);
    const marker = parts.findIndex((part) => part === "d");
    if (marker >= 0 && parts[marker + 1]) return parts[marker + 1];
  } catch (_err) {}
  return "";
}

function isGoogleDriveFileUrl(url = "") {
  return !!extractGoogleDriveFileId(url);
}

function isGoogleDriveFolderUrl(url = "") {
  const raw = normalizeText(url);
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return /(^|\.)drive\.google\.com$/i.test(parsed.hostname) && /\/folders\//i.test(parsed.pathname || "");
  } catch (_err) {
    return false;
  }
}

function preferredRemoteMediaName(body = {}, sourceUrl = "") {
  return normalizeText(body.updatedFileName || body.fileName || body.title || sourceUrl);
}

function inferRemoteMimeType(contentType = "", fileName = "", sourceUrl = "", rules = null) {
  const rawType = String(contentType || "").split(";")[0].trim().toLowerCase();
  if (rules?.allowedMimeTypes?.has(rawType)) return rawType;
  if (UPLOAD_RULES.libraryVideo.allowedMimeTypes.has(rawType)) return rawType;
  if (UPLOAD_RULES.libraryGraphic.allowedMimeTypes.has(rawType)) return rawType;
  const ext = extensionForUpload(fileName || sourceUrl, "").toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  if (ext === "mp4") return "video/mp4";
  if (ext === "mov" || ext === "qt") return "video/quicktime";
  if (ext === "webm") return "video/webm";
  if (ext === "ogg" || ext === "ogv") return "video/ogg";
  return "";
}

async function getDriveReadAccessToken() {
  const targetPrincipal = normalizeText(process.env.DRIVE_READER_SERVICE_ACCOUNT || "");
  let client;
  if (targetPrincipal) {
    const sourceClient = await runtimeCloudAuth.getClient();
    client = new Impersonated({
      sourceClient,
      targetPrincipal,
      targetScopes: [DRIVE_READ_SCOPE],
      lifetime: 900,
      delegates: [],
    });
  } else {
    client = await directDriveReadAuth.getClient();
  }
  const tokenResult = await client.getAccessToken();
  const token = typeof tokenResult === "string" ? tokenResult : tokenResult?.token;
  if (!token) {
    const err = new Error("drive_service_auth_unavailable");
    err.status = 503;
    throw err;
  }
  return token;
}

async function fetchCatalogReconciliation(reconciliationId, catalogBase) {
  const apiKey = String(CATALOG_RECONCILIATION_API_KEY_SECRET.value() || "").trim();
  if (!apiKey) {
    const err = new Error("catalog_reconciliation_auth_unavailable");
    err.status = 503;
    throw err;
  }
  const headers = {
    Accept: "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
  const encodedId = encodeURIComponent(reconciliationId);
  const [detailResponse, resolutionsResponse] = await Promise.all([
    fetch(`${catalogBase}/reconciliations/${encodedId}`, {
      headers,
      signal: AbortSignal.timeout(30000),
    }),
    fetch(`${catalogBase}/reconciliations/${encodedId}/resolutions`, {
      headers,
      signal: AbortSignal.timeout(30000),
    }),
  ]);
  if (!detailResponse.ok || !resolutionsResponse.ok) {
    const err = new Error(
      `catalog_reconciliation_fetch_${detailResponse.status}_${resolutionsResponse.status}`
    );
    err.status = 502;
    throw err;
  }
  const [reconciliation, rows] = await Promise.all([
    detailResponse.json(),
    resolutionsResponse.json(),
  ]);
  if (!reconciliation || !Array.isArray(rows)) {
    const err = new Error("catalog_reconciliation_shape_invalid");
    err.status = 502;
    throw err;
  }
  const totals = reconciliation.totals || {};
  const autoApproved = rows.filter((row) => row?.status === "auto_approved").length;
  const pending = rows.filter((row) => row?.status === "pending").length;
  if (
    Number(totals.resolutionRows) !== rows.length
    || Number(totals.autoApproved) !== autoApproved
    || Number(totals.pending) !== pending
  ) {
    const err = new Error("catalog_reconciliation_totals_invalid");
    err.status = 502;
    throw err;
  }
  return {
    fixtureMode: false,
    readOnly: true,
    dataSource: {
      type: "live_catalog_api",
      catalogAuthority: "Button Poetry Catalog",
      liveCatalogIntegration: true,
      catalogBase,
    },
    reconciliation,
    rows,
    contractGaps: Array.isArray(reconciliation.contractGaps)
      ? reconciliation.contractGaps
      : [],
  };
}

async function fetchAuthenticatedGoogleDriveMedia(fileId, sourceUrl, rules, body = {}) {
  const token = await getDriveReadAccessToken();
  const headers = { Authorization: `Bearer ${token}` };
  const metadataTimeoutMs = Number(rules?.metadataTimeoutMs || 30000) || 30000;
  const downloadTimeoutMs = Number(rules?.downloadTimeoutMs || 30000) || 30000;
  const encodedId = encodeURIComponent(fileId);
  const metadataResponse = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodedId}?supportsAllDrives=true&fields=id,name,mimeType,size`,
    { headers, signal: AbortSignal.timeout(metadataTimeoutMs) },
  );
  if (!metadataResponse.ok) {
    const err = new Error(`drive_service_fetch_${metadataResponse.status}`);
    err.status = metadataResponse.status;
    throw err;
  }
  const metadata = await metadataResponse.json();
  const mimeType = normalizeText(metadata.mimeType).toLowerCase();
  if (!rules.allowedMimeTypes.has(mimeType)) {
    const err = new Error("unsupported_remote_media_type");
    err.status = 415;
    throw err;
  }
  const fileSize = Number(metadata.size || 0) || 0;
  if (fileSize && fileSize > rules.maxBytes) {
    const err = new Error("remote_media_too_large");
    err.status = 413;
    throw err;
  }
  const mediaUrl = `https://www.googleapis.com/drive/v3/files/${encodedId}?alt=media&supportsAllDrives=true`;
  const response = await fetch(mediaUrl, {
    headers,
    redirect: "follow",
    signal: AbortSignal.timeout(downloadTimeoutMs),
  });
  if (!response.ok) {
    const err = new Error(`drive_service_fetch_${response.status}`);
    err.status = response.status;
    throw err;
  }
  return {
    sourceUrl: mediaUrl,
    finalUrl: response.url || mediaUrl,
    fileName: normalizeText(metadata.name) || preferredRemoteMediaName(body, sourceUrl),
    mimeType,
    fileSize: fileSize || Number(response.headers.get("content-length") || 0) || null,
    response,
    extension: extensionForUpload(metadata.name, mimeType),
  };
}

async function fetchRemoteMediaResponse(sourceUrl, rules, body = {}) {
  if (isGoogleDriveFolderUrl(sourceUrl)) {
    const err = new Error("drive_folder_url_not_supported");
    err.status = 400;
    throw err;
  }
  const driveId = extractGoogleDriveFileId(sourceUrl);
  let lastError = null;
  let driveServiceError = null;
  if (driveId) {
    try {
      return await fetchAuthenticatedGoogleDriveMedia(driveId, sourceUrl, rules, body);
    } catch (err) {
      lastError = err;
      driveServiceError = err;
    }
  }
  if (driveServiceError && [403, 404].includes(Number(driveServiceError.status || 0))) {
    throw driveServiceError;
  }
  const candidates = driveId
    ? [
        `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`,
        `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`,
        sourceUrl,
      ]
    : [sourceUrl];
  for (const candidate of candidates) {
    try {
      const response = await fetch(candidate, {
        redirect: "follow",
        signal: AbortSignal.timeout(Number(rules?.downloadTimeoutMs || 30000) || 30000),
      });
      if (!response.ok) {
        lastError = new Error(`remote_fetch_${response.status}`);
        continue;
      }
      const dispositionName = parseContentDispositionFileName(response.headers.get("content-disposition"));
      const fileName = dispositionName || preferredRemoteMediaName(body, sourceUrl);
      const mimeType = inferRemoteMimeType(response.headers.get("content-type"), fileName, candidate, rules);
      if (!mimeType) {
        lastError = new Error("unsupported_remote_media_type");
        continue;
      }
      if (mimeType.startsWith("image/")) {
        const sniff = response.clone();
        const buffer = Buffer.from(await sniff.arrayBuffer());
        const detectedMimeType = detectImageMimeType(buffer);
        if (!detectedMimeType || detectedMimeType !== mimeType) {
          lastError = new Error("remote_image_type_mismatch");
          continue;
        }
      }
      const contentLength = Number(response.headers.get("content-length") || 0) || 0;
      if (contentLength && contentLength > rules.maxBytes) {
        const err = new Error("remote_media_too_large");
        err.status = 413;
        throw err;
      }
      return {
        sourceUrl: candidate,
        finalUrl: response.url || candidate,
        fileName,
        mimeType,
        fileSize: contentLength || null,
        response,
        extension: extensionForUpload(fileName, mimeType),
      };
    } catch (err) {
      lastError = err;
    }
  }

  const err = driveServiceError || lastError || new Error("remote_media_fetch_failed");
  if (!err.status) err.status = 400;
  throw err;
}

async function streamRemoteMediaToStorage({ sourceUrl, storagePath, rules, body = {}, remoteMedia = null }) {
  const remote = remoteMedia || await fetchRemoteMediaResponse(sourceUrl, rules, body);
  if (!remote.response?.body) {
    const err = new Error("missing_remote_media_stream");
    err.status = 400;
    throw err;
  }
  const bucket = storage.bucket();
  const file = bucket.file(storagePath);
  await new Promise((resolve, reject) => {
    const readStream = Readable.fromWeb(remote.response.body);
    let streamedBytes = 0;
    readStream.on("data", (chunk) => {
      streamedBytes += chunk.length;
      if (streamedBytes > rules.maxBytes) {
        readStream.destroy(new Error("remote_media_too_large"));
      }
    });
    const writeStream = file.createWriteStream({
      metadata: {
        contentType: remote.mimeType,
        cacheControl: "public,max-age=3600",
      },
      resumable: rules.resumable === true,
      ...(rules.resumable === true && Number(rules.chunkSize || 0) > 0 ? { chunkSize: Number(rules.chunkSize) } : {}),
    });
    readStream.on("error", reject);
    writeStream.on("error", reject);
    writeStream.on("finish", resolve);
    readStream.pipe(writeStream);
  });
  const [metadata] = await file.getMetadata();
  const storedByteCount = Number(metadata.size || 0) || 0;
  if (rules.verifyStoredByteCount === true && (!storedByteCount || (remote.fileSize && storedByteCount !== remote.fileSize))) {
    const err = new Error("durable_copy_byte_count_mismatch");
    err.status = 502;
    throw err;
  }
  const publicUrl = await getDownloadURL(file);
  return {
    ...remote,
    publicUrl,
    storagePath,
    fileSize: storedByteCount,
    checksum: normalizeText(metadata.md5Hash || metadata.crc32c),
  };
}

function detectImageMimeType(buffer) {
  if (!buffer || !buffer.length) return "";
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return "image/gif";
  }
  return "";
}

function parseBase64Upload(body, rules) {
  const mimeType = normalizeText(body?.mimeType).toLowerCase();
  const base64Data = normalizeText(body?.base64Data);
  const fileName = normalizeText(body?.fileName);
  const width = Number(body?.width || 0) || null;
  const height = Number(body?.height || 0) || null;
  const claimedFileSize = Number(body?.fileSize || 0) || null;

  if (!mimeType || !base64Data) {
    const err = new Error("missing_upload_payload");
    err.status = 400;
    throw err;
  }
  if (!rules.allowedMimeTypes.has(mimeType)) {
    const err = new Error("invalid_mime_type");
    err.status = 400;
    throw err;
  }
  if (!/^[a-z0-9+/]+=*$/i.test(base64Data)) {
    const err = new Error("invalid_base64_payload");
    err.status = 400;
    throw err;
  }

  let buffer;
  try {
    buffer = Buffer.from(base64Data, "base64");
  } catch {
    const err = new Error("invalid_base64_payload");
    err.status = 400;
    throw err;
  }
  if (!buffer.length) {
    const err = new Error("empty_upload");
    err.status = 400;
    throw err;
  }
  if (buffer.length > rules.maxBytes) {
    const err = new Error("file_too_large");
    err.status = 413;
    throw err;
  }
  if (claimedFileSize && Math.abs(claimedFileSize - buffer.length) > 16) {
    const err = new Error("file_size_mismatch");
    err.status = 400;
    throw err;
  }

  const detectedMimeType = detectImageMimeType(buffer);
  if (!detectedMimeType || detectedMimeType !== mimeType) {
    const err = new Error("file_type_mismatch");
    err.status = 400;
    throw err;
  }

  return {
    mimeType,
    fileName,
    width,
    height,
    fileSize: buffer.length,
    buffer,
    extension: extensionForUpload(fileName, mimeType),
  };
}

async function saveImageUpload({ storagePath, mimeType, buffer, cacheControl = "public,max-age=3600" }) {
  const bucket = storage.bucket();
  const file = bucket.file(storagePath);
  await file.save(buffer, {
    metadata: {
      contentType: mimeType,
      cacheControl,
    },
    resumable: false,
  });
  const publicUrl = await getDownloadURL(file);
  return { file, publicUrl };
}

function buildFlagHistoryEntry(eventType, actor, note = "", extra = {}) {
  return {
    eventType,
    actorUid: actor?.uid || "",
    actorEmail: actor?.email || "",
    note: normalizeText(note || ""),
    createdAtIso: new Date().toISOString(),
    ...extra,
  };
}

function buildDuplicateHistoryEntry(eventType, actor, note = "", extra = {}) {
  return {
    eventType,
    actorUid: actor?.uid || "",
    actorEmail: actor?.email || "",
    note: normalizeText(note || ""),
    createdAtIso: new Date().toISOString(),
    ...extra,
  };
}

function mapContentDuplicateDoc(doc) {
  const data = doc.data() || {};
  return {
    id: doc.id,
    imageId: data.imageId || "",
    title: data.title || "",
    author: data.author || "",
    imageType: data.imageType || "",
    releaseCatalog: data.releaseCatalog || "",
    currentImageUrl: data.currentImageUrl || "",
    driveLink: data.driveLink || "",
    duplicateOfImageId: data.duplicateOfImageId || "",
    duplicateOfTitle: data.duplicateOfTitle || "",
    duplicateOfAuthor: data.duplicateOfAuthor || "",
    duplicateOfBook: data.duplicateOfBook || "",
    duplicateOfDriveLink: data.duplicateOfDriveLink || "",
    duplicateMatchType: data.duplicateMatchType || "",
    duplicateFingerprint: data.duplicateFingerprint || "",
    sourceCompletionId: data.sourceCompletionId || "",
    sourceRequestId: data.sourceRequestId || "",
    sourceTool: data.sourceTool || "",
    status: data.status || "pending",
    detectedByUid: data.detectedByUid || "",
    detectedByEmail: data.detectedByEmail || "",
    createdAt: data.createdAt || null,
    reviewedAt: data.reviewedAt || null,
    reviewedBy: data.reviewedBy || "",
    reviewDecision: data.reviewDecision || "",
    reviewNote: data.reviewNote || "",
    moderationHistory: Array.isArray(data.moderationHistory) ? data.moderationHistory : [],
  };
}

function mapSubmissionDoc(doc) {
  const data = doc.data() || {};
  return {
    id: doc.id,
    submissionType: data.submissionType || "",
    title: data.title || "",
    text: data.text || "",
    note: data.note || "",
    imageUrl: data.imageUrl || "",
    imageWidth: Number(data.imageWidth || 0) || 0,
    imageHeight: Number(data.imageHeight || 0) || 0,
    mimeType: data.mimeType || "",
    fileSize: Number(data.fileSize || 0) || 0,
    releaseCatalog: data.releaseCatalog || USER_SUBMISSION_CATALOG,
    status: data.status || "pending",
    reviewNote: data.reviewNote || "",
    contestSubmission: data.contestSubmission === true,
    submissionProgramId: data.submissionProgramId || "",
    submissionProgramName: data.submissionProgramName || "",
    judgingStatus: data.judgingStatus || "",
    contestReviewCount: Number(data.contestReviewCount || 0) || 0,
    contestReviewTarget: Number(data.contestReviewTarget || 0) || 0,
    contestArchived: data.contestArchived === true,
    contestOutcomeStatus: data.contestOutcomeStatus || "undecided",
    contestGraphicsStatus: data.contestGraphicsStatus || "",
    contestGraphicsRequestId: data.contestGraphicsRequestId || "",
    contestGraphicsContentId: data.contestGraphicsContentId || "",
    contestShortlisted: data.contestShortlisted === true,
    contestFinalistExtraReads: Number.isInteger(Number(data.contestFinalistExtraReads)) && Number(data.contestFinalistExtraReads) > 0 ? Number(data.contestFinalistExtraReads) : 0,
    contestExtraReviewerEmails: Array.isArray(data.contestExtraReviewerEmails) ? data.contestExtraReviewerEmails : [],
    contestSpotCheckBatchId: data.contestSpotCheckBatchId || "",
    contestSpotCheckReviewerEmail: data.contestSpotCheckReviewerEmail || "",
    contestScore: Number(data.contestScore || 0) || 0,
    submitterUid: data.submitterUid || "",
    submitterEmail: data.submitterEmail || "",
    submitterDisplayName: data.submitterDisplayName || "",
    likeCount: Number(data.likeCount || 0) || 0,
    movedMeCount: Number(data.movedMeCount || 0) || 0,
    mehCount: Number(data.mehCount || 0) || 0,
    dislikeCount: Number(data.dislikeCount || 0) || 0,
    positiveResponseCount: Number(data.positiveResponseCount || 0) || 0,
    lastSeenPositiveResponseCount: Number(data.lastSeenPositiveResponseCount || 0) || 0,
    createdAt: data.createdAt || null,
    reviewedAt: data.reviewedAt || null,
  };
}

function readMiscValue(misc = "", key = "") {
  const target = normalizeKey(key);
  if (!target) return "";
  return normalizeText(misc)
    .split("|")
    .map((part) => part.trim())
    .find((part) => normalizeKey(part).startsWith(`${target}=`))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim() || "";
}

function classifyExcQualityLane(item = {}) {
  const type = normalizeText(item.imageType).toUpperCase();
  if (type !== "EXC") return "";
  const excerpt = normalizeText(item.excerpt);
  const title = normalizeText(item.poem || item.title);
  if (!normalizeText(item.releaseCatalog)) return "missing_catalog";
  if (!title) return "missing_poem_title";
  if (excerpt.includes("...")) return "photo_instruction_ellipsis";
  if (excerpt.length > 280) return "too_long";
  return "";
}

function buildGraphicDuplicateKeys(item = {}) {
  const keys = [];
  const sourceCompletionId = normalizeKey(
    item.sourceCompletionId
    || readMiscValue(item.misc, "weaverSourceCompletionId")
    || readMiscValue(item.misc, "weaverPigCompletionId")
  );
  if (sourceCompletionId) {
    keys.push({ type: "sourceCompletionId", value: `sourceCompletionId:${sourceCompletionId}` });
  }

  const driveLink = normalizeText(item.driveLink);
  const driveLinkKey = normalizeKey(extractGoogleDriveFileId(driveLink) || driveLink);
  if (driveLinkKey) {
    keys.push({ type: "driveLink", value: `driveLink:${driveLinkKey}` });
  }

  const previewUrl = normalizeText(item.imageUrl);
  const previewKey = normalizeKey(extractGoogleDriveFileId(previewUrl) || previewUrl);
  if (previewKey && previewKey !== driveLinkKey) {
    keys.push({ type: "imageUrl", value: `imageUrl:${previewKey}` });
  }

  const seen = new Set();
  return keys.filter((entry) => {
    if (!entry?.value || seen.has(entry.value)) return false;
    seen.add(entry.value);
    return true;
  });
}

async function createContentDuplicateForItem(item, primary, actor, extra = {}) {
  const existingSnap = await db.collection(COLLECTIONS.contentDuplicates)
    .where("imageId", "==", item.imageId)
    .limit(25)
    .get();
  const existingPending = existingSnap.docs
    .map((doc) => ({ id: doc.id, ...(doc.data() || {}) }))
    .find((row) => row.status === "pending");
  if (existingPending) {
    return { ok: false, reason: "already_captured", duplicate: existingPending };
  }

  const duplicateRef = db.collection(COLLECTIONS.contentDuplicates).doc();
  await duplicateRef.set({
    imageId: item.imageId,
    title: item.title || "",
    author: item.author || "",
    imageType: item.imageType || "",
    releaseCatalog: item.releaseCatalog || "",
    qualityLane: extra.qualityLane || classifyExcQualityLane(item),
    currentImageUrl: item.imageUrl || "",
    driveLink: item.driveLink || "",
    duplicateOfImageId: primary?.imageId || "",
    duplicateOfTitle: primary?.title || "",
    duplicateOfAuthor: primary?.author || "",
    duplicateOfBook: primary?.book || "",
    duplicateOfDriveLink: primary?.driveLink || "",
    duplicateMatchType: extra.duplicateMatchType || "",
    duplicateFingerprint: extra.duplicateFingerprint || "",
    sourceCompletionId: item.sourceCompletionId || "",
    sourceRequestId: item.sourceRequestId || "",
    sourceTool: item.sourceTool || "",
    status: "pending",
    detectedByUid: actor?.uid || "",
    detectedByEmail: actor?.email || "",
    createdAt: FieldValue.serverTimestamp(),
    moderationHistory: [
      buildDuplicateHistoryEntry("duplicate_detected", actor, extra.note || "Captured during Weaver -> Poetry Please import.", {
        duplicateMatchType: extra.duplicateMatchType || "",
        duplicateFingerprint: extra.duplicateFingerprint || "",
        source: extra.source || "weaver_import",
        primaryImageId: primary?.imageId || "",
      }),
    ],
  });

  return { ok: true, duplicateId: duplicateRef.id };
}

async function createContentFlagForItem(item, ctx, note, extra = {}) {
  const existingSnap = await db.collection(COLLECTIONS.contentFlags)
    .where("imageId", "==", item.imageId)
    .limit(25)
    .get();
  const existingPending = existingSnap.docs
    .map((doc) => ({ id: doc.id, ...(doc.data() || {}) }))
    .find((flag) => flag.status === "pending");
  if (existingPending) {
    return { ok: false, reason: "already_flagged", flag: existingPending };
  }

  const flagRef = db.collection(COLLECTIONS.contentFlags).doc();
  await flagRef.set({
    imageId: item.imageId,
    title: item.title || "",
    author: item.author || "",
    imageType: item.imageType || "",
    releaseCatalog: item.releaseCatalog || "",
    currentImageUrl: item.imageUrl || "",
    flaggedByUid: ctx.decoded.uid,
    flaggedByEmail: ctx.decoded.email,
    flaggedByRoles: Array.isArray(ctx.userRecord?.roles) ? ctx.userRecord.roles : [],
    note,
    status: "pending",
    createdAt: FieldValue.serverTimestamp(),
    moderationHistory: [
      buildFlagHistoryEntry("flagged", { uid: ctx.decoded.uid, email: ctx.decoded.email }, note, {
        roles: Array.isArray(ctx.userRecord?.roles) ? ctx.userRecord.roles : [],
        ...extra,
      }),
    ],
  });

  return { ok: true, flagId: flagRef.id };
}

async function getVotesByUser(userId) {
  const list = [];
  let q = db.collection(COLLECTIONS.votes).where("userId", "==", userId).limit(1000);
  let page = await q.get();
  while (!page.empty) {
    page.forEach((d) => {
      const f = d.data() || {};
      if (f.supersededAt) return;
      list.push({
        imageId: f.imageId || "",
        voteType: (f.voteType || "").toLowerCase(),
        userId: f.userId || "",
        timestamp: f.timestamp || null,
      });
    });
    const last = page.docs[page.docs.length - 1];
    page = await db
      .collection(COLLECTIONS.votes)
      .where("userId", "==", userId)
      .startAfter(last)
      .limit(1000)
      .get();
  }
  return list;
}

// A signed-in bootstrap used to re-read every vote the user had ever cast. The
// voted list is now kept in this instance's memory and reused while one cheap
// count query confirms the user's vote documents have not changed. Votes
// recorded by this instance are added in place. Anything else that changes the
// count (a vote through another instance, an account merge) forces a full
// re-read, and the short lifetime bounds changes that keep the count the same
// (a vote superseded after a content correction).
const VOTED_IDS_CACHE_TTL_MS = 10 * 60 * 1000;
const VOTED_IDS_CACHE_MAX_USERS = 500;
const votedIdsCache = new Map();

function votedIdKey(imageId) {
  return normalizeText(imageId || "").toLowerCase();
}

async function readVotedImageIds(userId, firestore) {
  const ids = new Set();
  let docCount = 0;
  const base = () => firestore.collection(COLLECTIONS.votes).where("userId", "==", userId).select("imageId", "supersededAt");
  let page = await base().limit(1000).get();
  while (!page.empty) {
    page.forEach((d) => {
      docCount += 1;
      const f = d.data() || {};
      if (f.supersededAt) return;
      const imageId = votedIdKey(f.imageId);
      if (imageId) ids.add(imageId);
    });
    const last = page.docs[page.docs.length - 1];
    page = await base().startAfter(last).limit(1000).get();
  }
  return { ids, docCount };
}

export async function getUniqueVotedImageIdsByUser(userId, { firestore = db, now = Date.now } = {}) {
  const cached = votedIdsCache.get(userId);
  if (cached && now() - cached.loadedAt < VOTED_IDS_CACHE_TTL_MS) {
    try {
      const counted = await firestore.collection(COLLECTIONS.votes).where("userId", "==", userId).count().get();
      if (Number(counted.data().count) === cached.docCount && votedIdsCache.get(userId) === cached) {
        return new Set(cached.ids);
      }
    } catch (err) {
      console.warn("voted_ids_count_failed", err?.message || err);
    }
  }
  const fresh = await readVotedImageIds(userId, firestore);
  votedIdsCache.delete(userId);
  votedIdsCache.set(userId, { ...fresh, loadedAt: now() });
  while (votedIdsCache.size > VOTED_IDS_CACHE_MAX_USERS) {
    votedIdsCache.delete(votedIdsCache.keys().next().value);
  }
  return new Set(fresh.ids);
}

// Call after this instance has written one vote document for userId.
// writeStartedAt is the time just before that write began. A list loaded
// before then cannot contain the vote, so it is updated in place; a list
// loaded during or after the write may or may not, so it is dropped.
export function noteVoteRecorded(userId, imageId, writeStartedAt) {
  const cached = votedIdsCache.get(userId);
  if (!cached) return;
  if (!(cached.loadedAt < writeStartedAt)) {
    votedIdsCache.delete(userId);
    return;
  }
  cached.docCount += 1;
  const key = votedIdKey(imageId);
  if (key) cached.ids.add(key);
}

export function clearVotedIdsCache() {
  votedIdsCache.clear();
}

async function getVoteDocsByUser(userId) {
  const list = [];
  let page = await db.collection(COLLECTIONS.votes).where("userId", "==", userId).limit(1000).get();
  while (!page.empty) {
    page.forEach((d) => {
      const f = d.data() || {};
      list.push({
        ref: d.ref,
        id: d.id,
        imageId: f.imageId || "",
        voteType: (f.voteType || "").toLowerCase(),
        userId: f.userId || "",
        timestamp: f.timestamp || null,
      });
    });
    const last = page.docs[page.docs.length - 1];
    page = await db
      .collection(COLLECTIONS.votes)
      .where("userId", "==", userId)
      .startAfter(last)
      .limit(1000)
      .get();
  }
  return list;
}

// Reads the vote documents whose userId is one of the given ids, using
// equality "in" queries (30 ids per query) instead of a full collection scan.
export async function getVoteDocsForUserIds(userIds, { firestore = db } = {}) {
  const ids = Array.from(new Set(Array.from(userIds || []).filter(Boolean)));
  const results = [];
  for (let i = 0; i < ids.length; i += 30) {
    const chunk = ids.slice(i, i + 30);
    const base = firestore.collection(COLLECTIONS.votes).where("userId", "in", chunk).limit(1000);
    let page = await base.get();
    while (!page.empty) {
      page.forEach((doc) => results.push(doc.data() || {}));
      if (page.size < 1000) break;
      page = await base.startAfter(page.docs[page.docs.length - 1]).get();
    }
  }
  return results;
}

async function getAllVotes(reason = "unspecified") {
  const startedAt = Date.now();
  const list = [];
  let page = await db.collection(COLLECTIONS.votes).limit(1000).get();
  while (!page.empty) {
    page.forEach((doc) => {
      const data = doc.data() || {};
      if (data.supersededAt) return;
      list.push({
        id: doc.id,
        imageId: data.imageId || "",
        voteType: (data.voteType || "").toLowerCase(),
        userId: data.userId || "",
        timestamp: data.timestamp || null,
      });
    });
    const last = page.docs[page.docs.length - 1];
    page = await db.collection(COLLECTIONS.votes).startAfter(last).limit(1000).get();
  }
  console.info("full_votes_scan", { reason, documentCount: list.length, durationMs: Date.now() - startedAt });
  return list;
}

// ---------------------------------------------------------------------------
// Votes ledger for the scoreboard. Each scoreboard rebuild used to page through
// every vote (~28k documents). The active votes are now kept in Cloud Storage
// and brought up to date with only the votes written or superseded since the
// last sync. Paths that change votes any other way (deletes, imageId remaps,
// votes copied with their old timestamps) call resetVotesLedger, and a full
// rescan runs at least once a day as a backstop.
// ---------------------------------------------------------------------------
const VOTES_LEDGER_PATH = "system/votes-ledger.json";
const VOTES_LEDGER_VERSION = 1;
const VOTES_LEDGER_STATE_DOC_ID = "votes-ledger";
const VOTES_LEDGER_FULL_RESCAN_MS = 24 * 60 * 60 * 1000;
// Re-reads a little before the last sync so a vote committed during it is not missed.
const VOTES_LEDGER_SYNC_OVERLAP_MS = 10 * 60 * 1000;
let votesLedgerCache = null;

export function isVotesLedgerUsable(ledger, nowMs = Date.now(), resetAtMs = 0) {
  if (!ledger || Number(ledger.version || 0) !== VOTES_LEDGER_VERSION) return false;
  if (!(ledger.votes instanceof Map)) return false;
  const fullScanAtMs = Number(ledger.fullScanAtMs || 0);
  if (!fullScanAtMs || !Number(ledger.syncedAtMs || 0)) return false;
  if ((nowMs - fullScanAtMs) >= VOTES_LEDGER_FULL_RESCAN_MS) return false;
  return Number(resetAtMs || 0) < fullScanAtMs;
}

// Applies votes read since the last sync. `written` are votes whose timestamp
// is after the sync point (a superseded one is dropped); `superseded` are ids
// superseded after it. Returns the same Map.
export function applyVotesLedgerChanges(votes, { written = [], superseded = [] } = {}) {
  written.forEach((vote) => {
    if (!vote?.id) return;
    if (vote.supersededAt) votes.delete(vote.id);
    else votes.set(vote.id, {
      id: vote.id,
      imageId: vote.imageId || "",
      voteType: String(vote.voteType || "").toLowerCase(),
      userId: vote.userId || "",
      timestamp: timestampToMs(vote.timestamp) || null,
    });
  });
  superseded.forEach((id) => votes.delete(id));
  return votes;
}

function votesLedgerToJson(ledger) {
  return JSON.stringify({
    version: ledger.version,
    fullScanAtMs: ledger.fullScanAtMs,
    syncedAtMs: ledger.syncedAtMs,
    votes: Array.from(ledger.votes.values()).map((v) => [v.id, v.imageId, v.voteType, v.userId, v.timestamp || 0]),
  });
}

function votesLedgerFromJson(text) {
  const raw = JSON.parse(text);
  const votes = new Map();
  (raw.votes || []).forEach(([id, imageId, voteType, userId, timestamp]) => {
    votes.set(id, { id, imageId, voteType, userId, timestamp: timestamp || null });
  });
  return { version: raw.version, fullScanAtMs: raw.fullScanAtMs, syncedAtMs: raw.syncedAtMs, votes };
}

async function readVotesLedgerResetAtMs() {
  const snap = await db.collection(COLLECTIONS.systemState).doc(VOTES_LEDGER_STATE_DOC_ID).get();
  return Number((snap.data() || {}).resetAtMs || 0);
}

async function readStoredVotesLedger() {
  const file = storage.bucket().file(VOTES_LEDGER_PATH);
  const [exists] = await file.exists();
  if (!exists) return null;
  const [buffer] = await file.download();
  return votesLedgerFromJson(buffer.toString("utf8"));
}

async function readVotesChangedSince(sinceMs) {
  const since = new Date(sinceMs);
  const readAll = async (field) => {
    const out = [];
    const base = db.collection(COLLECTIONS.votes).where(field, ">", since).orderBy(field).limit(1000);
    let page = await base.get();
    while (!page.empty) {
      page.forEach((doc) => out.push({ id: doc.id, ...(doc.data() || {}) }));
      if (page.size < 1000) break;
      page = await base.startAfter(page.docs[page.docs.length - 1]).get();
    }
    return out;
  };
  const [written, supersededDocs] = await Promise.all([readAll("timestamp"), readAll("supersededAt")]);
  return { written, superseded: supersededDocs.map((doc) => doc.id) };
}

// Same rows as getAllVotes (active votes only), from the ledger when it can be trusted.
async function getAllVotesForScoreboard(reason = "scoreboard_rebuild") {
  const startedAt = Date.now();
  let resetAtMs = 0;
  try {
    resetAtMs = await readVotesLedgerResetAtMs();
  } catch (err) {
    console.warn("Votes ledger state read failed; rescanning", err);
    resetAtMs = Number.MAX_SAFE_INTEGER;
  }
  let ledger = votesLedgerCache;
  if (!isVotesLedgerUsable(ledger, startedAt, resetAtMs)) {
    try {
      ledger = await readStoredVotesLedger();
    } catch (err) {
      console.warn("Votes ledger read failed", err);
      ledger = null;
    }
  }
  let mode = "incremental";
  let documentCount = 0;
  let changes = null;
  if (isVotesLedgerUsable(ledger, startedAt, resetAtMs)) {
    try {
      changes = await readVotesChangedSince(ledger.syncedAtMs - VOTES_LEDGER_SYNC_OVERLAP_MS);
    } catch (err) {
      console.warn("Votes ledger sync failed; rescanning", err);
    }
  }
  if (changes) {
    documentCount = changes.written.length + changes.superseded.length;
    applyVotesLedgerChanges(ledger.votes, changes);
    ledger.syncedAtMs = startedAt;
  } else {
    mode = "full";
    const all = await getAllVotes(reason);
    documentCount = all.length;
    ledger = {
      version: VOTES_LEDGER_VERSION,
      fullScanAtMs: startedAt,
      syncedAtMs: startedAt,
      votes: new Map(all.map((vote) => [vote.id, { ...vote, timestamp: timestampToMs(vote.timestamp) || null }])),
    };
  }
  votesLedgerCache = ledger;
  try {
    await storage.bucket().file(VOTES_LEDGER_PATH).save(votesLedgerToJson(ledger), {
      contentType: "application/json; charset=utf-8",
      resumable: false,
      metadata: { cacheControl: "no-store, max-age=0" },
    });
  } catch (err) {
    console.warn("Votes ledger write failed", err);
  }
  console.info("votes_ledger_sync", { reason: `${reason}:${mode}`, documentCount, voteCount: ledger.votes.size, durationMs: Date.now() - startedAt });
  return votesLedgerRows(ledger.votes);
}

// Rows in getAllVotes' order (document id) and timestamp form, so the
// scoreboard's latest-vote tie-breaking is unchanged.
export function votesLedgerRows(votes) {
  return Array.from(votes.values())
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((v) => ({
      id: v.id,
      imageId: v.imageId,
      voteType: v.voteType,
      userId: v.userId,
      timestamp: v.timestamp ? { _seconds: Math.floor(v.timestamp / 1000), _nanoseconds: (v.timestamp % 1000) * 1e6 } : null,
    }));
}

// Forces the next scoreboard rebuild on every instance to rescan all votes.
async function resetVotesLedger(reason = "") {
  votesLedgerCache = null;
  try {
    await db.collection(COLLECTIONS.systemState).doc(VOTES_LEDGER_STATE_DOC_ID)
      .set({ resetAtMs: Date.now(), resetReason: normalizeText(reason) }, { merge: true });
  } catch (err) {
    console.warn("Votes ledger reset failed", err);
  }
}

// Spellings of the author role a user document may carry. Roles are written
// lowercase today; the other spellings keep older documents matching the way
// the previous full-collection scan (which lowercased every role) did.
const AUTHOR_ROLE_SPELLINGS = ["author", "Author", "AUTHOR"];

// Reads only the users who hold the author role, via the roles array index.
// This used to page through the whole users collection on every flagged-content
// rebuild (every 2 minutes per instance), the largest remaining repeated read.
export async function getAuthorVoteUserIds({ firestore = db } = {}) {
  const ids = new Set();
  const base = firestore.collection(COLLECTIONS.users)
    .where("roles", "array-contains-any", AUTHOR_ROLE_SPELLINGS)
    .limit(1000);
  let page = await base.get();
  while (!page.empty) {
    page.forEach((doc) => {
      const data = doc.data() || {};
      const roles = Array.isArray(data.roles) ? data.roles.map(normalizeKey) : [];
      if (!roles.includes("author")) return;
      ids.add(normalizeKey(doc.id));
      if (data.email) ids.add(normalizeKey(data.email));
    });
    if (page.size < 1000) break;
    page = await base.startAfter(page.docs[page.docs.length - 1]).get();
  }
  return ids;
}

export function isActiveAuthorVote(vote = {}, authorVoteUserIds = new Set()) {
  return !vote.supersededAt && authorVoteUserIds.has(normalizeKey(vote.userId || ""));
}

async function getAuthorVoteIdentities() {
  const identities = new Map();
  const [userSnap, profileSnap] = await Promise.all([
    db.collection(COLLECTIONS.users).limit(1000).get(),
    db.collection(COLLECTIONS.authorProfiles).limit(1000).get(),
  ]);
  const profiles = new Map(profileSnap.docs.map((doc) => [doc.id, { id: doc.id, ...(doc.data() || {}) }]));
  const addIdentity = (userKey, profile) => {
    const key = normalizeKey(userKey);
    if (!key || !profile) return;
    const names = uniq([
      profile.displayName,
      profile.name,
      ...(Array.isArray(profile.authorNameVariants) ? profile.authorNameVariants : []),
    ].map(normalizeKey).filter(Boolean));
    if (names.length) identities.set(key, new Set(names));
  };
  userSnap.docs.forEach((doc) => {
    const data = doc.data() || {};
    const profile = profiles.get(data.authorProfileId) || Array.from(profiles.values()).find((item) => item.userId === doc.id);
    addIdentity(doc.id, profile);
    addIdentity(data.email, profile);
  });
  return identities;
}

function timestampToMs(value) {
  if (!value) return 0;
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (typeof value?._seconds === "number") return (value._seconds * 1000) + Math.floor((value._nanoseconds || 0) / 1e6);
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeTimestamp(value) {
  const timestamp = timestampToMs(value);
  return timestamp ? new Date(timestamp) : null;
}

function mapToArr(o) {
  const mediaUrl = (o.imageType || "") === "YT"
    ? (o.youtubeUrl || o.url || o.imageUrl || "")
    : (o.imageUrl || o.videoUrl || o.url || "");
  return [
    o.author || "",
    o.title || "",
    o.book || "",
    o.imageId || "",
    mediaUrl,
    o.bookLink || "",
    o.releaseCatalog || "",
    o.imageType || "",
    o.excerpt || "",
    o.youtubeId || "",
    o.uploadTime || "",
    Number(o.socialViews || 0) || 0,
    Number(o.socialLikes || 0) || 0,
    Number(o.socialComments || 0) || 0,
    Number(o.socialDislikes || 0) || 0,
    o.sourceEvent || "",
    o.sourceEventLabel || "",
    o.assetSet || null,
    bookReviewAttributes(o),
    o.displayPreviewUrl || "",
    o.bookRelation || "",
  ];
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderScoreboardTextPreviewPage(item) {
  const title = normalizeText(item.title || item.poem || "Untitled");
  const author = normalizeText(item.author);
  const book = normalizeText(item.book || item.bookTitle);
  const type = normalizeText(item.imageType || item.type).toUpperCase();
  const typeLabel = type === "FP" ? "Full poem" : type === "EXC" ? "Excerpt" : type || "Text";
  const text = normalizeText(item.excerpt || item.text || "");
  const sourceUrl = normalizeText(item.bookLink || item.driveLink || item.url || "");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} - Poetry Please</title>
  <style>
    :root { color-scheme: light; --bg:#fffdf8; --ink:#231f1a; --muted:#71685c; --line:#e6dccb; --accent:#2f5d62; }
    * { box-sizing: border-box; }
    body { margin:0; background:var(--bg); color:var(--ink); font-family: ui-serif, Georgia, "Times New Roman", serif; }
    main { max-width: 760px; margin: 0 auto; padding: 34px 30px 42px; }
    .eyebrow { margin: 0 0 12px; color: var(--accent); font: 700 12px/1.2 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; letter-spacing: .12em; text-transform: uppercase; }
    h1 { margin: 0; font-size: clamp(30px, 5vw, 48px); line-height: 1.04; font-weight: 700; }
    .meta { margin-top: 12px; color: var(--muted); font: 15px/1.45 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .text { margin-top: 30px; border-top: 1px solid var(--line); padding-top: 26px; white-space: pre-wrap; font-size: 21px; line-height: 1.62; }
    a { color: var(--accent); }
  </style>
</head>
<body>
  <main>
    <p class="eyebrow">${escapeHtml(typeLabel)}</p>
    <h1>${escapeHtml(title)}</h1>
    <div class="meta">
      ${author ? `<div>${escapeHtml(author)}</div>` : ""}
      ${book ? `<div>${escapeHtml(book)}</div>` : ""}
      ${sourceUrl ? `<div><a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">Open source</a></div>` : ""}
    </div>
    <div class="text">${escapeHtml(text)}</div>
  </main>
</body>
</html>`;
}

function mapToCounterArr(o) {
  return [
    o.author || "",
    "",
    o.book || "",
    o.imageId || "",
    "",
    "",
    o.releaseCatalog || "",
    o.imageType || "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    o.sourceEvent || "",
    o.sourceEventLabel || "",
    null,
    bookReviewAttributes(o),
  ];
}

function authorVoteWeight(voteType) {
  const t = normalizeKey(voteType);
  if (t === "dislike") return -100;
  if (t === "like") return 10;
  if (t === "movedme" || t === "moved_me") return 25;
  return 0;
}

function aggregateRatings(voteDocs, options = {}) {
  const authorVoteUserIds = options.authorVoteUserIds || new Set();
  const agg = {};
  for (const v of voteDocs) {
    const id = (v.imageId || "").trim();
    if (!id) continue;
    const t = (v.voteType || "").toLowerCase();
    const isAuthorVote = authorVoteUserIds.has(normalizeKey(v.userId || v.user || ""));
    let w = 0;
    if (isAuthorVote) w = authorVoteWeight(t);
    else if (t === "dislike") w = -1;
    else if (t === "meh") w = 0;
    else if (t === "like") w = 1;
    else if (t === "moved me" || t === "movedme" || t === "moved_me") w = 2;
    if (!agg[id]) agg[id] = { score: 0, total: 0, likes: 0, dislikes: 0, meh: 0, movedMe: 0, authorLikes: 0, authorDislikes: 0, authorMovedMe: 0 };
    agg[id].score += w;
    agg[id].total += 1;
    if (t === "like") agg[id].likes += 1;
    else if (t === "dislike") agg[id].dislikes += 1;
    else if (t === "meh") agg[id].meh += 1;
    else if (t === "moved me" || t === "movedme" || t === "moved_me") agg[id].movedMe += 1;
    if (isAuthorVote) {
      if (t === "like") agg[id].authorLikes += 1;
      else if (t === "dislike") agg[id].authorDislikes += 1;
      else if (t === "moved me" || t === "movedme" || t === "moved_me") agg[id].authorMovedMe += 1;
    }
  }
  const out = {};
  Object.keys(agg).forEach((id) => {
    const { score, total, likes, dislikes, meh, movedMe, authorLikes, authorDislikes, authorMovedMe } = agg[id];
    out[id] = { score, total, rating: total ? score / total : 0, likes, dislikes, meh, movedMe, authorLikes, authorDislikes, authorMovedMe, authorExcluded: authorDislikes > 0 };
  });
  return out;
}

async function readRatingsSnapshot() {
  const metaSnap = await db.collection(COLLECTIONS.systemState).doc(RATINGS_SNAPSHOT_DOC_ID).get();
  if (!metaSnap.exists) return null;
  const meta = metaSnap.data() || {};
  const builtAtMs = timestampToMs(meta.builtAt);
  if (!builtAtMs) return null;
  // An older snapshot format is rebuilt, keeping the staff demotions it recorded.
  if (Number(meta.version || 0) !== RATINGS_SNAPSHOT_VERSION) return { invalidated: true, staffDemotedIds: meta.staffDemotedIds };
  if (timestampToMs(meta.invalidatedAt) >= builtAtMs) return { invalidated: true, staffDemotedIds: meta.staffDemotedIds };
  const storagePath = normalizeText(meta.storagePath);
  if (!storagePath) return null;
  if (ratingsCache.basePayload && ratingsCache.builtAt === builtAtMs && ratingsCache.storagePath === storagePath) {
    return { payload: ratingsCache.basePayload, builtAtMs, authorVoteUserIds: ratingsCache.authorVoteUserIds };
  }
  const [buffer] = await storage.bucket().file(storagePath).download();
  const stored = JSON.parse(buffer.toString("utf8"));
  if (!stored?.ratings || typeof stored.ratings !== "object" || Array.isArray(stored.ratings)
    || !Array.isArray(stored.authorVoteUserIds)) return null;
  ratingsCache.basePayload = stored.ratings;
  ratingsCache.builtAt = builtAtMs;
  ratingsCache.authorVoteUserIds = new Set(stored.authorVoteUserIds);
  ratingsCache.storagePath = storagePath;
  return { payload: stored.ratings, builtAtMs, authorVoteUserIds: ratingsCache.authorVoteUserIds };
}

async function writeRatingsSnapshot(payload, builtAtMs, authorVoteUserIds, staffDemotedIds) {
  const storagePath = `${RATINGS_SNAPSHOT_PATH}/${builtAtMs}-${randomBytes(4).toString("hex")}.json`;
  await storage.bucket().file(storagePath).save(JSON.stringify({
    ratings: payload,
    authorVoteUserIds: [...authorVoteUserIds],
  }), {
    contentType: "application/json; charset=utf-8",
    resumable: false,
    metadata: { cacheControl: "no-store, max-age=0" },
  });
  const ref = db.collection(COLLECTIONS.systemState).doc(RATINGS_SNAPSHOT_DOC_ID);
  const written = await db.runTransaction(async (tx) => {
    const current = await tx.get(ref);
    if (builtAtMs <= timestampToMs(current.data()?.invalidatedAt)) return false;
    if (timestampToMs(current.data()?.builtAt) > builtAtMs) return false;
    tx.set(ref, {
      storagePath,
      version: RATINGS_SNAPSHOT_VERSION,
      builtAt: new Date(builtAtMs),
      updatedBy: "server",
      ...(staffDemotedIds ? { staffDemotedIds } : {}),
    }, { merge: true });
    return true;
  });
  if (!written) return;
  ratingsCache.basePayload = payload;
  ratingsCache.builtAt = builtAtMs;
  ratingsCache.authorVoteUserIds = authorVoteUserIds;
  ratingsCache.storagePath = storagePath;
}

async function rebuildRatingsSnapshot(reason, { refreshStaffDemotions = false, priorStaffDemotedIds = [] } = {}) {
  const builtAtMs = Date.now();
  const [votes, authorVoteUserIds] = await Promise.all([
    getAllVotes(reason),
    getAuthorVoteUserIds(),
  ]);
  // Votes committed after the cutoff are added by the recent-vote query below.
  const baseVotes = votes.filter((vote) => {
    const time = timestampToMs(vote.timestamp);
    return !time || time <= builtAtMs;
  });
  const payload = aggregateRatings(baseVotes, { authorVoteUserIds });
  const users = await db.collection(COLLECTIONS.users)
    .select("roles", "email", "status", "automaticTeamAccess").get();
  const { staff } = staffReviewIdentities(users, { includeFormer: true });
  const latest = latestStaffReviews(baseVotes, staff);
  let staffDemotedIds;
  if (refreshStaffDemotions) {
    staffDemotedIds = [...latest].filter(([, reviews]) =>
      crossesStaffNegativityThreshold(reviews.values())).map(([id]) => id);
  }
  // Sam (9 Dec 2026): an excerpt joins public discovery only once staff have read it,
  // nobody on staff disliked it, and it sits at or above its readers' usual vote.
  const passing = staffPublicPassIds(latest);
  for (const [id, rating] of Object.entries(payload)) {
    if (passing.has(normalizeKey(id))) rating.staffPublicPass = true;
  }
  const shapes = staffVoteShapes(latest);
  for (const [id, rating] of Object.entries(payload)) {
    const key = normalizeKey(id);
    if (shapes.moved.has(key)) rating.staffMoved = true;
    if (shapes.movedMeh.has(key)) rating.staffMovedMeh = true;
  }
  const demoted = new Set(staffDemotedIds || priorStaffDemotedIds);
  if (demoted.size) {
    for (const [id, rating] of Object.entries(payload)) {
      if (demoted.has(normalizeKey(id))) rating.staffDiscoveryDemoted = true;
    }
  }
  await writeRatingsSnapshot(payload, builtAtMs, authorVoteUserIds, staffDemotedIds);
  console.info("ratings_snapshot_rebuilt", { reason, voteCount: baseVotes.length, builtAtMs });
  return { payload, builtAtMs, authorVoteUserIds };
}

async function getVotesAfter(builtAtMs) {
  const votes = [];
  let page = await db.collection(COLLECTIONS.votes)
    .where("timestamp", ">", new Date(builtAtMs))
    .orderBy("timestamp")
    .limit(1000).get();
  while (!page.empty) {
    page.forEach((doc) => {
      const vote = doc.data() || {};
      if (vote.supersededAt) return;
      votes.push({ imageId: vote.imageId || "", voteType: vote.voteType || "", userId: vote.userId || "" });
    });
    const last = page.docs[page.docs.length - 1];
    page = await db.collection(COLLECTIONS.votes)
      .where("timestamp", ">", new Date(builtAtMs))
      .orderBy("timestamp")
      .startAfter(last)
      .limit(1000).get();
  }
  return votes;
}

function mergeRatingsSummaries(base, delta) {
  const out = { ...base };
  const fields = ["score", "total", "likes", "dislikes", "meh", "movedMe", "authorLikes", "authorDislikes", "authorMovedMe"];
  for (const [id, recent] of Object.entries(delta)) {
    const existing = base[id] || {};
    const combined = {};
    for (const field of fields) combined[field] = (Number(existing[field]) || 0) + (Number(recent[field]) || 0);
    combined.rating = combined.total ? combined.score / combined.total : 0;
    combined.authorExcluded = combined.authorDislikes > 0;
    if (existing.staffDiscoveryDemoted === true) combined.staffDiscoveryDemoted = true;
    if (existing.staffPublicPass === true) combined.staffPublicPass = true;
    if (existing.staffMoved === true) combined.staffMoved = true;
    if (existing.staffMovedMeh === true) combined.staffMovedMeh = true;
    out[id] = combined;
  }
  return out;
}

function invalidateRatingsSnapshot() {
  ratingsCache.inFlight = null;
  ratingsCache.generation += 1;
}

async function getRatingsSummaryCached() {
  if (ratingsCache.inFlight) return ratingsCache.inFlight;
  const generation = ratingsCache.generation;
  const inFlight = (async () => {
    let snapshot = await readRatingsSnapshot();
    if (!snapshot || snapshot.invalidated) {
      snapshot = await rebuildRatingsSnapshot("ratings_snapshot_bootstrap", {
        priorStaffDemotedIds: snapshot?.staffDemotedIds || [],
      });
    }
    const recentVotes = await getVotesAfter(snapshot.builtAtMs);
    const delta = aggregateRatings(recentVotes, { authorVoteUserIds: snapshot.authorVoteUserIds });
    const payload = mergeRatingsSummaries(snapshot.payload, delta);
    console.info("ratings_summary_source", { source: "snapshot_plus_recent", recentVoteCount: recentVotes.length });
    return payload;
  })();
  ratingsCache.inFlight = inFlight;
  try {
    return await inFlight;
  } finally {
    if (ratingsCache.inFlight === inFlight && ratingsCache.generation === generation) ratingsCache.inFlight = null;
  }
}

// Keep highly rated work within each group, while leading with visual QI/INT
// and retaining a discovery slot for other content when it is available.
function prioritizeVisualContent(entries, preferredTypes = new Set(["QI", "INT"]), limit = entries.length) {
  const visual = [];
  const other = [];
  for (const entry of entries) {
    const type = normalizeText(entry.item?.imageType || entry.item?.contentType || entry.item?.type).toUpperCase();
    (preferredTypes.has(type) ? visual : other).push(entry);
  }
  const selected = [];
  let visualIndex = 0;
  let otherIndex = 0;
  while (selected.length < limit && (visualIndex < visual.length || otherIndex < other.length)) {
    for (let slot = 0; slot < 2 && selected.length < limit && visualIndex < visual.length; slot += 1) {
      selected.push(visual[visualIndex++]);
    }
    if (selected.length < limit && otherIndex < other.length) selected.push(other[otherIndex++]);
    if (visualIndex >= visual.length && otherIndex < other.length) {
      while (selected.length < limit && otherIndex < other.length) selected.push(other[otherIndex++]);
    }
  }
  return selected;
}

function buildWelcomeBatch(items = [], ratingsSummary = {}, limit = 12) {
  const ranked = items
    .map((item) => {
      const id = normalizeKey(item.imageId || "");
      const rating = ratingsSummary?.[id] || ratingsSummary?.[item.imageId] || {};
      return { item, rating };
    })
    .filter(({ rating }) => Number(rating.total || 0) >= 3 && !rating.authorExcluded)
    .sort((a, b) => (
      (Number(b.rating.score || 0) - Number(a.rating.score || 0))
      || (Number(b.rating.movedMe || 0) - Number(a.rating.movedMe || 0))
      || (Number(b.rating.total || 0) - Number(a.rating.total || 0))
    ));
  const selected = [];
  const bookCounts = new Map();
  const typeCounts = new Map();
  for (const entry of prioritizeVisualContent(ranked)) {
    const bookKey = normalizeKey(entry.item.book || "no-book");
    const typeKey = normalizeKey(entry.item.imageType || "other");
    if ((bookCounts.get(bookKey) || 0) >= 2) continue;
    if ((typeCounts.get(typeKey) || 0) >= 5) continue;
    selected.push(entry.item);
    bookCounts.set(bookKey, (bookCounts.get(bookKey) || 0) + 1);
    typeCounts.set(typeKey, (typeCounts.get(typeKey) || 0) + 1);
    if (selected.length >= limit) break;
  }
  return selected;
}

function buildFeedPayload({ all, votedIds, limit, includeDomainMeta = false, ratingsSummary = null, welcome = false, includeFullRatingsSummary = true }) {
  const newObjs = all.filter((o) => isDefaultFeedContent(o) && !votedIds.has((o.imageId || "").trim().toLowerCase()));
  const welcomeBatch = welcome && ratingsSummary
    ? buildWelcomeBatch(newObjs, ratingsSummary, Math.min(limit, 12))
    : [];
  const batch = welcomeBatch.length >= 8 ? welcomeBatch : sampleItems(newObjs, limit);
  const batchIds = new Set(batch.map(item => normalizeKey(item.imageId)));
  const responseRatings = ratingsSummary && !includeFullRatingsSummary
    ? Object.fromEntries(Object.entries(ratingsSummary).filter(([id]) => batchIds.has(normalizeKey(id))))
    : ratingsSummary;
  const releaseCatalogs = uniqueReleaseCatalogs(all);
  const imageTypes = [...new Set(all.map((o) => o.imageType).filter(Boolean))].sort();
  const sourceEvents = [...new Set(all.map((o) => o.sourceEventLabel || o.sourceEvent).filter(Boolean))].sort();

  return {
    allGraphics: includeDomainMeta ? all.map(mapToCounterArr) : [],
    newGraphics: batch.map(mapToArr),
    totalImages: all.length,
    votedImagesCount: all.length - newObjs.length,
    remainingImagesCount: newObjs.length,
    releaseCatalogs,
    imageTypes,
    sourceEvents,
    feedMode: welcomeBatch.length >= 8 ? "welcome" : "ranked",
    calibrationTarget: welcomeBatch.length >= 8 ? 8 : 0,
    ...(responseRatings ? { ratingsSummary: responseRatings } : {}),
  };
}

function matchesFilterValue(actual, expected) {
  if (!normalizeText(expected)) return true;
  return normalizeKey(actual) === normalizeKey(expected);
}

function normalizeCatalogFilterValue(value = "") {
  const text = normalizeText(value);
  return normalizeKey(text) === "shortformcontest" ? "Contest" : text;
}

function uniqueReleaseCatalogs(items = []) {
  return [...new Set(items.map((item) => normalizeCatalogFilterValue(item.releaseCatalog)).filter(Boolean))].sort();
}

function matchesCatalogFilterValue(actual, expected) {
  if (!normalizeText(expected)) return true;
  return normalizeKey(normalizeCatalogFilterValue(actual)) === normalizeKey(normalizeCatalogFilterValue(expected));
}

// Book cover photos (type BC) have their own lane: they show only when that
// type is picked, never in the unfiltered feed.
function isDefaultFeedContent(item) {
  return normalizeText(item?.imageType).toUpperCase() !== "BC";
}

function matchesRequestedType(item, requestedType) {
  const type = normalizeText(requestedType).toUpperCase();
  if (!type) return isDefaultFeedContent(item);
  const actual = normalizeText(item?.imageType).toUpperCase();
  if (type === "VIDEO") return actual === "VV" || actual === "YT";
  if (type === "PROMO") return actual === "QI" || actual === "INT" || actual === "EXC";
  return actual === type;
}

// The app re-filters by releaseCatalog in the browser, so only public embeds
// match a preserved eventReleaseCatalog.
function filterContentByFeedFilters(items, filters = {}, { includeEventCatalogs = false } = {}) {
  const allWinnerTypes = filters.bookGroup === "chapbook-winners" && normalizeKey(filters.type) === "all";
  return (items || []).filter((item) => {
    if (!allWinnerTypes && !matchesRequestedType(item, filters.type)) return false;
    if (!matchesBookReviewGroup(item, filters)) return false;
    const catalogs = includeEventCatalogs ? contentReleaseCatalogs(item) : [item?.releaseCatalog];
    if (normalizeText(filters.catalog) && !catalogs.some((catalog) => matchesCatalogFilterValue(catalog, filters.catalog))) return false;
    if (!matchesFilterValue(item?.author, filters.author)) return false;
    if (!matchesFilterValue(item?.book, filters.book)) return false;
    if (!matchesFilterValue(item?.sourceEvent, filters.event) && !matchesFilterValue(item?.sourceEventLabel, filters.event)) return false;
    if (normalizeText(filters.type).toUpperCase() === "FP") {
      const maxCharacters = parseOptionalCount(filters.maxCharacters);
      const maxLines = parseOptionalCount(filters.maxLines);
      const includeMetadata = parseBoolean(filters.includeLengthMetadata);
      if (maxCharacters !== null && countPoemCharacters(item, includeMetadata) > maxCharacters) return false;
      if (maxLines !== null && countPoemLines(item, includeMetadata) > maxLines) return false;
    }
    return true;
  });
}

function firstNonEmpty(...values) {
  for (const value of values) {
    const normalized = normalizeText(value);
    if (normalized) return normalized;
  }
  return "";
}

function firstArray(...values) {
  for (const value of values) {
    if (Array.isArray(value) && value.length) return value;
  }
  return [];
}

function normalizeWeaverGraphicsPayload(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  return firstArray(
    payload.items,
    payload.records,
    payload.results,
    payload.requests,
    payload.data,
    payload.graphics,
    payload.completedGraphics
  );
}

function flattenWeaverGraphicsRecords(payload) {
  return normalizeWeaverGraphicsPayload(payload)
    .filter((record) => record && typeof record === "object")
    .map((record, parentIndex) => ({
      ...record,
      __weaverParentRecord: record,
      __weaverExcerpts: firstArray(
        record.excerpts,
        record.groupedExcerpts,
        record.requestExcerpts,
        record.lines
      ),
      __weaverParentIndex: parentIndex,
      __weaverAssetIndex: 0,
    }));
}

function deriveWeaverGraphicsDocId(record, defaultImageType = "QI") {
  const parent = record?.__weaverParentRecord || {};
  const normalizedType = normalizeText(record?.contentType || record?.imageType || defaultImageType).toUpperCase();
  const explicit = sanitizeDocIdSegment(firstNonEmpty(
    record.docId,
    record.imageId,
    record.contentId,
    normalizedType === "FPI" ? record.sourceRecordId : "",
    record.sourceCompletionId,
    record.graphicId,
    record.completedGraphicId,
    record.assetId,
    record.outputId,
    record.resultId
  ));
  if (explicit) return explicit;

  const requestId = sanitizeDocIdSegment(firstNonEmpty(
    record.graphicsRequestId,
    record.requestId,
    parent.graphicsRequestId,
    parent.requestId
  ));
  const excerptId = sanitizeDocIdSegment(firstNonEmpty(
    record.excerptId,
    record.sourceExcerptId,
    record.__weaverExcerpts?.[0]?.excerptId,
    record.__weaverExcerpts?.[0]?.sourceExcerptId
  ));
  if (requestId && excerptId) return `${requestId}-${excerptId}`.toUpperCase();

  const bookShortener = sanitizeDocIdSegment(firstNonEmpty(
    record.bookShortener,
    parent.bookShortener,
    record.bookCode,
    parent.bookCode
  ));
  const title = firstNonEmpty(
    record.title,
    record.poemTitle,
    record.poem,
    record.excerptTitle,
    record.displayTitle,
    record.__weaverExcerpts?.[0]?.title,
    record.__weaverExcerpts?.[0]?.poemTitle,
    record.__weaverExcerpts?.[0]?.poem
  );
  if (bookShortener && title) {
    return `${bookShortener}-${defaultImageType}-${slugify(title)}`.toUpperCase();
  }
  if (requestId) {
    return `${requestId}-${String((record.__weaverAssetIndex || 0) + 1).padStart(2, "0")}`.toUpperCase();
  }
  return "";
}

function mapWeaverGraphicRecord(record, options = {}) {
  const defaultImageType = normalizeText(options.defaultImageType || "QI").toUpperCase();
  const parent = record?.__weaverParentRecord || {};
  const firstExcerpt = (record?.__weaverExcerpts || []).find((entry) => entry && typeof entry === "object") || {};
  const author = canonicalizeAuthorName(firstNonEmpty(record.author, parent.author, firstExcerpt.author));
  const book = firstNonEmpty(record.book, parent.book, firstExcerpt.book);
  const catalogBookMetadata = lookupCatalogBookMetadata(book, author);
  const bookShortener = sanitizeDocIdSegment(firstNonEmpty(
    record.bookShortener,
    parent.bookShortener,
    firstExcerpt.bookShortener,
    record.bookCode,
    parent.bookCode,
    catalogBookMetadata?.bookShortener
  ));
  const docId = deriveWeaverGraphicsDocId(record, defaultImageType);
  const assetLinkUrl = firstNonEmpty(
    record.assetLinkUrl,
    record.assetUrl,
    record.driveLink,
    record.sourceDriveLink,
    record.assetDriveLink,
    record.publicUrl,
    record.storageUrl,
    record.outputUrl,
    record.url,
    record.finalUrl,
    record.hostedUrl
  );
  const imageUrl = firstNonEmpty(
    record.previewUrl,
    record.assetPreviewUrl,
    record.imageUrl,
    assetLinkUrl
  );

  const excerptText = firstNonEmpty(
    record.quoteText,
    record.excerpt,
    record.excerptText,
    firstExcerpt.excerpt,
    firstExcerpt.excerptText
  );

  const miscParts = [
    firstNonEmpty(record.graphicsRequestId, parent.graphicsRequestId) && `weaverGraphicsRequestId=${firstNonEmpty(record.graphicsRequestId, parent.graphicsRequestId)}`,
    firstNonEmpty(record.pigCompletionId, parent.pigCompletionId) && `weaverPigCompletionId=${firstNonEmpty(record.pigCompletionId, parent.pigCompletionId)}`,
    firstNonEmpty(record.sourceRequestId, parent.sourceRequestId) && `weaverSourceRequestId=${firstNonEmpty(record.sourceRequestId, parent.sourceRequestId)}`,
    firstNonEmpty(record.sourceCompletionId, parent.sourceCompletionId) && `weaverSourceCompletionId=${firstNonEmpty(record.sourceCompletionId, parent.sourceCompletionId)}`,
    firstNonEmpty(record.storageTarget, parent.storageTarget) && `weaverStorageTarget=${firstNonEmpty(record.storageTarget, parent.storageTarget)}`,
    firstNonEmpty(record.graphicsQcDecision, parent.graphicsQcDecision) && `weaverQcDecision=${firstNonEmpty(record.graphicsQcDecision, parent.graphicsQcDecision)}`,
    firstNonEmpty(record.graphicsQcUpdatedAt, parent.graphicsQcUpdatedAt) && `weaverQcUpdatedAt=${firstNonEmpty(record.graphicsQcUpdatedAt, parent.graphicsQcUpdatedAt)}`,
    firstNonEmpty(record.qcApprovedAt, parent.qcApprovedAt) && `weaverQcApprovedAt=${firstNonEmpty(record.qcApprovedAt, parent.qcApprovedAt)}`,
    firstNonEmpty(record.graphicsQcNote, parent.graphicsQcNote) && `weaverQcNote=${firstNonEmpty(record.graphicsQcNote, parent.graphicsQcNote)}`,
    firstNonEmpty(record.qcNote, parent.qcNote) && `weaverQcNote=${firstNonEmpty(record.qcNote, parent.qcNote)}`,
    firstNonEmpty(record.productionNotes, parent.productionNotes) && `weaverProductionNotes=${firstNonEmpty(record.productionNotes, parent.productionNotes)}`,
    firstNonEmpty(record.sourceTool, parent.sourceTool) && `weaverSourceTool=${firstNonEmpty(record.sourceTool, parent.sourceTool)}`,
    firstNonEmpty(record.requestStatus, parent.requestStatus) && `weaverRequestStatus=${firstNonEmpty(record.requestStatus, parent.requestStatus)}`,
    firstNonEmpty(record.completedAt, parent.completedAt) && `weaverCompletedAt=${firstNonEmpty(record.completedAt, parent.completedAt)}`,
    firstNonEmpty(record.sourceExcerptId, firstExcerpt.excerptId, firstExcerpt.sourceExcerptId) && `weaverExcerptId=${firstNonEmpty(record.sourceExcerptId, firstExcerpt.excerptId, firstExcerpt.sourceExcerptId)}`,
    excerptText && `sourceExcerpt=${excerptText.slice(0, 280)}`,
  ].filter(Boolean).join(" | ");

  return {
    docId,
    contentId: docId,
    imageId: docId,
    imageType: defaultImageType,
    sourceCompletionId: firstNonEmpty(record.sourceCompletionId, parent.sourceCompletionId, record.pigCompletionId, parent.pigCompletionId),
    sourceRequestId: firstNonEmpty(record.sourceRequestId, parent.sourceRequestId, record.graphicsRequestId, parent.graphicsRequestId),
    sourceCompletedAt: firstNonEmpty(record.completedAt, parent.completedAt),
    sourceTool: firstNonEmpty(record.sourceTool, parent.sourceTool),
    sourceRecordId: firstNonEmpty(record.sourceRecordId, parent.sourceRecordId, record.id, parent.id),
    sourceSystem: firstNonEmpty(record.sourceSystem, parent.sourceSystem, "weaver"),
    pigProjectId: normalizeText(record.pigProjectId),
    editableProjectFileId: normalizeText(record.editableProjectFileId),
    editableProjectUrl: normalizeText(record.editableProjectUrl),
    bookShortener: sanitizeDocIdSegment(firstNonEmpty(
      record.bookShortener,
      parent.bookShortener,
      firstExcerpt.bookShortener,
      record.bookCode,
      parent.bookCode,
      catalogBookMetadata?.bookShortener
    )),
    author,
    book,
    title: firstNonEmpty(
      record.poemTitle,
      record.title,
      record.poemTitle,
      record.poem,
      record.displayTitle,
      parent.title,
      parent.poemTitle,
      firstExcerpt.title,
      firstExcerpt.poemTitle,
      firstExcerpt.poem
    ),
    sourceText: excerptText,
    imageUrl,
    assetSet: normalizeGraphicAssetSet(record.assetSet),
    syntheticTest: record.syntheticTest === true,
    driveLink: firstNonEmpty(
      record.assetLinkUrl,
      record.driveLink,
      record.sourceDriveLink,
      record.assetDriveLink,
      parent.driveLink,
      parent.sourceDriveLink
    ),
    bookLink: firstNonEmpty(
      record.bookLink,
      parent.bookLink,
      firstExcerpt.bookLink,
      catalogBookMetadata?.bookLink
    ),
    releaseCatalog: firstNonEmpty(
      record.releaseCatalog,
      parent.releaseCatalog,
      firstExcerpt.releaseCatalog,
      catalogBookMetadata?.releaseCatalog
    ),
    sourceEvent: firstNonEmpty(record.sourceEvent, parent.sourceEvent, firstExcerpt.sourceEvent),
    sourceEventLabel: firstNonEmpty(record.sourceEventLabel, parent.sourceEventLabel, firstExcerpt.sourceEventLabel),
    pageNumber: firstNonEmpty(record.pageNumber, parent.pageNumber, firstExcerpt.pageNumber),
    ocrText: firstNonEmpty(record.ocrText, record.extractedText, record.transcription, parent.ocrText),
    reviewStatus: firstNonEmpty(record.reviewStatus, parent.reviewStatus, defaultImageType === "FPI" ? "needs_ocr" : ""),
    misc: miscParts,
  };
}

function shouldImportWeaverGraphicRecord(record, options = {}) {
  const defaultImageType = normalizeText(options.defaultImageType || "QI").toUpperCase();
  const isFullPoemImage = defaultImageType === "FPI";
  if (isFullPoemImage && firstNonEmpty(record?.driveLink, record?.assetLinkUrl, record?.assetUrl, record?.publicUrl, record?.storageUrl, record?.imageUrl, record?.url)) {
    return true;
  }
  if (firstNonEmpty(record?.sourceCompletionId, record?.__weaverParentRecord?.sourceCompletionId)) {
    return !!firstNonEmpty(record?.driveLink, record?.assetLinkUrl, record?.assetUrl, record?.publicUrl, record?.storageUrl);
  }
  const storageTarget = normalizeKey(firstNonEmpty(record?.storageTarget, record?.__weaverParentRecord?.storageTarget));
  const qcDecision = normalizeKey(firstNonEmpty(record?.graphicsQcDecision, record?.__weaverParentRecord?.graphicsQcDecision));
  const assetLinkUrl = firstNonEmpty(record?.assetLinkUrl, record?.assetUrl, record?.publicUrl, record?.storageUrl);
  return storageTarget === "pig_sheet" && qcDecision === "approve" && !!assetLinkUrl;
}

async function resolveWeaverGraphicIdentity(item) {
  if (normalizeText(item.imageType).toUpperCase() !== "FPI") return item;
  const poem = await db.collection(COLLECTIONS.fullPoems).doc(item.docId).get();
  if (!poem.exists) return item;

  const completionId = sanitizeDocIdSegment(item.sourceCompletionId);
  const conflict = () => Object.assign(new Error("fpi_poem_identity_collision"), { status: 409 });
  if (!completionId || normalizeKey(completionId) === normalizeKey(item.docId)) throw conflict();

  const [legacy, target, targetPoem] = await Promise.all([
    db.collection(COLLECTIONS.graphics).doc(item.docId).get(),
    db.collection(COLLECTIONS.graphics).doc(completionId).get(),
    db.collection(COLLECTIONS.fullPoems).doc(completionId).get(),
  ]);
  if (legacy.exists || targetPoem.exists) throw conflict();
  if (target.exists && (
    normalizeText(target.data()?.sourceCompletionId) !== normalizeText(item.sourceCompletionId)
    || normalizeText(target.data()?.sourceRequestId) !== normalizeText(item.sourceRequestId)
    || normalizeText(target.data()?.imageType).toUpperCase() !== "FPI"
  )) throw conflict();

  return { ...item, docId: completionId, contentId: completionId, imageId: completionId };
}

async function buildWeaverGraphicsDuplicatePlan(mappedItems = []) {
  const existingGraphics = await getAllFrom(COLLECTIONS.graphics);
  const existingByDuplicateKey = new Map();

  existingGraphics.forEach((item) => {
    buildGraphicDuplicateKeys(item).forEach((entry) => {
      if (!existingByDuplicateKey.has(entry.value)) {
        existingByDuplicateKey.set(entry.value, {
          imageId: item.imageId || item.id || "",
          imageType: item.imageType || "",
          title: item.title || "",
          author: item.author || "",
          book: item.book || "",
          imageUrl: item.imageUrl || "",
          driveLink: item.driveLink || "",
          duplicateMatchType: entry.type,
        });
      }
    });
  });

  const acceptedItems = [];
  const duplicateItems = [];
  const acceptedByDuplicateKey = new Map();

  mappedItems.forEach((item) => {
    const duplicateKeys = buildGraphicDuplicateKeys(item);
    let primary = null;
    let matchedKey = null;

    for (const entry of duplicateKeys) {
      const existingPrimary = existingByDuplicateKey.get(entry.value);
      if (existingPrimary && normalizeKey(existingPrimary.imageId) !== normalizeKey(item.imageId)) {
        primary = existingPrimary;
        matchedKey = entry;
        break;
      }
      const acceptedPrimary = acceptedByDuplicateKey.get(entry.value);
      if (acceptedPrimary && normalizeKey(acceptedPrimary.imageId) !== normalizeKey(item.imageId)) {
        primary = acceptedPrimary;
        matchedKey = entry;
        break;
      }
    }

    if (primary && matchedKey) {
      duplicateItems.push({
        ...item,
        duplicateMatchType: matchedKey.type,
        duplicateFingerprint: matchedKey.value,
        primaryImageId: primary.imageId || "",
        primaryImageType: primary.imageType || "",
        primaryTitle: primary.title || "",
        primaryAuthor: primary.author || "",
        primaryBook: primary.book || "",
        primaryImageUrl: primary.imageUrl || "",
        primaryDriveLink: primary.driveLink || "",
      });
      return;
    }

    acceptedItems.push(item);
    duplicateKeys.forEach((entry) => {
      if (!acceptedByDuplicateKey.has(entry.value)) {
        acceptedByDuplicateKey.set(entry.value, {
          imageId: item.imageId || "",
          imageType: item.imageType || "",
          title: item.title || "",
          author: item.author || "",
          book: item.book || "",
          imageUrl: item.imageUrl || "",
          driveLink: item.driveLink || "",
          duplicateMatchType: entry.type,
        });
      }
    });
  });

  return { acceptedItems, duplicateItems };
}

async function fetchRemoteJson(sourceUrl) {
  const target = normalizeText(sourceUrl);
  if (!/^https?:\/\//i.test(target)) {
    const err = new Error("invalid_source_url");
    err.status = 400;
    throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(target, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      const err = new Error(`source_fetch_failed_${response.status}`);
      err.status = 400;
      throw err;
    }
    return await response.json();
  } catch (err) {
    if (err?.name === "AbortError") {
      const timeoutErr = new Error("source_fetch_timeout");
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function buildWeaverGraphicsImportItems(rawPayload, options = {}) {
  const defaultImageType = normalizeText(options.defaultImageType || "QI").toUpperCase();
  return flattenWeaverGraphicsRecords(rawPayload)
    .filter((record) => shouldImportWeaverGraphicRecord(record, { defaultImageType }))
    .map((record) => mapWeaverGraphicRecord(record, { defaultImageType }))
    .filter((item) => item.docId && item.imageUrl);
}

function normalizeLengthText(value = "") {
  return String(value ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
}

function buildPoemLengthText(item = {}, includeMetadata = false) {
  const poemText = normalizeLengthText(item.excerpt || item.fullText || item.text || item.ocrText || "");
  if (!includeMetadata) return poemText;
  return [item.author || "", item.title || item.poem || "", poemText]
    .map(normalizeLengthText)
    .filter(Boolean)
    .join("\n");
}

function countPoemCharacters(item = {}, includeMetadata = false) {
  return buildPoemLengthText(item, includeMetadata).length;
}

function countPoemLines(item = {}, includeMetadata = false) {
  const text = buildPoemLengthText(item, includeMetadata);
  return text ? text.split("\n").length : 0;
}

function parseOptionalCount(value) {
  if (value === undefined || value === null || normalizeText(value) === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : null;
}

function parseBoolean(value) {
  return value === true || ["1", "true", "yes"].includes(normalizeText(value).toLowerCase());
}

function resolveScoreboardBookTitle(item = {}) {
  return resolveCanonicalCatalogMetadata(item).book;
}

function resolvePigIdHygieneOverride(data = {}) {
  const authorKey = normalizeCatalogLookupKey(data.author || "");
  const titleKey = normalizeCatalogLookupKey(data.title || data.poem || "");
  const bookKey = normalizeCatalogLookupKey(data.book || "");
  if (bookKey === "short form contest may 2026" || bookKey === "short form 2026") {
    return {
      book: "Short Form 2026",
      releaseCatalog: "Contest",
      bookShortener: "SFC",
    };
  }
  if (authorKey === "neil hilborn" && titleKey === "audiobook") {
    return {
      book: "The Future",
      releaseCatalog: "Spring 2018",
      bookShortener: "TF",
    };
  }
  if (bookKey === "i ll fly away") {
    return {
      book: "I'll Fly Away",
      releaseCatalog: "Fall 2020",
      bookShortener: "IFA",
    };
  }
  if (bookKey === "a love song a death rattle a battle cry") {
    return {
      book: "A Love Song, A Death Rattle, A Battle Cry",
      releaseCatalog: "Spring 2018",
      bookShortener: "ALSA",
    };
  }
  if (bookKey === "so stranger") {
    return {
      book: "So, Stranger",
      releaseCatalog: "Spring 2022",
      bookShortener: "SS",
    };
  }
  if (bookKey === "don t be afraid to be bad a big book of button poetry writing prompts") {
    return {
      book: "DON’T BE AFRAID TO BE BAD",
      releaseCatalog: "Spring 2026",
      bookShortener: "DBAT",
    };
  }
  if (bookKey === "stunt water the work of buddy wakefield") {
    return {
      book: "Stunt Water",
      releaseCatalog: "Spring 2026",
      bookShortener: "SW",
    };
  }
  return {};
}

function buildPigIdHygieneCandidate(doc, existingIds = new Set(), existingById = new Map()) {
  const data = doc.data() || {};
  const override = resolvePigIdHygieneOverride(data);
  const currentId = normalizeText(data.imageId || data.contentId || doc.id);
  const currentKey = normalizeKey(currentId);
  const imageType = normalizeText(data.imageType || "").toUpperCase();
  const canonical = resolveCanonicalCatalogMetadata({
    ...data,
    book: override.book || data.book || "",
    bookShortener: override.bookShortener || data.bookShortener || "",
    releaseCatalog: override.releaseCatalog || data.releaseCatalog || "",
  });
  const matched = canonical.match;
  const bookShortener = sanitizeDocIdSegment(override.bookShortener || data.bookShortener || canonical.bookShortener || "");
  const title = normalizeText(data.title || data.poem || "");
  const canonicalBook = normalizeText(canonical.book || override.book || data.book || "");
  const canonicalShortener = sanitizeDocIdSegment(canonical.bookShortener || bookShortener);
  const canonicalCatalog = normalizeText(canonical.releaseCatalog || override.releaseCatalog || data.releaseCatalog || "");
  const proposedId = bookShortener && imageType && title
    ? `${bookShortener}-${imageType}-${slugify(title)}`.toUpperCase()
    : "";
  const metadataFixEligible = !!matched && (
    (canonicalBook && normalizeKey(canonicalBook) !== normalizeKey(data.book || ""))
    || (canonicalShortener && sanitizeDocIdSegment(data.bookShortener || "") !== canonicalShortener)
    || (canonicalCatalog && normalizeKey(canonicalCatalog) !== normalizeKey(data.releaseCatalog || ""))
  );
  const reasons = [];
  if (!currentKey.startsWith("pig-")) reasons.push("not_pig_id");
  if (imageType !== "QI") reasons.push("not_qi");
  if (!bookShortener) reasons.push("missing_book_shortener");
  if (!title) reasons.push("missing_title");
  if (!canonicalBook) reasons.push("missing_book");
  if (!proposedId) reasons.push("missing_proposed_id");
  if (normalizeKey(proposedId) === currentKey) reasons.push("already_canonical");
  const existingCollision = proposedId ? existingById.get(normalizeKey(proposedId)) : null;
  if (existingCollision) reasons.push("id_collision");
  return {
    docId: doc.id,
    currentId,
    proposedId,
    eligible: reasons.length === 0,
    metadataFixEligible,
    reasons,
    author: normalizeText(data.author || ""),
    title,
    book: normalizeText(data.book || ""),
    canonicalBook,
    releaseCatalog: canonicalCatalog,
    originalReleaseCatalog: normalizeText(data.releaseCatalog || ""),
    imageType,
    bookShortener: canonicalShortener || bookShortener,
    imageUrl: normalizeText(data.imageUrl || data.url || ""),
    collisionImageUrl: normalizeText(existingCollision?.imageUrl || existingCollision?.url || ""),
  };
}

async function buildPigIdHygienePlan() {
  const snap = await db.collection(COLLECTIONS.graphics).get();
  const existingIds = new Set();
  const existingById = new Map();
  snap.docs.forEach((doc) => {
    const data = doc.data() || {};
    [doc.id, data.imageId, data.contentId].forEach((value) => {
      const key = normalizeKey(value || "");
      if (key) existingIds.add(key);
      if (key) existingById.set(key, { id: doc.id, ...data });
    });
  });
  const rows = snap.docs
    .map((doc) => buildPigIdHygieneCandidate(doc, existingIds, existingById))
    .filter((row) => normalizeKey(row.currentId).startsWith("pig-"));
  const reserveProposedId = (baseId, currentImageUrl = "") => {
    const baseKey = normalizeKey(baseId);
    const currentAssetKey = normalizeKey(currentImageUrl || "");
    const existing = existingById.get(baseKey);
    if (existing) {
      const existingAssetKey = normalizeKey(existing.imageUrl || existing.url || "");
      if (currentAssetKey && existingAssetKey && currentAssetKey === existingAssetKey) {
        return { proposedId: baseId, blockedReason: "duplicate_graphic_review" };
      }
    }
    for (let suffix = existing ? 2 : 1; suffix <= 50; suffix += 1) {
      const candidate = suffix === 1 ? baseId : `${baseId}-${suffix}`;
      const key = normalizeKey(candidate);
      if (!existingIds.has(key)) {
        existingIds.add(key);
        return { proposedId: candidate, suffix };
      }
      const candidateExisting = existingById.get(key);
      const candidateAssetKey = normalizeKey(candidateExisting?.imageUrl || candidateExisting?.url || "");
      if (currentAssetKey && candidateAssetKey && currentAssetKey === candidateAssetKey) {
        return { proposedId: candidate, blockedReason: "duplicate_graphic_review" };
      }
    }
    return { proposedId: baseId, blockedReason: "suffix_exhausted" };
  };
  rows.forEach((row) => {
    if (!row.proposedId || !row.reasons.includes("id_collision")) return;
    const collision = reserveProposedId(row.proposedId, row.imageUrl);
    row.duplicateBaseId = row.proposedId;
    row.proposedId = collision.proposedId;
    row.reasons = row.reasons.filter((reason) => reason !== "id_collision");
    if (collision.blockedReason) {
      row.eligible = false;
      row.reasons = uniq([...row.reasons, collision.blockedReason]);
      return;
    }
    row.eligible = row.reasons.length === 0;
    row.uniqueGraphicWithDuplicateName = Number(collision.suffix || 1) > 1;
    row.collisionResolvedWithSuffix = row.uniqueGraphicWithDuplicateName;
  });
  const proposedGroups = new Map();
  rows.forEach((row) => {
    const key = normalizeKey(row.proposedId);
    if (!key) return;
    proposedGroups.set(key, [...(proposedGroups.get(key) || []), row]);
  });
  proposedGroups.forEach((group, key) => {
    if (group.length <= 1) return;
    const seenAssetUrls = new Set();
    group
      .sort((a, b) => normalizeText(a.currentId).localeCompare(normalizeText(b.currentId)))
      .forEach((row, index) => {
        const assetKey = normalizeKey(row.imageUrl || "");
        row.duplicateGroupSize = group.length;
        row.duplicateBaseId = row.proposedId;
        if (assetKey && seenAssetUrls.has(assetKey)) {
          row.eligible = false;
          row.reasons = uniq([...row.reasons.filter((reason) => reason !== "duplicate_proposed_id"), "duplicate_graphic_review"]);
          return;
        }
        if (assetKey) seenAssetUrls.add(assetKey);
        if (row.reasons.length) return;
        const suffix = index + 1;
        row.proposedId = suffix === 1 ? row.proposedId : `${row.proposedId}-${suffix}`;
        row.uniqueGraphicWithDuplicateName = suffix > 1;
        if (existingIds.has(normalizeKey(row.proposedId))) {
          row.eligible = false;
          row.reasons = uniq([...row.reasons, "id_collision_after_suffix"]);
        }
      });
  });
  rows.sort((a, b) => (
    Number(b.eligible) - Number(a.eligible)
    || normalizeText(a.releaseCatalog).localeCompare(normalizeText(b.releaseCatalog))
    || normalizeText(a.canonicalBook || a.book).localeCompare(normalizeText(b.canonicalBook || b.book))
    || normalizeText(a.currentId).localeCompare(normalizeText(b.currentId))
  ));
  return rows;
}

async function applyPigIdHygieneRows(rows = [], actor = {}) {
  const eligibleRows = rows.filter((row) => row.eligible).slice(0, 100);
  const metadataRows = rows.filter((row) => !row.eligible && row.metadataFixEligible).slice(0, 250);
  const results = [];
  for (const row of eligibleRows) {
    const oldRef = db.collection(COLLECTIONS.graphics).doc(row.docId);
    const oldSnap = await oldRef.get();
    if (!oldSnap.exists) {
      results.push({ ok: false, currentId: row.currentId, proposedId: row.proposedId, error: "source_missing" });
      continue;
    }
    const targetRef = db.collection(COLLECTIONS.graphics).doc(row.proposedId);
    const targetSnap = await targetRef.get();
    if (targetSnap.exists) {
      results.push({ ok: false, currentId: row.currentId, proposedId: row.proposedId, error: "target_exists" });
      continue;
    }
    const existing = oldSnap.data() || {};
    const next = {
      ...existing,
      imageId: row.proposedId,
      contentId: row.proposedId,
      book: row.canonicalBook || existing.book || "",
      bookShortener: row.bookShortener || existing.bookShortener || "",
      releaseCatalog: row.releaseCatalog || existing.releaseCatalog || "",
      previousImageIds: uniq([...(Array.isArray(existing.previousImageIds) ? existing.previousImageIds : []), row.currentId].filter(Boolean)),
      duplicateBaseId: row.duplicateBaseId || "",
      duplicateGroupSize: row.duplicateGroupSize || 0,
      uniqueGraphicWithDuplicateName: !!row.uniqueGraphicWithDuplicateName,
      renamedFrom: row.currentId,
      renamedAt: FieldValue.serverTimestamp(),
      renamedBy: normalizeText(actor.email || actor.uid || ""),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: normalizeText(actor.email || actor.uid || ""),
    };
    await db.runTransaction(async (tx) => {
      const freshTarget = await tx.get(targetRef);
      if (freshTarget.exists) throw new Error("target_exists");
      tx.set(targetRef, next);
      tx.delete(oldRef);
    });

    const votesSnap = await db.collection(COLLECTIONS.votes).where("imageId", "==", row.currentId).get();
    const flagsSnap = await db.collection(COLLECTIONS.contentFlags).where("imageId", "==", row.currentId).get();
    const claimsSnap = await db.collection(COLLECTIONS.contentClaims).where("imageId", "==", row.currentId).get();
    const refs = [...votesSnap.docs, ...flagsSnap.docs, ...claimsSnap.docs];
    for (let i = 0; i < refs.length; i += 400) {
      const batch = db.batch();
      refs.slice(i, i + 400).forEach((doc) => {
        batch.set(doc.ref, {
          imageId: row.proposedId,
          previousImageId: row.currentId,
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      });
      await batch.commit();
    }
    results.push({
      ok: true,
      action: "rename",
      currentId: row.currentId,
      proposedId: row.proposedId,
      updatedReferences: refs.length,
    });
  }
  for (const row of metadataRows) {
    const ref = db.collection(COLLECTIONS.graphics).doc(row.docId);
    const snap = await ref.get();
    if (!snap.exists) {
      results.push({ ok: false, action: "metadata", currentId: row.currentId, error: "source_missing" });
      continue;
    }
    const existing = snap.data() || {};
    await ref.set({
      book: row.canonicalBook || existing.book || "",
      bookShortener: row.bookShortener || existing.bookShortener || "",
      releaseCatalog: row.releaseCatalog || existing.releaseCatalog || "",
      metadataHygieneAt: FieldValue.serverTimestamp(),
      metadataHygieneBy: normalizeText(actor.email || actor.uid || ""),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: normalizeText(actor.email || actor.uid || ""),
    }, { merge: true });
    results.push({
      ok: true,
      action: "metadata",
      currentId: row.currentId,
      proposedId: "",
      updatedReferences: 0,
    });
  }
  if (results.some((row) => row.ok)) {
    await resetVotesLedger("pig_id_hygiene");
    await invalidateContentCache("pig_id_hygiene");
    await invalidateScoreboardSnapshot("pig_id_hygiene");
  }
  return results;
}

// ---------------------------------------------------------------------------
// The scoreboard's copy of the content library. Every rebuild used to read all
// four content collections (~30k documents). The same raw records are now kept
// in memory and in Cloud Storage, tagged with the content generation that every
// content change already bumps (invalidateContentCache), and read again only
// when that generation moves or the copy is 6 hours old.
// ---------------------------------------------------------------------------
const SCOREBOARD_CONTENT_PATH = "system/scoreboard-content.json";
const SCOREBOARD_CONTENT_VERSION = 1;
const SCOREBOARD_CONTENT_MAX_AGE_MS = 6 * 60 * 60 * 1000;
let scoreboardContentCache = null;

export function isScoreboardContentUsable(copy, generation, nowMs = Date.now()) {
  if (!copy || Number(copy.version || 0) !== SCOREBOARD_CONTENT_VERSION) return false;
  if (Number(copy.generation) !== Number(generation)) return false;
  const readAtMs = Number(copy.readAtMs || 0);
  if (!readAtMs || (nowMs - readAtMs) >= SCOREBOARD_CONTENT_MAX_AGE_MS) return false;
  return ["graphics", "excerpts", "fullPoems", "videos"].every((key) => Array.isArray(copy[key]));
}

export async function resolveScoreboardContent({ readGeneration, readMemory, readStored, readCollections, store, now = () => Date.now() }) {
  // The generation is read first: a change made while the collections are
  // being read bumps it again, so that copy is never trusted afterwards.
  const generation = Number(await readGeneration() || 0);
  const memory = readMemory();
  if (isScoreboardContentUsable(memory, generation, now())) return { copy: memory, source: "memory" };
  let stored = null;
  try {
    stored = await readStored();
  } catch (err) {
    console.warn("Scoreboard content copy read failed", err);
  }
  if (isScoreboardContentUsable(stored, generation, now())) return { copy: stored, source: "stored" };
  const readAtMs = now();
  // Round-tripped through JSON so a fresh read and a stored copy are the same shape.
  const collections = JSON.parse(JSON.stringify(await readCollections()));
  const copy = { version: SCOREBOARD_CONTENT_VERSION, generation, readAtMs, ...collections };
  try {
    await store(copy);
  } catch (err) {
    console.warn("Scoreboard content copy write failed", err);
  }
  return { copy, source: "firestore" };
}

async function getScoreboardContent() {
  const { copy, source } = await resolveScoreboardContent({
    readGeneration: async () => (await readContentCacheMetadata()).generation,
    readMemory: () => scoreboardContentCache,
    readStored: async () => {
      const file = storage.bucket().file(SCOREBOARD_CONTENT_PATH);
      const [exists] = await file.exists();
      if (!exists) return null;
      const [buffer] = await file.download();
      return JSON.parse(buffer.toString("utf8"));
    },
    readCollections: async () => {
      const [graphics, excerpts, fullPoems, videos] = await Promise.all([
        getAllFrom(COLLECTIONS.graphics),
        getAllFrom(COLLECTIONS.excerpts),
        getAllFrom(COLLECTIONS.fullPoems),
        getAllFrom(COLLECTIONS.videos),
      ]);
      return { graphics, excerpts, fullPoems, videos };
    },
    store: (copy) => storage.bucket().file(SCOREBOARD_CONTENT_PATH).save(JSON.stringify(copy), {
      contentType: "application/json; charset=utf-8",
      resumable: false,
      metadata: { cacheControl: "no-store, max-age=0" },
    }),
  });
  scoreboardContentCache = copy;
  const documentCount = source === "firestore"
    ? copy.graphics.length + copy.excerpts.length + copy.fullPoems.length + copy.videos.length
    : 0;
  console.info("scoreboard_content_read", { reason: `scoreboard_rebuild:${source}`, documentCount });
  return copy;
}

async function buildScoreboardPayload(contentReads = {}) {
  const library = getScoreboardContent();
  const [voteDocs, metaObjs, excerptObjs, fullPoemObjs, videoObjs, flaggedIds, authorVoteIdentities] = await Promise.all([
    getAllVotesForScoreboard("scoreboard_rebuild"),
    contentReads.graphics ?? library.then((c) => c.graphics),
    contentReads.excerpts ?? library.then((c) => c.excerpts),
    contentReads.fullPoems ?? library.then((c) => c.fullPoems),
    library.then((c) => c.videos),
    contentReads.flaggedIds ?? getFlaggedContentIds(),
    getAuthorVoteIdentities(),
  ]);

  const latestByUserImage = new Map();
  voteDocs.forEach((vote) => {
    const user = normalizeText(vote.userId);
    const imageId = normalizeText(vote.imageId);
    if (!user || !imageId) return;
    if (flaggedIds.has(normalizeKey(imageId))) return;
    const key = `${normalizeKey(user)}|${normalizeKey(imageId)}`;
    const time = timestampToMs(vote.timestamp);
    const current = latestByUserImage.get(key);
    if (!current || time > current.time) {
      latestByUserImage.set(key, {
        imageId,
        vote: vote.voteType || "",
        user,
        time,
      });
    }
  });

  const rawVotes = Array.from(latestByUserImage.values());
  const metaMap = new Map();
  const upsertMeta = (item) => {
    const imageId = normalizeText(item?.imageId);
    const contentId = normalizeText(item?.contentId);
    const keys = uniq([imageId, contentId].filter(Boolean));
    if (!keys.length) return;
    if (keys.some((key) => flaggedIds.has(normalizeKey(key)))) return;
    const cloudLink = normalizeText(item.imageUrl || item.url || item.videoUrl || "");
    const driveLink = normalizeText(item.driveLink || "");
    const sourceFolderLink = normalizeText(item.sourceFolderLink || readMiscValue(item.misc, "sourceFolderLink"));
    const sourceFileName = normalizeText(item.sourceFileName || readMiscValue(item.misc, "sourceFileName"));
    const bookTitle = resolveScoreboardBookTitle({ ...item, sourceFileName });
    const canonicalCatalog = resolveCanonicalCatalogMetadata({ ...item, book: bookTitle, sourceFileName });
    const payload = {
      imageId: imageId || contentId,
      author: canonicalizeAuthorName(item.author || ""),
      poemTitle: item.title || item.poem || "",
      bookTitle,
      originalBookTitle: item.book || "",
      bookShortener: canonicalCatalog.bookShortener || item.bookShortener || "",
      fileLink: cloudLink || item.bookLink || "",
      cloudLink,
      driveLink,
      sourceFolderLink,
      sourceFileName,
      type: item.imageType || "",
      excerpt: item.excerpt || "",
      releaseCatalog: canonicalCatalog.releaseCatalog || item.releaseCatalog || "",
      charCount: countPoemCharacters(item, false),
      lineCount: countPoemLines(item, false),
      charCountWithMetadata: countPoemCharacters(item, true),
      lineCountWithMetadata: countPoemLines(item, true),
    };
    keys.forEach((key) => metaMap.set(normalizeKey(key), payload));
  };
  metaObjs.forEach(upsertMeta);
  excerptObjs.forEach(upsertMeta);
  fullPoemObjs.forEach(upsertMeta);
  videoObjs.forEach(upsertMeta);

  const contentRows = Array.from(new Map(
    Array.from(metaMap.values()).map((meta) => [normalizeKey(meta.imageId), meta])
  ).values());
  const poemKeysForScore = (item = {}) => {
    const author = normalizeKey(item.author || "");
    const book = normalizeCatalogLookupKey(item.bookTitle || item.book || "");
    const shortener = sanitizeDocIdSegment(item.bookShortener || "");
    const title = normalizeKey(item.poemTitle || item.title || item.poem || "");
    if (!title) return [];
    return uniq([
      shortener ? `shortener:${shortener}|${title}` : "",
      author && book ? `metadata:${author}|${book}|${title}` : "",
    ].filter(Boolean));
  };
  const fpDerivativePointsByImageId = new Map();
  const fpImageIdsByPoemKey = new Map();
  contentRows.forEach((item) => {
    if (normalizeKey(item.type) !== "fp") return;
    const imageId = normalizeText(item.imageId);
    const poemKeys = poemKeysForScore(item);
    if (!poemKeys.length || !imageId) return;
    poemKeys.forEach((poemKey) => fpImageIdsByPoemKey.set(poemKey, [...(fpImageIdsByPoemKey.get(poemKey) || []), imageId]));
    fpDerivativePointsByImageId.set(imageId, 0);
  });
  contentRows.forEach((item) => {
    const rawType = normalizeKey(item.type);
    const type = rawType === "quote images" ? "qi"
      : rawType === "excerpts" ? "exc"
        : rawType === "interiors" ? "int"
          : rawType === "vertical video" ? "vv"
            : rawType === "youtube" ? "yt"
              : rawType;
    if (!["exc", "qi", "int", "vv", "yt"].includes(type)) return;
    const matchingFpIds = new Set(poemKeysForScore(item).flatMap((poemKey) => fpImageIdsByPoemKey.get(poemKey) || []));
    matchingFpIds.forEach((imageId) => {
      fpDerivativePointsByImageId.set(imageId, (fpDerivativePointsByImageId.get(imageId) || 0) + 1);
    });
  });

  const enrichedVotes = rawVotes.map((vote) => {
    const normalizedImageId = normalizeKey(vote.imageId);
    const meta = metaMap.get(normalizedImageId) || {};
    const authorNames = authorVoteIdentities.get(normalizeKey(vote.user || ""));
    const isAuthorVote = !!authorNames?.has(normalizeKey(meta.author || ""));
    const inferredType = meta.type
      || (normalizedImageId.includes("-fp-") ? "FP" : "")
      || (normalizedImageId.includes("-exc-") ? "EXC" : "")
      || (normalizedImageId.includes("-yt-") || normalizeKey(meta.fileLink).includes("youtube.com") || normalizeKey(meta.fileLink).includes("youtu.be") ? "YT" : "")
      || (normalizedImageId.endsWith(".mp4") || normalizedImageId.includes("-vv-") ? "VV" : "")
      || "";
    return {
      imageId: vote.imageId,
      vote: vote.vote,
      user: vote.user,
      isAuthorVote,
      time: vote.time || 0,
      author: meta.author || "‹no author›",
      poemTitle: meta.poemTitle || "‹no title›",
      bookTitle: meta.bookTitle || "‹no book›",
      originalBookTitle: meta.originalBookTitle || "",
      bookShortener: meta.bookShortener || "",
      fileLink: meta.fileLink || "",
      cloudLink: meta.cloudLink || "",
      driveLink: meta.driveLink || "",
      sourceFolderLink: meta.sourceFolderLink || "",
      sourceFileName: meta.sourceFileName || "",
      type: inferredType,
      excerpt: meta.excerpt || "",
      releaseCatalog: meta.releaseCatalog || "",
      charCount: Number(meta.charCount || 0) || 0,
    };
  });

  const board = new Map();
  enrichedVotes.forEach((vote) => {
    if (!board.has(vote.imageId)) {
      board.set(vote.imageId, {
        imageId: vote.imageId,
        author: vote.author,
        poemTitle: vote.poemTitle,
        bookTitle: vote.bookTitle,
        originalBookTitle: vote.originalBookTitle || "",
        bookShortener: vote.bookShortener || "",
        fileLink: vote.fileLink,
        cloudLink: vote.cloudLink || "",
        driveLink: vote.driveLink || "",
        sourceFolderLink: vote.sourceFolderLink || "",
        sourceFileName: vote.sourceFileName || "",
        excerpt: vote.excerpt || "",
        likes: 0,
        dislikes: 0,
        meh: 0,
        movedMe: 0,
        authorLikes: 0,
        authorDislikes: 0,
        authorMovedMe: 0,
        totalVotes: 0,
        fpDerivativePoints: 0,
        type: vote.type || "",
        releaseCatalog: vote.releaseCatalog || "",
        charCount: Number(vote.charCount || 0) || 0,
      });
    }
    const entry = board.get(vote.imageId);
    const authorNames = authorVoteIdentities.get(normalizeKey(vote.user || ""));
    const isAuthorVote = !!authorNames?.has(normalizeKey(vote.author || ""));
    if (vote.vote === "like") entry.likes += 1;
    else if (vote.vote === "dislike") entry.dislikes += 1;
    else if (vote.vote === "meh") entry.meh += 1;
    else if (vote.vote === "moved me") entry.movedMe += 1;
    if (isAuthorVote) {
      if (vote.vote === "like") entry.authorLikes += 1;
      else if (vote.vote === "dislike") entry.authorDislikes += 1;
      else if (vote.vote === "moved me") entry.authorMovedMe += 1;
    }
    entry.totalVotes += 1;
  });

  metaMap.forEach((meta) => {
    const imageId = normalizeText(meta.imageId);
    if (!imageId || board.has(imageId)) return;
    board.set(imageId, {
      imageId,
      author: meta.author || "‹no author›",
      poemTitle: meta.poemTitle || "‹no title›",
      bookTitle: meta.bookTitle || "‹no book›",
      originalBookTitle: meta.originalBookTitle || "",
      bookShortener: meta.bookShortener || "",
      fileLink: meta.fileLink || "",
      cloudLink: meta.cloudLink || "",
      driveLink: meta.driveLink || "",
      sourceFolderLink: meta.sourceFolderLink || "",
      sourceFileName: meta.sourceFileName || "",
      excerpt: meta.excerpt || "",
      likes: 0,
      dislikes: 0,
      meh: 0,
      movedMe: 0,
      authorLikes: 0,
      authorDislikes: 0,
      authorMovedMe: 0,
      totalVotes: 0,
      fpDerivativePoints: 0,
      type: meta.type || "",
      releaseCatalog: meta.releaseCatalog || "",
      charCount: Number(meta.charCount || 0) || 0,
    });
  });

  const aggregated = Array.from(board.values()).map((entry) => ({
    ...entry,
    fpDerivativePoints: normalizeKey(entry.type) === "fp" ? Number(fpDerivativePointsByImageId.get(entry.imageId) || 0) : 0,
    authorExcluded: Number(entry.authorDislikes || 0) > 0,
    score: entry.likes
      + (entry.movedMe * 2)
      - entry.dislikes
      + (entry.authorLikes * 9)
      + (entry.authorMovedMe * 23)
      - (entry.authorDislikes * 99)
      + (normalizeKey(entry.type) === "fp" ? Number(fpDerivativePointsByImageId.get(entry.imageId) || 0) : 0),
  }));

  const flaggedKeySet = flaggedIds;
  const allGraphics = [...metaObjs, ...excerptObjs, ...fullPoemObjs, ...videoObjs]
    .map((item) => ({
      imageId: item.imageId || "",
      bookTitle: resolveScoreboardBookTitle(item) || "‹no book›",
      originalBookTitle: item.book || "",
      bookShortener: item.bookShortener || "",
      type: item.imageType || "",
      releaseCatalog: item.releaseCatalog || "",
      missingCatalog: !normalizeText(item.releaseCatalog),
      missingBucketUrl: ["QI", "INT", "GP", "VV"].includes(normalizeText(item.imageType).toUpperCase()) && !normalizeText(item.imageUrl || item.videoUrl || item.url),
      flagged: flaggedKeySet.has(normalizeKey(item.imageId || "")),
    }));

  return {
    aggregated,
    rawVotes: enrichedVotes,
    allGraphics,
  };
}

function normalizeTextBody(value) {
  return normalizeText(value)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildTextMetadataSignature({ author = "", title = "", book = "" }) {
  return [
    normalizeCatalogLookupKey(author),
    normalizeCatalogLookupKey(title),
    normalizeCatalogLookupKey(book),
  ].join("|");
}

function buildStableTextHash({ type = "", author = "", title = "", book = "", text = "" }) {
  const payload = [
    normalizeKey(type),
    normalizeCatalogLookupKey(author),
    normalizeCatalogLookupKey(title),
    normalizeCatalogLookupKey(book),
    normalizeTextBody(text),
  ].join("||");
  return createHash("sha256").update(payload).digest("hex");
}

let rankedTextCatalogCache;

async function getRankedTextCatalog() {
  const readCatalog = async () => {
    const [excerpts, fullPoems, cachedContent] = await Promise.all([
      getAllFrom(COLLECTIONS.excerpts, { stream: true }),
      getAllFrom(COLLECTIONS.fullPoems, { stream: true }),
      getAllContentCached(),
    ]);
    // The shared content snapshot already holds graphics. Exclude source texts
    // and videos so matching and scoreboard fallback see the same kinds of
    // records as the graphics collection read above.
    const graphics = cachedContent.filter((item) => {
      const type = normalizeText(item.imageType).toUpperCase();
      return type && !["EXC", "FP", "VV"].includes(type);
    });
    return { excerpts, fullPoems, graphics };
  };
  const metadata = await readContentCacheMetadata().catch(() => null);
  if (!metadata) return readCatalog();
  const generation = Number(metadata.generation || 0);
  if (rankedTextCatalogCache?.generation === generation && Date.now() < rankedTextCatalogCache.expiresAt) {
    return rankedTextCatalogCache.result;
  }

  // Cache the original parsed records. The public feed applies additional transformations.
  const entry = { generation, expiresAt: Infinity, result: null };
  rankedTextCatalogCache = entry;
  entry.result = (async () => {
    try {
      const catalog = await readCatalog();
      const current = await readContentCacheMetadata().catch(() => null);
      if (current && Number(current.generation || 0) !== generation) {
        if (rankedTextCatalogCache === entry) rankedTextCatalogCache = null;
        return readCatalog();
      }
      // If metadata is unavailable, return these live reads without caching them.
      entry.expiresAt = current ? Date.now() + 5 * 60 * 1000 : 0;
      return catalog;
    } catch (err) {
      if (rankedTextCatalogCache === entry) rankedTextCatalogCache = null;
      throw err;
    }
  })();
  return entry.result;
}

async function buildRankedTextsPayload({
  limit = 100,
  minScore = 1,
  minVotes = 1,
  types = ["EXC", "FP"],
  chapbookWinners = false,
  withoutGraphics = false,
  unratedOnly = false,
} = {}, timings = {}) {
  const measure = async (name, read) => {
    const startedAt = Date.now();
    try {
      return await read();
    } finally {
      timings[name] = Date.now() - startedAt;
    }
  };
  const normalizedTypes = uniq(
    (Array.isArray(types) ? types : [types])
      .map((type) => normalizeText(type).toUpperCase())
      .filter((type) => ["EXC", "FP"].includes(type))
  );

  // A cold scoreboard rebuild can reuse the same catalog and flag reads.
  const catalog = measure("catalog", getRankedTextCatalog);
  const contentReads = {
    excerpts: catalog.then((items) => items.excerpts),
    fullPoems: catalog.then((items) => items.fullPoems),
    graphics: catalog.then((items) => items.graphics),
    flaggedIds: measure("flags", getFlaggedContentIds),
  };
  const [
    scoreboardResult,
    excerptItems,
    fullPoemItems,
    graphicItems,
    flaggedIds,
  ] = await Promise.all([
    measure("scores", () => getRankedTextScores(contentReads)),
    contentReads.excerpts,
    contentReads.fullPoems,
    contentReads.graphics,
    contentReads.flaggedIds,
  ]);

  const aggregatedByImageId = new Map();
  (scoreboardResult?.payload?.aggregated || []).forEach((row) => {
    const imageId = normalizeText(row?.imageId);
    if (imageId) aggregatedByImageId.set(imageId, row);
  });

  const matchingGraphicsBySignature = new Map();
  graphicItems.forEach((item) => {
    if (flaggedIds.has(normalizeKey(item.imageId || ""))) return;
    const imageType = normalizeText(item.imageType).toUpperCase();
    if (!imageType || imageType === "EXC" || imageType === "FP") return;
    const signature = buildTextMetadataSignature(item);
    if (!signature.replace(/\|/g, "")) return;
    const payload = {
      imageId: item.imageId || "",
      contentId: item.contentId || "",
      imageType,
      title: item.title || "",
      author: item.author || "",
      book: item.book || "",
      imageUrl: item.imageUrl || "",
      driveLink: item.driveLink || "",
      bookLink: item.bookLink || "",
      releaseCatalog: item.releaseCatalog || "",
    };
    matchingGraphicsBySignature.set(signature, [
      ...(matchingGraphicsBySignature.get(signature) || []),
      payload,
    ]);
  });

  const candidates = [...excerptItems, ...fullPoemItems]
    .filter((item) => normalizedTypes.includes(normalizeText(item.imageType).toUpperCase()))
    .filter((item) => !flaggedIds.has(normalizeKey(item.imageId || "")))
    .filter((item) => !unratedOnly || (!item.catalogRetired && !item.syntheticTest))
    .map((item) => {
      const voteStats = aggregatedByImageId.get(item.imageId || "") || {};
      const text = normalizeTextBody(item.excerpt || "");
      const textHash = buildStableTextHash({
        type: item.imageType || "",
        author: item.author || "",
        title: item.title || "",
        book: item.book || "",
        text,
      });
      const signature = buildTextMetadataSignature(item);
      return {
        textHash,
        signature,
        sourceType: normalizeText(item.imageType).toUpperCase(),
        sourceRecordId: item.imageId || item.contentId || "",
        contentId: item.contentId || "",
        imageId: item.imageId || "",
        author: item.author || "",
        title: item.title || "",
        book: item.book || "",
        text,
        charCount: countPoemCharacters({ ...item, text }, false),
        lineCount: countPoemLines({ ...item, text }, false),
        charCountWithMetadata: countPoemCharacters({ ...item, text }, true),
        lineCountWithMetadata: countPoemLines({ ...item, text }, true),
        releaseCatalog: item.releaseCatalog || "",
        bookLink: item.bookLink || "",
        score: Number(voteStats.score || 0),
        likes: Number(voteStats.likes || 0),
        dislikes: Number(voteStats.dislikes || 0),
        meh: Number(voteStats.meh || 0),
        movedMe: Number(voteStats.movedMe || 0),
        totalVotes: Number(voteStats.totalVotes || 0),
      };
    })
    .filter((item) => item.text)
    .filter((item) => unratedOnly || (item.totalVotes >= minVotes && item.score >= minScore));

  const groupedByTextHash = new Map();
  candidates.forEach((item) => {
    const current = groupedByTextHash.get(item.textHash);
    if (!current) {
      groupedByTextHash.set(item.textHash, {
        ...item,
        sourceRecordIds: uniq([item.sourceRecordId].filter(Boolean)),
        siblingRecordCount: 1,
      });
      return;
    }
    const shouldReplaceRepresentative = (
      item.score > current.score
      || (item.score === current.score && item.totalVotes > current.totalVotes)
    );
    current.score += item.score;
    current.likes += item.likes;
    current.dislikes += item.dislikes;
    current.meh += item.meh;
    current.movedMe += item.movedMe;
    current.totalVotes += item.totalVotes;
    current.siblingRecordCount += 1;
    current.sourceRecordIds = uniq([...current.sourceRecordIds, item.sourceRecordId].filter(Boolean));
    if (shouldReplaceRepresentative) {
      Object.assign(current, {
        sourceType: item.sourceType,
        sourceRecordId: item.sourceRecordId,
        contentId: item.contentId,
        imageId: item.imageId,
        author: item.author,
        title: item.title,
        book: item.book,
        text: item.text,
        releaseCatalog: item.releaseCatalog,
        bookLink: item.bookLink,
        signature: item.signature,
      });
    }
  });

  const rows = Array.from(groupedByTextHash.values())
    .filter((item) => !unratedOnly || item.totalVotes === 0)
    .filter((item) => !chapbookWinners || bookReviewAttributes(item)?.chapbookContestWinner === true)
    .filter((item) => !withoutGraphics || !matchingGraphicsBySignature.has(item.signature))
    .sort((a, b) => (
      (b.score - a.score)
      || (b.movedMe - a.movedMe)
      || (b.totalVotes - a.totalVotes)
      || a.author.localeCompare(b.author)
      || a.title.localeCompare(b.title)
    ))
    .slice(0, limit)
    .map((item, index) => {
      const matchingGraphics = (matchingGraphicsBySignature.get(item.signature) || []).slice(0, 12);
      return {
        rank: index + 1,
        textId: `PP:${item.sourceType}:${item.textHash.slice(0, 16).toUpperCase()}`,
        textHash: item.textHash,
        sourceSystem: "poetry_please",
        sourceType: item.sourceType,
        sourceRecordId: item.sourceRecordId,
        sourceRecordIds: item.sourceRecordIds,
        siblingRecordCount: item.siblingRecordCount,
        author: item.author,
        title: item.title,
        book: item.book,
        ...(bookReviewAttributes(item) || {
          chapbookContestWinner: false,
          chapbookContestYear: null,
          chapbookContestResult: null,
        }),
        text: item.text,
        releaseCatalog: item.releaseCatalog || "",
        bookLink: item.bookLink || "",
        score: item.score,
        likes: item.likes,
        dislikes: item.dislikes,
        meh: item.meh,
        movedMe: item.movedMe,
        totalVotes: item.totalVotes,
        matchingStrategy: "metadata_exact",
        matchingGraphicCount: matchingGraphics.length,
        matchingGraphics,
      };
    });

  return {
    rows,
    count: rows.length,
    filters: {
      limit,
      minScore,
      minVotes,
      types: normalizedTypes,
      ...(chapbookWinners ? { chapbookWinners } : {}),
      ...(withoutGraphics ? { withoutGraphics } : {}),
      ...(unratedOnly ? { unratedOnly } : {}),
    },
    snapshotMeta: scoreboardResult?.builtAtMs ? {
      source: scoreboardResult.source,
      builtAtMs: scoreboardResult.builtAtMs,
      ttlMs: SCOREBOARD_SNAPSHOT_TTL_MS,
    } : null,
  };
}

async function getScoreboardBootstrapPayload() {
  const [allContent, flaggedIds] = await Promise.all([
    getAllContent(),
    getFlaggedContentIds(),
  ]);
  const sample = allContent.find((item) => !flaggedIds.has(normalizeKey(item.imageId || ""))) || null;
  return {
    ok: true,
    sample: sample ? {
      imageId: sample.imageId || "",
      title: sample.title || "",
      author: sample.author || "",
      book: sample.book || "",
      type: sample.imageType || "",
    } : null,
  };
}

async function getCachedScoreboardPayload(contentReads) {
  const now = Date.now();
  if (scoreboardCache.payload && (now - scoreboardCache.builtAt) < SCOREBOARD_CACHE_TTL_MS) {
    return scoreboardCache.payload;
  }
  if (scoreboardCache.inFlight) {
    return scoreboardCache.inFlight;
  }
  scoreboardCache.inFlight = buildScoreboardPayload(contentReads)
    .then((payload) => {
      scoreboardCache.payload = payload;
      scoreboardCache.builtAt = Date.now();
      scoreboardCache.inFlight = null;
      return payload;
    })
    .catch((err) => {
      scoreboardCache.inFlight = null;
      throw err;
  });
  return scoreboardCache.inFlight;
}

async function buildInternalCoverageCountsPayload(contentType = "QI") {
  const normalizedType = normalizeText(contentType || "QI").toUpperCase();
  const result = await getScoreboardPayloadFromSnapshot();
  const countsByBookKey = {};
  (result?.payload?.aggregated || []).forEach((row) => {
    if (normalizeText(row?.type).toUpperCase() !== normalizedType) return;
    const canonical = resolveCanonicalCatalogMetadata({
      author: row?.author || "",
      book: row?.bookTitle || row?.book || "",
      bookShortener: row?.bookShortener || "",
      sourceFileName: row?.sourceFileName || row?.imageId || "",
    });
    if (!canonical.matched) return;
    const bookTitle = normalizeText(canonical.book || row?.bookTitle || row?.book || "");
    const bookKey = normalizeCatalogLookupKey(bookTitle);
    if (!bookKey) return;
    const current = countsByBookKey[bookKey] || {
      bookKey,
      bookTitle,
      count: 0,
      contentType: normalizedType,
      entityType: canonical.entityType,
      canonicalSource: canonical.canonicalSource,
    };
    current.count += 1;
    current.bookTitle = current.bookTitle || bookTitle;
    countsByBookKey[bookKey] = current;
  });
  return {
    ok: true,
    contentType: normalizedType,
    counts: Object.values(countsByBookKey),
    snapshotMeta: {
      source: result.source,
      builtAtMs: result.builtAtMs,
      ttlMs: SCOREBOARD_SNAPSHOT_TTL_MS,
    },
  };
}

async function buildInternalIntFpiCoveragePayload() {
  const target = 10;
  const result = await getScoreboardPayloadFromSnapshot();
  const countsByBookKey = {};
  (result?.payload?.aggregated || []).forEach((row) => {
    const canonical = resolveCanonicalCatalogMetadata({
      author: row?.author || "",
      book: row?.bookTitle || row?.book || "",
      bookShortener: row?.bookShortener || "",
      sourceFileName: row?.sourceFileName || row?.imageId || "",
    });
    if (!canonical.matched) return;
    const bookTitle = normalizeText(canonical.book || row?.bookTitle || row?.book || "");
    const bookKey = normalizeCatalogLookupKey(bookTitle);
    if (!bookKey) return;
    const current = countsByBookKey[bookKey] || {
      bookKey,
      bookTitle,
      intCount: 0,
      fpiCount: 0,
      entityType: canonical.entityType,
      canonicalSource: canonical.canonicalSource,
    };
    const type = normalizeText(row?.type).toUpperCase();
    if (type === "INT") current.intCount += 1;
    if (type === "FPI") current.fpiCount += 1;
    current.bookTitle = current.bookTitle || bookTitle;
    countsByBookKey[bookKey] = current;
  });
  const counts = Object.values(countsByBookKey).map((row) => {
    const combinedCount = row.intCount + row.fpiCount;
    return {
      ...row,
      combinedCount,
      target,
      remaining: Math.max(0, target - combinedCount),
      complete: combinedCount >= target,
    };
  });
  return {
    ok: true,
    lane: "INT_FPI",
    contentTypes: ["INT", "FPI"],
    target,
    counts,
    snapshotMeta: {
      source: result.source,
      builtAtMs: result.builtAtMs,
      ttlMs: SCOREBOARD_SNAPSHOT_TTL_MS,
    },
  };
}

async function buildInternalContentScoresPayload(contentType = "FPI") {
  const normalizedType = normalizeText(contentType || "FPI").toUpperCase();
  const [result, sourceItems] = await Promise.all([
    getScoreboardPayloadFromSnapshot(),
    normalizedType === "FP"
      ? getFullPoemsCached()
      : getAllFrom(COLLECTIONS.graphics),
  ]);
  const scoreById = new Map();
  (result?.payload?.aggregated || []).forEach((row) => {
    const keys = [row?.imageId, row?.contentId].map((value) => normalizeKey(value)).filter(Boolean);
    keys.forEach((key) => scoreById.set(key, row));
  });
  const rows = (sourceItems || [])
    .filter((item) => normalizeText(item?.imageType).toUpperCase() === normalizedType)
    .map((item) => {
      const contentId = item.contentId || item.imageId || item.id || "";
      const imageId = item.imageId || item.contentId || item.id || "";
      const scoreRow = scoreById.get(normalizeKey(imageId)) || scoreById.get(normalizeKey(contentId)) || {};
      return {
        contentId,
        imageId,
        imageType: normalizedType,
        author: item.author || scoreRow.author || "",
        title: item.title || scoreRow.poemTitle || "",
        book: item.book || scoreRow.bookTitle || "",
        originalBook: scoreRow.originalBookTitle || item.originalBookTitle || "",
        bookShortener: item.bookShortener || scoreRow.bookShortener || "",
        releaseCatalog: item.releaseCatalog || scoreRow.releaseCatalog || "",
        fileLink: item.fileLink || scoreRow.fileLink || "",
        cloudLink: item.cloudLink || scoreRow.cloudLink || "",
        driveLink: item.driveLink || scoreRow.driveLink || "",
        score: Number(scoreRow.score || 0),
        likes: Number(scoreRow.likes || 0),
        dislikes: Number(scoreRow.dislikes || 0),
        meh: Number(scoreRow.meh || 0),
        movedMe: Number(scoreRow.movedMe || 0),
        authorLikes: Number(scoreRow.authorLikes || 0),
        authorDislikes: Number(scoreRow.authorDislikes || 0),
        authorMovedMe: Number(scoreRow.authorMovedMe || 0),
        totalVotes: Number(scoreRow.totalVotes || 0),
      };
    })
    .sort((a, b) => (
      (Number(b.score || 0) - Number(a.score || 0))
      || (Number(b.movedMe || 0) - Number(a.movedMe || 0))
      || (Number(b.totalVotes || 0) - Number(a.totalVotes || 0))
      || String(a.author || "").localeCompare(String(b.author || ""))
      || String(a.title || "").localeCompare(String(b.title || ""))
    ))
    .map((row, index) => ({
      rank: index + 1,
      ...row,
    }));
  return {
    ok: true,
    contentType: normalizedType,
    count: rows.length,
    rows,
    snapshotMeta: {
      source: result.source,
      builtAtMs: result.builtAtMs,
      ttlMs: SCOREBOARD_SNAPSHOT_TTL_MS,
    },
  };
}

async function readScoreboardSnapshot() {
  const metaRef = db.collection(COLLECTIONS.systemState).doc(SCOREBOARD_SNAPSHOT_DOC_ID);
  const metaSnap = await metaRef.get();
  if (!metaSnap.exists) return null;
  const meta = metaSnap.data() || {};
  const builtAtMs = timestampToMs(meta.builtAt);
  const storagePath = normalizeText(meta.storagePath || SCOREBOARD_SNAPSHOT_PATH);
  if (!builtAtMs || !storagePath) return null;
  if (Number(meta.version || 1) !== SCOREBOARD_SNAPSHOT_VERSION) return null;
  // An expired snapshot is rebuilt by the caller, so it is not worth downloading.
  if ((Date.now() - builtAtMs) >= SCOREBOARD_SNAPSHOT_TTL_MS) return null;

  // One parsed copy per instance: callers share it until a new snapshot is
  // written, instead of each downloading and unpacking the whole file.
  const payload = await scoreboardSnapshotLoad.get(`${storagePath}|${builtAtMs}`, async () => {
    const [buffer] = await storage.bucket().file(storagePath).download();
    return JSON.parse(buffer.toString("utf8"));
  });
  return { payload, meta, builtAtMs };
}

async function getRankedTextScores(contentReads) {
  try {
    const snap = await db.collection(COLLECTIONS.systemState).doc(SCOREBOARD_SNAPSHOT_DOC_ID).get();
    const meta = snap.data() || {};
    const builtAtMs = timestampToMs(meta.builtAt);
    if (
      builtAtMs && Date.now() - builtAtMs < SCOREBOARD_SNAPSHOT_TTL_MS
      && Number(meta.version) === SCOREBOARD_SNAPSHOT_VERSION
      && meta.rankedTextScores?.id
      && meta.builtAt.isEqual(meta.rankedTextScores.builtAt)
    ) {
      const { id, aggregated } = await rankedTextScoresLoad.get(meta.rankedTextScores.id, async () => {
        const [buffer] = await storage.bucket().file(RANKED_TEXT_SCORES_PATH).download();
        return JSON.parse(buffer.toString("utf8"));
      });
      if (id === meta.rankedTextScores.id && Array.isArray(aggregated)) {
        return { payload: { aggregated }, source: "snapshot", builtAtMs };
      }
    }
  } catch (err) {
    console.warn("Ranked text scores snapshot read failed", err);
  }
  return getScoreboardPayloadFromSnapshot({ contentReads });
}

async function writeScoreboardSnapshot(payload) {
  const file = storage.bucket().file(SCOREBOARD_SNAPSHOT_PATH);
  const json = JSON.stringify(payload);
  await file.save(json, {
    contentType: "application/json; charset=utf-8",
    resumable: false,
    metadata: {
      cacheControl: "no-store, max-age=0",
    },
  });

  let rankedTextScores = null;
  const builtAt = FieldValue.serverTimestamp();
  try {
    const id = randomBytes(16).toString("hex");
    const aggregated = payload.aggregated.map(({ imageId, score, likes, dislikes, meh, movedMe, totalVotes }) => ({
      imageId, score, likes, dislikes, meh, movedMe, totalVotes,
    }));
    await storage.bucket().file(RANKED_TEXT_SCORES_PATH).save(JSON.stringify({ id, aggregated }), {
      contentType: "application/json; charset=utf-8",
      resumable: false,
      metadata: { cacheControl: "no-store, max-age=0" },
    });
    rankedTextScores = { id, builtAt };
  } catch (err) {
    console.warn("Ranked text scores snapshot write failed", err);
  }

  const snapshotMeta = {
    storagePath: SCOREBOARD_SNAPSHOT_PATH,
    version: SCOREBOARD_SNAPSHOT_VERSION,
    builtAt,
    rankedTextScores,
    aggregatedCount: Array.isArray(payload?.aggregated) ? payload.aggregated.length : 0,
    rawVotesCount: Array.isArray(payload?.rawVotes) ? payload.rawVotes.length : 0,
    allGraphicsCount: Array.isArray(payload?.allGraphics) ? payload.allGraphics.length : 0,
    updatedBy: "server",
  };
  await db.collection(COLLECTIONS.systemState).doc(SCOREBOARD_SNAPSHOT_DOC_ID).set(snapshotMeta, { merge: true });
}

async function getGoogleApiAccessToken() {
  const tokenResult = await appAdmin.options.credential.getAccessToken();
  return tokenResult?.access_token || tokenResult?.accessToken || "";
}

async function createGoogleSheet({ title, headers, rows, shareWithEmail }) {
  const accessToken = await getGoogleApiAccessToken();
  if (!accessToken) {
    const err = new Error("missing_google_api_token");
    err.status = 500;
    throw err;
  }

  const createRes = await fetch("https://sheets.googleapis.com/v4/spreadsheets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [{ properties: { title: "Scoreboard Export" } }],
    }),
  });
  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => "");
    const err = new Error(`sheet_create_failed:${createRes.status}:${errText}`);
    err.status = 500;
    throw err;
  }

  const created = await createRes.json();
  const spreadsheetId = normalizeText(created.spreadsheetId);
  if (!spreadsheetId) {
    const err = new Error("missing_spreadsheet_id");
    err.status = 500;
    throw err;
  }

  const valuesRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A1:append?valueInputOption=RAW`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      majorDimension: "ROWS",
      values: [headers, ...rows],
    }),
  });
  if (!valuesRes.ok) {
    const errText = await valuesRes.text().catch(() => "");
    const err = new Error(`sheet_write_failed:${valuesRes.status}:${errText}`);
    err.status = 500;
    throw err;
  }

  if (shareWithEmail) {
    const shareRes = await fetch(`https://www.googleapis.com/drive/v3/files/${spreadsheetId}/permissions?supportsAllDrives=true&sendNotificationEmail=false`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        role: "writer",
        type: "user",
        emailAddress: shareWithEmail,
      }),
    });
    if (!shareRes.ok) {
      const errText = await shareRes.text().catch(() => "");
      console.warn("Scoreboard sheet share failed", errText);
    }
  }

  return {
    spreadsheetId,
    url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

async function invalidateScoreboardSnapshot(reason = "") {
  scoreboardCache = {
    builtAt: 0,
    payload: null,
    inFlight: null,
  };
  scoreboardSnapshotLoad.clear();
  const metaRef = db.collection(COLLECTIONS.systemState).doc(SCOREBOARD_SNAPSHOT_DOC_ID);
  await metaRef.set({
    invalidatedAt: FieldValue.serverTimestamp(),
    invalidationReason: normalizeText(reason),
    builtAt: null,
  }, { merge: true });
}

async function getScoreboardPayloadFromSnapshot({ forceRefresh = false, contentReads } = {}) {
  const now = Date.now();
  if (!forceRefresh) {
    try {
      const snapshot = await readScoreboardSnapshot();
      if (snapshot && (now - snapshot.builtAtMs) < SCOREBOARD_SNAPSHOT_TTL_MS) {
        scoreboardCache.payload = snapshot.payload;
        scoreboardCache.builtAt = snapshot.builtAtMs;
        return {
          payload: snapshot.payload,
          source: "snapshot",
          builtAtMs: snapshot.builtAtMs,
        };
      }
    } catch (err) {
      console.warn("Scoreboard snapshot read failed", err);
    }
  }

  const payload = await getCachedScoreboardPayload(contentReads);
  // The rebuilt payload replaces the loaded snapshot; drop the old copy.
  scoreboardSnapshotLoad.clear();
  try {
    await writeScoreboardSnapshot(payload);
  } catch (err) {
    console.warn("Scoreboard snapshot write failed", err);
  }
  return {
    payload,
    source: "live",
    builtAtMs: Date.now(),
  };
}

function normalizeScoreboardType(value = "") {
  const raw = normalizeKey(value);
  if (raw === "fp" || raw === "fullpoems" || raw === "fullpoem") return "fp";
  if (raw === "exc" || raw === "excerpts" || raw === "excerpt") return "exc";
  if (raw === "qi" || raw === "quoteimages" || raw === "quoteimage") return "qi";
  if (raw === "int" || raw === "interiorimages" || raw === "interiorimage") return "int";
  if (raw === "gp" || raw === "graphics" || raw === "graphic") return "gp";
  if (raw === "vv" || raw === "video" || raw === "videos") return "vv";
  if (raw === "yt" || raw === "youtube" || raw === "youtubevideo" || raw === "youtubevideos") return "yt";
  return raw;
}

function buildScoreboardFilterOptions(payload = {}) {
  const allGraphics = Array.isArray(payload.allGraphics) ? payload.allGraphics : [];
  const rawVotes = Array.isArray(payload.rawVotes) ? payload.rawVotes : [];
  const uniqueSorted = (values) => Array.from(new Map(values
    .map((value) => normalizeText(value))
    .filter(Boolean)
    .map((value) => [value.toLowerCase(), value])).values())
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const booksByCatalog = {};
  allGraphics.forEach((row) => {
    const catalog = normalizeText(row.releaseCatalog).toLowerCase();
    const book = normalizeText(row.bookTitle);
    if (!catalog || !book) return;
    if (!booksByCatalog[catalog]) booksByCatalog[catalog] = [];
    booksByCatalog[catalog].push(book);
  });
  Object.keys(booksByCatalog).forEach((catalog) => {
    booksByCatalog[catalog] = uniqueSorted(booksByCatalog[catalog]);
  });
  return {
    users: uniqueSorted(rawVotes.map((row) => row.user)),
    authors: uniqueSorted(rawVotes.filter((row) => row.isAuthorVote).map((row) => row.author)),
    books: uniqueSorted(allGraphics.map((row) => row.bookTitle)),
    catalogs: uniqueSorted(allGraphics.map((row) => row.releaseCatalog)),
    booksByCatalog,
    types: uniqueSorted(allGraphics.map((row) => row.type)),
  };
}

function isAnonymousScoreboardUser(user = "") {
  const normalized = normalizeText(user).toLowerCase();
  return /^local-[a-z0-9]{6,}$/.test(normalized) || /^poetrylover\d+$/.test(normalized);
}

function applyScoreboardQuery(payload = {}, query = {}) {
  const user = normalizeText(query.user).toLowerCase();
  const responseAuthor = normalizeText(query.authorResponses).toLowerCase();
  const type = normalizeScoreboardType(query.type);
  const book = normalizeText(query.book).toLowerCase();
  const catalog = normalizeText(query.catalog).toLowerCase();
  const bookGroup = normalizeText(query.bookGroup);
  const hideZero = normalizeText(query.hideZero) !== "false";
  const charMin = parseOptionalCount(query.charMin);
  const charMax = parseOptionalCount(query.charMax);
  const lineMin = parseOptionalCount(query.lineMin);
  const lineMax = parseOptionalCount(query.lineMax);
  const includeMetadata = parseBoolean(query.includeLengthMetadata);
  const source = responseAuthor
    ? (payload.rawVotes || []).filter((row) => row.isAuthorVote && normalizeText(row.author).toLowerCase() === responseAuthor)
    : user
    ? (payload.rawVotes || []).filter((row) => (
        user === "__anon_local__"
          ? isAnonymousScoreboardUser(row.user)
          : normalizeText(row.user).toLowerCase() === user
      ))
    : [...(payload.aggregated || [])];
  let rows = includeMetadata
    ? source.map((row) => ({
        ...row,
        charCount: Number(row.charCountWithMetadata || 0) || 0,
        lineCount: Number(row.lineCountWithMetadata || 0) || 0,
      }))
    : source;
  if (!user && !responseAuthor && hideZero) rows = rows.filter((row) => Number(row.totalVotes || 0) > 0);
  if (type) rows = rows.filter((row) => normalizeScoreboardType(row.type) === type);
  if (bookGroup) {
    rows = rows.filter((row) => matchesBookReviewGroup({
      author: row.author,
      book: row.originalBookTitle ?? row.bookTitle,
    }, { bookGroup }));
  }
  if (book) rows = rows.filter((row) => normalizeText(row.bookTitle).toLowerCase() === book);
  if (catalog) rows = rows.filter((row) => normalizeText(row.releaseCatalog).toLowerCase() === catalog);
  if ((type === "fp" || type === "exc") && (charMin !== null || charMax !== null)) {
    rows = rows.filter((row) => {
      const count = Number(row.charCount || 0) || 0;
      if (charMin !== null && count < charMin) return false;
      if (charMax !== null && count > charMax) return false;
      return true;
    });
  }
  if (type === "fp" && (lineMin !== null || lineMax !== null)) {
    rows = rows.filter((row) => {
      const count = Number(row.lineCount || 0) || 0;
      if (lineMin !== null && count < lineMin) return false;
      if (lineMax !== null && count > lineMax) return false;
      return true;
    });
  }
  return rows;
}

function sortScoreboardRows(rows = [], sortKey = "bookTitle", sortDir = 1) {
  const dir = Number(sortDir) < 0 ? -1 : 1;
  const allowed = new Set(["imageId", "author", "poemTitle", "bookTitle", "type", "charCount", "lineCount", "likes", "dislikes", "meh", "movedMe", "totalVotes", "score", "scorePerVote", "movedMeRate", "vote", "preferenceRank"]);
  const key = allowed.has(sortKey) ? sortKey : "bookTitle";
  const readValue = (row) => {
    if (key === "preferenceRank") return ({ "moved me": 4, movedme: 4, like: 3, meh: 2, dislike: 1 })[normalizeText(row.vote).toLowerCase()] || 0;
    if (key === "scorePerVote") {
      const totalVotes = Number(row.totalVotes || 0);
      return totalVotes ? Number(row.score || 0) / totalVotes : 0;
    }
    if (key === "movedMeRate") {
      const totalVotes = Number(row.totalVotes || 0);
      return totalVotes ? Number(row.movedMe || 0) / totalVotes : 0;
    }
    return row[key];
  };
  return [...rows].sort((a, b) => {
    let va = readValue(a);
    let vb = readValue(b);
    if (typeof va === "string") va = va.toLowerCase();
    if (typeof vb === "string") vb = vb.toLowerCase();
    if (va > vb) return dir;
    if (va < vb) return -dir;
    return 0;
  });
}

function resolveTeamProgressDateRange(query = {}, nowMs = Date.now()) {
  const windowValue = normalizeKey(query.window || "all");
  const parseDateStart = (value) => {
    const raw = normalizeText(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
    const ms = new Date(`${raw}T00:00:00.000Z`).getTime();
    return Number.isFinite(ms) ? ms : null;
  };
  const parseDateEnd = (value) => {
    const raw = normalizeText(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
    const ms = new Date(`${raw}T23:59:59.999Z`).getTime();
    return Number.isFinite(ms) ? ms : null;
  };
  if (windowValue === "today") {
    const chicagoParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(nowMs));
    const part = (type) => chicagoParts.find((entry) => entry.type === type)?.value || "";
    const start = new Date(`${part("year")}-${part("month")}-${part("day")}T00:00:00-05:00`).getTime();
    return { startMs: start, endMs: nowMs, label: "Today" };
  }
  if (windowValue === "7d") return { startMs: nowMs - (7 * 24 * 60 * 60 * 1000), endMs: nowMs, label: "Last 7 days" };
  if (windowValue === "30d") return { startMs: nowMs - (30 * 24 * 60 * 60 * 1000), endMs: nowMs, label: "Last 30 days" };
  if (windowValue === "custom") {
    return {
      startMs: parseDateStart(query.startDate),
      endMs: parseDateEnd(query.endDate),
      label: "Custom",
    };
  }
  return { startMs: null, endMs: null, label: "All time" };
}

function buildAdminTeamProgressPayload(payload = {}, query = {}) {
  const dateRange = resolveTeamProgressDateRange(query);
  const allGraphics = Array.isArray(payload.allGraphics) ? payload.allGraphics : [];
  const rawVotes = Array.isArray(payload.rawVotes) ? payload.rawVotes : [];
  const type = normalizeScoreboardType(query.type);
  const book = normalizeText(query.book).toLowerCase();
  const catalog = normalizeText(query.catalog).toLowerCase();
  const availableById = new Map();
  const totalsByBook = new Map();

  allGraphics.forEach((item) => {
    const imageId = normalizeText(item.imageId);
    if (!imageId) return;
    if (type && normalizeScoreboardType(item.type) !== type) return;
    if (book && normalizeText(item.bookTitle).toLowerCase() !== book) return;
    if (catalog && normalizeText(item.releaseCatalog).toLowerCase() !== catalog) return;
    const detailKey = `${normalizeText(item.releaseCatalog).toLowerCase()}|${normalizeText(item.bookTitle).toLowerCase()}`;
    availableById.set(imageId, {
      imageId,
      bookTitle: normalizeText(item.bookTitle),
      releaseCatalog: normalizeText(item.releaseCatalog),
      type: normalizeText(item.type),
      detailKey,
    });
    if (!totalsByBook.has(detailKey)) {
      totalsByBook.set(detailKey, {
        key: detailKey,
        bookTitle: normalizeText(item.bookTitle),
        releaseCatalog: normalizeText(item.releaseCatalog),
        availableCount: 0,
      });
    }
    totalsByBook.get(detailKey).availableCount += 1;
  });

  const users = new Map();
  rawVotes.forEach((vote) => {
    const user = normalizeText(vote.user).toLowerCase();
    const imageId = normalizeText(vote.imageId);
    const time = Number(vote.time || 0);
    if (!user.endsWith("@buttonpoetry.com")) return;
    if (!availableById.has(imageId)) return;
    if (dateRange.startMs && (!time || time < dateRange.startMs)) return;
    if (dateRange.endMs && (!time || time > dateRange.endMs)) return;
    if (!users.has(user)) {
      users.set(user, {
        user,
        votedIds: new Set(),
        totalVotes: 0,
        details: new Map(),
      });
    }
    const entry = users.get(user);
    const item = availableById.get(imageId);
    entry.votedIds.add(item.imageId);
    entry.totalVotes += 1;
    if (!entry.details.has(item.detailKey)) entry.details.set(item.detailKey, new Set());
    entry.details.get(item.detailKey).add(item.imageId);
  });

  const availableCount = availableById.size;
  const rows = Array.from(users.values()).map((entry) => {
    const details = Array.from(totalsByBook.values()).map((totalRow) => {
      const votedCount = entry.details.get(totalRow.key)?.size || 0;
      return {
        releaseCatalog: totalRow.releaseCatalog,
        bookTitle: totalRow.bookTitle,
        votedCount,
        availableCount: totalRow.availableCount,
        percent: totalRow.availableCount ? votedCount / totalRow.availableCount : 0,
      };
    }).sort((a, b) => (
      a.releaseCatalog.toLowerCase().localeCompare(b.releaseCatalog.toLowerCase())
      || a.bookTitle.toLowerCase().localeCompare(b.bookTitle.toLowerCase())
    ));
    return {
      user: entry.user,
      votedCount: entry.votedIds.size,
      totalVotes: entry.totalVotes,
      availableCount,
      percent: availableCount ? entry.votedIds.size / availableCount : 0,
      details,
    };
  }).sort((a, b) => (b.percent - a.percent) || (b.votedCount - a.votedCount) || a.user.localeCompare(b.user));

  return {
    ok: true,
    rows,
    availableCount,
    filters: {
      type: normalizeText(query.type),
      book: normalizeText(query.book),
      catalog: normalizeText(query.catalog),
      window: normalizeText(query.window || "all"),
      startDate: normalizeText(query.startDate),
      endDate: normalizeText(query.endDate),
    },
    dateRange,
    filterOptions: buildScoreboardFilterOptions(payload),
  };
}

async function verifyIdTokenFromHeader(req) {
  const h = req.headers.authorization || "";
  const m = h.match(/^Bearer (.+)$/i);
  if (!m) return null;
  try {
    return await auth.verifyIdToken(m[1]);
  } catch {
    return null;
  }
}

function getApiKeyFromRequest(req) {
  const headerKey = String(req.headers["x-api-key"] || "").trim();
  if (headerKey) return headerKey;
  const authHeader = String(req.headers.authorization || "");
  const bearerMatch = authHeader.match(/^Bearer (.+)$/i);
  const bearerValue = String(bearerMatch?.[1] || "").trim();
  if (bearerValue && POETRY_PLEASE_API_KEYS.has(bearerValue)) {
    return bearerValue;
  }
  const queryKey = String(req.query?.apiKey || "").trim();
  return queryKey || null;
}

function hasValidPoetryPleaseApiKey(req) {
  if (!POETRY_PLEASE_API_KEYS.size) return false;
  const provided = getApiKeyFromRequest(req);
  return !!provided && POETRY_PLEASE_API_KEYS.has(provided);
}

function normalizeText(value) {
  return String(value || "").trim();
}

function buildExcerptFingerprint(value) {
  return normalizeText(value)
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function normalizeMetricValue(value) {
  const raw = normalizeText(value).replace(/,/g, "");
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeKey(value) {
  return normalizeText(value).toLowerCase();
}

function positiveResponseCountForSubmission(submission = {}) {
  return Math.max(0, Number(submission.positiveResponseCount || 0) || 0);
}

function hasNewPositiveResponse(submission = {}) {
  return positiveResponseCountForSubmission(submission) > (Number(submission.lastSeenPositiveResponseCount || 0) || 0);
}

async function recomputeSubmissionResponseSummary(submissionId) {
  const snap = await db.collection(COLLECTIONS.submissionResponses)
    .where("submissionId", "==", submissionId)
    .limit(500)
    .get();
  let likeCount = 0;
  let movedMeCount = 0;
  let mehCount = 0;
  let dislikeCount = 0;
  snap.docs.forEach((doc) => {
    const voteType = normalizeKey(doc.data()?.voteType);
    if (voteType === "like") likeCount += 1;
    else if (voteType === "movedme") movedMeCount += 1;
    else if (voteType === "meh") mehCount += 1;
    else if (voteType === "dislike") dislikeCount += 1;
  });
  const positiveResponseCount = likeCount + movedMeCount;
  await db.collection(COLLECTIONS.contentSubmissions).doc(submissionId).set({
    likeCount,
    movedMeCount,
    mehCount,
    dislikeCount,
    positiveResponseCount,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  return { likeCount, movedMeCount, mehCount, dislikeCount, positiveResponseCount };
}

function normalizeCatalogLookupKey(value) {
  return normalizeText(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildCatalogTitleLookupKeys(value) {
  const raw = normalizeText(value);
  if (!raw) return [];
  const keys = [];
  const pushKey = (candidate) => {
    const key = normalizeCatalogLookupKey(candidate);
    if (key && !keys.includes(key)) keys.push(key);
    const compactKey = key.replace(/\s+/g, "");
    if (compactKey && !keys.includes(compactKey)) keys.push(compactKey);
  };
  pushKey(raw);
  [":", ",", " — ", " – ", " - "].forEach((separator) => {
    if (raw.includes(separator)) {
      pushKey(raw.split(separator, 1)[0]);
    }
  });
  pushKey(raw.replace(/\s*\([^)]*\)\s*$/, ""));
  return keys;
}

function lookupCatalogBookMetadata(book, author) {
  const titleKeys = buildCatalogTitleLookupKeys(book);
  const authorKey = normalizeCatalogLookupKey(author);
  if (!titleKeys.length) return null;

  if (authorKey) {
    for (const titleKey of titleKeys) {
      const direct = BOOK_CATALOG_LOOKUP.get(`${authorKey}|${titleKey}`);
      if (direct) return direct;
    }
  }

  for (const titleKey of titleKeys) {
    const bucket = BOOK_CATALOG_TITLE_BUCKETS.get(titleKey) || [];
    if (bucket.length === 1) return bucket[0];
  }

  return null;
}

function slugify(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function extractYouTubeId(value) {
  const raw = normalizeText(value);
  if (!raw) return "";
  const direct = raw.match(/^[A-Za-z0-9_-]{11}$/);
  if (direct) return direct[0];
  try {
    const url = new URL(raw);
    if (/(^|\.)youtu\.be$/i.test(url.hostname)) {
      return normalizeText(url.pathname.replace(/^\/+/, "").split("/")[0]).slice(0, 32);
    }
    if (/youtube\.com$/i.test(url.hostname) || /(^|\.)youtube\.com$/i.test(url.hostname)) {
      const v = normalizeText(url.searchParams.get("v"));
      if (v) return v.slice(0, 32);
      const parts = url.pathname.split("/").filter(Boolean);
      const marker = parts.findIndex((part) => ["embed", "shorts", "live"].includes(part));
      if (marker >= 0 && parts[marker + 1]) return normalizeText(parts[marker + 1]).slice(0, 32);
    }
  } catch (_err) {
    return "";
  }
  return "";
}

function sanitizeDocIdSegment(value) {
  // Firestore document IDs cannot contain path separators like "/".
  return normalizeText(value)
    .replace(/[\/]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function sha256(value) {
  return createHash("sha256").update(String(value || "")).digest("hex");
}

function uniq(values) {
  return [...new Set((values || []).map(normalizeText).filter(Boolean))];
}

function resolveRoles(existingRoles = [], email = "", options = {}) {
  const roles = new Set(
    (Array.isArray(existingRoles) && existingRoles.length ? existingRoles : ["user"])
      .map(normalizeText)
      .filter(Boolean)
  );
  roles.add("user");
  const normalizedEmail = normalizeKey(email);
  const automaticTeamAccess = options.automaticTeamAccess !== false;
  if (normalizedEmail.endsWith("@buttonpoetry.com")) {
    if (automaticTeamAccess) roles.add("team");
    else roles.delete("team");
  }
  if (ADMIN_EMAILS.has(normalizedEmail)) {
    roles.add("admin");
    roles.add("team");
  }
  return [...roles];
}

function sanitizeManagedRoles(inputRoles = [], email = "", options = {}) {
  const allowed = new Set(["user", "author", "team", "admin", "contest_builder", "contest_admin", "reader_notes"]);
  const roles = (Array.isArray(inputRoles) ? inputRoles : [])
    .map(normalizeText)
    .filter((role) => allowed.has(role));
  return resolveRoles(roles, email, options);
}

function mapProfileDoc(id, data = {}) {
  return {
    id,
    userId: data.userId || "",
    email: data.email || "",
    displayName: data.displayName || "",
    slug: data.slug || "",
    bio: data.bio || "",
    shortBio: data.shortBio || "",
    photoUrl: data.photoUrl || "",
    websiteUrl: data.websiteUrl || "",
    instagramUrl: data.instagramUrl || "",
    tiktokUrl: data.tiktokUrl || "",
    youtubeUrl: data.youtubeUrl || "",
    newsletterUrl: data.newsletterUrl || "",
    bookstoreUrl: data.bookstoreUrl || "",
    customLinks: Array.isArray(data.customLinks) ? data.customLinks : [],
    authorNameVariants: uniq(data.authorNameVariants),
    featuredContentIds: uniq(data.featuredContentIds),
    claimedContentIds: uniq(data.claimedContentIds),
    published: data.published !== false,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
  };
}

function mapAdminContentDoc(collection, doc) {
  const data = doc.data() || {};
  const contentId = data.imageId || data.imageID || data.videoId || doc.id;
  return {
    id: doc.id,
    collection,
    contentId,
    imageType: data.imageType || "",
    author: data.author || "",
    title: data.title || data.poem || "",
    poem: data.poem || "",
    excerpt: data.excerpt || "",
    poemKey: data.poemKey || "",
    poemKeySource: data.poemKeySource || "",
    poemKeyConfidence: data.poemKeyConfidence ?? null,
    book: data.book || "",
    pageNumber: data.pageNumber || "",
    url: data.url || "",
    youtubeUrl: data.youtubeUrl || "",
    thumbnailUrl: data.thumbnailUrl || "",
    duration: data.duration || "",
    channel: data.channel || "",
    assetSet: data.assetSet || null,
    syntheticTest: data.syntheticTest === true,
    imageUrl: data.imageUrl || data.thumbnailUrl || data.url || "",
    driveLink: data.driveLink || "",
    bookLink: data.bookLink || "",
    releaseCatalog: data.releaseCatalog || "",
    sourceDriveFileId: data.sourceDriveFileId || "",
    sourceEvent: data.sourceEvent || "",
    sourceEventLabel: data.sourceEventLabel || "",
    reviewOnly: data.reviewOnly === true,
    storageMode: data.storageMode || "",
    mediaStatus: data.mediaStatus || "",
    durableCopyStatus: data.durableCopyStatus || "",
    releaseYear: data.releaseYear || "",
    bookShortener: data.bookShortener || "",
    updatedFileName: data.updatedFileName || "",
    misc: data.misc || "",
    // Private Weaver review context is exposed only through admin Content Library.
    weaverReviews: Array.isArray(data.weaverReviews) ? data.weaverReviews : [],
    weaverFootageConnections: Array.isArray(data.weaverFootageConnections) ? data.weaverFootageConnections : [],
    performanceContext:data.weaverPerformanceContext || null,
    weaverSelectedExcerptRecordIds: Array.isArray(data.weaverSelectedExcerptRecordIds)
      ? data.weaverSelectedExcerptRecordIds
      : [],
    receivedReviewCount: Array.isArray(data.weaverReviews) ? data.weaverReviews.length : 0,
    receivedSelectedExcerptIdCount: Array.isArray(data.weaverSelectedExcerptRecordIds)
      ? data.weaverSelectedExcerptRecordIds.length
      : 0,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    updatedBy: data.updatedBy || "",
  };
}

async function getAdminContentDocs(collection, { searchMode = false, imageType = "" } = {}) {
  let query = db.collection(collection);
  const normalizedImageType = normalizeText(imageType).toUpperCase();
  if (normalizedImageType) {
    query = query.where("imageType", "==", normalizedImageType);
  }

  if (!searchMode) {
    const snap = await query.limit(250).get();
    return snap.docs.map((doc) => mapAdminContentDoc(collection, doc));
  }

  const rows = [];
  let page = await query.limit(1000).get();
  while (!page.empty) {
    rows.push(...page.docs.map((doc) => mapAdminContentDoc(collection, doc)));
    const last = page.docs[page.docs.length - 1];
    page = await query.startAfter(last).limit(1000).get();
  }
  return rows;
}

async function getAdminContentCount(collection, { imageType = "" } = {}) {
  let query = db.collection(collection);
  const normalizedImageType = normalizeText(imageType).toUpperCase();
  if (normalizedImageType) {
    query = query.where("imageType", "==", normalizedImageType);
  }

  const aggregate = await query.count().get();
  return Number(aggregate.data().count || 0);
}

function deriveContentDocId(type, body = {}) {
  if (type === "graphics") {
    return normalizeText(body.docId || body.imageId);
  }
  if (type === "excerpts") {
    const explicit = sanitizeDocIdSegment(body.docId || body.imageID || body.imageId);
    if (explicit) return explicit;
    const bookShortener = sanitizeDocIdSegment(body.bookShortener);
    const poem = normalizeText(body.poem || body.title);
    if (!bookShortener || !poem) return "";
    return `${bookShortener}-EXC-${slugify(poem)}`.toUpperCase();
  }
  if (type === "full-poems" || type === "fullpoems") {
    const explicit = sanitizeDocIdSegment(body.docId || body.contentId || body.imageId);
    if (explicit) return explicit;
    const bookShortener = sanitizeDocIdSegment(body.bookShortener);
    const title = normalizeText(body.title);
    if (!bookShortener || !title) return "";
    return `${bookShortener}-FP-${slugify(title)}`.toUpperCase();
  }
  if (type === "videos") {
    return normalizeText(body.docId || body.videoId || body.imageId);
  }
  if (type === "youtube") {
    const explicit = sanitizeDocIdSegment(body.docId || body.videoId || body.imageId || body.contentId);
    if (explicit) return explicit;
    const youtubeId = sanitizeDocIdSegment(extractYouTubeId(body.youtubeUrl || body.url));
    if (youtubeId) return `YT-${youtubeId}`.toUpperCase();
    const shortener = sanitizeDocIdSegment(body.bookShortener);
    const title = normalizeText(body.title);
    if (!shortener || !title) return "";
    return `${shortener}-YT-${slugify(title)}`.toUpperCase();
  }
  return "";
}

function buildContentDocPayload(type, body = {}, options = {}) {
  const now = FieldValue.serverTimestamp();
  const docId = deriveContentDocId(type, body);
  if (!docId) {
    const err = new Error("missing_content_id");
    err.status = 400;
    throw err;
  }

  const imageType = normalizeText(body.imageType || (type === "excerpts" ? "EXC" : (type === "full-poems" || type === "fullpoems") ? "FP" : type === "videos" ? "VV" : type === "youtube" ? "YT" : ""));
  const payload = {
    imageType,
    contentId: docId,
    author: normalizeText(body.author),
    book: normalizeText(body.book),
    driveLink: normalizeText(body.driveLink),
    bookLink: normalizeText(body.bookLink),
    releaseCatalog: normalizeText(body.releaseCatalog),
    sourceEvent: normalizeText(body.sourceEvent),
    sourceEventLabel: normalizeText(body.sourceEventLabel),
    updatedAt: now,
    updatedBy: normalizeText(options.updatedBy || ""),
  };
  const sourceSystem = normalizeText(body.sourceSystem);
  const sourceRecordId = normalizeText(body.sourceRecordId);
  const sourceDriveFileId = normalizeText(body.sourceDriveFileId);
  if (sourceSystem) payload.sourceSystem = sourceSystem;
  if (sourceRecordId) payload.sourceRecordId = sourceRecordId;
  // Sticky: an ordinary edit or repair acceptance must not publish a test item.
  if (body.syntheticTest === true) payload.syntheticTest = true;
  for (const field of ["sourceRequestId", "sourceCompletionId", "pigProjectId", "editableProjectFileId", "editableProjectUrl"]) {
    if (normalizeText(body[field])) payload[field] = normalizeText(body[field]);
  }
  if (normalizeText(body.sourceSubmissionId)) payload.sourceSubmissionId = normalizeText(body.sourceSubmissionId);
  if (normalizeText(body.sourceProgramId)) payload.sourceProgramId = normalizeText(body.sourceProgramId);
  if (sourceDriveFileId) payload.sourceDriveFileId = sourceDriveFileId;
  if (normalizeText(body.excerptHash)) payload.excerptHash = normalizeText(body.excerptHash);
  if (normalizeText(body.normalizedExcerpt)) payload.normalizedExcerpt = normalizeText(body.normalizedExcerpt);
  if (normalizeText(body.sourceUrl)) payload.sourceUrl = normalizeText(body.sourceUrl);
  if (normalizeText(body.approvedAt)) payload.approvedAt = normalizeText(body.approvedAt);
  if (normalizeText(body.sourceUpdatedAt || body.updatedAt)) payload.sourceUpdatedAt = normalizeText(body.sourceUpdatedAt || body.updatedAt);
  if (normalizeText(body.sourceContentId)) payload.sourceContentId = normalizeText(body.sourceContentId);
  if (normalizeText(body.sourceVideoRecordId)) payload.sourceVideoRecordId = normalizeText(body.sourceVideoRecordId);
  if (normalizeText(body.sourceVideoFileId)) payload.sourceVideoFileId = normalizeText(body.sourceVideoFileId);
  if (normalizeText(body.sourceVideoUrl)) payload.sourceVideoUrl = normalizeText(body.sourceVideoUrl);

  if (type === "graphics") {
    payload.title = normalizeText(body.title);
    if (normalizeText(body.sourceText)) payload.sourceText = normalizeText(body.sourceText);
    payload.imageId = docId;
    payload.imageUrl = normalizeText(options.imageUrl || body.imageUrl);
    if (body.assetSet != null) payload.assetSet = normalizeGraphicAssetSet(body.assetSet);
    payload.misc = normalizeText(body.misc);
    if (normalizeText(body.pageNumber)) payload.pageNumber = normalizeText(body.pageNumber);
    if (normalizeText(body.bookShortener)) payload.bookShortener = normalizeText(body.bookShortener);
    if (normalizeText(body.ocrText)) payload.ocrText = normalizeText(body.ocrText);
    if (normalizeText(body.reviewStatus)) payload.reviewStatus = normalizeText(body.reviewStatus);
  } else if (type === "excerpts") {
    payload.poem = normalizeText(body.poem || body.title);
    payload.excerpt = normalizeText(body.excerpt);
    payload.excerptFingerprint = buildExcerptFingerprint(body.excerpt);
    payload.pageNumber = normalizeText(body.pageNumber);
    payload.bookShortener = normalizeText(body.bookShortener);
    payload.imageID = docId;
    payload.imageId = docId;
  } else if (type === "full-poems" || type === "fullpoems") {
    payload.title = normalizeText(body.title);
    payload.excerpt = normalizeText(body.excerpt);
    // Keep Catalog identity when creating an FP, including repeated titles.
    if (normalizeText(body.poemKey)) {
      payload.poemKey = normalizeText(body.poemKey);
      payload.poemKeySource = normalizeText(body.poemKeySource);
      payload.poemKeyConfidence = body.poemKeyConfidence ?? null;
    }
    payload.pageNumber = normalizeText(body.pageNumber);
    payload.bookShortener = normalizeText(body.bookShortener);
    payload.releaseYear = normalizeText(body.releaseYear);
    payload.imageId = docId;
    payload.imageID = docId;
    payload.imageUrl = normalizeText(body.imageUrl);
    payload.videoUrl = normalizeText(body.videoUrl);
    payload.url = normalizeText(body.url);
  } else if (type === "videos") {
    payload.title = normalizeText(body.title);
    payload.videoId = docId;
    payload.url = normalizeText(options.mediaUrl || body.videoUrl || body.url || body.imageUrl);
    payload.videoUrl = normalizeText(options.mediaUrl || body.videoUrl || body.url || body.imageUrl);
    payload.imageUrl = normalizeText(options.imageUrl || body.imageUrl);
    payload.releaseYear = normalizeText(body.releaseYear);
    payload.bookShortener = normalizeText(body.bookShortener);
    payload.updatedFileName = normalizeText(body.updatedFileName);
    payload.pageNumber = normalizeText(body.pageNumber);
    payload.misc = normalizeText(body.misc);
    payload.eventReleaseCatalog = normalizeText(body.eventReleaseCatalog);
    payload.weaverCandidateId = normalizeText(body.weaverCandidateId);
    payload.weaverPrioritySetId = normalizeText(body.weaverPrioritySetId);
    payload.weaverSourceFileId = normalizeText(body.weaverSourceFileId);
    if (body.weaverPerformanceContext) payload.weaverPerformanceContext=body.weaverPerformanceContext;
    payload.weaverGateId = normalizeText(body.weaverGateId);
    payload.weaverReleaseStatus = normalizeText(body.weaverReleaseStatus);
    payload.weaverPublicationRestricted = !!body.weaverPublicationRestricted;
    if (Object.prototype.hasOwnProperty.call(body, "reviewOnly")) {
      payload.reviewOnly = body.reviewOnly === true;
    }
    if (normalizeText(body.storageMode)) payload.storageMode = normalizeText(body.storageMode);
    if (normalizeText(body.mediaStatus)) payload.mediaStatus = normalizeText(body.mediaStatus);
    if (normalizeText(body.durableCopyStatus)) payload.durableCopyStatus = normalizeText(body.durableCopyStatus);
    if (Object.prototype.hasOwnProperty.call(body, "weaverSelectedExcerptRecordIds")) {
      payload.weaverSelectedExcerptRecordIds = Array.isArray(body.weaverSelectedExcerptRecordIds)
        ? body.weaverSelectedExcerptRecordIds.map(normalizeText).filter(Boolean)
        : [];
    }
    // These private Weaver fields are optional: an ordinary admin edit or an
    // older Weaver payload must not clear stored review context.
    if (Object.prototype.hasOwnProperty.call(body, "weaverReviews")) {
      payload.weaverReviews = Array.isArray(body.weaverReviews) ? body.weaverReviews : [];
    }
    if (Object.prototype.hasOwnProperty.call(body,'weaverFootageConnections')) {
      payload.weaverFootageConnections=normalizeFootageConnections(body.weaverFootageConnections);
      payload.weaverFootageContextVersion=1;
    }
    payload.weaverDiagnostics = body.weaverDiagnostics && typeof body.weaverDiagnostics === "object"
      ? body.weaverDiagnostics
      : {};
  } else if (type === "youtube") {
    const youtubeUrl = normalizeText(body.youtubeUrl || body.url);
    const youtubeId = normalizeText(body.youtubeId || extractYouTubeId(youtubeUrl));
    payload.title = normalizeText(body.title);
    payload.videoId = docId;
    payload.url = youtubeUrl;
    payload.youtubeUrl = youtubeUrl;
    payload.youtubeId = youtubeId;
    payload.thumbnailUrl = normalizeText(body.thumbnailUrl || body.imageUrl);
    payload.imageUrl = normalizeText(body.thumbnailUrl || body.imageUrl);
    payload.releaseYear = normalizeText(body.releaseYear);
    payload.bookShortener = normalizeText(body.bookShortener);
    payload.updatedFileName = normalizeText(body.updatedFileName);
    payload.pageNumber = normalizeText(body.pageNumber);
    payload.misc = normalizeText(body.misc);
    payload.duration = normalizeText(body.duration);
    payload.channel = normalizeText(body.channel);
    payload.uploadTime = normalizeText(body.uploadTime);
    payload.socialViews = normalizeMetricValue(body.socialViews ?? body.views);
    payload.socialLikes = normalizeMetricValue(body.socialLikes ?? body.likes);
    payload.socialComments = normalizeMetricValue(body.socialComments ?? body.comments);
    payload.socialDislikes = normalizeMetricValue(body.socialDislikes ?? body.dislikes);
    payload.socialSyncSource = normalizeText(body.socialSyncSource || "youtube_export");
    payload.socialLastSyncedAt = normalizeText(body.socialLastSyncedAt || body.syncTime);
  } else {
    const err = new Error("invalid_content_type");
    err.status = 400;
    throw err;
  }

  return { docId, payload };
}

function collectionForContentType(type) {
  const normalized = normalizeKey(type);
  if (normalized === "graphics") return COLLECTIONS.graphics;
  if (normalized === "excerpts") return COLLECTIONS.excerpts;
  if (normalized === "fullpoems" || normalized === "full-poems") return COLLECTIONS.fullPoems;
  if (normalized === "videos") return COLLECTIONS.videos;
  if (normalized === "youtube") return COLLECTIONS.videos;
  return "";
}

async function resolveContentRefForDelete(collection, requestedId, type) {
  const directRef = db.collection(collection).doc(requestedId);
  const directSnap = await directRef.get();
  const matchesType = (snap) => !(type === "youtube" && normalizeKey(snap.data()?.imageType) !== "yt");

  if (directSnap.exists && matchesType(directSnap)) {
    return { ref: directRef, snap: directSnap };
  }

  const fallbackFields = ["contentId", "imageId"];
  for (const field of fallbackFields) {
    const querySnap = await db.collection(collection).where(field, "==", requestedId).limit(1).get();
    const hit = querySnap.docs.find((doc) => matchesType(doc));
    if (hit) {
      return { ref: hit.ref, snap: hit };
    }
  }

  return null;
}

async function hostGraphicAssetSet(cards, previous = [], id = "") {
  const hosted = [];
  for (const card of cards) {
    const prior = previous.find(row => row.index === card.index && row.assetUrl === card.assetUrl && row.assetFileId === card.assetFileId);
    let preview = prior?.assetPreviewUrl;
    if (!preview) {
      const remote = await fetchRemoteMediaResponse(card.assetUrl, UPLOAD_RULES.libraryGraphic, {});
      const storagePath = `content-library/graphics/${normalizeKey(id)}/${Date.now()}-card-${card.index}.${remote.extension}`;
      const stored = await streamRemoteMediaToStorage({ sourceUrl: card.assetUrl, storagePath,
        rules: UPLOAD_RULES.libraryGraphic, body: {}, remoteMedia: remote });
      preview = stored.publicUrl;
    }
    hosted.push({
      ...(prior?.author ? { author: prior.author } : {}),
      ...(prior?.title ? { title: prior.title } : {}),
      ...card,
      assetPreviewUrl: preview,
    });
  }
  return hosted;
}

// A contest graphic remade in P.I.G. is saved over the same Drive file, so
// the link Weaver sends does not change and the stored copy would be kept.
// A contest return whose P.I.G. completion finished after the stored copy was
// made is new artwork and replaces it; a repeat of an older handoff does not.
// Only contest returns (sourceSubmissionId) are affected: other Weaver quote
// images get a new graphic per completion.
async function contestReturnIsNewerThanHostedCopy(body, docId) {
  const completedAt = Date.parse(normalizeText(body?.sourceCompletedAt));
  if (!normalizeText(body?.sourceSubmissionId) || !Number.isFinite(completedAt)) return false;
  const snap = await db.collection(COLLECTIONS.contentAssets).where("contentDocId", "==", docId).get();
  const copiedAt = Math.max(0, ...snap.docs
    .map((doc) => doc.data() || {})
    .filter((asset) => asset.assetType === "library_graphic")
    .map((asset) => (asset.createdAt?.toMillis?.() ?? Date.parse(asset.createdAt)) || 0));
  return copiedAt > 0 && completedAt > copiedAt;
}

// A new record must not repeat one Poetry Please already has (same Drive image, or same text); see
// duplicate-guard.js. The refused item is logged to the Duplicate Review ledger and the import reports it.
async function refuseDuplicateCopy(collection, body, docId, actor) {
  if (![COLLECTIONS.graphics, COLLECTIONS.excerpts, COLLECTIONS.fullPoems].includes(collection)) return;
  if (!duplicateMatchKey(collection, body, extractGoogleDriveFileId)) return;
  const items = await getAllContentCached();
  const match = findExistingCopy({ collection, item: body, docId, items, extractDriveFileId: extractGoogleDriveFileId });
  if (!match) return;
  await createContentDuplicateForItem({ ...body, imageId: docId }, { imageId: match.id, title: match.title,
    author: match.author, book: match.book, driveLink: match.driveLink }, actor, {
    source: "import_guard", duplicateMatchType: match.matchType,
    note: "Not created: this import repeats a record Poetry Please already has.",
  }).catch((err) => console.warn("Duplicate ledger write failed", err));
  console.info(JSON.stringify({ event: "import_duplicate_refused", collection, docId, duplicateOf: match.id,
    matchType: match.matchType }));
  const err = new Error("duplicate_of_existing");
  err.status = 409;
  err.duplicateOf = match.id;
  throw err;
}

async function upsertContentLibraryItem(type, body = {}, actor = {}) {
  const collection = collectionForContentType(type);
  if (!collection) {
    const err = new Error("invalid_content_type");
    err.status = 400;
    throw err;
  }

  const pendingDocId = deriveContentDocId(type, body);
  if (!pendingDocId) {
    const err = new Error("missing_content_id");
    err.status = 400;
    throw err;
  }

  const originalDocId = sanitizeDocIdSegment(body.originalDocId || body.originalContentId || body.previousDocId || "");
  const isRename = !!originalDocId && originalDocId !== pendingDocId;
  const ref = db.collection(collection).doc(pendingDocId);
  const snap = await ref.get();
  const originalRef = isRename ? db.collection(collection).doc(originalDocId) : null;
  const originalSnap = originalRef ? await originalRef.get() : null;
  if (isRename && snap.exists) {
    const err = new Error("content_id_already_exists");
    err.status = 409;
    throw err;
  }
  const sourceSnap = isRename && originalSnap?.exists ? originalSnap : snap;
  const existing = sourceSnap.exists ? (sourceSnap.data() || {}) : {};
  if (existing.catalogRetired === true) {
    const err = new Error("catalog_retired_content");
    err.status = 409;
    throw err;
  }

  if (!sourceSnap.exists) await refuseDuplicateCopy(collection, body, pendingDocId, actor);

  const incomingAssetSet = normalizeKey(type) === "graphics" ? normalizeGraphicAssetSet(body.assetSet) : null;
  if (!incomingAssetSet && existing.assetSet?.length > 1 && body.sourceSystem === "weaver") {
    const error = new Error("asset_set_required_for_existing_multicard"); error.status = 409; throw error;
  }
  if (incomingAssetSet && !["QI", "FPI"].includes(normalizeText(body.imageType).toUpperCase())) {
    const error = new Error("asset_set_content_type_not_supported"); error.status = 400; throw error;
  }
  const preparedAssetSet = incomingAssetSet
    ? await hostGraphicAssetSet(incomingAssetSet, existing.assetSet || [], pendingDocId) : null;
  let uploadImageUrl = "";
  if (!incomingAssetSet && normalizeKey(type) === "graphics" && normalizeText(body?.base64Data)) {
    const upload = parseBase64Upload(body, UPLOAD_RULES.replacementImage);
    const storagePath = `content-library/graphics/${normalizeKey(pendingDocId)}/${Date.now()}.${upload.extension}`;
    const { publicUrl } = await saveImageUpload({
      storagePath,
      mimeType: upload.mimeType,
      buffer: upload.buffer,
    });
    uploadImageUrl = publicUrl;

    const assetRef = db.collection(COLLECTIONS.contentAssets).doc();
    await assetRef.set({
      assetType: "library_graphic",
      imageId: pendingDocId,
      contentCollection: collection,
      contentDocId: pendingDocId,
      storagePath,
      publicUrl,
      width: upload.width,
      height: upload.height,
      fileSize: upload.fileSize,
      mimeType: upload.mimeType,
      uploadedByUid: actor.uid || "",
      uploadedByEmail: actor.email || "",
      status: "active",
      createdAt: FieldValue.serverTimestamp(),
    });
  }
  if (!incomingAssetSet && normalizeKey(type) === "graphics" && !uploadImageUrl) {
    const sourceUrl = normalizeText(body?.driveLink || body?.assetLinkUrl || body?.imageUrl || body?.url);
    const currentImageUrl = normalizeText(existing.imageUrl || "");
    const preserveProvidedImageUrl = normalizeKey(body?.remoteIngestMode) === "preserve_image_url"
      && !!normalizeText(body?.imageUrl)
      && !isGoogleDriveFileUrl(body.imageUrl);
    const shouldIngestRemoteGraphic = !!sourceUrl
      && !preserveProvidedImageUrl
      && (!currentImageUrl || isGoogleDriveFileUrl(currentImageUrl)
        || await contestReturnIsNewerThanHostedCopy(body, pendingDocId));
    if (shouldIngestRemoteGraphic) {
      const remoteUpload = await fetchRemoteMediaResponse(sourceUrl, UPLOAD_RULES.libraryGraphic, body);
      const storagePath = `content-library/graphics/${normalizeKey(pendingDocId)}/${Date.now()}.${remoteUpload.extension}`;
      const streamedUpload = await streamRemoteMediaToStorage({
        sourceUrl,
        storagePath,
        rules: UPLOAD_RULES.libraryGraphic,
        body,
        remoteMedia: remoteUpload,
      });
      uploadImageUrl = streamedUpload.publicUrl;

      const assetRef = db.collection(COLLECTIONS.contentAssets).doc();
      await assetRef.set({
        assetType: "library_graphic",
        imageId: pendingDocId,
        contentCollection: collection,
        contentDocId: pendingDocId,
        storagePath: streamedUpload.storagePath,
        publicUrl: streamedUpload.publicUrl,
        fileSize: streamedUpload.fileSize,
        mimeType: streamedUpload.mimeType,
        originalFileName: streamedUpload.fileName,
        sourceUrl,
        sourceFinalUrl: streamedUpload.finalUrl,
        uploadedByUid: actor.uid || "",
        uploadedByEmail: actor.email || "",
        status: "active",
        createdAt: FieldValue.serverTimestamp(),
      });
    }
  }

  let uploadMediaUrl = normalizeText(existing.videoUrl || existing.url);
  if (normalizeKey(type) === "videos" && normalizeText(body?.imageType || "VV").toUpperCase() !== "YT") {
    const requestedMode = normalizeKey(body?.storageMode || body?.mediaStorageMode || "");
    const shouldIngestRemoteMedia = requestedMode !== "external";
    const sourceUrl = normalizeText(body?.driveLink || body?.url || body?.videoUrl);
    const needsHostedMedia = !normalizeText(body?.videoUrl) && (!uploadMediaUrl || isGoogleDriveFileUrl(uploadMediaUrl));
    if (shouldIngestRemoteMedia && sourceUrl && needsHostedMedia) {
      const remoteUpload = await fetchRemoteMediaResponse(sourceUrl, UPLOAD_RULES.libraryVideo, body);
      const storagePath = `content-library/videos/${normalizeKey(pendingDocId)}/${Date.now()}.${remoteUpload.extension}`;
      const streamedUpload = await streamRemoteMediaToStorage({
        sourceUrl,
        storagePath,
        rules: UPLOAD_RULES.libraryVideo,
        body,
        remoteMedia: remoteUpload,
      });
      uploadMediaUrl = streamedUpload.publicUrl;

      const assetRef = db.collection(COLLECTIONS.contentAssets).doc();
      await assetRef.set({
        assetType: "library_video",
        imageId: pendingDocId,
        contentCollection: collection,
        contentDocId: pendingDocId,
        storagePath: streamedUpload.storagePath,
        publicUrl: streamedUpload.publicUrl,
        fileSize: streamedUpload.fileSize,
        mimeType: streamedUpload.mimeType,
        originalFileName: streamedUpload.fileName,
        sourceUrl,
        sourceFinalUrl: streamedUpload.finalUrl,
        uploadedByUid: actor.uid || "",
        uploadedByEmail: actor.email || "",
        status: "active",
        createdAt: FieldValue.serverTimestamp(),
      });
    }
  }

  const existingImageUrl = normalizeText(existing.imageUrl || "");
  const shouldPreserveHostedGraphicUrl = normalizeKey(type) === "graphics"
    && !uploadImageUrl
    && !!existingImageUrl
    && !isGoogleDriveFileUrl(existingImageUrl);
  const imageUrlForPayload = shouldPreserveHostedGraphicUrl
    ? existingImageUrl
    : normalizeText(uploadImageUrl || body.imageUrl);

  const built = buildContentDocPayload(type, body, {
    imageUrl: imageUrlForPayload,
    mediaUrl: uploadMediaUrl,
    updatedBy: actor.uid || "",
  });
  // Workshop clips (workshop-clips.js): optional, so an ordinary edit keeps
  // stored teaching notes.
  if (normalizeKey(type) === "videos") {
    if (normalizeText(body.contentType) === WORKSHOP_CONTENT_TYPE) built.payload.contentType = WORKSHOP_CONTENT_TYPE;
    const workshop = Object.prototype.hasOwnProperty.call(body, "workshop") ? normalizeWorkshopMeta(body.workshop) : null;
    if (workshop) built.payload.workshop = workshop;
    if (["related", "none"].includes(normalizeKey(body.bookRelation))) built.payload.bookRelation = normalizeKey(body.bookRelation);
  }
  // A repeat of the same Weaver handoff must not replace a verified durable
  // copy with the review-only Drive URL. A changed final Drive URL is a new
  // asset and intentionally starts the durable-copy lifecycle again.
  if (
    normalizeKey(type) === "videos"
    && normalizeKey(body.sourceSystem) === "weaver"
    && normalizeText(existing.sourceRecordId) === normalizeText(body.sourceRecordId)
    && normalizeText(existing.driveLink) === normalizeText(body.driveLink)
    && normalizeKey(existing.durableCopyStatus) === "verified"
    && normalizeText(existing.videoUrl || existing.url)
  ) {
    built.payload.videoUrl = normalizeText(existing.videoUrl || existing.url);
    built.payload.url = normalizeText(existing.url || existing.videoUrl);
    built.payload.storageMode = normalizeText(existing.storageMode || "durable");
    built.payload.mediaStatus = normalizeText(existing.mediaStatus || "verified");
    built.payload.durableCopyStatus = "verified";
    built.payload.durableCopyAttemptId = normalizeText(existing.durableCopyAttemptId);
    built.payload.durableStoragePath = normalizeText(existing.durableStoragePath);
    built.payload.durableByteCount = Number(existing.durableByteCount || 0) || 0;
    built.payload.durableChecksum = normalizeText(existing.durableChecksum);
  }
  if (
    normalizeKey(type) === "videos"
    && normalizeKey(body.sourceSystem) === "weaver"
    && normalizeText(existing.sourceRecordId) === normalizeText(body.sourceRecordId)
    && normalizeText(existing.driveLink)
    && normalizeText(existing.driveLink) !== normalizeText(body.driveLink)
  ) {
    built.payload.durableCopyAttemptId = "";
    built.payload.durableStoragePath = "";
    built.payload.durableByteCount = 0;
    built.payload.durableChecksum = "";
  }
  if (normalizeKey(type) === "excerpts" && built.payload.excerptFingerprint) {
    const allowedExistingIds = new Set([pendingDocId, originalDocId].filter(Boolean));
    let duplicateSnap = await db.collection(COLLECTIONS.excerpts)
      .where("excerptFingerprint", "==", built.payload.excerptFingerprint)
      .limit(2)
      .get();
    let duplicateDoc = duplicateSnap.docs.find((doc) => !allowedExistingIds.has(doc.id));

    // Legacy EXC rows predate excerptFingerprint. Keep writes safe until an admin scan backfills them.
    if (!duplicateDoc) {
      duplicateSnap = await db.collection(COLLECTIONS.excerpts).get();
      duplicateDoc = duplicateSnap.docs.find((doc) => (
        !allowedExistingIds.has(doc.id)
        && buildExcerptFingerprint(doc.data()?.excerpt) === built.payload.excerptFingerprint
      ));
    }

    if (duplicateDoc) {
      const primary = { id: duplicateDoc.id, ...(duplicateDoc.data() || {}) };
      await createContentDuplicateForItem({
        ...built.payload,
        imageId: pendingDocId,
        title: built.payload.poem,
      }, {
        imageId: primary.imageId || primary.imageID || primary.id,
        title: primary.poem || primary.title || "",
        author: primary.author || "",
        book: primary.book || "",
        driveLink: primary.driveLink || "",
      }, actor, {
        duplicateMatchType: "exactExcerptText",
        duplicateFingerprint: built.payload.excerptFingerprint,
        note: "Blocked before write because another EXC has the same normalized excerpt text.",
        source: "content_write_guardrail",
      });
      const err = new Error("duplicate_excerpt_text");
      err.status = 409;
      err.duplicateOfImageId = primary.imageId || primary.imageID || primary.id;
      throw err;
    }
  }
  if (normalizeKey(type) === "excerpts") {
    Object.assign(built.payload, await lookupExcerptPoemKey(built.payload, existing, fetchExcerptPoemKeyRows));
  }
  if (preparedAssetSet) Object.assign(built.payload, { assetSet: preparedAssetSet,
    imageUrl: preparedAssetSet[0].assetPreviewUrl, driveLink: preparedAssetSet[0].assetUrl });
  if (!isRename && normalizeKey(type) === "videos" && normalizeKey(body.sourceSystem) === "weaver") {
    Object.assign(built.payload, mergeWeaverVideoContext(existing, built.payload));
    // Do not overwrite a concurrent handoff or durable-copy completion using
    // the older snapshot read at the start of this operation.
    if (snap.exists) {
      await ref.update(built.payload, { lastUpdateTime: snap.updateTime });
    } else {
      await ref.create({ ...built.payload, createdAt: FieldValue.serverTimestamp() });
    }
  } else {
    if (normalizeKey(type) === 'videos' && Object.hasOwn(built.payload,'weaverFootageConnections')) {
      built.payload.weaverFootageConnections=mergeFootageConnections(existing.weaverFootageConnections || [],built.payload.weaverFootageConnections);
    }
    await ref.set({
      ...existing,
      ...built.payload,
      createdAt: existing.createdAt || FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  if (isRename && originalSnap?.exists) {
    await originalRef.delete();
  }

  const saved = await ref.get();
  return {
    ok: true,
    item: mapAdminContentDoc(collection, saved),
    created: !sourceSnap.exists,
    renamed: isRename && originalSnap?.exists,
  };
}

async function previewContentLibraryItem(type, body = {}) {
  const collection = collectionForContentType(type);
  if (!collection) {
    const err = new Error("invalid_content_type");
    err.status = 400;
    throw err;
  }

  const built = buildContentDocPayload(type, body, {});
  const ref = db.collection(collection).doc(built.docId);
  const snap = await ref.get();
  return {
    ok: true,
    id: built.docId,
    collection,
    action: snap.exists ? "update" : "create",
    title: normalizeText(body.title || body.poem || ""),
    author: normalizeText(body.author),
    imageType: normalizeText(body.imageType || built.payload.imageType || ""),
  };
}

function importAssistantGraphicSourceKey(item = {}) {
  const candidates = [
    item.driveLink,
    item.assetLinkUrl,
    item.sourceUrl,
    item.imageUrl,
    item.url,
  ].map(normalizeText).filter(Boolean);
  for (const candidate of candidates) {
    const driveId = extractGoogleDriveFileId(candidate);
    if (driveId) return `drive:${driveId}`;
  }
  return candidates[0] ? `url:${normalizeKey(candidates[0])}` : "";
}

function importAssistantGraphicSourcesMatch(existing = {}, incoming = {}) {
  const existingKeys = [
    existing.driveLink,
    existing.sourceUrl,
    existing.assetLinkUrl,
    existing.imageUrl,
    existing.url,
  ].map((value) => importAssistantGraphicSourceKey({ driveLink: value })).filter(Boolean);
  const incomingKey = importAssistantGraphicSourceKey(incoming);
  return !!incomingKey && existingKeys.includes(incomingKey);
}

async function assignImportAssistantGraphicDocId(row = {}, usedIds = new Set()) {
  const item = row.contentItem || {};
  const baseId = sanitizeDocIdSegment(item.docId || row.suggestedDocId || "");
  if (!baseId) return { row, action: "error" };

  let suffix = 1;
  while (suffix <= 200) {
    const candidateId = suffix === 1 ? baseId : `${baseId}-${suffix}`;
    const candidateKey = normalizeKey(candidateId);
    if (usedIds.has(candidateKey)) {
      suffix += 1;
      continue;
    }

    const snap = await db.collection(COLLECTIONS.graphics).doc(candidateId).get();
    if (!snap.exists) {
      usedIds.add(candidateKey);
      return {
        row: finalizeImportAssistantGraphicRow({
          ...row,
          collisionBaseDocId: suffix === 1 ? "" : baseId,
          collisionSuffixApplied: suffix === 1 ? 0 : suffix,
          suggestedDocId: candidateId,
          contentItem: {
            ...item,
            docId: candidateId,
            imageId: candidateId,
          },
        }),
        action: "create",
      };
    }

    if (importAssistantGraphicSourcesMatch(snap.data() || {}, item)) {
      usedIds.add(candidateKey);
      return {
        row: finalizeImportAssistantGraphicRow({
          ...row,
          collisionBaseDocId: suffix === 1 ? "" : baseId,
          collisionSuffixApplied: suffix === 1 ? 0 : suffix,
          suggestedDocId: candidateId,
          contentItem: {
            ...item,
            docId: candidateId,
            imageId: candidateId,
          },
        }),
        action: "update",
      };
    }

    suffix += 1;
  }

  return { row, action: "error", error: "suffix_exhausted" };
}

// Author pages (public page, editor, staff preview) read the shared content
// cache the feed already keeps, not the four content collections. Reading
// every collection on each visit took 10-30 s and billed ~30k reads per view.
async function loadAuthorProfileContent() {
  const [items, ratings, flaggedIds] = await Promise.all([
    getAllContentCached(),
    getRatingsSummaryCached(),
    getFlaggedContentIds(),
  ]);
  return [excludeFlaggedContent(items, flaggedIds), ratings];
}

function pickProfileContent(profile, allContent, ratings) {
  const authorKeys = new Set(
    uniq([profile.displayName, ...(profile.authorNameVariants || [])])
      .map((value) => normalizeKey(canonicalizeAuthorName(value)))
  );
  const claimedKeys = new Set((profile.claimedContentIds || []).map(normalizeKey));
  const authored = allContent.filter((item) => (
    authorKeys.has(normalizeKey(canonicalizeAuthorName(item.author)))
    || claimedKeys.has(normalizeKey(item.imageId))
  ));
  const byId = new Map(authored.map((item) => [normalizeKey(item.imageId), item]));
  const featured = (profile.featuredContentIds || [])
    .map((id) => byId.get(normalizeKey(id)))
    .filter(Boolean);

  const fallback = authored
    .slice()
    .sort((a, b) => {
      const ra = ratings[a.imageId] || { rating: -Infinity, total: 0 };
      const rb = ratings[b.imageId] || { rating: -Infinity, total: 0 };
      if (rb.rating !== ra.rating) return rb.rating - ra.rating;
      if (rb.total !== ra.total) return rb.total - ra.total;
      return a.title.localeCompare(b.title);
    })
    .slice(0, 12);

  return {
    authored,
    featured: featured.length ? featured : fallback,
  };
}

async function getUserRecord(uid) {
  const snap = await db.collection(COLLECTIONS.users).doc(uid).get();
  return snap.exists ? snap.data() || {} : null;
}

async function ensureUserRecord(decoded) {
  const ref = db.collection(COLLECTIONS.users).doc(decoded.uid);
  const snap = await ref.get();
  if (!snap.exists) {
    const payload = {
      email: decoded.email || "",
      displayName: decoded.name || decoded.email || "",
      roles: resolveRoles([], decoded.email),
      automaticTeamAccess: normalizeKey(decoded.email).endsWith("@buttonpoetry.com"),
      createdAt: FieldValue.serverTimestamp(),
      lastLoginAt: FieldValue.serverTimestamp(),
      status: "active",
    };
    await ref.set(payload, { merge: true });
    const saved = await ref.get();
    return saved.data() || payload;
  }
  const existing = snap.data() || {};
  await ref.set(
    {
      email: decoded.email || existing.email || "",
      displayName: decoded.name || existing.displayName || decoded.email || "",
      lastLoginAt: FieldValue.serverTimestamp(),
      status: existing.status || "active",
      roles: resolveRoles(existing.roles, decoded.email || existing.email || "", {
        automaticTeamAccess: existing.automaticTeamAccess !== false,
      }),
    },
    { merge: true }
  );
  const saved = await ref.get();
  return saved.data() || existing;
}

async function syncUserRecordFromAuthUser(authUser) {
  const ref = db.collection(COLLECTIONS.users).doc(authUser.uid);
  const snap = await ref.get();
  const existing = snap.exists ? (snap.data() || {}) : {};
  const payload = {
    email: authUser.email || existing.email || "",
    displayName: authUser.displayName || existing.displayName || authUser.email || authUser.uid,
    status: authUser.disabled ? "disabled" : (existing.status || "active"),
    roles: resolveRoles(existing.roles, authUser.email || existing.email || "", {
      automaticTeamAccess: existing.automaticTeamAccess !== false,
    }),
    automaticTeamAccess: existing.automaticTeamAccess !== false,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (!snap.exists) payload.createdAt = FieldValue.serverTimestamp();
  await ref.set(payload, { merge: true });
  const saved = await ref.get();
  return { uid: authUser.uid, ...(saved.data() || payload) };
}

async function listAllAuthUsers(limit = 1000) {
  const users = [];
  let pageToken;
  do {
    const batchSize = Math.min(1000, limit - users.length);
    if (batchSize <= 0) break;
    const page = await auth.listUsers(batchSize, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken && users.length < limit);
  return users;
}

export async function searchAuthUsersPage(query, pageToken = undefined, listUsers = (...args) => auth.listUsers(...args), readProfiles = async (uids) => {
  const snapshots = await db.getAll(...uids.map((uid) => db.collection(COLLECTIONS.users).doc(uid)), { fieldMask: ["displayName"] });
  return new Map(snapshots.map((snap) => [snap.id, snap.data() || {}]));
}) {
  const normalizedQuery = normalizeKey(query);
  const page = await listUsers(1000, pageToken || undefined);
  const missingNames = page.users.filter((user) => user.email && !user.displayName && !normalizeKey(user.email).includes(normalizedQuery));
  const profiles = missingNames.length ? await readProfiles(missingNames.map((user) => user.uid)) : new Map();
  return {
    users: page.users.map((user) => user.displayName ? user : { ...user, displayName: profiles.get(user.uid)?.displayName || "" })
      .filter((user) => [user.email, user.displayName]
      .some((value) => normalizeKey(value).includes(normalizedQuery))),
    scannedCount: page.users.length,
    nextPageToken: page.pageToken || null,
  };
}


async function getVoteCountsByUserId() {
  const counts = new Map();
  let page = await db.collection(COLLECTIONS.votes).limit(1000).get();
  while (!page.empty) {
    page.forEach((doc) => {
      const data = doc.data() || {};
      const key = normalizeKey(data.userId || "");
      if (!key) return;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const last = page.docs[page.docs.length - 1];
    page = await db.collection(COLLECTIONS.votes).startAfter(last).limit(1000).get();
  }
  return counts;
}

async function getVoteStatsByUserId() {
  const stats = new Map();
  let page = await db.collection(COLLECTIONS.votes).limit(1000).get();
  while (!page.empty) {
    page.forEach((doc) => {
      const data = doc.data() || {};
      const key = normalizeKey(data.userId || "");
      if (!key) return;
      const current = stats.get(key) || { count: 0, lastActivityAt: null };
      current.count += 1;
      const ts = data.timestamp || null;
      const currentSeconds = current.lastActivityAt?._seconds || 0;
      const nextSeconds = ts?._seconds || 0;
      if (nextSeconds > currentSeconds) current.lastActivityAt = ts;
      stats.set(key, current);
    });
    const last = page.docs[page.docs.length - 1];
    page = await db.collection(COLLECTIONS.votes).startAfter(last).limit(1000).get();
  }
  return stats;
}


async function getFlaggedContentIds() {
  const now = Date.now();
  if (flaggedContentCache.payload && (now - flaggedContentCache.builtAt) < FLAGGED_CONTENT_CACHE_TTL_MS) {
    return new Set(flaggedContentCache.payload);
  }
  if (flaggedContentCache.inFlight) return flaggedContentCache.inFlight;
  const inFlight = resolveFlaggedContentIds({
    readSnapshot: readFlaggedContentSnapshot,
    writeSnapshot: writeFlaggedContentSnapshot,
    rebuild: buildFlaggedContentIds,
    localInvalidatedAtMs: flaggedContentCache.invalidatedAtMs || 0,
  }).then((ids) => {
    if (flaggedContentCache.inFlight === inFlight) {
      flaggedContentCache.payload = [...ids];
      flaggedContentCache.builtAt = Date.now();
    }
    return new Set(ids);
  }).finally(() => {
    if (flaggedContentCache.inFlight === inFlight) flaggedContentCache.inFlight = null;
  });
  flaggedContentCache.inFlight = inFlight;
  return inFlight;
}

// A stored list is used only if it was built after the last invalidation
// (builtFromMs is when its rebuild started, so a rebuild that overlapped an
// invalidation does not count) and is younger than the backstop age.
export function isFlaggedContentSnapshotUsable(stored, nowMs = Date.now(), localInvalidatedAtMs = 0) {
  if (!stored || Number(stored.version || 0) !== FLAGGED_CONTENT_SNAPSHOT_VERSION) return false;
  if (!Array.isArray(stored.ids)) return false;
  const builtFromMs = Number(stored.builtFromMs || 0);
  if (!builtFromMs || (nowMs - builtFromMs) >= FLAGGED_CONTENT_SNAPSHOT_TTL_MS) return false;
  return Math.max(Number(stored.invalidatedAtMs || 0), Number(localInvalidatedAtMs || 0)) < builtFromMs;
}

export async function resolveFlaggedContentIds({ readSnapshot, writeSnapshot, rebuild, now = () => Date.now(), localInvalidatedAtMs = 0 }) {
  let stored = null;
  try {
    stored = await readSnapshot();
  } catch (err) {
    console.warn("Flagged content snapshot read failed", err);
  }
  if (isFlaggedContentSnapshotUsable(stored, now(), localInvalidatedAtMs)) {
    console.info("flagged_content_source", { source: "snapshot", idCount: stored.ids.length });
    return new Set(stored.ids);
  }
  const builtFromMs = now();
  const ids = await rebuild();
  try {
    await writeSnapshot({ ids: [...ids], builtFromMs, builtAtMs: now(), version: FLAGGED_CONTENT_SNAPSHOT_VERSION });
  } catch (err) {
    console.warn("Flagged content snapshot write failed", err);
  }
  console.info("flagged_content_source", { source: "rebuilt", idCount: ids.size });
  return ids;
}

async function readFlaggedContentSnapshot() {
  const snap = await db.collection(COLLECTIONS.systemState).doc(FLAGGED_CONTENT_SNAPSHOT_DOC_ID).get();
  return snap.exists ? (snap.data() || null) : null;
}

async function writeFlaggedContentSnapshot({ ids, builtFromMs, builtAtMs, version }) {
  // merge keeps invalidatedAtMs, so an invalidation that landed mid-rebuild still wins.
  await db.collection(COLLECTIONS.systemState).doc(FLAGGED_CONTENT_SNAPSHOT_DOC_ID)
    .set({ ids, builtFromMs, builtAtMs, version }, { merge: true });
}

async function buildFlaggedContentIds() {
  const ids = new Set();
  let page = await db.collection(COLLECTIONS.contentFlags).where("status", "==", "pending").limit(1000).get();
  while (!page.empty) {
    page.forEach((doc) => {
      const data = doc.data() || {};
      const imageId = normalizeKey(data.imageId || "");
      if (imageId) ids.add(imageId);
    });
    const last = page.docs[page.docs.length - 1];
    page = await db.collection(COLLECTIONS.contentFlags).where("status", "==", "pending").startAfter(last).limit(1000).get();
  }
  const authorVoteUserIds = await getAuthorVoteUserIds();
  if (authorVoteUserIds.size) {
    // Read only the author accounts' votes. This used to page through the whole
    // votes collection every time the 2-minute cache expired, on every instance.
    const startedAt = Date.now();
    const latestAuthorVotes = new Map();
    const voteDocs = await getVoteDocsForUserIds(authorVoteUserIds);
    voteDocs.forEach((data) => {
      if (data.supersededAt) return;
      const userId = normalizeKey(data.userId || "");
      const imageId = normalizeKey(data.imageId || "");
      if (!authorVoteUserIds.has(userId) || !imageId) return;
      const key = `${userId}|${imageId}`;
      const time = timestampToMs(data.timestamp);
      const current = latestAuthorVotes.get(key);
      if (!current || time >= current.time) {
        latestAuthorVotes.set(key, {
          imageId,
          voteType: normalizeKey(data.voteType || ""),
          time,
        });
      }
    });
    console.info("author_votes_scoped_read", {
      reason: "flagged_content",
      authorIdCount: authorVoteUserIds.size,
      documentCount: voteDocs.length,
      durationMs: Date.now() - startedAt,
    });
    latestAuthorVotes.forEach((vote) => {
      if (vote.voteType === "dislike") ids.add(vote.imageId);
    });
  }
  return ids;
}

function invalidateFlaggedContentCache() {
  flaggedContentCache.builtAt = 0;
  flaggedContentCache.payload = null;
  flaggedContentCache.inFlight = null;
  // This instance must not reuse the stored list before the write below lands.
  flaggedContentCache.invalidatedAtMs = Date.now();
  // Other instances see this on their next 2-minute check.
  db.collection(COLLECTIONS.systemState).doc(FLAGGED_CONTENT_SNAPSHOT_DOC_ID)
    .set({ invalidatedAtMs: Date.now() }, { merge: true })
    .catch((err) => console.warn("Flagged content snapshot invalidation failed", err));
}

let authorVoterIdsCache = { ids: null, loadedAt: 0 };

// True when the voter holds the author role (cached 10 minutes). An author's
// latest vote decides whether their dislike hides a piece, so their votes must
// refresh the shared flagged-content list.
async function isAuthorVoter(userId) {
  const key = normalizeKey(userId || "");
  if (!key) return false;
  if (!authorVoterIdsCache.ids || (Date.now() - authorVoterIdsCache.loadedAt) >= AUTHOR_VOTER_IDS_CACHE_TTL_MS) {
    authorVoterIdsCache = { ids: await getAuthorVoteUserIds(), loadedAt: Date.now() };
  }
  return authorVoterIdsCache.ids.has(key);
}

function excludeFlaggedContent(items, flaggedIds) {
  return (items || []).filter((item) => item.catalogRetired !== true && item.syntheticTest !== true && !flaggedIds.has(normalizeKey(item.imageId || item.id || "")));
}

async function canSeeFullPoemsInReview(decoded) {
  if (!decoded?.uid) return false;
  const snap = await db.collection(COLLECTIONS.users).doc(decoded.uid).get();
  const record = snap.data() || {};
  const roles = resolveRoles(record.roles, decoded.email || record.email, {
    automaticTeamAccess: record.automaticTeamAccess !== false,
  });
  return roles.includes("team") || roles.includes("admin");
}

export function authorInviteTestDocId(inviteId) {
  return `mandrill-test-${String(inviteId || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80)}`;
}

function reviewVisibleContent(items, canSeeFullPoems) {
  return canSeeFullPoems
    ? items
    : items.filter((item) => normalizeText(item.imageType).toUpperCase() !== "FP");
}

async function requireDecodedUser(req, res) {
  const decoded = await verifyIdTokenFromHeader(req);
  if (!decoded?.uid || !decoded?.email) {
    res.status(401).json({ error: "auth" });
    return null;
  }
  const userRecord = await ensureUserRecord(decoded);
  return { decoded, userRecord };
}

async function requireRole(req, res, roles) {
  const ctx = await requireDecodedUser(req, res);
  if (!ctx) return null;
  const currentRoles = Array.isArray(ctx.userRecord?.roles) ? ctx.userRecord.roles : [];
  if (!roles.some((role) => currentRoles.includes(role))) {
    res.status(403).json({ error: "forbidden", requiredRoles: roles });
    return null;
  }
  return ctx;
}

async function requirePigReadAccess(req, res) {
  if (hasValidPoetryPleaseApiKey(req)) {
    return {
      machine: true,
      userRecord: {
        roles: ["team"],
        email: "machine:pig",
      },
    };
  }
  return requireRole(req, res, ["team", "admin"]);
}

/** ====== ROOT + HEALTH ====== */
app.get("/", (_req, res) => {
  res.type("text/plain").send("Poetry Please API is alive ✅  Try /imageTypes etc.");
});

/** ====== ROUTE REGISTRATION (supports both with and without /api) ====== */
const getBoth = (p) => [p, `/api${p}`];

app.get(getBoth("/healthz"), (_req, res) => res.json({ ok: true }));

async function handleManuscriptReconciliation(req, res, catalogBase) {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;
  try {
    const payload = await fetchCatalogReconciliation(req.params.reconciliationId, catalogBase);
    res.set("Cache-Control", "private, no-store");
    res.json(payload);
  } catch (err) {
    console.error("manuscript_reconciliation_catalog_failed", err?.message || err);
    res.status(err?.status || 502).json({
      error: "catalog_reconciliation_unavailable",
      message: "The read-only Catalog reconciliation could not be loaded.",
    });
  }
}

app.get(
  getBoth("/admin/manuscriptReconciliations/:reconciliationId"),
  (req, res) => handleManuscriptReconciliation(req, res, CANONICAL_CATALOG_API),
);

const manuscriptReconciliationPreviewApp = express();
manuscriptReconciliationPreviewApp.get("/healthz", async (_req, res) => {
  try {
    const payload = await fetchCatalogReconciliation(2, CATALOG_RECONCILIATION_PREVIEW_API);
    res.set("Cache-Control", "no-store");
    res.json({
      ok: true,
      fixtureMode: payload.fixtureMode,
      liveCatalogIntegration: payload.dataSource?.liveCatalogIntegration === true,
      catalogBase: payload.dataSource?.catalogBase || null,
      revision: process.env.K_REVISION || null,
      reconciliationId: payload.reconciliation?.id || null,
      resolutionRows: Array.isArray(payload.rows) ? payload.rows.length : null,
    });
  } catch (err) {
    console.error("manuscript_reconciliation_preview_health_failed", err?.message || err);
    res.status(503).json({ ok: false, error: "catalog_reconciliation_unavailable" });
  }
});
manuscriptReconciliationPreviewApp.get(
  getBoth("/admin/manuscriptReconciliations/:reconciliationId"),
  (req, res) => handleManuscriptReconciliation(req, res, CATALOG_RECONCILIATION_PREVIEW_API),
);
manuscriptReconciliationPreviewApp.use((_req, res) => {
  res.status(404).json({ error: "not_found" });
});

const manuscriptReconciliationPhase2App = createManuscriptReconciliationPhase2App({
  verifyReviewer: (req, res) => verifyReviewerViaPoetryPleaseApi(req, res),
});

const manuscriptVisualReviewEvidenceStore = Object.freeze({
  async list(reconciliationId) {
    const snapshot = await db.collection("manuscriptVisualReviewEvidence")
      .where("reconciliationId", "==", Number(reconciliationId))
      .limit(250)
      .get();
    return snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() || {}) }));
  },
  async append(record) {
    const ref = await db.collection("manuscriptVisualReviewEvidence").add({
      ...record,
      recordedAt: FieldValue.serverTimestamp(),
    });
    return { id: ref.id };
  },
});

const manuscriptVisualReviewApp = createManuscriptVisualReviewApp({
  verifyReviewer: (req, res) => verifyReviewerViaPoetryPleaseApi(req, res),
  readCatalogCredential: () => CATALOG_RECONCILIATION_API_KEY_SECRET.value(),
  evidenceStore: manuscriptVisualReviewEvidenceStore,
});
app.use(getBoth("/admin/manuscriptVisualReviews"), manuscriptVisualReviewApp);

// imageTypes
app.get(getBoth("/imageTypes"), async (req, res) => {
  const decoded = await verifyIdTokenFromHeader(req);
  const [allContent, flaggedIds, canSeeFullPoems] = await Promise.all([
    getAllContentCached(),
    getFlaggedContentIds(),
    canSeeFullPoemsInReview(decoded),
  ]);
  const all = reviewVisibleContent(excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds)), canSeeFullPoems);
  const imageTypes = [...new Set(all.map((i) => i.imageType).filter(Boolean))].sort();
  res.json(imageTypes);
});

// releaseCatalogs
app.get(getBoth("/releaseCatalogs"), async (_req, res) => {
  const [allContent, flaggedIds] = await Promise.all([
    getAllContentCached(),
    getFlaggedContentIds(),
  ]);
  const all = excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds));
  const cats = uniqueReleaseCatalogs(all);
  res.json(cats);
});

app.get(getBoth("/bookReviewGroups"), (_req, res) => res.json(bookReviewGroups()));

app.get(getBoth("/books"), async (req, res) => {
  const [allContent, flaggedIds] = await Promise.all([
    getAllContentCached(),
    getFlaggedContentIds(),
  ]);
  const all = excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds));
  const catalogKey = normalizeCatalogLookupKey(req.query?.catalog);
  const books = [...new Set(all
    .filter((item) => matchesBookReviewGroup(item, { bookGroup: normalizeText(req.query?.bookGroup), contestYear: normalizeText(req.query?.contestYear) }))
    .filter((item) => !catalogKey || normalizeCatalogLookupKey(item.releaseCatalog) === catalogKey)
    .map((item) => item.book)
    .filter(Boolean))].sort((a, b) => a.localeCompare(b));
  res.json(books);
});

// ratingsSummary
app.get(getBoth("/ratingsSummary"), async (_req, res) => {
  res.json(await getRatingsSummaryCached());
});

app.post(getBoth("/bootstrap"), async (req, res) => {
  const requestStartedAt = Date.now();
  const decoded = await verifyIdTokenFromHeader(req);
  const anonId = normalizeText(req.body?.anonId);
  const userId = decoded?.email || anonId;
  if (!userId) return res.status(400).json({ error: "missing_user_context" });

  const limit = Math.max(10, Math.min(Number(req.body?.limit) || 20, 120));
  const welcome = !decoded?.email && req.body?.welcome === true;
  const includeRatingsSummary = welcome || req.body?.includeRatingsSummary !== false;

  // Measurement only: each step still starts at the same moment and runs in parallel.
  const startedAt = Date.now();
  const timings = { auth: startedAt - requestStartedAt };
  const timed = (name, promise) => promise.finally(() => { timings[name] = Date.now() - startedAt; });
  const tasks = [
    timed("content", getAllContentCached()),
    timed("flagged", getFlaggedContentIds()),
    timed("voted", getUniqueVotedImageIdsByUser(userId)),
    timed("access", canSeeFullPoemsInReview(decoded)),
  ];

  if (includeRatingsSummary) {
    tasks.push(timed("ratings", getRatingsSummaryCached()));
  }

  const [allContent, flaggedIds, votedIds, canSeeFullPoems, ratingsSummary = null] = await Promise.all(tasks);
  const buildStartedAt = Date.now();
  const all = reviewVisibleContent(excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds)), canSeeFullPoems);
  const payload = buildFeedPayload({
    all, votedIds, limit, includeDomainMeta: false, ratingsSummary, welcome,
    includeFullRatingsSummary: req.body?.includeRatingsSummary !== false,
  });
  timings.build = Date.now() - buildStartedAt;
  timings.total = Date.now() - requestStartedAt;
  console.info("bootstrap_timing", { ...timings, welcome, signedIn: !!decoded?.email, votedCount: votedIds.size });
  res.set("Server-Timing", Object.entries(timings).map(([name, ms]) => `${name};dur=${ms}`).join(", "));
  res.json(payload);
});

app.post(getBoth("/fetchFiltered"), async (req, res) => {
  const requestStartedAt = Date.now();
  const decoded = await verifyIdTokenFromHeader(req);
  const anonId = normalizeText(req.body?.anonId);
  const userId = decoded?.email || anonId;
  if (!userId) return res.status(400).json({ error: "missing_user_context" });

  const filters = {
    type: normalizeText(req.body?.type),
    bookGroup: normalizeText(req.body?.bookGroup),
    contestYear: normalizeText(req.body?.contestYear),
    catalog: normalizeText(req.body?.catalog),
    author: normalizeText(req.body?.author),
    book: normalizeText(req.body?.book),
    event: normalizeText(req.body?.event),
    maxCharacters: req.body?.maxCharacters,
    maxLines: req.body?.maxLines,
    includeLengthMetadata: req.body?.includeLengthMetadata,
  };
  const limit = Math.max(10, Math.min(Number(req.body?.limit) || 500, 5000));

  // A public contest collection includes already-reviewed graphics; this is reading,
  // not an unreviewed queue. It still shares flag/broken-media/visibility exclusions.
  const eventReading = req.body?.eventReading === true && req.body?.scroll !== true
    && filters.catalog.toLowerCase() === "contest" && filters.type.toUpperCase() === "QI"
    && !!filters.event && !filters.book && !filters.author;
  const embedBook = req.body?.embedBook === true && !!filters.book;
  const mobileFeed = req.body?.scroll === true && req.body?.feedPolicy === "mobile";
  // Measurement only: each step still starts at the same moment and runs in parallel.
  const startedAt = Date.now();
  const timings = { auth: startedAt - requestStartedAt };
  const timed = (name, promise) => promise.finally(() => { timings[name] = Date.now() - startedAt; });
  const tasks = [
    timed("content", getAllContentCached()),
    timed("flagged", getFlaggedContentIds()),
    timed("voted", getUniqueVotedImageIdsByUser(userId)),
    timed("access", canSeeFullPoemsInReview(decoded)),
  ];
  if (embedBook || mobileFeed) tasks.push(timed("ratings", getRatingsSummaryCached()));

  const [allContent, flaggedIds, ownVotedIds, canSeeFullPoems, ratingsSummary = null] = await Promise.all(tasks);
  const buildStartedAt = Date.now();
  // Staff author preview (Author Toolkit, 9 Dec 2026): show the author's whole queue,
  // not one filtered by the staff member's own earlier votes. canSeeFullPoems is the
  // team/admin check; preview votes are not saved, so nothing drops out as they go.
  const votedIds = isStaffAuthorPreviewRequest(req.body, filters, canSeeFullPoems) ? new Set() : ownVotedIds;

  const all = reviewVisibleContent(excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds)), canSeeFullPoems);
  timings.visible = Date.now() - buildStartedAt;
  const filterStartedAt = Date.now();
  const filteredAll = filterContentByFeedFilters(all, filters);
  const filteredNew = filteredAll.filter((o) => !votedIds.has((o.imageId || "").trim().toLowerCase()));
  timings.filter = Date.now() - filterStartedAt;
  const promoLaneCounts = filters.author ? Object.fromEntries(
    ["PROMO", "QI", "INT", "EXC"].map((type) => {
      const lane = filterContentByFeedFilters(all, { ...filters, type });
      const reviewed = lane.filter((item) => votedIds.has((item.imageId || "").trim().toLowerCase())).length;
      return [type, { reviewed, total: lane.length }];
    })
  ) : null;
  const rankedEmbedPool = embedBook
    ? prioritizeVisualContent(
      filteredNew
        .map((item) => {
          const rating = ratingsSummary?.[normalizeKey(item.imageId)] || ratingsSummary?.[item.imageId] || {};
          return { item, rating };
        })
        .filter(({ rating }) => !rating.authorExcluded)
        .sort((a, b) => (
          (Number(b.rating.score || 0) - Number(a.rating.score || 0))
          || (Number(b.rating.movedMe || 0) - Number(a.rating.movedMe || 0))
          || (Number(b.rating.total || 0) - Number(a.rating.total || 0))
          || normalizeText(a.item.title).localeCompare(normalizeText(b.item.title))
        )),
      new Set(["QI", "INT"]),
      Math.min(limit, 20),
    ).map(({ item }) => item)
    : null;

  const eventReadingPool = eventReading
    ? filteredAll.slice().sort((a, b) => normalizeText(a.imageId).localeCompare(normalizeText(b.imageId)))
    : null;
  const servedIds = mobileFeed && Array.isArray(req.body?.servedIds) ? req.body.servedIds : [];
  const defaultDiscovery = (!filters.type || normalizeKey(filters.type) === "promo")
    && !filters.bookGroup && !filters.contestYear && !filters.book && !filters.author
    && !filters.catalog && !filters.event;
  const pageStartedAt = Date.now();
  // Poet discovery (Sam, 9 Dec 2026): a reader who taps "More from this poet" or
  // "More from this book" in Swipe gets a public lane, not the author-review queue.
  const discoveryLane = mobileFeed && ["poet", "book"].includes(req.body?.lane) && (!!filters.author || !!filters.book);
  // Starter cards (starter-feed.js): a new signed-out visitor's first 10 plain Swipe
  // cards come from a small proven pool; the rest of that visit is proven-first.
  const starterContext = { mobileFeed, defaultDiscovery, discoveryLane, signedIn: !!decoded?.email,
    starterSeen: req.body?.starterSeen === true, look: req.body?.look };
  const starterVisitor = wantsStarter({ ...starterContext, servedCount: 0 });
  const starterPage = wantsStarter({ ...starterContext, servedCount: servedIds.length });
  // Proven-first Swipe (proven-feed.js): plain Swipe only, never a lane or filtered link.
  const provenDefinition = mobileFeed && defaultDiscovery && !discoveryLane
    ? (provenRequest(req.body?.proven) || (starterVisitor && req.body?.proven !== false && req.body?.proven !== "0" ? PROVEN_DEFINITION : null))
    : null;
  const mobileOptions = {
    ratingsSummary, servedIds, authorReview: !!filters.author && !discoveryLane, demoteStaffNegatives: defaultDiscovery || discoveryLane,
    newcomer: !decoded?.email || votedIds.size < 8,
    preferVisual: !decoded?.email, includeMuted: Number(req.body?.sessionVotes || 0) >= 5,
    seed: normalizeText(req.body?.scrollSeed), limit: req.body?.limit || 12,
  };
  const pageLimit = Math.max(1, Math.min(24, Math.floor(Number(req.body?.limit)) || 12));
  let starterItems = [];
  if (starterPage) {
    const served = new Set(servedIds.filter((id) => typeof id === "string").map((id) => normalizeKey(id)));
    const servedPoets = all.filter((item) => served.has(normalizeKey(item.imageId))).map((item) => item.author);
    starterItems = pickStarterCards(filteredNew, { groups: STARTER_POOL, servedIds, servedPoets,
      ratingsSummary: ratingsSummary || {}, limit: pageLimit, seed: userId }).items;
  }
  const afterStarter = starterItems.length ? [...servedIds, ...starterItems.map((item) => item.imageId)] : servedIds;
  const provenPage = provenDefinition && starterItems.length < pageLimit ? paginateProvenFeed(filteredNew, {
    ...mobileOptions, servedIds: afterStarter, limit: pageLimit - starterItems.length,
    ratingsSummary: ratingsSummary || {}, definition: provenDefinition,
    socialKeys: await getSocialProvenKeys(allContent),
  }) : null;
  const regularPage = starterItems.length ? (() => {
    const items = [...starterItems, ...(provenPage?.items || [])];
    return { items, hasMore: true, feedMode: "starter", proven: provenDefinition,
      nextCursor: "mobile:" + normalizeKey(items.at(-1).imageId) };
  })() : provenPage ? provenPage : mobileFeed ? paginateMobileFeed(filteredNew, mobileOptions) : req.body?.scroll === true ? paginateScrollFeed(filteredNew, {
    seed: normalizeText(req.body?.scrollSeed), after: normalizeText(req.body?.cursor), limit: req.body?.limit || 12,
  }) : null;
  // Typewriter mode (after the typewriter intro) leads each page with typewriter quote images.
  let scrollPage = mobileFeed && req.body?.look === "typewriter" && defaultDiscovery
    ? preferTypewriter(regularPage, filteredNew, { typewriterIds: TYPEWRITER_QI_IDS, servedIds, limit: req.body?.limit || 12, seed: normalizeText(req.body?.scrollSeed) || userId })
    : regularPage;
  const withClassics = mobileFeed && defaultDiscovery && scrollPage && req.body?.look !== "typewriter"
    && (CLASSICS_FOR_EVERYONE || req.body?.classics === true);
  if (withClassics) {
    try {
      const classicsState = await getClassicsRestState();
      const mixed = mixClassics(scrollPage, {
        classics: CLASSICS, ratingsSummary: ratingsSummary || {}, restState: classicsState.poems,
        shownCounts: classicsShownCounts(classicsState),
        votedIds, servedIds, limit: req.body?.limit || 12, seed: normalizeText(req.body?.scrollSeed) || userId,
        ...(starterVisitor ? { at: STARTER_CLASSIC_AT } : {}),
      });
      scrollPage = mixed.page;
      saveClassicsRestUpdates(mixed.updates, mixed.shown);
    } catch (err) {
      // Classics are optional; the regular page still goes out.
      console.warn("Classics mix failed", err);
    }
  }
  // Poet discovery: now and then, a piece by a poet this reader loved earlier.
  let woven = [];
  if (scrollPage && mobileFeed && defaultDiscovery && Array.isArray(req.body?.lovedPoets) && req.body.lovedPoets.length) {
    const weave = weaveLovedPoet(scrollPage.items, { pool: filteredNew, lovedPoets: req.body.lovedPoets, servedIds,
      wovenAt: Number(req.body?.wovenAt) || 0, votedIds, ratingsSummary: ratingsSummary || {}, seed: normalizeText(req.body?.scrollSeed) });
    if (weave.woven.length) { scrollPage = { ...scrollPage, items: weave.items }; woven = weave.woven; }
  }
  timings.page = Date.now() - pageStartedAt;
  const fetchFilteredPayload = {
    ...(woven.length ? { woven } : {}),
    allGraphics: scrollPage ? [] : filteredAll.map(mapToCounterArr),
    newGraphics: (scrollPage?.items || eventReadingPool || rankedEmbedPool || sampleItems(filteredNew, limit)).map(mapToArr),
    ...(scrollPage ? { hasMore: scrollPage.hasMore, nextCursor: scrollPage.nextCursor, feedMode: scrollPage.feedMode || "scroll" } : {}),
    ...(eventReading ? { feedMode: "event-reading", collectionSize: eventReadingPool.length } : {}),
    totalImages: all.length,
    votedImagesCount: all.length - all.filter((item) => !votedIds.has((item.imageId || "").trim().toLowerCase())).length,
    remainingImagesCount: filteredNew.length,
    domainTotalImages: filteredAll.length,
    domainVotedImagesCount: Math.max(filteredAll.length - filteredNew.length, 0),
    domainRemainingImagesCount: filteredNew.length,
    ...(promoLaneCounts ? { promoLaneCounts } : {}),
    releaseCatalogs: uniqueReleaseCatalogs(all),
    imageTypes: [...new Set(all.map((o) => o.imageType).filter(Boolean))].sort(),
    ...(embedBook ? { ratingsSummary, feedMode: "embed-book", poolSize: rankedEmbedPool.length } : {}),
  };
  timings.build = Date.now() - buildStartedAt;
  timings.total = Date.now() - requestStartedAt;
  timings.items = filteredNew.length;
  if (mobileFeed) console.info("fetch_filtered_timing", { ...timings, signedIn: !!decoded?.email, votedCount: votedIds.size });
  res.set("Server-Timing", Object.entries(timings).map(([name, ms]) => `${name};dur=${ms}`).join(", "));
  res.json(fetchFilteredPayload);
});

app.get(getBoth("/embedBookLead"), async (req, res) => {
  const book = normalizeText(req.query?.book);
  const catalog = normalizeText(req.query?.catalog);
  const bookGroup = normalizeText(req.query?.bookGroup);
  const contestYear = normalizeText(req.query?.contestYear);
  const type = normalizeText(req.query?.type) || (bookGroup ? "QI" : "");
  const event = normalizeText(req.query?.event);
  const requestedPreferredTypes = new Set(normalizeText(req.query?.prefer).split(",")
    .map((value) => value.trim().toUpperCase())
    .filter((value) => value === "QI" || value === "INT"));
  const preferredTypes = requestedPreferredTypes.size
    ? requestedPreferredTypes
    : new Set(["QI", "INT"]);
  if ((bookGroup && bookGroup !== "chapbook-winners") || (contestYear && (!bookGroup || !/^\d{4}$/.test(contestYear)))) {
    return res.status(400).json({ error: "invalid_embed_book_group" });
  }
  if (!book && !catalog && !type && !bookGroup) {
    return res.status(400).json({ error: "missing_embed_filter" });
  }

  const selectionMonth = /^\d{4}-\d{2}$/.test(normalizeText(req.query?.month))
    ? normalizeText(req.query.month)
    : new Date().toISOString().slice(0, 7);
  const filters = { book, catalog, type, event, bookGroup, contestYear };

  const [allContent, flaggedIds, ratingsSummary] = await Promise.all([
    getAllContentCached(),
    getFlaggedContentIds(),
    getRatingsSummaryCached(),
  ]);
  const eligible = filterContentByFeedFilters(
    excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds)),
    filters,
    { includeEventCatalogs: true },
  ).map((item) => {
    const imageId = normalizeText(item.imageId || item.contentId || item.id);
    const rating = ratingsSummary[imageId] || {};
    return { item, imageId, rating };
  }).filter(({ item, imageId, rating }) => {
    if (!imageId || rating.authorExcluded) return false;
    if (bookGroup && (item.reviewOnly === true || normalizeText(item.imageType).toUpperCase() === "FP")) return false;
    return !!normalizeText(
      item.imageUrl || item.videoUrl || item.youtubeUrl || item.url ||
      item.driveLink || item.thumbnailUrl || item.excerpt || item.fullText || item.text
    );
  }).sort((a, b) => {
    const scoreDiff = (Number(b.rating.score) || 0) - (Number(a.rating.score) || 0);
    if (scoreDiff) return scoreDiff;
    const movedDiff = (Number(b.rating.movedMe) || 0) - (Number(a.rating.movedMe) || 0);
    if (movedDiff) return movedDiff;
    const voteDiff = (Number(b.rating.total) || 0) - (Number(a.rating.total) || 0);
    if (voteDiff) return voteDiff;
    return normalizeText(a.item.title).localeCompare(normalizeText(b.item.title));
  });

  const pool = prioritizeVisualContent(eligible, preferredTypes, 20).map(({ item, imageId, rating }) => ({
    id: imageId,
    contentId: normalizeText(item.contentId || imageId),
    imageType: normalizeText(item.imageType || item.contentType || item.type),
    author: normalizeText(item.author),
    book: normalizeText(item.book),
    releaseCatalog: normalizeText(item.releaseCatalog),
    title: normalizeText(item.title || item.poemTitle),
    excerpt: normalizeText(item.excerpt || item.fullText || item.text || item.ocrText),
    driveLink: normalizeText(item.driveLink),
    videoUrl: normalizeText(item.videoUrl || item.url),
    mediaUrl: normalizeText(
      item.imageUrl || item.videoUrl || item.youtubeUrl || item.url ||
      item.driveLink || item.thumbnailUrl
    ),
    score: Number(rating.score) || 0,
    movedMe: Number(rating.movedMe) || 0,
    totalVotes: Number(rating.total) || 0,
  }));

  // Cache populated selections for the monthly rotation, but keep empty results
  // short-lived so a later content import can populate the same embed URL.
  res.set("Cache-Control", pool.length
    ? "public, max-age=300, s-maxage=2592000, stale-while-revalidate=86400"
    : "public, max-age=15, s-maxage=60");
  res.set("X-Poetry-Please-Embed-Month", selectionMonth);
  return res.json({
    ok: true,
    book,
    catalog,
    type,
    event,
    bookGroup,
    contestYear,
    selectionMonth,
    lead: pool[0] || null,
    pool,
  });
});

// Reading a related poem is separate from rating full poems in the review feed.
// This read-only route retains flag/quarantine exclusions and never writes votes.
// One small doc holds every instructor's next class; read it at most every 10 minutes.
const workshopScheduleCache = { value: null, loadedAt: 0 };
async function getWorkshopScheduleCached() {
  if (workshopScheduleCache.value && Date.now() - workshopScheduleCache.loadedAt < 10 * 60 * 1000) {
    return workshopScheduleCache.value;
  }
  try {
    const snap = await db.collection(COLLECTIONS.systemState).doc(WORKSHOP_SCHEDULE_DOC_ID).get();
    workshopScheduleCache.value = normalizeWorkshopSchedule(snap.data()?.instructors || {});
  } catch (error) {
    console.error("Workshop schedule read failed", error);
    workshopScheduleCache.value ||= {};
  }
  workshopScheduleCache.loadedAt = Date.now();
  return workshopScheduleCache.value;
}

app.get(getBoth("/poemContent"), async (req, res) => {
  const targetId = normalizeText(req.query?.id);
  if (!targetId || targetId.length > 300) return res.status(400).json({ error: "invalid_id" });
  res.set("Cache-Control", "no-store");
  try {
    const [allContent, flaggedIds] = await Promise.all([getAllContentCached(), getFlaggedContentIds()]);
    const all = excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds));
    const target = normalizeKey(targetId);
    const imageMatches = all.filter(item => normalizeKey(item.imageId) === target);
    const matches = imageMatches.length ? imageMatches : all.filter(item => normalizeKey(item.contentId || item.id) === target);
    if (matches.length > 1) return res.status(409).json({ error: "ambiguous_content_id" });
    const item = matches[0];
    if (!item) return res.status(404).json({ error: "not_found" });
    const occurrences = [];
    if (["VV", "YT", "HV", "VIDEO"].includes(normalizeText(item.imageType).toUpperCase())) {
      const ids = [...new Set([item.id, item.contentId, item.imageId].filter(Boolean))];
      const snap = await db.collection(COLLECTIONS.excerptVideoOccurrences)
        .where("canonicalVideoId", "in", ids).get();
      snap.forEach(doc => occurrences.push(doc.data()));
    }
    const ids = relatedExcerptIds(item, all, occurrences);
    for (let start = 0; start < ids.length; start += 10) {
      const snap = await db.collection(COLLECTIONS.excerptVideoOccurrences)
        .where("canonicalExcerptId", "in", ids.slice(start, start + 10)).get();
      snap.forEach(doc => occurrences.push(doc.data()));
    }
    const related = resolvePoemRelations(item, all, occurrences);
    const workshop = isWorkshopClip(item)
      ? publicWorkshopInfo(item, { schedule: await getWorkshopScheduleCached(), today: centralDate() })
      : null;
    res.json({ item: mapToArr(item), fullPoem: related.fullPoem ? mapToArr(related.fullPoem) : null,
      videos: related.videos.map(mapToArr),
      ...(workshop ? { workshop, performances: instructorPerformances(item, all).map(mapToArr) } : {}) });
  } catch (error) {
    console.error("Related poem reading failed", error);
    res.status(503).json({ error: "related_content_unavailable" });
  }
});

export function canonicalReadingMatch(matches = []) {
  if (matches.length <= 1) return matches[0] || null;
  const poems = matches.filter(row => normalizeKey(row.imageType) === "fp");
  if (poems.length !== 1 || !poems[0].poemKey) return null;
  const poem = poems[0];
  // Legacy FP and FPI may share an imageId. Canonical text reading can select
  // the single FP only when all versions prove the same poem; retain the FPI
  // in its collection/feed, and keep genuinely conflicting IDs ambiguous.
  return matches.every(row => ["fp", "fpi"].includes(normalizeKey(row.imageType))
    && row.poemKey === poem.poemKey && normalizeKey(row.author) === normalizeKey(poem.author)
    && normalizeKey(row.book) === normalizeKey(poem.book)) ? poem : null;
}

app.get(getBoth("/contentById"), async (req, res) => {
  const targetId = normalizeText(req.query?.id);
  if (!targetId) return res.status(400).json({ error: "missing_id" });

  const [allContent, flaggedIds] = await Promise.all([
    getAllContentCached(),
    getFlaggedContentIds(),
  ]);
  const all = excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds));
  const normalizedTarget = normalizeKey(targetId);
  const imageMatches = all.filter((entry) => normalizeKey(entry.imageId) === normalizedTarget);
  const contentMatches = imageMatches.length ? [] : all.filter((entry) => {
    const imageKey = normalizeKey(entry.imageId);
    const contentKey = normalizeKey(entry.contentId);
    return contentKey === normalizedTarget && (!imageKey || imageKey === contentKey);
  });
  const matches = imageMatches.length ? imageMatches : contentMatches;
  const item = canonicalReadingMatch(matches);
  if (matches.length > 1 && !item) return res.status(409).json({ error: "ambiguous_content_id" });

  // With a valid Poetry Please API key (Weaver), a hidden duplicate answers
  // with its stored maintenanceDuplicateOf pointer instead of a bare 404, and
  // a visible record adds its visibility markers and video parent. Anonymous
  // requests are unchanged. See maintenance-lookup.js.
  const keyed = hasValidPoetryPleaseApiKey(req) && validLookupId(targetId);
  if (keyed) res.set("Cache-Control", "private, no-store");
  if (!item) {
    if (keyed) {
      const records = await readContentRecords(db, targetId);
      if (records.length > 1) return res.status(409).json({ error: "ambiguous_content_id" });
      const hidden = hiddenDuplicateLookup(targetId, records);
      if (hidden) return res.json(hidden);
    }
    return res.status(404).json({ error: "not_found" });
  }
  const extras = keyed ? survivorExtras(await readContentRecords(db, item.imageId || targetId), item) : {};
  res.json({
    item: mapToArr(item),
    imageId: item.imageId || "",
    contentId: item.contentId || "",
    poemKey: item.poemKey || "",
    poemKeySource: item.poemKeySource || "",
    poemKeyConfidence: item.poemKeyConfidence ?? null,
    ...extras,
  });
});

// Serve author graphics through the existing same-origin API so browsers can save them.
app.get(getBoth("/authorAssetDownload/:imageId"), async (req, res) => {
  const ctx = await requireRole(req, res, ["author", "team", "admin"]);
  if (!ctx) return;

  const targetId = normalizeText(req.params?.imageId);
  if (!targetId || targetId.length > 240) return res.status(400).json({ error: "invalid_image_id" });

  try {
    const [allContent, flaggedIds] = await Promise.all([
      getAllContentCached(),
      getFlaggedContentIds(),
    ]);
    const all = excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds));
    const matches = all.filter((entry) => normalizeKey(entry.imageId) === normalizeKey(targetId));
    if (matches.length > 1) return res.status(409).json({ error: "ambiguous_content_id" });
    const item = matches[0];
    if (!item) return res.status(404).json({ error: "not_found" });

    const kind = normalizeText(item.imageType).toUpperCase();
    const roles = Array.isArray(ctx.userRecord?.roles) ? ctx.userRecord.roles : [];
    const isStaff = roles.includes("team") || roles.includes("admin");
    if (["YT", "VV", "VIDEO", "HV"].includes(kind) ||
        (["EXC", "FP"].includes(kind) && !isStaff)) {
      return res.status(404).json({ error: "not_downloadable" });
    }

    if (!isStaff) {
      const profileId = ctx.userRecord?.authorProfileId;
      const profileSnap = profileId
        ? await db.collection(COLLECTIONS.authorProfiles).doc(profileId).get()
        : null;
      if (!profileSnap?.exists ||
          !pickProfileContent(mapProfileDoc(profileSnap.id, profileSnap.data()), [item], {}).authored.length) {
        return res.status(403).json({ error: "forbidden" });
      }
    }

    const source = normalizeText(item.imageUrl || item.url);
    if (!source) return res.status(404).json({ error: "unsupported_asset" });
    const url = new URL(source);
    const prefix = "/v0/b/poetry-please.firebasestorage.app/o/";
    if (url.protocol !== "https:" || url.hostname !== "firebasestorage.googleapis.com" ||
        !url.pathname.startsWith(prefix)) {
      return res.status(404).json({ error: "unsupported_asset" });
    }
    const objectPath = decodeURIComponent(url.pathname.slice(prefix.length));
    if (!objectPath.startsWith("content-library/graphics/") || objectPath.split("/").includes("..")) {
      return res.status(404).json({ error: "unsupported_asset" });
    }

    const file = storage.bucket().file(objectPath);
    const [metadata] = await file.getMetadata();
    const contentType = String(metadata.contentType || "").toLowerCase();
    const sourceExtension = path.extname(objectPath).slice(1).toLowerCase();
    const imageExtensions = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif"]);
    if (!contentType.startsWith("image/") && !imageExtensions.has(sourceExtension)) {
      return res.status(415).json({ error: "unsupported_media_type" });
    }
    if (Number(metadata.size) > 25 * FILE_SIZE_MB) {
      return res.status(413).json({ error: "asset_too_large" });
    }

    const [bytes] = await file.download();
    const filename = [item.author, item.book, item.title || item.imageId]
      .filter(Boolean).join(" - ").replace(/[^a-z0-9._ -]+/gi, "").trim().slice(0, 120)
      || "poetry-please-image";
    const extension = ({
      "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
      "image/gif": "gif", "image/avif": "avif", "image/svg+xml": "svg",
    })[contentType] || sourceExtension || "img";
    res.set({
      "Content-Type": contentType.startsWith("image/") ? contentType : "application/octet-stream",
      "Content-Disposition": `attachment; filename="${filename}.${extension}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    return res.send(bytes);
  } catch (error) {
    console.error("author_asset_download_failed", error);
    return res.status(error?.code === 404 ? 404 : 500).json({ error: "asset_download_failed" });
  }
});

app.get(getBoth("/scoreboard/textPreview"), async (req, res) => {
  const targetId = normalizeText(req.query?.id);
  if (!targetId) return res.status(400).send("Missing content id.");

  const [allContent, flaggedIds] = await Promise.all([
    getAllContentCached(),
    getFlaggedContentIds(),
  ]);
  const all = excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds));
  const normalizedTarget = normalizeKey(targetId);
  const imageMatches = all.filter((entry) => normalizeKey(entry.imageId) === normalizedTarget);
  const contentMatches = imageMatches.length ? [] : all.filter((entry) => {
    const imageKey = normalizeKey(entry.imageId);
    const contentKey = normalizeKey(entry.contentId);
    return contentKey === normalizedTarget && (!imageKey || imageKey === contentKey);
  });
  const matches = imageMatches.length ? imageMatches : contentMatches;
  if (matches.length > 1) return res.status(409).json({ error: "ambiguous_content_id" });
  const item = matches[0];

  if (!item) return res.status(404).send("Content not found.");
  if (!normalizeText(item.excerpt || item.text)) return res.status(404).send("No text preview is available for this item.");

  res.type("html").send(renderScoreboardTextPreviewPage(item));
});

// scoreboard
// Building the queue scans the catalog metadata and staff vote history.
const STAFF_REVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const STAFF_REVIEW_URL = "https://poetryplease.org/staff-review.html";
const staffReviewLanes = {
  videoExcerpts: "Video excerpts",
  fullPoems: "New full poems",
  frontlist: "Frontlist marketing",
};

function staffReviewSeason(now = new Date()) {
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Chicago",
    year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const [year, month] = day.split("-").map(Number);
  const spring = month >= 2 && month <= 7;
  const seasonYear = month === 1 ? year - 1 : year;
  return { day, catalog: `${spring ? "Spring" : "Fall"} ${seasonYear}`,
    start: Date.parse(`${seasonYear}-${spring ? "02" : "08"}-01T06:00:00Z`) };
}

// includeFormer (Sam, 9 Dec 2026: "Why not use former staff to hide?"): a disabled
// @buttonpoetry.com account still counts, so former staff votes keep hiding weak
// pieces and deciding which excerpts go public. Read queues count current staff only.
// Sam (9 Dec 2026): his personal account's votes count as staff votes there too.
const EXTRA_STAFF_VOTER_EMAILS = new Set(["samvancook@gmail.com"]);
function staffReviewIdentities(users, { includeFormer = false } = {}) {
  const staff = new Map();
  const voteIds = new Set();
  for (const doc of users.docs) {
    const user = doc.data();
    const former = includeFormer && ((user.status === "disabled"
      && normalizeKey(user.email).endsWith("@buttonpoetry.com"))
      || EXTRA_STAFF_VOTER_EMAILS.has(normalizeKey(user.email)));
    if (!former && (user.status === "disabled" || !resolveRoles(user.roles, user.email, {
      automaticTeamAccess: user.automaticTeamAccess !== false,
    }).some(role => role === "team" || role === "admin"))) continue;
    for (const id of uniq([doc.id, user.email, normalizeKey(user.email)])) {
      staff.set(normalizeKey(id), doc.id);
      voteIds.add(id);
    }
  }
  return { staff, voteIds };
}

function latestStaffReviews(votes, staff) {
  const latest = new Map();
  for (const vote of votes) {
    const person = staff.get(normalizeKey(vote.userId));
    const id = normalizeKey(vote.imageId);
    if (!person || !id || vote.supersededAt) continue;
    if (!latest.has(id)) latest.set(id, new Map());
    const byPerson = latest.get(id);
    const time = timestampToMs(vote.timestamp);
    if (!byPerson.has(person) || byPerson.get(person).time < time) {
      byPerson.set(person, { value: normalizeKey(vote.voteType), time });
    }
  }
  return latest;
}

function crossesStaffNegativityThreshold(responses) {
  let dislikes = 0;
  let mehs = 0;
  for (const { value } of responses) {
    if (value === "dislike") dislikes++;
    if (value === "meh") mehs++;
  }
  return dislikes >= 2 || dislikes + mehs >= 3;
}

let staffReviewCache;
// Sam (4 Dec 2026): any vote counts toward a piece's target, 3 for backlist and 5 for 2026 and later, the same
// rule as Assign reads. Two staff dislikes (or three dislikes and mehs) still take a piece out of the lanes.
async function buildStaffReviewQueue(season) {
  const [users, items, flags, excerpts, occurrences, poems, ratingsRaw, assignmentsSnap] = await Promise.all([
    db.collection(COLLECTIONS.users).select("roles", "email", "status", "automaticTeamAccess").get(),
    getAllContentCached(), getFlaggedContentIds(),
    db.collection(COLLECTIONS.excerpts).select("imageId", "imageID", "sourceContentId", "sourceVideoFileId").get(),
    db.collection(COLLECTIONS.excerptVideoOccurrences).select("canonicalExcerptId").get(),
    db.collection(COLLECTIONS.fullPoems).select("imageId", "imageID", "createdAt").get(),
    getRatingsSummaryCached(), db.collection(READ_ASSIGNMENTS).select("email", "itemIds", "target").get(),
  ]);
  const { staff, voteIds } = staffReviewIdentities(users);
  const staffVotes = await getVoteDocsForUserIds(voteIds);
  const latest = latestStaffReviews(staffVotes, staff);
  const ratings = lowerRatings(ratingsRaw);
  const videoExcerpts = new Set(occurrences.docs.map(doc => normalizeKey(doc.get("canonicalExcerptId"))));
  for (const doc of excerpts.docs) {
    if (!doc.get("sourceContentId") || !doc.get("sourceVideoFileId")) continue;
    for (const id of [doc.id, doc.get("imageId"), doc.get("imageID")]) videoExcerpts.add(normalizeKey(id));
  }
  const recentPoems = new Set();
  for (const doc of poems.docs) {
    if (timestampToMs(doc.get("createdAt") || doc.createTime) < season.start) continue;
    for (const id of [doc.id, doc.get("imageId"), doc.get("imageID")]) recentPoems.add(normalizeKey(id));
  }
  const liveItems = excludeBrokenContent(excludeFlaggedContent(items, flags));
  const laneOf = new Map();
  for (const item of liveItems) {
    const id = normalizeKey(item.imageId);
    const contentId = normalizeKey(item.contentId);
    if (!id || laneOf.has(id)) continue;
    const type = normalizeText(item.imageType).toUpperCase();
    const frontlist = matchesCatalogFilterValue(item.releaseCatalog, season.catalog);
    const lane = type === "EXC" && (videoExcerpts.has(id) || videoExcerpts.has(contentId)) ? "videoExcerpts"
      : type === "FP" && (frontlist || recentPoems.has(id) || recentPoems.has(contentId)) ? "fullPoems"
      : frontlist && ["QI", "INT", "FPI", "GP", "EXC", "VV", "YT"].includes(type) ? "frontlist" : "";
    if (lane) laneOf.set(id, { lane, item });
  }
  // Open assigned reads already waiting on each piece (the reader has not voted on it yet).
  const emailOf = new Map(users.docs.map(doc => [doc.id, normalizeKey(doc.get("email"))]));
  const votedByEmail = new Map();
  for (const vote of staffVotes) {
    if (vote.supersededAt) continue;
    const uid = staff.get(normalizeKey(vote.userId));
    const email = uid && emailOf.get(uid);
    if (!email) continue;
    if (!votedByEmail.has(email)) votedByEmail.set(email, new Set());
    votedByEmail.get(email).add(normalizeKey(vote.imageId));
  }
  const targets = readTargets(liveItems);
  const { pendingByItem } = openAssignmentIndex(assignmentsSnap.docs.map(doc => ({ email: normalizeKey(doc.get("email")),
    itemIds: doc.get("itemIds") || [], target: doc.get("target") })), ratings, votedByEmail,
    new Set(liveItems.map(item => normalizeKey(item.imageId))), targets);
  const queues = Object.fromEntries(Object.keys(staffReviewLanes).map(lane => [lane, []]));
  const laneIds = Object.fromEntries(Object.keys(staffReviewLanes).map(lane => [lane, []]));
  for (const [id, { lane, item }] of laneOf) {
    laneIds[lane].push(item.imageId);
    const responses = [...(latest.get(id) || [])].filter(([, vote]) =>
      ["like", "meh", "dislike", "moved me"].includes(vote.value));
    if (crossesStaffNegativityThreshold(responses.map(([, vote]) => vote))) continue;
    const votes = Number(ratings[id]?.total || 0);
    const target = eraTarget(item.releaseCatalog);
    if (votes >= target) continue;
    queues[lane].push({ id: item.imageId, type: normalizeText(item.imageType).toUpperCase(), title: item.title,
      author: item.author, book: item.book, votes, target, needed: target - votes, pending: pendingByItem.get(id) || 0,
      reviewers: responses.map(([person]) => person) });
  }
  for (const rows of Object.values(queues)) rows.sort((a, b) =>
    a.votes - b.votes || String(a.book).localeCompare(String(b.book)) || String(a.title).localeCompare(String(b.title)) || a.id.localeCompare(b.id));
  return { queues, laneIds };
}

function getStaffReviewQueue() {
  const season = staffReviewSeason();
  if (staffReviewCache?.day !== season.day || staffReviewCache.expires < Date.now()) {
    const pending = buildStaffReviewQueue(season);
    staffReviewCache = { day: season.day, expires: Date.now() + STAFF_REVIEW_CACHE_TTL_MS, pending };
    pending.catch(() => { if (staffReviewCache?.pending === pending) staffReviewCache = null; });
  }
  return staffReviewCache.pending.then(result => ({ season, ...result }));
}

app.get(getBoth("/staffReviewQueue"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;
  const { season, queues } = await getStaffReviewQueue();
  res.set("Cache-Control", "private, no-store");
  res.json({ catalog: season.catalog, lanes:
    Object.entries(queues).map(([id, rows]) => {
      const available = rows.filter(row => !row.reviewers.includes(ctx.decoded.uid));
      return { id, title: staffReviewLanes[id], total: rows.length, available: available.length,
        coverage: summarizeLaneCoverage(rows),
        items: available.map(({ reviewers, pending, ...row }) => row) };
    }) });
});


/** ====== ASSIGNED READS (staff) ====== */
// A bucket (catalogs) of items under five votes, split across staff readers.
// Each readAssignments doc is one reader's share from one assign action.
const READ_ASSIGNMENTS = "readAssignments";
const READ_ASSIGNMENT_BATCHES = "readAssignmentBatches";
// Sam asked (Dec 1) for replies to assignment emails to come to Sam.
const READ_ASSIGNMENT_REPLY_TO = AUTHOR_MAIL_IDENTITY.fromEmail;

async function staffAccountsByEmail() {
  return (await readerAccountsByEmail()).staff;
}

// `staff`: active staff, who can be assigned and emailed. `all`: every account, so reads someone finished
// still count as done after their account is made inactive (they would otherwise show as open again).
async function readerAccountsByEmail() {
  const users = await db.collection(COLLECTIONS.users).select("roles", "email", "status", "automaticTeamAccess").get();
  return splitReaderAccounts(users.docs.map(doc => ({ uid: doc.id, ...doc.data() })), user =>
    resolveRoles(user.roles, user.email, { automaticTeamAccess: user.automaticTeamAccess !== false })
      .some(role => role === "team" || role === "admin"));
}

async function votedIdsForReader(account) {
  const sets = await Promise.all(uniq([account.email, account.uid].filter(Boolean)).map(id => getUniqueVotedImageIdsByUser(id)));
  return new Set(sets.flatMap(set => [...set].map(normalizeKey)));
}

// Votes each live item needs to count as covered: 3 backlist, 5 for 2026+.
function readTargets(items) {
  return new Map(items.map(item => [normalizeKey(item.imageId), eraTarget(item.releaseCatalog)]));
}

// A share's own fixed target (1-5) wins over the era target for its items, so reads
// assigned with a fixed target above the era target (e.g. 5 on backlist) stay open until that many votes are in.
function docTarget(doc) {
  const target = Number(typeof doc.get === "function" ? doc.get("target") : doc.target);
  return target > 0 ? target : 0;
}

function shareTargets(base, docs) {
  const own = new Map();
  for (const doc of docs) {
    const target = docTarget(doc);
    if (!target) continue;
    const ids = (typeof doc.get === "function" ? doc.get("itemIds") : doc.itemIds) || [];
    for (const itemId of ids) {
      const id = normalizeKey(itemId);
      own.set(id, Math.max(own.get(id) || 0, target));
    }
  }
  return own.size ? { get: id => own.get(id) ?? base.get(id) } : base;
}

function lowerRatings(ratings) {
  return Object.fromEntries(Object.entries(ratings || {}).map(([id, value]) => [normalizeKey(id), value]));
}

async function readAssignmentLiveItems() {
  const [items, flags] = await Promise.all([getAllContentCached(), getFlaggedContentIds()]);
  // Staff readers can see full poems, so they stay in the bucket.
  return excludeBrokenContent(excludeFlaggedContent(items, flags));
}

async function loadReadAssignments() {
  const snap = await db.collection(READ_ASSIGNMENTS).get();
  return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

// Open reads already waiting, per item and per reader.
function openAssignmentIndex(assignments, ratings, votedByEmail, liveIds, targets) {
  const pendingByItem = new Map();
  const heldByEmail = new Map();
  for (const doc of assignments) {
    const voted = votedByEmail.get(doc.email);
    for (const itemId of doc.itemIds || []) {
      const id = normalizeKey(itemId);
      if (!heldByEmail.has(doc.email)) heldByEmail.set(doc.email, new Set());
      heldByEmail.get(doc.email).add(id);
      const target = docTarget(doc);
      if (readStatus(id, { votedIds: voted || new Set(), ratings, liveIds, targets: target ? { get: () => target } : targets }) !== "open") continue;
      pendingByItem.set(id, (pendingByItem.get(id) || 0) + 1);
    }
  }
  return { pendingByItem, heldByEmail };
}

async function buildReadAssignmentPreview(body) {
  const group = BOOK_GROUPS[normalizeText(body?.bookGroup)] || null;
  const catalogs = group ? [] : uniq((Array.isArray(body?.catalogs) ? body.catalogs : []).map(normalizeText).filter(Boolean));
  const emails = normalizeEmailList(body?.emails).slice(0, READ_ASSIGNMENT_MAX_READERS);
  const cap = Math.max(0, Math.min(Number(body?.cap) || 0, 5000));
  const target = normalizeText(body?.target) === ERA_TARGET || !body?.target ? ERA_TARGET
    : Math.max(1, Math.min(Math.floor(Number(body?.target) || READ_ASSIGNMENT_TARGET), READ_ASSIGNMENT_TARGET));
  if (!group && !catalogs.length) return { error: "pick_a_catalog" };
  const groupIds = group?.lane ? (await getStaffReviewQueue()).laneIds[group.lane] || []
    : group?.excerptWords ? shortExcerptIds(await readAssignmentLiveItems(), group.excerptWords) : group?.itemIds || null;
  const groupNames = group ? (groupIds ? [group.label] : [...group.books]) : catalogs;
  const [items, ratingsRaw, { staff: accounts, all: allAccounts }, assignments] = await Promise.all([
    readAssignmentLiveItems(), getRatingsSummaryCached(), readerAccountsByEmail(), loadReadAssignments(),
  ]);
  const ratings = lowerRatings(ratingsRaw);
  const liveIds = new Set(items.map(item => normalizeKey(item.imageId)));
  const readers = emails.filter(email => accounts.has(email));
  const notStaff = emails.filter(email => !accounts.has(email));
  const holders = uniq([...readers, ...assignments.map(doc => doc.email)]).filter(email => allAccounts.has(email));
  const votedByEmail = new Map(await Promise.all(holders.map(async email => [email, await votedIdsForReader(allAccounts.get(email))])));
  const { pendingByItem, heldByEmail } = openAssignmentIndex(assignments, ratings, votedByEmail, liveIds, readTargets(items));
  const bucket = readBucketItems(items, ratingsRaw, { catalogs, books: group && !groupIds ? groupNames : null,
    itemIds: groupIds, label: group?.label || "", target,
    catalogMatches: matchesCatalogFilterValue, pendingByItem });
  const plan = planReadAssignments(bucket, readers.map(email => ({ email,
    votedIds: votedByEmail.get(email) || new Set(), heldIds: heldByEmail.get(email) || new Set() })), { cap });
  const byCatalog = groupNames.map(catalog => {
    const rows = bucket.filter(row => row.catalog === catalog);
    return { catalog, items: rows.length, readsNeeded: rows.reduce((sum, row) => sum + row.needed, 0),
      alreadyAssigned: rows.reduce((sum, row) => sum + row.pending, 0) };
  });
  return { catalogs: groupNames, label: group ? group.label : catalogs.join(" + "), bookGroup: group ? normalizeText(body?.bookGroup) : "",
    target, cap, notStaff, byCatalog, plan, digest: planDigest(plan),
    readsNeeded: bucket.reduce((sum, row) => sum + row.needed, 0), bucketItems: bucket.length };
}

app.get(getBoth("/readAssignments/options"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const [items, accounts, { laneIds }] = await Promise.all([readAssignmentLiveItems(), staffAccountsByEmail(), getStaffReviewQueue()]);
  const current = staffReviewSeason().catalog;
  res.set("Cache-Control", "private, no-store");
  res.json({ catalogs: uniqueReleaseCatalogs(items), defaultCatalogs: [current, nextCatalog(current)].filter(Boolean),
    bookGroups: Object.entries(BOOK_GROUPS).map(([id, g]) => ({ id, label: g.label, description: g.description,
      books: g.books || [], itemCount: g.lane ? (laneIds[g.lane] || []).length
        : g.excerptWords ? shortExcerptIds(items, g.excerptWords).length : g.itemIds ? g.itemIds.length : 0,
      unit: id === "short-full-poems" ? "poems" : g.excerptWords ? "excerpts" : "pieces" })),
    staff: [...accounts.keys()].sort(), target: READ_ASSIGNMENT_TARGET });
});

app.post(getBoth("/readAssignments/preview"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const preview = await buildReadAssignmentPreview(req.body);
  if (preview.error) return res.status(400).json(preview);
  res.set("Cache-Control", "private, no-store");
  res.json(preview);
});

// Distinct vote targets for these items: the fixed target picked, or each item's era target.
function noticeTargets(itemIds, target, targets) {
  if (Number(target) > 0) return [Number(target)];
  return uniq(itemIds.map(id => targets.get(normalizeKey(id)) || READ_ASSIGNMENT_TARGET));
}

async function sendReadAssignmentNotice(email, { label, addedCount, openCount, targets }) {
  const apiKey = MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value();
  if (!apiKey) return { status: "not_sent", error: "mail_not_configured" };
  try {
    const delivery = await sendAuthorInviteWithMandrill({ apiKey, email,
      fromEmail: CONTEST_MAIL_IDENTITY.fromEmail, fromName: "Poetry Please",
      replyTo: READ_ASSIGNMENT_REPLY_TO, tag: "poetry-please-read-assignment",
      message: buildReadAssignmentMessage({ label, addedCount, openCount, targets }) });
    return { status: delivery.status };
  } catch (error) {
    console.warn("read_assignment_notice_failed", { email, error: error?.message || error });
    return { status: "not_sent", error: "send_failed" };
  }
}

async function openReadsFor(email, accounts) {
  const account = accounts.get(email);
  if (!account) return 0;
  const [docs, voted, ratingsRaw, items] = await Promise.all([
    db.collection(READ_ASSIGNMENTS).where("email", "==", email).get(),
    votedIdsForReader(account), getRatingsSummaryCached(), readAssignmentLiveItems(),
  ]);
  const ratings = lowerRatings(ratingsRaw);
  const liveIds = new Set(items.map(item => normalizeKey(item.imageId)));
  const ids = uniq(docs.docs.flatMap(doc => (doc.get("itemIds") || []).map(normalizeKey)));
  return summarizeReader(ids, { votedIds: voted, ratings, liveIds, targets: shareTargets(readTargets(items), docs.docs) }).open;
}

// Save the shares of a preview to readers' lists and email each reader. `batchId` keeps a
// share from being saved twice (the preview digest, or the plan id for shares that started later).
async function commitReadAssignmentPreview(preview, { createdBy, batchId, extra = {} }) {
  const shares = preview.plan.readers.filter(reader => reader.itemIds.length);
  if (!shares.length) return { error: "nothing_to_assign" };
  const label = preview.label;
  const batchRef = db.collection(READ_ASSIGNMENT_BATCHES).doc(batchId);
  const created = await db.runTransaction(async tx => {
    if ((await tx.get(batchRef)).exists) return false;
    tx.create(batchRef, { catalogs: preview.catalogs, label, cap: preview.cap, target: preview.target, createdBy,
      createdAt: FieldValue.serverTimestamp(), readers: shares.map(r => ({ email: r.email, count: r.itemIds.length })), ...extra });
    for (const reader of shares) {
      tx.create(db.collection(READ_ASSIGNMENTS).doc(), { batchId, email: reader.email,
        itemIds: reader.itemIds, catalogs: preview.catalogs, label, target: preview.target, createdBy,
        createdAt: FieldValue.serverTimestamp(), ...extra });
    }
    return true;
  });
  if (!created) return { error: "already_assigned" };
  const [accounts, liveItems] = await Promise.all([staffAccountsByEmail(), readAssignmentLiveItems()]);
  const targets = readTargets(liveItems);
  const notices = [];
  for (const reader of shares) {
    const openCount = await openReadsFor(reader.email, accounts).catch(() => reader.itemIds.length);
    notices.push({ email: reader.email, assigned: reader.itemIds.length,
      ...(await sendReadAssignmentNotice(reader.email, { label, addedCount: reader.itemIds.length, openCount: Math.max(openCount, reader.itemIds.length),
        targets: noticeTargets(reader.itemIds, preview.target, targets) })) });
  }
  await batchRef.update({ notices, noticesAt: FieldValue.serverTimestamp() }).catch(() => {});
  return { ok: true, label, notices, unplaced: preview.plan.unplaced };
}

// The bucket choices a plan keeps, to build its preview again when it starts.
function readPlanRequest(body) {
  return { bookGroup: normalizeText(body?.bookGroup), catalogs: Array.isArray(body?.catalogs) ? body.catalogs.map(normalizeText).filter(Boolean) : [],
    target: normalizeText(body?.target) || ERA_TARGET, cap: Math.max(0, Math.min(Number(body?.cap) || 0, 5000)) };
}

app.post(getBoth("/readAssignments/commit"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const preview = await buildReadAssignmentPreview(req.body);
  if (preview.error) return res.status(400).json(preview);
  if (normalizeText(req.body?.digest) !== preview.digest) {
    return res.status(409).json({ error: "plan_changed", preview });
  }
  const start = readPlanStart(req.body?.start);
  if (start !== "now") {
    // Save one waiting share per reader; nothing goes on a list or is emailed until it starts.
    const shares = preview.plan.readers.filter(reader => start === "at" || reader.itemIds.length);
    if (!shares.length) return res.status(400).json({ error: "nothing_to_assign", preview });
    let startAtMs = 0;
    if (start === "at") {
      startAtMs = centralStartMs(req.body?.startDate, req.body?.startTime);
      if (!startAtMs || startAtMs <= Date.now()) return res.status(400).json({ error: "pick_a_future_time" });
      if (startAtMs > Date.now() + READ_PLAN_MAX_DAYS_AHEAD * 86400000) return res.status(400).json({ error: "too_far_ahead" });
    }
    const groupId = "plan-" + preview.digest + "-" + Date.now().toString(36);
    const request = readPlanRequest(req.body);
    const batch = db.batch();
    const createdAtMs = Date.now();
    for (const reader of shares) {
      batch.create(db.collection(READ_PLANS).doc(), { tool: READ_PLAN_TOOL, email: reader.email, label: preview.label,
        start, ...(start === "at" ? { startAtMs } : {}), groupId, request,
        // An "at" share is split again at start (with the cap picked); a follow-on keeps its preview size.
        count: start === "afterOpen" ? reader.itemIds.length : request.cap || null,
        status: "waiting", createdBy: ctx.decoded.email, createdAtMs, createdAt: FieldValue.serverTimestamp() });
    }
    await batch.commit();
    return res.json({ ok: true, waiting: shares.length, start, startAtMs, label: preview.label });
  }
  const result = await commitReadAssignmentPreview(preview, { createdBy: ctx.decoded.email, batchId: preview.digest });
  if (result.error === "nothing_to_assign") return res.status(400).json({ error: result.error, preview });
  if (result.error) return res.status(409).json(result);
  res.json(result);
});

// Shares waiting to start, and the ones that started, were cancelled or found nothing lately.
app.get(getBoth("/readAssignments/plans"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const [waiting, recent] = await Promise.all([
    db.collection(READ_PLANS).where("status", "==", "waiting").get(),
    db.collection(READ_PLANS).orderBy("createdAt", "desc").limit(30).get(),
  ]);
  const seen = new Set();
  const plans = [];
  for (const doc of [...waiting.docs, ...recent.docs]) {
    if (seen.has(doc.id)) continue;
    seen.add(doc.id);
    const data = doc.data();
    plans.push({ id: doc.id, email: data.email, label: data.label || "", start: data.start, startAtMs: data.startAtMs || null,
      count: data.count || null, status: data.status, createdBy: data.createdBy || "", createdAtMs: data.createdAtMs || null,
      startedAtMs: data.startedAtMs || null, assigned: data.assigned ?? null, emailStatus: data.emailStatus || "", note: data.note || "" });
  }
  plans.sort((a, b) => (a.status === "waiting") - (b.status === "waiting") || (a.createdAtMs || 0) - (b.createdAtMs || 0)).reverse();
  res.set("Cache-Control", "private, no-store");
  res.json({ plans });
});

app.post(getBoth("/readAssignments/plans/cancel"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const ref = db.collection(READ_PLANS).doc(normalizeText(req.body?.id) || "-");
  const cancelled = await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data().status !== "waiting") return false;
    tx.update(ref, { status: "cancelled", cancelledBy: ctx.decoded.email, cancelledAt: FieldValue.serverTimestamp() });
    return true;
  });
  if (!cancelled) return res.status(409).json({ error: "not_waiting" });
  res.json({ ok: true });
});

// Start waiting shares that are due. Run by readassignmentplansdispatch.
// `checkReaders`: also check readers waiting on their open reads (votes from the votes ledger,
// so this reads only votes changed since its last sync).
async function startDueReadPlans({ checkReaders = false } = {}) {
  const waitingSnap = await db.collection(READ_PLANS).where("status", "==", "waiting").get();
  if (waitingSnap.empty) return { started: 0 };
  const plans = waitingSnap.docs.map(doc => ({ id: doc.id, ref: doc.ref, ...doc.data() }));
  const now = Date.now();
  let openByEmail = null;
  const readers = checkReaders ? followOnReaders(plans) : [];
  if (readers.length) {
    const [accounts, docsByEmail, ratingsRaw, items, votes] = await Promise.all([
      staffAccountsByEmail(),
      Promise.all(readers.map(email => db.collection(READ_ASSIGNMENTS).where("email", "==", email).get())),
      getRatingsSummaryCached(), readAssignmentLiveItems(), getAllVotesForScoreboard("read_assignment_plans"),
    ]);
    const ratings = lowerRatings(ratingsRaw);
    const liveIds = new Set(items.map(item => normalizeKey(item.imageId)));
    const targets = readTargets(items);
    const voted = votedIdsByEmail(votes, new Map(readers.map(email => [email, [email, accounts.get(email)?.uid]])));
    openByEmail = new Map();
    readers.forEach((email, i) => {
      if (!accounts.has(email)) return; // no longer staff: leave it waiting, shown in the list
      const docs = docsByEmail[i].docs;
      const ids = uniq(docs.flatMap(doc => (doc.get("itemIds") || []).map(normalizeKey)));
      openByEmail.set(email, summarizeReader(ids, { votedIds: voted.get(email), ratings, liveIds, targets: shareTargets(targets, docs) }).open);
    });
  }
  let started = 0;
  for (const group of dueReadPlans(plans, { now, openByEmail })) {
    const claimed = [];
    for (const plan of group.plans) {
      const ok = await db.runTransaction(async tx => {
        const snap = await tx.get(plan.ref);
        if (!snap.exists || snap.data().status !== "waiting") return false;
        tx.update(plan.ref, { status: "starting", startedAtMs: Date.now() });
        return true;
      });
      if (ok) claimed.push(plan);
    }
    if (!claimed.length) continue;
    const first = claimed[0];
    const request = first.request || {};
    try {
      const preview = await buildReadAssignmentPreview({ ...request, emails: claimed.map(plan => plan.email),
        cap: group.start === "afterOpen" ? Number(first.count) || 0 : request.cap });
      if (preview.error) throw new Error(preview.error);
      const result = await commitReadAssignmentPreview(preview, { createdBy: first.createdBy || "schedule",
        batchId: group.start === "at" ? first.groupId : first.id, extra: { planGroupId: first.groupId || "", startedBy: group.start } });
      const counts = new Map((result.notices || []).map(n => [n.email, n]));
      for (const plan of claimed) {
        const notice = counts.get(plan.email);
        await plan.ref.update({ status: notice ? "started" : "empty", assigned: notice?.assigned || 0,
          emailStatus: notice ? (notice.status === "not_sent" ? "not sent" : "sent") : "",
          note: notice ? "" : "Nothing left to assign when it started", startedAt: FieldValue.serverTimestamp() });
        if (notice) started++;
      }
    } catch (error) {
      console.error("read_assignment_plan_start_failed", first.id, error);
      for (const plan of claimed) await plan.ref.update({ status: "failed", note: String(error.message || error).slice(0, 200) }).catch(() => {});
    }
  }
  return { started };
}

// Recent assign actions with each reader's email result.
app.get(getBoth("/readAssignments/batches"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const snap = await db.collection(READ_ASSIGNMENT_BATCHES).orderBy("createdAt", "desc").limit(10).get();
  res.set("Cache-Control", "private, no-store");
  res.json({ batches: snap.docs.map(doc => {
    const data = doc.data();
    const notices = new Map((data.notices || []).map(n => [n.email, n]));
    return { id: doc.id, label: data.label || "", createdBy: data.createdBy || "",
      createdAt: timestampToMs(data.createdAt) || null,
      readers: (data.readers || []).map(r => ({ email: r.email, count: r.count,
        emailStatus: notices.get(r.email)?.status || "unknown" })) };
  }) });
});

// Send the notice again only to readers in one batch whose email did not go out.
app.post(getBoth("/readAssignments/resend"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const batchRef = db.collection(READ_ASSIGNMENT_BATCHES).doc(normalizeText(req.body?.batchId) || "-");
  const claimed = await db.runTransaction(async tx => {
    const snap = await tx.get(batchRef);
    if (!snap.exists) return null;
    const data = snap.data();
    const notices = new Map((data.notices || []).map(n => [n.email, n]));
    const due = (data.readers || []).filter(r => !["sent", "queued", "sending"].includes(notices.get(r.email)?.status));
    for (const r of due) notices.set(r.email, { ...(notices.get(r.email) || {}), email: r.email, assigned: r.count, status: "sending" });
    if (due.length) tx.update(batchRef, { notices: [...notices.values()] });
    return { data, due };
  });
  if (!claimed) return res.status(404).json({ error: "not_found" });
  const [accounts, liveItems, shareDocs] = await Promise.all([staffAccountsByEmail(), readAssignmentLiveItems(),
    claimed.due.length ? db.collection(READ_ASSIGNMENTS).where("batchId", "==", batchRef.id).get() : null]);
  const targets = readTargets(liveItems);
  const idsByEmail = new Map((shareDocs?.docs || []).map(doc => [doc.get("email"), doc.get("itemIds") || []]));
  const results = [];
  for (const reader of claimed.due) {
    const openCount = await openReadsFor(reader.email, accounts).catch(() => reader.count);
    results.push({ email: reader.email, assigned: reader.count,
      ...(await sendReadAssignmentNotice(reader.email, { label: claimed.data.label, addedCount: reader.count, openCount: Math.max(openCount, reader.count),
        targets: noticeTargets(idsByEmail.get(reader.email) || [], claimed.data.target, targets) })) });
  }
  if (results.length) {
    await db.runTransaction(async tx => {
      const snap = await tx.get(batchRef);
      const notices = new Map((snap.data().notices || []).map(n => [n.email, n]));
      for (const r of results) notices.set(r.email, { ...notices.get(r.email), ...r, resentAt: Date.now() });
      tx.update(batchRef, { notices: [...notices.values()] });
    });
  }
  res.json({ ok: true, resent: results });
});

// Each staff reader's open reads plus their reader notes (usual vote, too-fast share) over the last week.
// Shared by the Assign reads progress table and the assignment hub (assignments.html).
async function readAssignmentProgress() {
  const [assignments, { staff: accounts, all: allAccounts }, ratingsRaw, items, ledger, allItems] = await Promise.all([
    loadReadAssignments(), readerAccountsByEmail(), getRatingsSummaryCached(), readAssignmentLiveItems(),
    readStoredVotesLedger().catch(err => { console.warn("reader_habits_ledger_read_failed", err?.message || err); return null; }),
    getAllContentCached(),
  ]);
  const ratings = lowerRatings(ratingsRaw);
  const liveIds = new Set(items.map(item => normalizeKey(item.imageId)));
  const targets = readTargets(items);
  // Each staff reader's usual vote and too-fast share over the last week, from the stored votes ledger
  // (a Storage file, no Firestore reads; active votes as of its last sync).
  const readerByVoteId = new Map();
  for (const [email, account] of accounts) for (const id of [email, account.uid]) if (id) readerByVoteId.set(normalizeKey(id), email);
  const habits = ledger ? readerHabits(ledger.votes.values(), { readerOf: id => readerByVoteId.get(normalizeKey(id)) || "",
    itemsById: new Map(allItems.map(item => [normalizeKey(item.imageId), item])) }) : new Map();
  const team = teamAverage(habits);
  const habitFor = email => {
    const h = habits.get(email);
    if (!h || h.votes < MIN_HABIT_VOTES) return { weekVotes: h?.votes || 0 };
    return { weekVotes: h.votes, usualVote: Math.round(h.average * 100) / 100, leaning: leaning(h, team),
      tooFastShare: h.timed ? Math.round(h.tooFast / h.timed * 100) : 0, timedVotes: h.timed };
  };
  const byEmail = new Map();
  for (const doc of assignments) {
    if (!byEmail.has(doc.email)) byEmail.set(doc.email, { ids: new Set(), labels: new Set(), docs: [] });
    byEmail.get(doc.email).docs.push(doc);
    for (const id of doc.itemIds || []) byEmail.get(doc.email).ids.add(normalizeKey(id));
    if (doc.label) byEmail.get(doc.email).labels.add(doc.label);
  }
  const readers = [];
  for (const [email, entry] of byEmail) {
    const account = allAccounts.get(email);
    const votedIds = account ? await votedIdsForReader(account) : new Set();
    const { openIds, ...counts } = summarizeReader([...entry.ids], { votedIds, ratings, liveIds, targets: shareTargets(targets, entry.docs) });
    readers.push({ email, staff: accounts.has(email), labels: [...entry.labels], ...counts, ...habitFor(email) });
  }
  readers.sort((a, b) => b.open - a.open || a.email.localeCompare(b.email));
  const notes = new Map([...habits].map(([email, h]) => [email, habitNote(h, team)]));
  return { readers, notes, teamUsualVote: Math.round(team * 100) / 100, habitsFrom: ledger ? "last 7 days" : "" };
}

app.get(getBoth("/readAssignments/progress"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const { readers, teamUsualVote, habitsFrom } = await readAssignmentProgress();
  res.set("Cache-Control", "private, no-store");
  res.json({ target: READ_ASSIGNMENT_TARGET, readers, teamUsualVote, habitsFrom });
});

// Hand a reader's open reads to someone else (skipping ones they voted on or hold).
app.post(getBoth("/readAssignments/move"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const from = normalizeEmailList(req.body?.from)[0];
  const to = normalizeEmailList(req.body?.to)[0];
  if (!from || !to || from === to) return res.status(400).json({ error: "pick_two_readers" });
  const { staff: accounts, all: allAccounts } = await readerAccountsByEmail();
  if (!accounts.has(to)) return res.status(400).json({ error: "not_staff", email: to });
  const [fromDocs, toDocs, ratingsRaw, items] = await Promise.all([
    db.collection(READ_ASSIGNMENTS).where("email", "==", from).get(),
    db.collection(READ_ASSIGNMENTS).where("email", "==", to).get(),
    getRatingsSummaryCached(), readAssignmentLiveItems(),
  ]);
  const ratings = lowerRatings(ratingsRaw);
  const liveIds = new Set(items.map(item => normalizeKey(item.imageId)));
  const targets = readTargets(items);
  const fromVoted = allAccounts.has(from) ? await votedIdsForReader(allAccounts.get(from)) : new Set();
  const toVoted = await votedIdsForReader(accounts.get(to));
  const toHeld = new Set(toDocs.docs.flatMap(doc => (doc.get("itemIds") || []).map(normalizeKey)));
  const moved = [];
  const kept = [];
  for (const doc of fromDocs.docs) {
    for (const itemId of doc.get("itemIds") || []) {
      const id = normalizeKey(itemId);
      if (readStatus(id, { votedIds: fromVoted, ratings, liveIds, targets: shareTargets(targets, [doc]) }) !== "open") continue;
      if (toVoted.has(id) || toHeld.has(id) || moved.some(m => m.id === id)) { kept.push(itemId); continue; }
      moved.push({ id, itemId, doc: doc.ref });
    }
  }
  if (!moved.length) return res.json({ ok: true, moved: 0, kept: kept.length });
  const label = uniq(fromDocs.docs.map(doc => doc.get("label")).filter(Boolean)).join(", ");
  const batch = db.batch();
  for (const ref of uniq(moved.map(m => m.doc.path))) {
    const itemIds = moved.filter(m => m.doc.path === ref).map(m => m.itemId);
    batch.update(db.doc(ref), { itemIds: FieldValue.arrayRemove(...itemIds),
      movedOut: FieldValue.arrayUnion(...itemIds), updatedAt: FieldValue.serverTimestamp() });
  }
  const movedTargets = uniq(moved.map(m => docTarget(fromDocs.docs.find(doc => doc.ref.path === m.doc.path))));
  batch.create(db.collection(READ_ASSIGNMENTS).doc(), { batchId: "moved", email: to, itemIds: moved.map(m => m.itemId),
    ...(movedTargets.length === 1 && movedTargets[0] ? { target: movedTargets[0] } : {}), movedFrom: from, label, createdBy: ctx.decoded.email, createdAt: FieldValue.serverTimestamp() });
  await batch.commit();
  const openCount = await openReadsFor(to, accounts).catch(() => moved.length);
  const notice = await sendReadAssignmentNotice(to, { label, addedCount: moved.length, openCount: Math.max(openCount, moved.length),
    targets: noticeTargets(moved.map(m => m.itemId), uniq(fromDocs.docs.map(doc => doc.get("target"))).length === 1 ? fromDocs.docs[0].get("target") : 0, targets) });
  res.json({ ok: true, moved: moved.length, kept: kept.length, notice });
});

// Take a reader's open reads off their lists (Sam, Dec 26 2026). Finished reads and votes stay, nobody else is given
// the reads, and no email is sent. Without `confirm` this only counts. `confirm` must be the number just shown, so a
// changed count is never removed. The removed ids stay on each list as `removedReads`, which `undo` puts back.
app.post(getBoth("/readAssignments/remove"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const email = normalizeEmailList(req.body?.email)[0];
  if (!email) return res.status(400).json({ error: "pick_a_reader" });
  const stamp = { removedReadsBy: ctx.decoded.email, updatedAt: FieldValue.serverTimestamp() };
  if (req.body?.undo === true) {
    const snap = await db.collection(READ_ASSIGNMENTS).where("email", "==", email).get();
    const lists = snap.docs.filter(doc => (doc.get("removedReads") || []).length);
    const batch = db.batch();
    for (const doc of lists) batch.update(doc.ref, { ...stamp, itemIds: FieldValue.arrayUnion(...doc.get("removedReads")), removedReads: FieldValue.delete() });
    if (lists.length) await batch.commit();
    return res.json({ ok: true, restored: lists.reduce((sum, doc) => sum + doc.get("removedReads").length, 0) });
  }
  const [assignments, { all: allAccounts }, ratingsRaw, items] = await Promise.all([
    loadReadAssignments(), readerAccountsByEmail(), getRatingsSummaryCached(), readAssignmentLiveItems(),
  ]);
  const docs = assignments.filter(doc => doc.email === email);
  if (!docs.length) return res.status(404).json({ error: "no_reads" });
  // Without an account their votes can't be read, so finished reads would look open.
  if (!allAccounts.has(email)) return res.status(409).json({ error: "account_not_found" });
  const ratings = lowerRatings(ratingsRaw);
  const liveIds = new Set(items.map(item => normalizeKey(item.imageId)));
  const base = readTargets(items);
  const targets = shareTargets(base, docs);
  const others = assignments.filter(doc => doc.email !== email);
  const holders = uniq([email, ...others.map(doc => doc.email)]).filter(holder => allAccounts.has(holder));
  const votedByEmail = new Map(await Promise.all(holders.map(async holder => [holder, await votedIdsForReader(allAccounts.get(holder))])));
  const { pendingByItem } = openAssignmentIndex(others, ratings, votedByEmail, liveIds, base);
  const ids = uniq(docs.flatMap(doc => (doc.itemIds || []).map(normalizeKey)));
  const { openIds, ...counts } = summarizeReader(ids, { votedIds: votedByEmail.get(email), ratings, liveIds, targets });
  const { lists, ...plan } = planReadRemoval(docs, openIds, { votesOf: id => Number(ratings[id]?.total || 0),
    targetOf: id => targets.get(id) ?? READ_ASSIGNMENT_TARGET, pendingOf: id => pendingByItem.get(id) || 0 });
  res.set("Cache-Control", "private, no-store");
  if (req.body?.confirm === undefined) return res.json({ preview: true, email, done: counts.done, ...plan });
  if (Number(req.body.confirm) !== plan.removed) return res.status(409).json({ error: "count_changed", ...plan });
  const batch = db.batch();
  for (const list of lists) batch.update(db.collection(READ_ASSIGNMENTS).doc(list.id), { ...stamp,
    itemIds: FieldValue.arrayRemove(...list.itemIds), removedReads: FieldValue.arrayUnion(...list.itemIds) });
  if (lists.length) await batch.commit();
  res.json({ ok: true, email, ...plan });
});

// The signed-in reader's open assigned reads, with what the reader needs to show them.
app.get(getBoth("/readAssignments/mine"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;
  const email = normalizeKey(ctx.decoded.email);
  const [docs, ratingsRaw, items] = await Promise.all([
    db.collection(READ_ASSIGNMENTS).where("email", "==", email).get(),
    getRatingsSummaryCached(), readAssignmentLiveItems(),
  ]);
  const ratings = lowerRatings(ratingsRaw);
  const byId = new Map(items.map(item => [normalizeKey(item.imageId), item]));
  const liveIds = new Set(byId.keys());
  const votedIds = await votedIdsForReader({ email, uid: ctx.decoded.uid });
  const ids = uniq(docs.docs.flatMap(doc => (doc.get("itemIds") || []).map(normalizeKey)));
  const { openIds, ...counts } = summarizeReader(ids, { votedIds, ratings, liveIds, targets: shareTargets(readTargets(items), docs.docs) });
  res.set("Cache-Control", "private, no-store");
  res.json({ email, target: READ_ASSIGNMENT_TARGET, ...counts,
    labels: uniq(docs.docs.map(doc => doc.get("label")).filter(Boolean)),
    items: openIds.map(id => {
      const [author, title, book, imageId, mediaUrl, bookLink, releaseCatalog, type, excerpt, youtubeId] = mapToArr(byId.get(id));
      const item = byId.get(id);
      return { id: imageId, author, title, book, mediaUrl, releaseCatalog, type, excerpt, youtubeId,
        previewUrl: item.displayPreviewUrl || "", cards: (Array.isArray(item.assetSet) ? item.assetSet : []).map(card => card?.assetPreviewUrl || card?.assetUrl).filter(Boolean),
        votes: Number(ratings[id]?.total || 0) };
    }) });
});
// One front door for assignments (assignments.html): PP reads + contest reads per person, and who has what open.
async function ppReadsFor(email, uid) {
  const [docs, ratingsRaw, items] = await Promise.all([
    db.collection(READ_ASSIGNMENTS).where("email", "==", email).get(),
    getRatingsSummaryCached(), readAssignmentLiveItems(),
  ]);
  if (docs.empty) return null;
  const liveIds = new Set(items.map(item => normalizeKey(item.imageId)));
  const votedIds = await votedIdsForReader({ email, uid });
  const ids = uniq(docs.docs.flatMap(doc => (doc.get("itemIds") || []).map(normalizeKey)));
  const { openIds, ...counts } = summarizeReader(ids, { votedIds, ratings: lowerRatings(ratingsRaw), liveIds,
    targets: shareTargets(readTargets(items), docs.docs) });
  return { ...counts, labels: uniq(docs.docs.map(doc => doc.get("label")).filter(Boolean)) };
}
const { assignmentOverview } = registerAssignmentHubRoutes(app, { db, getBoth, requireRole, ppReadsFor, ppProgress: readAssignmentProgress });

app.get(getBoth("/scoreboard"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;
  const result = await getScoreboardPayloadFromSnapshot();
  if (normalizeText(req.query?.paged) === "1") {
    const pageSize = Math.max(1, Math.min(Number(req.query?.pageSize) || 25, 100));
    const page = Math.max(1, Number(req.query?.page) || 1);
    const rows = sortScoreboardRows(
      applyScoreboardQuery(result.payload, req.query),
      normalizeText(req.query?.sortKey || "bookTitle"),
      Number(req.query?.sortDir || 1)
    );
    const start = (page - 1) * pageSize;
    return res.json({
      ok: true,
      aggregated: rows.slice(start, start + pageSize),
      totalRows: rows.length,
      page,
      pageSize,
      filterOptions: buildScoreboardFilterOptions(result.payload),
      snapshotMeta: {
        source: result.source,
        builtAtMs: result.builtAtMs,
        ttlMs: SCOREBOARD_SNAPSHOT_TTL_MS,
      },
    });
  }
  res.json({
    ...result.payload,
    snapshotMeta: {
      source: result.source,
      builtAtMs: result.builtAtMs,
      ttlMs: SCOREBOARD_SNAPSHOT_TTL_MS,
    },
  });
});

// Explorer's "Top YouTube videos" panel. Team-only and read-only; it uses the
// shared content cache, so it adds no Firestore reads beyond the cache check.
app.get(getBoth("/explorer/youtubeVideos"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;
  try {
    const [allContent, flaggedIds] = await Promise.all([getAllContentCached(), getFlaggedContentIds()]);
    const videos = buildExplorerYoutubeVideos(allContent, {
      flaggedIds: new Set([...flaggedIds].map((id) => normalizeKey(id))),
      resolveBook: (item) => resolveScoreboardBookTitle(item) || item.book,
    });
    res.json({ videos, totalCount: videos.length });
  } catch (err) {
    console.error("explorer_youtube_videos_failed", err);
    res.status(500).json({ error: "explorer_youtube_videos_failed" });
  }
});

// ---- Explorer: top and viral social posts from the Social Warehouse.
// Read-only: one BigQuery query a day, run in the warehouse project as this
// app's runtime account, stored as a snapshot file that Explorer reads.
const SOCIAL_WAREHOUSE_JOB_PROJECT = "button-social-warehouse";
const socialTopPostsCache = { payload: null, loadedAt: 0 };

// Proven-first Swipe: poem keys whose social posts did at least typical, from the
// same daily snapshot Explorer reads. Built once per snapshot load; a stale copy
// keeps serving while the next one loads in the background.
const socialProvenCache = { keys: null, payload: null, content: null, loading: null };
async function loadSocialTopPostsPayload() {
  if (!socialTopPostsCache.payload || Date.now() - socialTopPostsCache.loadedAt > 10 * 60 * 1000) {
    const [buffer] = await storage.bucket().file(SOCIAL_TOP_POSTS_PATH).download();
    socialTopPostsCache.payload = JSON.parse(buffer.toString("utf8"));
    socialTopPostsCache.loadedAt = Date.now();
  }
  return socialTopPostsCache.payload;
}
async function getSocialProvenKeys(content) {
  const build = async () => {
    const payload = await loadSocialTopPostsPayload();
    if (socialProvenCache.payload !== payload || socialProvenCache.content !== content) {
      socialProvenCache.keys = socialProvenPoemKeys(payload?.posts || [], content || []);
      socialProvenCache.payload = payload;
      socialProvenCache.content = content;
    }
    return socialProvenCache.keys;
  };
  const fresh = socialTopPostsCache.payload && Date.now() - socialTopPostsCache.loadedAt <= 10 * 60 * 1000;
  if (socialProvenCache.keys && fresh && socialProvenCache.content === content) return socialProvenCache.keys;
  socialProvenCache.loading ||= build().finally(() => { socialProvenCache.loading = null; });
  if (socialProvenCache.keys) {
    socialProvenCache.loading.catch((err) => console.warn("social_proven_refresh_failed", err?.message || err));
    return socialProvenCache.keys;
  }
  try {
    return await socialProvenCache.loading;
  } catch (err) {
    console.warn("social_proven_load_failed", err?.message || err);
    return new Set();
  }
}

async function runWarehouseQuery(sql) {
  const client = await runtimeCloudAuth.getClient();
  const base = `https://bigquery.googleapis.com/bigquery/v2/projects/${SOCIAL_WAREHOUSE_JOB_PROJECT}`;
  const first = await client.request({
    url: `${base}/queries`, method: "POST",
    data: { query: sql, useLegacySql: false, location: "US", timeoutMs: 120000, maxResults: 20000 },
  });
  let page = first.data || {};
  const jobId = page.jobReference?.jobId;
  let waited = 0;
  while (!page.jobComplete && jobId && waited < 300000) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    waited += 3000;
    page = (await client.request({ url: `${base}/queries/${jobId}?location=US&maxResults=20000&timeoutMs=10000` })).data || {};
  }
  if (!page.jobComplete) throw new Error("warehouse_query_timeout");
  const schema = page.schema;
  const rows = [...(page.rows || [])];
  let pageToken = page.pageToken;
  while (pageToken) {
    const next = (await client.request({
      url: `${base}/queries/${jobId}?location=US&maxResults=20000&pageToken=${encodeURIComponent(pageToken)}`,
    })).data || {};
    rows.push(...(next.rows || []));
    pageToken = next.pageToken;
  }
  return rowsFromBigQuery(schema, rows);
}

function warehouseErrorMessage(err) {
  const apiMessage = err?.response?.data?.error?.message;
  return normalizeText(apiMessage || err?.message || "warehouse_query_failed").slice(0, 500);
}

async function refreshSocialTopPosts(trigger = "manual") {
  const file = storage.bucket().file(SOCIAL_TOP_POSTS_PATH);
  const startedAt = Date.now();
  try {
    const [rows, allContent] = await Promise.all([runWarehouseQuery(buildSocialTopPostsSql()), getAllContentCached()]);
    const youtubeBooks = new Map();
    for (const item of allContent) {
      if (normalizeKey(item.imageType) !== "yt" || item.syntheticTest === true) continue;
      const youtubeId = normalizeText(item.youtubeId);
      if (!youtubeId) continue;
      youtubeBooks.set(youtubeId, { book: resolveScoreboardBookTitle(item) || item.book || "", title: item.title || "", author: item.author || "" });
    }
    const snapshot = buildSocialTopPostsSnapshot(rows, { youtubeBooks });
    await file.save(JSON.stringify({ ...snapshot, trigger }), { contentType: "application/json", resumable: false });
    socialTopPostsCache.payload = null;
    console.log(JSON.stringify({ event: "social_top_posts_refreshed", trigger, rows: rows.length, kept: snapshot.posts.length, ms: Date.now() - startedAt }));
    return { status: "ok", rows: rows.length, kept: snapshot.posts.length };
  } catch (err) {
    const message = warehouseErrorMessage(err);
    console.error(JSON.stringify({ event: "social_top_posts_refresh_failed", trigger, message }));
    // Keep the last good posts; record why the newest refresh failed.
    let previous = {};
    try {
      const [buffer] = await file.download();
      previous = JSON.parse(buffer.toString("utf8"));
    } catch (_) { /* no earlier snapshot */ }
    await file.save(JSON.stringify({ ...previous, status: previous.posts ? "stale" : "waiting_for_access",
      lastError: message, lastErrorAt: new Date().toISOString(), trigger }), { contentType: "application/json", resumable: false });
    socialTopPostsCache.payload = null;
    return { status: "error", message };
  }
}

app.get(getBoth("/explorer/socialTopPosts"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;
  try {
    res.json(await loadSocialTopPostsPayload());
  } catch (err) {
    if (err?.code === 404) return res.json({ status: "not_built", posts: [] });
    console.error("social_top_posts_read_failed", err);
    res.status(500).json({ error: "social_top_posts_read_failed" });
  }
});

// ---- Nightly read-only export of content metadata to the Social Warehouse (pp_export.content).
// About 30k document reads a night; no poem text, votes or user data. The runtime account needs
// BigQuery Data Editor on pp_export and Job User in the warehouse project (it already has Job User).
async function runPpExport({ dryRun = true } = {}) {
  const exportedAt = new Date().toISOString();
  const rows = [];
  for (const name of PP_EXPORT_COLLECTIONS) {
    const snap = await db.collection(COLLECTIONS[name] || name).select(...PP_EXPORT_SELECT).get();
    for (const doc of snap.docs) rows.push(exportRow(name, doc.id, doc.data(), exportedAt));
  }
  const counts = countRows(rows);
  const inventory = inventoryRows(rows);
  console.log(JSON.stringify({ event: "pp_export_read", rows: rows.length }));
  if (dryRun) return { ok: true, dryRun, rows: rows.length, counts, inventory };
  const client = await runtimeCloudAuth.getClient();
  const tokenResult = await client.getAccessToken();
  const token = typeof tokenResult === "string" ? tokenResult : tokenResult?.token;
  // Resumable upload: the file is ~20 MB, over the multipart limit.
  const start = await fetch(`https://bigquery.googleapis.com/upload/bigquery/v2/projects/${PP_EXPORT_PROJECT}/jobs?uploadType=resumable`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(loadJobConfig()), signal: AbortSignal.timeout(60000) });
  const uploadUrl = start.headers.get("location");
  if (!start.ok || !uploadUrl) {
    const err = await start.json().catch(() => ({}));
    throw new Error(`pp_export_start_${start.status}:${err?.error?.message || ""}`.slice(0, 300));
  }
  const res = await fetch(uploadUrl, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" },
    body: toNdjson(rows), signal: AbortSignal.timeout(180000) });
  const job = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`pp_export_load_${res.status}:${job?.error?.message || ""}`.slice(0, 300));
  const jobId = job?.jobReference?.jobId;
  let state = job?.status?.state || "";
  let error = job?.status?.errorResult?.message || "";
  for (let i = 0; i < 30 && jobId && state !== "DONE"; i += 1) {
    await new Promise((r) => setTimeout(r, 4000));
    const poll = await fetch(`https://bigquery.googleapis.com/bigquery/v2/projects/${PP_EXPORT_PROJECT}/jobs/${jobId}?location=${encodeURIComponent(job?.jobReference?.location || "US")}`,
      { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()).catch(() => ({}));
    state = poll?.status?.state || state;
    error = poll?.status?.errorResult?.message || error;
  }
  const out = { ok: state === "DONE" && !error, dryRun, rows: rows.length, counts, inventory, jobState: state, error: error.slice(0, 300) };
  console.log(JSON.stringify({ event: "pp_export_load", ok: out.ok, rows: out.rows, jobState: state, error: out.error }));
  return out;
}

app.post(getBoth("/internal/ppExport"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  try {
    res.json(await runPpExport({ dryRun: req.body?.dryRun !== false }));
  } catch (err) {
    res.status(502).json({ error: String(err.message || "pp_export_failed").slice(0, 300) });
  }
});

app.post(getBoth("/admin/explorer/refreshSocialTopPosts"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  res.json(await refreshSocialTopPosts("admin_" + (ctx.decoded?.email || "unknown")));
});

// Every full poem, read once per content change instead of on every Explorer
// load. Content edits bump the content generation (invalidateContentCache), the
// same signal the scoreboard's content copy uses (#484); when that copy is
// already loaded and current, its full poems are used and nothing is read.
const explorerFullPoemsLoad = createSharedLoad({ maxAgeMs: SCOREBOARD_CONTENT_MAX_AGE_MS });

async function getFullPoemsCached() {
  const generation = Number((await readContentCacheMetadata()).generation || 0);
  if (isScoreboardContentUsable(scoreboardContentCache, generation)) {
    explorerFullPoemsLoad.clear();
    return scoreboardContentCache.fullPoems;
  }
  return explorerFullPoemsLoad.get(String(generation), async () => {
    // Same shape as the scoreboard content copy (plain JSON values).
    const items = JSON.parse(JSON.stringify(await getAllFrom(COLLECTIONS.fullPoems)));
    console.info("explorer_full_poems_read", { generation, documentCount: items.length });
    return items;
  });
}

// Explorer gives up after 45 seconds but the server keeps working; a reload
// with the same filters joins that work instead of starting a second copy.
const shareFullPoemsRequest = createInFlightShare();

app.get(getBoth("/scoreboard/fullPoems"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;
  const query = req.query || {};
  const shareKey = JSON.stringify(["book", "catalog", "charMin", "charMax", "lineMin", "lineMax", "includeLengthMetadata"]
    .map((name) => normalizeText(query[name])));
  res.json(await shareFullPoemsRequest(shareKey, () => buildScoreboardFullPoemsPayload(query)));
});

async function buildScoreboardFullPoemsPayload(query = {}) {
  const requestedBook = normalizeText(query.book);
  const requestedCatalog = normalizeText(query.catalog);
  const charMin = parseOptionalCount(query.charMin);
  const charMax = parseOptionalCount(query.charMax);
  const lineMin = parseOptionalCount(query.lineMin);
  const lineMax = parseOptionalCount(query.lineMax);
  const includeMetadata = parseBoolean(query.includeLengthMetadata);

  const [result, fullPoemItems, allContent, flagSnap] = await Promise.all([
    getScoreboardPayloadFromSnapshot(),
    getFullPoemsCached(),
    getAllContentCached(),
    db.collection(COLLECTIONS.contentFlags).where("status", "==", "pending").limit(1000).get(),
  ]);
  const rows = result.payload?.aggregated || [];
  const poemKey = (row = {}) => [
    sanitizeDocIdSegment(row.bookShortener || "") || `${normalizeKey(row.author)}|${normalizeCatalogLookupKey(row.bookTitle || row.book)}`,
    normalizeKey(row.poemTitle || row.title),
  ].join("|");
  const requestedBookKey = normalizeCatalogLookupKey(requestedBook);
  const requestedCatalogKey = normalizeCatalogLookupKey(requestedCatalog);
  const scoredByImageId = new Map(rows.map((row) => [normalizeKey(row.imageId), row]));
  const flagsByImageId = new Map();
  flagSnap.docs.forEach((doc) => {
    const flag = { id: doc.id, ...(doc.data() || {}) };
    const key = normalizeKey(flag.imageId);
    if (!key) return;
    flagsByImageId.set(key, [...(flagsByImageId.get(key) || []), flag]);
  });
  const contentMetadataKey = (item = {}) => [
    normalizeKey(item.imageType || item.type),
    normalizeCatalogLookupKey(item.author),
    normalizeCatalogLookupKey(resolveScoreboardBookTitle(item) || item.bookTitle || item.book),
    normalizeCatalogLookupKey(item.title || item.poemTitle),
  ].join("|");
  const buildContentIndexes = (items = []) => {
    const byIdentifier = new Map();
    const ambiguousIdentifiers = new Set();
    const byAssetLink = new Map();
    const byMetadata = new Map();
    const registerIdentifier = (key, item) => {
      if (!key || ambiguousIdentifiers.has(key)) return;
      if (!byIdentifier.has(key)) {
        byIdentifier.set(key, item);
        return;
      }
      if (byIdentifier.get(key) !== item) {
        byIdentifier.delete(key);
        ambiguousIdentifiers.add(key);
      }
    };
    items.forEach((item) => {
      const imageKey = normalizeKey(item.imageId);
      const contentKey = normalizeKey(item.contentId);
      registerIdentifier(imageKey, item);
      // imageId is authoritative. Conflicting contentId values are stale aliases.
      if (contentKey && (!imageKey || contentKey === imageKey)) {
        registerIdentifier(contentKey, item);
      }
      const documentKey = normalizeKey(item.id);
      if (
        documentKey &&
        (!imageKey || documentKey === imageKey) &&
        (!contentKey || documentKey === contentKey) &&
        !ambiguousIdentifiers.has(documentKey)
      ) {
        registerIdentifier(documentKey, item);
      }
      [item.imageUrl, item.driveLink, item.cloudLink, item.videoUrl, item.youtubeUrl].forEach((link) => {
        const key = normalizeKey(link);
        if (key && !byAssetLink.has(key)) byAssetLink.set(key, item);
      });
      const metadataKey = contentMetadataKey(item);
      if (metadataKey.replace(/\|/g, "")) {
        byMetadata.set(metadataKey, [...(byMetadata.get(metadataKey) || []), item]);
      }
    });
    return { byIdentifier, ambiguousIdentifiers, byAssetLink, byMetadata };
  };
  const flaggedContentIds = new Set(flagsByImageId.keys());
  const visibleContent = excludeBrokenContent(excludeFlaggedContent(allContent, flaggedContentIds));
  const allIndexes = buildContentIndexes(allContent);
  const visibleIndexes = buildContentIndexes(visibleContent);
  const findIndexedContent = (indexes, item, key, assetLink) => {
    const metadataMatches = indexes.byMetadata.get(contentMetadataKey(item)) || [];
    return indexes.byIdentifier.get(key)
      || indexes.byAssetLink.get(assetLink)
      || (metadataMatches.length === 1 ? metadataMatches[0] : null);
  };
  const connectedItemStatus = (item = {}) => {
    const requestedId = normalizeText(item.imageId || item.contentId || "");
    const key = normalizeKey(requestedId);
    const assetLink = normalizeKey(item.cloudLink || item.driveLink || item.fileLink || "");
    if (visibleIndexes.ambiguousIdentifiers.has(key) || allIndexes.ambiguousIdentifiers.has(key)) {
      return { visibilityStatus: "missing", canonicalImageId: "", flags: [] };
    }
    const visibleMatch = findIndexedContent(visibleIndexes, item, key, assetLink);
    const storedMatch = visibleMatch || findIndexedContent(allIndexes, item, key, assetLink);
    const canonicalImageId = normalizeText(storedMatch?.imageId || storedMatch?.contentId || storedMatch?.id || "");
    const canonicalKey = normalizeKey(canonicalImageId);
    const flags = flagsByImageId.get(key)
      || flagsByImageId.get(canonicalKey)
      || [];
    if (visibleMatch) {
      if (canonicalImageId && canonicalKey !== key) {
        return { visibilityStatus: "renamed", canonicalImageId, flags: [] };
      }
      return { visibilityStatus: "active", canonicalImageId: canonicalImageId || requestedId, flags: [] };
    }
    if (flags.length) {
      return { visibilityStatus: "flagged", canonicalImageId: canonicalImageId || requestedId, flags };
    }
    if (storedMatch && (BROKEN_QI_IDS.has(key) || BROKEN_QI_IDS.has(canonicalKey)) && storedMatch.quarantineReleased !== true) {
      return { visibilityStatus: "quarantined", canonicalImageId: canonicalImageId || requestedId, flags: [] };
    }
    if (storedMatch) {
      return { visibilityStatus: "unavailable", canonicalImageId: "", flags: [] };
    }
    return { visibilityStatus: "missing", canonicalImageId: "", flags: [] };
  };
  const connectedByPoem = new Map();
  rows.forEach((row) => {
    if (!["exc", "qi", "int", "vv", "yt"].includes(normalizeKey(row.type))) return;
    const key = poemKey(row);
    connectedByPoem.set(key, [...(connectedByPoem.get(key) || []), row]);
  });
  const bookCatalogRecordByTitle = new Map(
    BOOK_CATALOG_LOOKUP_ROWS
      .filter((record) => normalizeText(record?.entityType || "book") === "book")
      .map((record) => [normalizeCatalogLookupKey(record.title), record])
  );

  const fullPoems = fullPoemItems
    .filter((item) => !requestedBookKey || normalizeCatalogLookupKey(resolveScoreboardBookTitle(item)) === requestedBookKey)
    .filter((item) => !requestedCatalogKey || normalizeCatalogLookupKey(item.releaseCatalog) === requestedCatalogKey)
    .filter((item) => {
      const characterCount = countPoemCharacters(item, includeMetadata);
      const lineCount = countPoemLines(item, includeMetadata);
      if (charMin !== null && characterCount < charMin) return false;
      if (charMax !== null && characterCount > charMax) return false;
      if (lineMin !== null && lineCount < lineMin) return false;
      if (lineMax !== null && lineCount > lineMax) return false;
      return true;
    })
    .map((item) => {
      const row = scoredByImageId.get(normalizeKey(item.imageId)) || {
        imageId: item.imageId || "",
        author: item.author || "",
        poemTitle: item.title || "",
        bookTitle: resolveScoreboardBookTitle(item) || requestedBook,
        type: "FP",
      };
      const flags = flagsByImageId.get(normalizeKey(item.imageId)) || [];
      const connected = (connectedByPoem.get(poemKey(row)) || [])
        .map((connectedItem) => ({ ...connectedItem, ...connectedItemStatus(connectedItem) }));
      const activeConnected = connected.filter((item) =>
        ["active", "renamed"].includes(item.visibilityStatus)
      );
      const connectedWithVotes = activeConnected.filter((item) => Number(item.totalVotes || 0) > 0);
      const derivativeVoteScores = activeConnected
        .filter((item) => Number(item.totalVotes || 0) >= 2)
        .map((item) => Math.max(0, Number(item.score || 0)))
        .sort((a, b) => b - a)
        .slice(0, 3);
      const derivativeVoteSourceScore = derivativeVoteScores.reduce((sum, score) => sum + score, 0);
      const derivativeVoteBonus = Math.min(6, Math.round(derivativeVoteSourceScore * 0.25));
      const originalConnectedContentBonus = Number(row.fpDerivativePoints || 0);
      const connectedContentBonus = Math.min(10, activeConnected.length);
      const directScore = Number(row.score || 0) - originalConnectedContentBonus;
      const totalScore = directScore + connectedContentBonus + derivativeVoteBonus;
      const connectedTypeCounts = connected.reduce((counts, connectedItem) => {
        const type = normalizeText(connectedItem.type).toUpperCase();
        if (type) counts[type] = (counts[type] || 0) + 1;
        return counts;
      }, {});
      const signalCount = Number(row.totalVotes || 0) + connectedContentBonus;
      const signalLevel = signalCount === 0 ? "none" : signalCount <= 3 ? "low" : signalCount <= 9 ? "moderate" : "strong";
      const authorAdjustment = (Number(row.authorLikes || 0) * 9)
        + (Number(row.authorMovedMe || 0) * 23)
        - (Number(row.authorDislikes || 0) * 99);
      const bookTitle = row.bookTitle || requestedBook;
      const bookCatalogRecord = bookCatalogRecordByTitle.get(normalizeCatalogLookupKey(bookTitle)) || {};
      return {
        imageId: row.imageId || "",
        author: row.author || "",
        title: row.poemTitle || "",
        book: bookTitle,
        bookLink: normalizeText(bookCatalogRecord.bookLink || item.bookLink || row.bookLink),
        bookShortener: normalizeText(bookCatalogRecord.bookShortener || item.bookShortener || row.bookShortener),
        catalog: item.releaseCatalog || row.releaseCatalog || bookCatalogRecord.releaseCatalog || "",
        charCount: countPoemCharacters(item, includeMetadata),
        lineCount: countPoemLines(item, includeMetadata),
        lengthIncludesMetadata: includeMetadata,
        flagged: flags.length > 0,
        flags: flags.map((flag) => ({
          id: flag.id,
          note: flag.note || "",
          qualityLane: flag.qualityLane || "",
          flaggedByEmail: flag.flaggedByEmail || "",
          createdAt: flag.createdAt || null,
        })),
        totalScore,
        directScore,
        connectedContentBonus,
        derivativeVoteBonus,
        derivativeVoteSourceScore,
        connectedTypeCounts,
        connectedVotedCount: connectedWithVotes.length,
        connectedVoteScore: connectedWithVotes.reduce((sum, item) => sum + Number(item.score || 0), 0),
        textFingerprint: normalizeTextBody(item.excerpt || item.fullText || item.text || "")
          ? createHash("sha256")
            .update(normalizeTextBody(item.excerpt || item.fullText || item.text || "").toLowerCase())
            .digest("hex")
          : "",
        signalCount,
        signalLevel,
        likes: Number(row.likes || 0),
        movedMe: Number(row.movedMe || 0),
        dislikes: Number(row.dislikes || 0),
        meh: Number(row.meh || 0),
        totalVotes: Number(row.totalVotes || 0),
        scoreBreakdown: {
          likePoints: Number(row.likes || 0),
          movedMePoints: Number(row.movedMe || 0) * 2,
          dislikePoints: -Number(row.dislikes || 0),
          authorAdjustment,
          connectedContentBonus,
          derivativeVoteBonus,
          derivativeVoteSourceScore,
          totalScore,
        },
        connectedItems: connected
          .map((item) => ({
            imageId: item.imageId || "",
            canonicalImageId: item.canonicalImageId || "",
            visibilityStatus: item.visibilityStatus || "missing",
            flags: (item.flags || []).map((flag) => ({
              note: flag.note || "",
              qualityLane: flag.qualityLane || "",
            })),
            type: normalizeText(item.type).toUpperCase(),
            title: item.poemTitle || "",
            score: Number(item.score || 0),
            totalVotes: Number(item.totalVotes || 0),
            fpBonusContribution: 1,
          }))
          .sort((a, b) => (b.totalVotes - a.totalVotes) || (b.score - a.score) || a.type.localeCompare(b.type)),
      };
    })
    .sort((a, b) => (
      (Number(a.flagged) - Number(b.flagged))
      ||
      (b.totalScore - a.totalScore)
      || (b.connectedVotedCount - a.connectedVotedCount)
      || (b.movedMe - a.movedMe)
      || (b.totalVotes - a.totalVotes)
      || a.title.localeCompare(b.title)
    ))
    .reduce((ranked, row) => {
      const activeRank = row.flagged ? null : ranked.activeRank + 1;
      const bookKey = normalizeCatalogLookupKey(row.book);
      const bookRank = row.flagged ? null : (ranked.bookRanks.get(bookKey) || 0) + 1;
      ranked.rows.push({ rank: activeRank, bookRank, ...row });
      ranked.activeRank = activeRank || ranked.activeRank;
      if (bookRank) ranked.bookRanks.set(bookKey, bookRank);
      return ranked;
    }, { activeRank: 0, bookRanks: new Map(), rows: [] }).rows;

  const summaryMap = fullPoems.reduce((summaries, row) => {
    const key = normalizeCatalogLookupKey(row.book);
    const summary = summaries.get(key) || {
      book: row.book,
      catalog: row.catalog,
      poemCount: 0,
      reviewedPoemCount: 0,
      noSignalCount: 0,
      lowSignalCount: 0,
      flaggedCount: 0,
      totalScore: 0,
      totalDirectScore: 0,
      totalDerivativeBonus: 0,
      totalAssetBonus: 0,
      totalDerivativeVoteBonus: 0,
      totalSignals: 0,
      eligiblePoems: [],
      topPoem: "",
      topPoemScore: null,
    };
    summary.poemCount += 1;
    summary.flaggedCount += row.flagged ? 1 : 0;
    const reviewed = !row.flagged && Number(row.totalVotes || 0) >= 1;
    const eligible = !row.flagged && Number(row.totalVotes || 0) >= 3;
    if (reviewed) {
      summary.reviewedPoemCount += 1;
      summary.noSignalCount += row.signalLevel === "none" ? 1 : 0;
      summary.lowSignalCount += row.signalLevel === "low" ? 1 : 0;
    }
    if (eligible) {
      const directScore = Number(row.directScore || 0);
      const assetBonus = Number(row.connectedContentBonus || 0);
      const derivativeVoteBonus = Number(row.derivativeVoteBonus || 0);
      const totalScore = Number(row.totalScore || 0);
      summary.totalScore += totalScore;
      summary.totalDirectScore += directScore;
      summary.totalAssetBonus += assetBonus;
      summary.totalDerivativeVoteBonus += derivativeVoteBonus;
      summary.totalDerivativeBonus += assetBonus + derivativeVoteBonus;
      summary.totalSignals += Number(row.signalCount || 0);
      summary.eligiblePoems.push({ totalScore, directScore, assetBonus, derivativeVoteBonus });
    }
    if (eligible && (summary.topPoemScore === null || Number(row.totalScore || 0) > summary.topPoemScore)) {
      summary.topPoem = row.title;
      summary.topPoemScore = Number(row.totalScore || 0);
    }
    summaries.set(key, summary);
    return summaries;
  }, new Map());

  BOOK_CATALOG_LOOKUP_ROWS
    .filter((record) => normalizeText(record?.entityType || "book") === "book")
    .filter((record) => normalizeCatalogLookupKey(record?.title) !== "flee")
    .filter((record) => !requestedCatalog || normalizeCatalogLookupKey(record?.releaseCatalog) === normalizeCatalogLookupKey(requestedCatalog))
    .filter((record) => !requestedBook || normalizeCatalogLookupKey(record?.title) === normalizeCatalogLookupKey(requestedBook))
    .forEach((record) => {
      const key = normalizeCatalogLookupKey(record.title);
      if (summaryMap.has(key)) return;
      summaryMap.set(key, {
        book: record.title,
        catalog: record.releaseCatalog,
        poemCount: 0,
        reviewedPoemCount: 0,
        noSignalCount: 0,
        lowSignalCount: 0,
        flaggedCount: 0,
        totalScore: 0,
        totalDirectScore: 0,
        totalDerivativeBonus: 0,
        totalAssetBonus: 0,
        totalDerivativeVoteBonus: 0,
        totalSignals: 0,
        eligiblePoems: [],
        topPoem: "",
        topPoemScore: null,
      });
    });

  const importedBookSummaries = Array.from(summaryMap.values());

  const bookSummaries = (await mapWithConcurrency(importedBookSummaries, 6, async (summary) => {
    const bookCatalogRecord = bookCatalogRecordByTitle.get(normalizeCatalogLookupKey(summary.book)) || {};
    const topTenPoems = (summary.eligiblePoems || []).slice().sort((a, b) => b.totalScore - a.totalScore).slice(0, 10);
    const topTenScore = topTenPoems.reduce((sum, poem) => sum + poem.totalScore, 0);
    const topTenDirectScore = topTenPoems.reduce((sum, poem) => sum + poem.directScore, 0);
    const topTenAssetBonus = topTenPoems.reduce((sum, poem) => sum + poem.assetBonus, 0);
    const topTenDerivativeVoteBonus = topTenPoems.reduce((sum, poem) => sum + poem.derivativeVoteBonus, 0);
    const topTenAverage = topTenPoems.length ? Number((topTenScore / topTenPoems.length).toFixed(1)) : 0;
    const topTenDirectAverage = topTenPoems.length ? Number((topTenDirectScore / topTenPoems.length).toFixed(1)) : 0;
    const canonicalPoems = await getCanonicalPoems(summary.book);
    const catalogPoemCount = canonicalPoems === null ? null : canonicalPoems.length;
    const importedFpCount = summary.poemCount;
    const importedRows = fullPoems.filter((row) => normalizeCatalogLookupKey(row.book) === normalizeCatalogLookupKey(summary.book));
    const canonicalTitleCounts = new Map();
    (canonicalPoems || []).forEach((poem) => {
      const title = normalizeCatalogLookupKey(summary.book) === "roads"
        && normalizeText(poem.title) === "The Feeling of Being at Home1"
          ? "The Feeling of Being at Home"
          : poem.title;
      const key = normalizeCatalogLookupKey(title);
      if (key) canonicalTitleCounts.set(key, (canonicalTitleCounts.get(key) || 0) + 1);
    });
    const importedByTitle = new Map();
    importedRows.forEach((row) => {
      const key = normalizeCatalogLookupKey(row.title);
      importedByTitle.set(key, [...(importedByTitle.get(key) || []), row]);
    });
    let matchedFpCount = 0;
    const extraFpItems = [];
    importedByTitle.forEach((titleRows, titleKey) => {
      const expectedCount = canonicalTitleCounts.get(titleKey) || 0;
      matchedFpCount += Math.min(expectedCount, titleRows.length);
      const textCounts = new Map();
      titleRows.forEach((row) => {
        if (row.textFingerprint) textCounts.set(row.textFingerprint, (textCounts.get(row.textFingerprint) || 0) + 1);
      });
      titleRows.slice(expectedCount).forEach((row) => {
        extraFpItems.push({
          imageId: row.imageId,
          title: row.title,
          author: row.author,
          reason: expectedCount === 0
            ? "Title not found in canonical catalog"
            : (textCounts.get(row.textFingerprint) || 0) > 1
              ? "Likely exact duplicate"
              : "Repeated title with distinct text",
        });
      });
    });
    return {
      ...summary,
      bookLink: normalizeText(summary.bookLink || bookCatalogRecord.bookLink),
      bookShortener: normalizeText(summary.bookShortener || bookCatalogRecord.bookShortener),
      catalog: normalizeText(summary.catalog || bookCatalogRecord.releaseCatalog),
      catalogPoemCount,
      catalogSourceUnavailable: catalogPoemCount === null
        && normalizeCatalogLookupKey(summary.book) !== "short form 2026",
      importedFpCount,
      matchedFpCount: catalogPoemCount === null ? null : matchedFpCount,
      missingFpCount: catalogPoemCount === null ? null : Math.max(catalogPoemCount - matchedFpCount, 0),
      excessFpCount: catalogPoemCount === null ? 0 : extraFpItems.length,
      extraFpItems,
      importedPercent: catalogPoemCount
        ? Math.min(100, Math.round((matchedFpCount / catalogPoemCount) * 100))
        : null,
      reviewedPercent: importedFpCount ? Math.round((summary.reviewedPoemCount / importedFpCount) * 100) : 0,
      eligiblePoemCount: (summary.eligiblePoems || []).length,
      provisional: (summary.eligiblePoems || []).length < 5,
      topTenScore,
      topTenAverage,
      topTenDirectScore,
      topTenDirectAverage,
      topTenAssetBonus,
      topTenDerivativeVoteBonus,
      averageScore: (summary.eligiblePoems || []).length
        ? Number((summary.totalScore / summary.eligiblePoems.length).toFixed(1))
        : 0,
    };
  }))
    .sort((a, b) => (
      (b.topTenScore - a.topTenScore)
      || (b.topTenDirectAverage - a.topTenDirectAverage)
      || (b.eligiblePoemCount - a.eligiblePoemCount)
      || a.book.localeCompare(b.book)
    ));

  return {
    ok: true,
    book: requestedBook,
    catalog: requestedCatalog,
    count: fullPoems.length,
    rows: fullPoems,
    bookSummaries,
    scoring: {
      totalScore: "FP score plus one point per active connected content item (capped at 10), plus 25% of the combined positive score of the top three active connected items with at least two votes (rounded, capped at 6).",
      bookRanking: "Books rank by the sum of their top 10 unflagged poems with at least three direct FP votes, then top-10 direct-score average, eligible poem count, and title. Books with fewer than five eligible poems are provisional.",
      connectedVoteScore: "Connected-content vote scores contribute through the capped top-three derivative vote bonus; complete diagnostics remain available in How scored.",
    },
    snapshotMeta: {
      source: result.source,
      builtAtMs: result.builtAtMs,
      ttlMs: SCOREBOARD_SNAPSHOT_TTL_MS,
    },
  };
}

app.get(getBoth("/scoreboard/progress"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;
  const result = await getScoreboardPayloadFromSnapshot();
  const payload = result.payload || {};
  const compactRow = (row = {}) => ({
    imageId: row.imageId || "",
    user: row.user || "",
    bookTitle: row.bookTitle || "",
    releaseCatalog: row.releaseCatalog || "",
    type: row.type || "",
    charCount: Number(row.charCount || 0),
    totalVotes: Number(row.totalVotes || 0),
  });
  res.json({
    ok: true,
    aggregated: (payload.aggregated || []).map(compactRow),
    rawVotes: (payload.rawVotes || []).map(compactRow),
    allGraphics: (payload.allGraphics || []).map((row) => ({
      ...compactRow(row),
      missingCatalog: !!row.missingCatalog,
      missingBucketUrl: !!row.missingBucketUrl,
      flagged: !!row.flagged,
    })),
    snapshotMeta: {
      source: result.source,
      builtAtMs: result.builtAtMs,
      ttlMs: SCOREBOARD_SNAPSHOT_TTL_MS,
    },
  });
});

app.get(getBoth("/scoreboard/bootstrap"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;
  const payload = await getScoreboardBootstrapPayload();
  res.json(payload);
});

app.get(getBoth("/admin/teamProgress"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  let result = await getScoreboardPayloadFromSnapshot();
  const needsTimestampedVotes = (result.payload?.rawVotes || []).some((row) => row && row.time === undefined);
  if (needsTimestampedVotes) {
    result = await getScoreboardPayloadFromSnapshot({ forceRefresh: true });
  }
  res.json({
    ...buildAdminTeamProgressPayload(result.payload, req.query || {}),
    snapshotMeta: {
      source: result.source,
      builtAtMs: result.builtAtMs,
      ttlMs: SCOREBOARD_SNAPSHOT_TTL_MS,
    },
  });
});

const pigQiStatusHandler = createQiStatusHandler({
  readGeneration: async () => Number((await readContentCacheMetadata()).generation || 0),
  readSnapshot: () => getAllContentCached({ allowStale: false }),
  readFlaggedIds: getFlaggedContentIds,
  readGraphics: async (ids) => {
    const docs = await db.getAll(...ids.map(id => db.collection(COLLECTIONS.graphics).doc(id)), {
      fieldMask: ['imageId', 'imageID', 'imageType', 'author', 'book', 'title', 'poem', 'sourceText', 'excerpt',
        'sourceRecordId', 'sourceCompletionId', 'sourceSystem', 'approved', 'approvedAt', 'graphicsQcDecision',
        'imageUrl', 'cloudLink', 'driveLink', 'assetSet', 'mediaStatus', 'status', 'catalogRetired', 'syntheticTest',
        'reviewOnly', 'flagged', 'quarantined', 'quarantineReleased', 'hidden', 'deleted', 'maintenanceDuplicateOf'],
    });
    return docs.filter(doc => doc.exists).map(doc => {
      const row = canonicalizeContentRecord(doc.data());
      return { ...row, id: doc.id, quarantined: row.quarantined === true
        || (BROKEN_QI_IDS.has(normalizeKey(row.imageId || doc.id)) && row.quarantineReleased !== true) };
    });
  },
});
app.post(getBoth("/pig/qi-status"), async (req, res) => {
  if (!await requirePigReadAccess(req, res)) return;
  return pigQiStatusHandler(req, res);
});

app.get(getBoth("/pig/ranked-texts"), async (req, res) => {
  const ctx = await requirePigReadAccess(req, res);
  if (!ctx) return;
  const limit = Math.max(1, Math.min(Number(req.query?.limit) || 100, 500));
  const readThreshold = (value) => {
    const raw = normalizeText(value);
    const numeric = Number(raw);
    return raw && Number.isFinite(numeric) ? Math.max(0, numeric) : 1;
  };
  const types = normalizeText(req.query?.types || "EXC,FP")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const chapbookWinners = req.query?.chapbookWinners === "1";
  const withoutGraphics = req.query?.withoutGraphics === "1";
  const unratedOnly = chapbookWinners && req.query?.unrated === "1";
  const minScore = unratedOnly ? 0 : readThreshold(req.query?.minScore);
  const minVotes = unratedOnly ? 0 : readThreshold(req.query?.minVotes);
  const timings = {};
  const startedAt = Date.now();
  const payload = await buildRankedTextsPayload({
    limit, minScore, minVotes, types: unratedOnly ? ["EXC"] : types,
    chapbookWinners, withoutGraphics, unratedOnly,
  }, timings);
  timings.total = Date.now() - startedAt;
  res.set("Server-Timing", Object.entries(timings).map(([name, ms]) => `${name};dur=${ms}`).join(", "));
  res.json(payload);
});

let servingTrialProfiles = null;
app.get(getBoth("/admin/servingTrials"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;
  const type = normalizeText(req.query?.type).toUpperCase();
  if (!["YT", "QI"].includes(type)) return res.status(400).json({ error: "invalid_trial_type" });
  const includeReviewed = req.query?.includeReviewed === "1";
  const [allContent, flaggedIds, votedIds, ratingsSummary] = await Promise.all([
    getAllContentCached(),
    getFlaggedContentIds(),
    includeReviewed ? new Set() : getUniqueVotedImageIdsByUser(ctx.decoded.email),
    getRatingsSummaryCached(),
  ]);
  const eligible = excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds))
    .filter((item) => !item.reviewOnly && !votedIds.has(normalizeKey(item.imageId)));
  const { compareSocialServing } = await import("./serving-trials.js");
  // Read the compact local profile only for this staff comparison.
  if (!servingTrialProfiles) {
    servingTrialProfiles = JSON.parse(readFileSync(new URL("./serving-trial-profiles.json", import.meta.url), "utf8"));
  }
  const result = compareSocialServing(eligible, {
    profiles: servingTrialProfiles, ratingsSummary, type,
    newcomer: req.query?.model !== "community",
    seed: "social-trial-v1",
  });
  res.set("Cache-Control", "private, no-store");
  res.json({ ...result, includeReviewed, scope: "covered-candidates-first-page" });
});

app.post(getBoth("/admin/scoreboard/refresh"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const result = await getScoreboardPayloadFromSnapshot({ forceRefresh: true });
  res.json({
    ok: true,
    source: result.source,
    builtAtMs: result.builtAtMs,
    aggregatedCount: Array.isArray(result.payload?.aggregated) ? result.payload.aggregated.length : 0,
    rawVotesCount: Array.isArray(result.payload?.rawVotes) ? result.payload.rawVotes.length : 0,
  });
});

app.post(getBoth("/scoreboard/exportSheet"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;

  const isUserView = !!req.body?.isUserView;
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (!rows.length) return res.status(400).json({ error: "no_rows" });
  const requestedIds = new Set(rows.map((row) => normalizeKey(row?.imageId)).filter(Boolean));
  const freshContent = requestedIds.size ? await getAllContentCached({ forceRefresh: true }) : [];
  const freshMetaById = new Map();
  freshContent.forEach((item) => {
    const keys = uniq([item.imageId, item.contentId].map(normalizeKey).filter(Boolean));
    if (!keys.some((key) => requestedIds.has(key))) return;
    const freshMeta = {
      fileLink: normalizeText(item.imageUrl || item.url || item.videoUrl || item.bookLink || ""),
      cloudLink: normalizeText(item.imageUrl || item.url || item.videoUrl || ""),
      driveLink: normalizeText(item.driveLink || ""),
      sourceFolderLink: normalizeText(item.sourceFolderLink || readMiscValue(item.misc, "sourceFolderLink")),
      sourceFileName: normalizeText(item.sourceFileName || readMiscValue(item.misc, "sourceFileName")),
      assetSet: Array.isArray(item.assetSet) ? item.assetSet : null,
    };
    keys.forEach((key) => freshMetaById.set(key, freshMeta));
  });

  // Fresh stored metadata wins over the scoreboard row, and card sets carry
  // their ordered hosted cards (scoreboard-export.js).
  const enrichedRows = rows.map((row) => enrichExportRow(row, freshMetaById.get(normalizeKey(row?.imageId)) || null));
  if (req.body?.enrichOnly) {
    return res.json({ ok: true, rows: enrichedRows });
  }

  const headers = isUserView
    ? ["imageId", "author", "poemTitle", "bookTitle", "type", "charCount", "fileLink", "cloudLink", "driveLink", ...CARD_EXPORT_HEADERS, "sourceFolderLink", "sourceFileName", "excerpt", "vote"]
    : ["imageId", "author", "poemTitle", "bookTitle", "type", "charCount", "fileLink", "cloudLink", "driveLink", ...CARD_EXPORT_HEADERS, "sourceFolderLink", "sourceFileName", "excerpt", "likes", "dislikes", "meh", "movedMe", "totalVotes", "fpDerivativePoints", "score"];

  const normalizedRows = enrichedRows.map((row) =>
    headers.map((key) => {
      const rawValue = key === "fileLink" ? (row?.cloudLink || row?.fileLink || row?.driveLink) : row?.[key];
      return typeof rawValue === "string" ? rawValue : rawValue == null ? "" : String(rawValue);
    })
  );

  const titleDate = new Date().toISOString().slice(0, 10);
  const title = `Poetry Please Scoreboard ${titleDate}`;
  try {
    const sheet = await createGoogleSheet({
      title,
      headers,
      rows: normalizedRows,
      shareWithEmail: normalizeText(ctx.decoded.email).toLowerCase(),
    });
    res.json({ ok: true, ...sheet });
  } catch (err) {
    console.error("Scoreboard exportSheet failed", err);
    res.status(err.status || 500).json({ error: "sheet_export_failed", message: err.message });
  }
});

// fetchData (auth)
app.post(getBoth("/fetchData"), async (req, res) => {
  const decoded = await verifyIdTokenFromHeader(req);
  if (!decoded?.email) return res.status(401).json({ error: "auth" });
  const includeDomainMeta = req.body?.includeDomainMeta !== false;
  const maxLimit = includeDomainMeta ? 5000 : 120;
  const limit = Math.max(10, Math.min(Number(req.body?.limit) || 20, maxLimit));

  const [allContent, flaggedIds, votedIds, canSeeFullPoems] = await Promise.all([
    getAllContentCached(),
    getFlaggedContentIds(),
    getUniqueVotedImageIdsByUser(decoded.email),
    canSeeFullPoemsInReview(decoded),
  ]);
  const all = reviewVisibleContent(excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds)), canSeeFullPoems);
  res.json(buildFeedPayload({ all, votedIds, limit, includeDomainMeta }));
});

// fetchDataAnon
app.post(getBoth("/fetchDataAnon"), async (req, res) => {
  const anonId = (req.body?.anonId || "").trim();
  if (!anonId) return res.status(400).json({ error: "missing anonId" });
  const includeDomainMeta = req.body?.includeDomainMeta !== false;
  const maxLimit = includeDomainMeta ? 5000 : 120;
  const limit = Math.max(10, Math.min(Number(req.body?.limit) || 20, maxLimit));

  const [allContent, flaggedIds, votedIds] = await Promise.all([
    getAllContentCached(),
    getFlaggedContentIds(),
    getUniqueVotedImageIdsByUser(anonId),
  ]);
  const all = reviewVisibleContent(excludeBrokenContent(excludeFlaggedContent(allContent, flaggedIds)), false);
  res.json(buildFeedPayload({ all, votedIds, limit, includeDomainMeta }));
});

// nextAnonymousId
app.post(getBoth("/nextAnonymousId"), async (_req, res) => {
  const ref = db.collection("admin").doc("anonCounter");
  let next = 0;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const cur = (snap.exists && snap.data().count) || 0;
    next = cur + 1;
    tx.set(ref, { count: next });
  });
  res.json({ anonId: `poetrylover${next}` });
});

app.post(getBoth("/vote"), async (req, res) => {
  try {
    const { imageId, voteType, userId } = req.body;

    if (!imageId || !voteType || !userId) {
      return res.status(400).json({ error: "missing_fields" });
    }

    const vote = {
      imageId,
      voteType,
      userId,
      timestamp: FieldValue.serverTimestamp(),
    };

    const voteWriteStartedAt = Date.now();
    await db.collection(COLLECTIONS.votes).add(vote);
    noteVoteRecorded(userId, imageId, voteWriteStartedAt);
    // Keep routine votes from forcing a full historical scan on the next page load.
    // Dislikes still invalidate promptly because author dislikes exclude content.
    if (normalizeKey(voteType) === "dislike") {
      await invalidateRatingsSnapshot();
    }
    try {
      if (await isAuthorVoter(userId)) invalidateFlaggedContentCache();
    } catch (err) {
      console.warn("Author vote check failed; refreshing flagged content", err);
      invalidateFlaggedContentCache();
    }
    // The scoreboard snapshot is not invalidated per vote: each invalidation made the
    // next scoreboard/P.I.G. read rescan every vote. It refreshes on its
    // SCOREBOARD_SNAPSHOT_TTL_MS (30 min) or via /admin/scoreboard/refresh.
    res.status(204).end(); // success
  } catch (err) {
    console.error("Vote error:", err);
    res.status(500).json({ error: "internal", message: err.message });
  }
});

// The author name the viewers route by. It must match what
// /my/authorProfileEditorData reports (profile.displayName, else the working
// profile's), without that endpoint's full content-library read.
export async function resolveOwnAuthorDisplayName(decoded, userRecord = {}, { firestore = db } = {}) {
  const profileId = userRecord.authorProfileId || decoded.uid;
  const snap = await firestore.collection(COLLECTIONS.authorProfiles).doc(profileId).get();
  if (snap.exists) return String((snap.data() || {}).displayName || "").trim();
  return String(decoded.name || userRecord.displayName || decoded.email || "").trim();
}

app.get(getBoth("/me"), async (req, res) => {
  const ctx = await requireDecodedUser(req, res);
  if (!ctx) return;
  const fresh = (await getUserRecord(ctx.decoded.uid)) || ctx.userRecord || {};
  const roles = Array.isArray(fresh.roles) ? fresh.roles : ["user"];
  let authorDisplayName = null;
  if (roles.includes("author")) {
    try {
      authorDisplayName = await resolveOwnAuthorDisplayName(ctx.decoded, fresh);
    } catch (err) {
      // Leave it null: the viewer then falls back to the author editor lookup.
      console.warn("Own author display name lookup failed", err);
    }
  }
  res.json({
    uid: ctx.decoded.uid,
    email: ctx.decoded.email || "",
    displayName: ctx.decoded.name || fresh.displayName || "",
    roles,
    authorProfileId: fresh.authorProfileId || null,
    authorDisplayName,
  });
});

app.post(getBoth("/me/scrubRecentMeh"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;
  const userId = normalizeText(ctx.decoded.email || "");
  if (!userId) {
    return res.status(400).json({ error: "missing_email" });
  }
  const hours = Math.max(1, Math.min(168, Number(req.body?.hours || 24) || 24));
  const cutoffMs = Date.now() - (hours * 60 * 60 * 1000);
  const voteDocs = await getVoteDocsByUser(userId);
  const refsToDelete = voteDocs
    .filter((vote) => vote.voteType === "meh" && timestampToMs(vote.timestamp) >= cutoffMs)
    .map((vote) => vote.ref);

  let deleted = 0;
  for (let i = 0; i < refsToDelete.length; i += 400) {
    const chunk = refsToDelete.slice(i, i + 400);
    const batch = db.batch();
    chunk.forEach((ref) => batch.delete(ref));
    await batch.commit();
    deleted += chunk.length;
  }

  if (deleted) {
    await resetVotesLedger("scrub_recent_meh");
    await invalidateScoreboardSnapshot("scrub_recent_meh");
  }

  res.json({ ok: true, deleted, hours });
});

app.post(getBoth("/mergeAnonVotes"), async (req, res) => {
  const ctx = await requireDecodedUser(req, res);
  if (!ctx) return;

  const anonId = normalizeText(req.body?.anonId);
  if (!anonId) return res.status(400).json({ error: "missing_anon_id" });

  const targetUserId = normalizeText(ctx.decoded.email).toLowerCase();
  if (!targetUserId) return res.status(400).json({ error: "missing_target_user" });
  if (normalizeText(anonId).toLowerCase() === targetUserId) {
    return res.json({ ok: true, mergedVotes: 0, deletedVotes: 0 });
  }

  const [anonVotes, existingVotes] = await Promise.all([
    getVoteDocsByUser(anonId),
    getVoteDocsByUser(targetUserId),
  ]);

  const latestFor = (votes) => {
    const map = new Map();
    votes.forEach((vote) => {
      const key = normalizeKey(vote.imageId || "");
      if (!key) return;
      const prev = map.get(key);
      const prevMs = prev?.timestamp?.toMillis ? prev.timestamp.toMillis() : 0;
      const curMs = vote?.timestamp?.toMillis ? vote.timestamp.toMillis() : 0;
      if (!prev || curMs >= prevMs) map.set(key, vote);
    });
    return map;
  };

  const latestAnon = latestFor(anonVotes);
  const latestExisting = latestFor(existingVotes);

  let mergedVotes = 0;
  let deletedVotes = 0;
  const writes = [];

  latestAnon.forEach((anonVote, key) => {
    const existingVote = latestExisting.get(key);
    const anonMs = anonVote?.timestamp?.toMillis ? anonVote.timestamp.toMillis() : 0;
    const existingMs = existingVote?.timestamp?.toMillis ? existingVote.timestamp.toMillis() : 0;
    if (!existingVote || anonMs >= existingMs) {
      writes.push(
        db.collection(COLLECTIONS.votes).add({
          imageId: anonVote.imageId,
          voteType: anonVote.voteType,
          userId: targetUserId,
          timestamp: anonVote.timestamp || FieldValue.serverTimestamp(),
        })
      );
      mergedVotes += 1;
    }
  });

  anonVotes.forEach((voteDoc) => {
    writes.push(voteDoc.ref.delete());
    deletedVotes += 1;
  });

  await Promise.all(writes);
  // Copied votes keep their old timestamps, which an incremental sync would miss.
  if (writes.length) await resetVotesLedger("anon_vote_merge");
  res.json({ ok: true, mergedVotes, deletedVotes });
});

app.get(getBoth("/authorProfiles/:slug"), async (req, res) => {
  const slug = slugify(req.params.slug || "");
  if (!slug) return res.status(400).json({ error: "missing_slug" });

  const snap = await db
    .collection(COLLECTIONS.authorProfiles)
    .where("slug", "==", slug)
    .limit(1)
    .get();
  if (snap.empty) return res.status(404).json({ error: "not_found" });

  const profile = mapProfileDoc(snap.docs[0].id, snap.docs[0].data());
  if (!profile.published) return res.status(404).json({ error: "not_found" });

  const [allContent, ratings] = await loadAuthorProfileContent();
  const { authored, featured } = pickProfileContent(profile, allContent, ratings);

  res.json({
    profile,
    stats: {
      authoredCount: authored.length,
      featuredCount: featured.length,
      featuredFallback: !(profile.featuredContentIds || []).length,
    },
    featuredContent: featured,
    authoredContent: authored,
  });
});

app.get(getBoth("/my/authorProfile"), async (req, res) => {
  const ctx = await requireRole(req, res, ["author", "admin"]);
  if (!ctx) return;
  const userRecord = (await getUserRecord(ctx.decoded.uid)) || ctx.userRecord || {};
  if (!userRecord.authorProfileId) return res.json({ profile: null });

  const snap = await db.collection(COLLECTIONS.authorProfiles).doc(userRecord.authorProfileId).get();
  if (!snap.exists) return res.json({ profile: null });
  res.json({ profile: mapProfileDoc(snap.id, snap.data()) });
});

app.get(getBoth("/submissionPrograms/:programId"), async (req, res) => {
  const programId = normalizeText(req.params.programId);
  if (!programId) return res.status(400).json({ error: "missing_program_id" });

  const snap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!snap.exists) return res.status(404).json({ error: "submission_program_not_found" });

  const data = snap.data() || {};
  const now = Date.now();
  const opensAt = normalizeTimestamp(data.opensAt)?.getTime() || 0;
  const closesAt = normalizeTimestamp(data.closesAt)?.getTime() || 0;
  const acceptingSubmissions = data.acceptingSubmissions === true
    && (!opensAt || opensAt <= now)
    && (!closesAt || closesAt >= now);

  res.json({
    ok: true,
    program: {
      id: snap.id,
      name: normalizeText(data.name || snap.id),
      description: normalizeText(data.description || ""),
      bannerUrl: normalizeText(data.bannerUrl || ""),
      termsLabel: normalizeText(data.termsLabel || "I agree to the contest terms and conditions."),
      termsUrl: normalizeText(data.termsUrl || ""),
      shortFormRules: data.shortFormRules === true,
      termsVersion: normalizeText(data.termsVersion || ""),
      maxCharacters: Math.max(1, Math.min(Number(data.maxCharacters) || 250, USER_SUBMISSION_TEXT_MAX)),
      acceptingSubmissions,
      opensAt: normalizeTimestamp(data.opensAt)?.toISOString() || null,
      closesAt: normalizeTimestamp(data.closesAt)?.toISOString() || null,
    },
  });
});

app.post(getBoth("/submissionPrograms/:programId/submissions"), async (req, res) => {
  const programId = normalizeText(req.params.programId);
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  if (normalizeText(req.body?.website || "")) return res.json({ ok: true });

  const decoded = await verifyIdTokenFromHeader(req);
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });

  const program = programSnap.data() || {};
  const now = Date.now();
  const opensAt = normalizeTimestamp(program.opensAt)?.getTime() || 0;
  const closesAt = normalizeTimestamp(program.closesAt)?.getTime() || 0;
  if (program.acceptingSubmissions !== true || (opensAt && opensAt > now) || (closesAt && closesAt < now)) {
    return res.status(409).json({ error: "submission_program_closed" });
  }

  const firstName = normalizeText(req.body?.firstName || "").slice(0, 80);
  const lastName = normalizeText(req.body?.lastName || "").slice(0, 80);
  const pronouns = normalizeText(req.body?.pronouns || "").slice(0, 80);
  const email = normalizeText(req.body?.email || "").toLowerCase().slice(0, 240);
  const postalCode = normalizeText(req.body?.postalCode || "").slice(0, 24);
  const phone = normalizeText(req.body?.phone || "").slice(0, 40);
  const instagramHandle = normalizeText(req.body?.instagramHandle || "").slice(0, 120);
  const followerCount = Math.max(0, Math.min(Number(req.body?.followerCount) || 0, 1000000000));
  const title = normalizeText(req.body?.title || "").slice(0, USER_SUBMISSION_TITLE_MAX);
  const text = normalizeText(req.body?.text || "");
  const termsAccepted = req.body?.termsAccepted === true;
  const shortFormRules = program.shortFormRules === true;
  const maxCharacters = Math.max(1, Math.min(Number(program.maxCharacters) || 250, USER_SUBMISSION_TEXT_MAX));

  if (!firstName || !lastName || !email || (!shortFormRules && !title) || !text) {
    return res.status(400).json({ error: "missing_required_submission_fields" });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "invalid_email" });
  }
  const verifiedAccountEmail = decoded?.email_verified === true
    ? normalizeText(decoded.email).toLowerCase()
    : "";
  if (verifiedAccountEmail && verifiedAccountEmail !== email) {
    return res.status(400).json({ error: "signed_in_email_mismatch" });
  }
  if ((shortFormRules ? title.length + text.length : text.length) > maxCharacters) {
    return res.status(400).json({ error: "text_too_long", maxChars: maxCharacters });
  }
  if (!termsAccepted) return res.status(400).json({ error: "terms_not_accepted" });

  const duplicateFingerprint = createHash("sha256")
    .update([programId, email, text.toLowerCase()].join("\n"))
    .digest("hex");
  const duplicateSnap = await db.collection(COLLECTIONS.contentSubmissions)
    .where("duplicateFingerprint", "==", duplicateFingerprint)
    .limit(1)
    .get();
  if (!duplicateSnap.empty) {
    if (shortFormRules) return res.json({ ok: true, submissionId: duplicateSnap.docs[0].id, alreadySubmitted: true });
    return res.status(409).json({
      error: "duplicate_submission",
      submissionId: duplicateSnap.docs[0].id,
    });
  }
  if (shortFormRules) {
    const previousEntries = await db.collection(COLLECTIONS.submissionEntrants)
      .where("email", "==", email).limit(250).get();
    if (previousEntries.docs.some((doc) => normalizeText(doc.data()?.submissionProgramId) === programId)) {
      return res.status(409).json({ error: "already_entered_contest" });
    }
  }

  const submissionRef = db.collection(COLLECTIONS.contentSubmissions).doc();
  const entrantRef = db.collection(COLLECTIONS.submissionEntrants).doc(submissionRef.id);
  const batch = db.batch();
  batch.set(submissionRef, {
    submissionType: "text",
    title,
    text,
    releaseCatalog: normalizeText(program.releaseCatalog || USER_SUBMISSION_CATALOG),
    sourceEvent: normalizeText(program.sourceEvent || program.name || programId),
    sourceEventLabel: normalizeText(program.sourceEventLabel || program.name || programId),
    submissionProgramId: programId,
    submissionProgramName: normalizeText(program.name || programId),
    contestSubmission: true,
    status: "pending",
    judgingStatus: "unassigned",
    reviewNote: "",
    duplicateFingerprint,
    submitterUid: verifiedAccountEmail ? decoded.uid : "",
    submitterEmail: verifiedAccountEmail,
    submitterDisplayName: verifiedAccountEmail
      ? normalizeText(decoded.name || [firstName, lastName].filter(Boolean).join(" ") || verifiedAccountEmail)
      : "Contest entrant",
    positiveResponseCount: 0,
    lastSeenPositiveResponseCount: 0,
    termsVersion: normalizeText(program.termsVersion || ""),
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  batch.set(entrantRef, {
    submissionId: submissionRef.id,
    submissionProgramId: programId,
    firstName,
    lastName,
    pronouns,
    email,
    submitterUid: verifiedAccountEmail ? decoded.uid : "",
    postalCode,
    phone,
    instagramHandle,
    followerCount,
    termsAccepted: true,
    termsVersion: normalizeText(program.termsVersion || ""),
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();

  res.status(201).json({
    ok: true,
    submissionId: submissionRef.id,
    accountLinked: Boolean(verifiedAccountEmail),
  });
});

async function claimContestSubmissionsByVerifiedEmail(decoded) {
  if (!decoded?.uid || decoded.email_verified !== true) {
    return { claimedCount: 0, matchedCount: 0, skippedCount: 0 };
  }
  const email = normalizeText(decoded.email).toLowerCase();
  if (!email) return { claimedCount: 0, matchedCount: 0, skippedCount: 0 };

  const entrantSnap = await db.collection(COLLECTIONS.submissionEntrants)
    .where("email", "==", email)
    .limit(250)
    .get();
  const submissionIds = uniq(entrantSnap.docs.map((doc) => doc.data()?.submissionId || doc.id));
  let claimedCount = 0;
  let skippedCount = 0;

  await Promise.all(submissionIds.map(async (submissionId) => {
    const ref = db.collection(COLLECTIONS.contentSubmissions).doc(submissionId);
    const snap = await ref.get();
    if (!snap.exists) {
      skippedCount += 1;
      return;
    }
    const existingUid = normalizeText(snap.data()?.submitterUid);
    if (existingUid && existingUid !== decoded.uid) {
      skippedCount += 1;
      return;
    }
    if (existingUid === decoded.uid) return;
    await ref.set({
      submitterUid: decoded.uid,
      submitterEmail: email,
      submitterDisplayName: normalizeText(decoded.name || email),
      claimedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    claimedCount += 1;
  }));

  return { claimedCount, matchedCount: submissionIds.length, skippedCount };
}

app.post(getBoth("/my/submissions/claim"), async (req, res) => {
  const ctx = await requireDecodedUser(req, res);
  if (!ctx) return;
  if (ctx.decoded.email_verified !== true) {
    return res.status(403).json({ error: "verified_email_required" });
  }
  const result = await claimContestSubmissionsByVerifiedEmail(ctx.decoded);
  res.json({ ok: true, ...result });
});

app.get(getBoth("/my/submissions"), async (req, res) => {
  const ctx = await requireDecodedUser(req, res);
  if (!ctx) return;

  const claimResult = await claimContestSubmissionsByVerifiedEmail(ctx.decoded);
  const snap = await db.collection(COLLECTIONS.contentSubmissions)
    .where("submitterUid", "==", ctx.decoded.uid)
    .limit(250)
    .get();
  const submissions = snap.docs
    .map(mapSubmissionDoc)
    .sort((a, b) => (normalizeTimestamp(b.createdAt)?.getTime() || 0) - (normalizeTimestamp(a.createdAt)?.getTime() || 0))
    .map((row) => ({
      ...row,
      hasNewPositiveResponse: hasNewPositiveResponse(row),
    }));
  const newPositiveResponses = submissions.filter((row) => row.hasNewPositiveResponse).length;
  res.json({ submissions, newPositiveResponses, claimResult });
});


function contestNotificationPreferenceRef(email) {
  const normalized = normalizeText(email || "").toLowerCase();
  return db.collection("contestNotificationPreferences")
    .doc(createHash("sha256").update(normalized).digest("hex").slice(0, 40));
}

app.get(getBoth("/my/contestNotifications"), async (req, res) => {
  const ctx = await requireDecodedUser(req, res);
  if (!ctx) return;
  if (ctx.decoded.email_verified !== true) return res.status(403).json({ error: "verified_email_required" });
  const snap = await contestNotificationPreferenceRef(ctx.decoded.email).get();
  res.json({ ok: true, notifyNextContest: snap.data()?.notifyNextContest !== false });
});

app.post(getBoth("/my/contestNotifications"), async (req, res) => {
  const ctx = await requireDecodedUser(req, res);
  if (!ctx) return;
  if (ctx.decoded.email_verified !== true) return res.status(403).json({ error: "verified_email_required" });
  if (typeof req.body?.notifyNextContest !== "boolean") {
    return res.status(400).json({ error: "invalid_notification_preference" });
  }
  const email = normalizeText(ctx.decoded.email).toLowerCase();
  await contestNotificationPreferenceRef(email).set({
    email, notifyNextContest: req.body.notifyNextContest,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  res.json({ ok: true, notifyNextContest: req.body.notifyNextContest });
});

// One-click unsubscribe from contest notification emails (link + List-Unsubscribe header).
// GET shows a confirm button (mail scanners follow links); POST turns contest notices off.
async function contestUnsubscribeNotice(req) {
  const id = normalizeText(req.query?.n || req.body?.n || "");
  const token = normalizeText(req.query?.t || req.body?.t || "");
  if (!/^[0-9a-f]{40}$/.test(id) || !/^[0-9a-f]{32}$/.test(token)) return null;
  const snap = await db.collection("contestNotificationNotices").doc(id).get();
  const notice = snap.data() || {};
  return snap.exists && notice.unsubToken && notice.unsubToken === token && notice.email ? { id, token, email: notice.email } : null;
}

function contestUnsubscribePage(message, form = "") {
  return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Contest emails</title></head>' +
    '<body style="margin:0;background:#f8f5ee;color:#211e1a;font-family:Arial,sans-serif"><div style="max-width:520px;margin:48px auto;padding:0 24px">' +
    '<div style="font-family:Georgia,serif;font-size:28px;margin-bottom:24px">Poetry, Please</div><p style="line-height:1.6">' + message + '</p>' + form + '</div></body></html>';
}

app.get(getBoth("/contestUnsubscribe"), async (req, res) => {
  const notice = await contestUnsubscribeNotice(req);
  if (!notice) return res.status(404).send(contestUnsubscribePage("This unsubscribe link is not valid."));
  res.send(contestUnsubscribePage("Stop getting Button Poetry contest emails at this address?",
    '<form method="post"><input type="hidden" name="n" value="' + escapeHtml(notice.id) + '"><input type="hidden" name="t" value="' +
    escapeHtml(notice.token) + '"><button style="background:#28666b;color:#fff;border:0;padding:12px 20px;border-radius:8px;font-weight:700">Unsubscribe</button></form>'));
});

app.post(getBoth("/contestUnsubscribe"), express.urlencoded({ extended: false }), async (req, res) => {
  const notice = await contestUnsubscribeNotice(req);
  if (!notice) return res.status(404).send(contestUnsubscribePage("This unsubscribe link is not valid."));
  await contestNotificationPreferenceRef(notice.email).set({
    email: normalizeText(notice.email).toLowerCase(), notifyNextContest: false, unsubscribedVia: "email_link",
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  res.send(contestUnsubscribePage("Done. You won't get Button Poetry contest emails here anymore."));
});

app.post(getBoth("/my/submissions/markPositiveResponsesSeen"), async (req, res) => {
  const ctx = await requireDecodedUser(req, res);
  if (!ctx) return;

  const snap = await db.collection(COLLECTIONS.contentSubmissions)
    .where("submitterUid", "==", ctx.decoded.uid)
    .limit(250)
    .get();

  await Promise.all(snap.docs.map((doc) => {
    const data = mapSubmissionDoc(doc);
    if (!hasNewPositiveResponse(data)) return Promise.resolve();
    return doc.ref.set({
      lastSeenPositiveResponseCount: positiveResponseCountForSubmission(data),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }));

  res.json({ ok: true });
});

app.post(getBoth("/submissions"), async (req, res) => {
  const ctx = await requireDecodedUser(req, res);
  if (!ctx) return;

  const submissionType = normalizeKey(req.body?.submissionType);
  const title = normalizeText(req.body?.title || "").slice(0, USER_SUBMISSION_TITLE_MAX);
  const text = normalizeText(req.body?.text || "");
  const note = normalizeText(req.body?.note || "");

  if (!["text", "image"].includes(submissionType)) {
    return res.status(400).json({ error: "invalid_submission_type" });
  }
  if (!title) return res.status(400).json({ error: "missing_title" });

  let payload = {
    submissionType,
    title,
    releaseCatalog: USER_SUBMISSION_CATALOG,
    status: "pending",
    reviewNote: "",
    submitterUid: ctx.decoded.uid,
    submitterEmail: ctx.decoded.email,
    submitterDisplayName: normalizeText(ctx.decoded.name || ctx.userRecord?.displayName || ctx.decoded.email),
    positiveResponseCount: 0,
    lastSeenPositiveResponseCount: 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  if (submissionType === "text") {
    if (!text) return res.status(400).json({ error: "missing_text" });
    if (text.length > USER_SUBMISSION_TEXT_MAX) {
      return res.status(400).json({ error: "text_too_long", maxChars: USER_SUBMISSION_TEXT_MAX });
    }
    payload.text = text;
  } else {
    if (note.length > USER_SUBMISSION_IMAGE_NOTE_MAX) {
      return res.status(400).json({ error: "note_too_long", maxChars: USER_SUBMISSION_IMAGE_NOTE_MAX });
    }
    let upload;
    try {
      upload = parseBase64Upload(req.body, UPLOAD_RULES.userSubmissionImage);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message || "invalid_upload" });
    }
    if (!upload.width || !upload.height) {
      return res.status(400).json({ error: "missing_dimensions" });
    }
    if (upload.width > USER_SUBMISSION_IMAGE_MAX_WIDTH || upload.height > USER_SUBMISSION_IMAGE_MAX_HEIGHT) {
      return res.status(400).json({
        error: "image_dimensions_too_large",
        maxWidth: USER_SUBMISSION_IMAGE_MAX_WIDTH,
        maxHeight: USER_SUBMISSION_IMAGE_MAX_HEIGHT,
      });
    }
    const submissionRef = db.collection(COLLECTIONS.contentSubmissions).doc();
    const storagePath = `user-submissions/${ctx.decoded.uid}/${submissionRef.id}.${upload.extension}`;
    const { publicUrl } = await saveImageUpload({
      storagePath,
      mimeType: upload.mimeType,
      buffer: upload.buffer,
    });
    payload = {
      ...payload,
      note,
      imageUrl: publicUrl,
      imageWidth: upload.width,
      imageHeight: upload.height,
      mimeType: upload.mimeType,
      fileSize: upload.fileSize,
      storagePath,
    };
    await submissionRef.set(payload);
    const saved = await submissionRef.get();
    return res.json({ ok: true, submission: mapSubmissionDoc(saved) });
  }

  const submissionRef = db.collection(COLLECTIONS.contentSubmissions).doc();
  await submissionRef.set(payload);
  const saved = await submissionRef.get();
  res.json({ ok: true, submission: mapSubmissionDoc(saved) });
});

app.get(getBoth("/submissions/approved"), async (req, res) => {
  const decoded = await verifyIdTokenFromHeader(req);
  const userId = decoded?.uid || "";
  const [submissionSnap, responseSnap] = await Promise.all([
    db.collection(COLLECTIONS.contentSubmissions).where("status", "==", "approved").limit(100).get(),
    userId
      ? db.collection(COLLECTIONS.submissionResponses).where("userId", "==", userId).limit(250).get()
      : Promise.resolve({ docs: [] }),
  ]);
  const reactionsBySubmissionId = new Map(
    (responseSnap.docs || []).map((doc) => {
      const data = doc.data() || {};
      return [data.submissionId || "", data.voteType || ""];
    })
  );
  const submissions = submissionSnap.docs
    .map(mapSubmissionDoc)
    .sort((a, b) => (normalizeTimestamp(b.createdAt)?.getTime() || 0) - (normalizeTimestamp(a.createdAt)?.getTime() || 0))
    .map((row) => ({
      ...row,
      currentUserReaction: reactionsBySubmissionId.get(row.id) || "",
    }));
  res.json({ submissions });
});

app.post(getBoth("/submissions/:submissionId/react"), async (req, res) => {
  const ctx = await requireDecodedUser(req, res);
  if (!ctx) return;

  const submissionId = normalizeText(req.params.submissionId);
  const voteType = normalizeKey(req.body?.voteType);
  if (!submissionId) return res.status(400).json({ error: "missing_submission_id" });
  if (!["like", "movedme", "meh", "dislike"].includes(voteType)) {
    return res.status(400).json({ error: "invalid_vote_type" });
  }

  const submissionRef = db.collection(COLLECTIONS.contentSubmissions).doc(submissionId);
  const submissionSnap = await submissionRef.get();
  if (!submissionSnap.exists) return res.status(404).json({ error: "submission_not_found" });
  if (normalizeKey(submissionSnap.data()?.status) !== "approved") {
    return res.status(409).json({ error: "submission_not_approved" });
  }

  const responseId = `${submissionId}__${ctx.decoded.uid}`;
  await db.collection(COLLECTIONS.submissionResponses).doc(responseId).set({
    submissionId,
    userId: ctx.decoded.uid,
    userEmail: ctx.decoded.email || "",
    voteType,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  const summary = await recomputeSubmissionResponseSummary(submissionId);
  res.json({ ok: true, summary, voteType });
});


app.get(getBoth("/my/authorProfileEditorData"), async (req, res) => {
  const ctx = await requireRole(req, res, ["author", "admin"]);
  if (!ctx) return;

  const userRecord = (await getUserRecord(ctx.decoded.uid)) || ctx.userRecord || {};
  const profileId = userRecord.authorProfileId || ctx.decoded.uid;
  const snap = await db.collection(COLLECTIONS.authorProfiles).doc(profileId).get();
  const existingProfile = snap.exists ? mapProfileDoc(snap.id, snap.data()) : null;
  const workingProfile = existingProfile || mapProfileDoc(profileId, {
    displayName: ctx.decoded.name || userRecord.displayName || ctx.decoded.email,
    slug: slugify(ctx.decoded.name || userRecord.displayName || ctx.decoded.email),
    authorNameVariants: uniq([ctx.decoded.name, userRecord.displayName, ctx.decoded.email]),
    featuredContentIds: [],
    published: false,
  });

  const [allContent, ratings] = await loadAuthorProfileContent();
  const { authored, featured } = pickProfileContent(workingProfile, allContent, ratings);

  res.json({
    profile: existingProfile,
    workingProfile,
    authoredContent: authored,
    featuredContent: featured,
    stats: {
      authoredCount: authored.length,
      featuredCount: featured.length,
    },
  });
});

app.get(getBoth("/admin/authorReviewPreview"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;

  const author = normalizeText(req.query?.author);
  if (!author) return res.status(400).json({ error: "missing_author" });

  const workingProfile = mapProfileDoc(`preview-${slugify(author)}`, {
    displayName: author,
    slug: slugify(author),
    authorNameVariants: [author],
    featuredContentIds: [],
    published: false,
  });

  const [allContent, ratings] = await loadAuthorProfileContent();
  const { authored, featured } = pickProfileContent(workingProfile, allContent, ratings);

  res.json({
    profile: null,
    workingProfile,
    authoredContent: authored,
    featuredContent: featured,
    stats: {
      authoredCount: authored.length,
      featuredCount: featured.length,
    },
    preview: true,
  });
});

app.post(getBoth("/authorProfiles"), async (req, res) => {
  const ctx = await requireRole(req, res, ["author", "admin"]);
  if (!ctx) return;

  const userRef = db.collection(COLLECTIONS.users).doc(ctx.decoded.uid);
  const latestUser = (await userRef.get()).data() || {};
  const profileId = latestUser.authorProfileId || ctx.userRecord.authorProfileId || ctx.decoded.uid;
  const ref = db.collection(COLLECTIONS.authorProfiles).doc(profileId);
  const existing = (await ref.get()).data() || {};

  const displayName = normalizeText(req.body?.displayName || existing.displayName || ctx.decoded.name || ctx.decoded.email);
  const payload = {
    userId: ctx.decoded.uid,
    email: ctx.decoded.email,
    displayName,
    slug: slugify(req.body?.slug || existing.slug || displayName),
    bio: normalizeText(req.body?.bio || existing.bio),
    shortBio: normalizeText(req.body?.shortBio || existing.shortBio),
    photoUrl: normalizeText(req.body?.photoUrl || existing.photoUrl),
    websiteUrl: normalizeText(req.body?.websiteUrl || existing.websiteUrl),
    instagramUrl: normalizeText(req.body?.instagramUrl || existing.instagramUrl),
    tiktokUrl: normalizeText(req.body?.tiktokUrl || existing.tiktokUrl),
    youtubeUrl: normalizeText(req.body?.youtubeUrl || existing.youtubeUrl),
    newsletterUrl: normalizeText(req.body?.newsletterUrl || existing.newsletterUrl),
    bookstoreUrl: normalizeText(req.body?.bookstoreUrl || existing.bookstoreUrl),
    customLinks: Array.isArray(req.body?.customLinks) ? req.body.customLinks : existing.customLinks || [],
    authorNameVariants: uniq(req.body?.authorNameVariants || existing.authorNameVariants || [displayName]),
    featuredContentIds: uniq(req.body?.featuredContentIds || existing.featuredContentIds || []),
    published: req.body?.published ?? existing.published ?? false,
    createdAt: existing.createdAt || FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  await ref.set(payload, { merge: true });
  await userRef.set(
    {
      authorProfileId: ref.id,
      roles: Array.isArray(latestUser.roles) && latestUser.roles.includes("author")
        ? latestUser.roles
        : [...new Set([...(latestUser.roles || ["user"]), "author"])],
    },
    { merge: true }
  );

  const saved = await ref.get();
  res.json({ ok: true, profile: mapProfileDoc(saved.id, saved.data()) });
});


app.post(getBoth("/authorAssets"), async (req, res) => {
  const ctx = await requireRole(req, res, ["author", "admin"]);
  if (!ctx) return;

  const assetType = normalizeText(req.body?.assetType || "profile_photo");
  const storagePath = normalizeText(req.body?.storagePath);
  const publicUrl = normalizeText(req.body?.publicUrl);
  if (!storagePath || !publicUrl) {
    return res.status(400).json({ error: "missing_asset_fields" });
  }

  const assetRef = db.collection(COLLECTIONS.authorAssets).doc();
  await assetRef.set({
    ownerUid: ctx.decoded.uid,
    ownerEmail: ctx.decoded.email,
    assetType,
    storagePath,
    publicUrl,
    width: Number(req.body?.width || 0) || null,
    height: Number(req.body?.height || 0) || null,
    fileSize: Number(req.body?.fileSize || 0) || null,
    mimeType: normalizeText(req.body?.mimeType),
    status: "active",
    createdAt: FieldValue.serverTimestamp(),
  });

  res.json({ ok: true, assetId: assetRef.id });
});


app.post(getBoth("/authorAssets/uploadPhoto"), async (req, res) => {
  const ctx = await requireRole(req, res, ["author", "admin"]);
  if (!ctx) return;

  let upload;
  try {
    upload = parseBase64Upload(req.body, UPLOAD_RULES.authorPhoto);
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message || "invalid_upload" });
  }

  const storagePath = `author-profile-images/${ctx.decoded.uid}/${Date.now()}.${upload.extension}`;
  const { publicUrl } = await saveImageUpload({
    storagePath,
    mimeType: upload.mimeType,
    buffer: upload.buffer,
  });
  const assetRef = db.collection(COLLECTIONS.authorAssets).doc();
  await assetRef.set({
    ownerUid: ctx.decoded.uid,
    ownerEmail: ctx.decoded.email,
    assetType: "profile_photo",
    storagePath,
    publicUrl,
    width: upload.width,
    height: upload.height,
    fileSize: upload.fileSize,
    mimeType: upload.mimeType,
    status: "active",
    createdAt: FieldValue.serverTimestamp(),
  });

  res.json({ ok: true, assetId: assetRef.id, storagePath, publicUrl });
});


app.get(getBoth("/my/contentClaims"), async (req, res) => {
  const ctx = await requireRole(req, res, ["author", "admin"]);
  if (!ctx) return;

  const snap = await db.collection(COLLECTIONS.contentClaims)
    .where("requesterUid", "==", ctx.decoded.uid)
    .limit(250)
    .get();
  const claims = snap.docs
    .map((doc) => ({ id: doc.id, ...(doc.data() || {}) }))
    .sort((a, b) => (b.createdAt?._seconds || 0) - (a.createdAt?._seconds || 0));
  res.json({ claims });
});

app.get(getBoth("/contentClaims/candidates"), async (req, res) => {
  const ctx = await requireRole(req, res, ["author", "admin"]);
  if (!ctx) return;

  const queryText = normalizeKey(req.query?.q || "");
  if (!queryText) return res.json({ items: [] });
  const allContent = await getAllContent();
  const items = allContent
    .filter((item) => mapToArr(item).some((value) => normalizeKey(value).includes(queryText)))
    .slice(0, 40);
  res.json({ items });
});

app.post(getBoth("/contentClaims"), async (req, res) => {
  const ctx = await requireRole(req, res, ["author", "admin"]);
  if (!ctx) return;

  const imageId = normalizeText(req.body?.imageId);
  const note = normalizeText(req.body?.note || "");
  if (!imageId) return res.status(400).json({ error: "missing_image_id" });

  const existing = await db.collection(COLLECTIONS.contentClaims)
    .where("requesterUid", "==", ctx.decoded.uid)
    .where("imageId", "==", imageId)
    .limit(20)
    .get();
  const duplicate = existing.docs.find((doc) => {
    const status = normalizeText(doc.data()?.status || "pending");
    return status === "pending" || status === "approved";
  });
  if (duplicate) return res.status(409).json({ error: "claim_exists", status: duplicate.data()?.status || "pending" });

  const allContent = await getAllContent();
  const item = allContent.find((entry) => normalizeKey(entry.imageId) === normalizeKey(imageId));
  if (!item) return res.status(404).json({ error: "content_not_found" });

  const userRecord = (await getUserRecord(ctx.decoded.uid)) || ctx.userRecord || {};
  const profileId = userRecord.authorProfileId || ctx.decoded.uid;
  const claimRef = db.collection(COLLECTIONS.contentClaims).doc();
  await claimRef.set({
    imageId: item.imageId,
    title: item.title || "",
    author: item.author || "",
    imageType: item.imageType || "",
    releaseCatalog: item.releaseCatalog || "",
    requesterUid: ctx.decoded.uid,
    requesterEmail: ctx.decoded.email,
    profileId,
    note,
    status: "pending",
    createdAt: FieldValue.serverTimestamp(),
  });

  res.json({ ok: true, claimId: claimRef.id });
});


app.post(getBoth("/contentFlags"), async (req, res) => {
  const ctx = await requireRole(req, res, ["author", "team", "admin"]);
  if (!ctx) return;

  const imageId = normalizeText(req.body?.imageId);
  const note = normalizeText(req.body?.note || "");
  if (!imageId) return res.status(400).json({ error: "missing_image_id" });
  if (!note) return res.status(400).json({ error: "missing_note" });

  const allContent = await getAllContent();
  const item = allContent.find((entry) => normalizeKey(entry.imageId) === normalizeKey(imageId));
  if (!item) return res.status(404).json({ error: "content_not_found" });
  const result = await createContentFlagForItem(item, ctx, note);
  if (!result.ok && result.reason === "already_flagged") {
    return res.status(409).json({ error: "content_already_flagged", flag: result.flag });
  }
  invalidateFlaggedContentCache();
  await invalidateScoreboardSnapshot(`flag_created:${item.imageId || ""}`);
  res.json({ ok: true, flagId: result.flagId });
});

app.post(getBoth("/admin/contentFlags/batch"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const rawIdentifiers = Array.isArray(req.body?.identifiers) ? req.body.identifiers : [];
  const note = normalizeText(req.body?.note || "");
  if (!note) return res.status(400).json({ error: "missing_note" });

  const identifiers = rawIdentifiers
    .map((value) => normalizeText(value))
    .filter(Boolean);
  if (!identifiers.length) return res.status(400).json({ error: "missing_identifiers" });

  const allContent = await getAllContent();
  const contentById = new Map(allContent.map((entry) => [normalizeKey(entry.imageId), entry]));
  const seen = new Set();
  const results = [];

  for (const rawIdentifier of identifiers) {
    const normalizedIdentifier = normalizeKey(rawIdentifier);
    if (!normalizedIdentifier || seen.has(normalizedIdentifier)) continue;
    seen.add(normalizedIdentifier);

    const item = contentById.get(normalizedIdentifier);
    if (!item) {
      results.push({ identifier: rawIdentifier, status: "not_found" });
      continue;
    }

    const result = await createContentFlagForItem(item, ctx, note, { source: "batch_admin_flag" });
    if (!result.ok && result.reason === "already_flagged") {
      results.push({ identifier: rawIdentifier, imageId: item.imageId, status: "already_flagged", flagId: result.flag?.id || "" });
      continue;
    }
    results.push({ identifier: rawIdentifier, imageId: item.imageId, status: "flagged", flagId: result.flagId });
  }

  if (results.some((entry) => entry.status === "flagged")) {
    invalidateFlaggedContentCache();
    await invalidateScoreboardSnapshot("batch_flag_created");
  }
  res.json({
    ok: true,
    processed: results.length,
    flaggedCount: results.filter((entry) => entry.status === "flagged").length,
    alreadyFlaggedCount: results.filter((entry) => entry.status === "already_flagged").length,
    notFoundCount: results.filter((entry) => entry.status === "not_found").length,
    results,
  });
});

app.get(getBoth("/admin/contentFlags"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;

  const allContent = await getAllContent();
  const contentById = new Map(allContent.map((item) => [normalizeKey(item.imageId || ""), item]));
  const [snap, repairSnap] = await Promise.all([
    db.collection(COLLECTIONS.contentFlags).get(),
    db.collection(COLLECTIONS.contentRepairRequests).limit(250).get(),
  ]);
  const contentFlags = snap.docs
    .map((doc) => {
      const data = doc.data() || {};
      const current = contentById.get(normalizeKey(data.imageId || ""));
      return {
        id: doc.id,
        ...(data || {}),
        assetSet: current?.assetSet || null,
        currentImageUrl: current?.imageUrl || data.currentImageUrl || "",
        currentExcerpt: current?.excerpt || data.currentExcerpt || data.excerpt || "",
        currentTitle: current?.poem || current?.title || data.title || "",
      };
    })
    .sort((a, b) => (b.createdAt?._seconds || 0) - (a.createdAt?._seconds || 0));
  const quarantineFlags = allContent
    .filter((item) => BROKEN_QI_IDS.has(normalizeKey(item.imageId || "")) && item.quarantineReleased !== true)
    .map((item) => ({
      id: `system-quarantine:${item.imageId}`,
      imageId: item.imageId || "",
      imageType: item.imageType || "QI",
      title: item.title || item.poem || "",
      author: item.author || "",
      book: item.book || "",
      releaseCatalog: item.releaseCatalog || "",
      currentImageUrl: item.imageUrl || item.driveLink || "",
      note: "Known broken QI asset listed in the system quarantine manifest.",
      qualityLane: "system_quarantine",
      source: "system_quarantine",
      isSystemQuarantine: true,
      status: "pending",
      flaggedByEmail: "Poetry Please system",
      createdAt: BROKEN_QI_MANIFEST?.generatedAt || null,
    }));
  const flags = [...quarantineFlags, ...contentFlags];
  const repairRequests = repairSnap.docs
    .map(repairRequestJson)
    .sort((a, b) => (b.createdAt?._seconds || 0) - (a.createdAt?._seconds || 0));
  res.json({ flags, repairRequests });
});

app.post(getBoth("/admin/contentQuarantine/:imageId/review"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const imageId = normalizeText(req.params.imageId);
  const decision = normalizeText(req.body?.decision);
  const note = normalizeText(req.body?.note || "");
  if (!imageId) return res.status(400).json({ error: "missing_image_id" });
  if (!["release", "delete"].includes(decision)) {
    return res.status(400).json({ error: "invalid_decision" });
  }
  if (!BROKEN_QI_IDS.has(normalizeKey(imageId))) {
    return res.status(409).json({ error: "content_not_quarantined" });
  }

  const contentRecord = await findContentRecordByImageId(imageId);
  if (!contentRecord) return res.status(404).json({ error: "content_not_found" });
  const contentRef = db.collection(contentRecord.collection).doc(contentRecord.docId);

  if (decision === "delete") {
    await contentRef.delete();
  } else {
    await contentRef.set({
      quarantineReleased: true,
      quarantineReleasedAt: FieldValue.serverTimestamp(),
      quarantineReleasedBy: ctx.decoded.uid,
      quarantineReleasedByEmail: ctx.decoded.email || "",
      quarantineReleaseNote: note,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }

  await invalidateContentCache(`system_quarantine_${decision}:${imageId}`);
  await invalidateScoreboardSnapshot(`system_quarantine_${decision}:${imageId}`);
  res.json({ ok: true, imageId, decision });
});


const MANAGED_CONTENT_STORAGE_PREFIX = "content-library/";
const STORAGE_REFERENCE_FIELDS = [
  "imageUrl",
  "thumbnailUrl",
  "driveLink",
  "cloudLink",
  "assetUrl",
  "assetLinkUrl",
  "storageUrl",
  "publicUrl",
  "originalAssetLink",
  "replacementAssetLink",
  "previewUrl",
  "storagePath",
];

function storagePathFromValue(value) {
  const input = normalizeText(value);
  if (!input) return "";
  if (input.startsWith("gs://")) {
    const withoutScheme = input.slice(5);
    const slashIndex = withoutScheme.indexOf("/");
    if (slashIndex < 0) return "";
    return decodeURIComponent(withoutScheme.slice(slashIndex + 1)).replace(/^\/+/, "");
  }
  if (/^https?:\/\//i.test(input)) {
    try {
      const parsed = new URL(input);
      if (parsed.hostname !== "firebasestorage.googleapis.com") return "";
      const match = parsed.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
      if (!match || decodeURIComponent(match[1]) !== storage.bucket().name) return "";
      return decodeURIComponent(match[2]).replace(/^\/+/, "");
    } catch {
      return "";
    }
  }
  return decodeURIComponent(input).replace(/^\/+/, "");
}

function parseManagedStorageAsset(value) {
  const input = normalizeText(value);
  const storagePath = storagePathFromValue(input);
  if (!storagePath) {
    const error = new Error("invalid_storage_asset");
    error.statusCode = 400;
    throw error;
  }
  if (!storagePath.startsWith(MANAGED_CONTENT_STORAGE_PREFIX)) {
    const error = new Error("storage_asset_outside_content_library");
    error.statusCode = 400;
    throw error;
  }
  return { input, storagePath };
}

function contentCollectionForInspection(item = {}) {
  const type = normalizeKey(item.imageType);
  if (type === "exc") return COLLECTIONS.excerpts;
  if (type === "fp") return COLLECTIONS.fullPoems;
  if (type === "vv" || type === "yt") return COLLECTIONS.videos;
  return COLLECTIONS.graphics;
}

async function findStorageAssetReferences(input, storagePath) {
  const references = new Map();
  const content = await getAllContentCached({ forceRefresh: true });
  content.forEach((item) => {
    const matchingFields = [
      "imageUrl",
      "videoUrl",
      "thumbnailUrl",
      "driveLink",
      "cloudLink",
      "sourceFolderLink",
    ].filter((field) => storagePathFromValue(item?.[field]) === storagePath);
    if (!matchingFields.length) return;
    const docId = normalizeText(item.id || item.contentId || item.imageId);
    const collection = contentCollectionForInspection(item);
    const key = collection + "/" + docId;
    references.set(key, {
      collection,
      docId,
      contentId: normalizeText(item.contentId || item.imageId || docId),
      imageId: normalizeText(item.imageId || ""),
      imageType: normalizeText(item.imageType || ""),
      title: normalizeText(item.title || ""),
      author: normalizeText(item.author || ""),
      book: normalizeText(item.book || ""),
      fields: matchingFields,
      source: "active_content",
    });
  });

  const adminCollections = [
    COLLECTIONS.contentAssets,
    COLLECTIONS.contentFlags,
    COLLECTIONS.contentRepairRequests,
    COLLECTIONS.contentSubmissions,
  ];
  const exactValues = Array.from(new Set([input, storagePath].filter(Boolean)));
  const queries = [];
  adminCollections.forEach((collection) => {
    STORAGE_REFERENCE_FIELDS.forEach((field) => {
      exactValues.forEach((value) => {
        queries.push(
          db.collection(collection).where(field, "==", value).limit(50).get()
            .then((snap) => ({ collection, field, snap }))
            .catch(() => ({ collection, field, snap: null }))
        );
      });
    });
  });
  const results = await Promise.all(queries);
  results.forEach(({ collection, field, snap }) => {
    snap?.docs?.forEach((doc) => {
      const data = doc.data() || {};
      const key = collection + "/" + doc.id;
      const existing = references.get(key);
      references.set(key, {
        collection,
        docId: doc.id,
        contentId: normalizeText(data.contentId || data.imageId || data.originalContentId || ""),
        imageId: normalizeText(data.imageId || ""),
        imageType: normalizeText(data.imageType || data.contentType || ""),
        title: normalizeText(data.title || data.poem || ""),
        author: normalizeText(data.author || ""),
        book: normalizeText(data.book || ""),
        fields: Array.from(new Set([...(existing?.fields || []), field])),
        source: existing?.source || "admin_record",
      });
    });
  });
  return Array.from(references.values()).sort((a, b) =>
    (a.collection + "/" + a.docId).localeCompare(b.collection + "/" + b.docId)
  );
}

async function inspectManagedStorageAsset(value) {
  const { input, storagePath } = parseManagedStorageAsset(value);
  const file = storage.bucket().file(storagePath);
  const [exists] = await file.exists();
  let metadata = null;
  if (exists) {
    const [rawMetadata] = await file.getMetadata();
    metadata = {
      name: normalizeText(rawMetadata.name || storagePath),
      size: normalizeText(rawMetadata.size || ""),
      contentType: normalizeText(rawMetadata.contentType || ""),
      updated: normalizeText(rawMetadata.updated || ""),
    };
  }
  const references = await findStorageAssetReferences(input, storagePath);
  return { storagePath, exists, metadata, references };
}

app.post(getBoth("/admin/storageAsset/inspect"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  try {
    const inspection = await inspectManagedStorageAsset(req.body?.url || req.body?.storagePath);
    res.json({ ok: true, ...inspection });
  } catch (err) {
    res.status(err?.statusCode || 500).json({
      error: err?.message || "storage_asset_inspection_failed",
    });
  }
});

app.post(getBoth("/admin/storageAsset/delete"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  try {
    const inspection = await inspectManagedStorageAsset(req.body?.url || req.body?.storagePath);
    if (inspection.references.length && req.body?.confirmReferenced !== true) {
      return res.status(409).json({
        error: "storage_asset_referenced",
        message: "This asset is still referenced by Poetry Please records.",
        ...inspection,
      });
    }
    await storage.bucket().file(inspection.storagePath).delete({ ignoreNotFound: true });
    await invalidateContentCache("storage_asset_delete:" + inspection.storagePath);
    await invalidateScoreboardSnapshot("storage_asset_delete:" + inspection.storagePath);
    res.json({
      ok: true,
      deleted: true,
      storagePath: inspection.storagePath,
      referenceCount: inspection.references.length,
      references: inspection.references,
    });
  } catch (err) {
    res.status(err?.statusCode || 500).json({
      error: err?.message || "storage_asset_delete_failed",
    });
  }
});

async function readVideoRenditions(req, res) {
  const ctx = await requirePigReadAccess(req, res);
  if (!ctx) return;
  const videoId = normalizeText(req.query?.videoId);
  if (!videoId || videoId.includes("/")) return res.status(400).json({ error:"invalid_video_id" });
  const [videoSnap, assets] = await Promise.all([
    db.collection(COLLECTIONS.videos).doc(videoId).get(),
    db.collection(COLLECTIONS.contentAssets).where("contentDocId", "==", videoId).get(),
  ]);
  if (!videoSnap.exists) return res.status(404).json({error:"video_not_found"});
  const video = videoSnap.data() || {};
  const renditions = assets.docs.map(doc => ({...doc.data(),id:doc.id}))
    .filter(asset => asset.contentCollection === COLLECTIONS.videos && asset.assetType === "video_rendition" && asset.status === "active");
  const profileId = normalizeText(req.query?.profileId), profileVersion = normalizeText(req.query?.profileVersion);
  const sourceVersionFileId = normalizeText(req.query?.sourceVersionFileId);
  let selected = null;
  if (profileId) {
    const matches = renditions.filter(asset => asset.profileId === profileId && (!profileVersion || asset.profileVersion === profileVersion)
      && (!sourceVersionFileId || asset.sourceVersionFileId === sourceVersionFileId));
    if (matches.length !== 1) return res.status(matches.length ? 409 : 404).json({error:matches.length ? "ambiguous_video_rendition" : "video_rendition_not_found"});
    selected = matches[0];
    if (selected.role === "platform" && selected.validationState !== "verified_bytes") return res.status(409).json({error:"video_rendition_not_verified"});
  }
  res.set("Cache-Control", "private, no-store");
  return res.json({ok:true,schemaVersion:"1",canonicalVideoId:videoId,sourceRecordId:video.sourceRecordId || "",poemKey:video.poemKey || "",
    primaryMediaUrl:video.videoUrl || video.url || "",originalFinalFileId:extractGoogleDriveFileId(video.driveLink || ""),
    reviewCount:Array.isArray(video.weaverReviews) ? video.weaverReviews.length : 0,
    excerptLinkCount:Array.isArray(video.weaverSelectedExcerptRecordIds) ? video.weaverSelectedExcerptRecordIds.length : 0,
    performanceContext:video.weaverPerformanceContext || null,renditions,selected});
}
app.get(getBoth("/admin/videoRenditions"), readVideoRenditions);
app.get(getBoth("/internal/videoRenditions"), readVideoRenditions);

async function writeVideoRendition(req,res,internal = false) {
  if (internal) {
    if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({error:"invalid_api_key"});
  } else if (!await requireRole(req,res,["admin"])) return;
  const videoId = normalizeText(req.body?.videoId);
  if (!videoId || videoId.includes("/")) return res.status(400).json({error:"invalid_video_id"});
  try {
    const rendition = await registerVideoRendition({db,videoId,input:req.body?.rendition,
      timestamp:() => FieldValue.serverTimestamp(),
      verify:async record => {
        const remote = await fetchRemoteMediaResponse(record.outputUrl,UPLOAD_RULES.libraryVideo,{updatedFileName:record.outputFileId + ".mp4"});
        if (remote.mimeType !== "video/mp4") { await remote.response.body?.cancel(); throw Object.assign(new Error("rendition_not_mp4"),{status:400}); }
        return verifyRenditionBytes(remote.response.body,record);
      }});
    res.set("Cache-Control","private, no-store");
    return res.json({ok:true,schemaVersion:"1",canonicalVideoId:videoId,rendition});
  } catch(error) { return res.status(error.status || 500).json({error:error.message || "video_rendition_registration_failed"}); }
}
app.post(getBoth("/admin/videoRenditions"),(req,res) => writeVideoRendition(req,res));
app.post(getBoth("/internal/videoRenditions"),(req,res) => writeVideoRendition(req,res,true));

app.get(getBoth("/admin/contentLibrary"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const type = normalizeKey(req.query?.type || "all");
  const queryText = normalizeKey(req.query?.q || "");
  const collections = [];
  const collectionConfigs = [];
  if (type === "all" || type === "graphics") collections.push(COLLECTIONS.graphics);
  if (type === "all" || type === "excerpts") collections.push(COLLECTIONS.excerpts);
  if (type === "all" || type === "fullpoems" || type === "full-poems") collections.push(COLLECTIONS.fullPoems);
  if (type === "all" || type === "videos" || type === "youtube") collections.push(COLLECTIONS.videos);
  if (!collections.length) return res.status(400).json({ error: "invalid_content_type" });

  collections.forEach((collection) => {
    collectionConfigs.push({
      collection,
      imageType: type === "youtube" && collection === COLLECTIONS.videos ? "YT" : "",
    });
  });

  const searchMode = !!queryText;
  const rows = (await Promise.all(
    collectionConfigs.map(async ({ collection, imageType }) => {
      return getAdminContentDocs(collection, {
        searchMode,
        imageType,
      });
    })
  ))
    .flat()
    .filter((row) => {
      if (!queryText) return true;
      return [
        row.collection,
        row.contentId,
        row.imageType,
        row.author,
        row.title,
        row.book,
        row.channel,
        row.releaseCatalog,
      ].some((value) => normalizeKey(value).includes(queryText));
    })
    .sort((a, b) => {
      const aTime = a.updatedAt?._seconds || a.createdAt?._seconds || 0;
      const bTime = b.updatedAt?._seconds || b.createdAt?._seconds || 0;
      return bTime - aTime;
    });

  const totalCount = searchMode
    ? rows.length
    : (await Promise.all(
      collectionConfigs.map(({ collection, imageType }) => getAdminContentCount(collection, { imageType }))
    )).reduce((sum, count) => sum + Number(count || 0), 0);
  res.json({ items: rows.slice(0, 250), totalCount });
});

app.post(getBoth("/admin/contentLibrary/upsert"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  try {
    const result = await upsertContentLibraryItem(req.body?.type, req.body, {
      uid: ctx.decoded.uid,
      email: ctx.decoded.email,
    });
    await invalidateContentCache(`content_upsert:${normalizeKey(result?.item?.id || "")}`);
    await invalidateScoreboardSnapshot(`content_upsert:${normalizeKey(result?.item?.id || "")}`);
    res.json(result);
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message || "invalid_content_payload",
      ...(err.duplicateOf ? { duplicateOf: err.duplicateOf } : {}) });
  }
});

app.post(getBoth("/admin/contentLibrary/bulkPreview"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const type = normalizeKey(req.body?.type);
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length) return res.status(400).json({ error: "missing_items" });

  const results = [];
  for (const item of items.slice(0, 500)) {
    try {
      const result = await previewContentLibraryItem(type, item);
      results.push(result);
    } catch (err) {
      results.push({
        ok: false,
        id: deriveContentDocId(type, item) || "",
        error: err.message || "preview_failed",
      });
    }
  }

  const createCount = results.filter((row) => row.ok && row.action === "create").length;
  const updateCount = results.filter((row) => row.ok && row.action === "update").length;
  const errorCount = results.filter((row) => !row.ok).length;
  res.json({ ok: true, createCount, updateCount, errorCount, results });
});

app.post(getBoth("/admin/contentLibrary/weaverPreview"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  try {
    const sourceUrl = normalizeText(req.body?.sourceUrl);
    const defaultImageType = normalizeText(req.body?.imageType || "QI").toUpperCase();
    const rawPayload = await fetchRemoteJson(sourceUrl);
    const sourceRecords = flattenWeaverGraphicsRecords(rawPayload);
    const eligibleRecords = sourceRecords.filter((record) => shouldImportWeaverGraphicRecord(record));
    const mappedItems = await Promise.all(
      buildWeaverGraphicsImportItems(rawPayload, { defaultImageType }).map(resolveWeaverGraphicIdentity)
    );
    const { acceptedItems, duplicateItems } = await buildWeaverGraphicsDuplicatePlan(mappedItems);

    if (!mappedItems.length) {
      return res.status(400).json({ error: "no_importable_weaver_records" });
    }

    const results = [];
    for (const item of acceptedItems.slice(0, 500)) {
      try {
        const result = await previewContentLibraryItem("graphics", item);
        results.push(result);
      } catch (err) {
        results.push({
          ok: false,
          id: deriveContentDocId("graphics", item) || "",
          error: err.message || "preview_failed",
        });
      }
    }

    const createCount = results.filter((row) => row.ok && row.action === "create").length;
    const updateCount = results.filter((row) => row.ok && row.action === "update").length;
    const errorCount = results.filter((row) => !row.ok).length;
    res.json({
      ok: true,
      sourceCount: sourceRecords.length,
      eligibleCount: eligibleRecords.length,
      mappedCount: mappedItems.length,
      duplicateCount: duplicateItems.length,
      createCount,
      updateCount,
      errorCount,
      results,
      items: acceptedItems,
      duplicateItems,
    });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "weaver_preview_failed" });
  }
});

app.post(getBoth("/admin/contentLibrary/bulkUpsert"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const type = normalizeKey(req.body?.type);
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length) return res.status(400).json({ error: "missing_items" });

  const results = [];
  for (const item of items.slice(0, 500)) {
    try {
      const result = await upsertContentLibraryItem(type, item, {
        uid: ctx.decoded.uid,
        email: ctx.decoded.email,
      });
      results.push({ ok: true, id: result.item?.id || "", created: !!result.created });
    } catch (err) {
      results.push({
        ok: false,
        id: deriveContentDocId(type, item) || "",
        error: err.message || "import_failed",
        ...(err.duplicateOf ? { duplicateOf: err.duplicateOf } : {}),
      });
    }
  }

  const createdCount = results.filter((row) => row.ok && row.created).length;
  const updatedCount = results.filter((row) => row.ok && !row.created).length;
  const errorCount = results.filter((row) => !row.ok).length;
  if (createdCount || updatedCount) {
    await invalidateContentCache(`content_bulk_upsert:${type}`);
    await invalidateScoreboardSnapshot(`content_bulk_upsert:${type}`);
  }
  res.json({ ok: true, createdCount, updatedCount, errorCount, results });
});

const importJobController = registerImportJobRoutes({
  app,
  getBoth,
  requireRole,
  db,
  FieldValue,
  normalizeText,
  normalizeKey,
  sanitizeDocIdSegment,
  deriveContentDocId,
  extractGoogleDriveFileId,
  upsertContentLibraryItem,
  invalidateContentCache,
  invalidateScoreboardSnapshot,
  enqueueQiLibraryYearTask: (data, options = {}) => qiLibraryYearQueue.enqueue(data, options),
});

app.get(getBoth("/admin/idHygiene/pigPreview"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  try {
    const rows = await buildPigIdHygienePlan();
    res.json({
      ok: true,
      total: rows.length,
      eligibleCount: rows.filter((row) => row.eligible).length,
      metadataFixCount: rows.filter((row) => !row.eligible && row.metadataFixEligible).length,
      duplicateNameCount: rows.filter((row) => row.uniqueGraphicWithDuplicateName).length,
      collisionSuffixCount: rows.filter((row) => row.collisionResolvedWithSuffix).length,
      duplicateGraphicReviewCount: rows.filter((row) => (row.reasons || []).includes("duplicate_graphic_review")).length,
      blockedCount: rows.filter((row) => !row.eligible).length,
      rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "pig_preview_failed" });
  }
});

app.post(getBoth("/admin/idHygiene/applyPig"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  try {
    const rows = await buildPigIdHygienePlan();
    const results = await applyPigIdHygieneRows(rows, {
      uid: ctx.decoded.uid,
      email: ctx.decoded.email,
    });
    res.json({
      ok: true,
      attemptedCount: results.length,
      updatedCount: results.filter((row) => row.ok).length,
      renamedCount: results.filter((row) => row.ok && row.action === "rename").length,
      metadataFixedCount: results.filter((row) => row.ok && row.action === "metadata").length,
      errorCount: results.filter((row) => !row.ok).length,
      results,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "pig_apply_failed" });
  }
});

app.post(getBoth("/internal/idHygiene/applyPig"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  try {
    const passes = [];
    let updatedCount = 0;
    let renamedCount = 0;
    let metadataFixedCount = 0;
    let errorCount = 0;

    for (let pass = 1; pass <= 20; pass += 1) {
      const rows = await buildPigIdHygienePlan();
      const eligibleCount = rows.filter((row) => row.eligible || row.metadataFixEligible).length;
      if (!eligibleCount) break;

      const results = await applyPigIdHygieneRows(rows, {
        email: "system:pig-id-hygiene",
      });
      const successful = results.filter((row) => row.ok);
      const passErrors = results.filter((row) => !row.ok);
      updatedCount += successful.length;
      renamedCount += successful.filter((row) => row.action === "rename").length;
      metadataFixedCount += successful.filter((row) => row.action === "metadata").length;
      errorCount += passErrors.length;
      passes.push({
        pass,
        eligibleCount,
        attemptedCount: results.length,
        updatedCount: successful.length,
        errorCount: passErrors.length,
      });

      if (!successful.length) break;
    }

    const remaining = await buildPigIdHygienePlan();
    res.json({
      ok: true,
      updatedCount,
      renamedCount,
      metadataFixedCount,
      errorCount,
      remainingPigCount: remaining.length,
      remainingEligibleCount: remaining.filter((row) => row.eligible || row.metadataFixEligible).length,
      remainingBlockedCount: remaining.filter((row) => !row.eligible && !row.metadataFixEligible).length,
      passes,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "pig_apply_failed" });
  }
});

export function buildContestGraphicsRequest(program, submission, entrant) {
  if (!program.id || !program.name || !submission.id || submission.contestSubmission !== true
      || submission.submissionProgramId !== program.id || submission.contestArchived === true
      || !["winner", "circle"].includes(submission.contestOutcomeStatus)) {
    throw Object.assign(new Error("contest_graphics_selection_required"), { status: 409 });
  }
  const displayName = normalizeText(submission.submitterDisplayName);
  const author = displayName && !displayName.includes("@") && normalizeKey(displayName) !== "contest entrant"
    ? displayName : [normalizeText(entrant.firstName), normalizeText(entrant.lastName)].filter(Boolean).join(" ");
  const quoteText = normalizeText(submission.text);
  if (!author || !quoteText || entrant.submissionProgramId !== program.id) {
    throw Object.assign(new Error("contest_graphics_source_incomplete"), { status: 409 });
  }
  const sourceRecordId = `poetryplease:contest:${program.id}:${submission.id}`;
  return {
    graphicsRequestId: `weaver:contest:${sha256(sourceRecordId).slice(0, 32)}`,
    sourceSystem: "poetry_please_contest",
    sourceStatus: "needs_graphics",
    contentType: "QI",
    imageType: "QI",
    sourcePayload: {
      submissionId: submission.id,
      programId: program.id,
      recordId: sourceRecordId,
      author,
      poemTitle: normalizeText(submission.title),
      // Weaver/P.I.G. use bookTitle to group queues. This is a contest label;
      // the return adapter keeps the published record's actual book empty.
      bookTitle: normalizeText(program.name),
      quoteText,
      contentType: "QI",
      imageType: "QI",
      releaseCatalog: "Contest",
      sourceEvent: normalizeText(program.sourceEvent || program.name),
      sourceEventLabel: normalizeText(program.sourceEventLabel || program.name),
      outcome: submission.contestOutcomeStatus,
      notes: "Selected contest piece: use the complete supplied text and author credit. The queue group is a contest, not a book. Preserve the supplied title; a blank title was intentionally not supplied. Return through Weaver graphics QC and the existing Poetry Please import.",
    },
  };
}

export async function prepareContestGraphicReturn(item) {
  const requestId = normalizeText(item.sourceRequestId);
  if (!requestId) return item;
  const matches = await db.collection(COLLECTIONS.contentSubmissions)
    .where("contestGraphicsRequestId", "==", requestId).limit(2).get();
  if (!matches.size) return item;
  if (matches.size !== 1) throw new Error("ambiguous_contest_graphics_request");
  const doc = matches.docs[0];
  const submission = doc.data();
  const source = submission.contestGraphicsRequest?.sourcePayload;
  if (!source || source.submissionId !== doc.id || source.programId !== submission.submissionProgramId
      || submission.contestSubmission !== true || submission.contestArchived === true
      || !["winner", "circle"].includes(submission.contestOutcomeStatus)
      || normalizeText(item.imageType).toUpperCase() !== "QI") {
    throw new Error("contest_graphics_return_identity_mismatch");
  }
  const contentId = `PP-CONTEST-QI-${doc.id}`;
  return {
    ...item,
    docId: contentId, imageId: contentId, contentId,
    sourceSubmissionId: doc.id,
    sourceProgramId: source.programId,
    sourceRecordId: source.recordId,
    author: source.author,
    title: source.poemTitle,
    book: "", bookShortener: "", bookLink: "",
    releaseCatalog: source.releaseCatalog,
    sourceEvent: source.sourceEvent,
    sourceEventLabel: source.sourceEventLabel,
  };
}

// Staff "Send to graphics": dispatches every selected winner/circle poem that has not been sent yet.
app.post(getBoth("/admin/contestGraphicsSend"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  const snap = await db.collection(COLLECTIONS.contentSubmissions).where("submissionProgramId", "==", programId).get();
  const selected = snap.docs.filter((doc) => doc.data()?.contestSubmission === true && doc.data()?.contestArchived !== true &&
    ["winner", "circle"].includes(doc.data()?.contestOutcomeStatus) &&
    !["queued", "imported"].includes(doc.data()?.contestGraphicsStatus)).map((doc) => doc.id).sort();
  if (req.body?.commit !== true) return res.json({ ok: true, programId, toSendCount: selected.length, submissionIds: selected });
  const results = [];
  for (const submissionId of selected) {
    const { code, body } = await dispatchContestGraphics(programId, submissionId);
    results.push({ submissionId, ok: code === 200, status: body.status || (body.alreadyDispatched ? "queued" : ""), error: body.error || "" });
  }
  res.json({ ok: true, programId, sentCount: results.filter((row) => row.ok).length,
    failedCount: results.filter((row) => !row.ok).length, results });
});

app.post(getBoth("/internal/contestGraphicsHandoff"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  const programId = normalizeText(req.body?.programId);
  const submissionId = normalizeText(req.body?.submissionId);
  if (!programId || !submissionId || submissionId.includes("/")) {
    return res.status(400).json({ error: "missing_contest_graphics_target" });
  }
  const { code, body } = await dispatchContestGraphics(programId, submissionId);
  return res.status(code).json(body);
});

// Sends one selected (winner/circle, unarchived) submission to Weaver's graphics queue.
// Idempotent: a queued or imported submission is never sent twice, and a retry reuses the frozen payload.
async function dispatchContestGraphics(programId, submissionId) {
  const ref = db.collection(COLLECTIONS.contentSubmissions).doc(submissionId);
  try {
    const [programSnap, entrantSnap] = await Promise.all([
      db.collection(COLLECTIONS.submissionPrograms).doc(programId).get(),
      db.collection(COLLECTIONS.submissionEntrants).doc(submissionId).get(),
    ]);
    if (!programSnap.exists || !entrantSnap.exists) return { code: 404, body: { error: "contest_source_not_found" } };
    const reserved = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw Object.assign(new Error("submission_not_found"), { status: 404 });
      const submission = { ...snap.data(), id: snap.id };
      const prepared = buildContestGraphicsRequest({ ...programSnap.data(), id: programId }, submission, entrantSnap.data());
      if (submission.contestGraphicsRequestId && ["queued", "imported"].includes(submission.contestGraphicsStatus)) {
        return { alreadyDispatched: true, graphicsRequestId: submission.contestGraphicsRequestId };
      }
      if (submission.contestGraphicsStatus === "dispatching" && submission.contestGraphicsLeaseUntilMs > Date.now()) {
        throw Object.assign(new Error("contest_graphics_dispatch_in_progress"), { status: 409 });
      }
      // Retain the original payload on a timed-out retry, even if source text
      // was edited in the meantime. Weaver canonicalizes this identity itself.
      const request = submission.contestGraphicsRequest || prepared;
      tx.set(ref, {
        contestGraphicsRequest: request,
        contestGraphicsStatus: "dispatching",
        contestGraphicsLeaseUntilMs: Date.now() + 90000,
      }, { merge: true });
      return { request };
    });
    if (reserved.alreadyDispatched) return { code: 200, body: { ok: true, programId, submissionId, ...reserved } };
    try {
      const response = await fetch("https://weaver-912447899335.us-central1.run.app/graphics-handoff/requests", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": POETRY_PLEASE_API_KEY_SECRET.value() },
        body: JSON.stringify({ requests: [reserved.request] }),
        signal: AbortSignal.timeout(45000),
      });
      const body = await response.json();
      const record = body.records?.[0];
      if (!response.ok || body.ok !== true || body.records?.length !== 1 || !record?.graphicsRequestId
          || record.contentType !== "QI" || record.handoffStatus === "blocked"
          || record.sourcePayload?.submissionId !== submissionId || record.sourcePayload?.programId !== programId
          || record.sourcePayload?.quoteText !== reserved.request.sourcePayload.quoteText) {
        throw new Error("weaver_contest_graphics_invalid_receipt");
      }
      await ref.set({
        contestGraphicsRequestId: record.graphicsRequestId,
        contestGraphicsStatus: "queued",
        contestGraphicsQueuedAt: FieldValue.serverTimestamp(),
        contestGraphicsLeaseUntilMs: 0,
        contestGraphicsError: "",
      }, { merge: true });
      return { code: 200, body: { ok: true, programId, submissionId, graphicsRequestId: record.graphicsRequestId, status: "queued" } };
    } catch (error) {
      await ref.set({ contestGraphicsStatus: "dispatch_failed", contestGraphicsLeaseUntilMs: 0,
        contestGraphicsError: error.message }, { merge: true });
      throw error;
    }
  } catch (error) {
    return { code: error.status || 502, body: { error: error.message || "contest_graphics_dispatch_failed" } };
  }
}

async function importWeaverGraphicsPayload(rawPayload, defaultImageType, actor = {}) {
  const sourceRecords = flattenWeaverGraphicsRecords(rawPayload);
  const eligibleRecords = sourceRecords.filter((record) => shouldImportWeaverGraphicRecord(record, { defaultImageType }));
  const mappedItems = [];
  const contestSkipped = [];
  for (const item of buildWeaverGraphicsImportItems(rawPayload, { defaultImageType })) {
    const resolved = await resolveWeaverGraphicIdentity(item);
    try {
      mappedItems.push(await prepareContestGraphicReturn(resolved));
    } catch (err) {
      // A contest poem taken out of the circle (or archived) after it was sent: skip just this graphic.
      if (!["contest_graphics_return_identity_mismatch", "ambiguous_contest_graphics_request"].includes(err.message)) throw err;
      console.warn("contest_graphic_return_skipped", JSON.stringify({ sourceRequestId: resolved.sourceRequestId, reason: err.message }));
      contestSkipped.push({ ok: false, id: normalizeText(resolved.docId || resolved.sourceRequestId), error: err.message });
    }
  }
  const { acceptedItems, duplicateItems } = await buildWeaverGraphicsDuplicatePlan(mappedItems);

  if (!mappedItems.length && !contestSkipped.length) {
    const err = new Error("no_importable_weaver_records");
    err.status = 400;
    throw err;
  }

  const results = [...contestSkipped];
  const promotedDuplicateItems = [];
  const capturedDuplicateItems = [];
  duplicateItems.forEach((item) => {
    const isFpi = normalizeText(item.imageType).toUpperCase() === "FPI";
    const primaryIsDifferentType = normalizeText(item.primaryImageType).toUpperCase() !== "FPI";
    const primaryIsTemporaryPigId = normalizeKey(item.primaryImageId).startsWith("pig-");
    const canPromoteFpiDuplicate = ["driveLink", "imageUrl", "sourceCompletionId"].includes(item.duplicateMatchType);
    if (isFpi && canPromoteFpiDuplicate && (primaryIsDifferentType || primaryIsTemporaryPigId)) {
      promotedDuplicateItems.push({
        ...item,
        imageUrl: item.primaryImageUrl || item.imageUrl,
        remoteIngestMode: item.primaryImageUrl ? "preserve_image_url" : "",
        // Deliberately replaces the matched copy, so the import duplicate guard must let it through.
        allowDuplicate: true,
      });
      return;
    }
    capturedDuplicateItems.push(item);
  });

  for (const item of [...acceptedItems, ...promotedDuplicateItems].slice(0, 500)) {
    try {
      const result = await upsertContentLibraryItem("graphics", item, actor);
      if (item.sourceSubmissionId) {
        await db.collection(COLLECTIONS.contentSubmissions).doc(item.sourceSubmissionId).set({
          contestGraphicsStatus: "imported",
          contestGraphicsContentId: result.item.id,
          contestGraphicsAssetUrl: result.item.imageUrl || "",
          contestGraphicsCompletionId: item.sourceCompletionId || "",
          contestGraphicsImportedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
      results.push({
        ok: true,
        id: result.item?.id || "",
        created: !!result.created,
        ...(result.item?.assetSet ? { assetCount: result.item.assetSet.length, assetSet: result.item.assetSet } : {}),
        promotedDuplicate: promotedDuplicateItems.includes(item),
        duplicateOfImageId: item.primaryImageId || "",
      });
    } catch (err) {
      results.push({
        ok: false,
        id: deriveContentDocId("graphics", item) || "",
        error: err.message || "import_failed",
        ...(err.duplicateOf ? { duplicateOf: err.duplicateOf } : {}),
      });
    }
  }

  let capturedDuplicateCount = 0;
  for (const duplicate of capturedDuplicateItems.slice(0, 500)) {
    const capture = await createContentDuplicateForItem(duplicate, {
      imageId: duplicate.primaryImageId,
      title: duplicate.primaryTitle,
      author: duplicate.primaryAuthor,
      book: duplicate.primaryBook,
      driveLink: duplicate.primaryDriveLink,
    }, actor, {
      source: "weaver_import",
      duplicateMatchType: duplicate.duplicateMatchType,
      duplicateFingerprint: duplicate.duplicateFingerprint,
      note: "Captured as a duplicate during the Weaver -> Poetry Please import pipeline.",
    });
    if (capture.ok) {
      capturedDuplicateCount += 1;
    }
  }

  const createdCount = results.filter((row) => row.ok && row.created).length;
  const updatedCount = results.filter((row) => row.ok && !row.created).length;
  const errorCount = results.filter((row) => !row.ok).length;
  if (createdCount || updatedCount) {
    await invalidateContentCache("content_weaver_import:graphics");
    await invalidateScoreboardSnapshot("content_weaver_import:graphics");
  }

  return {
    ok: true,
    sourceCount: sourceRecords.length,
    eligibleCount: eligibleRecords.length,
    mappedCount: mappedItems.length,
    duplicateCount: duplicateItems.length,
    promotedDuplicateCount: promotedDuplicateItems.length,
    capturedDuplicateCount,
    createdCount,
    updatedCount,
    errorCount,
    results,
    duplicateItems: capturedDuplicateItems,
    promotedDuplicateItems: promotedDuplicateItems.map((item) => ({
      imageId: item.imageId,
      duplicateOfImageId: item.primaryImageId,
      duplicateMatchType: item.duplicateMatchType,
    })),
  };
}

function flattenWeaverExcerptRecords(rawPayload) {
  if (Array.isArray(rawPayload)) return rawPayload;
  if (Array.isArray(rawPayload?.records)) return rawPayload.records;
  if (Array.isArray(rawPayload?.items)) return rawPayload.items;
  if (Array.isArray(rawPayload?.excerpts)) return rawPayload.excerpts;
  return rawPayload && typeof rawPayload === "object" ? [rawPayload] : [];
}

function resolveExcerptBookShortener(item = {}) {
  const explicit = sanitizeDocIdSegment(item.bookShortener);
  if (explicit) return explicit.toUpperCase();
  return sanitizeDocIdSegment(resolveCanonicalCatalogMetadata(item).bookShortener || "").toUpperCase();
}

function buildWeaverExcerptImportItem(record = {}) {
  const sourceRecordId = normalizeText(record.sourceRecordId || record.excerptHash || record.recordId || record.id || record.ledgerId);
  return {
    imageType: "EXC",
    sourceSystem: normalizeText(record.sourceSystem || "weaver"),
    sourceRecordId,
    excerptHash: normalizeText(record.excerptHash || sourceRecordId),
    sourceUrl: normalizeText(record.sourceUrl || record.weaverUrl || record.url),
    // sourceContentId is the canonical Poetry Please VV ID. The remaining
    // sourceVideo fields preserve Weaver provenance for approved EXC imports.
    sourceContentId: normalizeText(record.sourceContentId || record.canonicalVideoId || ""),
    sourceVideoRecordId: normalizeText(record.sourceVideoRecordId),
    sourceVideoFileId: normalizeText(record.sourceVideoFileId),
    sourceVideoUrl: normalizeText(record.sourceVideoUrl),
    author: normalizeText(record.author),
    book: normalizeText(record.book || record.bookTitle),
    title: normalizeText(record.poem || record.poemTitle || record.title),
    poem: normalizeText(record.poem || record.poemTitle || record.title),
    excerpt: normalizeText(record.excerpt || record.excerptText || record.text),
    normalizedExcerpt: normalizeText(record.normalizedExcerpt),
    pageNumber: normalizeText(record.pageNumber),
    bookShortener: normalizeText(record.bookShortener),
    bookLink: normalizeText(record.bookLink),
    releaseCatalog: normalizeText(record.releaseCatalog),
    sourceEvent: normalizeText(record.sourceEvent),
    sourceEventLabel: normalizeText(record.sourceEventLabel),
    driveLink: normalizeText(record.driveLink),
    approvedAt: normalizeText(record.approvedAt),
    sourceUpdatedAt: normalizeText(record.updatedAt),
  };
}

function assignCanonicalExcerptIds(items = []) {
  const grouped = new Map();
  items.forEach((item, index) => {
    const bookShortener = resolveExcerptBookShortener(item);
    if (!item.book || !bookShortener || !item.poem) return;
    const key = `${bookShortener}|${slugify(item.poem)}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push({ item, index, bookShortener });
  });

  grouped.forEach((entries) => {
    entries.forEach(({ item, bookShortener }, idx) => {
      const baseId = `${bookShortener}-EXC-${slugify(item.poem)}`.toUpperCase();
      const docId = entries.length > 1 ? `${baseId}-${idx + 1}` : baseId;
      item.docId = docId;
      item.imageId = docId;
      item.imageID = docId;
      item.bookShortener = bookShortener;
    });
  });
  return items;
}

function isWeaverExcerptImportType(value = "") {
  const normalized = normalizeKey(value);
  return normalized === "exc" || normalized === "excerpt" || normalized === "excerpts";
}

function isWeaverFullPoemImportType(value = "") {
  const normalized = normalizeKey(value);
  return normalized === "fp" || normalized === "fullpoem" || normalized === "fullpoems";
}

function looksLikeDirectWeaverExcerptPayload(body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  return !!(
    body.excerpt
    || body.excerptText
    || body.text
    || body.normalizedExcerpt
    || body.excerptHash
    || body.poemTitle
  );
}

function looksLikeDirectWeaverGraphicPayload(body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  return !!firstNonEmpty(
    body.driveLink,
    body.assetLinkUrl,
    body.assetUrl,
    body.publicUrl,
    body.storageUrl,
    body.imageUrl,
    body.url
  );
}

function buildWeaverFullPoemImportItem(record = {}) {
  const sourceRecordId = normalizeText(record.sourceRecordId || record.recordId || record.id || record.ledgerId);
  return {
    imageType: "FP",
    sourceSystem: normalizeText(record.sourceSystem || "weaver"),
    sourceRecordId,
    sourceUrl: normalizeText(record.sourceUrl || record.weaverUrl || record.url),
    sourceContentId: normalizeText(record.sourceContentId || record.relatedGraphicId || ""),
    author: normalizeText(record.author),
    book: normalizeText(record.book || record.bookTitle),
    title: normalizeText(record.poem || record.poemTitle || record.title),
    excerpt: normalizeText(record.excerpt || record.excerptText || record.text),
    pageNumber: normalizeText(record.pageNumber),
    bookShortener: normalizeText(record.bookShortener),
    bookLink: normalizeText(record.bookLink),
    releaseCatalog: normalizeText(record.releaseCatalog),
    sourceEvent: normalizeText(record.sourceEvent),
    sourceEventLabel: normalizeText(record.sourceEventLabel),
    driveLink: normalizeText(record.driveLink),
    approvedAt: normalizeText(record.approvedAt),
    sourceUpdatedAt: normalizeText(record.updatedAt),
  };
}

async function assignPersistentWeaverFullPoemIds(items = []) {
  const usedIds = new Set();
  for (const item of items) {
    const bookShortener = resolveExcerptBookShortener(item);
    if (!bookShortener || !item.title) continue;
    item.bookShortener = bookShortener;

    const sourceRecordId = normalizeText(item.sourceRecordId);
    if (sourceRecordId) {
      const existingBySource = await db.collection(COLLECTIONS.fullPoems)
        .where("sourceRecordId", "==", sourceRecordId)
        .limit(1)
        .get();
      if (!existingBySource.empty) {
        item.docId = existingBySource.docs[0].id;
        item.imageId = item.docId;
        item.imageID = item.docId;
        usedIds.add(item.docId);
        continue;
      }
    }

    const baseId = `${sanitizeDocIdSegment(bookShortener)}-FP-${slugify(item.title)}`.toUpperCase();
    let nextId = baseId;
    let index = 1;
    while (usedIds.has(nextId)) {
      index += 1;
      nextId = `${baseId}-${index}`;
    }
    item.docId = nextId;
    item.imageId = nextId;
    item.imageID = nextId;
    usedIds.add(nextId);
  }
  return items;
}

async function assignPersistentWeaverExcerptIds(items = []) {
  const usedIds = new Set();
  for (const item of items) {
    const booklessVideo = !item.book && !!item.sourceRecordId && !!item.sourceContentId && !!item.sourceVideoFileId;
    if (booklessVideo) {
      const videoId = normalizeText(item.sourceContentId);
      if (sanitizeDocIdSegment(videoId) !== videoId) continue;
      const videoSnap = await db.collection(COLLECTIONS.videos).doc(videoId).get();
      if (!videoSnap.exists) continue;

      const existingBySource = await db.collection(COLLECTIONS.excerpts)
        .where("sourceRecordId", "==", normalizeText(item.sourceRecordId))
        .limit(1)
        .get();
      const docId = existingBySource.empty
        ? `WEAVER-VEX-${sha256(item.sourceRecordId).slice(0, 24)}`.toUpperCase()
        : existingBySource.docs[0].id;
      item.docId = docId;
      item.imageId = docId;
      item.imageID = docId;
      usedIds.add(docId);
      continue;
    }
    if (!item.docId || !item.bookShortener || !item.poem) continue;

    const sourceRecordId = normalizeText(item.sourceRecordId);
    const excerptHash = normalizeText(item.excerptHash);
    const sourceField = sourceRecordId ? "sourceRecordId" : (excerptHash ? "excerptHash" : "");
    const sourceValue = sourceRecordId || excerptHash;
    if (sourceField && sourceValue) {
      const existingBySource = await db.collection(COLLECTIONS.excerpts)
        .where(sourceField, "==", sourceValue)
        .limit(1)
        .get();
      if (!existingBySource.empty) {
        item.docId = existingBySource.docs[0].id;
        item.imageId = item.docId;
        item.imageID = item.docId;
        usedIds.add(item.docId);
        continue;
      }
    }

    const baseId = `${sanitizeDocIdSegment(item.bookShortener)}-EXC-${slugify(item.poem)}`.toUpperCase();
    const requestedId = sanitizeDocIdSegment(item.docId).toUpperCase();
    const suffixMatch = requestedId.match(/-(\d+)$/);
    let nextId = requestedId || baseId;
    let index = suffixMatch ? Number(suffixMatch[1]) : 1;
    while (usedIds.has(nextId) || (await db.collection(COLLECTIONS.excerpts).doc(nextId).get()).exists) {
      index += 1;
      nextId = `${baseId}-${index}`;
    }
    item.docId = nextId;
    item.imageId = nextId;
    item.imageID = nextId;
    usedIds.add(nextId);
  }
  return items;
}

async function linkWeaverVideoExcerptOccurrence(item, canonicalExcerpt) {
  const sourceRecordId = normalizeText(item.sourceRecordId);
  const canonicalVideoId = normalizeText(item.sourceContentId);
  const occurrenceId = sha256(sourceRecordId);
  const occurrenceRef = db.collection(COLLECTIONS.excerptVideoOccurrences).doc(occurrenceId);
  const excerptRef = db.collection(COLLECTIONS.excerpts).doc(canonicalExcerpt.id);
  const videoRef = db.collection(COLLECTIONS.videos).doc(canonicalVideoId);

  await db.runTransaction(async (transaction) => {
    const [occurrenceSnap, excerptSnap, videoSnap] = await Promise.all([
      transaction.get(occurrenceRef),
      transaction.get(excerptRef),
      transaction.get(videoRef),
    ]);
    if (!excerptSnap.exists || !videoSnap.exists ||
        buildExcerptFingerprint(excerptSnap.data()?.excerpt) !== buildExcerptFingerprint(item.excerpt)) {
      throw new Error("video_excerpt_link_target_changed");
    }
    if (occurrenceSnap.exists) {
      const prior = occurrenceSnap.data() || {};
      if (prior.sourceRecordId !== sourceRecordId ||
          prior.canonicalExcerptId !== canonicalExcerpt.id ||
          prior.canonicalVideoId !== canonicalVideoId) {
        throw new Error("video_excerpt_occurrence_conflict");
      }
    }
    transaction.set(occurrenceRef, {
      sourceSystem: "weaver",
      sourceRecordId,
      canonicalExcerptId: canonicalExcerpt.id,
      canonicalVideoId,
      sourceVideoRecordId: normalizeText(item.sourceVideoRecordId),
      sourceVideoFileId: normalizeText(item.sourceVideoFileId),
      sourceVideoUrl: normalizeText(item.sourceVideoUrl),
      sourceEvent: normalizeText(item.sourceEvent),
      sourceEventLabel: normalizeText(item.sourceEventLabel),
      excerptFingerprint: buildExcerptFingerprint(item.excerpt),
      updatedAt: FieldValue.serverTimestamp(),
      ...(!occurrenceSnap.exists ? { createdAt: FieldValue.serverTimestamp() } : {}),
    }, { merge: true });
    transaction.set(excerptRef, {
      weaverVideoOccurrenceIds: FieldValue.arrayUnion(occurrenceId),
    }, { merge: true });
    transaction.set(videoRef, {
      weaverLinkedExcerptIds: FieldValue.arrayUnion(canonicalExcerpt.id),
    }, { merge: true });
  });

  return {
    ok: true,
    id: canonicalExcerpt.id,
    canonicalExcerptId: canonicalExcerpt.id,
    canonicalVideoId,
    videoOccurrenceId: occurrenceId,
    sourceRecordId,
    linkedExisting: true,
    created: false,
  };
}

async function findCanonicalExcerptForVideoOccurrence(item) {
  const fingerprint = buildExcerptFingerprint(item.excerpt);
  const indexedSnap = await db.collection(COLLECTIONS.excerpts)
    .where("excerptFingerprint", "==", fingerprint).limit(2).get();
  if (indexedSnap.docs.length > 1) throw new Error("ambiguous_video_excerpt_match");
  if (indexedSnap.docs.length === 1) return indexedSnap.docs[0];

  // Older EXC rows may not have excerptFingerprint yet.
  const excerptSnap = await db.collection(COLLECTIONS.excerpts).get();
  const legacyMatches = excerptSnap.docs.filter((doc) =>
    buildExcerptFingerprint(doc.data()?.excerpt) === fingerprint);
  if (legacyMatches.length > 1) throw new Error("ambiguous_video_excerpt_match");
  return legacyMatches[0] || null;
}

async function importWeaverExcerptsPayload(rawPayload, actor = {}) {
  const sourceRecords = flattenWeaverExcerptRecords(rawPayload);
  const mappedItems = await assignPersistentWeaverExcerptIds(
    assignCanonicalExcerptIds(sourceRecords.map(buildWeaverExcerptImportItem))
  );
  const importableItems = mappedItems.filter((item) => item.docId && item.author && item.poem && item.excerpt &&
    (item.book || (item.sourceRecordId && item.sourceContentId && item.sourceVideoFileId)));
  if (!importableItems.length) {
    const err = new Error("no_importable_weaver_excerpt_records");
    err.status = 400;
    throw err;
  }

  const results = [];
  for (const item of importableItems.slice(0, 500)) {
    try {
      if (!item.book && item.sourceRecordId && item.sourceContentId && item.sourceVideoFileId) {
        const canonicalExcerpt = await findCanonicalExcerptForVideoOccurrence(item);
        if (canonicalExcerpt) {
          results.push(await linkWeaverVideoExcerptOccurrence(item, canonicalExcerpt));
          continue;
        }
      }
      const result = await upsertContentLibraryItem("excerpts", item, actor);
      const id = result.item?.id || item.docId;
      results.push({
        ok: true, id, created: !!result.created,
        sourceRecordId: item.sourceRecordId,
        canonicalExcerptId: id,
        canonicalVideoId: item.sourceContentId,
      });
    } catch (err) {
      results.push({
        ok: false,
        id: deriveContentDocId("excerpts", item) || item.docId || "",
        error: err.message || "import_failed",
        ...(err.duplicateOf ? { duplicateOf: err.duplicateOf } : {}),
      });
    }
  }

  const createdCount = results.filter((row) => row.ok && row.created).length;
  const updatedCount = results.filter((row) => row.ok && !row.created).length;
  const errorCount = results.filter((row) => !row.ok).length;
  if (createdCount || updatedCount) {
    await invalidateContentCache("content_weaver_import:excerpts");
    await invalidateScoreboardSnapshot("content_weaver_import:excerpts");
  }

  return {
    ok: true,
    sourceCount: sourceRecords.length,
    eligibleCount: importableItems.length,
    mappedCount: importableItems.length,
    createdCount,
    updatedCount,
    errorCount,
    results,
  };
}

async function importWeaverFullPoemsPayload(rawPayload, actor = {}) {
  const sourceRecords = flattenWeaverExcerptRecords(rawPayload);
  const mappedItems = await assignPersistentWeaverFullPoemIds(sourceRecords.map(buildWeaverFullPoemImportItem));
  const importableItems = mappedItems.filter((item) => item.docId && item.author && item.book && item.title && item.excerpt);
  if (!importableItems.length) {
    const err = new Error("no_importable_weaver_full_poem_records");
    err.status = 400;
    throw err;
  }

  const results = [];
  for (const item of importableItems.slice(0, 500)) {
    try {
      const result = await upsertContentLibraryItem("fullpoems", item, actor);
      results.push({ ok: true, id: result.item?.id || item.docId, created: !!result.created });
    } catch (err) {
      results.push({
        ok: false,
        id: deriveContentDocId("fullpoems", item) || item.docId || "",
        error: err.message || "import_failed",
        ...(err.duplicateOf ? { duplicateOf: err.duplicateOf } : {}),
      });
    }
  }

  const createdCount = results.filter((row) => row.ok && row.created).length;
  const updatedCount = results.filter((row) => row.ok && !row.created).length;
  const errorCount = results.filter((row) => !row.ok).length;
  if (createdCount || updatedCount) {
    await invalidateContentCache("content_weaver_import:fullpoems");
    await invalidateScoreboardSnapshot("content_weaver_import:fullpoems");
  }

  return {
    ok: true,
    sourceCount: sourceRecords.length,
    eligibleCount: importableItems.length,
    mappedCount: importableItems.length,
    createdCount,
    updatedCount,
    errorCount,
    results,
  };
}

export function resolveCatalogSyncBookRecord(book = "") {
  const key = normalizeCatalogLookupKey(book);
  // The legacy import lookup collapses these editions. Keep its behavior out
  // of source sync, without relabeling existing public content or imports.
  if (key === "the future" || key === "the future limited edition") {
    const limited = key === "the future limited edition";
    const row = BOOK_CATALOG_LOOKUP_ROWS.find(row => row.bookShortener === (limited ? "TFLE" : "TF"));
    return row ? { ...row, title: limited ? "The Future: Limited Edition" : "The Future" } : null;
  }
  return resolveCatalogBookRecord({ book });
}

export function catalogSyncEditionConflicts(existing = [], record = {}) {
  if (record.bookShortener !== "TFLE") return [];
  return existing.filter(row => row.bookShortener === "TFLE"
    && normalizeCatalogLookupKey(row.book) !== normalizeCatalogLookupKey(record.title));
}

export function planCatalogKeyMappings(existing, poems, mappings, record) {
  if (!Array.isArray(mappings) || !mappings.length || mappings.length > 2) throw new Error("invalid_key_mappings");
  const ids = new Set(), keys = new Set();
  return mappings.map(mapping => {
    if (!mapping || typeof mapping.id !== "string" || !mapping.id || mapping.id.includes("/")
      || typeof mapping.poemKey !== "string" || !/^BPP-\d{5}$/.test(mapping.poemKey)
      || mapping.expectedPoemKey !== "" || typeof mapping.expectedTitle !== "string"
      || typeof mapping.catalogTitle !== "string"
      || !/^[a-f0-9]{64}$/.test(mapping.expectedTextHash || "")
      || !/^[a-f0-9]{64}$/.test(mapping.sourceTextHash || "")
      || ids.has(mapping.id) || keys.has(mapping.poemKey)) throw new Error("invalid_key_mappings");
    ids.add(mapping.id); keys.add(mapping.poemKey);
    const rows = existing.filter(row => row.id === mapping.id);
    const sources = poems.filter(poem => poem.poem_key === mapping.poemKey);
    const row = rows[0], poem = sources[0];
    if (rows.length !== 1 || sources.length !== 1 || row.catalogRetired === true
      || row.book !== record.title || row.author !== record.author
      || row.title !== mapping.expectedTitle
      || sha256(String(row.excerpt || "")) !== mapping.expectedTextHash
      || (normalizeText(row.poemKey) && row.poemKey !== mapping.poemKey)
      || poem.title !== mapping.catalogTitle
      || sha256(String(poem.served_text || poem.cleaned_text || poem.text || "")) !== mapping.sourceTextHash
      || existing.some(other => other.id !== row.id && other.catalogRetired !== true && other.poemKey === mapping.poemKey)) {
      throw new Error("catalog_key_mapping_conflict");
    }
    return { ...mapping, book: row.book, author: row.author, alreadyCurrent: row.poemKey === mapping.poemKey };
  });
}

export async function applyCatalogKeyMapping(update) {
  const ref = db.collection(COLLECTIONS.fullPoems).doc(update.id);
  return db.runTransaction(async tx => {
    const [doc, owners] = await Promise.all([
      tx.get(ref), tx.get(db.collection(COLLECTIONS.fullPoems).where("poemKey", "==", update.poemKey)),
    ]);
    const row = doc.data() || {};
    if (!doc.exists || row.catalogRetired === true || row.book !== update.book || row.author !== update.author
      || row.title !== update.expectedTitle || sha256(String(row.excerpt || "")) !== update.expectedTextHash
      || (normalizeText(row.poemKey) && row.poemKey !== update.poemKey)
      || owners.docs.some(owner => owner.id !== update.id && owner.data()?.catalogRetired !== true)) {
      throw new Error("content_changed_refresh_first");
    }
    if (row.poemKey === update.poemKey) return { alreadyCurrent: true };
    tx.update(ref, { poemKey: update.poemKey, poemKeySource: "catalog_reviewed_identity_mapping",
      poemKeyConfidence: 1, updatedAt: FieldValue.serverTimestamp(), updatedBy: "catalog-sync" });
    return { alreadyCurrent: false };
  });
}

export function planExistingCatalogFullPoemUpdates(existing = [], poems = []) {
  const existingByTitle = new Map();
  const poemsByTitle = new Map();
  const existingByKey = new Map();
  const poemsByKey = new Map();
  const active = existing.filter(row => row.catalogRetired !== true);
  for (const [rows, groups, keys, keyField] of [[active, existingByTitle, existingByKey, "poemKey"], [poems, poemsByTitle, poemsByKey, "poem_key"]]) {
    for (const row of rows) {
      const key = normalizeCatalogLookupKey(row.title);
      groups.set(key, [...(groups.get(key) || []), row]);
      const poemKey = normalizeText(row[keyField]);
      if (poemKey) keys.set(poemKey, [...(keys.get(poemKey) || []), row]);
    }
  }
  const updates = [];
  const skipped = [];
  for (const row of active) {
    const key = normalizeCatalogLookupKey(row.title);
    const rowKey = normalizeText(row.poemKey);
    const matches = (rowKey ? poemsByKey.get(rowKey) : poemsByTitle.get(key)) || [];
    if (rowKey) {
      if ((existingByKey.get(rowKey) || []).length !== 1 || matches.length > 1) {
        skipped.push({ id: row.id, reason: "ambiguous_poem_key" });
        continue;
      }
      if (!matches.length) {
        skipped.push({ id: row.id, reason: "missing_or_conflicting_catalog_key" });
        continue;
      }
    } else if ((existingByTitle.get(key) || []).length !== 1 || matches.length !== 1) {
      skipped.push({ id: row.id, reason: matches.length ? "ambiguous_title" : "unmatched_title" });
      continue;
    }
    const poem = matches[0];
    const excerpt = normalizeText(poem.served_text || poem.cleaned_text || poem.text);
    if (!excerpt || !normalizeText(poem.poem_key)
      || (!rowKey && ((existingByKey.get(poem.poem_key) || []).length
        || (poemsByKey.get(poem.poem_key) || []).length !== 1))) {
      skipped.push({ id: row.id, reason: "missing_or_conflicting_catalog_key" });
      continue;
    }
    if (String(row.excerpt || "") === excerpt) continue;
    updates.push({
      id: row.id,
      book: row.book,
      title: row.title,
      expectedExcerpt: String(row.excerpt || ""),
      excerpt,
      poemKey: poem.poem_key,
    });
  }
  return { updates, skipped };
}

export async function applyCatalogFullPoemTextUpdate(update, authorVoteUserIds, options = {}) {
  const contentRef = db.collection(COLLECTIONS.fullPoems).doc(update.id);
  return db.runTransaction(async (tx) => {
    const [content, flags, votes, repairs] = await Promise.all([
      tx.get(contentRef),
      tx.get(db.collection(COLLECTIONS.contentFlags).where("imageId", "==", update.id)),
      tx.get(db.collection(COLLECTIONS.votes).where("imageId", "==", update.id)),
      tx.get(db.collection(COLLECTIONS.contentRepairRequests).where("imageId", "==", update.id)),
    ]);
    const current = content.data() || {};
    if (!content.exists || current.catalogRetired === true || current.book !== update.book || current.title !== update.title
      || String(current.excerpt || "") !== update.expectedExcerpt
      || (current.poemKey && current.poemKey !== update.poemKey)) {
      throw new Error("content_changed_refresh_first");
    }
    const pendingFlags = options.preserveReviews ? [] : flags.docs.filter((doc) => doc.data()?.status === "pending"
      && (!options.resolveFlagIds || options.resolveFlagIds.includes(doc.id)));
    const authorVotes = options.preserveReviews ? [] : votes.docs.filter((doc) => isActiveAuthorVote(doc.data(), authorVoteUserIds));
    const sourceRepairs = options.preserveReviews ? [] : repairs.docs.filter((doc) => {
      const row = doc.data() || {};
      return row.contentType === "FP" && row.originalCollection === COLLECTIONS.fullPoems
        && row.status !== "resolved" && !row.replacementAssetId && !row.replacementAssetLink;
    });
    if (pendingFlags.length + authorVotes.length + sourceRepairs.length > 450) {
      throw new Error("too_many_reviews_to_reopen");
    }
    const now = FieldValue.serverTimestamp();
    const note = "Source text corrected from the published Catalog.";
    const actor = { uid: "catalog-sync", email: "catalog-sync@poetryplease.org" };
    tx.update(contentRef, {
      excerpt: update.excerpt,
      poemKey: update.poemKey,
      poemKeySource: "catalog_full_poem_sync",
      poemKeyConfidence: 1,
      updatedAt: now,
      updatedBy: actor.uid,
    });
    for (const flag of pendingFlags) {
      tx.set(flag.ref, {
        status: "resolved", resolution: "updated", repairStatus: "resolved",
        currentExcerpt: update.excerpt, reviewNote: note,
        reviewedBy: actor.uid, reviewedAt: now,
        moderationHistory: FieldValue.arrayUnion(buildFlagHistoryEntry("text_corrected", actor, note)),
      }, { merge: true });
    }
    for (const vote of authorVotes) {
      tx.update(vote.ref, {
        supersededAt: now, supersededReason: "content_corrected",
        supersededByCatalogPoemKey: update.poemKey,
      });
    }
    for (const repair of sourceRepairs) {
      tx.update(repair.ref, {
        status: "resolved", statusNote: note, resolvedAt: now, updatedAt: now,
        history: FieldValue.arrayUnion({ action: "source_text_corrected", actor: actor.uid,
          note, at: new Date().toISOString() }),
      });
    }
    if (authorVotes.length) {
      tx.set(db.collection(COLLECTIONS.systemState).doc(RATINGS_SNAPSHOT_DOC_ID), {
        invalidatedAt: now,
      }, { merge: true });
    }
    return { resolvedFlagCount: pendingFlags.length, supersededVoteCount: authorVotes.length,
      resolvedRepairIds: sourceRepairs.map((doc) => doc.id) };
  });
}

app.post(getBoth("/internal/catalogFullPoemSync"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  try {
    const requestedBook = normalizeText(req.body?.book);
    const apply = req.body?.apply === true;
    const updateExisting = req.body?.updateExisting === true;
    const addMissing = req.body?.addMissing !== false;
    const reviewOptions = { preserveReviews: req.body?.preserveReviews === true };
    if (req.body?.resolveFlagIds !== undefined) {
      if (!Array.isArray(req.body.resolveFlagIds) || req.body.resolveFlagIds.length > 1000
        || req.body.resolveFlagIds.some(id => typeof id !== "string" || !id || id.includes("/"))) {
        return res.status(400).json({ error: "invalid_resolve_flag_ids" });
      }
      reviewOptions.resolveFlagIds = [...new Set(req.body.resolveFlagIds)].sort();
    }
    const catalogRecord = resolveCatalogSyncBookRecord(requestedBook);
    if (!catalogRecord || normalizeText(catalogRecord.entityType || "book") !== "book") {
      return res.status(404).json({ error: "canonical_book_not_found" });
    }
    if (normalizeCatalogLookupKey(catalogRecord.title) === "flee") {
      return res.status(400).json({ error: "fiction_book_not_supported" });
    }

    const allExisting = await getAllFrom(COLLECTIONS.fullPoems);
    const editionConflicts = catalogSyncEditionConflicts(allExisting, catalogRecord);
    if (editionConflicts.length) {
      return res.status(409).json({ error: "catalog_edition_identity_conflict",
        requestedBook, resolvedBook: catalogRecord.title, conflictingExistingCount: editionConflicts.length });
    }
    const poems = await fetchCanonicalPoems(catalogRecord.title);
    if (req.body?.keyMappings !== undefined) {
      if (!updateExisting || addMissing || !reviewOptions.preserveReviews || req.body?.resolveFlagIds !== undefined) {
        return res.status(400).json({ error: "key_mapping_requires_preserved_reviews_and_no_creations" });
      }
      let mappings;
      try { mappings = planCatalogKeyMappings(allExisting, poems, req.body.keyMappings, catalogRecord); }
      catch (err) { return res.status(409).json({ error: err.message }); }
      const planHash = sha256(JSON.stringify({ book: catalogRecord.title, mode: "key_only",
        mappings: mappings.map(({ alreadyCurrent, ...mapping }) => mapping) }));
      if (apply && req.body?.planHash !== planHash) return res.status(409).json({ error: "catalog_update_plan_changed", planHash });
      const results = [];
      if (apply) {
        for (const mapping of mappings) {
          try { results.push({ id: mapping.id, ok: true, ...await applyCatalogKeyMapping(mapping) }); }
          catch (err) { results.push({ id: mapping.id, ok: false, error: err.message }); break; }
        }
        if (results.some(result => result.ok && !result.alreadyCurrent)) {
          await invalidateContentCache("catalog_key_mapping");
          await invalidateScoreboardSnapshot("catalog_key_mapping");
        }
      }
      return res.json({ ok: !results.some(result => !result.ok), book: catalogRecord.title,
        mode: "key_only", planHash, mappings, results,
        plannedUpdateCount: mappings.filter(mapping => !mapping.alreadyCurrent).length,
        appliedCount: results.filter(result => result.ok && !result.alreadyCurrent).length,
        errorCount: results.filter(result => !result.ok).length });
    }
    const existing = allExisting
      .filter((row) => normalizeCatalogLookupKey(row.book) === normalizeCatalogLookupKey(catalogRecord.title));
    const existingTitleCounts = new Map();
    existing.forEach((row) => {
      const key = normalizeCatalogLookupKey(row.title);
      existingTitleCounts.set(key, (existingTitleCounts.get(key) || 0) + 1);
    });

    const seenTitleCounts = new Map();
    const existingKeys = new Set(existing.map(row => normalizeText(row.poemKey)).filter(Boolean));
    const canonicalTitleCounts = new Map();
    const unkeyedTitleCounts = new Map();
    for (const poem of poems) {
      const title = normalizeCatalogLookupKey(poem.title);
      canonicalTitleCounts.set(title, (canonicalTitleCounts.get(title) || 0) + 1);
    }
    for (const row of existing.filter(row => !normalizeText(row.poemKey))) {
      const title = normalizeCatalogLookupKey(row.title);
      unkeyedTitleCounts.set(title, (unkeyedTitleCounts.get(title) || 0) + 1);
    }
    const missing = [];
    poems.forEach((poem) => {
      const title = normalizeText(poem.title);
      const titleKey = normalizeCatalogLookupKey(title);
      const occurrence = (seenTitleCounts.get(titleKey) || 0) + 1;
      seenTitleCounts.set(titleKey, occurrence);
      if (existingKeys.has(normalizeText(poem.poem_key))) return;
      if (updateExisting ? canonicalTitleCounts.get(titleKey) === 1 && unkeyedTitleCounts.get(titleKey) === 1
        : (existingTitleCounts.get(titleKey) || 0) >= occurrence) return;
      const baseId = `${sanitizeDocIdSegment(catalogRecord.bookShortener)}-FP-${slugify(title)}`.toUpperCase();
      missing.push({
        docId: occurrence > 1 ? `${baseId}-${occurrence}` : baseId,
        imageType: "FP",
        sourceSystem: "button_poetry_catalog",
        sourceRecordId: `catalog-poem:${poem.id}`,
        poemKey: normalizeText(poem.poem_key),
        poemKeySource: "catalog_full_poem_sync",
        poemKeyConfidence: 1,
        author: catalogRecord.author,
        book: catalogRecord.title,
        title,
        excerpt: normalizeText(poem.served_text || poem.cleaned_text || poem.text),
        bookShortener: catalogRecord.bookShortener,
        bookLink: catalogRecord.bookLink,
        releaseCatalog: catalogRecord.releaseCatalog,
      });
    });

    const planned = updateExisting ? planExistingCatalogFullPoemUpdates(existing, poems) : { updates: [], skipped: [] };
    const planHash = sha256(JSON.stringify({ book: catalogRecord.title, updates: planned.updates,
      missing, skippedUpdates: planned.skipped, reviewOptions }));
    if (apply && updateExisting && (planned.skipped.length || (!addMissing && missing.length))) {
      return res.status(409).json({ error: "catalog_matches_require_review", planHash,
        skippedUpdates: planned.skipped, missing: missing.map(row => ({ id: row.docId, title: row.title })) });
    }
    if (apply && updateExisting && req.body?.planHash !== planHash) {
      return res.status(409).json({ error: "catalog_update_plan_changed", planHash });
    }
    const results = [];
    if (apply) {
      const authorVoteUserIds = planned.updates.length ? await getAuthorVoteUserIds() : new Set();
      for (const update of planned.updates) {
        try {
          const reopened = await applyCatalogFullPoemTextUpdate(update, authorVoteUserIds, reviewOptions);
          results.push({ id: update.id, ok: true, created: false, ...reopened });
        } catch (err) {
          results.push({ id: update.id, ok: false, error: err.message || "catalog_update_failed" });
        }
      }
      for (const item of addMissing ? missing : []) {
        try {
          const result = await upsertContentLibraryItem("fullpoems", item, {
            uid: "catalog-sync",
            email: "catalog-sync@poetryplease.org",
          });
          results.push({ id: item.docId, created: !!result.created });
        } catch (err) {
          results.push({ id: item.docId, ok: false, error: err.message || "catalog_add_failed", duplicateOf: err.duplicateOf || "" });
        }
      }
      if (results.length) {
        await invalidateContentCache("catalog_full_poem_sync");
        if (planned.updates.length) {
          invalidateFlaggedContentCache();
          invalidateRatingsSnapshot();
        }
        await invalidateScoreboardSnapshot("catalog_full_poem_sync");
      }
    }

    canonicalPoemCountCache.set(normalizeCatalogLookupKey(catalogRecord.title), {
      builtAt: Date.now(),
      count: poems.length,
    });
    res.json({
      ok: true,
      book: catalogRecord.title,
      catalogPoemCount: poems.length,
      existingFpCount: existing.length,
      missingFpCount: missing.length,
      plannedUpdateCount: planned.updates.length,
      planHash,
      reviewOptions,
      updates: planned.updates.map((row) => ({ id: row.id, title: row.title, poemKey: row.poemKey,
        beforeCharacters: row.expectedExcerpt.length, afterCharacters: row.excerpt.length })),
      skippedUpdates: planned.skipped,
      appliedCount: results.filter((row) => row.ok !== false).length,
      errorCount: results.filter((row) => row.ok === false).length,
      results,
      missing: missing.map((row) => ({ id: row.docId, title: row.title })),
    });
  } catch (err) {
    console.error("catalog_full_poem_sync_failed", err);
    res.status(err.status || 500).json({ error: err.message || "catalog_full_poem_sync_failed" });
  }
});

app.post(getBoth("/admin/contentLibrary/weaverImport"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  try {
    const sourceUrl = normalizeText(req.body?.sourceUrl);
    const defaultImageType = normalizeText(req.body?.imageType || "QI").toUpperCase();
    const rawPayload = await fetchRemoteJson(sourceUrl);
    const result = await importWeaverGraphicsPayload(rawPayload, defaultImageType, {
      uid: ctx.decoded.uid,
      email: ctx.decoded.email,
    });
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "weaver_import_failed" });
  }
});

// Workshop clips (workshop-clips.js). Run from firebase.yml
// (workshop-clips-*) with imports/workshop-clips.json.
// backfill: adds teaching notes to clips already in Poetry Please. Only the
// workshop fields change; a clip whose Drive file does not match is skipped.
app.post(getBoth("/internal/workshopClips/backfill"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  const dryRun = req.body?.dryRun !== false;
  const updates = Array.isArray(req.body?.updates) ? req.body.updates.slice(0, 200) : [];
  const results = [];
  for (const update of updates) {
    const docId = normalizeText(update?.docId);
    const driveId = normalizeText(update?.sourceDriveFileId);
    try {
      if (!docId || !driveId) throw new Error("missing_doc_or_drive_id");
      const ref = db.collection(COLLECTIONS.videos).doc(docId);
      const snap = await ref.get();
      if (!snap.exists) throw new Error("not_found");
      const data = snap.data() || {};
      if (extractGoogleDriveFileId(data.driveLink || "") !== driveId && normalizeText(data.sourceDriveFileId) !== driveId) {
        throw new Error("drive_file_mismatch");
      }
      const fields = workshopBackfillFields(update);
      if (!dryRun) await ref.set({ ...fields, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      results.push({ docId, ok: true, written: !dryRun, hadNotes: !!data.workshop });
    } catch (error) {
      results.push({ docId, ok: false, error: error.message || "backfill_failed" });
    }
  }
  const written = results.filter((row) => row.written).length;
  if (written) {
    await invalidateContentCache(`workshop_clips_backfill:${written}`);
    await invalidateScoreboardSnapshot(`workshop_clips_backfill:${written}`);
  }
  res.json({ ok: results.every((row) => row.ok), dryRun, written, results });
});

// schedule: replaces each instructor's next class (systemState/workshopSchedule).
app.post(getBoth("/internal/workshopClips/schedule"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  const instructors = normalizeWorkshopSchedule(req.body?.schedule || []);
  const dryRun = req.body?.dryRun !== false;
  if (!dryRun) {
    await db.collection(COLLECTIONS.systemState).doc(WORKSHOP_SCHEDULE_DOC_ID).set({
      instructors,
      source: normalizeText(req.body?.source).slice(0, 300),
      updatedAt: FieldValue.serverTimestamp(),
    });
    workshopScheduleCache.loadedAt = 0;
  }
  res.json({ ok: true, dryRun, instructorCount: Object.keys(instructors).length, instructors });
});

// Each instructor's next class, read from the public Writing Workshops category on buttonpoetry.com
// (one Store API request, no sign-in). Writes systemState/workshopSchedule only when it changed.
async function refreshWorkshopScheduleFromSite({ dryRun = true, reason = "" } = {}) {
  const res = await fetch(WORKSHOPS_STORE_API, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`workshop_site_${res.status}`);
  const products = await res.json();
  if (!Array.isArray(products)) throw new Error("workshop_site_bad_response");
  const classes = classesFromProducts(products);
  const instructors = normalizeWorkshopSchedule(nextClassByInstructor(classes, centralDate()));
  const ref = db.collection(COLLECTIONS.systemState).doc(WORKSHOP_SCHEDULE_DOC_ID);
  const current = (await ref.get()).data()?.instructors || {};
  const changed = JSON.stringify(normalizeWorkshopSchedule(current)) !== JSON.stringify(instructors);
  if (!dryRun && changed && Object.keys(instructors).length) {
    await ref.set({ instructors, source: `buttonpoetry.com Writing Workshops, refreshed ${new Date().toISOString()} (${reason})`.slice(0, 300),
      updatedAt: FieldValue.serverTimestamp() });
    workshopScheduleCache.loadedAt = 0;
  }
  return { ok: true, dryRun, changed, productCount: products.length, classCount: classes.length,
    instructorCount: Object.keys(instructors).length, instructors };
}

app.post(getBoth("/internal/workshopClips/refreshSchedule"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  try {
    res.json(await refreshWorkshopScheduleFromSite({ dryRun: req.body?.dryRun !== false, reason: "manual" }));
  } catch (err) {
    res.status(502).json({ error: err.message || "workshop_schedule_refresh_failed" });
  }
});

// importJob: new clips go through the ordinary content import job, which
// copies each video from Drive into storage. process handles one clip per call
// so each request stays inside the hosting timeout; the workflow repeats it.
app.post(getBoth("/internal/workshopClips/importJob"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length || items.length > 200) return res.status(400).json({ error: "invalid_items" });
  if (items.some((item) => normalizeText(item?.contentType) !== WORKSHOP_CONTENT_TYPE || !normalizeWorkshopMeta(item?.workshop))) {
    return res.status(400).json({ error: "workshop_clips_only" });
  }
  try {
    const job = await importJobController.createJob({
      type: "videos", items, batchId: req.body?.batchId, actor: { uid: "workshop-clips-import" },
    });
    res.json({ ok: true, batchId: job.id, existing: job.existing });
  } catch (error) {
    res.status(error.status || 400).json({ error: error.message || "import_job_create_failed" });
  }
});

app.post(getBoth("/internal/workshopClips/importJob/:batchId/process"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  try {
    const result = await importJobController.processJob(req.params.batchId, { uid: "workshop-clips-import" }, 1);
    res.json({ ok: true, processed: result.processed, counts: result.counts, publishError: result.publishError });
  } catch (error) {
    res.status(error.status || 400).json({ error: error.message || "import_job_process_failed" });
  }
});

app.post(getBoth("/internal/weaverImport"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  const requestedSchemaVersion = normalizeText(req.body?.schemaVersion);
  const schemaVersion = requestedSchemaVersion || "legacy";
  if (requestedSchemaVersion && requestedSchemaVersion !== "1") {
    return res.status(400).json({
      error: "unsupported_schema_version",
      schemaVersion: requestedSchemaVersion,
      supportedSchemaVersions: ["1"],
    });
  }

  const ledgerRef = db.collection(COLLECTIONS.weaverImportLedger).doc();
  const startedAt = Date.now();
  await ledgerRef.set({
    status: "processing",
    schemaVersion,
    sourceSystem: "weaver",
    requestedContentType: normalizeText(req.body?.contentType || req.body?.imageType || ""),
    sourceUrl: normalizeText(req.body?.sourceUrl),
    startedAt: FieldValue.serverTimestamp(),
  });

  try {
    const rawPayload = req.body?.payload
      || req.body?.records
      || req.body?.items
      || req.body?.excerpts
      || (normalizeText(req.body?.sourceUrl) ? await fetchRemoteJson(req.body.sourceUrl) : null);
    const firstPayloadRecord = Array.isArray(rawPayload) ? rawPayload[0] : rawPayload;
    const defaultImageType = normalizeText(
      req.body?.contentType
      || req.body?.imageType
      || firstPayloadRecord?.contentType
      || firstPayloadRecord?.imageType
      || "QI"
    ).toUpperCase();
    const isTextImport = isWeaverExcerptImportType(defaultImageType) || isWeaverFullPoemImportType(defaultImageType);
    const payload = rawPayload
      || (isTextImport && looksLikeDirectWeaverExcerptPayload(req.body) ? req.body : null)
      || (!isTextImport && looksLikeDirectWeaverGraphicPayload(req.body) ? req.body : null);
    if (!payload) {
      return res.status(400).json({ error: "missing_weaver_payload" });
    }

    const actor = {
      uid: "weaver-automation",
      email: "weaver-automation@buttonpoetry.com",
    };
    const result = isWeaverExcerptImportType(defaultImageType)
      ? await importWeaverExcerptsPayload(payload, actor)
      : isWeaverFullPoemImportType(defaultImageType)
        ? await importWeaverFullPoemsPayload(payload, actor)
        : await importWeaverGraphicsPayload(payload, defaultImageType, actor);
    const outcomes = [
      ...(result.results || []).map((row) => ({
        contentId: normalizeText(row.id),
        outcome: row.ok ? (row.created ? "created" : "updated") : "failed",
        error: normalizeText(row.error),
        canonicalExcerptId: normalizeText(row.canonicalExcerptId),
        canonicalVideoId: normalizeText(row.canonicalVideoId),
        videoOccurrenceId: normalizeText(row.videoOccurrenceId),
        sourceRecordId: normalizeText(row.sourceRecordId),
      })),
      ...(result.duplicateItems || []).map((row) => ({
        contentId: normalizeText(row.primaryImageId || row.duplicateOfImageId || row.imageId),
        incomingContentId: normalizeText(row.imageId),
        outcome: "duplicate",
        matchType: normalizeText(row.duplicateMatchType),
      })),
    ].slice(0, 500);
    await ledgerRef.set({
      status: result.errorCount ? "completed_with_errors" : "completed",
      contentType: defaultImageType,
      sourceCount: Number(result.sourceCount || 0),
      eligibleCount: Number(result.eligibleCount || 0),
      mappedCount: Number(result.mappedCount || 0),
      createdCount: Number(result.createdCount || 0),
      updatedCount: Number(result.updatedCount || 0),
      duplicateCount: Number(result.duplicateCount || 0),
      errorCount: Number(result.errorCount || 0),
      outcomes,
      durationMs: Date.now() - startedAt,
      completedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    res.json({ ...result, importLedgerId: ledgerRef.id, schemaVersion });
  } catch (err) {
    await ledgerRef.set({
      status: "failed",
      error: err.message || "weaver_import_failed",
      durationMs: Date.now() - startedAt,
      completedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    res.status(err.status || 400).json({
      error: err.message || "weaver_import_failed",
      importLedgerId: ledgerRef.id,
      schemaVersion,
    });
  }
});

app.post(getBoth("/internal/weaverVideoImport"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  const intake = buildWeaverVideoIntake(req.body || {});
  if (!intake.ok) {
    return res.status(intake.status || 400).json({
      ok: false,
      schemaVersion: "1",
      results: [{
        sourceRecordId: normalizeText(req.body?.sourceRecordId),
        status: intake.status === 409 ? "blocked" : "error",
        error: intake.error || "invalid_weaver_video_request",
      }],
    });
  }

  const ledgerRef = db.collection(COLLECTIONS.weaverImportLedger).doc();
  const startedAt = Date.now();
  await ledgerRef.set({
    status: "processing",
    schemaVersion: "1",
    sourceSystem: "weaver",
    requestedContentType: "VV",
    sourceRecordId: intake.item.sourceRecordId,
    sourceEvent: intake.item.sourceEvent,
    sourceEventLabel: intake.item.sourceEventLabel,
    startedAt: FieldValue.serverTimestamp(),
  });

  try {
    const result = await upsertContentLibraryItem("videos", intake.item, {
      uid: "weaver-automation",
      email: "weaver-automation@buttonpoetry.com",
    });
    const canonicalVideoId = normalizeText(result.item?.id || intake.item.docId);
    const canonicalVideoUrl = `/app?item=${encodeURIComponent(canonicalVideoId)}&type=VV`;
    const finalAssetUrl = normalizeText(result.item?.videoUrl || result.item?.url);
    const status = result.created ? "created" : "updated";
    const receivedContext = countReceivedWeaverVideoContext(result.item, intake.item);
    const { receivedReviewCount, receivedSelectedExcerptIdCount, storedReviewCount, storedSelectedExcerptIdCount } = receivedContext;
    const importWarnings = weaverVideoImportWarnings(result.item || intake.item);
    let durableCopy = { status: normalizeText(result.item?.durableCopyStatus || "pending"), queued: false };
    try {
      durableCopy = await queueWeaverVideoDurableCopy({
        canonicalVideoId,
        sourceRecordId: intake.item.sourceRecordId,
      });
    } catch (copyError) {
      // The review-only receipt is still valid if task enqueue is unavailable.
      // Persist the error for the receipt; do not turn this into an untracked
      // retry or pretend the durable copy completed.
      durableCopy = { status: "queue_failed", queued: false, error: copyError.message || "durable_copy_queue_failed" };
    }

    await invalidateContentCache("content_weaver_import:video");
    await invalidateScoreboardSnapshot("content_weaver_import:video");
    await ledgerRef.set({
      status: "completed",
      contentType: "VV",
      sourceCount: 1,
      eligibleCount: 1,
      mappedCount: 1,
      createdCount: result.created ? 1 : 0,
      updatedCount: result.created ? 0 : 1,
      duplicateCount: 0,
      errorCount: 0,
      warningCount: importWarnings.length,
      warnings: importWarnings,
      receivedReviewCount,
      receivedSelectedExcerptIdCount,
      storedReviewCount,
      storedSelectedExcerptIdCount,
      ...(receivedContext.receivedFootageConnections ? {
        receivedFootageConnectionCount:receivedContext.receivedFootageConnectionCount,
        storedFootageConnectionCount:receivedContext.storedFootageConnectionCount,
      } : {}),
      storageMode: normalizeText(result.item?.storageMode),
      mediaStatus: normalizeText(result.item?.mediaStatus),
      durableCopyStatus: normalizeText(durableCopy.status),
      durableCopyQueued: durableCopy.queued === true,
      durableCopyError: normalizeText(durableCopy.error),
      reviewOnly: result.item?.reviewOnly === true,
      outcomes: [{
        contentId: canonicalVideoId,
        sourceRecordId: intake.item.sourceRecordId,
        outcome: status,
        warnings: importWarnings,
        receivedReviewCount,
        receivedSelectedExcerptIdCount,
        storedReviewCount,
        storedSelectedExcerptIdCount,
      }],
      durationMs: Date.now() - startedAt,
      completedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    return res.json({
      ok: true,
      schemaVersion: "1",
      importLedgerId: ledgerRef.id,
      results: [{
        sourceRecordId: intake.item.sourceRecordId,
        status,
        canonicalVideoId,
        canonicalVideoUrl,
        finalAssetUrl,
        warnings: importWarnings,
        ...(receivedContext.receivedFootageConnections ? {
          receivedFootageConnections:receivedContext.receivedFootageConnections,
          receivedFootageConnectionCount:receivedContext.receivedFootageConnectionCount,
          storedFootageConnectionCount:receivedContext.storedFootageConnectionCount,
        } : {}),
        receivedReviewCount,
        receivedSelectedExcerptIdCount,
        storedReviewCount,
        storedSelectedExcerptIdCount,
        storageMode: normalizeText(result.item?.storageMode),
        mediaStatus: normalizeText(result.item?.mediaStatus),
        durableCopyStatus: normalizeText(durableCopy.status),
        durableCopyQueued: durableCopy.queued === true,
        durableCopyError: normalizeText(durableCopy.error),
        reviewOnly: result.item?.reviewOnly === true,
      }],
    });
  } catch (err) {
    await ledgerRef.set({
      status: "failed",
      contentType: "VV",
      error: err.message || "weaver_video_import_failed",
      durationMs: Date.now() - startedAt,
      completedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return res.status(err.status || 500).json({
      ok: false,
      error: err.message || "weaver_video_import_failed",
      importLedgerId: ledgerRef.id,
      schemaVersion: "1",
    });
  }
});

async function queueWeaverVideoDurableCopy({ canonicalVideoId, sourceRecordId }) {
  const videoRef = db.collection(COLLECTIONS.videos).doc(canonicalVideoId);
  const nowMs = Date.now();
  const reservation = await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(videoRef);
    if (!snap.exists) throw new Error("weaver_video_copy_target_missing");
    const video = snap.data() || {};
    if (normalizeText(video.sourceRecordId) !== sourceRecordId || normalizeKey(video.sourceSystem) !== "weaver") {
      throw new Error("weaver_video_copy_source_identity_mismatch");
    }
    const attemptId = weaverVideoCopyAttemptId({
      sourceRecordId,
      canonicalVideoId,
      driveLink: extractGoogleDriveFileId(video.driveLink) || video.driveLink,
    });
    if (normalizeKey(video.durableCopyStatus) === "verified") {
      return { status: "verified", queued: false, attemptId };
    }
    if (!canClaimWeaverVideoCopy(video, attemptId, nowMs)) {
      return { status: normalizeText(video.durableCopyStatus || "copying"), queued: false, attemptId };
    }
    transaction.set(videoRef, {
      durableCopyStatus: "queued",
      durableCopyAttemptId: attemptId,
      durableCopyQueuedAt: FieldValue.serverTimestamp(),
      durableCopyLeaseExpiresAtMs: 0,
      durableCopyError: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return { status: "queued", queued: true, attemptId };
  });
  if (!reservation.queued) return reservation;
  try {
    await weaverVideoDurableCopyQueue.enqueue({
      canonicalVideoId,
      sourceRecordId,
      attemptId: reservation.attemptId,
    }, { dispatchDeadlineSeconds: 30 * 60 });
    return reservation;
  } catch (err) {
    await videoRef.set({
      durableCopyStatus: "queue_failed",
      durableCopyError: normalizeText(err.message || "durable_copy_queue_failed").slice(0, 500),
      durableCopyFailedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return { status: "queue_failed", queued: false, attemptId: reservation.attemptId, error: err.message || "durable_copy_queue_failed" };
  }
}

async function runWeaverVideoDurableCopyTask(data = {}) {
  const canonicalVideoId = normalizeText(data.canonicalVideoId);
  const sourceRecordId = normalizeText(data.sourceRecordId);
  const attemptId = normalizeText(data.attemptId);
  if (!canonicalVideoId || !sourceRecordId || !attemptId) throw new Error("invalid_weaver_video_copy_task");
  const videoRef = db.collection(COLLECTIONS.videos).doc(canonicalVideoId);
  const claim = await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(videoRef);
    if (!snap.exists) throw new Error("weaver_video_copy_target_missing");
    const video = snap.data() || {};
    if (normalizeText(video.sourceRecordId) !== sourceRecordId || normalizeKey(video.sourceSystem) !== "weaver") {
      throw new Error("weaver_video_copy_source_identity_mismatch");
    }
    if (!canClaimWeaverVideoCopy(video, attemptId, Date.now())) {
      return { claimed: false, reason: normalizeText(video.durableCopyStatus || "not_claimable") };
    }
    transaction.set(videoRef, {
      durableCopyStatus: "copying",
      durableCopyAttemptId: attemptId,
      durableCopyStartedAt: FieldValue.serverTimestamp(),
      durableCopyLeaseExpiresAtMs: Date.now() + (29 * 60 * 1000),
      durableCopyError: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return { claimed: true, driveLink: normalizeText(video.driveLink), updatedFileName: normalizeText(video.updatedFileName) };
  });
  if (!claim.claimed) return { ok: true, skipped: true, reason: claim.reason };

  try {
    const remote = await fetchRemoteMediaResponse(claim.driveLink, UPLOAD_RULES.weaverVideoDurableCopy, {
      updatedFileName: claim.updatedFileName,
    });
    const storagePath = `content-library/videos/${normalizeKey(canonicalVideoId)}/weaver-${attemptId}.${remote.extension}`;
    const copied = await streamRemoteMediaToStorage({
      sourceUrl: claim.driveLink,
      storagePath,
      rules: UPLOAD_RULES.weaverVideoDurableCopy,
      body: { updatedFileName: claim.updatedFileName },
      remoteMedia: remote,
    });
    if (!copied.checksum) throw new Error("durable_copy_checksum_missing");
    const assetRef = db.collection(COLLECTIONS.contentAssets).doc(`weaver-video-${sha256(`${canonicalVideoId}:${attemptId}`).slice(0, 32)}`);
    await db.runTransaction(async (transaction) => {
      const snap = await transaction.get(videoRef);
      const video = snap.data() || {};
      if (!snap.exists || normalizeText(video.durableCopyAttemptId) !== attemptId || normalizeText(video.sourceRecordId) !== sourceRecordId) {
        throw new Error("weaver_video_copy_target_changed");
      }
      transaction.set(videoRef, {
        videoUrl: copied.publicUrl,
        url: copied.publicUrl,
        storageMode: "durable",
        mediaStatus: "verified",
        durableCopyStatus: "verified",
        durableStoragePath: copied.storagePath,
        durableByteCount: copied.fileSize,
        durableChecksum: copied.checksum,
        durableCopyVerifiedAt: FieldValue.serverTimestamp(),
        durableCopyLeaseExpiresAtMs: 0,
        durableCopyError: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(assetRef, {
        assetType: "library_video",
        imageId: canonicalVideoId,
        contentCollection: COLLECTIONS.videos,
        contentDocId: canonicalVideoId,
        storagePath: copied.storagePath,
        publicUrl: copied.publicUrl,
        fileSize: copied.fileSize,
        checksum: copied.checksum,
        mimeType: copied.mimeType,
        originalFileName: copied.fileName,
        sourceUrl: claim.driveLink,
        sourceFinalUrl: copied.finalUrl,
        sourceSystem: "weaver",
        sourceRecordId,
        durableCopyAttemptId: attemptId,
        status: "verified",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    });
    await invalidateContentCache(`weaver_video_durable_copy:${canonicalVideoId}`);
    await invalidateScoreboardSnapshot(`weaver_video_durable_copy:${canonicalVideoId}`);
    return { ok: true, canonicalVideoId, storagePath: copied.storagePath, byteCount: copied.fileSize, checksum: copied.checksum };
  } catch (err) {
    await videoRef.set({
      durableCopyStatus: "failed",
      durableCopyError: normalizeText(err.message || "durable_copy_failed").slice(0, 500),
      durableCopyFailedAt: FieldValue.serverTimestamp(),
      durableCopyLeaseExpiresAtMs: 0,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    throw err;
  }
}

function buildWeaverVideoReadiness(videoId, video, binding, asset, excerpt, now = new Date(), storageMetadata = null) {
  if (!binding || binding.schemaVersion !== "1" || !asset || !excerpt) return null;
  if (excerpt.excluded === true || excerpt.needsCorrection === true || excerpt.flagged === true ||
      excerpt.hidden === true || excerpt.deleted === true || excerpt.quarantined === true ||
      normalizeText(excerpt.maintenanceDuplicateOf) || normalizeText(excerpt.maintenanceHiddenBy)) return null;
  const approvedAt = normalizeTimestamp(excerpt.approvedAt)?.toISOString();
  const assetUpdatedAt = normalizeTimestamp(asset.updatedAt || asset.createdAt)?.toISOString();
  const verifiedAt = binding.mediaKind === "verified_hosted_copy"
    ? normalizeTimestamp(binding.evidence?.mediaVerifiedAt)?.toISOString() : assetUpdatedAt;
  const fingerprint = buildExcerptFingerprint(excerpt.excerpt);
  if (binding.canonicalVideoId !== videoId || binding.sourceRecordId !== video.sourceRecordId ||
      video.catalogRetired === true || video.syntheticTest === true || video.weaverPublicationRestricted === true ||
      normalizeText(video.weaverReleaseStatus) || excerpt.catalogRetired === true ||
      excerpt.syntheticTest === true || excerpt.sourceContentId !== videoId ||
      excerpt.sourceRecordId !== binding.approvedSourceRecordId ||
      excerpt.sourceSystem !== "weaver" || !approvedAt || approvedAt !== binding.approvedAt ||
      excerpt.author !== binding.author || (excerpt.poem || excerpt.title) !== binding.poem ||
      !fingerprint || fingerprint !== binding.fingerprint || excerpt.excerptFingerprint !== fingerprint ||
      sha256(fingerprint) !== binding.approvedTextHash ||
      asset.contentDocId !== videoId || asset.contentCollection !== COLLECTIONS.videos ||
      (asset.sourceRecordId && asset.sourceRecordId !== binding.sourceRecordId) || !(binding.byteCount > 0) ||
      !verifiedAt || assetUpdatedAt !== binding.renditionUpdatedAt ||
      !binding.evidence?.url || !normalizeTimestamp(binding.certifiedAt)) return null;

  // The approved caption is tied to this exact output either because it was approved on that file,
  // or because a recorded transcript of that exact file contains the approved words once
  // (Weaver output-matching evidence, 2026-12-03/04). Either way the approval itself is unchanged.
  const ev = binding.evidence || {};
  const transcriptMatch = ev.method === "transcript_match_on_exact_output" &&
    ev.matchedExactly === true && ev.uniqueMatchesInOutput === 1 &&
    ev.outputFileId === binding.outputFileId && ev.captionFingerprintSha256 === binding.approvedTextHash &&
    /^[a-f0-9]{64}$/.test(ev.transcriptSha256 || "") && /^[a-f0-9]{64}$/.test(ev.outputSha256 || "") &&
    Number.isFinite(ev.fromMs) && Number.isFinite(ev.toMs) && ev.fromMs >= 0 && ev.toMs > ev.fromMs &&
    Number.isFinite(ev.durationSeconds) && ev.toMs <= ev.durationSeconds * 1000 + 1000;
  const captionOnOutput = transcriptMatch ||
    (ev.method === "existing_approval_on_exact_output" && excerpt.sourceVideoFileId === binding.outputFileId);
  let media;
  if (binding.mediaKind === "durable_copy") {
    // An approval made against this exact output needs no derivative transcript.
    if (asset.assetType !== "library_video" || asset.status !== "verified" ||
        asset.sourceRecordId !== binding.sourceRecordId ||
        video.storageMode !== "durable" || video.durableCopyStatus !== "verified" ||
        video.durableStoragePath !== binding.storagePath || asset.storagePath !== binding.storagePath ||
        asset.fileSize !== binding.byteCount || video.durableByteCount !== binding.byteCount ||
        asset.checksum !== binding.checksum || video.durableChecksum !== binding.checksum ||
        !/^[A-Za-z0-9+/]{22}==$/.test(binding.checksum || "") ||
        extractGoogleDriveFileId(asset.sourceUrl) !== binding.outputFileId ||
        extractGoogleDriveFileId(video.driveLink) !== binding.outputFileId ||
        !captionOnOutput) return null;
    media = {
      status: "verified", assetId: binding.assetId, outputFileId: binding.outputFileId,
      mode: "durable", verifiedAt, byteCount: asset.fileSize,
      checksum: asset.checksum, checksumAlgorithm: "md5-base64",
      storagePath: asset.storagePath, outputUrl: asset.publicUrl,
    };
  } else if (binding.mediaKind === "verified_hosted_copy") {
    // The historical full-byte receipt remains valid only for this exact object generation.
    if (asset.assetType !== "library_video" || asset.status !== "active" ||
        asset.storagePath !== binding.storagePath || asset.fileSize !== binding.byteCount ||
        (video.videoUrl || video.url) !== asset.publicUrl ||
        extractGoogleDriveFileId(asset.sourceUrl) !== binding.outputFileId ||
        extractGoogleDriveFileId(video.driveLink) !== binding.outputFileId ||
        !captionOnOutput ||
        !binding.evidence.mediaVerificationUrl || !/^[a-f0-9]{64}$/.test(binding.sha256 || "") ||
        !storageMetadata || storageMetadata.generation !== binding.storageGeneration ||
        storageMetadata.md5Hash !== binding.checksum || Number(storageMetadata.size) !== binding.byteCount) return null;
    media = {
      status: "verified", assetId: binding.assetId, outputFileId: binding.outputFileId,
      mode: "durable", verifiedAt, byteCount: binding.byteCount, sha256: binding.sha256,
      checksum: binding.checksum, checksumAlgorithm: "md5-base64",
      storagePath: asset.storagePath, storageGeneration: storageMetadata.generation, outputUrl: asset.publicUrl,
    };
  } else {
    if (asset.assetType !== "video_rendition" || asset.status !== "active" ||
        asset.sourceRecordId !== binding.sourceRecordId ||
        asset.validationState !== "verified_bytes" ||
        asset.outputFileId !== binding.outputFileId || asset.outputRevisionId !== binding.outputRevisionId ||
        asset.sourceVersionFileId !== binding.sourceVersionFileId ||
        asset.profileId !== binding.profileId || asset.profileVersion !== binding.profileVersion ||
        asset.verifiedSha256 !== binding.sha256 || asset.sha256 !== binding.sha256 ||
        !/^[a-f0-9]{64}$/.test(binding.sha256 || "") ||
        asset.verifiedByteCount !== binding.byteCount || asset.byteCount !== binding.byteCount ||
        binding.evidence.matchedExactly !== true || binding.evidence.uniqueMatchesInOutput !== 1 ||
        !(binding.evidence.fromMs >= 0 && binding.evidence.toMs > binding.evidence.fromMs &&
          binding.evidence.toMs <= asset.durationSeconds * 1000)) return null;
    media = {
      status: "verified", assetId: binding.renditionId, outputFileId: asset.outputFileId,
      outputRevisionId: asset.outputRevisionId, sourceVersionFileId: asset.sourceVersionFileId,
      mode: "drive_link", verifiedAt, sha256: asset.verifiedSha256, byteCount: asset.verifiedByteCount,
      profileId: asset.profileId, profileVersion: asset.profileVersion, outputUrl: asset.outputUrl,
    };
  }
  return {
    schemaVersion: "1", canonicalVideoId: videoId, sourceRecordId: video.sourceRecordId,
    checkedAt: now.toISOString(), media,
    caption: {
      status: "approved", canonicalExcerptId: binding.canonicalExcerptId,
      sourceRecordId: excerpt.sourceRecordId, fingerprint, approvedAt, text: excerpt.excerpt,
      ...(["durable_copy", "verified_hosted_copy"].includes(binding.mediaKind) && !transcriptMatch ? {} : {
        fromMs: binding.evidence.fromMs, toMs: binding.evidence.toMs,
      }),
    },
    evidence: binding.evidence, certifiedAt: binding.certifiedAt,
  };
}

async function readWeaverVideoReadiness(videoDoc, transaction = null) {
  const video = videoDoc.data();
  const binding = video.weaverReadinessBinding;
  if (!binding || ![binding.assetId || binding.renditionId, binding.canonicalExcerptId]
    .every(id => typeof id === "string" && id.length > 0 && id.length <= 512 && !id.includes("/"))) return null;
  const [asset, excerpt] = await Promise.all([
    transaction ? transaction.get(db.collection(COLLECTIONS.contentAssets).doc(binding.assetId || binding.renditionId))
      : db.collection(COLLECTIONS.contentAssets).doc(binding.assetId || binding.renditionId).get(),
    transaction ? transaction.get(db.collection(COLLECTIONS.excerpts).doc(binding.canonicalExcerptId))
      : db.collection(COLLECTIONS.excerpts).doc(binding.canonicalExcerptId).get(),
  ]);
  let metadata = null;
  if (["verified_hosted_copy", "durable_copy"].includes(binding.mediaKind)) {
    if (!normalizeText(binding.storagePath) || binding.storagePath !== asset.data()?.storagePath) return null;
    try {
      [metadata] = await storage.bucket().file(binding.storagePath).getMetadata();
      if (binding.mediaKind === "durable_copy" && (metadata.md5Hash !== binding.checksum ||
          Number(metadata.size) !== binding.byteCount ||
          (binding.storageGeneration && metadata.generation !== binding.storageGeneration))) return null;
    } catch (error) {
      if (Number(error.code) === 404) return null;
      throw error;
    }
  }
  if (binding.evidence?.certifiedBy === CAPTION_TAG && binding.evidence.method === 'transcript_match_on_exact_output') {
    const proofRef = db.collection('weaverCaptionOutputEvidence').doc(videoDoc.id);
    const proof = transaction ? await transaction.get(proofRef) : await proofRef.get();
    const current = metadata && proof.exists
      ? matchOutputTranscript(proof.data(),videoDoc.id,binding.outputFileId,metadata,excerpt.data() || {}) : null;
    if (!current || Object.keys(current).length !== Object.keys(binding.evidence).length ||
        Object.keys(current).some(key => current[key] !== binding.evidence[key])) return null;
  }
  return buildWeaverVideoReadiness(videoDoc.id, video, binding, asset.data(), excerpt.data(), new Date(), metadata);
}

function weaverVideoReceiptLedgerRow(doc) {
  const data = doc.data() || {};
  const completedAt = normalizeTimestamp(data.completedAt || data.startedAt);
  return {
    importLedgerId: doc.id,
    status: normalizeText(data.status),
    error: normalizeText(data.error),
    canonicalVideoId: normalizeText(data.outcomes?.[0]?.contentId),
    receivedReviewCount: Number(data.receivedReviewCount || data.outcomes?.[0]?.receivedReviewCount || 0) || 0,
    receivedSelectedExcerptIdCount: Number(data.receivedSelectedExcerptIdCount || data.outcomes?.[0]?.receivedSelectedExcerptIdCount || 0) || 0,
    completedAt: completedAt ? completedAt.toISOString() : "",
  };
}

async function readWeaverVideoReceipt(sourceRecordId) {
  const expectedCanonicalVideoId = weaverVideoDocId(sourceRecordId);
  const [expectedSnap, sourceMatches, ledgerSnap] = await Promise.all([
    db.collection(COLLECTIONS.videos).doc(expectedCanonicalVideoId).get(),
    db.collection(COLLECTIONS.videos).where("sourceRecordId", "==", sourceRecordId).limit(3).get(),
    db.collection(COLLECTIONS.weaverImportLedger).where("sourceRecordId", "==", sourceRecordId).limit(25).get(),
  ]);
  const matchingVideos = sourceMatches.docs.filter((doc) => normalizeText(doc.data()?.sourceSystem).toLowerCase() === "weaver");
  const expectedMatches = expectedSnap.exists
    && normalizeText(expectedSnap.data()?.sourceSystem).toLowerCase() === "weaver"
    && normalizeText(expectedSnap.data()?.sourceRecordId) === sourceRecordId;
  const videoDoc = expectedMatches ? expectedSnap : (matchingVideos.length === 1 ? matchingVideos[0] : null);
  const ledgers = ledgerSnap.docs.map(weaverVideoReceiptLedgerRow)
    .sort((a, b) => Date.parse(b.completedAt || 0) - Date.parse(a.completedAt || 0));
  const video = videoDoc ? (videoDoc.data() || {}) : null;
  const reviewCount = Array.isArray(video?.weaverReviews) ? video.weaverReviews.length : 0;
  const selectedExcerptIdCount = Array.isArray(video?.weaverSelectedExcerptRecordIds)
    ? video.weaverSelectedExcerptRecordIds.length
    : 0;
  return {
    ok: true,
    sourceRecordId,
    expectedCanonicalVideoId,
    received: !!video,
    ambiguousVideoMatch: !expectedMatches && matchingVideos.length > 1,
    canonicalVideoId: videoDoc?.id || "",
    event: {
      sourceEvent: normalizeText(video?.sourceEvent),
      sourceEventLabel: normalizeText(video?.sourceEventLabel),
    },
    media: {
      driveLink: normalizeText(video?.driveLink),
      videoUrl: normalizeText(video?.videoUrl || video?.url),
      storageMode: normalizeText(video?.storageMode),
      mediaStatus: normalizeText(video?.mediaStatus),
      durableCopyStatus: normalizeText(video?.durableCopyStatus),
      durableStoragePath: normalizeText(video?.durableStoragePath),
      durableByteCount: Number(video?.durableByteCount || 0) || 0,
      durableChecksum: normalizeText(video?.durableChecksum),
      durableCopyError: normalizeText(video?.durableCopyError),
      reviewOnly: video?.reviewOnly === true,
    },
    review: { reviewCount, selectedExcerptIdCount },
    footage: {schemaVersion:1,connections:normalizeFootageConnections(video?.weaverFootageConnections || [])},
    performanceContext:video?.weaverPerformanceContext || null,
    readiness: video?.weaverReadinessBinding ? await readWeaverVideoReadiness(videoDoc) : null,
    ledger: { count: ledgers.length, latest: ledgers[0] || null },
  };
}

app.get(getBoth("/internal/weaverVideoReceipt"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  res.set("Cache-Control", "private, no-store");
  const sourceRecordId = normalizeText(req.query?.sourceRecordId);
  if (!sourceRecordId || sourceRecordId.length > 300) {
    return res.status(400).json({ error: "invalid_source_record_id" });
  }
  try {
    return res.json(await readWeaverVideoReceipt(sourceRecordId));
  } catch (err) {
    return res.status(500).json({ error: "weaver_video_receipt_failed", message: err.message || "unknown_error" });
  }
});

app.post(getBoth("/internal/weaverVideoContext"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  const body = req.body || {};
  const canonicalVideoId = normalizeText(body.canonicalVideoId);
  const sourceRecordId = normalizeText(body.sourceRecordId);
  if (!/^WEAVER-VV-[A-F0-9]{24}$/.test(canonicalVideoId)
    || !sourceRecordId || sourceRecordId.length > 300 || !normalizeText(body.sourceEvent)) {
    return res.status(400).json({ error: "missing_weaver_video_identity" });
  }

  try {
    const videos = db.collection(COLLECTIONS.videos);
    const ref = videos.doc(canonicalVideoId);
    const auditRef = db.collection("weaverVideoContextAudit").doc();
    const receipt = await db.runTransaction(async tx => {
      const [target, matches] = await Promise.all([
        tx.get(ref),
        tx.get(videos.where("sourceRecordId", "==", sourceRecordId).limit(2)),
      ]);
      if (!target.exists || matches.size !== 1 || matches.docs[0].id !== target.id) {
        throw Object.assign(new Error("weaver_video_identity_conflict"), { status: 409 });
      }
      const { patch, ...counts } = buildWeaverVideoContextPatch(target.data(), body);
      const changed = Object.keys(patch).length > 0;
      if (changed) {
        tx.update(ref, patch);
        tx.create(auditRef,{canonicalVideoId,sourceRecordId,action:"merge_video_context",
          actor:"weaver_api",createdAt:FieldValue.serverTimestamp(),
          before:Object.fromEntries(Object.keys(patch).map(key=>[key,target.data()[key] ?? null])),after:patch});
      }
      return { ok: true, canonicalVideoId, sourceRecordId, changed,auditId:changed?auditRef.id:null, ...counts };
    });
    res.set("Cache-Control", "private, no-store");
    return res.json(receipt);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error("Weaver video context update failed", error);
    return res.status(500).json({ error: "weaver_video_context_update_failed" });
  }
});

async function buildWeaverImportReconciliation(limit = 100) {
  const [ledgerSnap, allContent] = await Promise.all([
    db.collection(COLLECTIONS.weaverImportLedger).orderBy("startedAt", "desc").limit(limit).get(),
    getAllContentCached(),
  ]);
  const contentIds = new Set();
  allContent.forEach((item) => {
    [item.id, item.imageId, item.contentId].map(normalizeKey).filter(Boolean).forEach((id) => contentIds.add(id));
  });
  const ledgers = ledgerSnap.docs.map((doc) => {
    const row = { id: doc.id, ...(doc.data() || {}) };
    const outcomes = Array.isArray(row.outcomes) ? row.outcomes : [];
    const missing = outcomes
      .filter((outcome) => outcome.outcome !== "failed" && normalizeText(outcome.contentId))
      .filter((outcome) => !contentIds.has(normalizeKey(outcome.contentId)))
      .map((outcome) => ({
        contentId: outcome.contentId,
        incomingContentId: outcome.incomingContentId || "",
        outcome: outcome.outcome,
      }));
    return { ...row, missingCount: missing.length, missing };
  });
  return {
    ok: true,
    checkedLedgerCount: ledgers.length,
    gapCount: ledgers.reduce((sum, row) => sum + row.missingCount, 0),
    failedRequestCount: ledgers.filter((row) => row.status === "failed").length,
    ledgers,
  };
}

async function readExactWeaverExcerptReceipt(sourceRecordId, importLedgerId) {
  const [ledgerSnap, excerpts] = await Promise.all([
    db.collection(COLLECTIONS.weaverImportLedger).doc(importLedgerId).get(),
    db.collection(COLLECTIONS.excerpts).where("sourceRecordId", "==", sourceRecordId).limit(2).get(),
  ]);
  const ledger = ledgerSnap.data();
  if (!ledger || !["completed", "completed_with_errors"].includes(ledger.status) ||
      !isWeaverExcerptImportType(ledger.contentType)) return null;
  if (excerpts.docs.length !== 1) return null;

  const excerpt = excerpts.docs[0];
  const item = excerpt.data();
  const canonicalVideoId = normalizeText(item.sourceContentId);
  if (item.sourceSystem !== "weaver" || !canonicalVideoId || canonicalVideoId.includes("/")) return null;
  const outcomes = (ledger.outcomes || []).filter(row => row.contentId === excerpt.id &&
    ["created", "updated"].includes(row.outcome) && !row.error);
  if (outcomes.length !== 1) return null;
  const outcome = outcomes[0];
  const binding = { sourceRecordId, canonicalExcerptId: excerpt.id, canonicalVideoId };
  if (Object.keys(binding).some(key => outcome[key] && outcome[key] !== binding[key])) return null;
  if (!(await db.collection(COLLECTIONS.videos).doc(canonicalVideoId).get()).exists) return null;

  const recorded = Object.keys(binding).every(key => outcome[key] === binding[key]);
  return {
    ok: true, received: true, ...binding, importLedgerId,
    bindingEvidence: recorded ? "recorded_import_outcome" : "current_excerpt_and_completed_import_outcome",
    originalOutcome: outcome,
    author: item.author || "",
    poem: item.poem || item.title || "",
    excerpt: item.excerpt || "",
  };
}

app.get(getBoth("/internal/weaverImportHealth"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  try {
    const { sourceRecordId, importLedgerId } = req.query;
    if (sourceRecordId !== undefined || importLedgerId !== undefined) {
      res.set("Cache-Control", "private, no-store");
      if (typeof sourceRecordId !== "string" || !sourceRecordId.trim() || sourceRecordId.length > 512 ||
          typeof importLedgerId !== "string" || !/^[A-Za-z0-9]{20}$/.test(importLedgerId)) {
        return res.status(400).json({ error: "invalid_excerpt_receipt_lookup" });
      }
      const receipt = await readExactWeaverExcerptReceipt(sourceRecordId, importLedgerId);
      return res.json(receipt || { ok: true, received: false, sourceRecordId, importLedgerId });
    }
    res.json(await buildWeaverImportReconciliation(Math.max(1, Math.min(Number(req.query?.limit) || 100, 250))));
  } catch (err) {
    res.status(500).json({ error: "weaver_import_health_failed", message: err.message || "unknown_error" });
  }
});

app.post(getBoth("/internal/repairWaguespackSpelling"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  const correctedAuthor = "Francis Dylan Waguespack";
  const collections = [
    COLLECTIONS.graphics,
    COLLECTIONS.excerpts,
    COLLECTIONS.fullPoems,
    COLLECTIONS.videos,
    COLLECTIONS.contentSubmissions,
  ];
  const updatedByCollection = {};
  let updatedCount = 0;
  for (const collection of collections) {
    const snap = await db.collection(collection).get();
    const matches = snap.docs.filter((doc) => normalizeKey(doc.data()?.author) === "francis dylan waguespeck");
    for (let start = 0; start < matches.length; start += 400) {
      const batch = db.batch();
      matches.slice(start, start + 400).forEach((doc) => batch.set(doc.ref, {
        author: correctedAuthor,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true }));
      await batch.commit();
    }
    updatedByCollection[collection] = matches.length;
    updatedCount += matches.length;
  }
  const profileSnap = await db.collection(COLLECTIONS.authorProfiles).limit(1000).get();
  const profileMatches = profileSnap.docs.filter((doc) => {
    const profile = doc.data() || {};
    return normalizeKey(profile.displayName || profile.name) === "francis dylan waguespeck"
      || (profile.authorNameVariants || []).some((name) => normalizeKey(name) === "francis dylan waguespeck");
  });
  for (const doc of profileMatches) {
    const profile = doc.data() || {};
    await doc.ref.set({
      displayName: canonicalizeAuthorName(profile.displayName || profile.name),
      authorNameVariants: uniq((profile.authorNameVariants || []).map(canonicalizeAuthorName)),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  updatedByCollection[COLLECTIONS.authorProfiles] = profileMatches.length;
  updatedCount += profileMatches.length;
  await invalidateContentCache("repair_waguespack_spelling");
  await invalidateScoreboardSnapshot("repair_waguespack_spelling");
  res.json({ ok: true, correctedAuthor, updatedCount, updatedByCollection });
});

// ----- Display preview backfill (API key only; run from the
// display_preview_backfill job in the deploy workflow). Status is read-only. A run only stamps
// displayPreviewRequestedAt on graphics that still need a preview; the
// graphicdisplaypreview function then builds each one. Originals are untouched.
async function readDisplayPreviewStatus() {
  const snap = await db.collection(COLLECTIONS.graphics).select(...DISPLAY_PREVIEW_STATUS_FIELDS).get();
  return summarizeDisplayPreviews(snap.docs.map((doc) => ({ id: doc.id, data: doc.data() || {} })));
}

app.get(getBoth("/internal/displayPreviews/status"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  try {
    const { pending, stalled, stalledDetails, ...summary } = await readDisplayPreviewStatus();
    // ?list=pending|stalled also returns those ids, so a backfill run reads
    // the library once instead of once per batch. ?list=stalled-details
    // returns each stalled graphic's image URL and last error instead.
    const list = req.query.list === "pending" ? pending : req.query.list === "stalled" ? stalled : null;
    const details = req.query.list === "stalled-details" ? { stalledDetails } : {};
    res.json({ ...summary, pendingCount: pending.length, stalledCount: stalled.length, ...(list ? { ids: list } : {}), ...details });
  } catch (err) {
    res.status(500).json({ error: err.message || "display_preview_status_failed" });
  }
});

// Read-only: one row per graphic with the fields needed to audit its
// record against its file (title, author, book, image URL, visibility
// flags). Used by the catalog-export workflow choice.
const GRAPHIC_CATALOG_FIELDS = [
  "imageId", "imageType", "title", "poem", "author", "book", "imageUrl", "thumbnailUrl", "url", "driveLink",
  "sourceFileName", "catalogRetired", "quarantineReleased", "reviewOnly", "syntheticTest",
];
app.get(getBoth("/internal/displayPreviews/catalog"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  try {
    const snap = await db.collection(COLLECTIONS.graphics).select(...GRAPHIC_CATALOG_FIELDS).get();
    const items = snap.docs.map((doc) => {
      const d = doc.data() || {};
      const imageId = d.imageId || doc.id;
      return {
        id: doc.id,
        imageId,
        imageType: d.imageType || "",
        title: d.title || d.poem || "",
        author: d.author || "",
        book: d.book || "",
        imageUrl: d.imageUrl || d.thumbnailUrl || d.url || d.driveLink || "",
        sourceFileName: d.sourceFileName || "",
        hidden: d.catalogRetired === true || d.reviewOnly === true || d.syntheticTest === true
          || (BROKEN_QI_IDS.has(normalizeKey(imageId)) && d.quarantineReleased !== true),
      };
    });
    res.json({ count: items.length, items });
  } catch (err) {
    res.status(500).json({ error: err.message || "graphic_catalog_failed" });
  }
});

const DISPLAY_PREVIEW_REQUEST_MAX_IDS = 15;
const DISPLAY_PREVIEW_REQUEST_SPACING_MS = 3000;
app.post(getBoth("/internal/displayPreviews/request"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  try {
    // The caller names the graphics (from status?list=...). A batch is kept
    // small so this call finishes well inside Hosting's 60 second limit.
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (!ids.length || ids.length > DISPLAY_PREVIEW_REQUEST_MAX_IDS
      || ids.some((id) => typeof id !== "string" || !id || id.length > 300 || id.includes("/"))) {
      return res.status(400).json({ error: "invalid_ids", maxIds: DISPLAY_PREVIEW_REQUEST_MAX_IDS });
    }
    const requestedAt = new Date().toISOString();
    const requested = []; const missing = [];
    // Spaced out so the two preview workers are never handed a burst.
    for (const [index, id] of ids.entries()) {
      if (index) await new Promise((resolve) => setTimeout(resolve, DISPLAY_PREVIEW_REQUEST_SPACING_MS));
      try {
        await db.collection(COLLECTIONS.graphics).doc(id).update({ displayPreviewRequestedAt: requestedAt });
        requested.push(id);
      } catch (err) {
        if (err?.code !== 5 && err?.code !== "not-found") throw err;
        missing.push(id);
      }
    }
    res.json({ requested: requested.length, requestedAt, ids: requested, missing });
  } catch (err) {
    res.status(500).json({ error: err.message || "display_preview_request_failed" });
  }
});

// Puts broken graphics' originals back at the object their imageUrl already
// names (see restore-graphic-original.js for the safety rules). The caller
// sends the plan, a few graphics per call; dryRun reports without writing.
async function readBucketObjectOrNull(bucketName, name) {
  try {
    const [buffer] = await storage.bucket(bucketName).file(name).download();
    return buffer;
  } catch (err) {
    if (Number(err?.code) === 404) return null;
    throw err;
  }
}

const restoreOriginalDeps = {
  getGraphic: async (id) => {
    const snap = await db.collection(COLLECTIONS.graphics).doc(id).get();
    return snap.exists ? (snap.data() || {}) : null;
  },
  readObject: readBucketObjectOrNull,
  writeObject: (bucketName, name, buffer, mimeType) => storage.bucket(bucketName).file(name).save(buffer, {
    resumable: false, metadata: { contentType: mimeType, cacheControl: "public,max-age=3600" },
  }),
  copyObject: (bucketName, from, to) => storage.bucket(bucketName).file(from).copy(storage.bucket(bucketName).file(to)),
  fetchDrive: async (fileId) => {
    const media = await fetchAuthenticatedGoogleDriveMedia(fileId, "", UPLOAD_RULES.libraryGraphic);
    const buffer = Buffer.from(await media.response.arrayBuffer());
    if (buffer.length > UPLOAD_RULES.libraryGraphic.maxBytes) throw new Error("remote_media_too_large");
    return buffer;
  },
  updateGraphic: (id, patch) => db.collection(COLLECTIONS.graphics).doc(id).update(patch),
  now: () => Date.now(),
};

app.post(getBoth("/internal/displayPreviews/restoreOriginals"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const valid = (v) => v === undefined || (typeof v === "string" && v.length > 0 && v.length < 1024);
  if (!items.length || items.length > RESTORE_MAX_ITEMS || items.some((item) => !item || typeof item.id !== "string"
    || !item.id || item.id.length > 300 || item.id.includes("/")
    || ![item.driveFileId, item.copyFromObject, item.oldDriveLink, item.newDriveLink].every(valid))) {
    return res.status(400).json({ error: "invalid_items", maxItems: RESTORE_MAX_ITEMS });
  }
  const dryRun = req.body?.dryRun === true;
  // The app's runtime account cannot write poetrypleasebucket, so the
  // backfill job (which can) uses mode "fetch" one graphic at a time, writes
  // the bytes itself, then calls mode "finish".
  const mode = ["fetch", "finish"].includes(req.body?.mode) ? req.body.mode : (dryRun ? "dryRun" : "restore");
  if (mode === "fetch" && items.length > 1) return res.status(400).json({ error: "fetch_one_at_a_time" });
  const results = [];
  for (const item of items) {
    try {
      results.push(await restoreGraphicOriginal(item, restoreOriginalDeps, { mode }));
    } catch (err) {
      results.push({ id: item.id, status: "failed", error: String(err?.message || err).slice(0, 200) });
    }
  }
  console.log(JSON.stringify({ event: "restore_graphic_originals", mode,
    results: results.map(({ base64, ...rest }) => rest) }));
  res.json({ dryRun: mode === "dryRun", mode, results });
});

// Re-attaches a graphic whose hosted upload is not an image (for example a
// Google sign-in page saved when a Drive link was imported) from its Drive
// file. Writes a new upload; the old object stays, and its URL is kept in
// imageUrlBeforeRestore.
const DRIVE_FILE_ID_PATTERN = /^[A-Za-z0-9_-]{10,200}$/;
const reattachOriginalDeps = {
  getGraphic: restoreOriginalDeps.getGraphic,
  fetchDrive: restoreOriginalDeps.fetchDrive,
  updateGraphic: restoreOriginalDeps.updateGraphic,
  now: restoreOriginalDeps.now,
  fetchUrl: async (url) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) return null;
    return Buffer.from(await response.arrayBuffer());
  },
  storageFolder: (id) => `content-library/graphics/${normalizeKey(id)}`,
  saveUpload: async ({ storagePath, mimeType, buffer }) => (await saveImageUpload({ storagePath, mimeType, buffer })).publicUrl,
};

app.post(getBoth("/internal/displayPreviews/reattachOriginals"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length || items.length > RESTORE_MAX_ITEMS || items.some((item) => !item || typeof item.id !== "string"
    || !item.id || item.id.length > 300 || item.id.includes("/")
    || typeof item.driveFileId !== "string" || !DRIVE_FILE_ID_PATTERN.test(item.driveFileId)
    || typeof item.expectImageUrl !== "string" || !item.expectImageUrl.startsWith("https://") || item.expectImageUrl.length > 2048)) {
    return res.status(400).json({ error: "invalid_items", maxItems: RESTORE_MAX_ITEMS });
  }
  const dryRun = req.body?.dryRun === true;
  const results = [];
  for (const item of items) {
    try {
      results.push(await reattachGraphicOriginal(item, reattachOriginalDeps, { dryRun }));
    } catch (err) {
      results.push({ id: item.id, status: "failed", error: String(err?.message || err).slice(0, 200) });
    }
  }
  console.log(JSON.stringify({ event: "reattach_graphic_originals", dryRun, results }));
  res.json({ dryRun, results });
});

// Points records whose media link visitors can't load at the same file's
// public bucket URL (see relinkContentMedia). The plan lives in docs/handoffs;
// the old link is kept on each record in relinkedFrom.
const RELINK_MAX_ITEMS = 25;
const relinkDeps = {
  findContent: async (id) => {
    // A feed id can hold "/" (some INT file names do), which is not a valid
    // document id; those records are found by their imageId field instead.
    for (const collection of [COLLECTIONS.graphics, COLLECTIONS.videos]) {
      if (id.includes("/")) continue;
      const snap = await db.collection(collection).doc(id).get();
      if (snap.exists) return { collection, docId: snap.id, data: snap.data() || {} };
    }
    for (const collection of [COLLECTIONS.graphics, COLLECTIONS.videos]) {
      const match = await db.collection(collection).where("imageId", "==", id).limit(2).get();
      if (match.size === 1) return { collection, docId: match.docs[0].id, data: match.docs[0].data() || {} };
    }
    return null;
  },
  headObject: async (bucketName, name) => {
    const file = storage.bucket(bucketName).file(name);
    const [exists] = await file.exists();
    if (!exists) return null;
    const [meta] = await file.getMetadata();
    return { contentType: meta.contentType || "" };
  },
  updateContent: (collection, docId, patch) => db.collection(collection).doc(docId).update(patch),
  now: () => Date.now(),
};
app.post(getBoth("/internal/displayPreviews/relinkMedia"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const validUrl = (v) => typeof v === "string" && v.startsWith("https://") && v.length <= 2048;
  if (!items.length || items.length > RELINK_MAX_ITEMS || items.some((item) => !item || typeof item.id !== "string"
    || !item.id || item.id.length > 300 || !validUrl(item.expectUrl) || !validUrl(item.newUrl))) {
    return res.status(400).json({ error: "invalid_items", maxItems: RELINK_MAX_ITEMS });
  }
  const dryRun = req.body?.dryRun === true;
  const results = [];
  for (const item of items) {
    try {
      results.push(await relinkContentMedia(item, relinkDeps, { dryRun }));
    } catch (err) {
      results.push({ id: item.id, status: "failed", error: String(err?.message || err).slice(0, 200) });
    }
  }
  console.log(JSON.stringify({ event: "relink_content_media", dryRun, results }));
  res.json({ dryRun, results });
});

// Renames quote image records to the poem their image shows (see
// graphic-retitle.js). The plan lives in docs/handoffs; old values are kept on
// each record in ocrRetitle.before.
const retitleDeps = {
  getGraphic: restoreOriginalDeps.getGraphic,
  updateGraphic: restoreOriginalDeps.updateGraphic,
  deleteValue: FieldValue.delete(),
  now: () => Date.now(),
};
app.post(getBoth("/internal/displayPreviews/retitle"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length || items.length > RETITLE_MAX_ITEMS || !items.every(validRetitleItem)) {
    return res.status(400).json({ error: "invalid_items", maxItems: RETITLE_MAX_ITEMS });
  }
  const dryRun = req.body?.dryRun === true;
  const results = [];
  for (const item of items) {
    try {
      results.push(await retitleGraphic(item, retitleDeps, { dryRun }));
    } catch (err) {
      results.push({ id: item.id, status: "failed", error: String(err?.message || err).slice(0, 200) });
    }
  }
  console.log(JSON.stringify({ event: "retitle_graphics", dryRun, results }));
  res.json({ dryRun, results });
});

// Fixes misspelled titles on graphics and points each at a copy of its image
// saved under the corrected name (see graphic-title-fix.js). The copy is made
// by the firebase.yml job first; old objects stay for the social calendars.
const titleFixDeps = {
  getGraphic: restoreOriginalDeps.getGraphic,
  updateGraphic: restoreOriginalDeps.updateGraphic,
  objectExists: async (name) => (await storage.bucket("poetrypleasebucket").file(name).exists())[0] === true,
  now: () => Date.now(),
};
app.post(getBoth("/internal/displayPreviews/fixTitles"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length || items.length > TITLE_FIX_MAX_ITEMS || !items.every(validTitleFixItem)) {
    return res.status(400).json({ error: "invalid_items", maxItems: TITLE_FIX_MAX_ITEMS });
  }
  const dryRun = req.body?.dryRun === true;
  const results = [];
  for (const item of items) {
    try {
      results.push(await fixGraphicTitle(item, titleFixDeps, { dryRun }));
    } catch (err) {
      results.push({ id: item.id, status: "failed", error: String(err?.message || err).slice(0, 200) });
    }
  }
  console.log(JSON.stringify({ event: "fix_graphic_titles", dryRun, results }));
  res.json({ dryRun, results });
});

// One content-cache refresh so finished previews reach the feed now instead of
// at the next natural rebuild.
app.post(getBoth("/internal/displayPreviews/refreshFeed"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) return res.status(401).json({ error: "invalid_api_key" });
  try {
    await invalidateContentCache("display_previews_refresh_feed");
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || "display_preview_refresh_failed" });
  }
});

app.get(getBoth("/internal/coverageCounts"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  try {
    const requestedLane = normalizeText(req.query?.lane || req.query?.type || "QI").toUpperCase();
    const result = requestedLane === "INT_FPI"
      ? await buildInternalIntFpiCoveragePayload()
      : await buildInternalCoverageCountsPayload(requestedLane);
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "coverage_counts_failed" });
  }
});

app.get(getBoth("/internal/contentScores"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  try {
    const result = await buildInternalContentScoresPayload(req.query?.type || "FPI");
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "content_scores_failed" });
  }
});

export function extractReturnedRepairAssetFields(payload = {}, note = "") {
  const explicitId = normalizeText(payload.replacementAssetId || "");
  const explicitLink = normalizeText(payload.replacementAssetLink || "");
  const noteText = normalizeText(note || payload.statusNote || "");
  const inferredId = noteText.match(/(?:^|\|\s*)Replacement\s+([^|\s]+)/i)?.[1] || "";
  const inferredLink = noteText.match(/https?:\/\/[^\s|]+/i)?.[0] || "";
  return {
    replacementAssetId: explicitId || normalizeText(inferredId),
    replacementAssetLink: explicitLink || normalizeText(inferredLink),
  };
}

function repairRequestJson(doc) {
  const data = doc.data() || {};
  const assets = extractReturnedRepairAssetFields(data, data.statusNote || "");
  const hasStructuredAsset = !!normalizeText(data.replacementAssetId || data.replacementAssetLink || "");
  const hasRecoveredAsset = !!normalizeText(assets.replacementAssetId || assets.replacementAssetLink || "");
  return {
    id: doc.id,
    ...data,
    replacementAssetId: data.replacementAssetId || assets.replacementAssetId || "",
    replacementAssetLink: data.replacementAssetLink || assets.replacementAssetLink || "",
    replacementAssetSource: hasStructuredAsset ? "structured" : (hasRecoveredAsset ? "status_note" : "missing"),
  };
}

export async function notifyWeaverRepair(requestId, apiKey, fetchImpl = fetch) {
  if (!requestId || !apiKey) throw new Error("repair_notification_configuration_missing");
  const response = await fetchImpl("https://weaver-912447899335.us-central1.run.app/api/repair-requests/notify", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({ repairRequestId: requestId }),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(`weaver_repair_notification_http_${response.status}`);
  const receipt = await response.json();
  const record = receipt?.records?.find((row) => row.poetryPleaseRepairRequestId === requestId);
  if (receipt?.ok !== true || receipt.repairRequestId !== requestId
    || receipt.fetchedCount !== 1 || receipt.processedCount !== 1
    || receipt.errorCount !== 0 || receipt.blockedCount !== 0 || !record
    || !record.repairDestination
    || (record.repairDestination === "pig" && (!record.pigJobId
      || record.weaverRepairStatus !== "waiting_on_pig"))) {
    throw new Error("weaver_repair_notification_invalid_receipt");
  }
  return {
    repairRequestId: requestId,
    repairDestination: record.repairDestination,
    pigJobId: record.pigJobId || "",
    weaverRepairStatus: record.weaverRepairStatus || "",
  };
}

app.get(getBoth("/internal/repairRequests"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }
  const requestedStatus = normalizeKey(req.query?.status || "requested");
  const allowedStatuses = new Set(["all", "requested", "in_progress", "returned", "resolved"]);
  if (!allowedStatuses.has(requestedStatus)) {
    return res.status(400).json({ error: "invalid_status" });
  }
  const snap = await db.collection(COLLECTIONS.contentRepairRequests).limit(250).get();
  const requests = snap.docs
    .map(repairRequestJson)
    .filter((row) => requestedStatus === "all" || normalizeKey(row.status) === requestedStatus)
    .sort((a, b) => (b.createdAt?._seconds || 0) - (a.createdAt?._seconds || 0));
  res.json({ ok: true, requests });
});

app.get(getBoth("/internal/repairRequests/:requestId"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }
  const requestId = normalizeText(req.params.requestId);
  if (!requestId) return res.status(400).json({ error: "missing_request_id" });
  const snap = await db.collection(COLLECTIONS.contentRepairRequests).doc(requestId).get();
  if (!snap.exists) return res.status(404).json({ error: "repair_request_not_found" });
  res.json({ ok: true, request: repairRequestJson(snap) });
});

app.post(getBoth("/internal/repairRequests/:requestId/status"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }
  const requestId = normalizeText(req.params.requestId);
  const status = normalizeKey(req.body?.status);
  const note = normalizeText(req.body?.note || "");
  if (!requestId) return res.status(400).json({ error: "missing_request_id" });
  if (!["in_progress", "returned", "resolved"].includes(status)) {
    return res.status(400).json({ error: "invalid_status" });
  }
  const ref = db.collection(COLLECTIONS.contentRepairRequests).doc(requestId);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: "repair_request_not_found" });
  const update = {
    status,
    statusNote: note,
    updatedAt: FieldValue.serverTimestamp(),
    history: FieldValue.arrayUnion({
      action: `status_${status}`,
      note,
      at: new Date().toISOString(),
      actor: "weaver",
    }),
  };
  if (status === "returned") {
    update.returnReviewStatus = "pending";
    update.returnReviewedAt = null;
    update.returnReviewedBy = null;
    update.returnReviewNote = "";
    update.returnedAt = FieldValue.serverTimestamp();
  }
  let replacementAssetSet;
  try {
    const original = snap.data() || {};
    if (req.body?.affectedCardIndex != null && req.body.affectedCardIndex !== original.affectedCardIndex) {
      return res.status(409).json({ error: "affected_card_index_changed" });
    }
    replacementAssetSet = status === "returned" ? repairAssetSetUpdate(original.assetSet, req.body?.assetSet, original.affectedCardIndex) : null;
  } catch (error) { return res.status(error.status || 400).json({ error: error.message }); }
  if (replacementAssetSet) {
    try {
      replacementAssetSet = await hostGraphicAssetSet(replacementAssetSet, snap.data()?.assetSet || [], snap.data()?.imageId || requestId);
    } catch (error) { return res.status(error.status || 502).json({ error: error.message || "replacement_asset_ingest_failed" }); }
    if (!["QI", "FPI"].includes(normalizeText(snap.data()?.contentType).toUpperCase())) {
      return res.status(400).json({ error: "asset_set_content_type_not_supported" });
    }
    update.replacementAssetSet = replacementAssetSet;
  }
  const returnedAssets = extractReturnedRepairAssetFields(req.body || {}, note);
  if (replacementAssetSet) {
    const replacementCard = repairReplacementCard(replacementAssetSet, snap.data()?.affectedCardIndex);
    returnedAssets.replacementAssetLink = replacementCard.assetPreviewUrl || replacementCard.assetUrl;
    returnedAssets.replacementAssetId = replacementCard.assetFileId;
  }
  if (returnedAssets.replacementAssetId) update.replacementAssetId = returnedAssets.replacementAssetId;
  if (returnedAssets.replacementAssetLink) update.replacementAssetLink = returnedAssets.replacementAssetLink;
  ["weaverJobId", "pigJobId"].forEach((field) => {
    const value = normalizeText(req.body?.[field] || "");
    if (value) update[field] = value;
  });
  await ref.set(update, { merge: true });
  const saved = await ref.get();
  res.json({ ok: true, request: repairRequestJson(saved) });
});

export function getRepairReviewDisposition(request = {}, decision = "") {
  const status = normalizeKey(request.status);
  const reviewStatus = normalizeKey(request.returnReviewStatus);
  if (status === "returned") return "apply";
  if (decision === "accepted" && status === "resolved" && reviewStatus === "accepted") {
    return "already_applied";
  }
  return "not_returned";
}

app.post(getBoth("/admin/contentRepairRequests/:requestId/review"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const requestId = normalizeText(req.params.requestId);
  const decision = normalizeKey(req.body?.decision);
  const note = normalizeText(req.body?.note || "");
  const correctedTitle = normalizeText(req.body?.correctedTitle || "");
  if (!requestId) return res.status(400).json({ error: "missing_request_id" });
  if (!["accepted", "rejected"].includes(decision)) {
    return res.status(400).json({ error: "invalid_decision" });
  }
  if (decision === "rejected" && !note) {
    return res.status(400).json({ error: "rejection_note_required" });
  }
  if (correctedTitle.length > 300) {
    return res.status(400).json({ error: "corrected_title_too_long" });
  }

  const ref = db.collection(COLLECTIONS.contentRepairRequests).doc(requestId);
  const initialSnap = await ref.get();
  if (!initialSnap.exists) return res.status(404).json({ error: "repair_request_not_found" });
  const initialRequest = initialSnap.data() || {};
  const initialDisposition = getRepairReviewDisposition(initialRequest, decision);
  if (initialDisposition === "already_applied") {
    return res.json({ ok: true, alreadyReviewed: true, request: repairRequestJson(initialSnap) });
  }
  if (initialDisposition !== "apply") {
    return res.status(409).json({ error: "repair_not_returned" });
  }
  if (decision === "accepted" && !correctedTitle && /\btitle\b|name of (?:the )?poem/i.test(
    `${initialRequest.requestNote || ""} ${initialRequest.issueReason || ""}`
  )) {
    return res.status(409).json({ error: "corrected_title_required" });
  }

  const returnedAssets = extractReturnedRepairAssetFields(
    initialRequest,
    initialRequest.statusNote || ""
  );
  let contentRecord = null;
  let contentRef = null;
  if (decision === "accepted") {
    if (!returnedAssets.replacementAssetLink) {
      return res.status(409).json({ error: "replacement_asset_link_required" });
    }
    const originalCollection = normalizeText(initialRequest.originalCollection);
    const originalDocId = normalizeText(initialRequest.originalDocId);
    const allowedCollections = new Set([
      COLLECTIONS.graphics,
      COLLECTIONS.excerpts,
      COLLECTIONS.fullPoems,
      COLLECTIONS.videos,
    ]);
    if (allowedCollections.has(originalCollection) && originalDocId) {
      const originalSnap = await db.collection(originalCollection).doc(originalDocId).get();
      if (originalSnap.exists) {
        contentRecord = {
          collection: originalCollection,
          docId: originalDocId,
          data: originalSnap.data() || {},
        };
      }
    }
    if (!contentRecord) {
      contentRecord = await findContentRecordByImageId(initialRequest.imageId || "");
    }
    if (!contentRecord) {
      return res.status(409).json({ error: "repair_original_content_not_found" });
    }
    contentRef = db.collection(contentRecord.collection).doc(contentRecord.docId);
  }

  const sourceFlagId = normalizeText(initialRequest.sourceFlagId);
  const sourceFlagRef = sourceFlagId
    ? db.collection(COLLECTIONS.contentFlags).doc(sourceFlagId)
    : null;
  const authorVoteUserIds = decision === "accepted" ? await getAuthorVoteUserIds() : new Set();
  const reviewResult = await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists) return { error: "repair_request_not_found", status: 404 };

    const request = snap.data() || {};
    const disposition = getRepairReviewDisposition(request, decision);
    if (disposition === "already_applied") {
      return { alreadyReviewed: true };
    }
    if (disposition !== "apply") {
      return { error: "repair_not_returned", status: 409 };
    }

    let supersededAuthorVoteCount = 0;
    if (decision === "accepted") {
      const imageId = normalizeText(request.imageId || "");
      if (!imageId || normalizeKey(imageId) !== normalizeKey(initialRequest.imageId)) {
        return { error: "repair_content_changed", status: 409 };
      }
      const currentReturnedAssets = extractReturnedRepairAssetFields(request, request.statusNote || "");
      if (!currentReturnedAssets.replacementAssetLink) {
        return { error: "replacement_asset_link_required", status: 409 };
      }
      const [currentContent, matchingFlags, matchingVotes, sourceFlag] = await Promise.all([
        transaction.get(contentRef),
        transaction.get(db.collection(COLLECTIONS.contentFlags).where("imageId", "==", imageId)),
        transaction.get(db.collection(COLLECTIONS.votes).where("imageId", "==", imageId)),
        sourceFlagRef ? transaction.get(sourceFlagRef) : Promise.resolve(null),
      ]);
      if (!currentContent.exists || (sourceFlagRef && (!sourceFlag?.exists
        || normalizeKey(sourceFlag.data()?.imageId) !== normalizeKey(imageId)))) {
        return { error: "repair_original_content_not_found", status: 409 };
      }
      const pendingFlags = matchingFlags.docs.filter((doc) => doc.data()?.status === "pending");
      if (pendingFlags.some((doc) => {
        const linkedRequestId = normalizeText(doc.data()?.repairRequestId);
        return linkedRequestId && linkedRequestId !== requestId;
      })) {
        return { error: "other_pending_repair_for_item", status: 409 };
      }
      const priorAuthorVotes = matchingVotes.docs.filter((doc) =>
        isActiveAuthorVote(doc.data() || {}, authorVoteUserIds)
      );
      supersededAuthorVoteCount = priorAuthorVotes.length;
      if (pendingFlags.length + priorAuthorVotes.length > 450) {
        return { error: "too_many_reviews_to_reopen", status: 409 };
      }
      const original = currentContent.data() || {};
      let nextAssetSet;
      try {
        if (request.assetSet && JSON.stringify(original.assetSet) !== JSON.stringify(request.assetSet)) {
          return { error: "repair_asset_set_changed", status: 409 };
        }
        nextAssetSet = repairAssetSetUpdate(request.assetSet, request.replacementAssetSet, request.affectedCardIndex);
      } catch (error) { return { error: error.message, status: error.status || 400 }; }
      const previousAssetLink = normalizeText(
        original.imageUrl
        || original.driveLink
        || original.cloudLink
        || original.videoUrl
        || original.youtubeUrl
        || ""
      );
      transaction.set(contentRef, {
        ...(correctedTitle ? { title: correctedTitle } : {}),
        ...(nextAssetSet ? { assetSet: nextAssetSet, previousAssetSet: original.assetSet || null } : {}),
        imageUrl: nextAssetSet ? (nextAssetSet[0].assetPreviewUrl || nextAssetSet[0].assetUrl) : currentReturnedAssets.replacementAssetLink,
        driveLink: nextAssetSet ? nextAssetSet[0].assetUrl : currentReturnedAssets.replacementAssetLink,
        replacementAssetId: currentReturnedAssets.replacementAssetId || "",
        previousAssetLink,
        activeRepairRequestId: requestId,
        repairReplacementActivatedAt: FieldValue.serverTimestamp(),
        repairReplacementActivatedBy: ctx.decoded.uid,
        repairReplacementActivatedByEmail: ctx.decoded.email || "",
        repairReplacementNote: note,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      const flagsToResolve = new Map(pendingFlags.map((doc) => [doc.id, doc.ref]));
      if (sourceFlag?.exists && sourceFlag.data()?.status === "pending") {
        flagsToResolve.set(sourceFlag.id, sourceFlagRef);
      }
      for (const flagRef of flagsToResolve.values()) {
        transaction.set(flagRef, {
          status: "resolved",
          resolution: "recreated",
          repairStatus: "resolved",
          reviewNote: note,
          reviewedAt: FieldValue.serverTimestamp(),
          reviewedBy: ctx.decoded.uid,
          reviewedByEmail: ctx.decoded.email || "",
          replacementAssetId: currentReturnedAssets.replacementAssetId || "",
          replacementAssetLink: currentReturnedAssets.replacementAssetLink,
          repairRequestId: requestId,
          moderationHistory: FieldValue.arrayUnion(buildFlagHistoryEntry(
            "replacement_accepted",
            { uid: ctx.decoded.uid, email: ctx.decoded.email },
            note
          )),
        }, { merge: true });
      }
      for (const vote of priorAuthorVotes) {
        transaction.update(vote.ref, {
          supersededAt: FieldValue.serverTimestamp(),
          supersededReason: "content_corrected",
          supersededByRepairRequestId: requestId,
        });
      }
      if (priorAuthorVotes.length) {
        transaction.set(db.collection(COLLECTIONS.systemState).doc(RATINGS_SNAPSHOT_DOC_ID), {
          invalidatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
    }

    transaction.set(ref, {
      status: decision === "accepted" ? "resolved" : "returned",
      returnReviewStatus: decision,
      returnReviewedAt: FieldValue.serverTimestamp(),
      returnReviewedBy: ctx.decoded.uid,
      returnReviewedByEmail: ctx.decoded.email || "",
      returnReviewNote: note,
      replacementActivated: decision === "accepted",
      replacementActivatedAt: decision === "accepted" ? FieldValue.serverTimestamp() : null,
      replacementActivatedCollection: decision === "accepted" ? contentRecord.collection : "",
      replacementActivatedDocId: decision === "accepted" ? contentRecord.docId : "",
      ...(decision === "accepted" ? {
        ...(correctedTitle ? { acceptedCorrectedTitle: correctedTitle } : {}),
        reopenedAuthorVoteCount: supersededAuthorVoteCount,
        authorVotingReopenedAt: FieldValue.serverTimestamp(),
        authorNoticeStatus: "awaiting_approval",
      } : {}),
      updatedAt: FieldValue.serverTimestamp(),
      history: FieldValue.arrayUnion({
        action: `return_${decision}`,
        note,
        at: new Date().toISOString(),
        actor: ctx.decoded.email || ctx.decoded.uid,
      }),
    }, { merge: true });
    return { alreadyReviewed: false, supersededAuthorVoteCount };
  });

  if (reviewResult.error) {
    return res.status(reviewResult.status).json({ error: reviewResult.error });
  }
  if (decision === "accepted" && !reviewResult.alreadyReviewed) {
    await invalidateContentCache(`repair_replacement_accepted:${requestId}`);
    invalidateFlaggedContentCache();
    if (reviewResult.supersededAuthorVoteCount) invalidateRatingsSnapshot();
    await invalidateScoreboardSnapshot(`repair_replacement_accepted:${requestId}`);
  }
  const saved = await ref.get();
  res.json({
    ok: true,
    alreadyReviewed: reviewResult.alreadyReviewed,
    supersededAuthorVoteCount: reviewResult.supersededAuthorVoteCount || 0,
    request: repairRequestJson(saved),
  });
});

// A duplicate merge may have hidden the repaired item in favour of a kept copy; load that copy and its votes too.
async function loadRepairKeptCopy(collection, contentData, get = (target) => target.get()) {
  const keptId = normalizeText(contentData?.maintenanceDuplicateOf);
  if (!keptId || keptId.includes("/")) return { keptCopy: null, keptVotes: [] };
  const [kept, votes] = await Promise.all([
    get(db.collection(collection).doc(keptId)),
    get(db.collection(COLLECTIONS.votes).where("imageId", "==", keptId)),
  ]);
  return { keptCopy: kept.exists ? { ...kept.data(), imageId: kept.data().imageId || keptId } : null,
    keptVotes: votes.docs.map((doc) => ({ ...doc.data(), id: doc.id })) };
}

async function loadAuthorRepairNotice(ref, transaction = null) {
  const get = (target) => transaction ? transaction.get(target) : target.get();
  const snap = await get(ref);
  if (!snap.exists) throw new Error("repair_request_not_found");
  const request = snap.data();
  const collection = request.replacementActivatedCollection;
  const docId = request.replacementActivatedDocId;
  if (![COLLECTIONS.graphics, COLLECTIONS.excerpts].includes(collection) || !docId || docId.includes("/")) {
    throw new Error("repair_original_content_not_found");
  }
  const [content, profiles, users, votes] = await Promise.all([
    get(db.collection(collection).doc(docId)),
    get(db.collection(COLLECTIONS.authorProfiles)),
    get(db.collection(COLLECTIONS.users).where("roles", "array-contains", "author")),
    get(db.collection(COLLECTIONS.votes).where("imageId", "==", normalizeText(request.imageId))),
  ]);
  if (!content.exists) throw new Error("repair_original_content_not_found");
  const rows = (snapshot) => snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
  const { keptCopy, keptVotes } = await loadRepairKeptCopy(collection, content.data(), get);
  return { request, plan: buildAuthorRepairNoticePlan({ requestId: ref.id, request, content: content.data(), keptCopy,
    profiles: rows(profiles), users: rows(users), votes: [...rows(votes), ...keptVotes] }) };
}

app.get(getBoth("/admin/contentRepairRequests/:requestId/authorNotice"), async (req, res) => {
  if (!await requireRole(req, res, ["admin"])) return;
  const ref = db.collection(COLLECTIONS.contentRepairRequests).doc(normalizeText(req.params.requestId));
  try {
    const { request, plan } = await loadAuthorRepairNotice(ref);
    return res.json({ ok: true, ...plan, canSend: BROADER_EMAIL_SENDS_ENABLED,
      authorDelivery: request.authorNoticeDeliveries?.[repairNoticeDeliveryKey(plan, false)] || null,
      testDelivery: request.authorNoticeDeliveries?.[repairNoticeDeliveryKey(plan, true)] || null,
    });
  } catch (error) {
    return res.status(409).json({ error: error.message });
  }
});

app.post(getBoth("/admin/contentRepairRequests/:requestId/authorNotice/send"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const testOnly = req.body?.testOnly === true;
  // Real fixed-it emails now go out bundled per author, with approval, from Admin > Author updates.
  if (!testOnly) return res.status(409).json({ error: "repair_notices_moved_to_author_updates" });
  const apiKey = MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value();
  if (!apiKey) return res.status(503).json({ error: "author_invite_mail_not_configured" });
  const ref = db.collection(COLLECTIONS.contentRepairRequests).doc(normalizeText(req.params.requestId));
  let plan, deliveryKey;
  try {
    await db.runTransaction(async (transaction) => {
      const loaded = await loadAuthorRepairNotice(ref, transaction);
      plan = loaded.plan;
      if (plan.previewHash !== req.body?.previewHash) throw new Error("notice_changed_preview_again");
      deliveryKey = repairNoticeDeliveryKey(plan, testOnly);
      if (!repairNoticeCanReserve(loaded.request.authorNoticeDeliveries?.[deliveryKey])) throw new Error("repair_notice_already_attempted");
      transaction.set(ref, { authorNoticeDeliveries: { [deliveryKey]: {
        revision: plan.revision, previewHash: plan.previewHash, testOnly,
        email: testOnly ? AUTHOR_INVITE_TEST_EMAIL : plan.recipient.email,
        status: "sending", createdAt: FieldValue.serverTimestamp(), createdBy: ctx.decoded.uid,
      } } }, { merge: true });
    });
  } catch (error) {
    return res.status(409).json({ error: error.message });
  }
  const email = testOnly ? AUTHOR_INVITE_TEST_EMAIL : plan.recipient.email;
  const message = testOnly ? { subject: `[TEST] ${plan.message.subject}`,
    text: `Controlled repair-notice test to Sam. Intended author: ${plan.recipient.email}\n\n${plan.message.text}` } : plan.message;
  let delivery;
  try {
    delivery = await sendAuthorInviteWithMandrill({ apiKey, email, message, tag: testOnly ? "poetry-please-repair-test" : "poetry-please-author-repair" });
  } catch (error) {
    await ref.update({ [`authorNoticeDeliveries.${deliveryKey}.status`]: "uncertain" });
    return res.status(502).json({ error: "repair_notice_send_unconfirmed" });
  }
  await ref.update({
    [`authorNoticeDeliveries.${deliveryKey}.status`]: "sent",
    [`authorNoticeDeliveries.${deliveryKey}.providerStatus`]: delivery.status,
    [`authorNoticeDeliveries.${deliveryKey}.messageId`]: delivery.messageId,
    [`authorNoticeDeliveries.${deliveryKey}.sentAt`]: FieldValue.serverTimestamp(),
    ...(!testOnly ? { authorNoticeStatus: "sent" } : {}),
  });
  return res.json({ ok: true, testOnly, email, delivery });
});

// ---- Author updates: accepted fixes bundled into one approved email per author (author suite) ----
const AUTHOR_UPDATE_DRAFTS = "authorUpdateDrafts"; // one doc per author account: held items, approval, last test
const AUTHOR_UPDATE_EMAILS = "authorUpdateEmails"; // delivery log, one doc per email attempt
const AUTHOR_UPDATE_SETTINGS = db.collection("authorUpdateSettings").doc("global"); // { paused }

async function loadAuthorUpdateQueue() {
  const [requests, profiles, users, states, settings] = await Promise.all([
    db.collection(COLLECTIONS.contentRepairRequests).where("returnReviewStatus", "==", "accepted").get(),
    db.collection(COLLECTIONS.authorProfiles).get(),
    db.collection(COLLECTIONS.users).where("roles", "array-contains", "author").get(),
    db.collection(AUTHOR_UPDATE_DRAFTS).get(),
    AUTHOR_UPDATE_SETTINGS.get(),
  ]);
  const rows = (snapshot) => snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
  const profileRows = rows(profiles);
  const userRows = rows(users);
  const waiting = requests.docs.filter((doc) => {
    const request = doc.data();
    return request.status === "resolved" && request.replacementActivated && !repairAlreadyAnnounced(request);
  });
  const candidates = await Promise.all(waiting.map(async (doc) => {
    const request = doc.data();
    const collection = request.replacementActivatedCollection;
    const docId = request.replacementActivatedDocId;
    try {
      if (![COLLECTIONS.graphics, COLLECTIONS.excerpts].includes(collection) || !docId || docId.includes("/")) {
        throw new Error("repair_original_content_not_found");
      }
      const [content, votes] = await Promise.all([
        db.collection(collection).doc(docId).get(),
        db.collection(COLLECTIONS.votes).where("imageId", "==", normalizeText(request.imageId)).get(),
      ]);
      if (!content.exists) throw new Error("repair_original_content_not_found");
      const { keptCopy, keptVotes } = await loadRepairKeptCopy(collection, content.data());
      const plan = buildAuthorRepairNoticePlan({ requestId: doc.id, request, content: content.data(), keptCopy,
        profiles: profileRows, users: userRows, votes: [...rows(votes), ...keptVotes] });
      return { requestId: doc.id, request, plan };
    } catch (error) {
      return { requestId: doc.id, request, error: error.message };
    }
  }));
  const stateMap = Object.fromEntries(states.docs.map((doc) => [doc.id, doc.data()]));
  return { ...buildAuthorUpdateQueue({ candidates, states: stateMap }), states: stateMap,
    paused: Boolean(settings.exists && settings.data().paused) };
}

const authorUpdateSwitches = () => ({ authorUpdates: AUTHOR_UPDATE_SENDS_ENABLED, broader: BROADER_EMAIL_SENDS_ENABLED });
const authorUpdateJson = (draft) => ({ ...draft, approval: draft.approval ? {
  approvedBy: draft.approval.approvedBy, approvedAt: draft.approval.approvedAt?.toDate?.()?.toISOString?.() || null,
} : null, lastTest: draft.lastTest ? { status: draft.lastTest.status, attemptMs: draft.lastTest.attemptMs || 0 } : null });

app.get(getBoth("/admin/authorUpdates"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  try {
    const [queue, log] = await Promise.all([
      loadAuthorUpdateQueue(),
      db.collection(AUTHOR_UPDATE_EMAILS).orderBy("createdAt", "desc").limit(30).get(),
    ]);
    const switches = authorUpdateSwitches();
    return res.json({ ok: true, drafts: queue.drafts.map(authorUpdateJson), skipped: queue.skipped, paused: queue.paused,
      switches, canSend: switches.authorUpdates && switches.broader && !queue.paused,
      canApprove: canApproveAuthorUpdates(ctx.decoded.email),
      log: log.docs.map((doc) => {
        const row = doc.data();
        return { id: doc.id, testOnly: Boolean(row.testOnly), email: row.email, authorName: row.authorName,
          itemCount: (row.requestIds || []).length, status: row.status, approvedBy: row.approvedBy || "",
          messageId: row.messageId || "", createdAt: row.createdAt?.toDate?.()?.toISOString?.() || null };
      }) });
  } catch (error) {
    console.error("author updates load failed", error);
    return res.status(500).json({ error: "author_updates_load_failed" });
  }
});

app.post(getBoth("/admin/authorUpdates/pause"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const paused = req.body?.paused !== false;
  // Any admin can pause; only an approver can resume.
  if (!paused && !canApproveAuthorUpdates(ctx.decoded.email)) return res.status(403).json({ error: "author_update_approver_only" });
  await AUTHOR_UPDATE_SETTINGS.set({ paused, updatedBy: ctx.decoded.email || ctx.decoded.uid,
    updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return res.json({ ok: true, paused });
});

async function findAuthorUpdateDraft(userId) {
  const queue = await loadAuthorUpdateQueue();
  const draft = queue.drafts.find((row) => row.recipient.userId === userId);
  return { queue, draft };
}

app.post(getBoth("/admin/authorUpdates/:userId/hold"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const userId = normalizeText(req.params.userId);
  const requestId = normalizeText(req.body?.requestId);
  if (!userId || userId.includes("/") || !requestId) return res.status(400).json({ error: "invalid_author_update_item" });
  const held = req.body?.held !== false;
  await db.collection(AUTHOR_UPDATE_DRAFTS).doc(userId).set({
    heldRequestIds: held ? FieldValue.arrayUnion(requestId) : FieldValue.arrayRemove(requestId),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  return res.json({ ok: true, held });
});

app.post(getBoth("/admin/authorUpdates/:userId/approve"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  if (!canApproveAuthorUpdates(ctx.decoded.email)) return res.status(403).json({ error: "author_update_approver_only" });
  const userId = normalizeText(req.params.userId);
  const approve = req.body?.approve !== false;
  const { draft } = await findAuthorUpdateDraft(userId);
  if (approve) {
    if (!draft?.message) return res.status(409).json({ error: "author_update_has_no_items" });
    if (req.body?.draftHash !== draft.draftHash) return res.status(409).json({ error: "draft_changed_preview_again" });
  }
  await db.collection(AUTHOR_UPDATE_DRAFTS).doc(userId).set({
    approval: approve ? { draftHash: draft.draftHash, approvedBy: ctx.decoded.email, approvedUid: ctx.decoded.uid,
      itemCount: draft.items.length, approvedAt: FieldValue.serverTimestamp() } : FieldValue.delete(),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  return res.json({ ok: true, approved: approve });
});

app.post(getBoth("/admin/authorUpdates/:userId/send"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const testOnly = req.body?.testOnly === true;
  const userId = normalizeText(req.params.userId);
  const apiKey = MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value();
  if (!apiKey) return res.status(503).json({ error: "author_invite_mail_not_configured" });
  const { queue, draft } = await findAuthorUpdateDraft(userId);
  if (!draft?.message) return res.status(409).json({ error: "author_update_has_no_items" });
  if (req.body?.draftHash !== draft.draftHash) return res.status(409).json({ error: "draft_changed_preview_again" });
  const stateRef = db.collection(AUTHOR_UPDATE_DRAFTS).doc(userId);

  if (testOnly) {
    let reserved = false;
    await db.runTransaction(async (transaction) => {
      const prior = (await transaction.get(stateRef)).data()?.lastTest || {};
      if (!authorInviteTestCanResend(prior.status, prior.attemptMs, Date.now())) return;
      reserved = true;
      transaction.set(stateRef, { lastTest: { status: "sending", attemptMs: Date.now(), draftHash: draft.draftHash,
        by: ctx.decoded.email || ctx.decoded.uid } }, { merge: true });
    });
    if (!reserved) return res.status(429).json({ error: "author_update_test_recently_sent" });
    try {
      const delivery = await sendAuthorInviteWithMandrill({ apiKey, email: AUTHOR_INVITE_TEST_EMAIL,
        message: authorUpdateTestMessage(draft, AUTHOR_INVITE_TEST_EMAIL), tag: "poetry-please-author-update-test" });
      await stateRef.set({ lastTest: { status: "sent", messageId: delivery.messageId } }, { merge: true });
      return res.json({ ok: true, testOnly, email: AUTHOR_INVITE_TEST_EMAIL, delivery });
    } catch (error) {
      await stateRef.set({ lastTest: { status: "uncertain" } }, { merge: true });
      return res.status(502).json({ error: "author_update_send_unconfirmed" });
    }
  }

  const state = queue.states[userId] || {};
  const blocker = authorUpdateSendBlocker({ draft, requestedHash: req.body?.draftHash, switches: authorUpdateSwitches(),
    paused: queue.paused, inFlight: Boolean(state.sendingDeliveryId) });
  if (blocker) return res.status(409).json({ error: blocker });
  const deliveryId = authorUpdateDeliveryId(draft, false);
  const logRef = db.collection(AUTHOR_UPDATE_EMAILS).doc(deliveryId);
  const requestRefs = draft.items.map((item) => db.collection(COLLECTIONS.contentRepairRequests).doc(item.requestId));
  try {
    await db.runTransaction(async (transaction) => {
      const [stateSnap, logSnap, settingsSnap, ...requestSnaps] = await Promise.all([
        transaction.get(stateRef), transaction.get(logRef), transaction.get(AUTHOR_UPDATE_SETTINGS),
        ...requestRefs.map((ref) => transaction.get(ref)),
      ]);
      const current = stateSnap.data() || {};
      if (settingsSnap.data()?.paused) throw new Error("author_updates_paused");
      if (current.approval?.draftHash !== draft.draftHash) throw new Error("author_update_not_approved");
      if (current.sendingDeliveryId || logSnap.exists) throw new Error("author_update_already_attempted");
      if (requestSnaps.some((snap) => !snap.exists || repairAlreadyAnnounced(snap.data()))) throw new Error("draft_changed_preview_again");
      transaction.set(logRef, { testOnly: false, userId, email: draft.recipient.email, authorName: draft.recipient.name,
        requestIds: draft.items.map((item) => item.requestId), subject: draft.message.subject, text: draft.message.text,
        draftHash: draft.draftHash, approvedBy: current.approval.approvedBy || "", sentBy: ctx.decoded.email || ctx.decoded.uid,
        status: "sending", createdAt: FieldValue.serverTimestamp() });
      requestRefs.forEach((ref) => transaction.update(ref, { authorUpdateEmailId: deliveryId, authorNoticeStatus: "sending" }));
      transaction.set(stateRef, { sendingDeliveryId: deliveryId }, { merge: true });
    });
  } catch (error) {
    return res.status(409).json({ error: error.message });
  }
  let delivery;
  try {
    delivery = await sendAuthorInviteWithMandrill({ apiKey, email: draft.recipient.email, message: draft.message,
      tag: "poetry-please-author-update" });
  } catch (error) {
    // Never retried automatically: the items stay attached to this email and the log shows it as uncertain.
    const batch = db.batch();
    batch.update(logRef, { status: "uncertain", finishedAt: FieldValue.serverTimestamp() });
    requestRefs.forEach((ref) => batch.update(ref, { authorNoticeStatus: "uncertain" }));
    batch.set(stateRef, { sendingDeliveryId: FieldValue.delete(), approval: FieldValue.delete() }, { merge: true });
    await batch.commit();
    return res.status(502).json({ error: "author_update_send_unconfirmed" });
  }
  const batch = db.batch();
  batch.update(logRef, { status: "sent", providerStatus: delivery.status, messageId: delivery.messageId,
    finishedAt: FieldValue.serverTimestamp() });
  requestRefs.forEach((ref) => batch.update(ref, { authorNoticeStatus: "sent" }));
  batch.set(stateRef, { sendingDeliveryId: FieldValue.delete(), approval: FieldValue.delete(), heldRequestIds: draft.heldItems.map((item) => item.requestId) }, { merge: true });
  await batch.commit();
  return res.json({ ok: true, testOnly: false, email: draft.recipient.email, delivery });
});

app.get(getBoth("/internal/userCoverage"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  const email = normalizeText(req.query?.email).toLowerCase();
  const contentType = normalizeText(req.query?.type || "FP").toUpperCase();
  const releaseCatalog = normalizeText(req.query?.catalog || "");
  if (!email) return res.status(400).json({ error: "missing_email" });

  try {
    // Read only this user's votes; a full votes scan here was a billing hot path.
    const userIdVariants = Array.from(new Set([email, normalizeText(req.query?.email)].filter(Boolean)));
    const [allContent, votedIdSets, flaggedIds] = await Promise.all([
      getAllContentCached(),
      Promise.all(userIdVariants.map((userId) => getUniqueVotedImageIdsByUser(userId))),
      getFlaggedContentIds(),
    ]);
    const matching = allContent.filter((item) => (
      normalizeText(item.imageType).toUpperCase() === contentType
      && (!releaseCatalog || normalizeKey(item.releaseCatalog) === normalizeKey(releaseCatalog))
      && normalizeText(item.imageId)
    ));
    const eligible = matching.filter((item) => !flaggedIds.has(normalizeKey(item.imageId)));
    const votedIds = new Set(votedIdSets.flatMap((ids) => Array.from(ids)).map(normalizeKey).filter(Boolean));
    const remaining = eligible.filter((item) => !votedIds.has(normalizeKey(item.imageId)));

    res.json({
      ok: true,
      email,
      contentType,
      releaseCatalog,
      scoreboardTotal: matching.length,
      flaggedCount: matching.length - eligible.length,
      eligibleTotal: eligible.length,
      votedEligibleCount: eligible.filter((item) => votedIds.has(normalizeKey(item.imageId))).length,
      remainingCount: remaining.length,
      remaining: remaining.slice(0, 100).map((item) => ({
        imageId: item.imageId,
        title: item.title || "",
        book: item.book || "",
      })),
    });
  } catch (err) {
    res.status(500).json({ error: "user_coverage_failed", message: err.message || "unknown_error" });
  }
});

app.get(getBoth("/internal/contentFlagAudit"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  const contentType = normalizeText(req.query?.type || "").toUpperCase();
  const status = normalizeText(req.query?.status || "pending").toLowerCase();
  try {
    const snap = await db.collection(COLLECTIONS.contentFlags).limit(1000).get();
    const flags = snap.docs
      .map((doc) => ({ id: doc.id, ...(doc.data() || {}) }))
      .filter((flag) => !contentType || normalizeText(flag.imageType).toUpperCase() === contentType)
      .filter((flag) => !status || normalizeText(flag.status || "pending").toLowerCase() === status)
      .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt))
      .map((flag) => ({
        id: flag.id,
        imageId: flag.imageId || "",
        imageType: flag.imageType || "",
        title: flag.title || "",
        author: flag.author || "",
        book: flag.book || "",
        releaseCatalog: flag.releaseCatalog || "",
        qualityLane: flag.qualityLane || "",
        note: flag.note || "",
        status: flag.status || "pending",
        resolution: flag.resolution || "",
        reviewNote: flag.reviewNote || "",
        flaggedByEmail: flag.flaggedByEmail || "",
        createdAt: flag.createdAt || null,
      }));
    res.json({ ok: true, contentType, status, count: flags.length, flags });
  } catch (err) {
    res.status(500).json({ error: "content_flag_audit_failed", message: err.message || "unknown_error" });
  }
});

app.get(getBoth("/internal/contentSnapshotHealth"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  try {
    const startedAt = Date.now();
    const snapshot = await readContentSnapshot();
    if (!snapshot) {
      return res.json({
        ok: true,
        available: false,
        storagePath: CONTENT_SNAPSHOT_PATH,
        version: CONTENT_SNAPSHOT_VERSION,
        snapshotReadDurationMs: Date.now() - startedAt,
        memoryCache: {
          available: Array.isArray(contentCache.payload),
          contentCount: Array.isArray(contentCache.payload) ? contentCache.payload.length : 0,
          ageMs: contentCache.builtAt ? Math.max(Date.now() - contentCache.builtAt, 0) : null,
        },
      });
    }
    const ageMs = Math.max(Date.now() - snapshot.builtAtMs, 0);
    res.json({
      ok: true,
      available: true,
      readable: true,
      storagePath: snapshot.storagePath,
      version: CONTENT_SNAPSHOT_VERSION,
      builtAtMs: snapshot.builtAtMs,
      ageMs,
      ttlMs: CONTENT_SNAPSHOT_TTL_MS,
      stale: ageMs >= CONTENT_SNAPSHOT_TTL_MS,
      contentCount: snapshot.payload.length,
      snapshotReadDurationMs: Date.now() - startedAt,
      memoryCache: {
        available: Array.isArray(contentCache.payload),
        contentCount: Array.isArray(contentCache.payload) ? contentCache.payload.length : 0,
        ageMs: contentCache.builtAt ? Math.max(Date.now() - contentCache.builtAt, 0) : null,
      },
    });
  } catch (err) {
    console.error("Content snapshot health check failed", err);
    res.status(500).json({
      ok: false,
      error: "content_snapshot_health_failed",
      message: err.message || "unknown_error",
    });
  }
});

app.get(getBoth("/internal/contentDuplicateAudit"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  try {
    const limit = Math.max(1, Math.min(Number(req.query?.limit) || 250, 500));
    const duplicates = await getEnrichedContentDuplicateRows(limit);
    res.json({ ok: true, count: duplicates.length, duplicates });
  } catch (err) {
    console.error("Content duplicate audit failed", err);
    res.status(500).json({ error: "content_duplicate_audit_failed", message: err.message || "unknown_error" });
  }
});

app.post(getBoth("/internal/contentDuplicateAudit/pruneMissing"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  try {
    const duplicates = await getEnrichedContentDuplicateRows(500);
    const staleRows = duplicates.filter((row) => !row.capturedContentFound || !row.primaryContentFound);
    const dryRun = req.body?.dryRun !== false;
    if (!dryRun) {
      for (let index = 0; index < staleRows.length; index += 400) {
        const batch = db.batch();
        staleRows.slice(index, index + 400).forEach((row) => {
          batch.delete(db.collection(COLLECTIONS.contentDuplicates).doc(row.id));
        });
        await batch.commit();
      }
    }
    res.json({
      ok: true,
      dryRun,
      checkedCount: duplicates.length,
      removedCount: dryRun ? 0 : staleRows.length,
      staleCount: staleRows.length,
    });
  } catch (err) {
    console.error("Content duplicate prune failed", err);
    res.status(500).json({ error: "content_duplicate_prune_failed", message: err.message || "unknown_error" });
  }
});

app.get(getBoth("/internal/excerptDuplicateCandidates"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }

  const snap = await db.collection(COLLECTIONS.excerpts).get();
  const groups = new Map();
  snap.docs.forEach((doc) => {
    const data = doc.data() || {};
    const fingerprint = buildExcerptFingerprint(data.excerpt);
    if (!fingerprint) return;
    groups.set(fingerprint, [...(groups.get(fingerprint) || []), {
      id: doc.id,
      imageId: data.imageId || data.imageID || doc.id,
      author: data.author || "",
      book: data.book || "",
      title: data.poem || data.title || "",
      excerpt: data.excerpt || "",
      releaseCatalog: data.releaseCatalog || "",
      bookShortener: data.bookShortener || "",
    }]);
  });

  const duplicateGroups = Array.from(groups.entries())
    .filter(([, items]) => items.length > 1)
    .map(([fingerprint, items]) => ({ fingerprint, items }));
  res.json({
    ok: true,
    checkedCount: snap.size,
    duplicateGroupCount: duplicateGroups.length,
    duplicateItemCount: duplicateGroups.reduce((sum, group) => sum + group.items.length - 1, 0),
    groups: duplicateGroups,
  });
});

app.post(getBoth("/internal/resolveExcerptDuplicates"), async (req, res) => {
  if (!hasValidPoetryPleaseApiKey(req)) {
    return res.status(401).json({ error: "invalid_api_key" });
  }
  if (normalizeText(req.body?.confirm) !== "DELETE_CATALOG_MISMATCHED_EXCERPTS") {
    return res.status(400).json({ error: "confirmation_required" });
  }

  const resolutions = Array.isArray(req.body?.resolutions) ? req.body.resolutions.slice(0, 250) : [];
  if (!resolutions.length) return res.status(400).json({ error: "missing_resolutions" });

  const results = [];
  let deletedExcerptCount = 0;
  let migratedVoteCount = 0;
  let removedRedundantVoteCount = 0;
  let resolvedLedgerCount = 0;

  for (const resolution of resolutions) {
    const keepId = normalizeText(resolution?.keepId);
    const deleteIds = uniq(resolution?.deleteIds || []).filter((id) => id && id !== keepId).slice(0, 25);
    if (!keepId || !deleteIds.length) {
      results.push({ ok: false, keepId, error: "invalid_resolution" });
      continue;
    }

    const keepRef = db.collection(COLLECTIONS.excerpts).doc(keepId);
    const [keepSnap, ...deleteSnaps] = await Promise.all([
      keepRef.get(),
      ...deleteIds.map((id) => db.collection(COLLECTIONS.excerpts).doc(id).get()),
    ]);
    if (!keepSnap.exists || deleteSnaps.some((snap) => !snap.exists)) {
      results.push({ ok: false, keepId, deleteIds, error: "excerpt_not_found" });
      continue;
    }

    const keepFingerprint = buildExcerptFingerprint(keepSnap.data()?.excerpt);
    const mismatched = deleteSnaps.find((snap) => buildExcerptFingerprint(snap.data()?.excerpt) !== keepFingerprint);
    if (!keepFingerprint || mismatched) {
      results.push({ ok: false, keepId, deleteIds, error: "excerpt_text_not_equivalent" });
      continue;
    }

    const voteDocs = [];
    for (const imageId of [keepId, ...deleteIds]) {
      const voteSnap = await db.collection(COLLECTIONS.votes).where("imageId", "==", imageId).get();
      voteSnap.docs.forEach((doc) => voteDocs.push(doc));
    }
    const votesByUser = new Map();
    voteDocs.forEach((doc) => {
      const data = doc.data() || {};
      const userKey = normalizeKey(data.userId || data.email || `vote:${doc.id}`);
      votesByUser.set(userKey, [...(votesByUser.get(userKey) || []), doc]);
    });

    for (const docs of votesByUser.values()) {
      docs.sort((a, b) => timestampToMs(b.data()?.timestamp) - timestampToMs(a.data()?.timestamp));
      const winner = docs[0];
      if (normalizeText(winner.data()?.imageId) !== keepId) {
        await winner.ref.set({ imageId: keepId }, { merge: true });
        migratedVoteCount += 1;
      }
      for (const redundant of docs.slice(1)) {
        await redundant.ref.delete();
        removedRedundantVoteCount += 1;
      }
    }

    await Promise.all(deleteSnaps.map((snap) => snap.ref.delete()));
    deletedExcerptCount += deleteSnaps.length;

    const ledgerRefs = new Map();
    for (const deleteId of deleteIds) {
      const [capturedSnap, primarySnap] = await Promise.all([
        db.collection(COLLECTIONS.contentDuplicates).where("imageId", "==", deleteId).get(),
        db.collection(COLLECTIONS.contentDuplicates).where("duplicateOfImageId", "==", deleteId).get(),
      ]);
      [...capturedSnap.docs, ...primarySnap.docs].forEach((doc) => ledgerRefs.set(doc.id, doc.ref));
    }
    for (const ref of ledgerRefs.values()) {
      await ref.set({
        status: "confirmed_duplicate",
        reviewDecision: "catalog_cleanup",
        reviewNote: `Catalog formatting retained in ${keepId}.`,
        reviewedBy: "internal_catalog_cleanup",
        reviewedAt: FieldValue.serverTimestamp(),
        moderationHistory: FieldValue.arrayUnion(buildDuplicateHistoryEntry(
          "duplicate_resolved",
          { uid: "internal_catalog_cleanup", email: "" },
          `Catalog formatting retained in ${keepId}.`,
          { reviewDecision: "catalog_cleanup", primaryImageId: keepId }
        )),
      }, { merge: true });
      resolvedLedgerCount += 1;
    }

    results.push({ ok: true, keepId, deletedIds: deleteIds });
  }

  if (migratedVoteCount || removedRedundantVoteCount) await resetVotesLedger("catalog_excerpt_duplicate_cleanup");
  if (deletedExcerptCount || migratedVoteCount || removedRedundantVoteCount) {
    await invalidateContentCache("catalog_excerpt_duplicate_cleanup");
    ratingsCache.builtAt = 0;
    ratingsCache.payload = null;
    ratingsCache.inFlight = null;
    await invalidateScoreboardSnapshot("catalog_excerpt_duplicate_cleanup");
  }

  res.json({
    ok: true,
    resolutionCount: results.filter((row) => row.ok).length,
    errorCount: results.filter((row) => !row.ok).length,
    deletedExcerptCount,
    migratedVoteCount,
    removedRedundantVoteCount,
    resolvedLedgerCount,
    results,
  });
});

app.post(getBoth("/admin/contentLibrary/deleteByIds"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const type = normalizeKey(req.body?.type);
  const collection = collectionForContentType(type);
  const ids = uniq(req.body?.ids || []);
  if (!collection) return res.status(400).json({ error: "invalid_content_type" });
  if (!ids.length) return res.status(400).json({ error: "missing_ids" });

  const deleted = [];
  const missing = [];
  for (const id of ids.slice(0, 500)) {
    const resolved = await resolveContentRefForDelete(collection, id, type);
    if (!resolved?.ref) {
      missing.push(id);
      continue;
    }
    await resolved.ref.delete();
    deleted.push(id);
  }
  if (deleted.length) {
    await invalidateContentCache(`content_delete:${type}`);
    await invalidateScoreboardSnapshot(`content_delete:${type}`);
  }
  res.json({ ok: true, deletedCount: deleted.length, missingCount: missing.length, deleted, missing });
});

app.post(getBoth("/admin/contentLibrary/deleteByDate"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const type = normalizeKey(req.body?.type);
  const collection = collectionForContentType(type);
  const targetDate = normalizeText(req.body?.targetDate);
  if (!collection) return res.status(400).json({ error: "invalid_content_type" });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return res.status(400).json({ error: "invalid_target_date" });

  const snap = await db.collection(collection).limit(1000).get();
  const matches = snap.docs.filter((doc) => {
    if (type === "youtube" && normalizeKey(doc.data()?.imageType) !== "yt") return false;
    const createdAt = doc.data()?.createdAt;
    const date = createdAt?.toDate ? createdAt.toDate() : (createdAt ? new Date(createdAt) : null);
    if (!date || Number.isNaN(date.getTime())) return false;
    return date.toISOString().slice(0, 10) === targetDate;
  });

  await Promise.all(matches.map((doc) => doc.ref.delete()));
  if (matches.length) {
    await invalidateContentCache(`content_delete_by_date:${type}:${targetDate}`);
    await invalidateScoreboardSnapshot(`content_delete_by_date:${type}:${targetDate}`);
  }
  res.json({ ok: true, deletedCount: matches.length, targetDate });
});

app.post(getBoth("/admin/contentFlags/:flagId/editText"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;

  const flagId = normalizeText(req.params.flagId);
  const title = normalizeText(req.body?.title);
  const excerpt = normalizeText(req.body?.excerpt).replace(/\r\n?/g, "\n");
  if (!flagId || !title || !excerpt || title.length > 500 || excerpt.length > 100000) {
    return res.status(400).json({ error: "invalid_text_edit" });
  }
  const flagRef = db.collection(COLLECTIONS.contentFlags).doc(flagId);
  const flagSnap = await flagRef.get();
  if (!flagSnap.exists) return res.status(404).json({ error: "flag_not_found" });
  const flag = flagSnap.data() || {};
  if (flag.status !== "pending" || ["requested", "in_progress"].includes(flag.repairStatus)) {
    return res.status(409).json({ error: "flag_not_editable" });
  }
  const record = await findContentRecordByImageId(flag.imageId || "");
  if (!record) return res.status(404).json({ error: "content_not_found" });
  if (![COLLECTIONS.excerpts, COLLECTIONS.fullPoems].includes(record.collection)) {
    return res.status(400).json({ error: "text_edit_requires_exc_or_fp" });
  }
  const contentRef = db.collection(record.collection).doc(record.docId);
  const titleField = record.collection === COLLECTIONS.excerpts ? "poem" : "title";
  const expectedTitle = String(req.body?.originalTitle ?? "");
  const expectedExcerpt = String(req.body?.originalExcerpt ?? "");
  const authorVoteUserIds = await getAuthorVoteUserIds();
  const fingerprint = record.collection === COLLECTIONS.excerpts ? buildExcerptFingerprint(excerpt) : "";
  if (fingerprint && fingerprint !== buildExcerptFingerprint(record.data.excerpt)) {
    const duplicate = await db.collection(COLLECTIONS.excerpts)
      .where("excerptFingerprint", "==", fingerprint).limit(2).get();
    if (duplicate.docs.some((doc) => doc.id !== record.docId)) {
      return res.status(409).json({ error: "duplicate_excerpt_text" });
    }
  }
  let supersededVoteCount = 0;
  try {
    supersededVoteCount = await db.runTransaction(async (tx) => {
      const [currentFlagSnap, currentContentSnap, matchingFlags, matchingVotes] = await Promise.all([
        tx.get(flagRef),
        tx.get(contentRef),
        tx.get(db.collection(COLLECTIONS.contentFlags).where("imageId", "==", flag.imageId || "")),
        tx.get(db.collection(COLLECTIONS.votes).where("imageId", "==", flag.imageId || "")),
      ]);
      const currentFlag = currentFlagSnap.data() || {};
      const current = currentContentSnap.data() || {};
      const pendingFlags = matchingFlags.docs.filter((doc) => doc.data()?.status === "pending");
      const priorAuthorVotes = matchingVotes.docs.filter((doc) => {
        return isActiveAuthorVote(doc.data() || {}, authorVoteUserIds);
      });
      if (!currentFlagSnap.exists || !currentContentSnap.exists
        || currentFlag.status !== "pending"
        || ["requested", "in_progress"].includes(currentFlag.repairStatus)
        || pendingFlags.some((doc) => ["requested", "in_progress"].includes(doc.data()?.repairStatus))
        || normalizeKey(currentFlag.imageId) !== normalizeKey(flag.imageId)
        || String(current[titleField] || "") !== expectedTitle
        || String(current.excerpt || "") !== expectedExcerpt) {
        throw new Error("content_changed_refresh_first");
      }
      if (title === expectedTitle && excerpt === expectedExcerpt) throw new Error("no_text_change");
      if (pendingFlags.length + priorAuthorVotes.length > 450) throw new Error("too_many_reviews_to_reopen");
      tx.update(contentRef, {
        [titleField]: title,
        excerpt,
        ...(fingerprint ? { excerptFingerprint: fingerprint } : {}),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: ctx.decoded.uid,
      });
      const historyEntry = buildFlagHistoryEntry(
        "text_corrected", { uid: ctx.decoded.uid, email: ctx.decoded.email },
        "Title or text corrected in Poetry Please."
      );
      for (const pendingFlag of pendingFlags) {
        tx.set(pendingFlag.ref, {
          title,
          currentExcerpt: excerpt,
          status: "resolved",
          resolution: "updated",
          reviewNote: "Title or text corrected in Poetry Please.",
          reviewedBy: ctx.decoded.uid,
          reviewedAt: FieldValue.serverTimestamp(),
          moderationHistory: FieldValue.arrayUnion(historyEntry),
        }, { merge: true });
      }
      for (const vote of priorAuthorVotes) {
        tx.update(vote.ref, {
          supersededAt: FieldValue.serverTimestamp(),
          supersededReason: "content_corrected",
          supersededByFlagId: flagId,
        });
      }
      if (priorAuthorVotes.length) {
        tx.set(db.collection(COLLECTIONS.systemState).doc(RATINGS_SNAPSHOT_DOC_ID), {
          invalidatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
      return priorAuthorVotes.length;
    });
  } catch (err) {
    if (["content_changed_refresh_first", "no_text_change", "too_many_reviews_to_reopen"].includes(err.message)) {
      return res.status(409).json({ error: err.message });
    }
    throw err;
  }
  await invalidateContentCache(`flag_text_edited:${flag.imageId || flagId}`);
  invalidateFlaggedContentCache();
  if (supersededVoteCount) invalidateRatingsSnapshot();
  await invalidateScoreboardSnapshot(`flag_text_edited:${flag.imageId || flagId}`);
  res.json({ ok: true, flagId, imageId: flag.imageId, title, excerpt, status: "resolved" });
});

app.post(getBoth("/admin/contentFlags/:flagId/review"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin"]);
  if (!ctx) return;

  const flagId = normalizeText(req.params.flagId);
  const decision = normalizeText(req.body?.decision);
  const note = normalizeText(req.body?.note || "");
  if (!flagId) return res.status(400).json({ error: "missing_flag_id" });
  if (!["approved", "updated", "delete", "recreate"].includes(decision)) {
    return res.status(400).json({ error: "invalid_decision" });
  }

  const flagRef = db.collection(COLLECTIONS.contentFlags).doc(flagId);
  const snap = await flagRef.get();
  if (!snap.exists) return res.status(404).json({ error: "flag_not_found" });
  const flagData = snap.data() || {};
  const contentRecord = await findContentRecordByImageId(flagData.imageId || "");

  if (decision === "recreate") {
    const repairRef = db.collection(COLLECTIONS.contentRepairRequests).doc();
    const content = contentRecord?.data || {};
    let assetSet, affectedCardIndex;
    try {
      assetSet = normalizeGraphicAssetSet(content.assetSet);
      affectedCardIndex = validateAffectedCardIndex(req.body?.affectedCardIndex, assetSet);
    } catch (error) { return res.status(400).json({ error: error.message }); }
    const repairResult = await db.runTransaction(async (tx) => {
      const currentFlag = await tx.get(flagRef);
      if (!currentFlag.exists) return { error: "flag_not_found", status: 404 };
      const currentFlagData = currentFlag.data() || {};
      if (currentFlagData.repairRequestId) {
        return { repairRequestId: currentFlagData.repairRequestId };
      }
      if (normalizeKey(currentFlagData.status) !== "pending") {
        return { error: "flag_not_pending", status: 409 };
      }
      tx.set(repairRef, {
        status: "requested",
        action: "recreate",
        sourceFlagId: flagId,
        imageId: currentFlagData.imageId || "",
        contentType: currentFlagData.imageType || content.imageType || "",
        author: currentFlagData.author || content.author || "",
        book: currentFlagData.book || content.book || "",
        title: currentFlagData.title || content.title || content.poem || "",
        releaseCatalog: currentFlagData.releaseCatalog || content.releaseCatalog || "",
        bookShortener: currentFlagData.bookShortener || content.bookShortener || "",
        issueReason: currentFlagData.note || "",
        requestNote: note,
        originalCollection: contentRecord?.collection || "",
        originalDocId: contentRecord?.docId || "",
        originalContent: content,
        assetSet,
        previousAssetSet: assetSet,
        affectedCardIndex,
        pigProjectId: content.pigProjectId || "",
        editableProjectFileId: content.editableProjectFileId || "",
        editableProjectUrl: content.editableProjectUrl || "",
        requestedBy: ctx.decoded.uid,
        requestedByEmail: ctx.decoded.email || "",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        history: [buildFlagHistoryEntry("recreation_requested", {
          uid: ctx.decoded.uid,
          email: ctx.decoded.email,
        }, note)],
      });
      tx.set(flagRef, {
        repairRequestId: repairRef.id,
        repairStatus: "requested",
        reviewNote: note,
        moderationHistory: FieldValue.arrayUnion(buildFlagHistoryEntry(
          "recreation_requested",
          { uid: ctx.decoded.uid, email: ctx.decoded.email },
          note
        )),
      }, { merge: true });
      return { repairRequestId: repairRef.id };
    });
    if (repairResult.error) {
      return res.status(repairResult.status).json({ error: repairResult.error });
    }
    invalidateFlaggedContentCache();
    return res.json({ ok: true, repairRequestId: repairResult.repairRequestId, status: "repair_requested" });
  }

  if (decision === "delete" && contentRecord) {
    await db.collection(contentRecord.collection).doc(contentRecord.docId).delete();
    await invalidateContentCache(`flag_review_delete:${flagData.imageId || flagId}`);
  }

  const matchingFlags = await db.collection(COLLECTIONS.contentFlags)
    .where("imageId", "==", flagData.imageId || "")
    .limit(25)
    .get();
  const targets = matchingFlags.empty ? [flagRef] : matchingFlags.docs.map((doc) => doc.ref);
  const historyEntry = buildFlagHistoryEntry(
    decision === "approved" ? "kept" : (decision === "delete" ? "deleted" : "marked_updated"),
    { uid: ctx.decoded.uid, email: ctx.decoded.email },
    note
  );
  await Promise.all(targets.map((ref) => ref.set({
    status: "resolved",
    resolution: decision === "approved" ? "keep" : decision,
    reviewNote: note,
    reviewedBy: ctx.decoded.uid,
    reviewedAt: FieldValue.serverTimestamp(),
    moderationHistory: FieldValue.arrayUnion(historyEntry),
  }, { merge: true })));
  invalidateFlaggedContentCache();
  await invalidateScoreboardSnapshot(`flag_reviewed:${flagData.imageId || flagId}`);

  const saved = await flagRef.get();
  res.json({ ok: true, flag: { id: saved.id, ...(saved.data() || {}) } });
});

app.post(getBoth("/admin/contentFlags/:flagId/uploadReplacement"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const flagId = normalizeText(req.params.flagId);
  const reviewNote = normalizeText(req.body?.note || "");
  if (!flagId) return res.status(400).json({ error: "missing_flag_id" });

  let upload;
  try {
    upload = parseBase64Upload(req.body, UPLOAD_RULES.replacementImage);
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message || "invalid_upload" });
  }

  const flagRef = db.collection(COLLECTIONS.contentFlags).doc(flagId);
  const flagSnap = await flagRef.get();
  if (!flagSnap.exists) return res.status(404).json({ error: "flag_not_found" });
  const flag = flagSnap.data() || {};
  if ((flag.status || "") !== "pending") return res.status(409).json({ error: "flag_not_pending" });

  const contentRecord = await findContentRecordByImageId(flag.imageId || "");
  if (!contentRecord) return res.status(404).json({ error: "content_not_found" });
  if (contentRecord.collection !== COLLECTIONS.graphics) {
    return res.status(400).json({ error: "replacement_supported_for_graphics_only" });
  }
  if (contentRecord.data?.assetSet?.length) {
    return res.status(409).json({ error: "multi_card_replacement_requires_repair" });
  }

  const authorVoteUserIds = await getAuthorVoteUserIds();
  const storagePath = `content-replacements/${normalizeKey(flag.imageId || contentRecord.docId)}/${Date.now()}.${upload.extension}`;
  const { publicUrl } = await saveImageUpload({
    storagePath,
    mimeType: upload.mimeType,
    buffer: upload.buffer,
  });
  const assetRef = db.collection(COLLECTIONS.contentAssets).doc();
  const historyEntry = buildFlagHistoryEntry(
    "asset_replaced",
    { uid: ctx.decoded.uid, email: ctx.decoded.email },
    reviewNote,
    {
      replacementAssetId: assetRef.id,
      replacementUrl: publicUrl,
    }
  );
  const contentRef = db.collection(contentRecord.collection).doc(contentRecord.docId);
  let supersededVoteCount = 0;
  try {
    supersededVoteCount = await db.runTransaction(async (tx) => {
      const [freshFlag, freshContent, matchingFlags, matchingVotes] = await Promise.all([
        tx.get(flagRef),
        tx.get(contentRef),
        tx.get(db.collection(COLLECTIONS.contentFlags).where("imageId", "==", flag.imageId || "")),
        tx.get(db.collection(COLLECTIONS.votes).where("imageId", "==", flag.imageId || "")),
      ]);
      const pendingFlags = matchingFlags.docs.filter((doc) => doc.data()?.status === "pending");
      const priorAuthorVotes = matchingVotes.docs.filter((doc) => {
        return isActiveAuthorVote(doc.data() || {}, authorVoteUserIds);
      });
      if (!freshFlag.exists || freshFlag.data()?.status !== "pending" || !freshContent.exists
        || pendingFlags.some((doc) => ["requested", "in_progress"].includes(doc.data()?.repairStatus))) {
        throw new Error("content_changed_refresh_first");
      }
      if (pendingFlags.length + priorAuthorVotes.length > 450) throw new Error("too_many_reviews_to_reopen");
      tx.set(assetRef, {
        assetType: "replacement_graphic",
        sourceFlagId: flagId,
        imageId: flag.imageId || "",
        contentCollection: contentRecord.collection,
        contentDocId: contentRecord.docId,
        storagePath,
        publicUrl,
        width: upload.width,
        height: upload.height,
        fileSize: upload.fileSize,
        mimeType: upload.mimeType,
        uploadedByUid: ctx.decoded.uid,
        uploadedByEmail: ctx.decoded.email,
        status: "active",
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.set(contentRef, {
        imageUrl: publicUrl,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: ctx.decoded.uid,
        replacementAssetId: assetRef.id,
      }, { merge: true });
      for (const pendingFlag of pendingFlags) {
        tx.set(pendingFlag.ref, {
          status: "resolved",
          resolution: "updated",
          reviewNote,
          replacementAssetId: assetRef.id,
          replacementUrl: publicUrl,
          reviewedBy: ctx.decoded.uid,
          reviewedAt: FieldValue.serverTimestamp(),
          moderationHistory: FieldValue.arrayUnion(historyEntry),
        }, { merge: true });
      }
      for (const vote of priorAuthorVotes) {
        tx.update(vote.ref, {
          supersededAt: FieldValue.serverTimestamp(),
          supersededReason: "content_corrected",
          supersededByFlagId: flagId,
        });
      }
      if (priorAuthorVotes.length) {
        tx.set(db.collection(COLLECTIONS.systemState).doc(RATINGS_SNAPSHOT_DOC_ID), {
          invalidatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
      return priorAuthorVotes.length;
    });
  } catch (err) {
    if (["content_changed_refresh_first", "too_many_reviews_to_reopen"].includes(err.message)) {
      return res.status(409).json({ error: err.message });
    }
    throw err;
  }
  await invalidateContentCache(`flag_replaced:${flag.imageId || flagId}`);
  invalidateFlaggedContentCache();
  if (supersededVoteCount) invalidateRatingsSnapshot();
  await invalidateScoreboardSnapshot(`flag_replaced:${flag.imageId || flagId}`);

  const saved = await flagRef.get();
  res.json({
    ok: true,
    assetId: assetRef.id,
    publicUrl,
    flag: { id: saved.id, ...(saved.data() || {}) },
  });
});

app.get(getBoth("/admin/contentClaims"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const snap = await db.collection(COLLECTIONS.contentClaims).limit(250).get();
  const claims = snap.docs
    .map((doc) => ({ id: doc.id, ...(doc.data() || {}) }))
    .sort((a, b) => (b.createdAt?._seconds || 0) - (a.createdAt?._seconds || 0));
  res.json({ claims });
});

app.post(getBoth("/admin/contentClaims/:claimId/review"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const claimId = normalizeText(req.params.claimId);
  const decision = normalizeText(req.body?.decision);
  const note = normalizeText(req.body?.note || "");
  if (!claimId) return res.status(400).json({ error: "missing_claim_id" });
  if (!["approved", "rejected"].includes(decision)) return res.status(400).json({ error: "invalid_decision" });

  const claimRef = db.collection(COLLECTIONS.contentClaims).doc(claimId);
  const claimSnap = await claimRef.get();
  if (!claimSnap.exists) return res.status(404).json({ error: "claim_not_found" });
  const claim = claimSnap.data() || {};

  await claimRef.set({
    status: decision,
    reviewNote: note,
    reviewedAt: FieldValue.serverTimestamp(),
    reviewedBy: ctx.decoded.uid,
  }, { merge: true });

  if (decision === "approved") {
    const profileId = claim.profileId || claim.requesterUid;
    const profileRef = db.collection(COLLECTIONS.authorProfiles).doc(profileId);
    const profileSnap = await profileRef.get();
    const existingProfile = profileSnap.exists ? (profileSnap.data() || {}) : {};
    await profileRef.set({
      userId: existingProfile.userId || claim.requesterUid,
      email: existingProfile.email || claim.requesterEmail,
      displayName: existingProfile.displayName || claim.requesterEmail,
      slug: existingProfile.slug || slugify(existingProfile.displayName || claim.requesterEmail),
      authorNameVariants: uniq(existingProfile.authorNameVariants || []),
      claimedContentIds: uniq([...(existingProfile.claimedContentIds || []), claim.imageId]),
      createdAt: existingProfile.createdAt || FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      published: existingProfile.published ?? false,
    }, { merge: true });

    await db.collection(COLLECTIONS.users).doc(claim.requesterUid).set({
      authorProfileId: profileId,
      roles: resolveRoles([...(Array.isArray(claim.roles) ? claim.roles : ["user", "author"]), "author"], claim.requesterEmail || ""),
    }, { merge: true });
  }

  const saved = await claimRef.get();
  res.json({ ok: true, claim: { id: saved.id, ...(saved.data() || {}) } });
});

async function getEnrichedContentDuplicateRows(limit = 250) {
  const [snap, allContent] = await Promise.all([
    db.collection(COLLECTIONS.contentDuplicates).limit(limit).get(),
    getAllContentCached(),
  ]);
  const contentById = new Map();
  allContent.forEach((item) => {
    [item.id, item.imageId, item.contentId].map(normalizeKey).filter(Boolean).forEach((key) => {
      if (!contentById.has(key)) contentById.set(key, item);
    });
  });
  return snap.docs
    .map(mapContentDuplicateDoc)
    .map((row) => {
      const captured = contentById.get(normalizeKey(row.imageId));
      const primary = contentById.get(normalizeKey(row.duplicateOfImageId));
      return {
        ...row,
        capturedContentFound: !!captured,
        primaryContentFound: !!primary,
        capturedImageType: captured?.imageType || row.imageType || "",
        primaryImageType: primary?.imageType || "",
        capturedActualTitle: captured?.title || "",
        primaryActualTitle: primary?.title || "",
        capturedActualAuthor: captured?.author || "",
        primaryActualAuthor: primary?.author || "",
        capturedActualBook: captured?.book || "",
        primaryActualBook: primary?.book || "",
        capturedActualCatalog: captured?.releaseCatalog || "",
        primaryActualCatalog: primary?.releaseCatalog || "",
      };
    })
    .sort((a, b) => (normalizeTimestamp(b.createdAt)?.getTime() || 0) - (normalizeTimestamp(a.createdAt)?.getTime() || 0));
}

app.get(getBoth("/admin/contentDuplicates"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const duplicates = await getEnrichedContentDuplicateRows(250);
  res.json({ duplicates });
});

app.post(getBoth("/admin/contentDuplicates/scanExcerpts"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const snap = await db.collection(COLLECTIONS.excerpts).get();
  const rows = snap.docs
    .map((doc) => ({ id: doc.id, ref: doc.ref, ...(doc.data() || {}) }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const groups = new Map();
  const backfillWrites = [];

  rows.forEach((row) => {
    const fingerprint = buildExcerptFingerprint(row.excerpt);
    if (!fingerprint) return;
    if (row.excerptFingerprint !== fingerprint) {
      backfillWrites.push({ ref: row.ref, fingerprint });
    }
    groups.set(fingerprint, [...(groups.get(fingerprint) || []), row]);
  });

  for (let offset = 0; offset < backfillWrites.length; offset += 400) {
    const batch = db.batch();
    backfillWrites.slice(offset, offset + 400).forEach(({ ref, fingerprint }) => {
      batch.set(ref, { excerptFingerprint: fingerprint }, { merge: true });
    });
    await batch.commit();
  }

  const duplicateGroups = Array.from(groups.entries()).filter(([, matches]) => matches.length > 1);
  let capturedCount = 0;
  let alreadyCapturedCount = 0;
  for (const [fingerprint, matches] of duplicateGroups) {
    const primary = matches[0];
    for (const duplicate of matches.slice(1)) {
      const capture = await createContentDuplicateForItem({
        ...duplicate,
        imageId: duplicate.imageId || duplicate.imageID || duplicate.id,
        title: duplicate.poem || duplicate.title || "",
      }, {
        imageId: primary.imageId || primary.imageID || primary.id,
        title: primary.poem || primary.title || "",
        author: primary.author || "",
        book: primary.book || "",
        driveLink: primary.driveLink || "",
      }, {
        uid: ctx.decoded.uid,
        email: ctx.decoded.email,
      }, {
        duplicateMatchType: "exactExcerptText",
        duplicateFingerprint: fingerprint,
        note: "Found during the Admin exact-text EXC duplicate scan.",
        source: "admin_excerpt_scan",
      });
      if (capture.ok) capturedCount += 1;
      else if (capture.reason === "already_captured") alreadyCapturedCount += 1;
    }
  }

  res.json({
    ok: true,
    checkedCount: rows.length,
    duplicateGroupCount: duplicateGroups.length,
    duplicateItemCount: duplicateGroups.reduce((sum, [, matches]) => sum + matches.length - 1, 0),
    capturedCount,
    alreadyCapturedCount,
    fingerprintBackfillCount: backfillWrites.length,
  });
});

app.get(getBoth("/admin/weaverExcHealth"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const snap = await db.collection(COLLECTIONS.excerpts).limit(1000).get();
  const excerpts = snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() || {}) }));
  const weaverRows = excerpts
    .filter((row) => normalizeKey(row.sourceSystem) === "weaver" || normalizeText(row.sourceRecordId || row.excerptHash))
    .map((row) => {
      const idShortener = sanitizeDocIdSegment(String(row.imageId || row.id || "").split("-")[0] || "");
      const catalog = resolveCanonicalCatalogMetadata({
        author: row.author || "",
        book: row.book || "",
        bookShortener: row.bookShortener || idShortener,
      });
      return {
        ...row,
        book: catalog.book || row.book || "",
        bookShortener: catalog.bookShortener || row.bookShortener || idShortener,
        releaseCatalog: normalizeText(row.releaseCatalog || catalog.releaseCatalog || ""),
      };
    });
  const missingCatalog = weaverRows.filter((row) => !normalizeText(row.releaseCatalog));
  const duplicateGroups = new Map();
  weaverRows.forEach((row) => {
    const key = normalizeText(row.normalizedExcerpt || row.excerptHash || "").toLowerCase();
    if (!key) return;
    duplicateGroups.set(key, [...(duplicateGroups.get(key) || []), row]);
  });
  const possibleDuplicates = Array.from(duplicateGroups.values())
    .filter((rows) => rows.length > 1)
    .slice(0, 25)
    .map((rows) => ({
      count: rows.length,
      ids: rows.map((row) => row.imageId || row.id).slice(0, 8),
      title: rows[0]?.poem || rows[0]?.title || "",
      book: rows[0]?.book || "",
      author: rows[0]?.author || "",
    }));
  const recent = weaverRows
    .sort((a, b) => (normalizeTimestamp(b.updatedAt)?.getTime() || 0) - (normalizeTimestamp(a.updatedAt)?.getTime() || 0))
    .slice(0, 25)
    .map((row) => ({
      id: row.imageId || row.id,
      title: row.poem || row.title || "",
      author: row.author || "",
      book: row.book || "",
      releaseCatalog: row.releaseCatalog || "",
      sourceRecordId: row.sourceRecordId || "",
      excerptHash: row.excerptHash || "",
      updatedAt: row.updatedAt || null,
    }));
  res.json({
    ok: true,
    checkedCount: excerpts.length,
    weaverExcCount: weaverRows.length,
    missingCatalogCount: missingCatalog.length,
    possibleDuplicateGroupCount: possibleDuplicates.length,
    missingCatalog: missingCatalog.slice(0, 25).map((row) => ({
      id: row.imageId || row.id,
      title: row.poem || row.title || "",
      author: row.author || "",
      book: row.book || "",
      sourceRecordId: row.sourceRecordId || "",
    })),
    possibleDuplicates,
    recent,
  });
});

app.get(getBoth("/admin/weaverImportHealth"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  try {
    res.json(await buildWeaverImportReconciliation(100));
  } catch (err) {
    res.status(500).json({ error: "weaver_import_health_failed", message: err.message || "unknown_error" });
  }
});

app.post(getBoth("/admin/contentDuplicates/:duplicateId/review"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const duplicateId = normalizeText(req.params.duplicateId);
  const decision = normalizeKey(req.body?.decision);
  const note = normalizeText(req.body?.note || "");
  if (!duplicateId) return res.status(400).json({ error: "missing_duplicate_id" });
  if (!["confirmed", "dismissed"].includes(decision)) return res.status(400).json({ error: "invalid_decision" });

  const duplicateRef = db.collection(COLLECTIONS.contentDuplicates).doc(duplicateId);
  const snap = await duplicateRef.get();
  if (!snap.exists) return res.status(404).json({ error: "duplicate_not_found" });
  const existing = snap.data() || {};
  if ((existing.status || "pending") !== "pending") return res.status(409).json({ error: "duplicate_not_pending" });

  const historyEntry = buildDuplicateHistoryEntry(
    decision === "confirmed" ? "duplicate_confirmed" : "duplicate_dismissed",
    { uid: ctx.decoded.uid, email: ctx.decoded.email },
    note,
    { reviewDecision: decision }
  );

  await duplicateRef.set({
    status: decision === "confirmed" ? "confirmed_duplicate" : "dismissed",
    reviewDecision: decision,
    reviewNote: note,
    reviewedBy: ctx.decoded.uid,
    reviewedAt: FieldValue.serverTimestamp(),
    moderationHistory: FieldValue.arrayUnion(historyEntry),
  }, { merge: true });

  const saved = await duplicateRef.get();
  res.json({ ok: true, duplicate: mapContentDuplicateDoc(saved) });
});

app.post(getBoth("/authorInvites/create"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const email = normalizeKey(req.body?.email);
  if (!email) return res.status(400).json({ error: "missing_email" });
  const requestedAuthorName = normalizeText(req.body?.authorName);
  const authorName = requestedAuthorName
    ? BOOK_CATALOG_LOOKUP_ROWS.find((record) => normalizeKey(record.entityType || "book") === "book"
      && normalizeKey(record.author) === normalizeKey(requestedAuthorName))?.author || ""
    : "";
  if (requestedAuthorName && !authorName) return res.status(400).json({ error: "unknown_author" });
  const authorBooks = BOOK_CATALOG_LOOKUP_ROWS.filter((record) =>
    normalizeKey(record.entityType || "book") === "book" && normalizeKey(record.author) === normalizeKey(authorName));
  const requestedBookTitle = normalizeText(req.body?.bookTitle || "");
  const bookTitle = authorBooks.find((record) => normalizeKey(record.title) === normalizeKey(requestedBookTitle))?.title || "";
  if (requestedBookTitle && !bookTitle) return res.status(400).json({ error: "choose_catalog_book" });
  // One open invite per author unless the admin confirms another (a duplicate Aishatu invite, 9 Dec 2026).
  if (authorName && req.body?.allowDuplicate !== true) {
    const existingSnap = await db.collection(COLLECTIONS.authorInvites).where("authorName", "==", authorName).limit(25).get();
    const open = existingSnap.docs.map((doc) => ({ id: doc.id, ...(doc.data() || {}) })).filter((invite) => isOpenAuthorInvite(invite));
    if (open.length) {
      const existing = open.reduce((best, invite) => preferLaneInvite(best, invite), null);
      return res.status(409).json({
        error: "author_has_open_invite",
        existing: { id: existing.id, email: existing.email || "", deliveryStatus: existing.deliveryStatus || "", createdAt: inviteTimeIso(existing.createdAt) },
      });
    }
  }
  const token = randomBytes(24).toString("hex");
  const inviteRef = db.collection(COLLECTIONS.authorInvites).doc();
  const expiresInDays = Math.max(1, Number(req.body?.expiresInDays || 14));
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

  await inviteRef.set({
    email,
    authorName,
    bookTitle,
    createdBy: ctx.decoded.uid,
    createdAt: FieldValue.serverTimestamp(),
    expiresAt,
    claimedAt: null,
    claimedByUserId: "",
    status: "active",
    tokenHash: sha256(token),
  });

  res.json({
    ok: true,
    inviteId: inviteRef.id,
    inviteUrl: authorInviteUrl(token),
    email,
    authorName,
    bookTitle,
    expiresAt: expiresAt.toISOString(),
  });
});

// Invite links open the full sign-in page even on phones (view=desktop): the classic phone page only offers
// Google sign-in, and many authors need email + password or Create an Account (Sam, 9 Dec 2026).
// After the invite is claimed the author is sent to /app?author=..., which phones route to the phone view as usual.
function authorInviteUrl(token) {
  return `https://poetryplease.org/app?authorInvite=${token}&view=desktop`;
}

// Sender, Reply-To and copy for author invites (real and test).
function authorInviteMailIdentity() {
  const { fromEmail, fromName, replyTo, bccAddress } = AUTHOR_INVITE_IDENTITY;
  return { fromEmail, fromName, replyTo, bccAddress };
}

// The catalog book an invite is about: the requested one if it is this author's, else their only book.
function resolveAuthorInviteBook(authorName, requestedTitle = "") {
  const authorBooks = BOOK_CATALOG_LOOKUP_ROWS.filter((record) =>
    normalizeKey(record.entityType || "book") === "book" && normalizeKey(record.author) === normalizeKey(authorName));
  const requested = normalizeText(requestedTitle);
  return authorBooks.find((record) => normalizeKey(record.title) === normalizeKey(requested))?.title
    || (!requested && authorBooks.length === 1 ? authorBooks[0].title : "");
}

app.post(getBoth("/admin/authorInvites/sendTest"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const apiKey = MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value();
  if (!apiKey) return res.status(503).json({ error: "author_invite_mail_not_configured" });

  const requestedTestEmail = normalizeKey(req.body?.testEmail || AUTHOR_INVITE_TEST_EMAIL);
  if (!AUTHOR_INVITE_TEST_RECIPIENTS.includes(requestedTestEmail)) return res.status(400).json({ error: "test_email_not_allowed" });
  const testEmail = requestedTestEmail;

  // A test always previews one real author's invite (their name, book and help page), sent only to a test address.
  // The old generic sample ("Sam", Roads) is gone: on 9 Dec it went out by mistake and replaced Saff's working link.
  let preview = null;
  const previewInviteId = normalizeText(req.body?.inviteId || "");
  if (!previewInviteId) return res.status(400).json({ error: "choose_an_author_invite_to_test" });
  {
    const previewSnap = await db.collection(COLLECTIONS.authorInvites).doc(previewInviteId).get();
    const invite = previewSnap.data() || {};
    if (!previewSnap.exists || invite.testOnly) return res.status(404).json({ error: "invite_not_found" });
    const authorName = normalizeText(invite.authorName || "");
    const bookTitle = resolveAuthorInviteBook(authorName, req.body?.bookTitle || invite.bookTitle || "");
    if (!authorName) return res.status(400).json({ error: "invite_needs_author_and_email" });
    if (!bookTitle) return res.status(400).json({ error: "choose_catalog_book" });
    preview = { name: authorName.split(/\s+/)[0], bookTitle, intendedFor: authorName };
  }

  // One test record per author invite, so testing one author never breaks another author's test link.
  // Its link can never claim an account. It can be re-sent, but not more than once a minute (double clicks).
  const inviteRef = db.collection(COLLECTIONS.authorInvites).doc(authorInviteTestDocId(previewInviteId));
  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const inviteUrl = authorInviteUrl(token);
  const reserved = await db.runTransaction(async (transaction) => {
    const prior = (await transaction.get(inviteRef)).data() || {};
    const lastAttemptMs = prior.deliveryUpdatedAt?.toMillis?.() || 0;
    if (!authorInviteTestCanResend(prior.deliveryStatus, lastAttemptMs, Date.now())) return false;
    transaction.set(inviteRef, {
      email: testEmail,
      authorName: "",
      previewAuthorName: preview.intendedFor,
      previewBookTitle: preview.intendedFor ? preview.bookTitle : "",
      testOnly: true,
      status: "active",
      tokenHash: sha256(token),
      expiresAt,
      claimedAt: null,
      claimedByUserId: "",
      createdBy: ctx.decoded.uid,
      createdAt: FieldValue.serverTimestamp(),
      deliveryStatus: "sending",
      deliveryUpdatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return true;
  });
  if (!reserved) return res.status(409).json({ error: "author_invite_test_sent_moments_ago" });

  const message = buildAuthorInviteMessage({
    name: preview.name,
    email: testEmail,
    bookTitle: preview.bookTitle,
    helpUrl: `https://buttonpoetry.com/poetryplease/author-help/?book=${encodeURIComponent(preview.bookTitle)}`,
    inviteUrl,
    expiresAt: new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "America/Chicago" }).format(expiresAt),
    testOnly: true,
    intendedFor: preview.intendedFor,
  });
  let delivery;
  try {
    delivery = await sendAuthorInviteWithMandrill({ apiKey, email: testEmail, message, tag: "poetry-please-author-invite-test", ...authorInviteMailIdentity() });
  } catch (error) {
    await inviteRef.set({ deliveryStatus: "uncertain", deliveryUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return res.status(502).json({ error: "author_invite_test_send_unconfirmed" });
  }
  await inviteRef.set({
    deliveryStatus: "sent",
    deliveryMessageId: delivery.messageId,
    deliveryUpdatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  res.json({ ok: true, inviteId: inviteRef.id, email: testEmail, previewOf: preview.intendedFor, bookTitle: preview.bookTitle, delivery });
});

app.post(getBoth("/admin/authorInvites/:inviteId/send"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  if (!AUTHOR_INVITE_SENDS_ENABLED) return res.status(409).json({ error: "author_invite_sends_off" });
  const apiKey = MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value();
  if (!apiKey) return res.status(503).json({ error: "author_invite_mail_not_configured" });
  const inviteRef = db.collection(COLLECTIONS.authorInvites).doc(normalizeText(req.params.inviteId));
  const snap = await inviteRef.get();
  if (!snap.exists) return res.status(404).json({ error: "invite_not_found" });
  const invite = snap.data() || {};
  if (invite.testOnly || invite.status === "claimed" || normalizeText(invite.claimedByUserId)) {
    return res.status(409).json({ error: "invite_not_sendable" });
  }
  const email = normalizeText(invite.email || "").toLowerCase();
  const authorName = normalizeText(invite.authorName || "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !authorName) {
    return res.status(400).json({ error: "invite_needs_author_and_email" });
  }
  const bookTitle = resolveAuthorInviteBook(authorName, req.body?.bookTitle || invite.bookTitle || "");
  if (!bookTitle) return res.status(400).json({ error: "choose_catalog_book" });
  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const reserved = await db.runTransaction(async (transaction) => {
    const current = (await transaction.get(inviteRef)).data() || {};
    if (current.testOnly || current.status === "claimed" || normalizeText(current.claimedByUserId) ||
        ["sending", "sent", "uncertain"].includes(current.deliveryStatus)) return false;
    transaction.set(inviteRef, {
      bookTitle, tokenHash: sha256(token), expiresAt, status: "active",
      deliveryStatus: "sending", deliveryUpdatedAt: FieldValue.serverTimestamp(),
      sentBy: ctx.decoded.uid,
    }, { merge: true });
    return true;
  });
  if (!reserved) return res.status(409).json({ error: "invite_already_sent_or_in_progress" });
  const message = buildAuthorInviteMessage({
    name: authorName.split(/\s+/)[0], email, bookTitle,
    helpUrl: `https://buttonpoetry.com/poetryplease/author-help/?book=${encodeURIComponent(bookTitle)}`,
    inviteUrl: authorInviteUrl(token),
    expiresAt: new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "America/Chicago" }).format(expiresAt),
  });
  try {
    const delivery = await sendAuthorInviteWithMandrill({ apiKey, email, message, ...authorInviteMailIdentity() });
    await inviteRef.set({ deliveryStatus: "sent", deliveryMessageId: delivery.messageId,
      deliveryUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return res.json({ ok: true, inviteId: inviteRef.id, email, bookTitle, delivery });
  } catch (error) {
    await inviteRef.set({ deliveryStatus: "uncertain", deliveryUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return res.status(502).json({ error: "author_invite_send_unconfirmed" });
  }
});

// Retire an unsent invite (for example a duplicate): its link stops working. Sent or claimed invites stay.
app.post(getBoth("/admin/authorInvites/:inviteId/retire"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const inviteRef = db.collection(COLLECTIONS.authorInvites).doc(normalizeText(req.params.inviteId));
  const snap = await inviteRef.get();
  if (!snap.exists) return res.status(404).json({ error: "invite_not_found" });
  if (!canRetireAuthorInvite(snap.data() || {})) return res.status(409).json({ error: "invite_not_retirable" });
  await inviteRef.set({ status: "retired", retiredAt: FieldValue.serverTimestamp(), retiredBy: ctx.decoded.uid }, { merge: true });
  res.json({ ok: true, inviteId: inviteRef.id });
});

app.post(getBoth("/admin/authorInvites/:inviteId/regenerate"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const inviteId = normalizeText(req.params.inviteId);
  if (!inviteId) return res.status(400).json({ error: "missing_invite_id" });
  const inviteRef = db.collection(COLLECTIONS.authorInvites).doc(inviteId);
  const inviteSnap = await inviteRef.get();
  if (!inviteSnap.exists) return res.status(404).json({ error: "invite_not_found" });
  const invite = inviteSnap.data() || {};
  if (invite.testOnly) return res.status(409).json({ error: "test_invite_not_regeneratable" });
  if (invite.status === "claimed" || normalizeText(invite.claimedByUserId)) {
    return res.status(409).json({ error: "invite_already_claimed" });
  }
  if (["sending", "sent", "uncertain"].includes(invite.deliveryStatus)) {
    return res.status(409).json({ error: "sent_invite_cannot_be_regenerated" });
  }

  const token = randomBytes(24).toString("hex");
  const expiresInDays = Math.max(1, Number(req.body?.expiresInDays || 14));
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
  await inviteRef.set({
    tokenHash: sha256(token),
    expiresAt,
    status: "active",
    regeneratedAt: FieldValue.serverTimestamp(),
    regeneratedBy: ctx.decoded.uid,
  }, { merge: true });

  res.json({
    ok: true,
    inviteId,
    email: invite.email || "",
    authorName: invite.authorName || "",
    expiresAt: expiresAt.toISOString(),
    inviteUrl: authorInviteUrl(token),
  });
});

app.post(getBoth("/authorInvites/redeem"), async (req, res) => {
  const ctx = await requireDecodedUser(req, res);
  if (!ctx) return;

  const token = normalizeText(req.body?.token);
  if (!token) return res.status(400).json({ error: "missing_token" });
  const tokenHash = sha256(token);
  const snap = await db
    .collection(COLLECTIONS.authorInvites)
    .where("tokenHash", "==", tokenHash)
    .where("status", "==", "active")
    .limit(1)
    .get();
  if (snap.empty) return res.status(404).json({ error: "invite_not_found" });

  const inviteDoc = snap.docs[0];
  const invite = inviteDoc.data() || {};
  if (invite.testOnly) {
    // A test link never claims an account. For staff it opens the intended author's view as a staff preview
    // (Sam, 9 Dec 2026: testers should be able to test-drive the author's account).
    const roles = Array.isArray(ctx.userRecord?.roles) ? ctx.userRecord.roles : [];
    const previewAuthor = normalizeText(invite.previewAuthorName || "");
    if (previewAuthor && roles.some((role) => ["team", "admin"].includes(role))) {
      return res.json({ ok: true, testPreview: true, previewAuthor, previewBook: normalizeText(invite.previewBookTitle || "") });
    }
    return res.status(403).json({ error: "test_invite_not_claimable" });
  }
  const inviteEmail = normalizeKey(invite.email);
  if (inviteEmail !== normalizeKey(ctx.decoded.email)) {
    return res.status(403).json({ error: "email_mismatch", inviteEmail });
  }
  if (invite.expiresAt?.toDate && invite.expiresAt.toDate() < new Date()) {
    return res.status(410).json({ error: "invite_expired" });
  }

  const userRef = db.collection(COLLECTIONS.users).doc(ctx.decoded.uid);
  const userSnap = await userRef.get();
  const userData = userSnap.data() || {};
  const profileId = userData.authorProfileId || ctx.decoded.uid;
  const profileRef = db.collection(COLLECTIONS.authorProfiles).doc(profileId);
  const profileSnap = await profileRef.get();
  const displayName = normalizeText(
    invite.authorName || profileSnap.data()?.displayName || ctx.decoded.name || userData.displayName || ctx.decoded.email
  );

  await profileRef.set(
    {
      userId: ctx.decoded.uid,
      email: ctx.decoded.email,
      displayName,
      slug: slugify(profileSnap.data()?.slug || displayName),
      authorNameVariants: uniq([...(profileSnap.data()?.authorNameVariants || []), displayName]),
      published: profileSnap.data()?.published ?? false,
      createdAt: profileSnap.data()?.createdAt || FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  await userRef.set(
    {
      email: ctx.decoded.email,
      displayName,
      authorProfileId: profileRef.id,
      roles: [...new Set([...(userData.roles || ["user"]), "author"])],
      lastLoginAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  await inviteDoc.ref.set(
    {
      status: "claimed",
      claimedAt: FieldValue.serverTimestamp(),
      claimedByUserId: ctx.decoded.uid,
    },
    { merge: true }
  );

  const savedProfile = await profileRef.get();
  res.json({ ok: true, profile: mapProfileDoc(savedProfile.id, savedProfile.data()) });
});

app.get(getBoth("/admin/authorProfiles"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const snap = await db.collection(COLLECTIONS.authorProfiles).limit(250).get();
  const profiles = snap.docs
    .map((doc) => mapProfileDoc(doc.id, doc.data()))
    .sort((a, b) => String(a.displayName || a.slug || "").localeCompare(String(b.displayName || b.slug || ""), undefined, { sensitivity: "base" }));
  res.json({ profiles });
});

function authorProfileStatus(profile = {}, invite = null, feedbackCount = 0) {
  if (!profile?.id && invite?.status === "claimed") return "claimed";
  if (!profile?.id && invite) return invite.status === "expired" ? "invite expired" : "invited";
  if (!profile?.id) return "not invited";
  if (!profile.userId) return "profile incomplete";
  if (!profile.published) return "ready for review";
  if (feedbackCount > 0) return "needs feedback review";
  return "published";
}

function profileReadiness(profile = {}, associatedCount = 0, feedbackCount = 0) {
  profile = profile || {};
  return {
    hasClaimedAccount: !!profile.userId,
    hasBio: !!normalizeText(profile.bio || profile.shortBio),
    hasLinks: [profile.websiteUrl, profile.instagramUrl, profile.tiktokUrl, profile.youtubeUrl, profile.newsletterUrl, profile.bookstoreUrl]
      .some(normalizeText) || (Array.isArray(profile.customLinks) && profile.customLinks.length > 0),
    hasFeaturedOrFallback: (profile.featuredContentIds || []).length > 0 || associatedCount > 0,
    published: !!profile.published,
    unresolvedFeedbackCount: feedbackCount,
  };
}

// Per-type counts so staff can see what each author will find before an invite goes out.
export function authorContentTypeCounts(items = []) {
  const counts = { QI: 0, INT: 0, EXC: 0, FP: 0, other: 0 };
  items.forEach((item) => {
    const type = String(item.imageType || item.contentType || "").toUpperCase();
    if (Object.hasOwn(counts, type) && type !== "other") counts[type] += 1;
    else counts.other += 1;
  });
  return counts;
}

app.get(getBoth("/admin/authorCommandCenter"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const [profileSnap, inviteSnap, flagSnap, allContent] = await Promise.all([
    db.collection(COLLECTIONS.authorProfiles).limit(250).get(),
    db.collection(COLLECTIONS.authorInvites).limit(250).get(),
    db.collection(COLLECTIONS.contentFlags).limit(250).get(),
    getAllContent(),
  ]);

  const profiles = profileSnap.docs.map((doc) => mapProfileDoc(doc.id, doc.data()));
  const invites = inviteSnap.docs.filter((doc) => doc.data()?.testOnly !== true && doc.data()?.status !== "retired").map((doc) => {
    const data = doc.data() || {};
    const expiresAt = data.expiresAt?.toDate ? data.expiresAt.toDate() : (data.expiresAt || null);
    const claimedAt = data.claimedAt?.toDate ? data.claimedAt.toDate() : (data.claimedAt || null);
    const status = data.status === "claimed" ? "claimed" : ((expiresAt && expiresAt < new Date()) ? "expired" : (data.status || "active"));
    return {
      id: doc.id,
      email: data.email || "",
      status,
      deliveryStatus: data.deliveryStatus || "",
      deliveryUpdatedAt: inviteTimeIso(data.deliveryUpdatedAt),
      bookTitle: data.bookTitle || "",
      createdAt: inviteTimeIso(data.createdAt),
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
      claimedAt: claimedAt ? claimedAt.toISOString() : null,
      claimedByUserId: data.claimedByUserId || "",
      authorName: data.authorName || data.profileName || data.displayName || "",
      authorProfileId: data.authorProfileId || data.profileId || "",
      profileSlug: data.profileSlug || "",
    };
  });

  const claimedUserIds = uniq(invites.map((invite) => invite.claimedByUserId).filter(Boolean));
  const claimedUsers = new Map(await Promise.all(claimedUserIds.map(async (userId) => {
    const userSnap = await db.collection(COLLECTIONS.users).doc(userId).get();
    return [userId, userSnap.data() || {}];
  })));

  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const profileByEmail = new Map(profiles.filter((profile) => normalizeKey(profile.email)).map((profile) => [normalizeKey(profile.email), profile]));
  const contentById = new Map(allContent.map((item) => [normalizeKey(item.imageId || item.contentId || ""), item]));

  // Author Command Center is intentionally limited to authors in Button's canonical book catalog.
  const buttonAuthorByAlias = new Map();
  BOOK_CATALOG_LOOKUP_ROWS.forEach((record) => {
    if (normalizeKey(record.entityType || "book") !== "book") return;
    const author = normalizeText(record.author);
    if (!author) return;
    [author, canonicalizeAuthorName(author)].map(normalizeKey).filter(Boolean).forEach((key) => buttonAuthorByAlias.set(key, author));
  });
  const legacyNameAliases = new Map([
    ["guante", "Kyle Tran Myhre"],
    ["kyle guante tran myhre", "Kyle Tran Myhre"],
    ['kyle "guante" tran myhre', "Kyle Tran Myhre"],
    ["kyle tran myhre", "Kyle Tran Myhre"],
    ["gigi bella", "Gigi Bella"],
  ]);
  legacyNameAliases.forEach((author, key) => buttonAuthorByAlias.set(key, author));

  const authorIdentity = (value) => {
    const key = normalizeKey(value);
    const author = buttonAuthorByAlias.get(key) || "";
    return author ? { key: normalizeKey(author), author } : null;
  };
  const contentAuthorIdentity = (item) => {
    const canonical = resolveCanonicalCatalogMetadata(item);
    if (!canonical.matched || normalizeKey(canonical.entityType || "book") !== "book") return null;
    const author = normalizeText(canonical.match?.author || canonical.author || item.author);
    return author ? { key: normalizeKey(author), author } : null;
  };

  const contentGroups = new Map();
  allContent.forEach((item) => {
    const identity = contentAuthorIdentity(item);
    if (!identity) return;
    const group = contentGroups.get(identity.key) || { author: identity.author, items: [] };
    group.items.push(item);
    contentGroups.set(identity.key, group);
  });

  const profileAuthorKey = new Map();
  profiles.forEach((profile) => {
    const claimedKeys = new Set((profile.claimedContentIds || []).map(normalizeKey));
    const claimedItem = allContent.find((item) => claimedKeys.has(normalizeKey(item.imageId || item.contentId || "")));
    const claimedIdentity = claimedItem ? contentAuthorIdentity(claimedItem) : null;
    const namedIdentity = [profile.displayName, ...(profile.authorNameVariants || [])]
      .map(authorIdentity)
      .find(Boolean);
    const identity = claimedIdentity || namedIdentity;
    if (identity) profileAuthorKey.set(profile.id, identity.key);
  });

  const profileByAuthorKey = new Map();
  profiles.forEach((profile) => {
    const key = profileAuthorKey.get(profile.id);
    if (key && !profileByAuthorKey.has(key)) profileByAuthorKey.set(key, profile);
  });

  const legacyInviteAuthorByEmail = new Map([
    ["gigibellag@gmail.com", normalizeKey("Gigi Bella")],
    ["elguante@gmail.com", normalizeKey("Kyle Tran Myhre")],
  ]);
  const inviteAuthorKey = new Map();
  invites.forEach((invite) => {
    const user = claimedUsers.get(invite.claimedByUserId) || {};
    const profile = profileById.get(user.authorProfileId || invite.authorProfileId || invite.claimedByUserId || "")
      || profileByEmail.get(normalizeKey(invite.email))
      || null;
    const key = profileAuthorKey.get(profile?.id)
      || authorIdentity(invite.authorName)?.key
      || legacyInviteAuthorByEmail.get(normalizeKey(invite.email))
      || "";
    if (key) inviteAuthorKey.set(invite.id, key);
  });

  const inviteByProfileId = new Map();
  const inviteByAuthorKey = new Map();
  invites.forEach((invite) => {
    const user = claimedUsers.get(invite.claimedByUserId) || {};
    const profileId = user.authorProfileId || invite.authorProfileId || invite.claimedByUserId || "";
    const enriched = { ...invite, claimedByEmail: user.email || "" };
    if (profileId) inviteByProfileId.set(profileId, preferLaneInvite(inviteByProfileId.get(profileId), enriched));
    const key = inviteAuthorKey.get(invite.id);
    if (key) inviteByAuthorKey.set(key, preferLaneInvite(inviteByAuthorKey.get(key), enriched));
  });

  const feedbackByAuthor = new Map();
  flagSnap.docs.forEach((doc) => {
    const flag = doc.data() || {};
    if ((flag.status || "pending") !== "pending") return;
    if (!String(flag.note || "").includes("Author review note")) return;
    const match = String(flag.note || "").match(/Author profile:\s*(.+)/);
    const author = normalizeText(match?.[1]?.split("\n")?.[0] || flag.author || "Unknown author");
    const key = authorIdentity(author)?.key || normalizeKey(author);
    const rows = feedbackByAuthor.get(key) || [];
    rows.push({
      id: doc.id,
      imageId: flag.imageId || "",
      reason: flag.reason || "",
      note: flag.note || "",
      createdAt: flag.createdAt || null,
      title: flag.title || flag.currentTitle || "",
      author: flag.author || "",
    });
    feedbackByAuthor.set(key, rows);
  });

  const rowsByKey = new Map();
  const representedAuthorKeys = new Set();

  profiles.forEach((profile) => {
    const authorKey = profileAuthorKey.get(profile.id);
    if (!authorKey) return;
    const group = contentGroups.get(authorKey) || { author: profile.displayName, items: [] };
    const claimedKeys = new Set((profile.claimedContentIds || []).map(normalizeKey));
    const matchesById = new Map();
    [
      ...group.items,
      ...allContent.filter((item) => claimedKeys.has(normalizeKey(item.imageId || item.contentId || ""))),
    ].forEach((item) => {
      const id = normalizeKey(item.imageId || item.contentId || "");
      if (id) matchesById.set(id, item);
    });
    const matches = Array.from(matchesById.values());
    const invite = inviteByProfileId.get(profile.id)
      || inviteByAuthorKey.get(authorKey)
      || null;
    const feedbackRows = feedbackByAuthor.get(authorKey) || [];
    const featuredSample = (profile.featuredContentIds || []).slice(0, 8).map((id) => {
      const item = contentById.get(normalizeKey(id)) || {};
      return {
        id,
        title: item.title || item.poem || "",
        book: item.book || "",
        type: item.imageType || "",
      };
    });
    representedAuthorKeys.add(authorKey);
    rowsByKey.set(`profile:${profile.id}`, {
      profile,
      invite,
      status: authorProfileStatus(profile, invite, feedbackRows.length),
      associatedCount: matches.length,
      typeCounts: authorContentTypeCounts(matches),
      associatedSample: matches.slice(0, 8).map((item) => ({
        id: item.imageId || item.contentId || "",
        title: item.title || item.poem || "",
        book: item.book || "",
        type: item.imageType || "",
        catalog: item.releaseCatalog || "",
      })),
      featuredSample,
      feedbackNotes: feedbackRows.slice(0, 8),
      readiness: profileReadiness(profile, matches.length, feedbackRows.length),
    });
  });

  contentGroups.forEach(({ author, items }, key) => {
    if (representedAuthorKeys.has(key)) return;
    const invite = inviteByAuthorKey.get(key) || null;
    const feedbackRows = feedbackByAuthor.get(key) || [];
    rowsByKey.set(`preview:${key}`, {
      profile: null,
      invite,
      previewAuthor: author,
      status: invite ? authorProfileStatus(null, invite) : "preview ready",
      associatedCount: items.length,
      typeCounts: authorContentTypeCounts(items),
      associatedSample: items.slice(0, 8).map((item) => ({
        id: item.imageId || item.contentId || "",
        title: item.title || item.poem || "",
        book: item.book || "",
        type: item.imageType || "",
        catalog: item.releaseCatalog || "",
      })),
      featuredSample: [],
      feedbackNotes: feedbackRows.slice(0, 8),
      readiness: profileReadiness(null, items.length, feedbackRows.length),
    });
  });

  const rows = Array.from(rowsByKey.values()).sort((a, b) => {
    const aName = a.profile?.displayName || a.previewAuthor || a.invite?.email || "";
    const bName = b.profile?.displayName || b.previewAuthor || b.invite?.email || "";
    return aName.localeCompare(bName, undefined, { sensitivity: "base" });
  });

  const authorBooks = {};
  for (const record of BOOK_CATALOG_LOOKUP_ROWS) {
    if (normalizeKey(record.entityType || "book") !== "book" || !record.author || !record.title) continue;
    authorBooks[record.author] ||= [];
    if (!authorBooks[record.author].includes(record.title)) authorBooks[record.author].push(record.title);
  }

  res.json({
    ok: true,
    authorBooks,
    summary: {
      total: rows.length,
      previewReady: rows.filter((row) => row.status === "preview ready").length,
      invited: rows.filter((row) => row.status === "invited").length,
      claimed: rows.filter((row) => row.readiness.hasClaimedAccount).length,
      readyForReview: rows.filter((row) => row.status === "ready for review").length,
      published: rows.filter((row) => row.status === "published").length,
      unresolvedFeedback: rows.reduce((sum, row) => sum + (row.readiness.unresolvedFeedbackCount || 0), 0),
    },
    rows,
  });
});

app.get(getBoth("/admin/contestEntrants"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.query.programId || "");
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });

  const [submissionSnap, entrantSnap] = await Promise.all([
    db.collection(COLLECTIONS.contentSubmissions)
      .where("submissionProgramId", "==", programId).get(),
    db.collection(COLLECTIONS.submissionEntrants)
      .where("submissionProgramId", "==", programId).get(),
  ]);
  const entrants = new Map(entrantSnap.docs.map((doc) => [doc.id, doc.data() || {}]));
  const rows = submissionSnap.docs
    .map((doc) => {
      const submission = doc.data() || {};
      const entrant = entrants.get(doc.id) || {};
      return {
        submissionId: doc.id,
        title: normalizeText(submission.title || ""),
        firstName: normalizeText(entrant.firstName || ""),
        lastName: normalizeText(entrant.lastName || ""),
        pronouns: normalizeText(entrant.pronouns || ""),
        email: normalizeText(entrant.email || ""),
        phone: normalizeText(entrant.phone || ""),
      };
    })
    .sort((a, b) => a.lastName.localeCompare(b.lastName) ||
      a.firstName.localeCompare(b.firstName) || a.submissionId.localeCompare(b.submissionId));
  res.set("Cache-Control", "no-store");
  res.json({ programId, programName: normalizeText(programSnap.data()?.name || programId),
    count: rows.length, missingEntrantCount: rows.filter((row) => !row.email).length, rows });
});

app.get(getBoth("/admin/contentSubmissions"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;

  const [submissionSnap, programSnap, decisionSnap] = await Promise.all([
    db.collection(COLLECTIONS.contentSubmissions).get(),
    db.collection(COLLECTIONS.submissionPrograms).limit(100).get(),
    db.collection(COLLECTIONS.submissionResponses).where("responseType", "==", "contest_review").get(),
  ]);
  const decisionsBySubmissionId = new Map();
  decisionSnap.docs.forEach((doc) => {
    const row = { id: doc.id, ...(doc.data() || {}) };
    const submissionId = normalizeText(row.submissionId);
    if (!submissionId) return;
    decisionsBySubmissionId.set(submissionId, [...(decisionsBySubmissionId.get(submissionId) || []), row]);
  });
  const submissions = submissionSnap.docs
    .map(mapSubmissionDoc)
    .map((row) => {
      const decisions = decisionsBySubmissionId.get(row.id) || [];
      const decisionCounts = decisions.reduce((counts, decision) => {
        const key = normalizeKey(decision.decision);
        if (["yes", "maybe", "no"].includes(key)) counts[key] += 1;
        return counts;
      }, { yes: 0, maybe: 0, no: 0 });
      return {
        ...row,
        contestReviewDecisions: decisions.map((decision) => ({
          decision: normalizeKey(decision.decision),
          note: normalizeText(decision.note || ""),
          reviewerUid: normalizeText(decision.reviewerUid || ""),
          reviewerEmail: normalizeText(decision.reviewerEmail || ""),
          reviewedAt: decision.reviewedAt || decision.updatedAt || null,
        })),
        contestDecisionCounts: decisionCounts,
        currentReviewerDecision: normalizeKey(decisions.find((decision) => decision.reviewerUid === ctx.decoded.uid)?.decision || ""),
      };
    })
    .sort((a, b) => (normalizeTimestamp(b.createdAt)?.getTime() || 0) - (normalizeTimestamp(a.createdAt)?.getTime() || 0));
  const programs = programSnap.docs
    .map((doc) => ({ id: doc.id, ...(doc.data() || {}) }))
    .sort((a, b) => normalizeText(a.name || a.id).localeCompare(normalizeText(b.name || b.id)));
  res.json({ submissions, programs });
});

app.get(getBoth("/contest-builder/programs"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_builder", "contest_admin"]);
  if (!ctx) return;

  const snap = await db.collection(COLLECTIONS.submissionPrograms).limit(100).get();
  const programs = snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      id: doc.id,
      name: normalizeText(data.name || doc.id),
      description: normalizeText(data.description || ""),
      bannerUrl: normalizeText(data.bannerUrl || ""),
      shortFormRules: data.shortFormRules === true,
      termsUrl: normalizeText(data.termsUrl || ""),
      opensAt: normalizeTimestamp(data.opensAt)?.toISOString() || null,
      closesAt: normalizeTimestamp(data.closesAt)?.toISOString() || null,
      acceptingSubmissions: data.acceptingSubmissions === true,
      maxCharacters: Math.max(1, Math.min(Number(data.maxCharacters) || 250, USER_SUBMISSION_TEXT_MAX)),
      requiredReviewCount: Math.max(1, Math.min(Number(data.requiredReviewCount) || 3, 20)),
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  res.json({ programs });
});

app.post(getBoth("/contest-builder/programs/:programId/banner"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_builder", "contest_admin"]);
  if (!ctx) return;

  const programId = sanitizeDocIdSegment(req.params.programId).toLowerCase();
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  const ref = db.collection(COLLECTIONS.submissionPrograms).doc(programId);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: "submission_program_not_found" });

  let upload;
  try {
    upload = parseBase64Upload(req.body, UPLOAD_RULES.contestBanner);
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message || "invalid_upload" });
  }

  const storagePath = `contest-banners/${programId}/${Date.now()}.${upload.extension}`;
  const { publicUrl } = await saveImageUpload({
    storagePath,
    mimeType: upload.mimeType,
    buffer: upload.buffer,
  });
  await ref.set({
    bannerUrl: publicUrl,
    bannerStoragePath: storagePath,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: ctx.decoded.uid,
  }, { merge: true });
  res.json({ ok: true, bannerUrl: publicUrl });
});

app.post(getBoth("/admin/submissionPrograms/:programId"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_builder", "contest_admin"]);
  if (!ctx) return;

  const programId = sanitizeDocIdSegment(req.params.programId).toLowerCase();
  const name = normalizeText(req.body?.name || "").slice(0, 160);
  if (!programId || !name) return res.status(400).json({ error: "missing_program_id_or_name" });

  const parseOptionalDate = (value) => {
    const raw = normalizeText(value || "");
    if (!raw) return null;
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  };
  const opensAt = parseOptionalDate(req.body?.opensAt);
  const closesAt = parseOptionalDate(req.body?.closesAt);
  if (req.body?.opensAt && !opensAt) return res.status(400).json({ error: "invalid_opens_at" });
  if (req.body?.closesAt && !closesAt) return res.status(400).json({ error: "invalid_closes_at" });
  if (opensAt && closesAt && opensAt.getTime() >= closesAt.getTime()) {
    return res.status(400).json({ error: "invalid_program_date_range" });
  }

  const ref = db.collection(COLLECTIONS.submissionPrograms).doc(programId);
  const existingProgram = await ref.get();
  const existing = existingProgram.data() || {};
  const shortFormRules = req.body?.shortFormRules === undefined
    ? existing.shortFormRules === true
    : req.body.shortFormRules === true;
  await ref.set({
    name,
    description: normalizeText(req.body?.description ?? existing.description ?? "").slice(0, 2000),
    releaseCatalog: normalizeText(req.body?.releaseCatalog || existing.releaseCatalog || USER_SUBMISSION_CATALOG).slice(0, 120),
    sourceEvent: normalizeText(req.body?.sourceEvent || existing.sourceEvent || name).slice(0, 160),
    sourceEventLabel: normalizeText(req.body?.sourceEventLabel || existing.sourceEventLabel || req.body?.sourceEvent || name).slice(0, 160),
    maxCharacters: shortFormRules ? 250 : Math.max(1, Math.min(Number(req.body?.maxCharacters) || Number(existing.maxCharacters) || 250, USER_SUBMISSION_TEXT_MAX)),
    shortFormRules,
    termsLabel: shortFormRules ? "I have read the Short Form Contest FAQ." : normalizeText(req.body?.termsLabel || (existing.shortFormRules ? "" : existing.termsLabel) || "I agree to the contest terms and conditions.").slice(0, 500),
    termsUrl: shortFormRules ? SHORT_FORM_FAQ_URL : normalizeText(req.body?.termsUrl ?? (existing.shortFormRules ? "" : existing.termsUrl) ?? "").slice(0, 1000),
    termsVersion: normalizeText(req.body?.termsVersion ?? existing.termsVersion ?? "").slice(0, 120),
    requiredReviewCount: Math.max(1, Math.min(Number(req.body?.requiredReviewCount) || Number(existing.requiredReviewCount) || 3, 20)),
    acceptingSubmissions: req.body?.acceptingSubmissions === true,
    opensAt: opensAt || null,
    closesAt: closesAt || null,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: ctx.decoded.uid,
    ...(!existingProgram.exists ? { createdAt: FieldValue.serverTimestamp() } : {}),
  }, { merge: true });

  const saved = await ref.get();
  let inviteSeries = null;
  try {
    inviteSeries = await syncContestInviteSeries(programId, ctx.decoded.uid);
  } catch (error) {
    console.error("contest invite series sync failed", programId, error);
  }
  res.json({ ok: true, program: { id: saved.id, ...(saved.data() || {}) }, inviteSeries });
});

function initialContestDecisions(decisions, count = 3) {
  return [...decisions].sort((a, b) =>
    (a.reviewedAt?.toMillis?.() || 0) - (b.reviewedAt?.toMillis?.() || 0)).slice(0, count);
}

app.get(getBoth("/team/contestSubmissions"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin", "contest_admin"]);
  if (!ctx) return;

  const requestedProgramId = normalizeText(req.query.programId || "");
  const reviewerEmail = normalizeText(ctx.decoded.email || "").toLowerCase();
  const submissionQuery = requestedProgramId
    ? db.collection(COLLECTIONS.contentSubmissions).where("submissionProgramId", "==", requestedProgramId)
    : db.collection(COLLECTIONS.contentSubmissions).where("contestSubmission", "==", true);
  const decisionQuery = requestedProgramId
    ? db.collection(COLLECTIONS.submissionResponses).where("submissionProgramId", "==", requestedProgramId)
    : db.collection(COLLECTIONS.submissionResponses).where("responseType", "in", ["contest_review", "contest_supplemental_review"]);
  const [submissionSnap, programSnap, decisionSnap, assignmentSnap, finalistSnap] = await Promise.all([
    submissionQuery.get(),
    db.collection(COLLECTIONS.submissionPrograms).limit(100).get(),
    decisionQuery.get(),
    db.collection(COLLECTIONS.contestReviewAssignments).where("reviewerEmail", "==", reviewerEmail).get(),
    db.collection(COLLECTIONS.contestFinalistReads).where("reviewerEmail", "==", reviewerEmail).get(),
  ]);
  const programsById = new Map(programSnap.docs.map((doc) => [doc.id, { id: doc.id, ...(doc.data() || {}) }]));
  const assignedIds = new Set(assignmentSnap.docs.flatMap((doc) => doc.data()?.submissionIds || []));
  const finalistBySubmission = new Map(finalistSnap.docs.map((doc) => [doc.data()?.submissionId, doc.data() || {}]));
  const decisionsBySubmissionId = new Map();
  const supplementalBySubmissionId = new Map();
  decisionSnap.docs.forEach((doc) => {
    const row = { id: doc.id, ...(doc.data() || {}) };
    const responseType = normalizeKey(row.responseType);
    if (!["contest_review", "contest_supplemental_review"].includes(responseType)) return;
    const submissionId = normalizeText(row.submissionId);
    if (!submissionId) return;
    const target = responseType === "contest_review" ? decisionsBySubmissionId : supplementalBySubmissionId;
    target.set(submissionId, [...(target.get(submissionId) || []), row]);
  });

  const submissions = submissionSnap.docs
    .map(mapSubmissionDoc)
    .filter((row) => row.contestSubmission === true && row.contestArchived !== true)
    .filter((row) => !requestedProgramId || row.submissionProgramId === requestedProgramId)
    .map((row) => {
      const program = programsById.get(row.submissionProgramId) || {};
      const decisions = decisionsBySubmissionId.get(row.id) || [];
      const ownPreliminaryDecision = decisions.find((decision) => decision.reviewerUid === ctx.decoded.uid) || null;
      const ownSupplementalDecision = (supplementalBySubmissionId.get(row.id) || [])
        .find((read) => read.reviewerUid === ctx.decoded.uid) || null;
      const currentDecision = ownPreliminaryDecision || ownSupplementalDecision;
      const requiredReviewCount = Math.max(1, Number(program.requiredReviewCount) || 3);
      const reviewTarget = Math.max(requiredReviewCount, Number(row.contestReviewTarget) || 0);
      const reviewCount = decisions.length;
      const extraAssigned = row.contestExtraReviewerEmails.some((email) => normalizeText(email).toLowerCase() === reviewerEmail);
      const finalistRead = finalistBySubmission.get(row.id) || null;
      const canReview = !!ownPreliminaryDecision || (!ownSupplementalDecision && ((reviewCount < requiredReviewCount && !extraAssigned) || (reviewCount >= requiredReviewCount && reviewCount < reviewTarget && extraAssigned)));
      return {
        id: row.id,
        title: row.title || "Untitled",
        text: row.text || "",
        submissionProgramId: row.submissionProgramId || "",
        submissionProgramName: row.submissionProgramName || program.name || row.submissionProgramId || "Contest",
        judgingStatus: row.judgingStatus || "unassigned",
        requiredReviewCount: reviewTarget,
        reviewCount,
        reviewComplete: reviewCount >= reviewTarget,
        canReview,
        contestScore: reviewCount >= reviewTarget ? Number(row.contestScore) || 0 : null,
        currentReviewerDecision: normalizeKey(currentDecision?.decision || ""),
        currentReviewerNote: normalizeText(currentDecision?.note || ""),
        currentReviewerSupplemental: !!ownSupplementalDecision && !ownPreliminaryDecision,
        assignedToMe: assignedIds.has(row.id),
        spotCheckAssignedToMe: row.contestSpotCheckReviewerEmail.toLowerCase() === reviewerEmail,
        finalistAssignedToMe: !!finalistRead,
        finalistTier: finalistRead?.tier || "",
        finalistDecision: normalizeKey(finalistRead?.decision || ""),
        finalistNote: normalizeText(finalistRead?.note || ""),
        createdAt: row.createdAt || null,
      };
    })
    .sort((a, b) => {
      const aNeedsReview = a.currentReviewerDecision ? 1 : 0;
      const bNeedsReview = b.currentReviewerDecision ? 1 : 0;
      if (aNeedsReview !== bNeedsReview) return aNeedsReview - bNeedsReview;
      return normalizeText(a.title).localeCompare(normalizeText(b.title));
    });

  res.json({
    ok: true,
    programs: Array.from(programsById.values()).map((program) => ({
      id: program.id,
      name: normalizeText(program.name || program.id),
      acceptingSubmissions: program.acceptingSubmissions === true,
      requiredReviewCount: Math.max(1, Number(program.requiredReviewCount) || 3),
    })),
    submissions,
  });
});

app.get(getBoth("/admin/contestReviewProgress"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.query.programId || "");
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  const requiredReviewCount = Math.max(1, Number(programSnap.data()?.requiredReviewCount) || 3);
  const [submissionSnap, decisionSnap, assignmentSnap, entrantSnap, spotCheckSnap, finalistSnap] = await Promise.all([
    db.collection(COLLECTIONS.contentSubmissions).where("submissionProgramId", "==", programId).get(),
    db.collection(COLLECTIONS.submissionResponses).where("submissionProgramId", "==", programId).get(),
    db.collection(COLLECTIONS.contestReviewAssignments).where("programId", "==", programId).get(),
    db.collection(COLLECTIONS.submissionEntrants).where("submissionProgramId", "==", programId).get(),
    db.collection(COLLECTIONS.contestSpotChecks).where("programId", "==", programId).get(),
    db.collection(COLLECTIONS.contestFinalistReads).where("programId", "==", programId).get(),
  ]);
  const entrantsBySubmission = new Map(entrantSnap.docs.map((doc) => [doc.id, doc.data() || {}]));
  const instagramBySubmission = new Map([...entrantsBySubmission].map(([id, entrant]) => [id, normalizeText(entrant.instagramHandle || "")]));
  const submissions = submissionSnap.docs.map(mapSubmissionDoc).filter((row) => row.contestSubmission && row.submissionProgramId === programId);
  const submissionIds = new Set(submissions.map((row) => row.id));
  const archivedIds = new Set(submissions.filter((row) => row.contestArchived === true).map((row) => row.id));
  const decisionsBySubmission = new Map();
  const supplementalBySubmission = new Map();
  for (const doc of decisionSnap.docs) {
    const decision = doc.data() || {};
    if (!submissionIds.has(decision.submissionId)) continue;
    if (decision.responseType === "contest_supplemental_review") {
      const list = supplementalBySubmission.get(decision.submissionId) || [];
      list.push({
        reviewerEmail: normalizeText(decision.reviewerEmail || "").toLowerCase(),
        decision: normalizeKey(decision.decision || ""),
        note: normalizeText(decision.note || ""),
      });
      supplementalBySubmission.set(decision.submissionId, list);
      continue;
    }
    if (decision.responseType !== "contest_review") continue;
    const list = decisionsBySubmission.get(decision.submissionId) || [];
    list.push({
      reviewerEmail: normalizeText(decision.reviewerEmail || "").toLowerCase(),
      decision: normalizeKey(decision.decision || ""),
      reviewedAt: decision.reviewedAt || null,
    });
    decisionsBySubmission.set(decision.submissionId, list);
  }
  const finalistBySubmission = new Map();
  for (const doc of finalistSnap.docs) {
    const read = doc.data() || {};
    const list = finalistBySubmission.get(read.submissionId) || [];
    list.push({
      reviewerEmail: normalizeText(read.reviewerEmail || "").toLowerCase(),
      tier: normalizeKey(read.tier || ""),
      decision: normalizeKey(read.decision || ""),
      note: normalizeText(read.note || ""),
    });
    finalistBySubmission.set(read.submissionId, list);
  }
  const assignedBySubmission = new Map();
  const reviewerProgress = new Map();
  const reviewer = (email) => {
    if (!reviewerProgress.has(email)) reviewerProgress.set(email, { email, assigned: 0, reviewedAssigned: 0, reviewedTotal: 0 });
    return reviewerProgress.get(email);
  };
  for (const doc of assignmentSnap.docs) {
    const data = doc.data() || {};
    const email = normalizeText(data.reviewerEmail || "").toLowerCase();
    if (!email) continue;
    for (const submissionId of data.submissionIds || []) {
      if (!submissionIds.has(submissionId) || archivedIds.has(submissionId)) continue;
      const assigned = assignedBySubmission.get(submissionId) || [];
      if (assigned.includes(email)) continue;
      assigned.push(email);
      assignedBySubmission.set(submissionId, assigned);
      reviewer(email).assigned += 1;
    }
  }
  const rows = submissions.map((row) => {
    const decisions = decisionsBySubmission.get(row.id) || [];
    const supplementalReads = supplementalBySubmission.get(row.id) || [];
    const initialVotes = initialContestDecisions(decisions, requiredReviewCount);
    const initialVoteSet = new Set(initialVotes);
    const assignedTo = assignedBySubmission.get(row.id) || [];
    for (const decision of decisions) {
      if (!decision.reviewerEmail) continue;
      reviewer(decision.reviewerEmail).reviewedTotal += 1;
      if (assignedTo.includes(decision.reviewerEmail)) reviewer(decision.reviewerEmail).reviewedAssigned += 1;
    }
    for (const read of supplementalReads) {
      if (!read.reviewerEmail) continue;
      reviewer(read.reviewerEmail).reviewedTotal += 1;
      if (assignedTo.includes(read.reviewerEmail)) reviewer(read.reviewerEmail).reviewedAssigned += 1;
    }
    return {
      id: row.id,
      title: row.title || "Untitled",
      instagramHandle: instagramBySubmission.get(row.id) || "",
      archived: row.contestArchived === true,
      outcomeStatus: row.contestOutcomeStatus || "undecided",
      shortlisted: row.contestShortlisted === true,
      reviewCount: decisions.length,
      requiredReviewCount: Math.max(requiredReviewCount, Number(row.contestReviewTarget) || 0),
      reviewers: decisions.map(({ reviewerEmail, decision }) => ({ reviewerEmail, decision })),
      supplementalReads,
      initialYesCount: initialVotes.filter((vote) => vote.decision === "yes").length,
      initialNoCount: initialVotes.filter((vote) => vote.decision === "no").length,
      additionalReads: decisions.filter((vote) => !initialVoteSet.has(vote)).sort((a, b) =>
        (a.reviewedAt?.toMillis?.() || 0) - (b.reviewedAt?.toMillis?.() || 0))
        .map(({ reviewerEmail, decision }) => ({ reviewerEmail, decision })),
      extraReviewerEmails: row.contestExtraReviewerEmails || [],
      spotCheckBatchId: row.contestSpotCheckBatchId || "",
      finalistReads: finalistBySubmission.get(row.id) || [],
      finalistExtraReads: contestFinalistExtraReads(row),
      assignedTo,
    };
  }).sort((a, b) => a.title.localeCompare(b.title));
  const selectedGraphics = submissions.filter((row) => ["winner", "circle"].includes(row.contestOutcomeStatus)).map((row) => {
    const entrant = entrantsBySubmission.get(row.id) || {};
    return {
      submissionId: row.id,
      title: row.title,
      authorName: normalizeText([entrant.firstName, entrant.lastName].filter(Boolean).join(" ") || row.submitterDisplayName || ""),
      instagramHandle: normalizeText(entrant.instagramHandle || ""),
      outcomeStatus: row.contestOutcomeStatus,
      graphicsStatus: row.contestGraphicsStatus,
      graphicsRequestId: row.contestGraphicsRequestId,
      graphicsContentId: row.contestGraphicsContentId,
    };
  }).sort((a, b) => (b.outcomeStatus === "winner") - (a.outcomeStatus === "winner") || a.title.localeCompare(b.title));
  const spotChecks = spotCheckSnap.docs.map((doc) => {
    const batch = doc.data() || {};
    const reviewerEmail = normalizeText(batch.reviewerEmail || "").toLowerCase();
    const sampleIds = Array.isArray(batch.sampleIds) ? batch.sampleIds : [];
    const votes = sampleIds.map((id) => (decisionsBySubmission.get(id) || []).find((vote) => vote.reviewerEmail === reviewerEmail)?.decision || "");
    const reviewedCount = votes.filter(Boolean).length;
    const yesCount = votes.filter((vote) => vote === "yes").length;
    const maybeCount = votes.filter((vote) => vote === "maybe").length;
    const noCount = votes.filter((vote) => vote === "no").length;
    return {
      id: doc.id, reviewerEmail, eligibleCount: Number(batch.eligibleCount) || 0,
      sampleCount: sampleIds.length, reviewedCount, yesCount, maybeCount, noCount,
      unassignedCount: (batch.unassignedSampleIds || []).length,
      status: !sampleIds.length ? "unassigned" : reviewedCount < sampleIds.length ? "in_progress" : yesCount || maybeCount ? "needs_attention" : "no_concerns_found",
    };
  });
  res.json({
    ok: true,
    programId,
    winnerSubmissionId: normalizeText(programSnap.data()?.contestWinnerSubmissionId || ""),
    finalistReadTarget: contestFinalistReadTarget(programSnap.data()),
    sourceEvent: normalizeText(programSnap.data()?.sourceEvent || programSnap.data()?.name || programId),
    selectedGraphics,
    spotChecks,
    totalSubmissions: rows.length,
    reviewedAtLeastOnce: rows.filter((row) => row.reviewCount > 0).length,
    fullyReviewed: rows.filter((row) => !row.archived && row.reviewCount >= row.requiredReviewCount).length,
    archivedCount: rows.filter((row) => row.archived).length,
    requiredReviewCount,
    reviewers: Array.from(reviewerProgress.values()).sort((a, b) => a.email.localeCompare(b.email)),
    submissions: rows,
  });
});

const CONTEST_OUTCOME_EMAIL_TYPES = ["winner", "circle", "notSelected"];
const CONTEST_EMAIL_TEMPLATE_TYPES = [...CONTEST_OUTCOME_EMAIL_TYPES, "announcement"];
const DEFAULT_CONTEST_OUTCOME_EMAIL_TEMPLATES = {
  winner: {
    subject: "Your {{programName}} entry — winner",
    body: "Hi {{firstName}},\n\nWe're delighted to let you know that {{titles}} has been selected as the winner of {{programName}}. Before we announce it, we'll be in touch to confirm your final text, byline, and publication details.\n\nThank you for sharing your work with us.\n\nThe Poetry, Please team",
  },
  circle: {
    subject: "Your {{programName}} entry — winners circle",
    body: "Hi {{firstName}},\n\nWe're delighted to let you know that {{titles}} has been selected for the winners circle of {{programName}}. Before we announce it, we'll be in touch to confirm your final text, byline, and publication details.\n\nThank you for sharing your work with us.\n\nThe Poetry, Please team",
  },
  notSelected: {
    subject: "Thank you for entering {{programName}}",
    body: "Hi {{firstName}},\n\nThank you for sharing {{titles}} with {{programName}}. It wasn't selected for this year's winners circle, but we're grateful you trusted us with your work.\n\nWe'll share the celebrated pieces in Poetry, Please once they're published.\n\nThe Poetry, Please team",
  },
  announcement: {
    subject: "{{programName}} is open",
    body: "Hello,\n\n{{programName}} is open. We would love to read your work.\n\nThe Button Poetry Team",
  },
};

function contestOutcomeTemplates(saved = {}) {
  return Object.fromEntries(CONTEST_EMAIL_TEMPLATE_TYPES.map((outcome) => {
    const row = saved?.[outcome];
    return [outcome, typeof row?.subject === "string" && typeof row?.body === "string"
      ? { subject: row.subject, body: row.body }
      : { ...DEFAULT_CONTEST_OUTCOME_EMAIL_TEMPLATES[outcome] }];
  }));
}

function renderContestOutcomeTemplate(value, variables) {
  return value.replace(/{{\s*(firstName|programName|titles)\s*}}/g,
    (_, key) => variables[key]);
}

function validateContestOutcomeTemplates(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const templates = {};
  for (const outcome of CONTEST_EMAIL_TEMPLATE_TYPES) {
    const row = input[outcome];
    if (!row || typeof row.subject !== "string" || typeof row.body !== "string") return null;
    const subject = row.subject.trim();
    const body = row.body.trim();
    if (!subject || subject.length > 200 || /[\r\n]/.test(subject) ||
      !body || body.length > 12000) return null;
    const variables = [...subject.matchAll(/{{([^{}]+)}}/g), ...body.matchAll(/{{([^{}]+)}}/g)];
    if (variables.some((match) => !["firstName", "programName", "titles"].includes(match[1].trim()))) return null;
    templates[outcome] = { subject, body };
  }
  return templates;
}

async function buildContestOutcomeEmailPreview(programId) {
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return null;
  const [submissionSnap, entrantSnap, templateSnap] = await Promise.all([
    db.collection(COLLECTIONS.contentSubmissions).where("contestSubmission", "==", true).get(),
    db.collection(COLLECTIONS.submissionEntrants).where("submissionProgramId", "==", programId).get(),
    db.collection("contestOutcomeEmailTemplates").doc(programId).get(),
  ]);
  const templates = contestOutcomeTemplates(templateSnap.data()?.templates);
  const promoLines = await contestEmailPromoLines();
  const mailIdentity = contestMailIdentity(programSnap.data());
  const programName = normalizeText(programSnap.data()?.name || programId);
  const entrants = new Map(entrantSnap.docs.map((doc) => [doc.id, doc.data() || {}]));
  const submissions = submissionSnap.docs.map(mapSubmissionDoc)
    .filter((row) => row.submissionProgramId === programId);
  const groups = new Map();
  let missingContactCount = 0;
  let archivedCount = 0;
  const decisionCounts = { winner: 0, circle: 0, notSelected: 0, undecided: 0 };
  for (const row of submissions) {
    const entrant = entrants.get(row.id) || {};
    const email = normalizeText(entrant.email || row.submitterEmail || "").toLowerCase();
    const validEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
    if (!validEmail) missingContactCount += 1;
    if (row.contestArchived) archivedCount += 1;
    const decision = row.contestOutcomeStatus === "winner" ? "winner"
      : row.contestOutcomeStatus === "circle" ? "circle" : "notSelected";
    decisionCounts[decision] += 1;
    if (row.contestOutcomeStatus === "undecided") decisionCounts.undecided += 1;
    const key = validEmail ? email : "missing:" + row.id;
    const group = groups.get(key) || {
      email: validEmail ? email : "",
      firstName: normalizeText(entrant.firstName || "").slice(0, 80) || "there",
      submissions: [],
    };
    group.submissions.push({
      id: row.id, title: row.title || "Untitled", decision,
      internalStatus: row.contestOutcomeStatus || "undecided",
      archived: row.contestArchived,
    });
    groups.set(key, group);
  }
  const recipients = Array.from(groups.values()).map((group) => {
    const decisions = new Set(group.submissions.map((row) => row.decision));
    const outcome = decisions.has("winner") ? "winner"
      : decisions.has("circle") ? "circle" : "notSelected";
    const selected = group.submissions.filter((row) => row.decision === outcome);
    const titleList = selected.map((row) => '"' + row.title + '"').join(", ");
    const variables = { firstName: group.firstName, programName, titles: titleList };
    const subject = renderContestOutcomeTemplate(templates[outcome].subject, variables);
    const body = appendContestPromos(renderContestOutcomeTemplate(templates[outcome].body, variables), promoLines);
    return {
      email: group.email, outcome, submissionCount: group.submissions.length,
      submissions: group.submissions, mixedOutcomes: decisions.size > 1,
      subject, body,
      previewToken: createHash("sha256").update(JSON.stringify({ programId, email: group.email,
        outcome, subject, body, mailIdentity, submissions: group.submissions })).digest("hex"),
    };
  }).sort((a, b) => a.outcome.localeCompare(b.outcome) || a.email.localeCompare(b.email));
  return {
    ok: true, previewOnly: true, emailSent: false,
    sendEnabled: true,
    programId, programName, mailIdentity, templatesCustomized: templateSnap.exists,
    submissionCount: submissions.length, recipientCount: recipients.length,
    missingContactCount, archivedCount, decisionCounts,
    mixedOutcomeRecipientCount: recipients.filter((row) => row.mixedOutcomes).length,
    recipients,
  };
}

app.get(getBoth("/admin/contestMailSettings"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.query.programId || "");
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  const snap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!snap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  res.json({ ok: true, programId, mailIdentity: contestMailIdentity(snap.data()),
    addressOptions: contestMailAddressOptions(snap.data()), emailSent: false });
});

app.post(getBoth("/admin/contestMailSettings"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const mailIdentity = validateContestMailIdentity(req.body?.mailIdentity);
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  if (!mailIdentity) return res.status(400).json({ error: "invalid_contest_mail_identity" });
  const ref = db.collection(COLLECTIONS.submissionPrograms).doc(programId);
  const saved = await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists) return false;
    const addressOptions = contestMailAddressOptions(snap.data(), mailIdentity);
    transaction.update(ref, { mailIdentity, mailAddressOptions: addressOptions, mailIdentityUpdatedBy: ctx.decoded.uid,
      mailIdentityUpdatedAt: FieldValue.serverTimestamp() });
    return { addressOptions };
  });
  if (!saved) return res.status(404).json({ error: "submission_program_not_found" });
  res.json({ ok: true, programId, mailIdentity, addressOptions: saved.addressOptions, emailSent: false });
});

app.get(getBoth("/admin/contestOutcomeEmailTemplates"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.query.programId || "");
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  const [programSnap, templateSnap] = await Promise.all([
    db.collection(COLLECTIONS.submissionPrograms).doc(programId).get(),
    db.collection("contestOutcomeEmailTemplates").doc(programId).get(),
  ]);
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  res.json({ ok: true, programId, customized: templateSnap.exists,
    templates: contestOutcomeTemplates(templateSnap.data()?.templates) });
});

app.post(getBoth("/admin/contestOutcomeEmailTemplates"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  const templates = validateContestOutcomeTemplates(req.body?.templates);
  if (!templates) return res.status(400).json({ error: "invalid_contest_email_templates" });
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  await db.collection("contestOutcomeEmailTemplates").doc(programId).set({
    programId, templates, updatedBy: ctx.decoded.uid,
    updatedAt: FieldValue.serverTimestamp(),
  });
  res.json({ ok: true, programId, customized: true, templates, emailSent: false });
});


async function contestNotificationAudience(programId) {
  const [entrants, optOuts, pastSubmitters] = await Promise.all([
    db.collection(COLLECTIONS.submissionEntrants).get(),
    db.collection("contestNotificationPreferences").where("notifyNextContest", "==", false).get(),
    db.collection(PAST_SUBMITTERS_COLLECTION).get(),
  ]);
  return buildContestNotificationAudience(programId,
    entrants.docs.map((doc) => doc.data() || {}),
    optOuts.docs.map((doc) => doc.data()?.email || ""),
    pastSubmitters.docs.map((doc) => doc.data() || {}));
}


function validContestNotificationDraft(subject, body) {
  return typeof subject === "string" && typeof body === "string" &&
    subject.trim().length > 0 && subject.trim().length <= 200 && !/[\r\n]/.test(subject) &&
    body.trim().length > 0 && body.length <= 12000 && unknownNoticeVariables(subject + "\n" + body).length === 0;
}

// Fills in {{firstName}}, the contest name, dates, closing time and submit link from
// the live contest, so a deadline change also changes unsent emails.
function renderScheduledContestNotice(schedule, program, recipient = {}, promoLines = []) {
  const variables = { ...contestNoticeVariables(program || { name: schedule.programName }, schedule.programId,
    schedule.seriesStep || "notice"), firstName: recipient.firstName || "there", titles: "" };
  return { subject: renderContestNotice(schedule.subject, variables),
    body: appendContestPromos(renderContestNotice(schedule.body, variables), promoLines) };
}

// Staff-managed links to Button Poetry's other submissions (contest-promos.js), cached a
// minute so pages and the every-minute email sender cost about one read a minute.
let contestPromoCache = null;
async function loadContestPromoLines({ fresh = false } = {}) {
  if (!fresh && contestPromoCache && Date.now() - contestPromoCache.at < 60 * 1000) return contestPromoCache.lines;
  const snap = await db.collection(COLLECTIONS.systemState).doc(CONTEST_PROMO_DOC).get();
  const lines = contestPromoLines(snap.exists ? snap.data() : null);
  contestPromoCache = { at: Date.now(), lines, saved: snap.exists, updatedAt: snap.data()?.updatedAt || null };
  return lines;
}
async function contestEmailPromoLines() {
  return activeContestPromoLines(await loadContestPromoLines(), "emails");
}

app.get(getBoth("/contestPromos"), async (req, res) => {
  const lines = await loadContestPromoLines();
  res.set("Cache-Control", "public, max-age=60");
  res.json({ ok: true, places: publicContestPromoLines(lines) });
});

app.get(getBoth("/admin/contestPromos"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_builder", "contest_admin"]);
  if (!ctx) return;
  const lines = await loadContestPromoLines({ fresh: true });
  res.json({ ok: true, lines, saved: contestPromoCache.saved, places: CONTEST_PROMO_PLACES,
    placeLabels: CONTEST_PROMO_PLACE_LABELS });
});

app.post(getBoth("/admin/contestPromos"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_builder", "contest_admin"]);
  if (!ctx) return;
  const lines = validateContestPromoLines(req.body?.lines);
  if (!lines) return res.status(400).json({ error: "invalid_contest_promo_lines" });
  await db.collection(COLLECTIONS.systemState).doc(CONTEST_PROMO_DOC).set({ lines,
    updatedBy: ctx.decoded.uid, updatedByEmail: normalizeText(ctx.decoded.email || ""),
    updatedAt: FieldValue.serverTimestamp() });
  contestPromoCache = null;
  res.json({ ok: true, lines, saved: true });
});

// Pending scheduled emails for this contest that would land within 12 hours of sendAt.
async function nearbyContestNotice(programId, when, exceptId = "") {
  const existing = await db.collection("contestScheduledEmails").where("programId", "==", programId).get();
  return existing.docs.find((doc) => doc.id !== exceptId && ["scheduled", "sending"].includes(doc.data()?.status) &&
    Math.abs(Date.parse(doc.data()?.sendAt || "") - when) < MIN_GAP_BETWEEN_NOTICES_MS) || null;
}

// Automatic invite series (contest-invite-series.js): make the stored emails match the
// contest's dates. Only contests whose opening invite is still ahead get a series.
async function syncContestInviteSeries(programId, actorUid = "system") {
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return null;
  const program = programSnap.data() || {};
  const stateRef = db.collection("contestInviteSeries").doc(programId);
  const [stateSnap, scheduleSnap] = await Promise.all([
    stateRef.get(),
    db.collection("contestScheduledEmails").where("programId", "==", programId).get(),
  ]);
  const state = stateSnap.exists ? (stateSnap.data() || {}) : null;
  const existing = scheduleSnap.docs.filter((doc) => doc.data()?.autoSeries === true)
    .map((doc) => ({ id: doc.id, ...(doc.data() || {}) }));
  const plan = syncInviteSeries({ program: { ...program, opensAt: normalizeTimestamp(program.opensAt),
    closesAt: normalizeTimestamp(program.closesAt) }, existing, state });
  if (plan.creates.length) {
    const audience = await contestNotificationAudience(programId);
    for (const row of plan.creates) {
      await db.collection("contestScheduledEmails").doc().set({
        programId, programName: normalizeText(program.name || programId),
        subject: row.subject, body: row.body, sendAt: row.sendAt, status: row.status,
        autoSeries: true, seriesStep: row.seriesStep,
        recipientCount: audience.recipients.length, priorSubmitterCount: audience.priorSubmitterCount,
        optedOutCount: audience.optedOutCount, createdBy: actorUid,
        createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
        sentCount: 0, uncertainCount: 0,
      });
    }
    if (!state) await stateRef.set({ programId, canceled: false, startedAt: FieldValue.serverTimestamp() }, { merge: true });
  }
  for (const row of plan.updates) {
    await db.collection("contestScheduledEmails").doc(row.id).set({ sendAt: row.sendAt,
      updatedBy: actorUid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  }
  for (const row of plan.cancels) {
    await db.collection("contestScheduledEmails").doc(row.id).set({ status: "canceled", cancelReason: row.reason,
      updatedBy: actorUid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  }
  return { created: plan.creates.length, moved: plan.updates.length, canceled: plan.cancels.length };
}

app.get(getBoth("/admin/contestNotificationAudience"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.query.programId || "");
  const program = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!program.exists) return res.status(404).json({ error: "submission_program_not_found" });
  const audience = await contestNotificationAudience(programId);
  res.json({ ok: true, programId, priorSubmitterCount: audience.priorSubmitterCount,
    optedOutCount: audience.optedOutCount, alreadyEnteredCount: audience.alreadyEnteredCount,
    pastSubmitterCount: audience.pastSubmitterCount, recipientCount: audience.recipients.length,
    sample: audience.recipients.slice(0, 5) });
});

app.get(getBoth("/admin/contestScheduledEmails"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.query.programId || "");
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  const snap = await db.collection("contestScheduledEmails").where("programId", "==", programId).get();
  const [programSnap, seriesSnap] = await Promise.all([
    db.collection(COLLECTIONS.submissionPrograms).doc(programId).get(),
    db.collection("contestInviteSeries").doc(programId).get(),
  ]);
  const programData = programSnap.data() || null;
  const promoLines = await contestEmailPromoLines();
  const schedules = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
    .sort((a, b) => String(b.sendAt || "").localeCompare(String(a.sendAt || "")));
  for (const row of schedules) {
    if (row.seriesStep) row.seriesLabel = seriesStepLabel(row.seriesStep);
    if (row.status === "scheduled") {
      const preview = renderScheduledContestNotice(row, programData, { firstName: "Sam" }, promoLines);
      row.previewSubject = preview.subject;
      row.previewBody = preview.body;
    }
  }
  const sent = schedules.filter((row) => row.status === "sent" || row.status === "needs_review");
  if (sent.length) {
    const entrantSnap = await db.collection(COLLECTIONS.submissionEntrants)
      .where("submissionProgramId", "==", programId).get();
    const entrantsByEmail = new Map();
    for (const doc of entrantSnap.docs) {
      const row = doc.data() || {};
      const email = normalizeText(row.email || "").toLowerCase();
      const submittedAt = row.createdAt?.toMillis?.() || 0;
      if (email && submittedAt) entrantsByEmail.set(email,
        Math.min(entrantsByEmail.get(email) || Infinity, submittedAt));
    }
    await Promise.all(sent.map(async (row) => {
      const notices = await db.collection("contestNotificationNotices")
        .where("scheduleId", "==", row.id).get();
      const cutoff = row.startedAt?.toMillis?.() || Date.parse(row.sendAt || "") || 0;
      row.sentRecipientsWhoEntered = notices.docs.filter((doc) => {
        const notice = doc.data() || {};
        const submittedAt = entrantsByEmail.get(normalizeText(notice.email || "").toLowerCase());
        return notice.deliveryStatus === "sent" && submittedAt > cutoff;
      }).length;
    }));
  }
  const seriesState = seriesSnap.exists ? (seriesSnap.data() || {}) : null;
  res.json({ ok: true, schedules, inviteSeries: seriesState ? { canceled: seriesState.canceled === true } : null,
    inviteSeriesTemplates: INVITE_SERIES_STEPS });
});

// Cancel or restart a contest's automatic invite series (every unsent email at once).
app.post(getBoth("/admin/contestInviteSeries/:programId"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.params.programId || "");
  const program = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!program.exists) return res.status(404).json({ error: "submission_program_not_found" });
  const action = req.body?.action;
  if (!["cancel", "restart"].includes(action)) return res.status(400).json({ error: "invalid_series_action" });
  await db.collection("contestInviteSeries").doc(programId).set({
    programId, canceled: action === "cancel", updatedBy: ctx.decoded.uid,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  const result = await syncContestInviteSeries(programId, ctx.decoded.uid);
  res.json({ ok: true, programId, canceled: action === "cancel", ...result, emailSent: false });
});

app.post(getBoth("/admin/contestScheduledEmails"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const subject = req.body?.subject;
  const body = req.body?.body;
  const sendAt = normalizeText(req.body?.sendAt || "");
  const when = Date.parse(sendAt);
  if (!validContestNotificationDraft(subject, body) || !Number.isFinite(when) ||
    when < Date.now() + 60 * 1000 || when > Date.now() + 31 * 86400000) {
    return res.status(400).json({ error: "invalid_contest_notification_schedule" });
  }
  const program = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!program.exists) return res.status(404).json({ error: "submission_program_not_found" });
  const audience = await contestNotificationAudience(programId);
  if (!audience.recipients.length || Number(req.body?.expectedRecipientCount) !== audience.recipients.length) {
    return res.status(409).json({ error: "recipient_preview_changed", recipientCount: audience.recipients.length });
  }
  if (await nearbyContestNotice(programId, when)) {
    return res.status(409).json({ error: "another_contest_email_within_12_hours" });
  }
  const ref = db.collection("contestScheduledEmails").doc();
  const schedule = {
    programId, programName: normalizeText(program.data()?.name || programId),
    subject: subject.trim(), body: body.trim(), sendAt: new Date(when).toISOString(),
    status: "scheduled", recipientCount: audience.recipients.length,
    priorSubmitterCount: audience.priorSubmitterCount, optedOutCount: audience.optedOutCount,
    createdBy: ctx.decoded.uid, createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(), sentCount: 0, uncertainCount: 0,
  };
  await ref.set(schedule);
  res.json({ ok: true, id: ref.id, ...schedule, emailSent: false });
});

app.post(getBoth("/admin/contestScheduledEmails/:id"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const ref = db.collection("contestScheduledEmails").doc(normalizeText(req.params.id || ""));
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: "schedule_not_found" });
  const current = snap.data() || {};
  if (current.status !== "scheduled") return res.status(409).json({ error: "schedule_no_longer_editable" });
  if (req.body?.action === "cancel") {
    await ref.set({ status: "canceled", updatedBy: ctx.decoded.uid,
      updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return res.json({ ok: true, id: ref.id, status: "canceled" });
  }
  if (req.body?.action === "test") {
    // Sends this email, filled in as it will go out, only to the signed-in staff member.
    const to = normalizeText(ctx.decoded.email || "").toLowerCase();
    if (!to || ctx.decoded.email_verified === false) return res.status(403).json({ error: "verified_email_required" });
    const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(current.programId).get();
    const promoLines = await contestEmailPromoLines();
    const rendered = renderScheduledContestNotice(current, programSnap.data() || null, { firstName: "there" }, promoLines);
    const body = rendered.body + "\n\nManage contest notifications: https://poetryplease.org/my-submissions.html";
    await sendAuthorInviteWithMandrill({
      apiKey: MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value(), email: to,
      message: { subject: "[Test] " + rendered.subject, text: body, html: renderContestNotificationHtml(body, "", promoLines) },
      tag: "poetry-please-contest-notification-test", trackClicks: false,
      ...contestMailIdentity(programSnap.data() || {}),
    });
    return res.json({ ok: true, id: ref.id, testSentTo: to });
  }
  if (req.body?.action !== "update") return res.status(400).json({ error: "invalid_schedule_action" });
  const subject = req.body?.subject;
  const body = req.body?.body;
  const when = Date.parse(normalizeText(req.body?.sendAt || ""));
  if (!validContestNotificationDraft(subject, body) || !Number.isFinite(when) ||
    when < Date.now() + 60 * 1000 || when > Date.now() + 31 * 86400000) {
    return res.status(400).json({ error: "invalid_contest_notification_schedule" });
  }
  const sendAt = new Date(when).toISOString();
  if (sendAt !== current.sendAt && await nearbyContestNotice(current.programId, when, ref.id)) {
    return res.status(409).json({ error: "another_contest_email_within_12_hours" });
  }
  // A time a person chose is kept when the contest dates change later.
  await ref.set({ subject: subject.trim(), body: body.trim(), sendAt,
    ...(sendAt !== current.sendAt ? { sendAtLocked: true } : {}),
    updatedBy: ctx.decoded.uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  res.json({ ok: true, id: ref.id, status: "scheduled", emailSent: false });
});

app.get(getBoth("/admin/contestOutcomeEmailPreview"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.query.programId || "");
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  const preview = await buildContestOutcomeEmailPreview(programId);
  if (!preview) return res.status(404).json({ error: "submission_program_not_found" });
  res.json(preview);
});

app.post(getBoth("/admin/contestOutcomeEmails/test"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const email = normalizeText(req.body?.email || "").toLowerCase();
  const outcome = normalizeText(req.body?.outcome || "");
  const commit = req.body?.commit === true;
  const previewToken = normalizeText(req.body?.previewToken || "");
  if (!programId || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
    !CONTEST_OUTCOME_EMAIL_TYPES.includes(outcome)) {
    return res.status(400).json({ error: "invalid_contest_test_email_request" });
  }
  const [programSnap, templateSnap] = await Promise.all([
    db.collection(COLLECTIONS.submissionPrograms).doc(programId).get(),
    db.collection("contestOutcomeEmailTemplates").doc(programId).get(),
  ]);
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  const mailIdentity = contestMailIdentity(programSnap.data());
  const templates = contestOutcomeTemplates(templateSnap.data()?.templates);
  const variables = {
    firstName: "Test Reader",
    programName: normalizeText(programSnap.data()?.name || programId),
    titles: '"Sample poem"',
  };
  const subject = "[TEST — not a contest result] " +
    renderContestOutcomeTemplate(templates[outcome].subject, variables);
  const body = "TEST MESSAGE — NOT A CONTEST RESULT. This uses sample entrant details only.\n\n" +
    renderContestOutcomeTemplate(templates[outcome].body, variables);
  const currentToken = createHash("sha256").update(JSON.stringify({
    programId, email, outcome, subject, body, mailIdentity,
  })).digest("hex");
  if (!commit) {
    return res.json({ ok: true, previewOnly: true, emailSent: false,
      programId, email, outcome, subject, body, mailIdentity, previewToken: currentToken });
  }
  if (!previewToken || previewToken !== currentToken) {
    return res.status(409).json({ error: "contest_test_email_preview_changed" });
  }
  const apiKey = MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value();
  if (!apiKey) return res.status(503).json({ error: "mandrill_mail_not_configured" });
  const noticeRef = db.collection("contestOutcomeTestNotices").doc();
  const reserved = await db.runTransaction(async (transaction) => {
    const current = await transaction.get(db.collection(COLLECTIONS.submissionPrograms).doc(programId));
    if (!current.exists || !sameContestMailIdentity(current.data(), mailIdentity)) return false;
    transaction.set(noticeRef, {
      programId, email, outcome, subject, previewToken: currentToken, mailIdentity,
      deliveryStatus: "sending", sentBy: ctx.decoded.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    return true;
  });
  if (!reserved) return res.status(409).json({ error: "contest_test_email_preview_changed" });
  try {
    const delivery = await sendAuthorInviteWithMandrill({
      apiKey, email, message: { subject, text: body },
      tag: "poetry-please-contest-outcome-test", ...mailIdentity,
    });
    await noticeRef.set({ deliveryStatus: "sent", deliveryMessageId: delivery.messageId,
      deliveryUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
    res.json({ ok: true, emailSent: true, email, outcome, delivery });
  } catch (error) {
    await noticeRef.set({ deliveryStatus: "uncertain",
      deliveryUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
    res.status(502).json({ error: "contest_test_email_send_unconfirmed" });
  }
});

app.post(getBoth("/admin/contestOutcomeEmails/send"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const email = normalizeText(req.body?.email || "").toLowerCase();
  const previewToken = normalizeText(req.body?.previewToken || "");
  if (!programId || !email || !previewToken) {
    return res.status(400).json({ error: "missing_outcome_send_parameters" });
  }
  const preview = await buildContestOutcomeEmailPreview(programId);
  if (!preview) return res.status(404).json({ error: "submission_program_not_found" });
  if (preview.decisionCounts.winner !== 1 || preview.decisionCounts.circle < 1) {
    return res.status(409).json({ error: "contest_outcomes_not_approved" });
  }
  const recipient = preview.recipients.find((row) => row.email === email);
  if (!recipient || recipient.mixedOutcomes || recipient.previewToken !== previewToken) {
    return res.status(409).json({ error: "recipient_preview_changed_or_invalid" });
  }
  if (recipient.submissions.some((submission) => submission.internalStatus === "undecided")) {
    return res.status(409).json({ error: "recipient_outcome_not_final" });
  }
  const apiKey = MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value();
  if (!apiKey) return res.status(503).json({ error: "mandrill_mail_not_configured" });
  const noticeId = createHash("sha256").update(programId + "|" + email).digest("hex").slice(0, 40);
  const noticeRef = db.collection(COLLECTIONS.contestOutcomeNotices).doc(noticeId);
  const reserved = await db.runTransaction(async (transaction) => {
    const current = await transaction.get(db.collection(COLLECTIONS.submissionPrograms).doc(programId));
    const prior = await transaction.get(noticeRef);
    if (!current.exists || !sameContestMailIdentity(current.data(), preview.mailIdentity)) return "changed";
    if (prior.exists) return false;
    transaction.set(noticeRef, {
      programId, email, outcome: recipient.outcome,
      submissionIds: recipient.submissions.map((row) => row.id),
      previewToken, subject: recipient.subject, mailIdentity: preview.mailIdentity,
      deliveryStatus: "sending", sentBy: ctx.decoded.uid,
      deliveryUpdatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  });
  if (reserved === "changed") return res.status(409).json({ error: "recipient_preview_changed_or_invalid" });
  if (!reserved) return res.status(409).json({ error: "contest_outcome_email_already_attempted" });
  try {
    const delivery = await sendAuthorInviteWithMandrill({
      apiKey, email, message: { subject: recipient.subject, text: recipient.body },
      tag: "poetry-please-contest-outcome", ...preview.mailIdentity,
    });
    await noticeRef.set({ deliveryStatus: "sent", deliveryMessageId: delivery.messageId,
      deliveryUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
    res.json({ ok: true, email, outcome: recipient.outcome, delivery });
  } catch (error) {
    await noticeRef.set({ deliveryStatus: "uncertain",
      deliveryUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
    res.status(502).json({ error: "contest_outcome_send_unconfirmed" });
  }
});

app.post(getBoth("/admin/contestAssignmentNotices/send"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  if (!CONTEST_ASSIGNMENT_EMAILS_ENABLED) return res.status(409).json({ error: "contest_assignment_emails_paused" });
  const apiKey = MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value();
  if (!apiKey) return res.status(503).json({ error: "mandrill_mail_not_configured" });
  const programId = normalizeText(req.body?.programId || "");
  const reviewerEmail = normalizeText(req.body?.reviewerEmail || "").toLowerCase();
  const view = normalizeKey(req.body?.view || "");
  if (!programId || !/^[^@\s]+@buttonpoetry\.com$/.test(reviewerEmail) || !["assigned", "spotcheck", "finalist"].includes(view)) {
    return res.status(400).json({ error: "invalid_contest_notice_request" });
  }
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  const mailIdentity = contestMailIdentity(programSnap.data());
  if (req.body?.expectedMailIdentity !== undefined &&
      JSON.stringify(validateContestMailIdentity(req.body.expectedMailIdentity)) !== JSON.stringify(mailIdentity)) {
    return res.status(409).json({ error: "contest_notice_preview_changed" });
  }
  const collection = view === "spotcheck" ? COLLECTIONS.contestSpotChecks
    : view === "finalist" ? COLLECTIONS.contestFinalistReads : COLLECTIONS.contestReviewAssignments;
  const snap = await db.collection(collection).where("programId", "==", programId).get();
  const ids = [...new Set(snap.docs.filter((doc) => normalizeText(doc.data()?.reviewerEmail || "").toLowerCase() === reviewerEmail)
    .flatMap((doc) => view === "spotcheck" ? doc.data()?.sampleIds || []
      : view === "finalist" ? [doc.id] : doc.data()?.submissionIds || []))].sort();
  if (!ids.length) return res.status(409).json({ error: "no_committed_assignment_for_reviewer" });
  const addedCount = req.body?.addedCount;
  if (addedCount !== undefined && (!Number.isInteger(addedCount) || addedCount < 0 || addedCount > ids.length)) {
    return res.status(400).json({ error: "invalid_added_assignment_count" });
  }
  let preliminaryCount = 0;
  let additionalCount = 0;
  let remainingCount = 0;
  const submissions = await db.getAll(...ids.map((id) => db.collection(COLLECTIONS.contentSubmissions)
    .doc(view === "finalist" ? snap.docs.find((doc) => doc.id === id)?.data()?.submissionId || id : id)));
  if (view === "finalist") {
    const activeIds = new Set(submissions.filter((doc) => doc.exists && doc.data()?.contestArchived !== true).map((doc) => doc.id));
    remainingCount = snap.docs.filter((doc) => ids.includes(doc.id) &&
      activeIds.has(doc.data()?.submissionId) && !normalizeKey(doc.data()?.decision || "")).length;
  } else {
    const responses = await db.collection(COLLECTIONS.submissionResponses).where("submissionProgramId", "==", programId).get();
    const completedIds = new Set(responses.docs.filter((doc) => {
      const data = doc.data() || {};
      return ["contest_review", "contest_supplemental_review"].includes(data.responseType) &&
        normalizeText(data.reviewerEmail || "").toLowerCase() === reviewerEmail;
    }).map((doc) => doc.data().submissionId));
    for (const submission of submissions) {
      if (!submission.exists || submission.data()?.contestArchived === true || completedIds.has(submission.id)) continue;
      remainingCount += 1;
      const extra = (submission.data()?.contestExtraReviewerEmails || []).some((email) =>
        normalizeText(email).toLowerCase() === reviewerEmail);
      if (extra || view === "spotcheck") additionalCount += 1;
      else preliminaryCount += 1;
    }
  }
  const fingerprint = createHash("sha256").update(JSON.stringify([programId, reviewerEmail, view, ids])).digest("hex");
  const noticeRef = db.collection(COLLECTIONS.contestAssignmentNotices).doc(fingerprint);
  const reserved = await db.runTransaction(async (transaction) => {
    const current = await transaction.get(db.collection(COLLECTIONS.submissionPrograms).doc(programId));
    const prior = (await transaction.get(noticeRef)).data() || {};
    if (!current.exists || !sameContestMailIdentity(current.data(), mailIdentity)) return "changed";
    if (["sending", "sent", "uncertain"].includes(prior.deliveryStatus)) return false;
    transaction.set(noticeRef, { programId, reviewerEmail, view, assignmentIds: ids, mailIdentity,
      deliveryStatus: "sending", deliveryUpdatedAt: FieldValue.serverTimestamp(), sentBy: ctx.decoded.uid });
    return true;
  });
  if (reserved === "changed") return res.status(409).json({ error: "contest_notice_preview_changed" });
  if (!reserved) return res.status(409).json({ error: "contest_notice_already_attempted" });
  const reviewUrl = `https://poetryplease.org/contest-review.html?program=${encodeURIComponent(programId)}&view=${view}`;
  const message = buildContestAssignmentMessage({
    programName: normalizeText(programSnap.data()?.name || programSnap.data()?.title || programId),
    view, reviewUrl, addedCount, remainingCount, preliminaryCount, additionalCount,
  });
  try {
    const delivery = await sendAuthorInviteWithMandrill({ apiKey, email: reviewerEmail, message, tag: "poetry-please-contest-assignment", ...mailIdentity });
    await noticeRef.set({ deliveryStatus: "sent", deliveryMessageId: delivery.messageId,
      deliveryUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return res.json({ ok: true, reviewerEmail, view, reviewUrl, assignmentCount: ids.length, addedCount, remainingCount, delivery });
  } catch (error) {
    await noticeRef.set({ deliveryStatus: "uncertain", deliveryUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return res.status(502).json({ error: "contest_notice_send_unconfirmed" });
  }
});

function contestFinalistReadTarget(program) {
  const value = Number(program?.contestFinalistReadTarget);
  return Number.isInteger(value) && value >= 1 && value <= 8 ? value : 3;
}

function contestFinalistExtraReads(submission) {
  const value = Number(submission?.contestFinalistExtraReads);
  return Number.isInteger(value) && value > 0 ? value : 0;
}

// "Queue extra reviewer": adds one needed finalist read per selected poem to the bucket.
// Nobody is assigned and nothing is emailed; the Finals assign form splits the bucket later.
app.post(getBoth("/admin/contestFinalistExtraReads"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const ids = Array.isArray(req.body?.submissionIds)
    ? [...new Set(req.body.submissionIds.map((id) => normalizeText(id)).filter(Boolean))] : [];
  if (!programId || !ids.length || ids.length > 500) return res.status(400).json({ error: "invalid_extra_read_request" });
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  const requiredReviewCount = Math.max(1, Number(programSnap.data()?.requiredReviewCount) || 3);
  const [voteSnap, readSnap] = await Promise.all([
    db.collection(COLLECTIONS.submissionResponses).where("submissionProgramId", "==", programId).get(),
    db.collection(COLLECTIONS.contestFinalistReads).where("programId", "==", programId).get(),
  ]);
  const votesById = new Map();
  voteSnap.docs.map((doc) => doc.data() || {}).filter((vote) => vote.responseType === "contest_review").forEach((vote) => {
    const list = votesById.get(vote.submissionId) || [];
    list.push(vote);
    votesById.set(vote.submissionId, list);
  });
  const readIds = new Set(readSnap.docs.map((doc) => doc.data()?.submissionId));
  const refs = ids.map((id) => db.collection(COLLECTIONS.contentSubmissions).doc(id));
  const added = await db.runTransaction(async (transaction) => {
    const snaps = await Promise.all(refs.map((ref) => transaction.get(ref)));
    const eligible = snaps.filter((snap) => {
      const data = snap.data() || {};
      if (!snap.exists || data.submissionProgramId !== programId || data.contestArchived === true) return false;
      const yesCount = initialContestDecisions(votesById.get(snap.id) || [], requiredReviewCount)
        .filter((vote) => normalizeKey(vote.decision || "") === "yes").length;
      return yesCount === 3 || data.contestShortlisted === true || readIds.has(snap.id) ||
        ["circle", "winner"].includes(data.contestOutcomeStatus);
    });
    eligible.forEach((snap) => transaction.update(snap.ref, {
      contestFinalistExtraReads: contestFinalistExtraReads(snap.data()) + 1,
      contestFinalistExtraReadsUpdatedAt: FieldValue.serverTimestamp(),
      contestFinalistExtraReadsUpdatedBy: ctx.decoded.uid,
    }));
    return eligible.map((snap) => snap.id);
  });
  res.json({ ok: true, programId, addedCount: added.length, skippedCount: ids.length - added.length });
});

app.post(getBoth("/admin/contestFinalistBatch"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const assignmentModeRaw = normalizeKey(req.body?.assignmentMode || "target");
  const tier = assignmentModeRaw === "bucket" ? "finalists" : normalizeKey(req.body?.tier || "");
  const readsPerEntry = Number(req.body?.readsPerEntry || 1);
  const assignmentMode = normalizeKey(req.body?.assignmentMode || "target");
  const bucketMode = assignmentMode === "bucket";
  const selectedIds = assignmentMode === "extra" && Array.isArray(req.body?.submissionIds)
    ? [...new Set(req.body.submissionIds.map((id) => normalizeText(id)).filter(Boolean))].sort() : null;
  if (!["target", "extra", "bucket"].includes(assignmentMode) ||
      (assignmentMode === "extra" && (!selectedIds?.length || selectedIds.length > 2000))) {
    return res.status(400).json({ error: "invalid_extra_finalist_selection" });
  }
  const reviewerEmails = [...new Set((Array.isArray(req.body?.reviewerEmails) ? req.body.reviewerEmails : [])
    .map((email) => normalizeText(email).toLowerCase()).filter(Boolean))];
  if (!programId || (!bucketMode && (!["finalists", "shortlist", "strong", "rescue"].includes(tier) || ![1, 2, 3, 4, 5].includes(readsPerEntry)))) {
    return res.status(400).json({ error: "invalid_finalist_batch" });
  }
  if (!reviewerEmails.length || reviewerEmails.length > 20 ||
      reviewerEmails.some((email) => !/^[^@\s]+@buttonpoetry\.com$/.test(email))) {
    return res.status(400).json({ error: "provide_1_to_20_button_poetry_reviewers" });
  }
  // Bucket mode only: optional {email: N} caps. A capped reader gets at most N reads from this split;
  // readers without a number share the rest. Whatever nobody takes stays in the bucket.
  const rawLimits = bucketMode && req.body?.reviewerLimits && typeof req.body.reviewerLimits === "object" ? req.body.reviewerLimits : {};
  const reviewerLimits = {};
  for (const [rawEmail, rawCount] of Object.entries(rawLimits)) {
    const email = normalizeText(rawEmail).toLowerCase();
    const count = Number(rawCount);
    if (!reviewerEmails.includes(email) || !Number.isInteger(count) || count < 1 || count > 500) {
      return res.status(400).json({ error: "invalid_reader_number" });
    }
    reviewerLimits[email] = count;
  }
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  const requiredReviewCount = Math.max(1, Number(programSnap.data()?.requiredReviewCount) || 3);
  if (requiredReviewCount !== 3) return res.status(409).json({ error: "finalist_pass_requires_three_initial_reviews" });
  // Bucket mode: every active finalist is owed the base read target plus any extra reads queued for it;
  // done and pending reads count, so unassigned (deleted pending) reads come back as open reads automatically.
  const bucketTarget = contestFinalistReadTarget(programSnap.data());

  const [submissionSnap, voteSnap, readSnap, supplementalSnap] = await Promise.all([
    db.collection(COLLECTIONS.contentSubmissions).where("contestSubmission", "==", true).get(),
    db.collection(COLLECTIONS.submissionResponses).where("responseType", "==", "contest_review").get(),
    db.collection(COLLECTIONS.contestFinalistReads).where("programId", "==", programId).get(),
    assignmentMode === "extra" ? db.collection(COLLECTIONS.submissionResponses).where("responseType", "==", "contest_supplemental_review").get() : Promise.resolve({ docs: [] }),
  ]);
  const votesById = new Map();
  for (const doc of voteSnap.docs) {
    const vote = doc.data() || {};
    const list = votesById.get(vote.submissionId) || [];
    list.push(vote);
    votesById.set(vote.submissionId, list);
  }
  const readsById = new Map();
  for (const doc of readSnap.docs) {
    const read = doc.data() || {};
    const list = readsById.get(read.submissionId) || [];
    list.push(read);
    readsById.set(read.submissionId, list);
  }
  const supplementalById = new Map();
  for (const doc of supplementalSnap.docs) {
    const read = doc.data() || {};
    const emails = supplementalById.get(read.submissionId) || [];
    emails.push(normalizeText(read.reviewerEmail || "").toLowerCase());
    supplementalById.set(read.submissionId, emails);
  }
  const selectedSet = new Set(selectedIds || []);
  const matching = submissionSnap.docs
    .filter((doc) => doc.data()?.submissionProgramId === programId && doc.data()?.contestArchived !== true)
    .filter((doc) => assignmentMode !== "extra" || selectedSet.has(doc.id))
    .map((doc) => ({ doc, votes: votesById.get(doc.id) || [], reads: readsById.get(doc.id) || [] }))
    .filter((item) => item.votes.length >= requiredReviewCount)
    .filter((item) => {
      const yesCount = initialContestDecisions(item.votes, requiredReviewCount)
        .filter((vote) => normalizeKey(vote.decision || "") === "yes").length;
      // "finalists" matches the Finals results table (isFinalistSubmission in contest-review.html).
      if (assignmentMode === "extra" || bucketMode || tier === "finalists") return yesCount === 3 || item.doc.data()?.contestShortlisted === true ||
        item.reads.length > 0 || ["circle", "winner"].includes(item.doc.data()?.contestOutcomeStatus);
      return tier === "shortlist" ? (item.doc.data()?.contestShortlisted === true || yesCount === 3) : tier === "strong" ? yesCount >= 2 : yesCount === 1;
    })
    .sort((a, b) => a.doc.id.localeCompare(b.doc.id));
  const snapshot = matching.map(({ doc, votes, reads }) => [
    doc.id,
    votes.map((vote) => [normalizeText(vote.reviewerEmail || "").toLowerCase(),
      normalizeKey(vote.decision || ""), vote.reviewedAt?.toMillis?.() || 0]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    reads.map((read) => [normalizeText(read.reviewerEmail || "").toLowerCase(), normalizeKey(read.decision || "")])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  ]);
  const previewToken = createHash("sha256").update(JSON.stringify({
    programId, tier, readsPerEntry, reviewerEmails, snapshot,
    ...(bucketMode ? { bucketTarget, extras: matching.map(({ doc }) => [doc.id, contestFinalistExtraReads(doc.data())]) } : {}),
    ...(bucketMode && Object.keys(reviewerLimits).length ? { reviewerLimits: Object.entries(reviewerLimits).sort() } : {}),
    ...(assignmentMode === "extra" ? { assignmentMode, selectedIds, supplemental: matching.map(({ doc }) => [doc.id, (supplementalById.get(doc.id) || []).slice().sort()]) } : {}),
  })).digest("hex");
  const plan = [];
  let nextReviewer = 0;
  let alreadyCovered = 0;
  let reviewerConflicts = 0;
  let leftByReaderNumbers = 0;
  const unplaced = [];
  const takenByReviewer = new Map();
  const isFull = (email) => reviewerLimits[email] !== undefined && (takenByReviewer.get(email) || 0) >= reviewerLimits[email];
  for (const { doc, votes, reads } of matching) {
    const needed = assignmentMode === "extra" ? 1
      : Math.max(0, (bucketMode ? bucketTarget + contestFinalistExtraReads(doc.data()) : readsPerEntry) - reads.length);
    if (!needed) { alreadyCovered += 1; continue; }
    const occupied = new Set([
      ...votes.map((vote) => normalizeText(vote.reviewerEmail || "").toLowerCase()),
      ...reads.map((read) => normalizeText(read.reviewerEmail || "").toLowerCase()),
      ...(supplementalById.get(doc.id) || []),
    ]);
    let assigned = 0;
    let blockedByNumbers = false;
    for (let slot = 0; slot < needed; slot += 1) {
      let selected = "";
      for (let offset = 0; offset < reviewerEmails.length; offset += 1) {
        const index = (nextReviewer + offset) % reviewerEmails.length;
        if (!occupied.has(reviewerEmails[index]) && isFull(reviewerEmails[index])) blockedByNumbers = true;
        if (!occupied.has(reviewerEmails[index]) && !isFull(reviewerEmails[index])) {
          selected = reviewerEmails[index];
          nextReviewer = (index + 1) % reviewerEmails.length;
          break;
        }
      }
      if (!selected) break;
      occupied.add(selected);
      takenByReviewer.set(selected, (takenByReviewer.get(selected) || 0) + 1);
      plan.push({ submissionId: doc.id, reviewerEmail: selected });
      assigned += 1;
    }
    if (assigned < needed && blockedByNumbers) {
      // Left only because readers with a number are full; not a "everyone already read it" conflict.
      leftByReaderNumbers += needed - assigned;
    } else if (assigned < needed) {
      reviewerConflicts += 1;
      unplaced.push({ submissionId: doc.id, title: normalizeText(doc.data()?.title || "Untitled"), leftInBucket: needed - assigned,
        alreadyReadBy: reviewerEmails.filter((email) => occupied.has(email)) });
    }
  }
  const byReviewer = Object.fromEntries(reviewerEmails.map((email) =>
    [email, plan.filter((item) => item.reviewerEmail === email).length]));
  const result = {
    ok: true, programId, tier, matchingCount: matching.length,
    ...(bucketMode ? { assignmentMode, bucketTarget, unplaced, reviewerLimits, leftByReaderNumbers } : {}),
    ...(assignmentMode === "extra" ? { assignmentMode, selectedCount: selectedIds.length, skippedCount: selectedIds.length - matching.length } : {}),
    newReadCount: plan.length, alreadyCovered, reviewerConflicts, byReviewer, previewToken,
  };
  if (req.body?.commit !== true) return res.json(result);
  if (normalizeText(req.body?.previewToken || "") !== previewToken) {
    return res.status(409).json({ error: "selection_changed_preview_again" });
  }
  if (!plan.length) return res.status(409).json({ error: "no_eligible_finalist_reads" });
  let assignedCount = 0;
  try {
    for (let start = 0; start < plan.length; start += 350) {
      const batch = db.batch();
      const chunk = plan.slice(start, start + 350);
      for (const item of chunk) {
        const id = createHash("sha256").update(item.submissionId + "|" + item.reviewerEmail).digest("hex").slice(0, 40);
        batch.create(db.collection(COLLECTIONS.contestFinalistReads).doc(id), {
          programId, submissionId: item.submissionId, reviewerEmail: item.reviewerEmail,
          tier: bucketMode ? "finalists" : tier, decision: "", note: "", assignedBy: ctx.decoded.uid,
          assignedAt: FieldValue.serverTimestamp(),
        });
      }
      await batch.commit();
      assignedCount += chunk.length;
    }
  } catch (error) {
    return res.status(500).json({ error: "finalist_batch_partial_failure", assignedCount });
  }
  res.json({ ...result, assignedCount });
});

app.post(getBoth("/admin/contestFinalistAssignments"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const reviewerEmail = normalizeText(req.body?.reviewerEmail || "").toLowerCase();
  if (!programId || !/^[^@\s]+@buttonpoetry\.com$/.test(reviewerEmail)) {
    return res.status(400).json({ error: "invalid_finalist_assignment_request" });
  }
  const readSnap = await db.collection(COLLECTIONS.contestFinalistReads).where("programId", "==", programId).get();
  const pendingRefs = readSnap.docs.filter((doc) =>
    normalizeText(doc.data()?.reviewerEmail || "").toLowerCase() === reviewerEmail &&
    !normalizeKey(doc.data()?.decision || "")).map((doc) => doc.ref);
  if (pendingRefs.length > 200) return res.status(409).json({ error: "too_many_pending_reads_to_remove_at_once" });
  if (!pendingRefs.length) return res.json({ ok: true, removedCount: 0 });
  const removedCount = await db.runTransaction(async (transaction) => {
    const current = await Promise.all(pendingRefs.map((ref) => transaction.get(ref)));
    const stillPending = current.filter((snap) => snap.exists && !normalizeKey(snap.data()?.decision || ""));
    stillPending.forEach((snap) => transaction.delete(snap.ref));
    return stillPending.length;
  });
  res.json({ ok: true, removedCount });
});

app.post(getBoth("/team/contestFinalistRead"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin", "contest_admin"]);
  if (!ctx) return;
  const submissionId = normalizeText(req.body?.submissionId || "");
  const decision = normalizeKey(req.body?.decision || "");
  const note = normalizeText(req.body?.note || "").slice(0, 1000);
  if (!submissionId || !["champion", "possible", "pass"].includes(decision)) {
    return res.status(400).json({ error: "invalid_finalist_decision" });
  }
  const reviewerEmail = normalizeText(ctx.decoded.email || "").toLowerCase();
  const id = createHash("sha256").update(submissionId + "|" + reviewerEmail).digest("hex").slice(0, 40);
  const readRef = db.collection(COLLECTIONS.contestFinalistReads).doc(id);
  const [readSnap, submissionSnap, voteSnap] = await Promise.all([
    readRef.get(),
    db.collection(COLLECTIONS.contentSubmissions).doc(submissionId).get(),
    db.collection(COLLECTIONS.submissionResponses).where("submissionId", "==", submissionId).limit(50).get(),
  ]);
  if (!readSnap.exists || readSnap.data()?.reviewerEmail !== reviewerEmail) {
    return res.status(403).json({ error: "finalist_read_not_assigned" });
  }
  const submission = submissionSnap.data() || {};
  if (!submissionSnap.exists || submission.contestArchived === true ||
      submission.submissionProgramId !== readSnap.data()?.programId) {
    return res.status(409).json({ error: "finalist_submission_unavailable" });
  }
  const voteCount = voteSnap.docs.filter((doc) => normalizeKey(doc.data()?.responseType || "") === "contest_review").length;
  if (voteCount < 3) return res.status(409).json({ error: "initial_reviews_not_complete" });
  await db.runTransaction(async (transaction) => {
    const current = await transaction.get(readRef);
    if (!current.exists || current.data()?.reviewerEmail !== reviewerEmail) {
      throw new Error("finalist_read_not_assigned");
    }
    transaction.set(readRef, {
      decision, note, reviewerUid: ctx.decoded.uid,
      reviewedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });
  res.json({ ok: true, submissionId, decision });
});

app.post(getBoth("/admin/contestReviewAssignments"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const reviewerEmail = normalizeText(req.body?.reviewerEmail || "").toLowerCase();
  const batchSize = Number(req.body?.batchSize);
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  if (!/^[^@\s]+@buttonpoetry\.com$/.test(reviewerEmail)) return res.status(400).json({ error: "invalid_reviewer_email" });
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100) {
    return res.status(400).json({ error: "batch_size_must_be_1_to_100" });
  }
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  const requiredReviewCount = Math.max(1, Number(programSnap.data()?.requiredReviewCount) || 3);
  const [submissionSnap, decisionSnap, assignmentSnap] = await Promise.all([
    db.collection(COLLECTIONS.contentSubmissions).where("contestSubmission", "==", true).get(),
    db.collection(COLLECTIONS.submissionResponses).where("responseType", "==", "contest_review").get(),
    db.collection(COLLECTIONS.contestReviewAssignments).where("programId", "==", programId).get(),
  ]);
  const submissions = submissionSnap.docs.map(mapSubmissionDoc).filter((row) => row.submissionProgramId === programId && row.contestArchived !== true);
  const submissionIds = new Set(submissions.map((row) => row.id));
  const occupiedBySubmission = new Map();
  for (const doc of decisionSnap.docs) {
    const decision = doc.data() || {};
    if (!submissionIds.has(decision.submissionId)) continue;
    const email = normalizeText(decision.reviewerEmail || "").toLowerCase();
    if (!email) continue;
    const occupied = occupiedBySubmission.get(decision.submissionId) || new Set();
    occupied.add(email);
    occupiedBySubmission.set(decision.submissionId, occupied);
  }
  for (const doc of assignmentSnap.docs) {
    const data = doc.data() || {};
    const email = normalizeText(data.reviewerEmail || "").toLowerCase();
    if (!email) continue;
    for (const submissionId of data.submissionIds || []) {
      if (!submissionIds.has(submissionId)) continue;
      const occupied = occupiedBySubmission.get(submissionId) || new Set();
      occupied.add(email);
      occupiedBySubmission.set(submissionId, occupied);
    }
  }
  const eligible = submissions.filter((row) => {
    const occupied = occupiedBySubmission.get(row.id) || new Set();
    return !occupied.has(reviewerEmail) && occupied.size < requiredReviewCount;
  }).sort((a, b) => {
    const aCount = occupiedBySubmission.get(a.id)?.size || 0;
    const bCount = occupiedBySubmission.get(b.id)?.size || 0;
    if (aCount !== bCount) return aCount - bCount;
    return (normalizeTimestamp(a.createdAt)?.getTime() || 0) - (normalizeTimestamp(b.createdAt)?.getTime() || 0);
  });
  const selectedIds = eligible.slice(0, batchSize).map((row) => row.id);
  if (selectedIds.length) {
    const assignmentId = createHash("sha256").update(programId + "|" + reviewerEmail).digest("hex").slice(0, 40);
    await db.collection(COLLECTIONS.contestReviewAssignments).doc(assignmentId).set({
      programId,
      reviewerEmail,
      submissionIds: FieldValue.arrayUnion(...selectedIds),
      updatedBy: ctx.decoded.uid,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  res.json({ ok: true, assigned: selectedIds.length, reviewerEmail, programId, requested: batchSize });
});

app.post(getBoth("/admin/contestAssignments/unassign"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const reviewerEmail = normalizeText(req.body?.reviewerEmail || "").toLowerCase();
  const type = normalizeKey(req.body?.type || "");
  const selectedIds = Array.isArray(req.body?.submissionIds) ? new Set(req.body.submissionIds.map(normalizeText)) : null;
  if (!programId || !/^[^@\s]+@buttonpoetry\.com$/.test(reviewerEmail) ||
      !["initial", "additional", "spotcheck", "semis"].includes(type)) {
    return res.status(400).json({ error: "invalid_unassignment" });
  }
  const assignmentId = createHash("sha256").update(programId + "|" + reviewerEmail).digest("hex").slice(0, 40);
  const assignmentRef = db.collection(COLLECTIONS.contestReviewAssignments).doc(assignmentId);
  const removedCount = await db.runTransaction(async (transaction) => {
    const program = await transaction.get(db.collection(COLLECTIONS.submissionPrograms).doc(programId));
    if (!program.exists) return 0;
    const assignment = await transaction.get(assignmentRef);
    const submissions = await transaction.get(db.collection(COLLECTIONS.contentSubmissions).where("submissionProgramId", "==", programId));
    const responses = await transaction.get(db.collection(COLLECTIONS.submissionResponses).where("submissionProgramId", "==", programId));
    const spots = await transaction.get(db.collection(COLLECTIONS.contestSpotChecks).where("programId", "==", programId));
    const required = Math.max(1, Number(program.data()?.requiredReviewCount) || 3);
    const assignedIds = new Set(assignment.data()?.submissionIds || []);
    const completedIds = new Set(responses.docs.filter((doc) => {
      const data = doc.data();
      return ["contest_review", "contest_supplemental_review"].includes(data.responseType) &&
        normalizeText(data.reviewerEmail || "").toLowerCase() === reviewerEmail;
    }).map((doc) => doc.data().submissionId));
    const selected = submissions.docs.filter((doc) => {
      const data = doc.data();
      if (data.contestSubmission !== true || completedIds.has(doc.id) || (selectedIds && !selectedIds.has(doc.id))) return false;
      const extra = (data.contestExtraReviewerEmails || []).includes(reviewerEmail);
      const spot = normalizeText(data.contestSpotCheckReviewerEmail || "").toLowerCase() === reviewerEmail;
      if (type === "semis") return extra || spot;
      if (type === "spotcheck") return spot;
      if (type === "additional") return extra && !spot;
      return assignedIds.has(doc.id) && !extra && !spot;
    }).slice(0, 100);
    if (!selected.length) return 0;
    const ids = selected.map((doc) => doc.id);
    if (assignment.exists) transaction.update(assignmentRef, {
      submissionIds: FieldValue.arrayRemove(...ids),
      updatedBy: ctx.decoded.uid, updatedAt: FieldValue.serverTimestamp(),
    });
    for (const doc of selected) {
      if (type === "initial") continue;
      const data = doc.data();
      const votes = responses.docs.map((response) => response.data()).filter((vote) =>
        vote.submissionId === doc.id && vote.responseType === "contest_review");
      const target = Math.max(required, (Number(data.contestReviewTarget) || required) - 1, votes.length);
      const complete = votes.length >= target;
      transaction.update(doc.ref, {
        contestExtraReviewerEmails: FieldValue.arrayRemove(reviewerEmail),
        contestReviewTarget: target,
        ...(normalizeText(data.contestSpotCheckReviewerEmail || "").toLowerCase() === reviewerEmail ? { contestSpotCheckBatchId: "", contestSpotCheckReviewerEmail: "" } : {}),
        judgingStatus: complete ? "reviewed" : "in_review",
        contestScore: complete ? votes.reduce((score, vote) => score + (vote.decision === "yes" ? 1 : vote.decision === "no" ? -1 : 0), 0) : null,
        contestReviewCompleteAt: complete ? FieldValue.serverTimestamp() : null,
        updatedBy: ctx.decoded.uid, updatedAt: FieldValue.serverTimestamp(),
      });
    }
    if (type === "spotcheck" || type === "semis") {
      for (const spot of spots.docs) {
        if (normalizeText(spot.data()?.reviewerEmail || "").toLowerCase() !== reviewerEmail) continue;
        const removed = (spot.data()?.sampleIds || []).filter((id) => ids.includes(id));
        if (!removed.length) continue;
        transaction.update(spot.ref, {
          sampleIds: FieldValue.arrayRemove(...removed),
          unassignedSampleIds: FieldValue.arrayUnion(...removed),
          updatedBy: ctx.decoded.uid, updatedAt: FieldValue.serverTimestamp(),
        });
      }
    }
    return selected.length;
  });
  res.json({ ok: true, removedCount, more: removedCount === 100 });
});

app.post(getBoth("/admin/contestReviewAssignments/resize"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const reviewerEmail = normalizeText(req.body?.reviewerEmail || "").toLowerCase();
  const keepCount = Number(req.body?.keepCount);
  const expectedHash = normalizeText(req.body?.expectedHash || "");
  if (!programId || !/^[^@\s]+@buttonpoetry\.com$/.test(reviewerEmail) || !Number.isInteger(keepCount) || keepCount < 0) {
    return res.status(400).json({ error: "invalid_assignment_resize" });
  }
  const assignmentId = createHash("sha256").update(programId + "|" + reviewerEmail).digest("hex").slice(0, 40);
  const ref = db.collection(COLLECTIONS.contestReviewAssignments).doc(assignmentId);
  const [assignmentSnap, programSnap, submissionSnap, decisionSnap] = await Promise.all([
    ref.get(),
    db.collection(COLLECTIONS.submissionPrograms).doc(programId).get(),
    db.collection(COLLECTIONS.contentSubmissions).where("contestSubmission", "==", true).get(),
    db.collection(COLLECTIONS.submissionResponses).where("responseType", "==", "contest_review").get(),
  ]);
  if (!assignmentSnap.exists || !programSnap.exists || assignmentSnap.data()?.programId !== programId ||
      normalizeText(assignmentSnap.data()?.reviewerEmail || "").toLowerCase() !== reviewerEmail) {
    return res.status(404).json({ error: "reviewer_assignment_not_found" });
  }
  const ids = [...new Set(assignmentSnap.data()?.submissionIds || [])];
  if (keepCount > ids.length) return res.status(400).json({ error: "keep_count_exceeds_current_assignments" });
  const required = Math.max(1, Number(programSnap.data()?.requiredReviewCount) || 3);
  const submissions = new Map(submissionSnap.docs.map((doc) => [doc.id, mapSubmissionDoc(doc)]));
  const completed = new Set(decisionSnap.docs.filter((doc) => {
    const vote = doc.data() || {};
    return normalizeText(vote.reviewerEmail || "").toLowerCase() === reviewerEmail && ids.includes(vote.submissionId);
  }).map((doc) => doc.data().submissionId));
  const protectedIds = new Set(ids.filter((id) => {
    const row = submissions.get(id);
    return completed.has(id) || Number(row?.contestReviewTarget || 0) > required || !!row?.contestSpotCheckBatchId;
  }));
  if (keepCount < protectedIds.size) return res.status(409).json({ error: "keep_count_below_completed_or_extra_reads" });
  const keep = ids.filter((id) => protectedIds.has(id));
  for (const id of ids) {
    if (keep.length >= keepCount) break;
    if (!protectedIds.has(id)) keep.push(id);
  }
  const keepSet = new Set(keep);
  const keptIds = ids.filter((id) => keepSet.has(id));
  const hash = createHash("sha256").update(JSON.stringify([ids, [...completed].sort()])).digest("hex");
  const preview = { current: ids.length, keep: keptIds.length, remove: ids.length - keptIds.length, reviewerEmail, expectedHash: hash };
  if (!expectedHash) return res.json({ ok: true, preview });
  if (expectedHash !== hash) return res.status(409).json({ error: "assignment_resize_preview_changed" });
  try {
    await db.runTransaction(async (transaction) => {
      const current = await transaction.get(ref);
      if (!current.exists || JSON.stringify(current.data()?.submissionIds || []) !== JSON.stringify(assignmentSnap.data()?.submissionIds || [])) {
        throw new Error("assignment_resize_preview_changed");
      }
      transaction.update(ref, { submissionIds: keptIds, updatedBy: ctx.decoded.uid, updatedAt: FieldValue.serverTimestamp() });
    });
  } catch (error) {
    if (error.message === "assignment_resize_preview_changed") return res.status(409).json({ error: error.message });
    throw error;
  }
  res.json({ ok: true, ...preview });
});

app.post(getBoth("/admin/contestFourthReviewBatch"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const selectedIds = [...new Set((Array.isArray(req.body?.submissionIds) ? req.body.submissionIds : [])
    .map(normalizeText).filter(Boolean))].sort();
  const reviewerEmails = [...new Set((Array.isArray(req.body?.reviewerEmails) ? req.body.reviewerEmails : [])
    .map((email) => normalizeText(email).toLowerCase()).filter(Boolean))];
  if (!programId || !selectedIds.length || selectedIds.length > 2000) {
    return res.status(400).json({ error: "select_1_to_2000_submissions" });
  }
  if (!reviewerEmails.length || reviewerEmails.length > 20 ||
      reviewerEmails.some((email) => !/^[^@\s]+@buttonpoetry\.com$/.test(email))) {
    return res.status(400).json({ error: "provide_1_to_20_button_poetry_reviewers" });
  }
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  if (Math.max(1, Number(programSnap.data()?.requiredReviewCount) || 3) !== 3) {
    return res.status(409).json({ error: "fourth_review_requires_three_initial_reviews" });
  }

  const [submissionSnap, decisionSnap, assignmentSnap] = await Promise.all([
    db.collection(COLLECTIONS.contentSubmissions).where("contestSubmission", "==", true).get(),
    db.collection(COLLECTIONS.submissionResponses).where("responseType", "==", "contest_review").get(),
    db.collection(COLLECTIONS.contestReviewAssignments).where("programId", "==", programId).get(),
  ]);
  const submissionsById = new Map(submissionSnap.docs.map((doc) => [doc.id, doc]));
  const decisionsById = new Map();
  for (const doc of decisionSnap.docs) {
    const vote = doc.data() || {};
    const list = decisionsById.get(vote.submissionId) || [];
    list.push(vote);
    decisionsById.set(vote.submissionId, list);
  }
  const assignedById = new Map();
  for (const doc of assignmentSnap.docs) {
    const data = doc.data() || {};
    const email = normalizeText(data.reviewerEmail || "").toLowerCase();
    for (const id of data.submissionIds || []) {
      const assigned = assignedById.get(id) || new Set();
      assigned.add(email);
      assignedById.set(id, assigned);
    }
  }
  const snapshotRows = selectedIds.map((id) => {
    const row = submissionsById.get(id)?.data() || null;
    const votes = (decisionsById.get(id) || [])
      .map((vote) => [normalizeText(vote.reviewerEmail || "").toLowerCase(), normalizeKey(vote.decision || "")])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    return [id, row?.submissionProgramId || "", row?.contestArchived === true,
      Number(row?.contestReviewTarget || 0), (row?.contestExtraReviewerEmails || []).slice().sort(),
      votes, [...(assignedById.get(id) || [])].sort()];
  });
  const previewToken = createHash("sha256").update(JSON.stringify({
    programId, reviewerEmails, snapshotRows,
  })).digest("hex");
  const skipped = { archived: 0, wrongProgram: 0, alreadyHasFourth: 0, reviewerConflict: 0 };
  const plan = [];
  let nextReviewerIndex = 0;
  for (const id of selectedIds) {
    const doc = submissionsById.get(id);
    const row = doc?.data() || {};
    if (!doc || row.submissionProgramId !== programId) { skipped.wrongProgram += 1; continue; }
    if (row.contestArchived === true) { skipped.archived += 1; continue; }
    if (Number(row.contestReviewTarget || 0) > 3 ||
        (row.contestExtraReviewerEmails || []).length ||
        (decisionsById.get(id) || []).length > 3) {
      skipped.alreadyHasFourth += 1; continue;
    }
    const occupied = new Set([
      ...(decisionsById.get(id) || []).map((vote) => normalizeText(vote.reviewerEmail || "").toLowerCase()),
      ...(assignedById.get(id) || []),
    ]);
    let chosen = "";
    for (let offset = 0; offset < reviewerEmails.length; offset += 1) {
      const index = (nextReviewerIndex + offset) % reviewerEmails.length;
      if (!occupied.has(reviewerEmails[index])) {
        chosen = reviewerEmails[index];
        nextReviewerIndex = (index + 1) % reviewerEmails.length;
        break;
      }
    }
    if (!chosen) { skipped.reviewerConflict += 1; continue; }
    plan.push({ id, reviewerEmail: chosen, ref: doc.ref });
  }
  const byReviewer = Object.fromEntries(reviewerEmails.map((email) =>
    [email, plan.filter((item) => item.reviewerEmail === email).length]));
  if (req.body?.commit !== true) {
    return res.json({
      ok: true, programId, selectedCount: selectedIds.length, eligibleCount: plan.length,
      skipped, byReviewer, previewToken,
    });
  }
  if (normalizeText(req.body?.previewToken || "") !== previewToken) {
    return res.status(409).json({ error: "selection_changed_preview_again" });
  }
  if (!plan.length) return res.status(409).json({ error: "no_eligible_submissions" });

  const actionRef = db.collection(COLLECTIONS.contestReviewBulkActions).doc();
  await actionRef.set({
    action: "assign_fourth_review",
    programId,
    filterLabel: normalizeText(req.body?.filterLabel || "").slice(0, 80),
    selectedIds,
    assignments: plan.map((item) => ({ submissionId: item.id, reviewerEmail: item.reviewerEmail })),
    selectedCount: selectedIds.length,
    eligibleCount: plan.length,
    skipped,
    assignedCount: 0,
    status: "in_progress",
    createdBy: ctx.decoded.uid,
    createdAt: FieldValue.serverTimestamp(),
  });
  let assignedCount = 0;
  try {
    for (let start = 0; start < plan.length; start += 350) {
      const chunk = plan.slice(start, start + 350);
      const batch = db.batch();
      const byEmail = new Map();
      for (const item of chunk) {
        byEmail.set(item.reviewerEmail, [...(byEmail.get(item.reviewerEmail) || []), item.id]);
        batch.set(item.ref, {
          contestReviewTarget: 4,
          contestExtraReviewerEmails: FieldValue.arrayUnion(item.reviewerEmail),
          judgingStatus: "in_review",
          contestReviewCompleteAt: null,
          contestScore: null,
          updatedBy: ctx.decoded.uid,
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
      for (const [email, ids] of byEmail) {
        const assignmentId = createHash("sha256").update(programId + "|" + email).digest("hex").slice(0, 40);
        batch.set(db.collection(COLLECTIONS.contestReviewAssignments).doc(assignmentId), {
          programId,
          reviewerEmail: email,
          submissionIds: FieldValue.arrayUnion(...ids),
          updatedBy: ctx.decoded.uid,
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
      const nextAssignedCount = assignedCount + chunk.length;
      batch.set(actionRef, {
        assignedCount: nextAssignedCount,
        status: nextAssignedCount === plan.length ? "completed" : "in_progress",
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      await batch.commit();
      assignedCount = nextAssignedCount;
    }
  } catch (error) {
    await actionRef.set({ status: "partial_failure", assignedCount, error: normalizeText(error.message || "").slice(0, 200) }, { merge: true });
    return res.status(500).json({ error: "bulk_assignment_partial_failure_after_" + assignedCount, assignedCount, actionId: actionRef.id });
  }
  res.json({ ok: true, actionId: actionRef.id, selectedCount: selectedIds.length, assignedCount, skipped, byReviewer });
});

app.post(getBoth("/admin/contestSpotChecks"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  const reviewerEmail = normalizeText(req.body?.reviewerEmail || "").toLowerCase();
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  if (!/^[^@\s]+@buttonpoetry\.com$/.test(reviewerEmail)) return res.status(400).json({ error: "invalid_reviewer_email" });
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });

  const [submissionSnap, decisionSnap, assignmentSnap] = await Promise.all([
    db.collection(COLLECTIONS.contentSubmissions).where("contestSubmission", "==", true).get(),
    db.collection(COLLECTIONS.submissionResponses).where("responseType", "==", "contest_review").get(),
    db.collection(COLLECTIONS.contestReviewAssignments).where("reviewerEmail", "==", reviewerEmail).get(),
  ]);
  const assignedIds = new Set(assignmentSnap.docs.flatMap((doc) => doc.data()?.submissionIds || []));
  const decisionsBySubmission = new Map();
  for (const doc of decisionSnap.docs) {
    const vote = doc.data() || {};
    const list = decisionsBySubmission.get(vote.submissionId) || [];
    list.push(vote);
    decisionsBySubmission.set(vote.submissionId, list);
  }
  const eligible = submissionSnap.docs.filter((doc) => {
    const row = doc.data() || {};
    const votes = decisionsBySubmission.get(doc.id) || [];
    return row.submissionProgramId === programId &&
      row.contestArchived !== true &&
      !row.contestSpotCheckBatchId &&
      Number(row.contestReviewTarget || 0) <= 3 &&
      !(row.contestExtraReviewerEmails || []).length &&
      votes.length === 3 &&
      votes.every((vote) => normalizeKey(vote.decision) === "no") &&
      !votes.some((vote) => normalizeText(vote.reviewerEmail || "").toLowerCase() === reviewerEmail) &&
      !assignedIds.has(doc.id);
  });
  if (!eligible.length) return res.status(409).json({ error: "no_eligible_three_no_entries" });
  const samplePercent = Number(req.body?.samplePercent) === 20 ? 0.2 : 0.1;
  const sampleCount = Math.min(eligible.length, Math.max(30, Math.ceil(eligible.length * samplePercent)));
  if (sampleCount > 450) return res.status(409).json({ error: "spot_check_batch_too_large" });
  for (let i = eligible.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [eligible[i], eligible[j]] = [eligible[j], eligible[i]];
  }
  const selected = eligible.slice(0, sampleCount);
  const sampleIds = selected.map((doc) => doc.id);
  const spotCheckRef = db.collection(COLLECTIONS.contestSpotChecks).doc();
  const assignmentId = createHash("sha256").update(programId + "|" + reviewerEmail).digest("hex").slice(0, 40);
  const assignmentRef = db.collection(COLLECTIONS.contestReviewAssignments).doc(assignmentId);
  const batch = db.batch();
  batch.set(spotCheckRef, {
    programId,
    reviewerEmail,
    eligibleCount: eligible.length,
    sampleIds,
    samplePercent: sampleCount / eligible.length,
    status: "assigned",
    createdBy: ctx.decoded.uid,
    createdAt: FieldValue.serverTimestamp(),
  });
  batch.set(assignmentRef, {
    programId,
    reviewerEmail,
    submissionIds: FieldValue.arrayUnion(...sampleIds),
    updatedBy: ctx.decoded.uid,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  for (const doc of selected) {
    batch.set(doc.ref, {
      contestReviewTarget: 4,
      contestExtraReviewerEmails: FieldValue.arrayUnion(reviewerEmail),
      contestSpotCheckBatchId: spotCheckRef.id,
      contestSpotCheckReviewerEmail: reviewerEmail,
      judgingStatus: "in_review",
      contestReviewCompleteAt: null,
      contestScore: null,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  await batch.commit();
  res.json({
    ok: true, spotCheckId: spotCheckRef.id, programId, reviewerEmail,
    eligibleCount: eligible.length, sampleCount,
  });
});

app.post(getBoth("/admin/contestOutcomes/finalizeRemaining"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const programId = normalizeText(req.body?.programId || "");
  if (!programId) return res.status(400).json({ error: "missing_program_id" });
  const programRef = db.collection(COLLECTIONS.submissionPrograms).doc(programId);
  const programSnap = await programRef.get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  const [submissionSnap, finalistSnap] = await Promise.all([
    db.collection(COLLECTIONS.contentSubmissions).where("contestSubmission", "==", true).get(),
    db.collection(COLLECTIONS.contestFinalistReads).where("programId", "==", programId).get(),
  ]);
  const entries = submissionSnap.docs.filter((doc) =>
    normalizeText(doc.data()?.submissionProgramId || "") === programId)
    .sort((a, b) => a.id.localeCompare(b.id));
  const statusOf = (doc) => normalizeKey(doc.data()?.contestOutcomeStatus || "undecided");
  const undecided = entries.filter((doc) => statusOf(doc) === "undecided");
  const winnerIds = entries.filter((doc) => statusOf(doc) === "winner").map((doc) => doc.id);
  const circleCount = entries.filter((doc) => statusOf(doc) === "circle").length;
  const recordedWinnerId = normalizeText(programSnap.data()?.contestWinnerSubmissionId || "");
  const unfinishedFinalistReads = finalistSnap.docs.filter((doc) =>
    !normalizeKey(doc.data()?.decision || "")).length;
  const championSubmissionIds = new Set(finalistSnap.docs
    .filter((doc) => normalizeKey(doc.data()?.decision || "") === "champion")
    .map((doc) => normalizeText(doc.data()?.submissionId || "")));
  const undecidedWithChampionVotes = undecided.filter((doc) => championSubmissionIds.has(doc.id)).length;
  const archivedUndecided = undecided.filter((doc) => doc.data()?.contestArchived === true).length;
  const previewToken = createHash("sha256").update(JSON.stringify({
    programId, recordedWinnerId,
    outcomes: entries.map((doc) => [doc.id, statusOf(doc)]),
    finalistReads: finalistSnap.docs.map((doc) =>
      [doc.id, normalizeKey(doc.data()?.decision || "")]).sort((a, b) => a[0].localeCompare(b[0])),
  })).digest("hex");
  const result = {
    ok: true, programId, totalSubmissions: entries.length,
    toMarkNotSelected: undecided.length,
    undecidedWithChampionVotes, archivedUndecided,
    alreadyRejected: entries.filter((doc) => statusOf(doc) === "rejected").length,
    winnerCount: winnerIds.length, circleCount, unfinishedFinalistReads,
    readyToApply: winnerIds.length === 1 && recordedWinnerId === winnerIds[0] &&
      circleCount >= 1 && unfinishedFinalistReads === 0,
    previewToken, emailSent: false,
  };
  if (req.body?.commit !== true) return res.json(result);
  if (normalizeText(req.body?.previewToken || "") !== previewToken) {
    return res.status(409).json({ error: "outcome_selection_changed_preview_again", ...result });
  }
  if (!result.readyToApply) return res.status(409).json({ error: "contest_outcomes_not_ready", ...result });
  if (!undecided.length) return res.json({ ...result, updatedCount: 0 });
  let updatedCount = 0;
  const changedAt = new Date().toISOString();
  try {
    for (let start = 0; start < undecided.length; start += 300) {
      const chunk = undecided.slice(start, start + 300);
      await db.runTransaction(async (transaction) => {
        const [freshProgram, ...freshEntries] = await Promise.all([
          transaction.get(programRef),
          ...chunk.map((doc) => transaction.get(doc.ref)),
        ]);
        if (!freshProgram.exists ||
            normalizeText(freshProgram.data()?.contestWinnerSubmissionId || "") !== recordedWinnerId ||
            freshEntries.some((snap) => !snap.exists ||
              normalizeKey(snap.data()?.contestOutcomeStatus || "undecided") !== "undecided" ||
              normalizeText(snap.data()?.submissionProgramId || "") !== programId)) {
          throw new Error("outcome_selection_changed_preview_again");
        }
        for (const snap of freshEntries) {
          transaction.set(snap.ref, {
            contestOutcomeStatus: "rejected",
            contestOutcomeUpdatedAt: FieldValue.serverTimestamp(),
            contestOutcomeUpdatedBy: ctx.decoded.uid,
            contestOutcomeHistory: FieldValue.arrayUnion({
              from: "undecided", to: "rejected", by: ctx.decoded.uid, at: changedAt,
            }),
            updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true });
        }
      });
      updatedCount += chunk.length;
    }
  } catch (error) {
    return res.status(409).json({
      error: "bulk_outcome_not_confirmed", updatedCount, emailSent: false,
    });
  }
  res.json({ ...result, updatedCount, emailSent: false });
});

app.post(getBoth("/admin/contentSubmissions/:submissionId/shortlist"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const submissionId = normalizeText(req.params.submissionId);
  const shortlisted = req.body?.shortlisted;
  if (typeof shortlisted !== "boolean") return res.status(400).json({ error: "invalid_shortlist_state" });
  const ref = db.collection(COLLECTIONS.contentSubmissions).doc(submissionId);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: "submission_not_found" });
  const row = snap.data() || {};
  if (row.contestSubmission !== true) return res.status(409).json({ error: "not_a_contest_submission" });
  if (row.contestArchived === true && shortlisted) return res.status(409).json({ error: "contest_submission_archived" });
  if ((row.contestShortlisted === true) !== shortlisted) {
    await ref.set({
      contestShortlisted: shortlisted,
      contestShortlistUpdatedAt: FieldValue.serverTimestamp(),
      contestShortlistUpdatedBy: ctx.decoded.uid,
      contestShortlistHistory: FieldValue.arrayUnion({
        shortlisted, by: ctx.decoded.uid, at: new Date().toISOString(),
      }),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  res.json({ ok: true, submissionId, shortlisted, emailSent: false });
});

app.post(getBoth("/admin/contentSubmissions/:submissionId/outcome"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const submissionId = normalizeText(req.params.submissionId);
  const outcome = normalizeKey(req.body?.outcome || "");
  if (!["undecided", "circle", "winner", "rejected"].includes(outcome)) {
    return res.status(400).json({ error: "invalid_contest_outcome" });
  }
  const submissionRef = db.collection(COLLECTIONS.contentSubmissions).doc(submissionId);
  const initialSnap = await submissionRef.get();
  if (!initialSnap.exists) return res.status(404).json({ error: "submission_not_found" });
  const initial = initialSnap.data() || {};
  if (initial.contestSubmission !== true) return res.status(409).json({ error: "not_a_contest_submission" });
  const programId = normalizeText(initial.submissionProgramId || "");
  if (!programId) return res.status(409).json({ error: "missing_submission_program" });
  const programRef = db.collection(COLLECTIONS.submissionPrograms).doc(programId);
  try {
    await db.runTransaction(async (transaction) => {
      const [submissionSnap, programSnap] = await Promise.all([
        transaction.get(submissionRef), transaction.get(programRef),
      ]);
      if (!submissionSnap.exists || !programSnap.exists) throw new Error("contest_record_missing");
      const submission = submissionSnap.data() || {};
      if (submission.contestSubmission !== true || normalizeText(submission.submissionProgramId || "") !== programId) {
        throw new Error("contest_program_changed");
      }
      if (submission.contestArchived === true && ["circle", "winner"].includes(outcome)) {
        throw new Error("contest_submission_archived");
      }
      const prior = normalizeKey(submission.contestOutcomeStatus || "undecided");
      const currentWinnerId = normalizeText(programSnap.data()?.contestWinnerSubmissionId || "");
      if (outcome === "winner" && !["circle", "winner"].includes(prior)) {
        throw new Error("winner_requires_circle");
      }
      if (outcome === "winner" && currentWinnerId && currentWinnerId !== submissionId) {
        throw new Error("winner_already_selected");
      }
      if (prior === outcome) return;
      if (outcome === "winner") {
        transaction.set(programRef, { contestWinnerSubmissionId: submissionId }, { merge: true });
      } else if (prior === "winner" && currentWinnerId === submissionId) {
        transaction.set(programRef, { contestWinnerSubmissionId: null }, { merge: true });
      }
      transaction.set(submissionRef, {
        contestOutcomeStatus: outcome,
        contestOutcomeUpdatedAt: FieldValue.serverTimestamp(),
        contestOutcomeUpdatedBy: ctx.decoded.uid,
        contestOutcomeHistory: FieldValue.arrayUnion({
          from: prior, to: outcome, by: ctx.decoded.uid, at: new Date().toISOString(),
        }),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    });
  } catch (error) {
    if (["contest_record_missing", "contest_program_changed", "contest_submission_archived",
      "winner_requires_circle", "winner_already_selected"].includes(error.message)) {
      return res.status(409).json({ error: error.message });
    }
    throw error;
  }
  res.json({ ok: true, submissionId, programId, outcome, emailSent: false });
});

app.post(getBoth("/admin/contentSubmissions/:submissionId/archive"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const submissionId = normalizeText(req.params.submissionId);
  if (typeof req.body?.archived !== "boolean") return res.status(400).json({ error: "invalid_archive_state" });
  const ref = db.collection(COLLECTIONS.contentSubmissions).doc(submissionId);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: "submission_not_found" });
  if (snap.data()?.contestSubmission !== true) return res.status(409).json({ error: "not_a_contest_submission" });
  const current = snap.data() || {};
  const priorStatus = current.contestArchived === true
    ? (current.contestPreArchiveJudgingStatus || "unassigned")
    : (current.judgingStatus || "unassigned");
  await ref.set({
    contestArchived: req.body.archived,
    contestArchivedAt: req.body.archived ? FieldValue.serverTimestamp() : null,
    contestArchivedBy: req.body.archived ? ctx.decoded.uid : null,
    contestPreArchiveJudgingStatus: req.body.archived ? priorStatus : null,
    judgingStatus: req.body.archived ? "archived" : priorStatus,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  res.json({ ok: true, submissionId, archived: req.body.archived });
});

app.post(getBoth("/admin/contentSubmissions/:submissionId/additionalReviewer"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;
  const submissionId = normalizeText(req.params.submissionId);
  const reviewerEmail = normalizeText(req.body?.reviewerEmail || "").toLowerCase();
  if (!/^[^@\s]+@buttonpoetry\.com$/.test(reviewerEmail)) return res.status(400).json({ error: "invalid_reviewer_email" });
  const submissionRef = db.collection(COLLECTIONS.contentSubmissions).doc(submissionId);
  const submissionSnap = await submissionRef.get();
  if (!submissionSnap.exists) return res.status(404).json({ error: "submission_not_found" });
  const submission = submissionSnap.data() || {};
  if (submission.contestSubmission !== true) return res.status(409).json({ error: "not_a_contest_submission" });
  if (submission.contestArchived === true) return res.status(409).json({ error: "contest_submission_archived" });
  const programId = normalizeText(submission.submissionProgramId || "");
  const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get();
  if (!programSnap.exists) return res.status(404).json({ error: "submission_program_not_found" });
  const requiredReviewCount = Math.max(1, Number(programSnap.data()?.requiredReviewCount) || 3);
  const decisionSnap = await db.collection(COLLECTIONS.submissionResponses).where("submissionId", "==", submissionId).limit(50).get();
  const decisions = decisionSnap.docs.map((doc) => doc.data() || {}).filter((row) => normalizeKey(row.responseType) === "contest_review");
  if (decisions.length < requiredReviewCount) return res.status(409).json({ error: "initial_reviews_not_complete" });
  if (decisions.some((row) => normalizeText(row.reviewerEmail || "").toLowerCase() === reviewerEmail)) {
    return res.status(409).json({ error: "reviewer_already_reviewed" });
  }
  const assignmentId = createHash("sha256").update(programId + "|" + reviewerEmail).digest("hex").slice(0, 40);
  const assignmentRef = db.collection(COLLECTIONS.contestReviewAssignments).doc(assignmentId);
  let reviewTarget;
  try {
    await db.runTransaction(async (transaction) => {
      const currentSubmission = await transaction.get(submissionRef);
      const currentAssignment = await transaction.get(assignmentRef);
      const current = currentSubmission.data() || {};
      if (current.contestArchived === true) throw new Error("contest_submission_archived");
      const extraEmails = (current.contestExtraReviewerEmails || []).map((email) => normalizeText(email).toLowerCase());
      if (extraEmails.includes(reviewerEmail) || (currentAssignment.data()?.submissionIds || []).includes(submissionId)) {
        throw new Error("reviewer_already_assigned");
      }
      reviewTarget = Math.max(requiredReviewCount, Number(current.contestReviewTarget) || 0, decisions.length) + 1;
      if (reviewTarget > 20) throw new Error("review_limit_reached");
      transaction.set(assignmentRef, {
        programId,
        reviewerEmail,
        submissionIds: FieldValue.arrayUnion(submissionId),
        updatedBy: ctx.decoded.uid,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(submissionRef, {
        contestReviewTarget: reviewTarget,
        contestExtraReviewerEmails: FieldValue.arrayUnion(reviewerEmail),
        judgingStatus: "in_review",
        contestReviewCompleteAt: null,
        contestScore: null,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    });
  } catch (error) {
    if (["contest_submission_archived", "reviewer_already_assigned", "review_limit_reached"].includes(error.message)) {
      return res.status(409).json({ error: error.message });
    }
    throw error;
  }
  res.json({ ok: true, submissionId, reviewerEmail, reviewTarget });
});

app.post(getBoth("/admin/contentSubmissions/:submissionId/contestDecision"), async (req, res) => {
  const ctx = await requireRole(req, res, ["team", "admin", "contest_admin"]);
  if (!ctx) return;

  const submissionId = normalizeText(req.params.submissionId);
  const decision = normalizeKey(req.body?.decision);
  const note = normalizeText(req.body?.note || "").slice(0, 1000);
  const observedReviewCount = Number(req.body?.observedReviewCount);
  if (!submissionId) return res.status(400).json({ error: "missing_submission_id" });
  if (!["yes", "maybe", "no"].includes(decision)) return res.status(400).json({ error: "invalid_contest_decision" });

  const submissionRef = db.collection(COLLECTIONS.contentSubmissions).doc(submissionId);
  const submissionSnap = await submissionRef.get();
  if (!submissionSnap.exists) return res.status(404).json({ error: "submission_not_found" });
  if (submissionSnap.data()?.contestSubmission !== true) {
    return res.status(409).json({ error: "not_a_contest_submission" });
  }

  const submissionData = submissionSnap.data() || {};
  if (submissionData.contestArchived === true) return res.status(409).json({ error: "contest_submission_archived" });
  const programId = normalizeText(submissionData.submissionProgramId || "");
  const programSnap = programId
    ? await db.collection(COLLECTIONS.submissionPrograms).doc(programId).get()
    : null;
  const requiredReviewCount = Math.max(1, Number(programSnap?.data()?.requiredReviewCount) || 3);
  const reviewTarget = Math.max(requiredReviewCount, Number(submissionData.contestReviewTarget) || 0);
  const existingDecisionSnap = await db.collection(COLLECTIONS.submissionResponses)
    .where("submissionId", "==", submissionId)
    .limit(50)
    .get();
  const responseRows = existingDecisionSnap.docs.map((doc) => ({ id: doc.id, ...(doc.data() || {}) }));
  const existingDecisions = responseRows.filter((row) => normalizeKey(row.responseType) === "contest_review");
  const existingSupplemental = responseRows.find((row) =>
    normalizeKey(row.responseType) === "contest_supplemental_review" && row.reviewerUid === ctx.decoded.uid);
  const reviewerAlreadyParticipated = existingDecisions.some((row) => row.reviewerUid === ctx.decoded.uid);
  const reviewerEmail = normalizeText(ctx.decoded.email || "").toLowerCase();
  const extraEmails = (submissionData.contestExtraReviewerEmails || []).map((email) => normalizeText(email).toLowerCase());
  const supplemental = !reviewerAlreadyParticipated && !extraEmails.includes(reviewerEmail) &&
    (existingSupplemental || (
      Number.isInteger(observedReviewCount) && observedReviewCount >= 0 &&
      observedReviewCount < requiredReviewCount && existingDecisions.length === requiredReviewCount
    ));
  if (supplemental) {
    await db.collection(COLLECTIONS.submissionResponses)
      .doc(`${submissionId}__contest_supplemental__${ctx.decoded.uid}`).set({
        responseType: "contest_supplemental_review",
        submissionId,
        submissionProgramId: programId,
        decision,
        note,
        reviewerUid: ctx.decoded.uid,
        reviewerEmail: ctx.decoded.email || "",
        observedReviewCount: Number.isInteger(observedReviewCount) ? observedReviewCount : Number(existingSupplemental?.observedReviewCount) || 0,
        preliminaryReviewCountAtSubmit: existingDecisions.length,
        reviewedAt: existingSupplemental?.reviewedAt || FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    return res.json({ ok: true, submissionId, decision, supplemental: true });
  }
  if (!reviewerAlreadyParticipated && extraEmails.includes(reviewerEmail) && existingDecisions.length < requiredReviewCount) {
    return res.status(409).json({ error: "fourth_review_waiting_for_initial_reviews" });
  }
  if (!reviewerAlreadyParticipated && existingDecisions.length >= requiredReviewCount && !extraEmails.includes(reviewerEmail)) {
    return res.status(403).json({ error: "additional_review_not_assigned" });
  }
  if (!reviewerAlreadyParticipated && existingDecisions.length >= reviewTarget) {
    return res.status(409).json({ error: "contest_review_complete" });
  }

  const responseId = `${submissionId}__contest__${ctx.decoded.uid}`;
  await db.collection(COLLECTIONS.submissionResponses).doc(responseId).set({
    responseType: "contest_review",
    submissionId,
    submissionProgramId: programId,
    decision,
    note,
    reviewerUid: ctx.decoded.uid,
    reviewerEmail: ctx.decoded.email || "",
    reviewedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  const decisionsByReviewer = new Map(existingDecisions.map((row) => [row.reviewerUid, row]));
  decisionsByReviewer.set(ctx.decoded.uid, { reviewerUid: ctx.decoded.uid, decision });
  const finalDecisions = Array.from(decisionsByReviewer.values());
  const score = finalDecisions.reduce((total, row) => {
    const value = normalizeKey(row.decision);
    return total + (value === "yes" ? 1 : value === "no" ? -1 : 0);
  }, 0);
  const reviewComplete = finalDecisions.length >= reviewTarget;
  await submissionRef.set({
    judgingStatus: reviewComplete ? "reviewed" : "in_review",
    contestReviewCount: finalDecisions.length,
    contestScore: score,
    contestReviewCompleteAt: reviewComplete ? FieldValue.serverTimestamp() : null,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  res.json({
    ok: true,
    submissionId,
    decision,
    contestReviewCount: finalDecisions.length,
    requiredReviewCount: reviewTarget,
    contestScore: reviewComplete ? score : null,
    reviewComplete,
  });
});

app.post(getBoth("/admin/contentSubmissions/:submissionId/review"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin", "contest_admin"]);
  if (!ctx) return;

  const submissionId = normalizeText(req.params.submissionId);
  const decision = normalizeKey(req.body?.decision);
  const note = normalizeText(req.body?.note || "");
  if (!submissionId) return res.status(400).json({ error: "missing_submission_id" });
  if (!["approved", "rejected"].includes(decision)) return res.status(400).json({ error: "invalid_decision" });

  const ref = db.collection(COLLECTIONS.contentSubmissions).doc(submissionId);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: "submission_not_found" });
  const existing = mapSubmissionDoc(snap);

  await ref.set({
    status: decision,
    reviewNote: note,
    reviewedAt: FieldValue.serverTimestamp(),
    reviewedBy: ctx.decoded.uid,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  const saved = await ref.get();
  res.json({ ok: true, submission: mapSubmissionDoc(saved) });
});

function resolveImportAssistantRows(rows = [], defaults = {}, imageType = "QI") {
  return rows.slice(0, 100).map((row, index) => {
    const fileName = normalizeText(row?.fileName || row?.sourceFileName || "");
    const author = canonicalizeAuthorName(row?.author || defaults?.author || "");
    const book = normalizeText(row?.book || defaults?.book || "");
    const title = normalizeText(row?.title || "");
    const driveLink = normalizeText(row?.driveLink || defaults?.driveFolderLink || "");
    const catalog = resolveCanonicalCatalogMetadata({
      author,
      book,
      bookShortener: row?.bookShortener || defaults?.bookShortener || "",
      fileName,
    });
    const matched = catalog.match;
    const bookShortener = sanitizeDocIdSegment(row?.bookShortener || defaults?.bookShortener || catalog.bookShortener || inferBookShortenerFromFilename(fileName));
    const resolvedTitle = title || fileName.replace(/\.[a-z0-9]+$/i, "").trim();
    const resolvedRow = {
      index,
      fileName,
      driveLink,
      imageType,
      matched: !!matched,
      author: author || catalog.author || "",
      book: catalog.book || book || "",
      bookLink: normalizeText(row?.bookLink || defaults?.bookLink || catalog.bookLink || ""),
      releaseCatalog: normalizeText(row?.releaseCatalog || defaults?.releaseCatalog || catalog.releaseCatalog || ""),
      bookShortener,
      catalogMatchReason: catalog.matchReason || "",
      catalogChangedFields: catalog.changedFields || [],
      title: resolvedTitle,
      lineNote: normalizeText(row?.lineNote || ""),
      pageScope: normalizeText(row?.pageScope || ""),
      pageNumber: normalizeText(row?.pageNumber || ""),
      suggestedDocId: bookShortener && resolvedTitle ? `${bookShortener}-${imageType}-${slugify(resolvedTitle)}`.toUpperCase() : "",
      folderLink: normalizeText(defaults?.driveFolderLink || ""),
    };
    const miscParts = [
      resolvedRow.fileName ? `Import Assistant source file: ${resolvedRow.fileName}` : "",
      resolvedRow.folderLink ? `Import Assistant folder: ${resolvedRow.folderLink}` : "",
      resolvedRow.pageScope ? `pageScope=${resolvedRow.pageScope}` : "",
      resolvedRow.lineNote ? `lineNote=${resolvedRow.lineNote}` : "",
    ].filter(Boolean);
    resolvedRow.contentItem = {
      docId: resolvedRow.suggestedDocId,
      imageId: resolvedRow.suggestedDocId,
      imageType,
      author: resolvedRow.author,
      book: resolvedRow.book,
      title: resolvedRow.title,
      imageUrl: "",
      driveLink: resolvedRow.driveLink,
      bookLink: resolvedRow.bookLink,
      releaseCatalog: resolvedRow.releaseCatalog,
      pageNumber: resolvedRow.pageNumber,
      bookShortener: resolvedRow.bookShortener,
      misc: miscParts.join(" · "),
    };
    return resolvedRow;
  });
}

function finalizeImportAssistantGraphicRow(row, remoteMedia = null) {
  const effectiveFileName = normalizeText(row?.fileName || remoteMedia?.fileName || "");
  const effectiveTitle = normalizeText(row?.title || effectiveFileName.replace(/\.[a-z0-9]+$/i, "").trim());
  const explicitDocId = normalizeText(row?.suggestedDocId || "");
  const effectiveDocId = explicitDocId || (row?.bookShortener && effectiveTitle
    ? `${row.bookShortener}-${row.imageType}-${slugify(effectiveTitle)}`.toUpperCase()
    : "");
  const miscParts = [
    effectiveFileName ? `Import Assistant source file: ${effectiveFileName}` : "",
    row?.folderLink ? `Import Assistant folder: ${row.folderLink}` : "",
    row?.pageScope ? `pageScope=${row.pageScope}` : "",
    row?.lineNote ? `lineNote=${row.lineNote}` : "",
  ].filter(Boolean);
  return {
    ...row,
    fileName: effectiveFileName,
    title: effectiveTitle,
    suggestedDocId: effectiveDocId,
    contentItem: {
      ...(row?.contentItem || {}),
      docId: effectiveDocId,
      imageId: effectiveDocId,
      title: effectiveTitle,
      driveLink: normalizeText(row?.driveLink || ""),
      pageNumber: normalizeText(row?.pageNumber || ""),
      bookShortener: normalizeText(row?.bookShortener || ""),
      misc: miscParts.join(" · "),
    },
  };
}

app.post(getBoth("/admin/importAssistant/resolve"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  const imageType = normalizeText(req.body?.imageType || "QI") || "QI";
  const resolved = resolveImportAssistantRows(rows, req.body?.defaults || {}, imageType);
  res.json({ resolved });
});

// Reads only the start of a fetched image until its size is known, then stops.
async function readRemoteImageDimensions(response, maxBytes = 1024 * 1024) {
  const reader = response?.body?.getReader?.();
  if (!reader) return null;
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(Buffer.from(value));
      total += value.length;
      const dims = imageDimensionsFromBuffer(Buffer.concat(chunks));
      if (dims?.width && dims?.height) return dims;
    }
  } catch (_err) {
    return null;
  } finally {
    try { await reader.cancel(); } catch (_err) {}
  }
  return null;
}

app.post(getBoth("/admin/importAssistant/loadIntFolder"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const folderId = driveFolderIdFromLink(req.body?.folderLink);
  const spreadsheetId = spreadsheetIdFromLink(req.body?.sheetLink);
  if (!folderId) return res.status(400).json({ error: "missing_folder_link" });
  if (!spreadsheetId) return res.status(400).json({ error: "missing_request_sheet_link" });
  try {
    const token = await getDriveReadAccessToken();
    const headers = { Authorization: `Bearer ${token}` };
    const folderRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?supportsAllDrives=true&fields=id,name`,
      { headers, signal: AbortSignal.timeout(20000) },
    );
    if (!folderRes.ok) return res.status(folderRes.status === 404 ? 404 : 502).json({ error: `drive_folder_${folderRes.status}` });
    const folder = await folderRes.json();
    const files = [];
    let pageToken = "";
    do {
      const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
      const listRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=${q}&supportsAllDrives=true&includeItemsFromAllDrives=true&pageSize=200&fields=nextPageToken,files(id,name,mimeType)${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`,
        { headers, signal: AbortSignal.timeout(20000) },
      );
      if (!listRes.ok) return res.status(502).json({ error: `drive_folder_list_${listRes.status}` });
      const page = await listRes.json();
      files.push(...(page.files || []));
      pageToken = page.nextPageToken || "";
    } while (pageToken && files.length < 1000);

    const tab = normalizeText(req.body?.tab || "") || shortenerFromIntFolderName(folder.name);
    if (!tab) return res.status(400).json({ error: "missing_sheet_tab", folderName: folder.name });
    const range = encodeURIComponent(`'${tab.replace(/'/g, "''")}'!A1:H300`);
    const sheetRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`,
      { headers, signal: AbortSignal.timeout(20000) },
    );
    if (!sheetRes.ok) return res.status(sheetRes.status === 400 ? 400 : 502).json({ error: `request_sheet_${sheetRes.status}`, tab });
    const sheet = await sheetRes.json();

    const paired = pairIntPhotosWithRequestRows({ files, values: sheet.values || [] });
    const catalog = resolveCanonicalCatalogMetadata({ bookShortener: tab, fileName: paired.rows[0]?.fileName || "" });
    const defaults = {
      author: catalog.author || "",
      book: catalog.book || "",
      bookLink: catalog.bookLink || "",
      releaseCatalog: catalog.releaseCatalog || "",
      bookShortener: sanitizeDocIdSegment(catalog.bookShortener || tab),
      driveFolderLink: `https://drive.google.com/drive/folders/${folderId}`,
    };
    const warnings = [...paired.warnings];
    if (!catalog.match) warnings.push(`Book code ${tab} did not match the catalog. Fill author, book and book link before importing.`);
    res.json({
      ok: true,
      folderName: normalizeText(folder.name),
      tab,
      defaults,
      rows: paired.rows,
      skippedFiles: paired.skippedFiles,
      warnings,
    });
  } catch (err) {
    console.error("loadIntFolder failed", err);
    res.status(Number(err.status) || 500).json({ error: err.message || "load_int_folder_failed" });
  }
});

app.post(getBoth("/admin/importAssistant/previewGraphics"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  const imageType = normalizeText(req.body?.imageType || "QI") || "QI";
  const resolved = resolveImportAssistantRows(rows, req.body?.defaults || {}, imageType);
  const results = [];
  const usedDocIds = new Set();
  for (const row of resolved) {
    let resolvedRow = finalizeImportAssistantGraphicRow(row);
    let item = resolvedRow.contentItem || {};
    let action = "create";
    let validation = { ok: false, error: "missing_drive_link" };
    if (item.driveLink) {
      try {
        const remote = await fetchRemoteMediaResponse(item.driveLink, UPLOAD_RULES.libraryGraphic, item);
        const dims = await readRemoteImageDimensions(remote.response);
        if (dims) {
          remote.width = dims.width;
          remote.height = dims.height;
        }
        resolvedRow = finalizeImportAssistantGraphicRow(resolvedRow, remote);
        item = resolvedRow.contentItem || item;
        const assigned = await assignImportAssistantGraphicDocId(resolvedRow, usedDocIds);
        resolvedRow = assigned.row;
        item = resolvedRow.contentItem || item;
        action = assigned.action || "create";
        validation = assigned.error
          ? { ok: false, error: assigned.error }
          : {
              ok: true,
              mimeType: remote.mimeType,
              fileName: remote.fileName,
              width: remote.width,
              height: remote.height,
              fourByFive: isFourByFive(remote),
              fileSize: remote.fileSize,
            };
      } catch (err) {
        validation = { ok: false, error: err.message || "validation_failed" };
      }
    }
    results.push({
      ...resolvedRow,
      action,
      validation,
    });
  }

  const createCount = results.filter((row) => row.action === "create").length;
  const updateCount = results.filter((row) => row.action === "update").length;
  const validCount = results.filter((row) => row.validation?.ok).length;
  const invalidCount = results.length - validCount;
  const suffixCount = results.filter((row) => Number(row.collisionSuffixApplied || 0) > 1).length;
  res.json({ ok: true, rows: results, createCount, updateCount, validCount, invalidCount, suffixCount });
});


app.get(getBoth("/admin/authorInvites"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const snap = await db.collection(COLLECTIONS.authorInvites).limit(250).get();
  const rawInvites = snap.docs
    .map((doc) => ({ id: doc.id, ...(doc.data() || {}) }))
    .map((invite) => {
      const expiresAt = invite.expiresAt?.toDate ? invite.expiresAt.toDate() : (invite.expiresAt || null);
      const claimedAt = invite.claimedAt?.toDate ? invite.claimedAt.toDate() : (invite.claimedAt || null);
      const status = invite.status === "claimed" ? "claimed" : ((expiresAt && expiresAt < new Date()) ? 'expired' : (invite.status || 'active'));
      return {
        id: invite.id,
        email: invite.email || '',
        authorName: invite.authorName || '',
        testOnly: invite.testOnly === true,
        deliveryStatus: invite.deliveryStatus || '',
        deliveryUpdatedAt: inviteTimeIso(invite.deliveryUpdatedAt),
        bookTitle: invite.bookTitle || '',
        previewAuthorName: invite.previewAuthorName || '',
        status,
        createdBy: invite.createdBy || '',
        createdAt: inviteTimeIso(invite.createdAt),
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
        claimedAt: claimedAt ? claimedAt.toISOString() : null,
        claimedByUserId: invite.claimedByUserId || '',
      };
    });
  const claimedUserIds = uniq(rawInvites.map((invite) => invite.claimedByUserId).filter(Boolean));
  const claimedUsers = new Map(await Promise.all(claimedUserIds.map(async (userId) => {
    const userSnap = await db.collection(COLLECTIONS.users).doc(userId).get();
    return [userId, userSnap.data() || {}];
  })));
  const profileIds = uniq(rawInvites.map((invite) => {
    const user = claimedUsers.get(invite.claimedByUserId) || {};
    return user.authorProfileId || invite.claimedByUserId || '';
  }).filter(Boolean));
  const claimedProfiles = new Map(await Promise.all(profileIds.map(async (profileId) => {
    const profileSnap = await db.collection(COLLECTIONS.authorProfiles).doc(profileId).get();
    return [profileId, profileSnap.exists ? mapProfileDoc(profileSnap.id, profileSnap.data()) : null];
  })));
  const invites = rawInvites
    .map((invite) => {
      const user = claimedUsers.get(invite.claimedByUserId) || {};
      const profileId = user.authorProfileId || invite.claimedByUserId || '';
      const profile = claimedProfiles.get(profileId) || null;
      return {
        ...invite,
        claimedByEmail: user.email || '',
        profileId,
        profileName: profile?.displayName || '',
        profileSlug: profile?.slug || '',
      };
    })
    .sort((a, b) => (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0));

  res.json({ invites });
});

app.get(getBoth("/admin/users"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const queryText = normalizeKey(req.query?.q || "");
  const exactEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(queryText) ? queryText : "";
  const exactUser = exactEmail && !req.query?.pageToken
    ? await auth.getUserByEmail(exactEmail).catch((error) => {
      if (error.code === "auth/user-not-found") return null;
      throw error;
    })
    : null;
  const searchPage = queryText && !exactUser
    ? await searchAuthUsersPage(queryText, normalizeText(req.query?.pageToken || ""))
    : null;
  const [authUsers, voteStats] = await Promise.all([
    searchPage ? Promise.resolve(searchPage.users) : exactUser ? Promise.resolve([exactUser]) : listAllAuthUsers(1000),
    searchPage && !searchPage.users.length ? Promise.resolve(new Map()) : getVoteStatsByUserId(),
  ]);
  const synced = await Promise.all(authUsers.map((authUser) => syncUserRecordFromAuthUser(authUser)));
  const anonymousRows = [];
  const namedRows = [];

  synced.forEach((row) => {
    if (!normalizeText(row.email)) anonymousRows.push(row);
    else namedRows.push(row);
  });

  const rows = namedRows
    .filter((row) => {
      if (!queryText) return true;
      const haystack = [
        row.email,
        row.displayName,
        ...(Array.isArray(row.roles) ? row.roles : []),
      ].map(normalizeKey);
      return haystack.some((value) => value.includes(queryText));
    })
    .sort((a, b) => normalizeKey(a.email || a.uid).localeCompare(normalizeKey(b.email || b.uid)))
    .map((row) => ({
      uid: row.uid,
      email: row.email || "",
      displayName: row.displayName || "",
      roles: Array.isArray(row.roles) ? row.roles : ["user"],
      status: row.status || "active",
      automaticTeamAccess: row.automaticTeamAccess !== false,
      authorProfileId: row.authorProfileId || null,
      createdAt: row.createdAt || null,
      lastLoginAt: row.lastLoginAt || null,
      voteCount: voteStats.get(normalizeKey(row.email || ""))?.count || 0,
      lastAppActivityAt: voteStats.get(normalizeKey(row.email || ""))?.lastActivityAt || null,
    }));

  if (anonymousRows.length) {
    const anonymousVoteEntries = Array.from(voteStats.entries()).filter(([key]) => key.startsWith("local-") || key.startsWith("poetrylover"));
    const anonymousVoteCount = anonymousVoteEntries.reduce((sum, [, stat]) => sum + Number(stat?.count || 0), 0);
    const anonymousLastActivityAt = anonymousVoteEntries.reduce((latest, [, stat]) => {
      const latestSeconds = latest?._seconds || 0;
      const nextSeconds = stat?.lastActivityAt?._seconds || 0;
      return nextSeconds > latestSeconds ? stat.lastActivityAt : latest;
    }, null);
    const anonymousLastLoginAt = anonymousRows.reduce((latest, row) => {
      const latestSeconds = latest?._seconds || 0;
      const nextSeconds = row.lastLoginAt?._seconds || 0;
      return nextSeconds > latestSeconds ? row.lastLoginAt : latest;
    }, null);
    const aggregateRow = {
      uid: "__anonymous__",
      email: "",
      displayName: `Anonymous users (${anonymousRows.length})`,
      roles: ["user"],
      status: "active",
      authorProfileId: null,
      createdAt: null,
      lastLoginAt: anonymousLastLoginAt,
      voteCount: anonymousVoteCount,
      lastAppActivityAt: anonymousLastActivityAt,
      isAnonymousAggregate: true,
    };
    const haystack = [
      aggregateRow.displayName,
      "anonymous",
      "local",
    ].map(normalizeKey);
    if (!queryText || haystack.some((value) => value.includes(queryText))) {
      rows.push(aggregateRow);
    }
  }

  res.json({
    users: rows,
    syncedCount: authUsers.length,
    scannedCount: searchPage?.scannedCount ?? authUsers.length,
    nextPageToken: searchPage?.nextPageToken || null,
    searchComplete: !searchPage?.nextPageToken,
  });
});

app.post(getBoth("/admin/users/:uid/roles"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;

  const uid = normalizeText(req.params.uid);
  if (!uid) return res.status(400).json({ error: "missing_uid" });

  const ref = db.collection(COLLECTIONS.users).doc(uid);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: "user_not_found" });

  const userData = snap.data() || {};
  const requestedRoles = Array.isArray(req.body?.roles) ? req.body.roles : [];
  const isButtonAccount = normalizeKey(userData.email).endsWith("@buttonpoetry.com");
  const automaticTeamAccess = isButtonAccount
    ? requestedRoles.map(normalizeText).includes("team")
    : userData.automaticTeamAccess !== false;
  const roles = sanitizeManagedRoles(requestedRoles, userData.email || "", { automaticTeamAccess });
  await ref.set(
    {
      roles,
      automaticTeamAccess,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: ctx.decoded.uid,
    },
    { merge: true }
  );

  const saved = await ref.get();
  res.json({
    ok: true,
    user: {
      uid: saved.id,
      ...(saved.data() || {}),
    },
  });
});

app.post(getBoth("/admin/users/:uid/status"), async (req, res) => {
  const ctx = await requireRole(req, res, ["admin"]);
  if (!ctx) return;
  const uid = normalizeText(req.params.uid);
  if (!uid) return res.status(400).json({ error: "missing_uid" });
  if (uid === ctx.decoded.uid) return res.status(400).json({ error: "cannot_disable_self" });

  const disabled = req.body?.disabled === true;
  const authUser = await auth.getUser(uid);
  if (ADMIN_EMAILS.has(normalizeKey(authUser.email))) {
    return res.status(400).json({ error: "cannot_disable_bootstrap_admin" });
  }
  await auth.updateUser(uid, { disabled });
  const ref = db.collection(COLLECTIONS.users).doc(uid);
  await ref.set({
    status: disabled ? "disabled" : "active",
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: ctx.decoded.uid,
  }, { merge: true });
  const saved = await ref.get();
  res.json({ ok: true, user: { uid, ...(saved.data() || {}) } });
});


/** 404 fallback */
app.use((req, res) => {
  res.status(404).json({
    error: "not_found",
    message: "Try /healthz, /imageTypes, /releaseCatalogs, /ratingsSummary, etc.",
  });
});

export const weaverrepairnotify = onDocumentCreated({
  document: "contentRepairRequests/{requestId}",
  database: "poetrypleasedatabase",
  region: "us-central1",
  memory: "256MiB",
  timeoutSeconds: 60,
  retry: true,
  secrets: [POETRY_PLEASE_API_KEY_SECRET],
}, async (event) => {
  if (!event.data) return;
  const ref = event.data.ref;
  const current = await ref.get();
  if (!current.exists || current.data()?.weaverNotificationStatus === "delivered") return;
  if (normalizeKey(current.data()?.action) !== "recreate") return;
  try {
    const receipt = await notifyWeaverRepair(event.params.requestId, POETRY_PLEASE_API_KEY_SECRET.value());
    await ref.set({
      weaverNotificationStatus: "delivered",
      weaverNotificationReceipt: receipt,
      weaverNotifiedAt: FieldValue.serverTimestamp(),
      weaverNotificationError: FieldValue.delete(),
    }, { merge: true });
  } catch (err) {
    await ref.set({
      weaverNotificationStatus: "retry_pending",
      weaverNotificationError: err.name === "TimeoutError" ? "weaver_repair_notification_timeout" : err.message,
      weaverNotificationAttemptedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    throw err;
  }
});

// Gives a new or replaced single graphic a light display preview, so the
// viewers do not download a multi-megabyte original to show one card.
// It reacts only when a graphic is created, its image changes, or the backfill
// asks for it (displayPreviewRequestedAt); other edits do nothing here. It never
// changes the original, and any failure leaves the graphic showing its original
// as before. The feed picks the preview up the next time the content cache is
// rebuilt.
const certifyWeaverCaption = createCaptionWorker({ db, bucket:storage.bucket(), validate:buildWeaverVideoReadiness });
const captionTriggerOptions = { database:'poetrypleasedatabase', region:'us-central1',
  memory:'512MiB', timeoutSeconds:60, maxInstances:2, concurrency:1, retry:true };

export const weavercaptionfromexcerpt = onDocumentWritten({ ...captionTriggerOptions,
  document:'excerpts/{docId}' }, async event => {
  // Both old and new parent may matter, but never change either excerpt.
  const parents = new Set([event.data?.before, event.data?.after].filter(s => s?.exists)
    .map(s => s.data()).filter(e => e.sourceSystem === 'weaver').map(e => e.sourceContentId));
  for (const id of parents) if (/^WEAVER-VV-[A-F0-9]{24}$/.test(id || '')) await certifyWeaverCaption(id);
});
export const weavercaptionfromvideo = onDocumentWritten({ ...captionTriggerOptions,
  document:'videos/{docId}' }, async event => {
  const after = event.data?.after, before = event.data?.before;
  if (after?.exists && videoNeedsCaptionCheck(before?.exists ? before.data() : null,after.data()))
    await certifyWeaverCaption(after.id);
});
export const weavercaptionfromasset = onDocumentWritten({ ...captionTriggerOptions,
  document:'contentAssets/{docId}' }, async event => {
  const after = event.data?.after;
  if (after?.exists && after.data().assetType === 'library_video') await certifyWeaverCaption(after.data().contentDocId);
});
export const weavercaptionfromproof = onDocumentWritten({ ...captionTriggerOptions,
  document:'weaverCaptionOutputEvidence/{docId}' }, async event => {
  const after = event.data?.after;
  if (after?.exists && after.data().canonicalVideoId === after.id) await certifyWeaverCaption(after.id);
});

// Weaver videos go live once their hosted copy and caption certificate both pass
// (Sam, 2026-12-08). See weaver-video-release.js. Videos hidden on purpose stay hidden.
export const weavervideoautorelease = onDocumentWritten({
  document: "videos/{docId}",
  database: "poetrypleasedatabase",
  region: "us-central1",
  memory: "512MiB",
  timeoutSeconds: 60,
  maxInstances: 2,
  concurrency: 1,
  retry: true,
}, async (event) => {
  const after = event.data?.after;
  if (!after?.exists) return;
  const before = event.data.before?.exists ? (event.data.before.data() || {}) : null;
  if (!worthChecking(before, after.data() || {})) return;
  const docId = after.id;
  try {
    const released = await db.runTransaction(async (tx) => {
      const fresh = await tx.get(after.ref);
      if (!fresh.exists) return false;
      // Read the current caption and media in this same transaction, so a concurrent
      // correction or replacement cannot release against an earlier receipt.
      const readiness = await readWeaverVideoReadiness(fresh, tx);
      if (!releaseDecision(fresh.data() || {}, readiness).release) return false;
      const patch = { ...releaseFields(new Date().toISOString()), updatedAt: FieldValue.serverTimestamp() };
      const auditRef = db.collection('weaverCaptionCertificationAudit').doc();
      tx.create(auditRef,{ action:'review_only_cleared', canonicalVideoId:docId,
        at:new Date().toISOString(), before:{ reviewOnly:true }, after:{ reviewOnly:false },
        certificate:fresh.data().weaverReadinessBinding, caption:readiness.caption.canonicalExcerptId,
        undo:'Sam approval required. Restore only this release flag against its recorded certificate and after state; never undo source work.' });
      tx.update(after.ref, patch);
      return true;
    });
    if (!released) return;
    console.info(JSON.stringify({ event: "weaver_video_auto_released", docId }));
    await invalidateContentCache(`weaver_video_auto_release:${docId}`);
  } catch (err) {
    console.warn(JSON.stringify({ event: "weaver_video_auto_release_failed", docId, error: String(err?.message || err).slice(0, 300) }));
    throw err;
  }
});

export const graphicdisplaypreview = onDocumentWritten({
  document: "graphics/{docId}",
  database: "poetrypleasedatabase",
  region: "us-central1",
  memory: "1GiB",
  timeoutSeconds: 120,
  maxInstances: 2,
  concurrency: 1,
  retry: false,
}, async (event) => {
  const after = event.data?.after;
  if (!after?.exists) return;
  const data = after.data() || {};
  const imageUrl = graphicImageUrl(data);
  const before = event.data.before;
  const previous = before?.exists ? (before.data() || {}) : null;
  const requested = !!data.displayPreviewRequestedAt
    && String(data.displayPreviewRequestedAt) !== String(previous?.displayPreviewRequestedAt || "");
  if (previous && graphicImageUrl(previous) === imageUrl && !requested) return;
  if (!needsDisplayPreview(data)) return;
  // Use the event's own document reference: event.params.docId does not come
  // back intact for ids with characters such as curly quotes or "%", so a
  // reference rebuilt from it pointed at a document that does not exist and
  // those graphics were silently skipped.
  const docRef = after.ref;
  const docId = after.id;
  try {
    const result = await ensureDisplayPreview({
      docRef,
      expectedImageUrl: imageUrl,
      saveImage: saveImageUpload,
      runTransaction: (fn) => db.runTransaction(fn),
    });
    console.log(JSON.stringify({ event: "display_preview", docId, ...result }));
    // An upload or replaced image refreshed the feed before this preview
    // existed, so the feed would keep serving the full-size original until
    // its next rebuild. Backfill requests refresh the feed once, by hand.
    if (shouldRefreshFeedAfterPreview(result, { requested })) {
      await invalidateContentCache(`display_preview_ready:${docId}`).catch((err) => {
        console.warn(JSON.stringify({ event: "display_preview_feed_refresh_failed", docId, error: String(err?.message || err).slice(0, 300) }));
      });
    }
  } catch (err) {
    const message = String(err?.message || err).slice(0, 300);
    console.warn(JSON.stringify({ event: "display_preview_failed", docId, error: message }));
    // Recorded so the backfill status can report it. This write does not
    // start another attempt: neither the image nor the request changes.
    await docRef
      .update({ displayPreviewLastError: { message, imageUrl, at: new Date().toISOString() } })
      .catch(() => {});
  }
});

export const qilibraryyearworker = onTaskDispatched({
  region: "us-central1",
  memory: "1GiB",
  timeoutSeconds: 540,
  retryConfig: { maxAttempts: 1 },
  rateLimits: { maxConcurrentDispatches: 1 },
  secrets: [POETRY_PLEASE_API_KEY_SECRET, PIG_POETRY_PLEASE_API_KEY_SECRET],
}, async (request) => {
  await importJobController.runQiLibraryYearTask(request.data || {});
});

export const weavervideodurablecopyworker = onTaskDispatched({
  region: "us-central1",
  memory: "2GiB",
  timeoutSeconds: 1800,
  retryConfig: { maxAttempts: 3 },
  rateLimits: { maxConcurrentDispatches: 1 },
}, async (request) => {
  await runWeaverVideoDurableCopyTask(request.data || {});
});

export const manuscriptreconciliationpreview = onRequest({
  region: "us-central1",
  memory: "256MiB",
  timeoutSeconds: 60,
  secrets: [CATALOG_RECONCILIATION_API_KEY_SECRET],
}, manuscriptReconciliationPreviewApp);

export const manuscriptreconciliationphase2preview = onRequest({
  region: "us-central1",
  memory: "256MiB",
  timeoutSeconds: 60,
  invoker: "public",
  serviceAccount: "manuscript-phase2-preview@poetry-please.iam.gserviceaccount.com",
}, manuscriptReconciliationPhase2App);


export const staffreviewdailydigest = onSchedule({
  schedule: "0 8 * * *", timeZone: "America/Chicago", region: "us-central1",
  memory: "1GiB", timeoutSeconds: 300, secrets: [MANDRILL_AUTHOR_INVITE_API_KEY_SECRET],
}, async () => {
  const season = staffReviewSeason();
  const notice = db.collection("staffReviewDigests").doc(season.day);
  if ((await notice.get()).exists) return;
  const apiKey = MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value();
  if (!apiKey) throw new Error("mandrill_mail_not_configured");
  const { queues } = await buildStaffReviewQueue(season);
  const sections = Object.entries(queues).map(([id, rows]) => {
    const votesNeeded = rows.reduce((sum, row) => sum + row.needed, 0);
    const examples = rows.slice(0, 5).map(row =>
      `• ${row.title || row.id} — ${row.author || row.book || row.type} (needs ${row.needed})
  https://poetryplease.org/app?item=${encodeURIComponent(row.id)}`);
    return [`${staffReviewLanes[id]}: ${rows.length} items, ${votesNeeded} votes needed`,
      ...examples, `${STAFF_REVIEW_URL}#${id}`].join("\n");
  });
  const claimed = await db.runTransaction(async tx => {
    if ((await tx.get(notice)).exists) return false;
    tx.create(notice, { status: "sending", createdAt: FieldValue.serverTimestamp() });
    return true;
  });
  if (!claimed) return;
  try {
    const delivery = await sendAuthorInviteWithMandrill({
      apiKey, email: AUTHOR_INVITE_TEST_EMAIL,
      fromEmail: CONTEST_MAIL_IDENTITY.fromEmail, fromName: "Poetry Please",
      replyTo: CONTEST_MAIL_IDENTITY.replyTo, tag: "poetry-please-staff-review-digest",
      message: { subject: `Poetry Please staff review priorities · ${season.day}`,
        text: [`Current catalog: ${season.catalog}`, ...sections].join("\n\n") },
    });
    await notice.update({ status: delivery.status, messageId: delivery.messageId, sentAt: FieldValue.serverTimestamp() });
  } catch (error) {
    await notice.update({ status: "unconfirmed", updatedAt: FieldValue.serverTimestamp() });
    throw error;
  }
});

// Starts assigned reads saved to start later (staff-review.html "When to start"). Every 5 minutes it
// reads only the waiting shares (one read when there are none); every 15 minutes it also checks
// readers whose next reads wait on their open ones.
export const readassignmentplansdispatch = onSchedule({
  schedule: "*/5 * * * *", timeZone: "America/Chicago", region: "us-central1",
  memory: "1GiB", timeoutSeconds: 300, secrets: [MANDRILL_AUTHOR_INVITE_API_KEY_SECRET],
}, async () => {
  const minute = new Date().getUTCMinutes();
  const result = await startDueReadPlans({ checkReaders: minute % 15 < 5 });
  if (result.started) console.info("read_assignment_plans_started", result);
});

// Weekly reminder about open assigned reads: each reader's own list, plus a team summary for Sam.
// Who, when and the on/off switch are the settings at the top of open-reads-reminder.js.
export const openreadsreminder = onSchedule({
  schedule: OPEN_READS_REMINDER.schedule, timeZone: OPEN_READS_REMINDER.timeZone, region: "us-central1",
  memory: "1GiB", timeoutSeconds: 300, secrets: [MANDRILL_AUTHOR_INVITE_API_KEY_SECRET],
}, async () => {
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: OPEN_READS_REMINDER.timeZone }).format(new Date());
  const record = db.collection("openReadsReminders").doc(day);
  const apiKey = MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value();
  if (OPEN_READS_REMINDER.on && !apiKey) throw new Error("mandrill_mail_not_configured");
  const result = await runOpenReadsReminder({
    people: async () => (await assignmentOverview(true)).people,
    staff: staffAccountsByEmail,
    claim: () => db.runTransaction(async tx => {
      if ((await tx.get(record)).exists) return false;
      tx.create(record, { status: "sending", createdAt: FieldValue.serverTimestamp() });
      return true;
    }),
    send: (email, message) => sendAuthorInviteWithMandrill({ apiKey, email, message,
      fromEmail: CONTEST_MAIL_IDENTITY.fromEmail, fromName: "Poetry Please",
      replyTo: READ_ASSIGNMENT_REPLY_TO, tag: "poetry-please-open-reads-reminder" }),
    finish: ({ summary, readers }) => record.update({ status: "done", summary, readers, finishedAt: FieldValue.serverTimestamp() }),
  });
  console.info("open_reads_reminder", { ran: result.ran, reason: result.reason || "", readers: result.readers?.length || 0 });
});

export const contestscheduledemailsdispatch = onSchedule({
  schedule: "* * * * *",
  timeZone: "America/Chicago",
  region: "us-central1",
  memory: "1GiB",
  timeoutSeconds: 540,
  secrets: [MANDRILL_AUTHOR_INVITE_API_KEY_SECRET],
}, async () => {
  // Bulk announcements moved to Mailchimp Marketing (December 15 handoff).
  // Preserve historical schedules, but never drain this legacy queue through Mandrill.
  console.info("contest_bulk_notifications_disabled", { transport: "mailchimp_campaigns" });
  return;
  const apiKey = MANDRILL_AUTHOR_INVITE_API_KEY_SECRET.value();
  if (!apiKey) throw new Error("mandrill_mail_not_configured");
  // Runs every minute: read only the schedules still waiting to send, not every
  // schedule ever made (each one cost 1,440 reads a day).
  const schedules = await db.collection("contestScheduledEmails")
    .where("status", "in", ["scheduled", "sending"]).get();
  for (const scheduleDoc of schedules.docs) {
    const schedule = scheduleDoc.data() || {};
    if (!["scheduled", "sending"].includes(schedule.status) ||
      Date.parse(schedule.sendAt || "") > Date.now()) continue;
    const claimed = await db.runTransaction(async (transaction) => {
      const fresh = await transaction.get(scheduleDoc.ref);
      if (!fresh.exists || !["scheduled", "sending"].includes(fresh.data()?.status)) return false;
      if (fresh.data().status === "scheduled") transaction.update(scheduleDoc.ref, {
        status: "sending", startedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    });
    if (!claimed) continue;
    try {
      const programSnap = await db.collection(COLLECTIONS.submissionPrograms).doc(schedule.programId).get();
      if (!programSnap.exists) throw new Error("submission_program_not_found");
      const programData = programSnap.data() || {};
      const blocked = schedule.autoSeries === true && schedule.status === "scheduled"
        ? seriesSendBlocked({ ...programData, opensAt: normalizeTimestamp(programData.opensAt),
          closesAt: normalizeTimestamp(programData.closesAt) }) : "";
      if (blocked) {
        await scheduleDoc.ref.set({ status: "skipped", cancelReason: blocked,
          updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        continue;
      }
      const audience = await contestNotificationAudience(schedule.programId);
      const noticesRef = db.collection("contestNotificationNotices");
      const existingSnap = await noticesRef.where("scheduleId", "==", scheduleDoc.id).get();
      const already = new Set(existingSnap.docs.map((doc) => doc.data()?.email));
      // Batched sends (waveKey / minEntryYear / maxRecipients): skip anyone an earlier batch reached.
      const waveSnap = schedule.waveKey ? await noticesRef.where("waveKey", "==", schedule.waveKey).get() : { docs: [] };
      const inEarlierBatch = new Set(waveSnap.docs.filter((doc) => doc.data()?.scheduleId !== scheduleDoc.id)
        .map((doc) => doc.data()?.email));
      const targets = selectScheduleBatch(audience.recipients, schedule, inEarlierBatch);
      const remaining = targets.filter((row) => !already.has(row.email)).slice(0, 150);
      const identity = contestMailIdentity(programData);
      // The submission links are fixed when a send starts (saved on the schedule), so every
      // recipient gets the same email even if staff edit the links mid-send. Sends that started
      // before links existed have no saved copy and finish without them.
      let promoLines = Array.isArray(schedule.promoLines) ? schedule.promoLines : [];
      if (schedule.status === "scheduled") {
        promoLines = await contestEmailPromoLines();
        await scheduleDoc.ref.set({ promoLines }, { merge: true });
      }
      for (let start = 0; start < remaining.length; start += 5) {
        await Promise.all(remaining.slice(start, start + 5).map(async (recipient) => {
          const id = createHash("sha256").update(scheduleDoc.id + "|" + recipient.email).digest("hex").slice(0, 40);
          const noticeRef = noticesRef.doc(id);
          const unsubToken = randomBytes(16).toString("hex");
          const unsubscribeUrl = contestUnsubscribeUrl(id, unsubToken);
          try {
            await noticeRef.create({
              scheduleId: scheduleDoc.id, programId: schedule.programId, email: recipient.email,
              ...(schedule.waveKey ? { waveKey: schedule.waveKey } : {}), unsubToken,
              deliveryStatus: "sending", createdAt: FieldValue.serverTimestamp(),
            });
          } catch (error) {
            if (error.code === 6 || error.code === "already-exists") return;
            throw error;
          }
          const rendered = renderScheduledContestNotice(schedule, programData, recipient, promoLines);
          const subject = rendered.subject;
          const body = rendered.body + "\n\nManage contest notifications: https://poetryplease.org/my-submissions.html" +
            "\nUnsubscribe from contest emails: " + unsubscribeUrl;
          try {
            const delivery = await sendAuthorInviteWithMandrill({
              apiKey, email: recipient.email,
              message: { subject, text: body, html: renderContestNotificationHtml(rendered.body + "\n\nManage contest notifications: https://poetryplease.org/my-submissions.html", unsubscribeUrl, promoLines) },
              tag: "poetry-please-contest-notification", trackClicks: true, ...identity,
              extraHeaders: { "List-Unsubscribe": "<" + unsubscribeUrl + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
            });
            await noticeRef.set({ deliveryStatus: "sent", deliveryMessageId: delivery.messageId,
              deliveryUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
          } catch (error) {
            await noticeRef.set({ deliveryStatus: "uncertain", error: String(error.message || error).slice(0, 200),
              deliveryUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
          }
        }));
      }
      const updated = await noticesRef.where("scheduleId", "==", scheduleDoc.id).get();
      const rows = updated.docs.map((doc) => doc.data() || {});
      const sentCount = rows.filter((row) => row.deliveryStatus === "sent").length;
      const uncertainCount = rows.filter((row) => row.deliveryStatus === "uncertain").length;
      const pendingCount = rows.filter((row) => row.deliveryStatus === "sending").length;
      const notifiedEmails = new Set(rows.map((row) => row.email));
      const remainingCount = targets.filter((row) => !notifiedEmails.has(row.email)).length;
      const status = remainingCount === 0 && pendingCount === 0
        ? (uncertainCount ? "needs_review" : "sent") : "sending";
      await scheduleDoc.ref.set({
        status, sentCount, uncertainCount,
        recipientCount: Math.max(schedule.recipientCount || 0, rows.length, targets.length),
        updatedAt: FieldValue.serverTimestamp(),
        ...(status === "sent" || status === "needs_review" ? { completedAt: FieldValue.serverTimestamp() } : {}),
      }, { merge: true });
    } catch (error) {
      console.error("contest scheduled email dispatch failed", scheduleDoc.id, error);
      await scheduleDoc.ref.set({ status: "needs_review", error: String(error.message || error).slice(0, 200),
        updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    }
  }
});

export const ratingssummaryrefresh = onSchedule({
  schedule: "0 3 * * *",
  timeZone: "America/Chicago",
  region: "us-central1",
  memory: "1GiB",
  timeoutSeconds: 540,
}, async () => {
  await rebuildRatingsSnapshot("scheduled_ratings_refresh", { refreshStaffDemotions: true });
});

export const socialtoppostsrefresh = onSchedule({
  schedule: "30 6 * * *",
  timeZone: "America/Chicago",
  region: "us-central1",
  memory: "1GiB",
  timeoutSeconds: 540,
}, async () => {
  await refreshSocialTopPosts("scheduled");
});

export const workshopschedulerefresh = onSchedule({
  schedule: "15 6 * * *",
  timeZone: "America/Chicago",
  region: "us-central1",
  timeoutSeconds: 120,
}, async () => {
  const out = await refreshWorkshopScheduleFromSite({ dryRun: false, reason: "daily" });
  console.log(JSON.stringify({ event: "workshop_schedule_refresh", changed: out.changed,
    instructorCount: out.instructorCount, classCount: out.classCount }));
});

export const ppexportnightly = onSchedule({
  schedule: "40 3 * * *",
  timeZone: "America/Chicago",
  region: "us-central1",
  memory: "1GiB",
  timeoutSeconds: 540,
}, async () => {
  await runPpExport({ dryRun: false });
});

// Nightly poemKey refresh from the catalog's Excerpt Database (catalog-key-refresh.js). Dry run (counts
// logged) until a manual firebase.yml catalog-key-refresh run has been applied once; after that it writes
// fills and merge follow-ups each night. undo-catalog-key-refresh switches it back to dry run.
export const catalogkeyrefreshnightly = onSchedule({
  schedule: "10 4 * * *",
  timeZone: "America/Chicago",
  region: "us-central1",
  memory: "1GiB",
  timeoutSeconds: 540,
  secrets: [CATALOG_RECONCILIATION_API_KEY_SECRET],
}, async () => {
  const stateRef = db.collection(COLLECTIONS.systemState).doc(CATALOG_KEY_REFRESH_STATE_DOC);
  const state = (await stateRef.get()).data() || {};
  const bearer = String(CATALOG_RECONCILIATION_API_KEY_SECRET.value() || "").trim();
  const fetchJson = async (url) => {
    const res = await fetch(url, { headers: { Accept: "application/json", Authorization: `Bearer ${bearer}` } });
    if (!res.ok) throw new Error(`catalog_http_${res.status}`);
    return res.json();
  };
  const report = await runCatalogKeyRefresh({ db, FieldValue, fetchJson, apply: state.nightlyApply === true, reason: "nightly" });
  if (report.written) await invalidateContentCache(`catalog_key_refresh:${report.written}`);
  const { disagreeIds, sampleIds, failedIds, ...counts } = report;
  console.log(JSON.stringify({ event: "catalog_key_refresh", ...counts, failed: failedIds?.length || 0 }));
  await stateRef.set({ lastNightly: { ...counts, disagreeIds: disagreeIds || [], at: new Date().toISOString() } }, { merge: true });
});

// Keep this LAST
export const api = onRequest({
  region: "us-central1",
  // 2GiB since 2026-11-20 OOMs ("Memory limit of 1024 MiB exceeded") while
  // /api/scoreboard/fullPoems, coverageCounts and pig/ranked-texts ran together.
  memory: "2GiB",
  minInstances: 1,
  timeoutSeconds: 540,
  secrets: [POETRY_PLEASE_API_KEY_SECRET, PIG_POETRY_PLEASE_API_KEY_SECRET, CATALOG_RECONCILIATION_API_KEY_SECRET, MANDRILL_AUTHOR_INVITE_API_KEY_SECRET],
}, app);
