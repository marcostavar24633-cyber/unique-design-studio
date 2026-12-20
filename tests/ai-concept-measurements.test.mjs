import test from 'node:test';
import assert from 'node:assert/strict';
import {measureConcepts} from '../scripts/measure-ai-concepts.mjs';

const brief={content:{title:'Private studio'},requiredKeys:['title']};
function mock(widths){
 let index=0;
 const plan={id:'intro',purpose:'Offer',journey:'Discover',mobilePriority:'Title',contentKeys:['title']};
 return async (_,{stage})=>{
  if(stage==='creative')return {concept:'Ink',audience:'Readers',visualLanguage:'Grid',typography:'Clear',colorStrategy:'Contrast',imagery:'Vector',motion:'Static',goals:['Explain']};
  if(stage==='ux')return {sections:[plan]};
  return {sections:[{id:'intro',purpose:'Offer',elements:[{role:'heading',contentKey:'title',column:1,span:widths[index++],row:1,mobileOrder:1}]}]};
 };
}

test('same brief and budget distinguish a repeated layout from an original pair',async()=>{
 for(const widths of [[12,12,8],[12,8]]){
  const report=await measureConcepts(brief,{request:mock(widths),maxCalls:9});
  assert.equal(report.calls,widths.length*3);
  assert.equal(report.unique,2);
  assert.equal(report.duplicateRate,widths.length===3?1/3:0);
  assert.equal(report.failed,0);
  assert.equal(report.blocked,false);
  assert.equal(report.stages.ui,widths.length);
  assert.ok(report.elapsedMs>=0);
  assert.doesNotMatch(JSON.stringify(report),/Private studio|Readers/);
 }
});

test('failed dispatch consumes the last slot and no extra adapter call escapes',async()=>{
 let calls=0;
 const request=async()=>{calls++;throw new Error('unavailable');};
 const report=await measureConcepts(brief,{maxCalls:1,request});
 assert.equal(report.blocked,true);
 assert.equal(report.calls,1);
 assert.equal(calls,1);
 assert.equal(report.duplicateRate,null);
 for(const maxCalls of [undefined,0,46,NaN])await assert.rejects(measureConcepts(brief,{maxCalls,request}));
 const cancelled=await measureConcepts(brief,{maxCalls:2,request,signal:AbortSignal.abort()});
 assert.equal(cancelled.cancelled,true);
 assert.equal(calls,1);
});
