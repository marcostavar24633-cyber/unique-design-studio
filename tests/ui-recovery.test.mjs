import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {validateAiComposition} from '../src/engine/ai-composition.js';

const direction={concept:'Machined metal',audience:'Drivers',visualLanguage:'Offset grid',typography:'Clear',colorStrategy:'Contrast',imagery:'Detailed photos',motion:'Static',goals:['Show the offer']};
const section=(id,key)=>({id,purpose:id,journey:'Discover',mobilePriority:key,contentKeys:[key]});
const ux={sections:[section('opening','title')]};
const block=(id,key,role='text')=>({id,purpose:id,elements:[{role,contentKey:key,column:2,span:9,row:1,mobileOrder:1}]});
const opening=block('opening','title','heading');
const ui={sections:[opening]};
const brief={content:{title:'Магазин автотюнинга'},requiredKeys:['title']};
let serial=0;
async function run(answers,options={},onCall=()=>{}){
 const calls=[],controller=new AbortController();
 const request=new Request('https://w.dev/api/generate-landing',{method:'POST',signal:controller.signal,
  headers:{Origin:'https://marcostavar24633-cyber.github.io','Content-Type':'application/json','CF-Connecting-IP':'10.9.4.'+(++serial)},
  body:JSON.stringify({task:'ai-design-pipeline',qualityProfile:'maximum',maxCalls:24,brief,...options})});
 const response=await worker.fetch(request,{AI:{run:async(_,params)=>{
  const reply=answers[calls.length];
  calls.push(params.messages[0].content);
  onCall(calls.length,controller);
  if(reply instanceof Error)throw reply;
  if(reply===undefined)throw Error('Unexpected extra request');
  return {response:typeof reply==='string'?reply:JSON.stringify(reply)};
 }}});
 const body=await response.json();
 assert.equal(body.budget.used,calls.length);
 assert.ok(calls.length<=answers.length);
 return {body,calls,status:response.status,stages:body.usage.map(e=>e.stage)};
}

test('Maximum comparison survives two truncated UI replies after 5/24, without replaying the brief',async()=>{
 const {body,status,calls,stages}=await run([{},direction,ux,'{"sections":[','{"incomplete":',ui],{compare:true,variantCount:2});
 assert.equal(status,200);
 assert.deepEqual(stages,['creative','creative','ux','ui','ui','ui']);
 assert.equal(body.design.attempts,3);
 assert.equal(body.design.direction.concept,direction.concept);
 assert.equal(body.design.architecture.sections[0].id,'opening');
 assert.ok(validateAiComposition(body.design.composition).valid);
 assert.match(calls[5],/invalid-json/);
 assert.doesNotMatch(calls[5],/Магазин автотюнинга|incomplete/);
 assert.ok(calls[5].length<calls[3].length);
});

test('Maximum keeps the approved UX, including after an initial UX retry, and fixes exact metadata locally',async()=>{
 const damaged={sections:[{...opening,id:'hero',purpose:undefined}]};
 const {body,stages,status}=await run([direction,{},ux,damaged]);
 assert.equal(status,200);
 assert.deepEqual(stages,['creative','ux','ux','ui']);
 assert.equal(body.design.composition.sections[0].id,'opening');
 assert.equal(body.design.composition.sections[0].purpose,'opening');
 assert.ok(body.design.warnings.includes('UX section metadata restored'));
 assert.equal(validateAiComposition(damaged).valid,false);
});

test('UI rescue only asks for unresolved sections, rechecks new geometry and preserves validated photos and lighting',async()=>{
 const photo=block('showroom','hero','image');
 const action=block('order','cta','action');
 const plan={sections:[...ux.sections,section('showroom','hero'),section('order','cta')]};
 const input={content:{...brief.content,hero:{role:'image',alt:'Фото авто'},cta:{role:'action',label:'Заказать'}},requiredKeys:['title','hero','cta']};
 const first={lighting:{angle:37},sections:[opening]};
 const incomplete={sections:[photo,{...action,elements:[]}]};
 const {body,stages,calls,status}=await run([direction,plan,first,'{"sections":',incomplete,{sections:[action]}],{brief:input});
 assert.equal(status,200);
 assert.deepEqual(stages,['creative','ux','ui','ui','ui','ui']);
 assert.equal(body.design.attempts,4);
 assert.equal(body.design.composition.lighting.angle,37);
 assert.deepEqual(body.design.composition.sections.map(s=>[s.id,s.elements[0].contentKey,s.elements[0].column]),[
  ['opening','title',2],['showroom','hero',2],['order','cta',2]
 ]);
 assert.doesNotMatch(calls[4],/Магазин автотюнинга|Фото авто|Заказать|"opening"/);
 assert.doesNotMatch(calls[5],/showroom|"hero"/);
 assert.match(calls[5],/"order"/);
 assert.ok(body.usage[5].outputTokenLimit<body.usage[4].outputTokenLimit);
});

test('Maximum does not relabel ambiguous sections or accept keys outside a repair',async()=>{
 const plan={sections:[...ux.sections,section('more','title')]};
 const ambiguous={sections:[{...opening,id:'one'},{...opening,id:'two'}]};
 const failed=await run([direction,plan,ambiguous,ambiguous,ambiguous]);
 assert.equal(failed.status,502);
 assert.equal(failed.body.failureKind,'architecture-mismatch');
 assert.equal(failed.body.design,undefined);
 const facts=block('facts','detail');
 const extra={sections:[{...facts,elements:[...facts.elements,{...opening.elements[0],row:2,mobileOrder:2}]}]};
 const injected=await run([direction,{sections:[...ux.sections,section('facts','detail')]},ui,extra,extra],{
  brief:{content:{title:'Title',detail:'Description'},requiredKeys:['title','detail']}
 });
 assert.equal(injected.status,502);
 assert.equal(injected.body.failureKind,'architecture-mismatch');
 assert.equal(injected.body.design,undefined);
});

test('Maximum stops on invalid output with no progress and never leaks malformed data',async()=>{
 const bad='{"sections":[{"id":"private-fragment"';
 const {body,status,calls}=await run([direction,ux,bad,bad,bad]);
 assert.equal(status,502);
 assert.equal(body.stage,'ui');
 assert.equal(body.failureKind,'invalid-json');
 assert.equal(body.budget.used,5);
 assert.equal(body.design,undefined);
 assert.doesNotMatch(JSON.stringify([body,...calls]),/private-fragment/);
});

test('No additional recovery when another comparison candidate is already usable',async()=>{
 const {body,status,stages}=await run([direction,ux,ui,direction,ux,'{','{'],{compare:true,variantCount:2});
 assert.equal(status,200);
 assert.equal(body.design.variant,1);
 assert.deepEqual(stages,['creative','ux','ui','creative','ux','ui','ui']);
});

test('Maximum honors the actual last dispatch and leaves the legacy UI limit intact',async()=>{
 for(const maxCalls of [4,5]){
  const {status,body}=await run([direction,ux,'{','{',ui],{maxCalls});
  assert.equal(status,maxCalls===4?502:200);
  assert.equal(body.budget.used,maxCalls);
  assert.equal(body.budget.remaining,0);
  assert.equal(body.budget.blocked,false);
 }
 const legacy=await run([direction,ux,{},{}],{qualityProfile:undefined});
 assert.equal(legacy.status,502);
 assert.equal(legacy.body.budget.used,4);
});

test('No UI rescue or replacement candidate after a transport failure or cancellation',async()=>{
 const opts={compare:true,variantCount:2};
 const failed=await run([direction,ux,Error('offline')],opts);
 assert.equal(failed.status,502);
 assert.equal(failed.body.failureKind,'response-unavailable');
 const cancelled=await run([direction,ux,'{','{'],opts,(i,controller)=>{if(i===4)controller.abort();});
 assert.equal(cancelled.status,499);
 assert.equal(cancelled.body.code,'cancelled');
 assert.equal(cancelled.body.design,undefined);
});

test('one-click primary design reaches a real validated document after 5/24 with original image, text and destination',async()=>{
 const {generatePrimaryComposition}=await import('../studio/primary-ai-generation.js');
 const raw={brand:'Pit',niche:'Тюнинг',title:'Автотюнинг',description:'Детали',cta:'Заказать',
  ctaUrl:'https://example.test/order',images:{hero:'https://example.test/car.webp',heroAlt:'Диски'}};
 const original=structuredClone(raw);
 const plan={sections:[{...ux.sections[0],contentKeys:['title','description','hero','cta']}]};
 const valid={sections:[{...opening,elements:plan.sections[0].contentKeys.map((contentKey,i)=>({
  role:['heading','text','image','action'][i],contentKey,column:1,span:12,row:i+1,mobileOrder:i+1
 }))}]};
 const replies=[{},direction,plan,'{"sections":','{"sections":',valid];
 const prompts=[];
 let requests=0;
 const result=await generatePrimaryComposition(raw,{endpoint:'https://w.dev/api/generate-landing',fetch:async(url,init)=>{
  requests++;
  assert.equal(JSON.parse(init.body).task,'ai-design-pipeline');
  const headers=new Headers(init.headers);
  headers.set('Origin','https://marcostavar24633-cyber.github.io');
  return worker.fetch(new Request(url,{...init,headers}),{AI:{run:async(_,params)=>{
   const reply=replies[prompts.length]??{};
   prompts.push(params.messages[0].content);
   return {response:typeof reply==='string'?reply:JSON.stringify(reply)};
  }}});
 }});
 assert.equal(requests,1);
 assert.equal(result.status,'ready');
 assert.deepEqual(raw,original);
 assert.equal(result.preview.budget.limit,24);
 assert.equal(result.preview.budget.used,prompts.length);
 assert.deepEqual(result.preview.stageUsage.slice(0,6).map(x=>x.stage),['creative','creative','ux','ui','ui','ui']);
 assert.match(result.document.html,/class="ai-composition"/);
 assert.match(result.document.html,/Автотюнинг/);
 assert.ok(result.document.html.includes(raw.images.hero));
 assert.ok(result.document.html.includes(raw.ctaUrl));
 assert.ok(prompts.every(prompt=>!prompt.includes(raw.images.hero)&&!prompt.includes(raw.ctaUrl)));
});
