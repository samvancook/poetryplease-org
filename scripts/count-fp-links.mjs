// Read-only: how many excerpts and graphics (QI, INT, FPI) link to a full poem (FP),
// using the app's own same-poem rule (poem key first, else author + book + title).
//
//   cd functions && node ../scripts/count-fp-links.mjs
//
// Reads the app's content snapshot and ratings snapshot from Cloud Storage (two
// Firestore document reads for their locations). Writes nothing. Prints counts only,
// never titles or text, because this repository's Action logs are public.
import { createRequire } from "node:module";
import { samePoem } from "../functions/poem-relations.js";
import { normalizePoemLabel } from "../functions/excerpt-poem-keys.js";

const require = createRequire(new URL("../functions/package.json", import.meta.url));
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");

const ACTIVE_CATALOGS = new Set(["fall 2026", "spring 2027"]);
const DERIVED = ["EXC", "QI", "INT", "FPI"];
const type = (item) => String(item.imageType || "").toUpperCase();
const idOf = (item) => String(item.imageId || item.contentId || item.id || "").trim().toLowerCase();
const validKey = (item) => /^BPP-\d{5}$/.test(item.poemKey || "") ? item.poemKey : "";
const label = (value) => normalizePoemLabel(value).replace(/^"(.*)"$/, "$1");
const labels = (item) => [label(item.author), label(item.book), label(item.title)].join("|");
const hidden = (item) => item.catalogRetired === true || item.syntheticTest === true || item.reviewOnly === true;

async function readJson(bucket, path) {
  const [buffer] = await bucket.file(path).download();
  return JSON.parse(buffer.toString("utf8"));
}

function rankCorr(a, b) {
  const rank = (xs) => {
    const order = xs.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]);
    const r = new Array(xs.length);
    order.forEach(([, i], j) => { r[i] = j; });
    return r;
  };
  const ra = rank(a), rb = rank(b);
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const ma = mean(ra), mb = mean(rb);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < ra.length; i++) {
    num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

async function main() {
  const app = initializeApp({ storageBucket: "poetry-please.firebasestorage.app" });
  const db = getFirestore(app, "poetrypleasedatabase");
  const bucket = getStorage(app).bucket();
  const [contentMeta, ratingsMeta] = await Promise.all([
    db.collection("systemState").doc("content-feed").get(),
    db.collection("systemState").doc("ratings-summary").get(),
  ]);
  const content = await readJson(bucket, contentMeta.data()?.storagePath || "system/content-feed/latest.json");
  const ratingsRaw = ratingsMeta.data()?.storagePath ? (await readJson(bucket, ratingsMeta.data().storagePath)).ratings || {} : {};
  const ratings = new Map(Object.entries(ratingsRaw).map(([k, v]) => [k.trim().toLowerCase(), v]));
  const votesOf = (item) => {
    const r = ratings.get(idOf(item));
    return r ? (r.likes || 0) + (r.movedMe || 0) + (r.meh || 0) + (r.dislikes || 0) : 0;
  };
  const avgOf = (items) => {
    let n = 0, s = 0;
    for (const item of items) {
      const r = ratings.get(idOf(item));
      if (!r) continue;
      n += (r.likes || 0) + (r.movedMe || 0) + (r.meh || 0) + (r.dislikes || 0);
      s += (r.likes || 0) + 2 * (r.movedMe || 0) - (r.dislikes || 0);
    }
    return n ? { n, avg: s / n } : { n: 0, avg: 0 };
  };

  const shown = content.filter((item) => !hidden(item))
    .map((item) => ({ ...item, title: item.title || item.poem || "" }));
  const fps = shown.filter((item) => type(item) === "FP");
  const byKey = new Map(), byLabels = new Map();
  for (const fp of fps) {
    const key = validKey(fp);
    if (key) byKey.set(key, [...(byKey.get(key) || []), fp]);
    byLabels.set(labels(fp), [...(byLabels.get(labels(fp)) || []), fp]);
  }
  console.log(`full poems shown: ${fps.length}; with a poem key: ${fps.filter(validKey).length}; with any votes: ${fps.filter((f) => votesOf(f) > 0).length}; with 3+ votes: ${fps.filter((f) => votesOf(f) >= 3).length}`);

  const rows = [];
  const derivedByFp = new Map();
  for (const item of shown) {
    const t = type(item);
    if (!DERIVED.includes(t)) continue;
    const candidates = new Set([...(byKey.get(validKey(item)) || []), ...(byLabels.get(labels(item)) || [])]);
    const matches = [...candidates].filter((fp) => samePoem(fp, item));
    const viaKey = matches.some((fp) => validKey(fp) && validKey(fp) === validKey(item));
    const back = !ACTIVE_CATALOGS.has(String(item.releaseCatalog || "").trim().toLowerCase());
    rows.push({ t, back, hasKey: !!validKey(item), linked: matches.length > 0, viaKey,
      voted: matches.some((fp) => votesOf(fp) > 0), voted3: matches.some((fp) => votesOf(fp) >= 3) });
    if (matches.length === 1) {
      const fp = matches[0];
      derivedByFp.set(fp, [...(derivedByFp.get(fp) || []), item]);
    }
  }

  for (const scope of ["whole site", "back catalog"]) {
    console.log(`\n${scope}: type | items | have poem key | linked to a full poem | linked by poem key | linked by author+book+title only | full poem has votes | full poem has 3+ votes`);
    const inScope = rows.filter((r) => scope === "whole site" || r.back);
    for (const t of [...DERIVED, "ALL"]) {
      const rs = inScope.filter((r) => t === "ALL" || r.t === t);
      const c = (f) => rs.filter(f).length;
      console.log(`${t} | ${rs.length} | ${c((r) => r.hasKey)} | ${c((r) => r.linked)} | ${c((r) => r.viaKey)} | ${c((r) => r.linked && !r.viaKey)} | ${c((r) => r.voted)} | ${c((r) => r.voted3)}`);
    }
  }

  // Full poem score vs the score of the items made from it (poems with 3+ votes on each side).
  const pairs = [];
  for (const [fp, items] of derivedByFp) {
    const f = avgOf([fp]), d = avgOf(items);
    if (f.n >= 3 && d.n >= 3) pairs.push([f.avg, d.avg]);
  }
  console.log(`\npoems testable (3+ votes on the full poem and 3+ on its other items): ${pairs.length}`);
  if (pairs.length >= 8) {
    console.log(`rank match full poem vs its other items: ${rankCorr(pairs.map((p) => p[0]), pairs.map((p) => p[1])).toFixed(2)}`);
    pairs.sort((a, b) => a[0] - b[0]);
    const q = Math.floor(pairs.length / 4);
    for (let i = 0; i < 4; i++) {
      const seg = pairs.slice(i * q, i === 3 ? pairs.length : (i + 1) * q);
      const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
      console.log(`full-poem quarter ${i + 1}: full poem avg ${seg[0][0].toFixed(2)} to ${seg[seg.length - 1][0].toFixed(2)}; other items avg ${mean(seg.map((p) => p[1])).toFixed(2)}`);
    }
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
