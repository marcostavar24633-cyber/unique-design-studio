import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAiDesign} from '../src/engine/ai-design-pipeline.js';
import {generateUxArchitecture} from '../src/engine/ai-ux-architecture.js';

test('a project-specific visual rule and keyed UX intent reach UI in three calls',async()=>{
 const brief={content:{title:'The fold'},requiredKeys:['title']};
 const direction={concept:'Bookbinding',audience:'Readers',visualLanguage:'Align text along the spine',typography:'Serif',colorStrategy:'Ink',imagery:'Paper',motion:'Static',goals:['Explain']};
 const layoutIntent={focalPoint:'title',composition:'Title along spine',mobileComposition:'title first',transition:'End at title'};
 const plan={id:'fold',purpose:'Cover',journey:'Discover',mobilePriority:'Title',contentKeys:['title'],layoutIntent};
 const prompts={};
 const calls=[];
 const result=await generateAiDesign(brief,{request:async(prompt,{stage})=>{
  calls.push(stage);
  prompts[stage]=prompt;
  if(stage==='creative')return direction;
  if(stage==='ux')return {sections:[plan]};
  return {sections:[{id:'fold',purpose:'Cover',elements:[{contentKey:'title',role:'heading',row:1,column:2,span:9,mobileOrder:1}]}]};
 }});
 assert.equal(result.source,'ai');
 assert.deepEqual(calls,['creative','ux','ui']);
 assert.match(prompts.creative,/recurring alignment or scale rule/);
 assert.match(prompts.ux,/single focal point/);
 assert.match(prompts.ux,/direction.visualLanguage/);
 const data=JSON.parse(prompts.ui.split('\n').at(-1));
 assert.equal(data.creativeDirection.visualLanguage,direction.visualLanguage);
 assert.deepEqual(data.uxArchitecture.sections[0].layoutIntent,layoutIntent);
});

test('UX section capacity counts distinct required keys and leaves grouping to the model',async()=>{
 const keys=Array.from({length:17},(_,i)=>'part'+i);
 const content=Object.fromEntries(keys.map(k=>[k,k]));
 for(const count of [16,17]){
  let prompt;
  await generateUxArchitecture({content,requiredKeys:[...keys.slice(0,count),keys[0]]},{},{request:async p=>{prompt=p;return {};}});
  assert.ok(prompt.includes('Plan '+(count===16?1:2)+'–20 sections'));
  assert.match(prompt,/Compare adjacent sections/);
  assert.match(prompt,/mobileComposition.*order by key/);
 }
});
