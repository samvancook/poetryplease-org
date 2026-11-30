// Helpers for loading an INT (interior photo) set straight from its Drive
// folder and the season's "INT Photo Request" sheet tab, so staff no longer
// copy file names and links into the sheet by hand before importing.

function clean(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export function driveFolderIdFromLink(link = "") {
  const raw = clean(link);
  const match = raw.match(/\/folders\/([A-Za-z0-9_-]+)/);
  if (match) return match[1];
  return /^[A-Za-z0-9_-]{20,}$/.test(raw) ? raw : "";
}

export function spreadsheetIdFromLink(link = "") {
  const raw = clean(link);
  const match = raw.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
  if (match) return match[1];
  return /^[A-Za-z0-9_-]{30,}$/.test(raw) ? raw : "";
}

// "Florence - UN - INT" -> "UN"
export function shortenerFromIntFolderName(name = "") {
  const parts = clean(name).split(/\s+-\s+/);
  const intIndex = parts.findIndex((part) => /^INT$/i.test(part));
  if (intIndex > 0) return parts[intIndex - 1].toUpperCase();
  return "";
}

// "UN - INT - hi-09.jpg" -> 9; null when the name has no trailing number.
export function intPhotoNumber(fileName = "") {
  const base = clean(fileName).replace(/\.[a-z0-9]+$/i, "");
  const match = base.match(/(\d+)\s*$/);
  return match ? Number(match[1]) : null;
}

export function isIntPhotoFile(file = {}) {
  const name = clean(file.name);
  const mime = clean(file.mimeType).toLowerCase();
  if (!mime.startsWith("image/")) return false;
  if (/(^|[\s-])COV([\s-]|$)/i.test(name)) return false;
  return /(^|[\s-])INT([\s-]|$)/i.test(name);
}

const HEADER_KEYS = {
  title: ["poem title", "title"],
  lineNote: ["first line/last line", "first line / last line"],
  pageScope: ["full page or excerpt"],
  pageNumber: ["page number", "page"],
  fileName: ["file name", "filename"],
  driveLink: ["drive link", "link"],
};

function headerIndexes(header = []) {
  const keys = header.map((cell) => clean(cell).toLowerCase());
  const out = {};
  for (const [field, names] of Object.entries(HEADER_KEYS)) {
    out[field] = keys.findIndex((key) => names.includes(key));
  }
  return out;
}

function cell(row, index) {
  return index >= 0 ? clean(row[index]) : "";
}

// files: [{ id, name, mimeType }] from the Drive folder.
// values: the sheet tab's rows, header first (Sheets API values array).
// Pairs photo N with request row N (numbering from the file name), unless the
// sheet already names the file in its File Name column, which then wins.
export function pairIntPhotosWithRequestRows({ files = [], values = [] } = {}) {
  const warnings = [];
  const photos = files
    .filter(isIntPhotoFile)
    .map((file) => ({ id: clean(file.id), name: clean(file.name), number: intPhotoNumber(file.name) }))
    .sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.name.localeCompare(b.name));
  const skippedFiles = files
    .filter((file) => !isIntPhotoFile(file))
    .map((file) => clean(file.name));

  const unnumbered = photos.filter((photo) => photo.number == null);
  if (unnumbered.length) warnings.push(`${unnumbered.length} photo${unnumbered.length === 1 ? "" : "s"} have no number in the file name: ${unnumbered.map((p) => p.name).join(", ")}`);
  const seen = new Map();
  for (const photo of photos) {
    if (photo.number == null) continue;
    if (seen.has(photo.number)) warnings.push(`Two photos share number ${photo.number}: ${seen.get(photo.number)} and ${photo.name}`);
    else seen.set(photo.number, photo.name);
  }
  const numbers = [...seen.keys()].sort((a, b) => a - b);
  const missing = [];
  for (let n = 1; numbers.length && n <= numbers[numbers.length - 1]; n += 1) {
    if (!seen.has(n)) missing.push(n);
  }
  if (missing.length) warnings.push(`Photo number${missing.length === 1 ? "" : "s"} missing from the folder: ${missing.join(", ")}`);

  const [header = [], ...body] = Array.isArray(values) ? values : [];
  const idx = headerIndexes(header);
  if (idx.title < 0) warnings.push("The sheet tab has no \"Poem Title\" column.");
  const requestRows = body
    .map((row, i) => ({
      sheetRow: i + 2,
      title: cell(row, idx.title),
      lineNote: cell(row, idx.lineNote),
      pageScope: cell(row, idx.pageScope),
      pageNumber: cell(row, idx.pageNumber),
      sheetFileName: cell(row, idx.fileName),
      sheetDriveLink: cell(row, idx.driveLink),
    }))
    .filter((row) => row.title);

  if (photos.length !== requestRows.length) {
    warnings.push(`The folder has ${photos.length} INT photo${photos.length === 1 ? "" : "s"} but the sheet tab has ${requestRows.length} row${requestRows.length === 1 ? "" : "s"}. Check which photo goes with which poem before importing.`);
  }

  const byName = new Map(photos.map((photo) => [photo.name.toLowerCase(), photo]));
  const used = new Set();
  const assigned = requestRows.map((row) => {
    const named = row.sheetFileName ? byName.get(row.sheetFileName.toLowerCase()) : null;
    if (named) used.add(named.id);
    return { row, photo: named || null, pairedBy: named ? "sheet file name" : "" };
  });
  const remaining = photos.filter((photo) => !used.has(photo.id));
  for (const entry of assigned) {
    if (entry.photo) continue;
    const next = remaining.shift();
    if (!next) break;
    entry.photo = next;
    entry.pairedBy = "order";
  }
  if (remaining.length) warnings.push(`Not matched to a sheet row: ${remaining.map((p) => p.name).join(", ")}`);

  const rows = assigned
    .filter((entry) => entry.photo)
    .map(({ row, photo, pairedBy }) => ({
      sheetRow: row.sheetRow,
      title: row.title,
      lineNote: row.lineNote,
      pageScope: row.pageScope,
      pageNumber: row.pageNumber,
      fileName: photo.name,
      driveLink: `https://drive.google.com/file/d/${photo.id}/view?usp=drivesdk`,
      pairedBy,
    }));
  const unpaired = assigned.filter((entry) => !entry.photo).map((entry) => `row ${entry.row.sheetRow} (${entry.row.title})`);
  if (unpaired.length) warnings.push(`No photo for sheet ${unpaired.join(", ")}`);
  return { rows, warnings, skippedFiles };
}

function exifOrientation(buf, start, length) {
  try {
    if (buf.toString("ascii", start, start + 4) !== "Exif") return 0;
    const tiff = start + 6;
    const little = buf.toString("ascii", tiff, tiff + 2) === "II";
    const u16 = (at) => (little ? buf.readUInt16LE(at) : buf.readUInt16BE(at));
    const u32 = (at) => (little ? buf.readUInt32LE(at) : buf.readUInt32BE(at));
    const ifd = tiff + u32(tiff + 4);
    const count = u16(ifd);
    for (let i = 0; i < count; i += 1) {
      const entry = ifd + 2 + i * 12;
      if (entry + 12 > start + length) break;
      if (u16(entry) === 0x0112) return u16(entry + 8);
    }
  } catch (_err) {}
  return 0;
}

// Reads width/height (as displayed) from the start of a JPEG, PNG or WebP file.
export function imageDimensionsFromBuffer(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    let orientation = 1;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) { offset += 1; continue; }
      const marker = buf[offset + 1];
      if (marker === 0xff) { offset += 1; continue; }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { offset += 2; continue; }
      const length = buf.readUInt16BE(offset + 2);
      if (marker === 0xe1) orientation = exifOrientation(buf, offset + 4, length - 2) || orientation;
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSof) {
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        // EXIF orientations 5-8 mean the photo displays rotated a quarter turn.
        return orientation >= 5 && orientation <= 8 ? { width: height, height: width } : { width, height };
      }
      offset += 2 + length;
    }
    return null;
  }
  if (buf.length >= 30 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (chunk === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = buf.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }
  return null;
}

// INT photos are posted at 4:5 (for example 1080x1350).
export function isFourByFive({ width = 0, height = 0 } = {}) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (!w || !h) return null;
  return Math.abs(w - h * 0.8) <= Math.max(2, h * 0.002);
}
