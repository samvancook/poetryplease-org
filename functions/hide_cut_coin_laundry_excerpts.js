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

// The 28 poems in the published book (catalog, EPUB). Anything else under her name and this book was cut.
const BOOK_TITLES = [
  "JACK KEROUAC BEGS ME TO GET AN ABORTION", "BELLY", "GEOGRAPHY", "HAIKUS FROM THE DEPARTURE LOUNGE",
  "A QUANTUM PHYSICIST TEACHES ME THE OBSERVER EFFECT", "RAW FOOD RETREAT", "I INVITE JACK KEROUAC TO OUR KAMBO CEREMONY",
  "GHOST STORY", "GHAZAL FOR WOMEN DRIVERS", "I TAKE MY MIDWESTERN PENPAL TO A GAY BAR", "HITCHHIKING IN RURAL ALASKA",
  "NIPPING OUT TO GET SNACKS", "STRANGE BABY", "COIN LAUNDRY AT MIDNIGHT",
  "JACK KEROUAC TAKES THE WHEEL WHEN MY GIRLFRIEND TURNS TRICKS ON CRAIGSLIST", "LIVE FAST DIE YOUNG BAD GIRLS DO IT WELL",
  "AT CASA DIABLO: PORTLAND'S WORLD INFAMOUS VEGAN STRIP CLUB", "HOTEL", "I RANK PLACES BY HOW MUCH THEY CHARGE FOR PRINGLES",
  "WIG", "WELCOME TO YOUR FIRST THANKSGIVING", "JACK KEROUAC ASKS IF HE CAN WATCH", "FEELMORE, OAKLAND",
  "WHAT WOMEN ON THE ROAD TAUGHT ME ABOUT FINANCES", "WE WERE THE KIND OF GIRLS", "ODE TO THE HIPPIES WHO SAVED ME",
  "JACK KEROUAC AND NEAL CASSADY TRAVEL BACK TO THE FIRST NIGHT", "PORNO",
];
const norm = (value) => String(value || "").normalize("NFKD").replace(/[‘’]/g, "'").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const inBook = new Set(BOOK_TITLES.map(norm));

async function main() {
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");
  let targets;
  if (undo) {
    targets = (await db.collection("excerpts").where("maintenanceHiddenBy", "==", TAG).get()).docs;
  } else {
    const all = (await db.collection("excerpts").where("author", "==", "Carson Wolfe").get()).docs;
    const cut = all.filter((doc) => !inBook.has(norm(doc.data().title)));
    const byType = {};
    for (const doc of cut) { const t = String(doc.data().imageType || "").toUpperCase() || "?"; byType[t] = (byType[t] || 0) + 1; }
    console.log(JSON.stringify({ carsonWolfeItems: all.length, notInBook: cut.length, notInBookByType: byType }));
    targets = cut.filter((doc) => String(doc.data().imageType || "").toUpperCase() === "EXC" && doc.data().reviewOnly !== true);
  }
  const report = {
    mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "hide",
    excerpts: targets.length, distinctTitles: new Set(targets.map((d) => norm(d.data().title))).size,
    ids: targets.map((d) => d.id).sort(),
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
