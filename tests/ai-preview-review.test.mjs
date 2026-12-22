import test from 'node:test';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
import assert from 'node:assert/strict';
import {reviewAiPreview} from '../scripts/review-ai-preview.mjs';
test('passes both screenshots to critic without approving publication',async()=>{
 const result=await reviewAiPreview({html:'',css:''},{},{capture:async()=>({desktop:png,mobile:png,limitations:['Motion disabled']}),request:async payload=>{
 assert.equal(payload.images.length,2);assert.match(payload.images[0].image,/^data:image\/png;base64,/);
 return {scores:{originality:20,composition:15,business:15,typography:10,color:10,imagery:10,mobile:10,ux:5,motion:0},issues:[]};
 }});
 assert.equal(result.score,95);assert.equal(result.publicationApproved,false);
});

test('rejects invalid screenshot headers before using the vision budget',async()=>{
 let calls=0;
 const result = await reviewAiPreview({}, {}, {
  capture:async()=>({desktop:png, mobile:Buffer.from('not PNG')}),
  request:async()=>{calls++;}
 });
 assert.equal(calls,0);
 assert.equal(result.source,'unavailable');
});

test('a section review never spends vision budget on an unmatched capture',async()=>{
 let calls=0;
 const options={sectionId:'proof',request:async payload=>{
  calls++;
  assert.match(payload.prompt,/"reviewSection":"proof"/);
  return {scores:{originality:20,composition:15,business:15,typography:10,color:10,imagery:10,mobile:10,ux:5,motion:0},issues:[]};
 }};
 for(const sectionId of [undefined,'intro','proof']){
  const result=await reviewAiPreview({}, {}, {...options,capture:async(_,params)=>{
   assert.equal(params.sectionId,'proof');
   return {desktop:png,mobile:png,sectionId};
  }});
  assert.equal(result.source,sectionId==='proof'?'ai':'unavailable');
 }
 assert.equal(calls,1);
});

test('both viewport captures reach a lower section and reject missing targets',
 {skip:process.env.UDS_BROWSER_MOTION_TEST!=='1'},async()=>{
 const {captureAiPreview}=await import('../scripts/capture-ai-preview.mjs');
 const rendered={html:'<div style="height:1500px"></div><section class="ai-section" id="ai-proof"></section>',css:'section{height:1000px;background:red}'};
 const top=await captureAiPreview(rendered);
 const proof=await captureAiPreview(rendered,{sectionId:'proof'});
 for(const key of ['desktop','mobile'])assert.notDeepEqual(top[key],proof[key]);
 await assert.rejects(captureAiPreview(rendered,{sectionId:'missing'}),/Missing/);
 await assert.rejects(captureAiPreview(rendered,{sectionId:'proof,div'}),/Invalid/);
});

test('full-page capture cannot be confused with a section or nonboolean scope',async()=>{
 const {captureAiPreview}=await import('../scripts/capture-ai-preview.mjs');
 const preview={html:'<main></main>',css:''};
 await assert.rejects(captureAiPreview(preview,{fullPage:true,sectionId:'intro'}),/Invalid capture scope/);
 await assert.rejects(captureAiPreview(preview,{fullPage:'true'}),/Invalid capture scope/);
});
