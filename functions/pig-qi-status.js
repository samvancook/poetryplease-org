import { createHash } from 'node:crypto';

export const QI_STATUS_BATCH_LIMIT = 50;
export const QI_STATUS_READ_LIMIT = 500;
const label = value => String(value ?? '').normalize('NFKC').replace(/\s+/gu, ' ').trim().toLowerCase();
export const qiText = value => String(value ?? '').normalize('NFKC').replace(/\s+/gu, ' ').trim();
export const qiTextHash = value => createHash('sha256').update(qiText(value)).digest('hex');
const signature = row => JSON.stringify([label(row.author), label(row.book), label(row.title ?? row.poemTitle)]);
const ids = row => [row.id, row.contentId, row.imageId].filter(Boolean);
const isQI = row => String(row.imageType ?? '').toUpperCase() === 'QI';
const complete = row => !!label(row.author) && !!label(row.title ?? row.poemTitle) && typeof row.book === 'string';

export function validateQiCandidates(value) {
  if (!Array.isArray(value) || !value.length || value.length > QI_STATUS_BATCH_LIMIT) {
    throw new Error('candidates_must_contain_1_to_50_items');
  }
  return value.map((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('invalid_candidate');
    for (const key of ['sourceRecordId', 'author', 'book', 'title', 'poemTitle', 'text', 'textHash']) {
      if (row[key] != null && (typeof row[key] !== 'string' || row[key].length > (key === 'text' ? 16000 : 1000))) {
        throw new Error('invalid_candidate_' + key);
      }
    }
    if (row.textHash && !/^[a-f0-9]{64}$/i.test(row.textHash)) throw new Error('invalid_text_hash');
    const text = qiText(row.text);
    if (text && row.textHash && qiTextHash(text) !== row.textHash.toLowerCase()) throw new Error('text_hash_mismatch');
    return { ...row, index, text, textHash: text ? qiTextHash(text) : String(row.textHash || '').toLowerCase() };
  });
}

// Snapshot reads are shared with the existing content cache. Only candidate
// graphics are re-read from Firestore; neither ranking nor a collection scan is used.
export function createQiStatusHandler({ readSnapshot, readGraphics, readGeneration, readFlaggedIds, now = Date.now }) {
  return async (req, res) => {
    let candidates;
    try { candidates = validateQiCandidates(req.body?.candidates); }
    catch (error) { return res.status(400).json({ error: error.message }); }
    res.set('Cache-Control', 'private, no-store');
    try {
      const generation = await readGeneration();
      const [snapshot, flaggedIds] = await Promise.all([readSnapshot(), readFlaggedIds()]);
      const graphics = snapshot.filter(isQI);
      const unscoped = graphics.some(row => !complete(row));
      const groups = new Map();
      for (const row of graphics) {
        const key = signature(row);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
      }
      const selected = new Map();
      for (const candidate of candidates) {
        // An existing exact excerpt ID can supply missing text, never a poem ID.
        if (!candidate.textHash && candidate.sourceRecordId) {
          const rows = snapshot.filter(row => row.imageType === 'EXC' && ids(row).includes(candidate.sourceRecordId));
          if (rows.length === 1 && complete(candidate) && signature(rows[0]) === signature(candidate) && qiText(rows[0].excerpt)) {
            candidate.textHash = qiTextHash(rows[0].excerpt);
          }
        }
        if (!complete(candidate) || !candidate.textHash) continue;
        for (const graphic of groups.get(signature(candidate)) || []) selected.set(graphic.id || graphic.contentId || graphic.imageId, graphic);
      }
      if (selected.size > QI_STATUS_READ_LIMIT) return res.status(422).json({ error: 'candidate_graphic_read_limit', limit: QI_STATUS_READ_LIMIT });
      const fresh = selected.size ? await readGraphics([...selected.keys()]) : [];
      const byId = new Map(fresh.map(row => [row.id, row]));
      const rows = candidates.map(candidate => {
        const result = { index: candidate.index, sourceRecordId: candidate.sourceRecordId || '', textHash: candidate.textHash || '', status: 'unknown', reason: 'insufficient_exact_identity', matches: [] };
        if (!complete(candidate) || !candidate.textHash) return result;
        let uncertain = unscoped;
        for (const graphic of groups.get(signature(candidate)) || []) {
          const raw = byId.get(graphic.id || graphic.contentId || graphic.imageId);
          if (!raw || !isQI(raw) || signature(raw) !== signature(candidate)) { uncertain = true; continue; }
          const sourceText = qiText(raw.sourceText || raw.excerpt || '');
          if (!sourceText) { uncertain = true; continue; }
          if (qiTextHash(sourceText) !== candidate.textHash) continue;
          const imageId = raw.imageId || raw.imageID || raw.id;
          const inactive = raw.catalogRetired === true || raw.syntheticTest === true || raw.reviewOnly === true
            || raw.hidden === true || raw.deleted === true || !!raw.maintenanceDuplicateOf
            || raw.flagged === true || raw.quarantined === true || flaggedIds.has(label(imageId))
            || ['rejected', 'retired', 'deleted', 'pending', 'quarantined'].includes(label(raw.status));
          const imageUrl = String(raw.imageUrl || raw.cloudLink || '');
          const cardsReady = !Array.isArray(raw.assetSet) || raw.assetSet.every(card => /^https:\/\//i.test(String(card.assetPreviewUrl || card.assetUrl || '')));
          const assetReady = /^https:\/\//i.test(imageUrl) && cardsReady && !['pending', 'failed', 'copying', 'quarantined'].includes(label(raw.mediaStatus));
          const approvalStatus = raw.approved === true || raw.approvedAt || label(raw.graphicsQcDecision) === 'approved'
            ? 'approved' : raw.sourceCompletionId && label(raw.sourceSystem) === 'weaver' ? 'weaver_completed_import' : 'not_recorded';
          const eligible = !inactive && assetReady && approvalStatus !== 'not_recorded';
          if (!eligible) uncertain = true;
          result.matches.push({ imageId, contentId: raw.id, sourceRecordId: raw.sourceRecordId || '',
            sourceCompletionId: raw.sourceCompletionId || '', matchedBy: 'metadata_and_full_text_sha256',
            textHash: qiTextHash(sourceText), approvalStatus, assetStatus: assetReady ? 'available' : 'unavailable',
            active: !inactive, eligible, imageUrl, driveLink: raw.driveLink || '' });
        }
        if (result.matches.some(row => row.eligible)) return { ...result, status: 'confirmed_QI', reason: 'exact_current_graphic' };
        return { ...result, status: uncertain ? 'unknown' : 'confirmed_no_QI', reason: uncertain ? 'legacy_or_inactive_evidence' : 'no_exact_graphic_in_current_snapshot' };
      });
      if (await readGeneration() !== generation) return res.status(503).json({ error: 'qi_status_changed_during_read', retryable: true });
      return res.json({ schemaVersion: '1', checkedAt: new Date(now()).toISOString(), generation, normalization: 'NFKC; whitespace collapsed; text case and punctuation preserved; SHA-256 UTF-8', count: rows.length, rows });
    } catch (error) {
      console.error('P.I.G. exact QI status read failed', error?.message);
      return res.status(503).json({ error: 'qi_status_read_failed', retryable: true });
    }
  };
}
