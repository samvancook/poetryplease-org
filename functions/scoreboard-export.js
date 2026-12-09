// Scoreboard Sheet export columns for multi-card graphics (handoff 2026-12-03,
// Codex follow-up 2026-12-07). A card set is one row: cardCount plus one line
// per card, in order, with its hosted Poetry Please copy and its source upload.
// A card without a hosted copy says so instead of being skipped.

export const CARD_EXPORT_HEADERS = ["cardCount", "cardLinks", "cardSources"];

const HOSTED = /^https:\/\/(firebasestorage\.googleapis\.com|storage\.googleapis\.com)\//i;

export function cardExportFields(assetSet) {
  const cards = Array.isArray(assetSet)
    ? assetSet.filter((card) => card && typeof card === "object").slice().sort((a, b) => (a.index || 0) - (b.index || 0))
    : [];
  if (!cards.length) return { cardCount: 1, cardLinks: "", cardSources: "", cardsMissingHosted: 0 };
  let missing = 0;
  const links = cards.map((card, i) => {
    const n = card.index || i + 1;
    const hosted = String(card.assetPreviewUrl || "").trim();
    if (!HOSTED.test(hosted)) { missing += 1; return `${n}: MISSING hosted copy`; }
    return `${n}: ${hosted}`;
  });
  const sources = cards.map((card, i) => {
    const n = card.index || i + 1;
    const source = String(card.assetUrl || "").trim() || (card.assetFileId ? `drive:${card.assetFileId}` : "");
    return `${n}: ${source || "unknown source"}`;
  });
  return { cardCount: cards.length, cardLinks: links.join("\n"), cardSources: sources.join("\n"), cardsMissingHosted: missing };
}

// Fresh stored metadata wins over the (possibly stale) scoreboard row, so a
// repaired graphic exports its current hosted copy.
export function enrichExportRow(row = {}, fresh = null) {
  if (!fresh) return { ...row, ...cardExportFields(null), cardCount: row.cardCount || 1 };
  const pick = (key) => fresh[key] || row?.[key] || "";
  return {
    ...row,
    cloudLink: pick("cloudLink"),
    driveLink: pick("driveLink"),
    sourceFolderLink: pick("sourceFolderLink"),
    sourceFileName: pick("sourceFileName"),
    fileLink: pick("fileLink"),
    ...cardExportFields(fresh.assetSet),
  };
}
