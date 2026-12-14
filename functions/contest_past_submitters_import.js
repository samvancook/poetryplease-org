// Load past Short Form contest submitters (old Google Form contests, 2018-2026) into
// Firestore `contestPastSubmitters`, so the contest tool's "Scheduled contest notifications"
// audience includes them. Sam, 2026-12-14: "put my past short form contest submitters in
// to my short form contest tool. That's it." Nothing is emailed by this job.
//
// The list arrives encrypted (the repo is public): env PAST_SUBMITTERS_PAYLOAD holds one or
// more "iv.tag.data" chunks separated by whitespace; env PAST_SUBMITTERS_KEY is the
// CONTEST_PAST_SUBMITTERS_KEY GitHub secret. No email address is printed.
//
//   node contest_past_submitters_import.js TAG            dry run: counts only
//   node contest_past_submitters_import.js TAG --apply    writes; never overwrites an existing row
//   node contest_past_submitters_import.js TAG --undo [--apply]   deletes the rows this TAG wrote
//   node contest_past_submitters_import.js TAG --keygen  makes the import key pair (no secret needed):
//        private half stays in Firestore, public half is printed for encrypting the chunks
//   node contest_past_submitters_import.js TAG --drop-key  deletes the stored private key when done
import { IMPORT_KEY_DOC, PAST_SUBMITTERS_COLLECTION, cleanImportRows, decryptPayload, decryptPayloadWithPrivateKey, makeImportKeyPair, pastSubmitterDocId } from "./contest-past-submitters.js";

async function run() {
  const argv = process.argv.slice(2);
  const tag = argv.find((a) => !a.startsWith("--")) || "";
  if (!/^[a-z0-9-]+$/.test(tag)) throw new Error("usage: node contest_past_submitters_import.js TAG [--apply] [--undo]");
  const apply = argv.includes("--apply"), undo = argv.includes("--undo");
  const { initializeApp } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp();
  const fs = getFirestore(undefined, "poetrypleasedatabase");
  const col = fs.collection(PAST_SUBMITTERS_COLLECTION);
  const out = { mode: apply ? "apply" : "dry-run", operation: undo ? "undo" : "import", tag };
  const keyRef = fs.collection(IMPORT_KEY_DOC[0]).doc(IMPORT_KEY_DOC[1]);
  if (argv.includes("--keygen")) {
    const existing = await keyRef.get();
    if (existing.exists) {
      console.log(JSON.stringify({ operation: "keygen", result: "already_exists", publicKey: existing.data().publicKey }, null, 2));
      return;
    }
    const pair = makeImportKeyPair();
    await keyRef.create({ publicKey: pair.publicKey, privateKey: pair.privateKey, tag, createdAt: FieldValue.serverTimestamp() });
    console.log(JSON.stringify({ operation: "keygen", result: "created", publicKey: pair.publicKey }, null, 2));
    return;
  }
  if (argv.includes("--drop-key")) {
    await keyRef.delete();
    console.log(JSON.stringify({ operation: "drop-key", result: "deleted" }, null, 2));
    return;
  }
  if (undo) {
    const snap = await col.where("importTag", "==", tag).get();
    out.matched = snap.size;
    if (apply) for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = fs.batch();
      snap.docs.slice(i, i + 400).forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }
    console.log(JSON.stringify(out, null, 2));
    return;
  }
  const chunks = String(process.env.PAST_SUBMITTERS_PAYLOAD || "").split(/\s+/).filter(Boolean);
  if (!chunks.length) throw new Error("past_submitters_payload_missing");
  const secretKey = process.env.PAST_SUBMITTERS_KEY || "";
  const privateKey = /^[0-9a-f]{64}$/i.test(secretKey) ? "" : (await keyRef.get()).data()?.privateKey;
  if (!secretKey && !privateKey) throw new Error("past_submitters_key_missing");
  const { rows, rejected } = cleanImportRows(chunks.flatMap((chunk) =>
    privateKey ? decryptPayloadWithPrivateKey(chunk, privateKey) : decryptPayload(chunk, secretKey)));
  Object.assign(out, { chunks: chunks.length, rows: rows.length, rejected,
    byGroup: rows.reduce((acc, row) => ({ ...acc, [row.group]: (acc[row.group] || 0) + 1 }), {}) });
  const existing = await col.select().get();
  const have = new Set(existing.docs.map((doc) => doc.id));
  const todo = rows.filter((row) => !have.has(pastSubmitterDocId(row.email)));
  Object.assign(out, { alreadyInTool: rows.length - todo.length, toWrite: todo.length, collectionBefore: existing.size });
  if (apply) {
    for (let i = 0; i < todo.length; i += 400) {
      const batch = fs.batch();
      for (const row of todo.slice(i, i + 400)) {
        batch.create(col.doc(pastSubmitterDocId(row.email)), { email: row.email, firstName: "",
          group: row.group, latestContest: row.latestContest, importTag: tag, importedAt: FieldValue.serverTimestamp() });
      }
      await batch.commit();
    }
    out.collectionAfter = (await col.count().get()).data().count;
  }
  console.log(JSON.stringify(out, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) run().catch((err) => { console.error(err); process.exit(1); });
