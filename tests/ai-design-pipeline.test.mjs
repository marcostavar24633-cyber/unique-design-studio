import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAiDesign} from '../src/engine/ai-design-pipeline.js';
const brief={content:{title:'Offer'},requiredKeys:['title']};
const direction={concept:'Original',audience:'Readers',visualLanguage:'Grid',typography:'Clear',colorStrategy:'Contrast',imagery:'Vector',motion:'Static',goals:['Explain']};
const ux={sections:[{id:'intro',purpose:'Offer',journey:'Discover',mobilePriority:'Title',contentKeys:['title']}]};
const ui={sections:[{id:'intro',purpose:'Offer',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]};
test('coordinates roles and corrects section drift',async()=>{
 const calls=[];
 const result=await generateAiDesign(brief,{request:async(prompt,{stage})=>{
 calls.push(stage);
 if(stage==='creative')return direction;
 if(stage==='ux'){assert.match(prompt,/Original/);return ux;}
 assert.match(prompt,/uxArchitecture/);
 return calls.length===3?{sections:[{...ui.sections[0],id:'wrong'}]}:ui;
 }});
 assert.equal(result.source,'ai');assert.equal(result.attempts,2);assert.deepEqual(calls,['creative','ux','ui','ui']);
});
test('stops on failed creative stage',async()=>{
 let calls=0;
 const result=await generateAiDesign(brief,{request:async()=>{calls++;return {};}});
 assert.equal(result.stage,'creative');assert.equal(calls,1);
});
