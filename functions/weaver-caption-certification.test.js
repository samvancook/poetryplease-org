import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { planCaptionCertification, videoNeedsCaptionCheck, hash, matchOutputTranscript, CAPTION_TAG } from './weaver-caption-certification.js';
import { captionFingerprint, toIso } from './weaver-readiness-certify.js';
import { releaseDecision } from './weaver-video-release.js';
import { createCaptionWorker } from './weaver-caption-worker.js';
const source = readFileSync(new URL('./index.js',import.meta.url),'utf8');
const start = source.indexOf('function buildWeaverVideoReadiness(');
const end = source.indexOf('async function readWeaverVideoReadiness(',start);
const validate = runInNewContext(source.slice(start,end)+';buildWeaverVideoReadiness',{
  normalizeTimestamp:v => toIso(v) ? new Date(toIso(v)) : null,
  normalizeText:v => String(v ?? '').trim(), buildExcerptFingerprint:captionFingerprint,
  extractGoogleDriveFileId:v => String(v).match(/\/file\/d\/([\w-]+)/)?.[1] || '',
  sha256:hash,COLLECTIONS:{videos:'videos'} });
const id='WEAVER-VV-'+'A'.repeat(24), file='finished-file-1234567890', at='2026-12-11T20:00:00.000Z';
function fixture(){
  const video={sourceSystem:'weaver',sourceRecordId:'weaver:video:source',author:'Kyle Tran Myhre',title:'Whistle',
    reviewOnly:true,driveLink:`https://drive.google.com/file/d/${file}/view`,storageMode:'durable',durableCopyStatus:'verified',
    durableStoragePath:'copy.mov',durableByteCount:123,durableChecksum:'a'.repeat(22)+'==',weaverSelectedExcerptRecordIds:['weaver:excerpt-1']};
  const assets=[{id:'asset-1',data:{assetType:'library_video',status:'verified',contentCollection:'videos',contentDocId:id,
    sourceRecordId:video.sourceRecordId,sourceUrl:video.driveLink,storagePath:'copy.mov',fileSize:123,
    checksum:video.durableChecksum,updatedAt:at}}];
  const excerpts=[{id:'caption-1',data:{sourceSystem:'weaver',sourceContentId:id,sourceRecordId:'weaver:excerpt-1',
    sourceVideoFileId:file,author:video.author,poem:video.title,excerpt:'We protect each other.',
    excerptFingerprint:'we protect each other.',approvedAt:at}}];
  return {id,video,assets,excerpts,metadata:{generation:'12345',size:'123',md5Hash:video.durableChecksum},now:at,validate};
}
function proofFor(f,segments=[{fromMs:0,toMs:5000,text:'We protect each other.'}]){
 return {status:'verified',verifiedBy:'trusted-output-proof-producer',verifiedAt:at,canonicalVideoId:id,outputFileId:file,
   storageGeneration:f.metadata.generation,checksum:f.metadata.md5Hash,byteCount:123,outputSha256:'b'.repeat(64),
   evidenceUrl:'https://example.test/immutable-output-proof',durationSeconds:10,segments,transcriptSha256:hash(JSON.stringify(segments))};
}
test('approved caption on exact output produces a certificate accepted by the real receipt and release checks',()=>{
 const f=fixture(),p=planCaptionCertification(f);assert.ok(p.binding);
 const v={...f.video,weaverReadinessBinding:p.binding};
 const readiness=validate(id,v,p.binding,f.assets[0].data,f.excerpts[0].data,new Date(at),f.metadata);
 assert.equal(readiness.caption.status,'approved');assert.equal(releaseDecision(v,readiness).release,true);
});
test('Kyle without approved captions remains hidden; a different source requires exact output evidence',()=>{
 const f=fixture();f.excerpts=[];assert.equal(planCaptionCertification(f).reason,'waiting_for_approved_caption');
 f.excerpts=fixture().excerpts;f.excerpts[0].data.sourceVideoFileId='reviewed-horizontal-source';
 assert.equal(planCaptionCertification(f).reason,'needs_exact_output_caption_evidence');
 f.proof=proofFor(f);assert.ok(planCaptionCertification(f).binding);
});
test('reject stale media, ambiguous assets, wrong selection/identity/approval and existing work',()=>{
 for(const change of [f=>f.metadata.generation='',f=>f.metadata.md5Hash='changed',f=>f.assets.push(f.assets[0]),
   f=>f.video.weaverSelectedExcerptRecordIds=[],f=>f.excerpts[0].data.author='Someone else',
   f=>f.excerpts[0].data.approvedAt=null,f=>f.excerpts[0].data.flagged=true,
   f=>f.video.hidden=true,f=>f.video.weaverReleaseStatus='hold',f=>f.video.autoReleaseUndoneBy='sam',
   f=>f.video.weaverReadinessBinding={keep:'unchanged'}]){
   const f=fixture();change(f);assert.ok(planCaptionCertification(f).reason);
 }
});
test('transcript matching is exact and unique, bound to current output bytes/generation',()=>{
 const f=fixture();f.excerpts[0].data.sourceVideoFileId='other';f.proof=proofFor(f);
 for(const [field,value]of [['outputFileId','other'],['storageGeneration','old'],['checksum','old'],['transcriptSha256','0'.repeat(64)],['status','draft']]){
  const g=structuredClone({...f,validate:undefined});g.validate=validate;g.proof[field]=value;
  assert.equal(planCaptionCertification(g).reason,'needs_exact_output_caption_evidence');
 }
 f.proof=proofFor(f,[{fromMs:0,toMs:3000,text:'We protect each other.'},{fromMs:3000,toMs:6000,text:'We protect each other.'}]);
 assert.equal(planCaptionCertification(f).reason,'needs_exact_output_caption_evidence');
 f.proof=proofFor(f,[{fromMs:0,toMs:3000,text:'We protect'},{fromMs:3000,toMs:6000,text:'each other.'}]);
 assert.ok(planCaptionCertification(f).binding);
 f.proof.segments=f.proof.segments.map(s=>({text:s.text,toMs:s.toMs,fromMs:s.fromMs}));
 assert.ok(planCaptionCertification(f).binding,'Firestore map field order must not invalidate exact transcript evidence');
 f.proof=proofFor(f,[{fromMs:0,toMs:3000,text:'We protect some other people.'}]);
 assert.equal(planCaptionCertification(f).reason,'needs_exact_output_caption_evidence');
});
test('new certificate is invalidated by caption wording, approval or asset changes; trigger ignores staff hides',()=>{
 const f=fixture(),p=planCaptionCertification(f);
 for(const patch of [{excerpt:'Changed words'},{approvedAt:'2026-12-12T00:00:00Z'},{sourceContentId:'other'},
   {flagged:true},{needsCorrection:true},{maintenanceDuplicateOf:'another'}])
  assert.equal(validate(id,f.video,p.binding,f.assets[0].data,{...f.excerpts[0].data,...patch},new Date(at),f.metadata),null);
 assert.equal(videoNeedsCaptionCheck({...f.video,reviewOnly:false},f.video),false);
 assert.equal(videoNeedsCaptionCheck(f.video,{...f.video,durableChecksum:'changed'}),true);
});
test('spoken-word evidence ignores punctuation only, preserves approval hash, and requires one exact word sequence',()=>{
 const f=fixture();f.excerpts[0].data.sourceVideoFileId='other';
 f.proof=proofFor(f,[{fromMs:0,toMs:3000,text:'WE protect each other!'}]);
 const p=planCaptionCertification(f);assert.ok(p.binding);
 assert.equal(p.binding.evidence.matchingRule,'exact_spoken_words_v1');
 assert.equal(p.binding.approvedTextHash,hash('we protect each other.'));
 assert.equal(p.binding.evidence.captionFingerprintSha256,p.binding.approvedTextHash);
 assert.equal(f.excerpts[0].data.excerpt,'We protect each other.');
 for(const words of ['We protect some other people.','We protect each others.','We will protect each other.']){
  f.proof=proofFor(f,[{fromMs:0,toMs:3000,text:words}]);
  assert.equal(planCaptionCertification(f).reason,'needs_exact_output_caption_evidence');
 }
 f.proof=proofFor(f,[{fromMs:0,toMs:3000,text:'We protect each other! We protect each other?'}]);
 assert.equal(planCaptionCertification(f).reason,'needs_exact_output_caption_evidence');
 f.excerpts[0].data.excerpt="We don't surrender.";f.excerpts[0].data.excerptFingerprint="we don't surrender.";
 f.proof=proofFor(f,[{fromMs:0,toMs:3000,text:'We don’t surrender!'}]);assert.ok(planCaptionCertification(f).binding);
 f.proof=proofFor(f,[{fromMs:0,toMs:3000,text:'We do not surrender.'}]);
 assert.equal(planCaptionCertification(f).reason,'needs_exact_output_caption_evidence');
});
test('release-time reader uses transactional caption/asset reads and rechecks actual Storage generation',async()=>{
 const f=fixture();const p=planCaptionCertification(f);let metadata=f.metadata;const reads=[];
 const data={'contentAssets/asset-1':f.assets[0].data,'excerpts/caption-1':f.excerpts[0].data};
 const begin=source.indexOf('async function readWeaverVideoReadiness('),finish=source.indexOf('function weaverVideoReceiptLedgerRow(',begin);
 const read=runInNewContext(source.slice(begin,finish)+';readWeaverVideoReadiness',{
   db:{collection:c=>({doc:d=>({path:c+'/'+d,get:()=>{throw Error('nontransactional source read');}})})},
   storage:{bucket:()=>({file:()=>({getMetadata:async()=>[metadata]})})},
   COLLECTIONS:{contentAssets:'contentAssets',excerpts:'excerpts'},normalizeText:v=>String(v??'').trim(),
   buildWeaverVideoReadiness:validate,matchOutputTranscript,CAPTION_TAG});
 const doc={id,data:()=>({...f.video,weaverReadinessBinding:p.binding})};
 const tx={get:async r=>{reads.push(r.path);return {exists:!!data[r.path],data:()=>data[r.path]};}};
 assert.equal((await read(doc,tx)).caption.status,'approved');
 assert.deepEqual(reads,['contentAssets/asset-1','excerpts/caption-1']);
 metadata={...metadata,generation:'replacement'};assert.equal(await read(doc,tx),null);
 metadata=f.metadata;data['excerpts/caption-1']={...f.excerpts[0].data,flagged:true};
 assert.equal(await read(doc,tx),null);
});
test('release-time reader refuses a withdrawn or changed output proof',async()=>{
 const f=fixture();f.excerpts[0].data.sourceVideoFileId='other';f.proof=proofFor(f);
 const p=planCaptionCertification(f);const data={'contentAssets/asset-1':f.assets[0].data,'excerpts/caption-1':f.excerpts[0].data,
   ['weaverCaptionOutputEvidence/'+id]:f.proof};
 const begin=source.indexOf('async function readWeaverVideoReadiness('),finish=source.indexOf('function weaverVideoReceiptLedgerRow(',begin);
 const read=runInNewContext(source.slice(begin,finish)+';readWeaverVideoReadiness',{
   db:{collection:c=>({doc:d=>({path:c+'/'+d})})},storage:{bucket:()=>({file:()=>({getMetadata:async()=>[f.metadata]})})},
   COLLECTIONS:{contentAssets:'contentAssets',excerpts:'excerpts'},normalizeText:v=>String(v??'').trim(),
   buildWeaverVideoReadiness:validate,matchOutputTranscript,CAPTION_TAG});
 const tx={get:async r=>({exists:!!data[r.path],data:()=>data[r.path]})};
 const reordered = {...p.binding,evidence:Object.fromEntries(Object.entries(p.binding.evidence).reverse())};
 const doc={id,data:()=>({...f.video,weaverReadinessBinding:reordered})};
 assert.equal((await read(doc,tx)).caption.status,'approved');
 data['weaverCaptionOutputEvidence/'+id]={...f.proof,status:'withdrawn'};
 assert.equal(await read(doc,tx),null);
});
test('worker retries create one certificate/audit and never touch review/excerpt records or visibility',async()=>{
 const f=fixture(),docs=new Map([['videos/'+id,f.video],['contentAssets/asset-1',f.assets[0].data],['excerpts/caption-1',f.excerpts[0].data]]);
 const writes=[];const stamp={toDate:()=>new Date(at)};
 const snap=(path)=>({id:path.split('/')[1],exists:docs.has(path),data:()=>docs.get(path),updateTime:stamp});
 const db={collection:c=>({doc:d=>({path:c+'/'+d}),where:(field,op,v)=>({limit:()=>({query:{c,field,v}})})}),
  runTransaction:async fn=>fn({get:async ref=>ref.query?{size:[...docs].filter(([k,v])=>k.startsWith(ref.query.c+'/')&&v[ref.query.field]===ref.query.v).length,
   docs:[...docs].filter(([k,v])=>k.startsWith(ref.query.c+'/')&&v[ref.query.field]===ref.query.v).map(([k])=>snap(k))}:snap(ref.path),
   create:(r,v)=>{assert.equal(docs.has(r.path),false);docs.set(r.path,v);writes.push(r.path);},
   update:(r,v)=>{docs.set(r.path,{...docs.get(r.path),...v});writes.push(r.path);},set:(r,v)=>{docs.set(r.path,v);writes.push(r.path);}})};
 const worker=createCaptionWorker({db,bucket:{file:()=>({getMetadata:async()=>[f.metadata]})},validate,now:()=>at});
 assert.equal((await worker(id,{apply:false})).wouldCertify,true);assert.equal(writes.length,0);
 assert.equal((await worker(id)).certified,true);const n=writes.length;
 assert.equal((await worker(id)).reason,'existing_binding_preserved');assert.equal(writes.length,n);
 assert.equal(docs.get('videos/'+id).reviewOnly,true);
 assert.deepEqual(docs.get('excerpts/caption-1'),f.excerpts[0].data);
 assert.ok(writes.every(p=>!p.startsWith('excerpts/')&&!p.includes('reviews')));
});
