import test from 'node:test';
import assert from 'node:assert/strict';
import {validateVisualReview,reviewDesignScreenshots,improvesVisualReview} from '../src/engine/ai-visual-critic.js';
const scores={originality:20,composition:15,business:15,typography:10,color:10,imagery:10,mobile:10,ux:5,motion:5};
test('critical issues prevent passing regardless of score',()=>{assert.equal(validateVisualReview({scores,issues:[{severity:'critical',message:'Unreadable'}]}).passed,false);assert.equal(validateVisualReview({scores:{...scores,color:11},issues:[]}),null);});
test('critic requires both viewports and forwards images',async()=>{const result=await reviewDesignScreenshots({}, {desktop:'desktop',mobile:'mobile',request:async input=>{assert.equal(input.images.length,2);return {scores,issues:[]};}});assert.equal(result.score,95);assert.equal(result.scores.motion,0);assert.equal(result.verifiedMaximum,95);assert.equal(result.motionVerified,false);assert.equal((await reviewDesignScreenshots({})).source,'unavailable');});

test('unverified motion cannot push a static review above threshold',async()=>{
 const result=await reviewDesignScreenshots({}, {desktop:'d',mobile:'m',request:async()=>({scores:{...scores,originality:14},issues:[]})});
 assert.equal(result.score,89);assert.equal(result.passed,false);
});

test('refinement preserves originality and business value under comparable evidence',()=>{
 const make=(changes={})=>({...validateVisualReview({scores:{...scores,motion:0,color:5,...changes},issues:[]}),verifiedMaximum:95,motionVerified:false});
 const before=make();
 const better=make({color:10});
 assert.equal(improvesVisualReview(before,better),true);
 for(const key of ['composition','originality','business','mobile','typography','ux']){
  const worse=make({color:10,[key]:scores[key]-1});
  assert.ok(worse.score>before.score);
  assert.equal(improvesVisualReview(before,worse),false,key);
 }
 assert.equal(improvesVisualReview(before,{...better,verifiedMaximum:100,motionVerified:true}),false);
});
test('one paired review requests concrete evidence of visual balance and hierarchy',async()=>{
 const prompts=[];
 const result=await reviewDesignScreenshots({}, {desktop:'wide',mobile:'compact',request:async ({prompt})=>{
  prompts.push(prompt);
  return {scores,issues:[]};
 }});
 assert.equal(result.source,'ai');
 assert.equal(prompts.length,1);
 assert.match(prompts[0],/focal point.*reading hierarchy.*viewport, location/);
});
