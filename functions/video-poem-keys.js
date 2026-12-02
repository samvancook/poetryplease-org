// Pure helpers for backfill_video_poem_keys.js (handoff 2026-12-01, piece B).
export const VIDEO_POEM_KEY_TAG = "video-poem-keys-2026-12-02";
export const VIDEO_POEM_KEY_SOURCE = "catalog_run_history_2026-11-20";

export function validPlanItem(item) {
  return !!item && typeof item.id === "string" && item.id.length > 0
    && /^[A-Za-z0-9_-]{11}$/.test(String(item.youtubeId || ""))
    && /^BPP-\d{5}$/.test(String(item.poemKey || ""));
}

// Decide whether one live video doc may get the planned key. Never overwrites a key.
export function planVideoPoemKey(data, item) {
  if (!data) return { reason: "missing" };
  if (String(data.imageType || "").toUpperCase() !== "YT") return { reason: "not_youtube" };
  if (String(data.youtubeId || "").trim() !== item.youtubeId) return { reason: "youtube_id_changed" };
  const current = String(data.poemKey || "").trim();
  if (current === item.poemKey) return { reason: "already_has_key" };
  if (current) return { reason: "has_other_key" };
  return { fields: { poemKey: item.poemKey, poemKeySource: VIDEO_POEM_KEY_SOURCE, poemKeyAttachedBy: VIDEO_POEM_KEY_TAG } };
}

// Undo only what this job wrote, and only while the key is still the one it wrote.
export function planVideoPoemKeyUndo(data) {
  if (!data || data.poemKeyAttachedBy !== VIDEO_POEM_KEY_TAG) return { reason: "not_tagged" };
  if (data.poemKeySource !== VIDEO_POEM_KEY_SOURCE) return { reason: "key_changed_since" };
  return { remove: ["poemKey", "poemKeySource", "poemKeyAttachedBy", "poemKeyAttachedAt"] };
}
