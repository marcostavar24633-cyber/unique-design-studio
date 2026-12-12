import test from 'node:test';
import assert from 'node:assert/strict';
import {auditPreviewMotion} from '../scripts/audit-preview-motion.mjs';
test('audit checks both preferences and reports violations',async()=>{
 const preferences=[];let closed=0,blocked=0,browserClosed=false;
 const launch=async()=>({close:async()=>{browserClosed=true;},newContext:async options=>{
  preferences.push(options.reducedMotion);
  assert.equal(options.javaScriptEnabled,false);
  return {route:async()=>{blocked++;},close:async()=>{closed++;},newPage:async()=>({setContent:async()=>{},locator:()=>({evaluateAll:async()=>[{id:'ai-intro',animation:'ai-motion-0'}]})})};
 }});
 const result=await auditPreviewMotion({html:'<section id="ai-intro"></section>',css:''},{launch});
 assert.deepEqual(preferences,['no-preference','reduce']);
 assert.deepEqual(result.animatedSections,['ai-intro']);
 assert.deepEqual(result.reducedMotionViolations,['ai-intro']);
 assert.equal(result.publicationApproved,false);
 assert.equal(closed,2);assert.equal(blocked,2);assert.equal(browserClosed,true);
});
test('invalid input never launches browser',async()=>{
 await assert.rejects(auditPreviewMotion({html:null,css:''},{launch:async()=>assert.fail('unexpected launch')}),/Invalid preview/);
});
