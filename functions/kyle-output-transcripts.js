// One scoped evidence producer, invoked only through firebase.yml. No imports,
// approvals, video edits, excerpt edits, Weaver writes or inventory/event calls.
import {initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {hash} from './weaver-caption-certification.js';
const TAG='kyle-exact-output-transcripts-20261211';
const targets=[
 {id:'WEAVER-VV-07B53B1B274AC045EB1ECB04',file:'1H1gEdlW-wWeyGUfnKo4tOFR4-R5NFDZ2',title:'Whistle',source:'1K7tWXX2gqIksjIvc9ekgEmUHAREcOY74',bytes:1419783819,md5:'d9317465dd3e493ef48f1729482fc404',sha:'937e7aa60bbfa667ef7b3f1280f14499a2d1f5f815b118e7a2f25f0d590b412a'},
 {id:'WEAVER-VV-D578E2CAAF8407817CCB2816',file:'1rooyhoCV4tHij4nbPMagSW8EmGlQkRZc',title:'Watershed',source:'1UTv2OU6HVxj5d7O4uTjgkUJtNueL6hbZ',bytes:1885981402,md5:'89f45c985844bdee001ffbd9d043ed9d',sha:'2714c2c3060088626c08125f9b2a410f3663cc73cef6e87fa516036e6d42b16b'},
 {id:'WEAVER-VV-D251DE1566F6306F5C705EB5',file:'1OBsqxXS8VLrPwBeD1bC7htMyuxyi2aYO',title:'Practice',source:'1xPCUcrfpLMvNtl9D1FE_e7CydjEipJ69',bytes:1553010597,md5:'9bd43af026805f9d8bd8c382aa4593e4',sha:'33347a28421c56eddaa4200853fa9ca557eab5efc1c61df7e0cd92bda2446eb6'},
 {id:'WEAVER-VV-6920052A81514DEA3AF9D79D',file:'1Y8b90P2VQDHcUo3pvQTPAjzW9Q1WJ2Ip',title:'Believer',source:'1SCJDSSOD-zxpOMRaIMr3icMuTB_DnC8O',bytes:494688987,md5:'50eb372101e456605b54e42f2c89a4c9',sha:'b8609e8d6b2ef5c4ab866801d2944ba037c01817af3f53da6e072784af896546'},
];
initializeApp({storageBucket:'poetry-please.firebasestorage.app'});
const db=getFirestore(undefined,'poetrypleasedatabase'),bucket=getStorage().bucket();
async function immutable(name,data){
 const file=bucket.file(name);
 try{await file.save(data,{resumable:false,preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/json'}});}
 catch(e){if(Number(e.code)!==412)throw e;}
 const [m]=await file.getMetadata();const [r]=await bucket.file(name,{generation:m.generation}).download();
 assert.equal(hash(r),hash(data));return {name,generation:m.generation,sha256:hash(data)};
}
async function fileHashes(path){
 const sha=createHash('sha256'),md5=createHash('md5');let bytes=0;
 for await(const chunk of createReadStream(path)){sha.update(chunk);md5.update(chunk);bytes+=chunk.length;}
 return {sha:sha.digest('hex'),md5:md5.digest('hex'),bytes};
}
const report={operation:TAG,rows:[],imports:0,inventoryOrEventWrites:0,reviewOrExcerptWrites:0};
for(const t of targets){
 const ref=db.collection('videos').doc(t.id),proofRef=db.collection('weaverCaptionOutputEvidence').doc(t.id);
 const before=await ref.get(),v=before.data();
 assert.equal(v.title,t.title);assert.equal(v.author,'Kyle Tran Myhre');assert.equal(v.sourceEvent,'Action Cam - Kyle Tran Myhre');
 assert.equal(v.sourceRecordId,'weaver:video:'+t.source);assert.equal(v.durableCopyStatus,'verified');
 assert.equal(v.driveLink.match(/\/file\/d\/([\w-]+)/)?.[1],t.file);
 const [metadata]=await bucket.file(v.durableStoragePath).getMetadata();
 const md5=Buffer.from(t.md5,'hex').toString('base64');
 assert.equal(metadata.md5Hash,md5);assert.equal(Number(metadata.size),t.bytes);assert.equal(v.durableChecksum,md5);
 const existing=await proofRef.get();
 if(existing.exists){
  const p=existing.data();assert.equal(p.status,'verified');assert.equal(p.outputSha256,t.sha);
  assert.equal(p.storageGeneration,metadata.generation);assert.equal(p.outputFileId,t.file);
  assert.equal(p.verifiedBy,TAG);report.rows.push({id:t.id,title:t.title,result:'existing_evidence_preserved'});continue;
 }
 const dir=await mkdtemp(join(tmpdir(),'kyle-output-'));
 try{
  const path=join(dir,'finished.mov'),out=join(dir,'transcript.json');
  console.log(JSON.stringify({id:t.id,stage:'reading_exact_finished_copy',bytes:t.bytes}));
  await bucket.file(v.durableStoragePath,{generation:metadata.generation}).download({destination:path});
  const actual=await fileHashes(path);assert.deepEqual(actual,{sha:t.sha,md5:t.md5,bytes:t.bytes});
  console.log(JSON.stringify({id:t.id,stage:'media_sha256_matches_current_drive_file'}));
  execFileSync('python3',['transcribe_exact_output.py',path,out],{timeout:1200000,maxBuffer:1024*1024});
  const transcript=JSON.parse(await readFile(out,'utf8'));
  const segments=transcript.segments.map(s=>({fromMs:s.fromMs,toMs:s.toMs,text:s.text}));
  const transcriptSha256=hash(JSON.stringify(segments));
  const [latest]=await bucket.file(v.durableStoragePath).getMetadata();
  assert.equal(latest.generation,metadata.generation);assert.equal(latest.md5Hash,md5);
  const at=new Date().toISOString();
  const packet={operation:TAG,canonicalVideoId:t.id,outputFileId:t.file,outputSha256:actual.sha,
   sourceStoragePath:v.durableStoragePath,storageGeneration:metadata.generation,byteCount:t.bytes,checksum:md5,
   transcriptSha256,transcript,videoBefore:before.data(),sourceVideoUpdateTime:before.updateTime.toDate().toISOString(),
   undo:'Sam approval required. Remove only the newly created proof after checking its exact after digest; never restore video, review, excerpt, inventory or event records.'};
  const bytes=Buffer.from(JSON.stringify(packet));const archive=await immutable(`evidence/weaver-output-transcripts/2026-12-11/${t.id}/${hash(bytes)}.json`,bytes);
  const proof={status:'verified',verifiedBy:TAG,verifiedAt:at,canonicalVideoId:t.id,outputFileId:t.file,
   storageGeneration:metadata.generation,checksum:md5,byteCount:t.bytes,outputSha256:actual.sha,
   evidenceUrl:`https://console.cloud.google.com/storage/browser/_details/${bucket.name}/${archive.name}?project=poetry-please`,
   durationSeconds:transcript.durationSeconds,segments,transcriptSha256,
   transcriptMethod:transcript.provenance.method,transcriptModel:transcript.provenance.model || 'embedded_subtitles',
   transcriptModelRevision:transcript.provenance.revision || 'not_applicable',
   provenanceVerification:'Full downloaded bytes match current Drive SHA-256 and verified PP copy size/MD5/Storage generation; transcript decoded from those bytes. Speech recognition is not editorial approval.',
   archive,editoriallyApproved:false};
  await db.runTransaction(async tx=>{
   const [fresh,old]=await Promise.all([tx.get(ref),tx.get(proofRef)]);
   assert.equal(old.exists,false,'Existing proof appeared; do not overwrite');
   assert.equal(fresh.updateTime.isEqual(before.updateTime),true,'Video changed during transcription; recheck');
   tx.create(proofRef,proof);
   tx.create(db.collection('weaverCaptionCertificationAudit').doc(hash(TAG+'|'+t.id+'|'+actual.sha)),{
    operation:TAG,action:'output_transcript_evidence_created',canonicalVideoId:t.id,at,before:null,
    proofDocument:proofRef.path,afterSha256:hash(JSON.stringify(proof)),archive,
    undo:'Sam approval required. Delete only this exact proof if unchanged. Never undo certificates, visibility, reviews, excerpts or other work automatically.'});
  });
  const saved=(await proofRef.get()).data();assert.deepEqual(saved,proof);
  const after=(await ref.get()).data();assert.deepEqual(after.weaverReviews,v.weaverReviews);
  assert.deepEqual(after.weaverSelectedExcerptRecordIds,v.weaverSelectedExcerptRecordIds);
  report.rows.push({id:t.id,title:t.title,result:'exact_output_evidence_created',method:proof.transcriptMethod,
   segmentCount:segments.length,durationSeconds:proof.durationSeconds,outputSha256:t.sha,
   transcriptSha256,storageGeneration:metadata.generation,archive});
  console.log(JSON.stringify({id:t.id,stage:'proof_created',segmentCount:segments.length}));
 }finally{await rm(dir,{recursive:true,force:true});}
}
console.log(JSON.stringify(report,null,2));
