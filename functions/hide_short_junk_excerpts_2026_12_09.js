// Hide 12 excerpt records that are one or two words: labels ("Full poem", "Final stanza"), a video file name,
// a dictionary headword, or a single stray word (Sam, 2026-12-09, after the short-excerpt pre-screen in thread
// "Make assigning reads easy"; list: /mnt/project-files/staff-review/short-excerpt-prescreen-2026-12-09.csv).
// Hiding uses the admin Content Library's reviewOnly flag, so nothing is deleted and the admin can unhide any.
//
//   node hide_short_junk_excerpts_2026_12_09.js                 dry run: counts and ids only
//   node hide_short_junk_excerpts_2026_12_09.js --apply         hide them
//   node hide_short_junk_excerpts_2026_12_09.js --undo --apply  put back what this script changed
//
// Prints ids and counts only, never poem text, so it is safe where logs are public.
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const TAG = "maintenance:hide_short_junk_excerpts_2026_12_09";
const apply = process.argv.includes("--apply");
const undo = process.argv.includes("--undo");

const BROKEN_IDS = [
  "AUTO-EXC-DEFINITIONS-PG-9-NO-SLASHES-IN-POEM-LINE-BREAKS-ONLY-PHOTO-OF-POEM-3",
  "AUTO-EXC-DEFINITIONS-PG-9-NO-SLASHES-IN-POEM-LINE-BREAKS-ONLY-PHOTO-OF-POEM-6",
  "EPHE-EXC-HOW-TO-DEFINE-YOU-2",
  "FYTT-EXC-THE-ENGINEER-MAKES-A-FLOW-CHART",
  "NABF-EXC-WHAT-SEX-BECOMES-3",
  "PBC-EXC-READ-BY-TAYLOR-MALI-WRITTEN-BYA-17-Y-O-NAMED-KOHANA",
  "PBC-EXC-SUPER-HERO-4",
  "PBC-EXC-SUPER-HERO-5",
  "ST-EXC-ST-INSIDE-AND-NOT-5",
  "ST-EXC-WHEREIN-I-AM-2",
  "ST-EXC-WHEREIN-I-AM-3",
  "ST-EXC-WHEREIN-I-AM-4",
];

async function main() {
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");
  let targets;
  if (undo) {
    targets = (await db.collection("excerpts").where("maintenanceHiddenBy", "==", TAG).get()).docs;
  } else {
    const snaps = await Promise.all(BROKEN_IDS.map((id) => db.collection("excerpts").doc(id).get()));
    const missing = snaps.filter((d) => !d.exists).map((d) => d.id);
    const notFp = snaps.filter((d) => d.exists && String(d.data().imageType || "").toUpperCase() !== "EXC").map((d) => d.id);
    const already = snaps.filter((d) => d.exists && d.data().reviewOnly === true).map((d) => d.id);
    console.log(JSON.stringify({ listed: BROKEN_IDS.length, missing, notExcerpt: notFp, alreadyHidden: already }));
    if (missing.length || notFp.length) {
      console.log(JSON.stringify({ stopped: "a listed id is missing or not an excerpt; nothing written" }));
      process.exitCode = 1;
      return;
    }
    targets = snaps.filter((d) => !already.includes(d.id));
  }
  const report = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "hide",
    excerpts: targets.length, ids: targets.map((d) => d.id).sort() };
  if (apply && targets.length) {
    const batch = db.batch();
    for (const doc of targets) {
      const data = doc.data();
      batch.update(doc.ref, undo
        ? { reviewOnly: data.maintenancePreviousReviewOnly === true, maintenancePreviousReviewOnly: FieldValue.delete(), maintenanceHiddenBy: FieldValue.delete(), maintenanceHiddenNote: FieldValue.delete() }
        : { reviewOnly: true, maintenancePreviousReviewOnly: data.reviewOnly === true, maintenanceHiddenBy: TAG, maintenanceHiddenNote: "One or two words, not a poem excerpt; hidden per Sam 2026-12-09." });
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
