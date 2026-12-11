// Only the four existing Action Cam Kyle videos. No import or approval calls.
// firebase.yml kyle-caption-dry-run / kyle-caption-check runs this with its normal identity.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { createCaptionWorker } from './weaver-caption-worker.js';
import { hash } from './weaver-caption-certification.js';
import { toIso, captionFingerprint } from './weaver-readiness-certify.js';
const ids = {
 'WEAVER-VV-07B53B1B274AC045EB1ECB04':'1K7tWXX2gqIksjIvc9ekgEmUHAREcOY74',
 'WEAVER-VV-D578E2CAAF8407817CCB2816':'1UTv2OU6HVxj5d7O4uTjgkUJtNueL6hbZ',
 'WEAVER-VV-D251DE1566F6306F5C705EB5':'1xPCUcrfpLMvNtl9D1FE_e7CydjEipJ69',
 'WEAVER-VV-6920052A81514DEA3AF9D79D':'1SCJDSSOD-zxpOMRaIMr3icMuTB_DnC8O',
};
initializeApp({storageBucket:'poetry-please.firebasestorage.app'});
const db=getFirestore(undefined,'poetrypleasedatabase'), bucket=getStorage().bucket();
const source=readFileSync(new URL('./index.js',import.meta.url),'utf8');
const start=source.indexOf('function buildWeaverVideoReadiness('),end=source.indexOf('async function readWeaverVideoReadiness(',start);
assert.ok(start>=0&&end>start);
const validate=runInNewContext(source.slice(start,end)+';buildWeaverVideoReadiness',{
 normalizeTimestamp:v=>toIso(v)?new Date(toIso(v)):null,normalizeText:v=>String(v??'').trim(),
 buildExcerptFingerprint:captionFingerprint,sha256:hash,COLLECTIONS:{videos:'videos'},
 extractGoogleDriveFileId:v=>String(v||'').match(/\/file\/d\/([\w-]+)/)?.[1]||''});
const worker=createCaptionWorker({db,bucket,validate}), apply=process.argv.includes('--apply');
const report={apply,rows:[],imports:0,inventoryOrEventWrites:0};
for(const [id,file] of Object.entries(ids)){
 const ref=db.collection('videos').doc(id),before=await ref.get(),v=before.data();
 assert.equal(v.sourceRecordId,'weaver:video:'+file);assert.equal(v.sourceEvent,'Action Cam - Kyle Tran Myhre');
 const excerpts=await db.collection('excerpts').where('sourceContentId','==',id).get();
 const result=await worker(id,{apply}),again=await worker(id,{apply});
 const after=(await ref.get()).data();
 for(const [k,value] of Object.entries(v)){
  if(['weaverReadinessBinding','weaverReadinessCertifiedBy','weaverReadinessCertifiedAt',
    'reviewOnly','autoReleasedBy','autoReleasedAt','updatedAt'].includes(k))continue;
  assert.deepEqual(after[k],value,`${id}: changed protected ${k}`);
 }
 for(const e of excerpts.docs)assert.deepEqual((await e.ref.get()).data(),e.data(),'excerpt changed');
 if(!after.weaverReadinessBinding)assert.equal(after.reviewOnly,v.reviewOnly,'uncertified visibility changed');
 report.rows.push({id,title:v.title,result,retry:again,reviewOnly:after.reviewOnly,
  reviewsPreserved:after.weaverReviews.length,excerptLinksPreserved:after.weaverSelectedExcerptRecordIds.length,
  existingCanonicalExcerptsPreserved:excerpts.size});
}
console.log(JSON.stringify(report,null,2));
