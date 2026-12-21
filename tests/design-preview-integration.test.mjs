import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAiPreview,renderAiComposition} from '../src/engine/index.js';
import {renderEnrichment} from '../src/engine/ai-enrichment-render.js';
import worker from '../worker/index.js';

const project={brand:'Линия',niche:'Мебель',title:'Подбор мебели',description:'Для небольших комнат',
  targetAudience:'Семьи',mainOffer:'Столы по размеру',brandCharacter:'Тихий',visualDirection:'Светлое дерево',
  images:{hero:'https://example.org/private-photo.jpg',heroAlt:'Стол'}};
const direction={concept:'Дерево',audience:'Семьи',visualLanguage:'Grid',typography:'Clear',colorStrategy:'Contrast',imagery:'Photo',motion:'Static',goals:['Выбор']};
const ux={sections:[{id:'intro',purpose:'Offer',journey:'Discover',mobilePriority:'Title',contentKeys:['title','description']}]};
const layout=span=>({sections:[{id:'intro',purpose:'Offer',elements:[
  {role:'heading',contentKey:'title',column:1,span,row:1,mobileOrder:1},
  {role:'text',contentKey:'description',column:1,span:12,row:2,mobileOrder:2}
]}]});
const endpoint='https://w.dev/api/generate-landing';
const options={endpoint,pipeline:true,compare:true,maxCalls:6};
test('preview → worker → creative, UX and UI → two validated layouts within six calls',async()=>{
  const answers=[direction,ux,layout(12),direction,ux,layout(8)];
  const prompts=[];
  const env={AI:{run:async(_,opts)=>{
    prompts.push(opts.messages[0].content);
    return {response:JSON.stringify(answers.shift()),usage:{total_tokens:13}};
  }}};
  const preview=await generateAiPreview(project,{...options,fetch:(url,init)=>worker.fetch(new Request(url,{
    ...init,headers:{...init.headers,Origin:'https://marcostavar24633-cyber.github.io'}
  }),env)});
  assert.equal(preview.source,'ai');
  assert.equal(preview.alternatives.length,1);
  assert.notEqual(preview.variant,preview.alternatives[0].variant);
  assert.equal(preview.alternatives[0].composition.sections[0].elements[0].span,8);
  const alternative=preview.alternatives[0];
  assert.equal(alternative.assets.spatial.source,'procedural');
  assert.equal(alternative.assets.spatial.layout,'steps');
  assert.equal(preview.assets.spatial.layout,'steps');
  assert.notDeepEqual(alternative.assets.spatial.scene,preview.assets.spatial.scene);
  const rendered=renderAiComposition(alternative.composition,preview.content);
  const exported=renderEnrichment(rendered,alternative.composition,alternative.assets,{interactive:true});
  assert.deepEqual(exported.warnings,[]);
  assert.match(exported.html,/data-uds-player/);
  assert.match(exported.html,/<svg /);
  assert.equal(preview.budget.used,6);
  assert.equal(preview.stageUsage.reduce((n,row)=>n+row.usage.totalTokens,0),78);
  assert.equal(prompts.length,6);
  assert.match(prompts[0],/Светлое дерево/);
  assert.match(prompts[0],/Столы по размеру/);
  assert.doesNotMatch(prompts.join(' '),/private-photo/);
  assert.match(preview.html,/Подбор мебели/);
});
test('a duplicate or invalid alternative cannot replace the primary layout',async()=>{
  const invalid=layout(8);
  invalid.sections[0].elements[0].contentKey='unknown';
  const design={source:'ai',composition:layout(12),variant:1,alternatives:[
    {variant:2,composition:layout(12)},{variant:3,composition:invalid}
  ]};
  const result=await generateAiPreview(project,{...options,fetch:async()=>Response.json({design})});
  assert.equal(result.source,'ai');
  assert.deepEqual(result.alternatives,[]);
});
test('a server limit retains accounting and never sends another request',async()=>{
  let calls=0;
  const result=await generateAiPreview(project,{...options,fetch:async()=>{
    calls++;
    return Response.json({code:'call_budget_exhausted',usage:[{stage:'creative'}],budget:{used:1,limit:1,blocked:true}},{status:429});
  }});
  assert.equal(calls,1);
  assert.equal(result.failureCode,'call_budget_exhausted');
  assert.equal(result.stageUsage.length,1);
  assert.equal(result.budget.blocked,true);
  assert.equal(result.source,'unavailable');
});

test('studio pipeline builds local scene without sharing its brief or spending a fourth AI call',async()=>{
 const answers=[direction,ux,layout(12)];
 const env={AI:{run:async()=>({response:JSON.stringify(answers.shift())})}};
 const result=await generateAiPreview(project,{endpoint,pipeline:true,maxCalls:3,scene:'procedural',sceneBrief:'3 синих куба',fetch:(url,init)=>{
  const body=JSON.parse(init.body);
  assert.equal(body.scene,false);
  assert.ok(!init.body.includes('3 синих куба'));
  return worker.fetch(new Request(url,{...init,headers:{...init.headers,Origin:'https://marcostavar24633-cyber.github.io'}}),env);
 }});
 assert.equal(result.source,'ai');
 assert.equal(result.budget.used,3);
 assert.equal(result.assets.spatial.source,'procedural');
 assert.equal(result.assets.spatial.scene.objects.length,3);
 assert.match(result.html,/ai-scene-fallback/);
 assert.doesNotMatch(result.html,/<script/);
});

test('preview retains every metered dispatch up to the Worker ceiling even after failure',async()=>{
 for(const [pipeline,limit] of [[true,45],[false,2]]){
  const usage=Array.from({length:60},(_,i)=>({stage:'ui',usage:{totalTokens:i+1}}));
  const result=await generateAiPreview(project,{endpoint,pipeline,maxCalls:limit,
   fetch:async()=>new Response(JSON.stringify({usage,budget:{limit,used:limit}}),{status:502})});
  assert.equal(result.stageUsage.length,limit);
  assert.equal(result.stageUsage.at(-1).usage.totalTokens,limit);
 }
});
test('two-design comparison stops after two distinct layouts even with spare budget',async()=>{
  const answers=[direction,ux,layout(12),direction,ux,layout(8)];
  const stages=[];
  const env={AI:{run:async(_,opts)=>{
    stages.push(opts.messages[0].content);
    return {response:JSON.stringify(answers.shift()??{})};
  }}};
  const preview=await generateAiPreview(project,{...options,maxCalls:12,fetch:(url,init)=>worker.fetch(new Request(url,{
    ...init,headers:{...init.headers,Origin:'https://marcostavar24633-cyber.github.io'}
  }),env)});
  assert.equal(preview.source,'ai');
  assert.equal(preview.alternatives.length,1);
  assert.equal(stages.length,6);
  assert.equal(preview.budget.remaining,6);
});
