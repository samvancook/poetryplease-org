// No approvals, imports or fuzzy/AI matching. Bind an existing approved PP excerpt
// only to its exact reviewed output, or to a verified transcript of that output.
import { createHash } from 'node:crypto';
import { captionFingerprint, toIso } from './weaver-readiness-certify.js';
export const CAPTION_TAG = 'weaver-auto-caption-certificate-v1';
export const hash = value => createHash('sha256').update(value).digest('hex');
const text = v => String(v ?? '').trim();
const fileId = v => text(v).match(/\/file\/d\/([\w-]+)/)?.[1] || '';
const held = reason => ({ reason });
// Punctuation is not spoken. Keep contractions and all lexical differences:
// "don't" is not "do not", "our" is not "out", and "3" is not "three".
const spokenWords = value => String(value ?? '').normalize('NFKC').toLowerCase().replaceAll('’',"'")
  .match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) || [];
const forbidden = r => r.catalogRetired === true || r.syntheticTest === true || r.hidden === true ||
  r.deleted === true || r.flagged === true || r.quarantined === true || r.excluded === true ||
  r.needsCorrection === true || text(r.maintenanceDuplicateOf) || text(r.maintenanceHiddenBy);

// The proof is a server-owned attestation, never a client-provided transcript.
// Its exact media digest/generation must still match the current verified copy.
export function matchOutputTranscript(proof, videoId, outputFileId, metadata, excerpt) {
  if (!proof || proof.status !== 'verified' || !text(proof.verifiedBy) || !toIso(proof.verifiedAt) ||
      proof.canonicalVideoId !== videoId || proof.outputFileId !== outputFileId ||
      proof.storageGeneration !== metadata.generation || proof.checksum !== metadata.md5Hash ||
      Number(proof.byteCount) !== Number(metadata.size) || !/^[a-f0-9]{64}$/.test(proof.outputSha256 || '') ||
      !text(proof.evidenceUrl) || !Array.isArray(proof.segments) || !proof.segments.length ||
      proof.segments.length > 10000 || !(proof.durationSeconds > 0)) return null;
  let previous = 0;
  for (const segment of proof.segments) {
    if (!Number.isFinite(segment.fromMs) || !Number.isFinite(segment.toMs) || segment.fromMs < previous ||
        segment.toMs <= segment.fromMs || segment.toMs > proof.durationSeconds * 1000 + 1000 ||
        typeof segment.text !== 'string') return null;
    previous = segment.toMs;
  }
  // Firestore maps have no field-order contract. Hash the defined segment shape,
  // rather than whichever property order the SDK happened to deserialize.
  const serialized = JSON.stringify(proof.segments.map(s => ({fromMs:s.fromMs,toMs:s.toMs,text:s.text})));
  if (hash(serialized) !== proof.transcriptSha256) return null;
  const parts = proof.segments.map(s => captionFingerprint(s.text));
  const transcript = parts.join(' '), needle = captionFingerprint(excerpt.excerpt);
  const wanted = spokenWords(excerpt.excerpt);
  if (!needle || !wanted.length) return null;
  const tokens = proof.segments.flatMap((s,segment) => spokenWords(s.text).map(word => ({word,segment})));
  const matches = [];
  for (let i=0; i<=tokens.length-wanted.length; i++) {
    if (wanted.every((word,j) => word === tokens[i+j].word)) matches.push(i);
  }
  if (matches.length !== 1) return null;
  const first = tokens[matches[0]].segment;
  const last = tokens[matches[0]+wanted.length-1].segment;
  return { url: proof.evidenceUrl, method: 'transcript_match_on_exact_output', matchedExactly: true,
    uniqueMatchesInOutput: 1, outputFileId, outputSha256: proof.outputSha256,
    durationSeconds: proof.durationSeconds, fromMs: proof.segments[first].fromMs,
    toMs: proof.segments[last].toMs, transcriptSha256: proof.transcriptSha256,
    captionFingerprintSha256: hash(needle), certifiedBy: CAPTION_TAG,
    // Preserve the old certificate shape when literal text also matches.
    ...(transcript.includes(needle) ? {} : { matchingRule:'exact_spoken_words_v1',
      matchedWordCount:wanted.length, captionWordsSha256:hash(wanted.join(' ')),
      transcriptWordsSha256:hash(tokens.map(t=>t.word).join(' ')) }) };
}

export function planCaptionCertification({ id, video, assets = [], excerpts = [], proof, metadata, now, validate }) {
  if (!video || video.sourceSystem !== 'weaver') return held('not_weaver');
  if (video.weaverReadinessBinding) return held('existing_binding_preserved');
  if (video.reviewOnly !== true) return held('already_visible');
  if (forbidden(video) || video.weaverPublicationRestricted === true || text(video.weaverReleaseStatus) ||
      text(video.autoReleaseUndoneBy)) return held('restricted_or_intentionally_hidden');
  if (!/^WEAVER-VV-[A-F0-9]{24}$/.test(id) || !text(video.sourceRecordId)) return held('invalid_video_identity');
  if (video.storageMode !== 'durable' || video.durableCopyStatus !== 'verified') return held('media_not_verified');
  const outputFileId = fileId(video.driveLink);
  if (!outputFileId || !metadata || Number(metadata.size) !== Number(video.durableByteCount) ||
      metadata.md5Hash !== video.durableChecksum || !/^\d+$/.test(metadata.generation || '')) return held('storage_version_mismatch');
  const matches = assets.filter(a => a.data.assetType === 'library_video' && a.data.status === 'verified' &&
    a.data.contentDocId === id && a.data.contentCollection === 'videos' && a.data.sourceRecordId === video.sourceRecordId &&
    a.data.storagePath === video.durableStoragePath && a.data.fileSize === video.durableByteCount &&
    a.data.checksum === video.durableChecksum && fileId(a.data.sourceUrl) === outputFileId);
  if (matches.length !== 1) return held('verified_asset_missing_or_ambiguous');
  const asset = matches[0];
  const selected = new Set(video.weaverSelectedExcerptRecordIds || []);
  const approved = excerpts.filter(e => e.data.sourceSystem === 'weaver' && e.data.sourceContentId === id &&
    selected.has(e.data.sourceRecordId) && toIso(e.data.approvedAt) && !forbidden(e.data) &&
    captionFingerprint(e.data.author) === captionFingerprint(video.author) &&
    captionFingerprint(e.data.poem || e.data.title) === captionFingerprint(video.title) && text(e.data.excerpt))
    .sort((a,b) => toIso(a.data.approvedAt).localeCompare(toIso(b.data.approvedAt)) || a.id.localeCompare(b.id));
  if (!approved.length) return held('waiting_for_approved_caption');
  for (const excerpt of approved) {
    const e = excerpt.data;
    const evidence = e.sourceVideoFileId === outputFileId
      ? { url: `https://console.firebase.google.com/project/poetry-please/firestore/databases/poetrypleasedatabase/data/~2Fexcerpts~2F${encodeURIComponent(excerpt.id)}`,
        method: 'existing_approval_on_exact_output', certifiedBy: CAPTION_TAG }
      : matchOutputTranscript(proof, id, outputFileId, metadata, e);
    if (!evidence) continue;
    const fingerprint = captionFingerprint(e.excerpt);
    const binding = { schemaVersion:'1', mediaKind:'durable_copy', canonicalVideoId:id,
      sourceRecordId:video.sourceRecordId, assetId:asset.id, canonicalExcerptId:excerpt.id,
      approvedSourceRecordId:e.sourceRecordId, approvedAt:toIso(e.approvedAt), author:e.author,
      poem:e.poem || e.title, fingerprint, approvedTextHash:hash(fingerprint), outputFileId,
      storagePath:asset.data.storagePath, byteCount:asset.data.fileSize, checksum:asset.data.checksum,
      storageGeneration:metadata.generation,
      renditionUpdatedAt:toIso(asset.data.updatedAt || asset.data.createdAt), certifiedAt:now, evidence };
    if (!validate(id, video, binding, asset.data, e, new Date(now), metadata)) continue;
    return { binding, excerptId:excerpt.id, assetId:asset.id };
  }
  return held('needs_exact_output_caption_evidence');
}

export function videoNeedsCaptionCheck(before, after) {
  if (!after || after.sourceSystem !== 'weaver' || after.reviewOnly !== true || after.weaverReadinessBinding) return false;
  if (!before) return true;
  return ['durableCopyStatus','durableChecksum','durableStoragePath','durableByteCount','driveLink',
    'weaverSelectedExcerptRecordIds','sourceRecordId','title','author'].some(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
}
