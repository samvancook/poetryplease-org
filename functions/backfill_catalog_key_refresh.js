// Manual runs of the catalog key refresh (catalog-key-refresh.js), from firebase.yml:
//   node backfill_catalog_key_refresh.js                 dry run: counts and ids only
//   node backfill_catalog_key_refresh.js --apply         write fills and merge follow-ups, then switch the
//                                                        nightly run (catalogkeyrefreshnightly) to writing
//   node backfill_catalog_key_refresh.js --undo --apply  put back what this job ever changed and switch
//                                                        the nightly run back to dry run
// Needs CATALOG_RECONCILIATION_API_KEY (the bearer the catalog API accepts). Prints ids and counts only
// (this repository's logs are public).
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { runCatalogKeyRefresh, CATALOG_KEY_REFRESH_TAG, CATALOG_KEY_REFRESH_STATE_DOC } from "./catalog-key-refresh.js";

const apply = process.argv.includes("--apply");
const undo = process.argv.includes("--undo");

async function main() {
  const bearer = String(process.env.CATALOG_RECONCILIATION_API_KEY || "").trim();
  if (!bearer && !undo) throw new Error("CATALOG_RECONCILIATION_API_KEY missing");
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");
  const fetchJson = async (url) => {
    const res = await fetch(url, { headers: { Accept: "application/json", Authorization: `Bearer ${bearer}` } });
    if (!res.ok) throw new Error(`catalog_http_${res.status}`);
    return res.json();
  };
  const report = await runCatalogKeyRefresh({ db, FieldValue, fetchJson, apply, undo, reason: "manual" });
  if (apply) {
    if (report.written) {
      await db.collection("systemState").doc("content-feed").set({
        // The generation bump is what tells warm servers their copy is stale.
        generation: FieldValue.increment(1), invalidatedAt: FieldValue.serverTimestamp(), builtAt: null,
        invalidationReason: `script:${CATALOG_KEY_REFRESH_TAG}`, invalidatedBy: "script", invalidationCaller: "",
      }, { merge: true });
      report.contentFeedInvalidated = true;
    }
    await db.collection("systemState").doc(CATALOG_KEY_REFRESH_STATE_DOC).set({
      nightlyApply: !undo, nightlyApplyChangedAt: FieldValue.serverTimestamp(),
      lastManualRun: { operation: report.operation, toWrite: report.toWrite, written: report.written || 0, at: new Date().toISOString() },
    }, { merge: true });
    report.nightlyApply = !undo;
    if (report.failedIds?.length) process.exitCode = 1;
  }
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
