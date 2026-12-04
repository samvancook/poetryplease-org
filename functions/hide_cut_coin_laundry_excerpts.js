// Hide Carson Wolfe's excerpts from poems that were cut from Coin Laundry at Midnight
// (Sam, 2026-12-02: "Hide them"). Hiding uses the admin Content Library's reviewOnly flag,
// so nothing is deleted and the admin can unhide any of them.
//
//   node hide_cut_coin_laundry_excerpts.js                 dry run: counts and ids only
//   node hide_cut_coin_laundry_excerpts.js --apply         hide them
//   node hide_cut_coin_laundry_excerpts.js --undo --apply  put back what this script changed
//
// Prints ids and counts only, never excerpt text, so it is safe where logs are public.
// Each hidden doc keeps its prior reviewOnly value in maintenancePreviousReviewOnly for --undo.
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const TAG = "maintenance:hide_cut_coin_laundry_excerpts";
const EXPECTED = 14;
const apply = process.argv.includes("--apply");
const undo = process.argv.includes("--undo");

// The 14 excerpts from the 13 poems cut from the book (checked against the 28 poems in the
// published EPUB/catalog; the 2026-12-02 dry run showed excerpt docs carry no usable title field).
const CUT_IDS = [
  "CLAM-EXC-AFTERMATH-AS-PYGMALIONS-STATUE-1", "CLAM-EXC-AFTERMATH-AS-PYGMALIONS-STATUE-2",
  "CLAM-EXC-AT-THE-PALACE-IN-SINTRA-MY-DAUGHTER-PLAYS-THE-COLOUR-ASSOCIATION-GAME-1",
  "CLAM-EXC-BLUESBERRY-CAFE-1", "CLAM-EXC-CAMINO-DE-SANTIAGO-DISNEYLAND-1", "CLAM-EXC-CHERRY-1",
  "CLAM-EXC-CULT-1", "CLAM-EXC-FIREBATH-1", "CLAM-EXC-IN-THE-FEMININE-HYGIENE-AISLE-AT-WALMART-1",
  "CLAM-EXC-IN-THE-HOSPITAL-BED-1", "CLAM-EXC-JACK-KEROUAC-TELLS-ME-I-HAVE-DADDY-ISSUES-1",
  "CLAM-EXC-KING-OF-MARMARIS-1", "CLAM-EXC-THE-KITCHEN-ROTA-1",
  "CLAM-EXC-WHILE-WISHING-SHE-WAS-DANCING-TO-KATE-BUSH-1",
];

async function main() {
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");
  let targets;
  if (undo) {
    targets = (await db.collection("excerpts").where("maintenanceHiddenBy", "==", TAG).get()).docs;
  } else {
    const snaps = await Promise.all(CUT_IDS.map((id) => db.collection("excerpts").doc(id).get()));
    const missing = snaps.filter((d) => !d.exists).map((d) => d.id);
    const wrong = snaps.filter((d) => d.exists && (d.data().author !== "Carson Wolfe" || String(d.data().imageType || "").toUpperCase() !== "EXC")).map((d) => d.id);
    const already = snaps.filter((d) => d.exists && d.data().reviewOnly === true).map((d) => d.id);
    console.log(JSON.stringify({ listed: CUT_IDS.length, missing, notCarsonExcerpt: wrong, alreadyHidden: already }));
    targets = snaps.filter((d) => d.exists && !wrong.includes(d.id) && !already.includes(d.id));
  }
  const report = {
    mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "hide",
    excerpts: targets.length,     ids: targets.map((d) => d.id).sort(),
  };
  if (!undo && targets.length !== EXPECTED) {
    report.stopped = `expected ${EXPECTED} excerpts, found ${targets.length}; nothing written`;
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = 1;
    return;
  }
  if (apply && targets.length) {
    const batch = db.batch();
    for (const doc of targets) {
      const data = doc.data();
      batch.update(doc.ref, undo
        ? { reviewOnly: data.maintenancePreviousReviewOnly === true, maintenancePreviousReviewOnly: FieldValue.delete(), maintenanceHiddenBy: FieldValue.delete(), maintenanceHiddenNote: FieldValue.delete() }
        : { reviewOnly: true, maintenancePreviousReviewOnly: data.reviewOnly === true, maintenanceHiddenBy: TAG, maintenanceHiddenNote: "Poem cut from Coin Laundry at Midnight; hidden per Sam 2026-12-02." });
    }
    await batch.commit();
    report.written = targets.length;
    await db.collection("systemState").doc("content-feed").set({ invalidatedAt: FieldValue.serverTimestamp(), builtAt: null, invalidationReason: `script:${TAG}`, invalidatedBy: "script", invalidationCaller: "" }, { merge: true });
    report.contentFeedInvalidated = true;
  }
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
