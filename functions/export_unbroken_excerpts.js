// Read-only: write every excerpt (EXC) whose text has no line break to a gzipped JSON-lines file,
// for the line-break review rebuild in the cloud (no local machine). Prints counts only;
// the file is uploaded as a short-lived workflow artifact.
//
//   node export_unbroken_excerpts.js <out.jsonl.gz>
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { createWriteStream } from "node:fs";
import { createGzip } from "node:zlib";

const out = process.argv[2];
if (!out) { console.error("usage: export_unbroken_excerpts.js <out.jsonl.gz>"); process.exit(2); }
const FIELDS = ["imageId", "imageType", "author", "book", "title", "excerpt", "excerptOriginal", "poemKey",
  "reviewOnly", "catalogRetired", "bookRelation", "linebreakSource", "linebreakRejection", "excerptNote"];

async function main() {
  initializeApp();
  const db = getFirestore(undefined, "poetrypleasedatabase");
  const snap = await db.collection("excerpts").where("imageType", "==", "EXC").get();
  const gz = createGzip();
  const done = new Promise((resolve, reject) => { gz.pipe(createWriteStream(out)).on("finish", resolve).on("error", reject); });
  let unbroken = 0;
  for (const doc of snap.docs) {
    const d = doc.data();
    if (String(d.excerpt || "").includes("\n")) continue;
    const row = { id: doc.id };
    for (const f of FIELDS) if (d[f] !== undefined) row[f] = d[f];
    gz.write(JSON.stringify(row) + "\n");
    unbroken += 1;
  }
  gz.end();
  await done;
  console.log(JSON.stringify({ excerpts: snap.size, unbroken }));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
