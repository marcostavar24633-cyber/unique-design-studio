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
