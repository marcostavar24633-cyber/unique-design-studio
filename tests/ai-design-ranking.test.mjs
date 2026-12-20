import test from 'node:test';
import assert from 'node:assert/strict';
import {rankAiDesigns} from '../src/engine/ai-design-ranking.js';
const brief={content:{title:'Offer'},requiredKeys:['title']};
const responses={creative:{concept:'Original',audience:'Readers',visualLanguage:'Grid',typography:'Clear',colorStrategy:'Contrast',imagery:'Vector',motion:'Static',goals:['Explain']},ux:{sections:[{id:'intro',purpose:'Offer',journey:'Discover',mobilePriority:'Title',contentKeys:['title']}]},ui:{sections:[{id:'intro',purpose:'Offer',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]}};
test('ranks bounded AI candidates and detects duplicate layouts',async()=>{
 let calls=0;
 const result=await rankAiDesigns(brief,{count:2,request:async(_, {stage})=>{calls++;return responses[stage];}});
 assert.equal(calls,9);assert.equal(result.candidates.length,1);assert.equal(result.recommended.variant,1);assert.deepEqual(result.failures,[{variant:2,stage:'duplicate-layout'},{variant:3,stage:'duplicate-layout'}]);
});
test('failed candidates never become recommendations',async()=>{
 const result=await rankAiDesigns(brief,{request:async()=>({})});
 assert.equal(result.recommended,null);assert.equal(result.failures.length,2);
});

test('distinct layouts do not trigger extra generation',async()=>{
 let calls=0,variants=0;
 const result=await rankAiDesigns(brief,{count:2,request:async(_, {stage})=>{
  calls++;if(stage!=='ui')return responses[stage];
  variants++;return {sections:[{...responses.ui.sections[0],elements:[{...responses.ui.sections[0].elements[0],span:variants===1?12:8}]}]};
 }});
 assert.equal(calls,6);assert.equal(result.candidates.length,2);assert.equal(result.candidates[1].similarity,0);
});
test('later concepts receive the previous purpose, desktop geometry and mobile lead',async()=>{
 const prompts=[];
 await rankAiDesigns(brief,{count:2,request:async(prompt,{stage})=>{
  if(stage==='ux')prompts.push(prompt);
  return responses[stage];
 }});
 assert.match(prompts[1],/desktop lead/);
 assert.match(prompts[1],/heading.*12,12.*heading/);
});

test('previous phone rhythm reaches the next variant without leaking content or mutating input',async()=>{
 const {variantGuidance}=await import('../src/engine/ai-design-ranking.js');
 const elements=Array.from({length:7},(_,i)=>({role:i===6?'image':'text',row:i+1,column:1,span:12,mobileOrder:7-i,contentKey:'private-key',style:{mobileSpan:i===6?1:2}}));
 const section={purpose:'Proof',style:{mobileColumns:2},elements};
 const candidate={design:{direction:{concept:'Archive'},composition:{sections:[section]}}};
 const before=structuredClone(candidate);
 const prompt=variantGuidance([candidate],2);
 const previous=JSON.parse(prompt.split('data only: ')[1]);
 assert.deepEqual(previous[0].sequence[0].slice(4),['image',2,[['image',1],['text',2],['text',2],['text',2],['text',2]]]);
 assert.doesNotMatch(prompt,/private-key/);
 assert.deepEqual(candidate,before);
});
