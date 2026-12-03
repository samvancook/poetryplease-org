// Puts a graphic's original image back where its imageUrl already points.
//
// About 650 quote images show nothing because the object their imageUrl names
// in the poetrypleasebucket bucket is either missing or a 342-byte Drive
// "File not found" error saved in place of the image (an April copy ran after
// January's Drive cleanup had deleted the file it was copying). The surviving
// Drive copy, or a same-image object saved under a slightly different name,
// is written to exactly that object name, so no URL in Firestore changes.
//
// Safety rules:
// - Never overwrites a real image. Only a missing object or a small JSON
//   error stub is replaced, and the stub is first copied to RESTORE_BACKUP_PREFIX.
// - The new bytes must decode as a single image (sharp), else nothing is written.
// - The only Firestore writes are driveLink (when the plan gives one and the
//   graphic still has the old one) and displayPreviewRequestedAt, which asks
//   the preview builder to try again.
// - reattachGraphicOriginal (below) is the one exception: for a hosted upload
//   that is not an image at all it writes a new upload and changes imageUrl,
//   keeping the old URL in imageUrlBeforeRestore.
import sharp from "sharp";

export const RESTORE_BUCKET = "poetrypleasebucket";
export const RESTORE_BACKUP_PREFIX = "_restore-backup/2026-11-14/";
export const RESTORE_MAX_ITEMS = 6;
const STUB_MAX_BYTES = 4096;

// "https://storage.googleapis.com/<bucket>/<object>" -> { bucket, name }.
export function parseBucketObjectUrl(value) {
  let url;
  try { url = new URL(String(value)); } catch { return null; }
  if (url.protocol !== "https:" || url.hostname !== "storage.googleapis.com") return null;
  const raw = url.pathname.replace(/^\//, "");
  const slash = raw.indexOf("/");
  if (slash < 1) return null;
  const bucket = raw.slice(0, slash);
  let name;
  try { name = decodeURIComponent(raw.slice(slash + 1)); } catch { return null; }
  if (!name) return null;
  return { bucket, name };
}

// True for the small JSON error bodies saved where an image should be.
export function isErrorStub(buffer) {
  if (!buffer || buffer.length === 0) return true;
  if (buffer.length > STUB_MAX_BYTES) return false;
  const text = buffer.toString("utf8").trim();
  if (!text.startsWith("{")) return false;
  try { return typeof JSON.parse(text)?.error === "object"; } catch { return false; }
}

const MIME_BY_FORMAT = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

// Returns the image's mime type, or throws when the bytes are not one image.
export async function verifyImage(buffer) {
  const meta = await sharp(buffer, { limitInputPixels: 100_000_000 }).metadata();
  const mimeType = MIME_BY_FORMAT[meta.format];
  if (!mimeType || !meta.width || !meta.height) throw new Error("restore_source_not_an_image");
  return mimeType;
}

// item: { id, driveFileId?, copyFromObject?, oldDriveLink?, newDriveLink? }
// deps: {
//   getGraphic(id) -> data | null,
//   readObject(bucket, name) -> Buffer | null (null when missing),
//   writeObject(bucket, name, buffer, mimeType),
//   copyObject(bucket, from, to),
//   fetchDrive(fileId) -> Buffer,
//   updateGraphic(id, patch),
//   now() -> ms
// }
// mode:
//   "restore"  write here (needs storage.objects.create on the bucket)
//   "dryRun"   report what would happen, write nothing
//   "fetch"    like dryRun, plus the verified source bytes as base64, so a
//              caller that can write the bucket does the write
//   "finish"   after such a write: confirm the object now holds an image,
//              then update driveLink and ask for a preview
// Returns { id, status, ... }. status: restored | would_restore | fetched |
// finished | already_ok | skipped
export async function restoreGraphicOriginal(item, deps, { dryRun = false, mode = dryRun ? "dryRun" : "restore" } = {}) {
  const id = String(item?.id || "");
  const data = await deps.getGraphic(id);
  if (!data) return { id, status: "skipped", reason: "graphic_missing" };
  const target = parseBucketObjectUrl(data.imageUrl);
  if (!target || target.bucket !== RESTORE_BUCKET) return { id, status: "skipped", reason: "image_not_in_bucket" };

  const current = await deps.readObject(target.bucket, target.name);
  if (mode === "finish") {
    if (!current || isErrorStub(current)) return { id, status: "skipped", reason: "not_restored", object: target.name };
    await verifyImage(current);
    const patch = requestPatch(item, data, deps);
    await deps.updateGraphic(id, patch);
    return { id, status: "finished", object: target.name, driveLinkUpdated: !!patch.driveLink };
  }

  if (!item.driveFileId && !item.copyFromObject) return { id, status: "skipped", reason: "no_source" };
  if (current && !isErrorStub(current)) return { id, status: "already_ok", object: target.name };

  let source;
  if (item.copyFromObject) {
    if (item.copyFromObject === target.name) return { id, status: "skipped", reason: "copy_onto_itself" };
    source = await deps.readObject(target.bucket, item.copyFromObject);
    if (!source || isErrorStub(source)) return { id, status: "skipped", reason: "copy_source_missing" };
  } else {
    source = await deps.fetchDrive(item.driveFileId);
  }
  const mimeType = await verifyImage(source);
  const plan = { id, bucket: target.bucket, object: target.name, replaced: current ? "error_stub" : "missing", bytes: source.length, mimeType,
    backupObject: current ? RESTORE_BACKUP_PREFIX + target.name : null,
    from: item.copyFromObject ? `bucket:${item.copyFromObject}` : `drive:${item.driveFileId}` };
  if (mode === "dryRun") return { ...plan, status: "would_restore" };
  if (mode === "fetch") return { ...plan, status: "fetched", base64: source.toString("base64") };

  if (current) await deps.copyObject(target.bucket, target.name, RESTORE_BACKUP_PREFIX + target.name);
  await deps.writeObject(target.bucket, target.name, source, mimeType);
  const patch = requestPatch(item, data, deps);
  await deps.updateGraphic(id, patch);
  return { ...plan, status: "restored", driveLinkUpdated: !!patch.driveLink };
}

function requestPatch(item, data, deps) {
  const patch = { displayPreviewRequestedAt: new Date(deps.now()).toISOString() };
  if (item.newDriveLink && item.oldDriveLink && data.driveLink === item.oldDriveLink) patch.driveLink = item.newDriveLink;
  return patch;
}

const EXTENSION_BY_MIME = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

// For a graphic whose imageUrl is a hosted upload that is not an image at all
// (for example a Google sign-in page saved when a Drive link was imported),
// saves the Drive image as a new upload and points imageUrl at it. The old
// object is left in place and its URL is kept in imageUrlBeforeRestore, so the
// change can be undone.
// item: { id, driveFileId, expectImageUrl } (expectImageUrl must equal the
//   graphic's current imageUrl, so nothing changed since the plan was made)
// deps: { getGraphic, fetchUrl(url) -> Buffer | null, fetchDrive,
//   saveUpload({ storagePath, mimeType, buffer }) -> publicUrl,
//   storageFolder(id) -> "content-library/graphics/<folder>", updateGraphic, now }
// Returns { id, status, ... }. status: reattached | would_reattach | already_ok | skipped
export async function reattachGraphicOriginal(item, deps, { dryRun = false } = {}) {
  const id = String(item?.id || "");
  const data = await deps.getGraphic(id);
  if (!data) return { id, status: "skipped", reason: "graphic_missing" };
  if (!item.driveFileId || !item.expectImageUrl) return { id, status: "skipped", reason: "incomplete_item" };
  const oldUrl = String(data.imageUrl || "");
  if (oldUrl !== item.expectImageUrl) return { id, status: "skipped", reason: "image_url_changed" };

  const current = await deps.fetchUrl(oldUrl);
  if (current) {
    const isImage = await verifyImage(current).then(() => true, () => false);
    if (isImage) return { id, status: "already_ok" };
  }

  const source = await deps.fetchDrive(item.driveFileId);
  const mimeType = await verifyImage(source);
  const storagePath = `${deps.storageFolder(id)}/${deps.now()}-restored.${EXTENSION_BY_MIME[mimeType]}`;
  const plan = { id, from: `drive:${item.driveFileId}`, bytes: source.length, mimeType, storagePath,
    replacedBytes: current ? current.length : 0 };
  if (dryRun) return { ...plan, status: "would_reattach" };

  const publicUrl = await deps.saveUpload({ storagePath, mimeType, buffer: source });
  await deps.updateGraphic(id, {
    imageUrl: publicUrl,
    imageUrlBeforeRestore: oldUrl,
    displayPreviewRequestedAt: new Date(deps.now()).toISOString(),
  });
  return { ...plan, status: "reattached", imageUrl: publicUrl };
}

const MEDIA_URL_FIELDS = ["imageUrl", "videoUrl", "url"];

// For a record whose media link points somewhere visitors can't load it (a
// sign-in-only storage.cloud.google.com link, or a bucket name that is off by
// a character) while the same file sits in the bucket under a public URL:
// points the link at that public URL. Nothing is copied or deleted, and the
// old link is kept in relinkedFrom so the change can be undone.
// item: { id, expectUrl, newUrl } (expectUrl must be the record's current link)
// deps: { findContent(id) -> { collection, docId, data } | null,
//   headObject(bucket, name) -> { contentType } | null (null when missing),
//   updateContent(collection, docId, patch), now }
// Returns { id, status, ... }. status: relinked | would_relink | already_ok | skipped
export async function relinkContentMedia(item, deps, { dryRun = false } = {}) {
  const id = String(item?.id || "");
  const found = await deps.findContent(id);
  if (!found) return { id, status: "skipped", reason: "record_missing" };
  const { collection, docId, data } = found;
  if (MEDIA_URL_FIELDS.some((f) => data[f] && data[f] === item.newUrl)) return { id, status: "already_ok" };
  const field = MEDIA_URL_FIELDS.find((f) => data[f] && data[f] === item.expectUrl);
  if (!field) return { id, status: "skipped", reason: "url_changed" };
  const target = parseBucketObjectUrl(item.newUrl);
  if (!target || target.bucket !== RESTORE_BUCKET) return { id, status: "skipped", reason: "new_url_not_in_bucket" };
  const head = await deps.headObject(target.bucket, target.name);
  if (!head) return { id, status: "skipped", reason: "new_object_missing", object: target.name };
  const contentType = String(head.contentType || "");
  const isImage = contentType.startsWith("image/");
  if (!isImage && !contentType.startsWith("video/")) return { id, status: "skipped", reason: "new_object_not_media", contentType };
  const plan = { id, collection, field, object: target.name, contentType };
  if (dryRun) return { ...plan, status: "would_relink" };
  const at = new Date(deps.now()).toISOString();
  const patch = { [field]: item.newUrl, relinkedFrom: { field, url: item.expectUrl, at } };
  if (isImage && collection === "graphics") patch.displayPreviewRequestedAt = at;
  await deps.updateContent(collection, docId, patch);
  return { ...plan, status: "relinked" };
}
