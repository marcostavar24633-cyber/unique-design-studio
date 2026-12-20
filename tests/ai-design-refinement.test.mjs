import test from 'node:test';
import assert from 'node:assert/strict';
import {refineAiDesign} from '../src/engine/ai-design-refinement.js';
const brief={content:{title:'Offer'},requiredKeys:['title']};
const composition={sections:[{id:'intro',purpose:'Offer',elements:[{role:'text',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]};
test('accepts improved composition',async()=>{
 const fixed=structuredClone(composition);fixed.sections[0].elements[0].role='heading';
 const result=await refineAiDesign({composition},brief,{request:async()=>fixed});
 assert.equal(result.refinement.status,'passed');assert.equal(result.review.score,100);assert.equal(result.refinement.history[0].accepted,true);
});
test('retains original on repeated invalid responses',async()=>{
 const result=await refineAiDesign({composition},brief,{request:async()=>({}),maxAttempts:99});
 assert.equal(result.refinement.history.length,2);assert.equal(result.refinement.status,'target-not-met');assert.equal(result.composition,composition);
});

test('localized refinement preserves clean sections and page lighting and limits the response',async()=>{
 const intro={...composition.sections[0],purpose:'Private heading',elements:[{...composition.sections[0].elements[0],role:'heading'}]};
 const body={id:'body',purpose:'Read',elements:[{...intro.elements[0],role:'text',contentKey:'copy',style:{mobileFontSize:12}}]};
 const input={composition:{lighting:{angle:0},sections:[intro,body]}};
 const content={title:'Saved headline',copy:'Text'};
 const fixed=structuredClone(body);
 fixed.elements[0].style.mobileFontSize=16;
 fixed.elements[0].span=2;
 fixed.style={gap:45};
 const calls=[];
 const result=await refineAiDesign(input,{content},{target:100,request:async(prompt,options)=>{
  calls.push({prompt,...options});
  return JSON.stringify({sections:[fixed],lighting:{angle:120}});
 }});
 assert.equal(calls.length,1);
 assert.equal(calls[0].maxTokens,704);
 assert.doesNotMatch(calls[0].prompt,/Private heading|Saved headline/);
 assert.equal(result.review.score,100);
 assert.equal(result.composition.lighting.angle,0);
 assert.equal(result.composition.sections[1].elements[0].span,12);
 assert.notEqual(result.composition.sections[1].style.gap,45);
 assert.equal(result.composition.sections[0].purpose,intro.purpose);
 assert.equal(body.elements[0].style.mobileFontSize,12);
 for(const sections of [[intro,fixed],[{...fixed,elements:intro.elements}],[],[intro]]){
  const failed=await refineAiDesign(input,{content},{target:100,maxAttempts:1,request:async()=>({sections})});
  assert.equal(failed.composition,input.composition);
  assert.equal(failed.refinement.history[0].accepted,false);
 }
});
test('mobile hierarchy and reading width improve without an inference call or desktop changes',async()=>{
 const input={sections:[{id:'intro',purpose:'Offer',style:{mobileColumns:4},elements:[
  {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1,style:{fontSize:48,mobileFontSize:16}},
  {role:'text',contentKey:'body',column:1,span:6,row:2,mobileOrder:2,style:{mobileSpan:1}}
 ]}]};
 const before=structuredClone(input);
 let calls=0;
 const result=await refineAiDesign({composition:input},brief,{request:()=>calls++});
 assert.equal(calls,0);
 assert.equal(result.review.score,100);
 assert.deepEqual(input,before);
 before.sections[0].elements[0].style.mobileFontSize=24;
 before.sections[0].elements[1].style.mobileSpan=4;
 assert.deepEqual(result.composition,before);
 const disabled=await refineAiDesign({composition:input},brief,{maxAttempts:0});
 assert.equal(disabled.composition,input);
});

test('mobile list and action repairs preserve copy, reading order and desktop layout',async()=>{
 const input={sections:[{id:'intro',purpose:'Offer',style:{mobileColumns:4},elements:[
  {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1,style:{mobileFontSize:14}},
  {role:'list',contentKey:'features',column:1,span:8,row:2,mobileOrder:3,style:{fontSize:12,mobileSpan:1,lineHeight:110}},
  {role:'action',contentKey:'cta',column:9,span:4,row:2,mobileOrder:2,style:{mobileSpan:1,mobileFontSize:13}}
 ]}]};
 const before=structuredClone(input);
 let calls=0;
 const run=composition=>refineAiDesign({composition},brief,{target:100,request:()=>calls++});
 const result=await run(input);
 assert.equal(calls,0);
 assert.equal(result.review.score,100);
 assert.deepEqual(input,before);
 const [heading,list,cta]=before.sections[0].elements;
 heading.style.mobileFontSize=24;
 Object.assign(list.style,{mobileSpan:4,mobileFontSize:16,mobileLineHeight:150});
 Object.assign(cta.style,{mobileSpan:2,mobileFontSize:16});
 assert.deepEqual(result.composition,before);
 assert.deepEqual((await run(result.composition)).composition,before);
 assert.equal(calls,0);
});

test('mobile copy at the editor threshold retains the authored phone and desktop rhythm',async()=>{
 const input={sections:[{id:'intro',purpose:'Offer',elements:[
  {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1,style:{mobileFontSize:16}},
  {role:'list',contentKey:'features',column:1,span:12,row:2,mobileOrder:2,style:{fontSize:15,lineHeight:125}},
  {role:'action',contentKey:'cta',column:1,span:12,row:3,mobileOrder:3,style:{fontSize:18,mobileFontSize:15}}
 ]}]};
 const result=await refineAiDesign({composition:input},brief,{target:100});
 const [title,list,cta]=result.composition.sections[0].elements;
 assert.equal(title.style.mobileFontSize,24);
 assert.deepEqual(list.style,{fontSize:15,lineHeight:125,mobileLineHeight:150,mobileFontSize:16});
 assert.deepEqual(cta.style,{fontSize:18,mobileFontSize:16});
 const stable=structuredClone(result.composition);
 stable.sections[0].elements[1].style.mobileLineHeight=130;
 assert.deepEqual((await refineAiDesign({composition:stable},brief,{target:100})).composition,stable);
});
