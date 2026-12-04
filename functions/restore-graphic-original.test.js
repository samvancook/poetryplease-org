import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { restoreGraphicOriginal, reattachGraphicOriginal, relinkContentMedia, parseBucketObjectUrl, isErrorStub, RESTORE_BACKUP_PREFIX } from "./restore-graphic-original.js";

const STUB = Buffer.from(JSON.stringify({ error: { code: 404, message: "File not found: abc." } }, null, 2));
const png = () => sharp({ create: { width: 40, height: 30, channels: 3, background: "#c33" } }).png().toBuffer();
const URL_OF = (name) => `https://storage.googleapis.com/poetrypleasebucket/${encodeURIComponent(name)}`;

function fakeDeps({ graphic, objects = {}, drive = {} }) {
  const store = new Map(Object.entries(objects));
  const log = { writes: [], copies: [], updates: [] };
  return {
    log, store,
    deps: {
      getGraphic: async () => graphic,
      readObject: async (bucket, name) => store.get(name) ?? null,
      writeObject: async (bucket, name, buffer, mimeType) => { store.set(name, buffer); log.writes.push({ name, mimeType }); },
      copyObject: async (bucket, from, to) => { store.set(to, store.get(from)); log.copies.push({ from, to }); },
      fetchDrive: async (id) => { if (!drive[id]) throw new Error("drive_service_fetch_404"); return drive[id]; },
      updateGraphic: async (id, patch) => log.updates.push({ id, patch }),
      now: () => Date.parse("2026-11-14T12:00:00Z"),
    },
  };
}

test("parseBucketObjectUrl decodes the object name and rejects other hosts", () => {
  assert.deepEqual(parseBucketObjectUrl(URL_OF("A - B // C.jpg")), { bucket: "poetrypleasebucket", name: "A - B // C.jpg" });
  assert.deepEqual(parseBucketObjectUrl("https://storage.googleapis.com/poetrypleasebucket/Birthwrite%20//%20Mantswe.jpg"),
    { bucket: "poetrypleasebucket", name: "Birthwrite // Mantswe.jpg" });
  assert.equal(parseBucketObjectUrl("https://firebasestorage.googleapis.com/v0/b/x/o/y"), null);
  assert.equal(parseBucketObjectUrl("not a url"), null);
});

test("isErrorStub only matches small JSON error bodies", async () => {
  assert.equal(isErrorStub(STUB), true);
  assert.equal(isErrorStub(Buffer.alloc(0)), true);
  assert.equal(isErrorStub(await png()), false);
  assert.equal(isErrorStub(Buffer.from('{"ok":true}')), false);
});

test("a Drive error stub is backed up and replaced by the Drive copy, and the preview is requested", async () => {
  const image = await png();
  const name = "Guante - ALSA - Quote Image - Let those fireworks.png";
  const { deps, log, store } = fakeDeps({
    graphic: { imageUrl: URL_OF(name), driveLink: "old" }, objects: { [name]: STUB }, drive: { D1: image },
  });
  const result = await restoreGraphicOriginal({ id: "ALSA-QI-BREAK", driveFileId: "D1", oldDriveLink: "old", newDriveLink: "new" }, deps);
  assert.equal(result.status, "restored");
  assert.equal(result.replaced, "error_stub");
  assert.deepEqual(log.copies, [{ from: name, to: RESTORE_BACKUP_PREFIX + name }]);
  assert.deepEqual(log.writes, [{ name, mimeType: "image/png" }]);
  assert.equal(store.get(name), image);
  assert.deepEqual(log.updates, [{ id: "ALSA-QI-BREAK", patch: { displayPreviewRequestedAt: "2026-11-14T12:00:00.000Z", driveLink: "new" } }]);
});

test("a real image is never overwritten", async () => {
  const image = await png();
  const { deps, log } = fakeDeps({ graphic: { imageUrl: URL_OF("x.png") }, objects: { "x.png": image }, drive: { D1: image } });
  const result = await restoreGraphicOriginal({ id: "g", driveFileId: "D1" }, deps);
  assert.equal(result.status, "already_ok");
  assert.equal(log.writes.length + log.copies.length + log.updates.length, 0);
});

test("a missing object is filled from a same-image object under another name, without a backup", async () => {
  const image = await png();
  const { deps, log } = fakeDeps({ graphic: { imageUrl: URL_OF("Grief.jpg"), driveLink: "keep" }, objects: { "Grief .jpg": image } });
  const result = await restoreGraphicOriginal({ id: "g", copyFromObject: "Grief .jpg" }, deps);
  assert.equal(result.status, "restored");
  assert.equal(result.replaced, "missing");
  assert.deepEqual(log.copies, []);
  assert.deepEqual(log.updates[0].patch, { displayPreviewRequestedAt: "2026-11-14T12:00:00.000Z" });
});

test("dry run writes nothing; bad sources and changed driveLinks are left alone", async () => {
  const image = await png();
  let run = fakeDeps({ graphic: { imageUrl: URL_OF("a.png") }, drive: { D1: image } });
  assert.equal((await restoreGraphicOriginal({ id: "g", driveFileId: "D1" }, run.deps, { dryRun: true })).status, "would_restore");
  assert.equal(run.log.writes.length + run.log.updates.length, 0);

  run = fakeDeps({ graphic: { imageUrl: URL_OF("a.png") }, drive: { D1: Buffer.from("<html>folder</html>") } });
  await assert.rejects(restoreGraphicOriginal({ id: "g", driveFileId: "D1" }, run.deps));
  assert.equal(run.log.writes.length, 0);

  run = fakeDeps({ graphic: { imageUrl: URL_OF("a.png"), driveLink: "someone-changed-it" }, drive: { D1: image } });
  const result = await restoreGraphicOriginal({ id: "g", driveFileId: "D1", oldDriveLink: "old", newDriveLink: "new" }, run.deps);
  assert.equal(result.driveLinkUpdated, false);

  run = fakeDeps({ graphic: { imageUrl: "https://firebasestorage.googleapis.com/v0/b/x/o/y" }, drive: { D1: image } });
  assert.equal((await restoreGraphicOriginal({ id: "g", driveFileId: "D1" }, run.deps)).reason, "image_not_in_bucket");
});

test("fetch returns the verified bytes without writing; finish only proceeds once the object holds an image", async () => {
  const image = await png();
  const name = "a.png";
  const run = fakeDeps({ graphic: { imageUrl: URL_OF(name), driveLink: "old" }, objects: { [name]: STUB }, drive: { D1: image } });
  const item = { id: "g", driveFileId: "D1", oldDriveLink: "old", newDriveLink: "new" };

  const fetched = await restoreGraphicOriginal(item, run.deps, { mode: "fetch" });
  assert.equal(fetched.status, "fetched");
  assert.equal(fetched.backupObject, RESTORE_BACKUP_PREFIX + name);
  assert.deepEqual(Buffer.from(fetched.base64, "base64"), image);
  assert.equal(run.log.writes.length + run.log.copies.length + run.log.updates.length, 0);

  assert.equal((await restoreGraphicOriginal(item, run.deps, { mode: "finish" })).reason, "not_restored");
  assert.equal(run.log.updates.length, 0);

  run.store.set(name, image); // the caller wrote it
  const finished = await restoreGraphicOriginal(item, run.deps, { mode: "finish" });
  assert.equal(finished.status, "finished");
  assert.deepEqual(run.log.updates, [{ id: "g", patch: { displayPreviewRequestedAt: "2026-11-14T12:00:00.000Z", driveLink: "new" } }]);
});

function reattachDeps({ graphic, urls = {}, drive = {} }) {
  const log = { saves: [], updates: [] };
  return {
    log,
    deps: {
      getGraphic: async () => graphic,
      fetchUrl: async (url) => urls[url] ?? null,
      fetchDrive: async (id) => { if (!drive[id]) throw new Error("drive_service_fetch_404"); return drive[id]; },
      saveUpload: async ({ storagePath, mimeType }) => { log.saves.push({ storagePath, mimeType }); return `https://fb/${storagePath}`; },
      storageFolder: (id) => `content-library/graphics/${id.toLowerCase()}`,
      updateGraphic: async (id, patch) => log.updates.push({ id, patch }),
      now: () => Date.parse("2026-11-15T12:00:00Z"),
    },
  };
}

test("reattach saves the Drive image as a new upload when the hosted file is a web page", async () => {
  const image = await png();
  const old = "https://fb/old.jpg";
  const { deps, log } = reattachDeps({
    graphic: { imageUrl: old }, urls: { [old]: Buffer.from("<!doctype html><html></html>") }, drive: { D1: image },
  });
  const item = { id: "Drive-Folder-X", driveFileId: "D1", expectImageUrl: old };
  const dry = await reattachGraphicOriginal(item, deps, { dryRun: true });
  assert.equal(dry.status, "would_reattach");
  assert.equal(log.saves.length + log.updates.length, 0);
  const result = await reattachGraphicOriginal(item, deps);
  assert.equal(result.status, "reattached");
  const path = `content-library/graphics/drive-folder-x/${Date.parse("2026-11-15T12:00:00Z")}-restored.png`;
  assert.deepEqual(log.saves, [{ storagePath: path, mimeType: "image/png" }]);
  assert.deepEqual(log.updates, [{ id: "Drive-Folder-X", patch: {
    imageUrl: `https://fb/${path}`, imageUrlBeforeRestore: old, displayPreviewRequestedAt: "2026-11-15T12:00:00.000Z" } }]);
});

test("reattach leaves a graphic alone when its image changed or already works", async () => {
  const image = await png();
  const old = "https://fb/old.jpg";
  const changed = reattachDeps({ graphic: { imageUrl: "https://fb/new.png" }, drive: { D1: image } });
  assert.equal((await reattachGraphicOriginal({ id: "g", driveFileId: "D1", expectImageUrl: old }, changed.deps)).reason, "image_url_changed");
  const fine = reattachDeps({ graphic: { imageUrl: old }, urls: { [old]: image }, drive: { D1: image } });
  assert.equal((await reattachGraphicOriginal({ id: "g", driveFileId: "D1", expectImageUrl: old }, fine.deps)).status, "already_ok");
  assert.equal(changed.log.saves.length + fine.log.saves.length, 0);
});

test("reattach refuses Drive bytes that are not an image", async () => {
  const old = "https://fb/old.jpg";
  const { deps, log } = reattachDeps({ graphic: { imageUrl: old }, urls: { [old]: Buffer.from("<html>") }, drive: { D1: Buffer.from("<html>") } });
  await assert.rejects(reattachGraphicOriginal({ id: "g", driveFileId: "D1", expectImageUrl: old }, deps));
  assert.equal(log.saves.length + log.updates.length, 0);
});

function relinkDeps({ found, objects = {} }) {
  const log = { updates: [] };
  return {
    log,
    deps: {
      findContent: async () => found,
      headObject: async (_bucket, name) => objects[name] ?? null,
      updateContent: async (collection, docId, patch) => log.updates.push({ collection, docId, patch }),
      now: () => Date.parse("2026-12-01T12:00:00Z"),
    },
  };
}

test("relink points a sign-in-only image link at the same file's public URL", async () => {
  const old = "https://storage.cloud.google.com/poetrypleasebucket/TREF%20-%20INT%20-%20hi-03.jpg";
  const fresh = "https://storage.googleapis.com/poetrypleasebucket/TREF%20-%20INT%20-%20hi-03.jpg";
  const { deps, log } = relinkDeps({
    found: { collection: "graphics", docId: "g", data: { imageUrl: old } },
    objects: { "TREF - INT - hi-03.jpg": { contentType: "image/jpeg" } },
  });
  const item = { id: "g", expectUrl: old, newUrl: fresh };
  assert.equal((await relinkContentMedia(item, deps, { dryRun: true })).status, "would_relink");
  assert.equal(log.updates.length, 0);
  assert.equal((await relinkContentMedia(item, deps)).status, "relinked");
  assert.deepEqual(log.updates, [{ collection: "graphics", docId: "g", patch: {
    imageUrl: fresh,
    relinkedFrom: { field: "imageUrl", url: old, at: "2026-12-01T12:00:00.000Z" },
    displayPreviewRequestedAt: "2026-12-01T12:00:00.000Z",
  } }]);
});

test("relink updates a video's link without asking for an image preview", async () => {
  const old = "https://storage.googleapis.com/poetrypleasebucket/Meg%20Ford%20-%20Scream-Sings.mp4";
  const fresh = "https://storage.googleapis.com/poetrypleasebucket/Meg%20Ford%20-%20Scream_Sings.mp4";
  const { deps, log } = relinkDeps({
    found: { collection: "videos", docId: "v", data: { videoUrl: old } },
    objects: { "Meg Ford - Scream_Sings.mp4": { contentType: "video/mp4" } },
  });
  assert.equal((await relinkContentMedia({ id: "v", expectUrl: old, newUrl: fresh }, deps)).status, "relinked");
  assert.deepEqual(log.updates[0].patch, { videoUrl: fresh, relinkedFrom: { field: "videoUrl", url: old, at: "2026-12-01T12:00:00.000Z" } });
});

test("relink skips changed links, missing files, other buckets and non-media files", async () => {
  const old = "https://storage.cloud.google.com/poetrypleasebucket/a.jpg";
  const fresh = "https://storage.googleapis.com/poetrypleasebucket/a.jpg";
  const run = (data, objects, newUrl = fresh) => relinkContentMedia({ id: "g", expectUrl: old, newUrl },
    relinkDeps({ found: { collection: "graphics", docId: "g", data }, objects }).deps);
  assert.equal((await run({ imageUrl: "https://x/other.jpg" }, {})).reason, "url_changed");
  assert.equal((await run({ imageUrl: fresh }, {})).status, "already_ok");
  assert.equal((await run({ imageUrl: old }, {})).reason, "new_object_missing");
  assert.equal((await run({ imageUrl: old }, { "a.jpg": { contentType: "text/html" } })).reason, "new_object_not_media");
  assert.equal((await run({ imageUrl: old }, {}, "https://storage.googleapis.com/otherbucket/a.jpg")).reason, "new_url_not_in_bucket");
  assert.equal((await relinkContentMedia({ id: "g", expectUrl: old, newUrl: fresh }, relinkDeps({ found: null }).deps)).reason, "record_missing");
});
