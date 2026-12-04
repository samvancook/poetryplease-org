// Hide 16 full-poem records that are not poems (Sam, 2026-12-03: "Drop from set and readers' lists").
// Found while checking the Short full poems read set: the poem body sits in the title and the
// text is a page number plus a header, "Forthcoming books" and half-title pages, epigraph- or
// dedication-only records, and one cut off mid-poem. Hiding uses the admin Content Library's
// reviewOnly flag, so nothing is deleted, the admin can unhide any of them, and they drop out of
// Swipe and of readers' assigned lists.
//
//   node hide_broken_short_full_poems.js                 dry run: counts and ids only
//   node hide_broken_short_full_poems.js --apply         hide them
//   node hide_broken_short_full_poems.js --undo --apply  put back what this script changed
//
// Prints ids and counts only, never poem text, so it is safe where logs are public.
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const TAG = "maintenance:hide_broken_short_full_poems";
const apply = process.argv.includes("--apply");
const undo = process.argv.includes("--undo");

const BROKEN_IDS = [
  "AUTO-FP-THE-ORPHAN-PERFORMS-AN-AUTOPSY-ON-OLD-RONDO",
  "BT-FP-CHECKUP",
  "CLAM-FP-WHEN-I-WAIT-TO-COLLECT-MY-DAUGHTER-FROM-DANCE-CLASS-MY-ENGINE-TICKING-LIKE-THOSE",
  "COMP-FP-IDENTITY-GAP",
  "GLIT-FP-CLINIC-MY-PSYCHIATRIST-TELLS-ME-THE-STATISTICS-RESULTED-FROM-SCIENTIFIC-RESEARCH",
  "NCM-FP-FORTHCOMING-BOOKS",
  "OND-FP-IT-WAS-THE-DAY-I-FIRST-FELL-OUT-OF-A-WINDOW-OR-IT-WAS-THE-DAY-WE-VACUUMED-THE-CO",
  "PCOB-FP-I-AM-WORKING-A-NINE-MONTH-CONTRACT-AT-A-THEATRE-IN-LOUISVILLE-AND-CAN-T-FIND-A-G",
  "PE-FP-LET-ME-SAY-THE-CHRISTMAS-EVE-BEFORE-YOU-WERE-BORN-ON-MY-SEVENTEENTH-BIRTHDAY-WHE",
  "PE-FP-THE-LAST-TIME-I-DID-IT-ALONE-WITHOUT-LEAVING-THE-WELT-ON-MY-FACE-STILL-HOT-I-CRE",
  "SD-FP-SHORT-LIVED-THIS-SCENT-MY-ANCESTORS-SOUGHT-FOR-SURVIVAL-REVIVES-IN-ME-NO-MATTER",
  "SRH-FP-FORTHCOMING-BOOKS-BY-BUTTON-POETRY",
  "SW-FP-HALTITLE-PAGE",
  "SYW-FP-FORTHCOMING-BOOKS",
  "TCAW-FP-III",
  "URBA-FP-MEET-YOU-AT-THE-CROSSROADS-AN-ERASURE",
];

async function main() {
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");
  let targets;
  if (undo) {
    targets = (await db.collection("fullPoems").where("maintenanceHiddenBy", "==", TAG).get()).docs;
  } else {
    const snaps = await Promise.all(BROKEN_IDS.map((id) => db.collection("fullPoems").doc(id).get()));
    const missing = snaps.filter((d) => !d.exists).map((d) => d.id);
    const notFp = snaps.filter((d) => d.exists && String(d.data().imageType || "").toUpperCase() !== "FP").map((d) => d.id);
    const already = snaps.filter((d) => d.exists && d.data().reviewOnly === true).map((d) => d.id);
    console.log(JSON.stringify({ listed: BROKEN_IDS.length, missing, notFullPoem: notFp, alreadyHidden: already }));
    if (missing.length || notFp.length) {
      console.log(JSON.stringify({ stopped: "a listed id is missing or not a full poem; nothing written" }));
      process.exitCode = 1;
      return;
    }
    targets = snaps.filter((d) => !already.includes(d.id));
  }
  const report = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "hide",
    fullPoems: targets.length, ids: targets.map((d) => d.id).sort() };
  if (apply && targets.length) {
    const batch = db.batch();
    for (const doc of targets) {
      const data = doc.data();
      batch.update(doc.ref, undo
        ? { reviewOnly: data.maintenancePreviousReviewOnly === true, maintenancePreviousReviewOnly: FieldValue.delete(), maintenanceHiddenBy: FieldValue.delete(), maintenanceHiddenNote: FieldValue.delete() }
        : { reviewOnly: true, maintenancePreviousReviewOnly: data.reviewOnly === true, maintenanceHiddenBy: TAG, maintenanceHiddenNote: "Not a poem (broken import record); hidden per Sam 2026-12-03." });
    }
    await batch.commit();
    report.written = targets.length;
    await db.collection("systemState").doc("content-feed").set({
      // The generation bump is what tells warm servers their copy is stale.
      generation: FieldValue.increment(1), invalidatedAt: FieldValue.serverTimestamp(), builtAt: null,
      invalidationReason: `script:${TAG}`, invalidatedBy: "script", invalidationCaller: "" }, { merge: true });
    report.contentFeedInvalidated = true;
  }
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
