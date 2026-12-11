import { CAPTION_TAG, hash, planCaptionCertification } from './weaver-caption-certification.js';

// All source documents are read again inside the writing transaction. No import,
// approval, review/excerpt edit, visibility write or existing-certificate replacement.
export function createCaptionWorker({ db, bucket, validate, now = () => new Date().toISOString() }) {
  return async function certify(id, { apply = true } = {}) {
    if (!/^WEAVER-VV-[A-F0-9]{24}$/.test(id || '')) return { reason:'invalid_video_id' };
    return db.runTransaction(async tx => {
      const ref = db.collection('videos').doc(id), videoDoc = await tx.get(ref);
      if (!videoDoc.exists) return { id, reason:'video_missing' };
      const video = videoDoc.data();
      if (video.weaverReadinessBinding) return { id, reason:'existing_binding_preserved' };
      const [assets, excerpts, proofDoc] = await Promise.all([
        tx.get(db.collection('contentAssets').where('contentDocId','==',id).limit(101)),
        tx.get(db.collection('excerpts').where('sourceContentId','==',id).limit(101)),
        tx.get(db.collection('weaverCaptionOutputEvidence').doc(id)),
      ]);
      if (assets.size > 100 || excerpts.size > 100) return { id, reason:'candidate_limit_exceeded' };
      let metadata = null;
      if (video.durableStoragePath) {
        try { [metadata] = await bucket.file(video.durableStoragePath).getMetadata(); }
        catch (error) { if (Number(error.code) !== 404) throw error; }
      }
      const plan = planCaptionCertification({ id, video,
        assets:assets.docs.map(d => ({ id:d.id, data:d.data() })),
        excerpts:excerpts.docs.map(d => ({ id:d.id, data:d.data() })),
        proof:proofDoc.exists ? proofDoc.data() : null, metadata, now:now(), validate });
      const reason = plan.reason || 'certified';
      const stateRef = db.collection('weaverCaptionCertificationStates').doc(id);
      const previous = await tx.get(stateRef);
      const state = { operation:CAPTION_TAG, canonicalVideoId:id, reason,
        ...(plan.binding ? { canonicalExcerptId:plan.excerptId, outputFileId:plan.binding.outputFileId } : {}) };
      if (!apply) return { id, reason, wouldCertify:!!plan.binding };
      if (plan.binding) {
        const auditId = hash(id+'|'+JSON.stringify(plan.binding));
        const auditRef = db.collection('weaverCaptionCertificationAudit').doc(auditId);
        tx.create(auditRef, { operation:CAPTION_TAG, action:'certificate_created', canonicalVideoId:id,
          at:now(), before:{ weaverReadinessBinding:null, weaverReadinessCertifiedBy:video.weaverReadinessCertifiedBy ?? null,
            weaverReadinessCertifiedAt:video.weaverReadinessCertifiedAt ?? null },
          after:{ weaverReadinessBinding:plan.binding, weaverReadinessCertifiedBy:CAPTION_TAG,
            weaverReadinessCertifiedAt:plan.binding.certifiedAt },
          sourceVersions:{ video:videoDoc.updateTime.toDate().toISOString(),
            excerpt:excerpts.docs.find(d => d.id === plan.excerptId).updateTime.toDate().toISOString(),
            asset:assets.docs.find(d => d.id === plan.assetId).updateTime.toDate().toISOString(),
            storageGeneration:metadata.generation },
          undo:'Requires Sam approval. Restore only the three certificate fields against their exact recorded after values; never roll back source content, reviews, excerpts or other work.' });
        tx.update(ref, { weaverReadinessBinding:plan.binding, weaverReadinessCertifiedBy:CAPTION_TAG,
          weaverReadinessCertifiedAt:plan.binding.certifiedAt });
        state.auditId = auditId;
      }
      const oldState = previous.exists ? previous.data() : null;
      if (!oldState || Object.keys(oldState).length !== Object.keys(state).length ||
          Object.keys(state).some(key => oldState[key] !== state[key])) tx.set(stateRef,state);
      return { id, reason, certified:!!plan.binding };
    });
  };
}
