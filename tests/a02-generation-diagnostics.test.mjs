import test from 'node:test';
import assert from 'node:assert/strict';
import {createGenerationDiagnostics,serverDiagnosticEvents,GENERATION_DIAGNOSTICS_KEY} from '../studio/generation-diagnostics.js';
import {validateCreativeDirection} from '../src/engine/ai-creative-direction.js';
import worker from '../worker/index.js';

function memoryStorage(){
 const values=new Map();
 return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),values};
}
const direction={concept:'Sculptural light',audience:'Home owners',visualLanguage:'Asymmetric compositions',typography:'Contrasting rhythm',colorStrategy:'Warm mineral palette',imagery:'Detailed spatial product',motion:'Accessible slow orbit',goals:['Show the offer']};

test('A02 returns exact creative field codes, never the rejected values',()=>{
 const bad={...direction,motion:'PRIVATE_SECRET_'+('a'.repeat(301)),goals:[]};
 const checked=validateCreativeDirection(bad);
 assert.equal(checked.valid,false);
 assert.deepEqual(checked.failureDetails,['creative-motion','creative-goals']);
 assert.ok(!JSON.stringify(checked.failureDetails).includes('PRIVATE_SECRET'));
});

test('LUMERA 3/24 failure builds a bounded stage chronology from existing Worker data',()=>{
 const source={source:'unavailable',failureStage:'creative',failureKind:'stage-response',failureDetails:['creative-motion','creative-goals','<img src=x onerror=alert(1)>','secret'],budget:{used:3,limit:24},stageUsage:[
  {stage:'creative',usage:{totalTokens:300},secret:'DO_NOT_STORE'},
  {stage:'creative',usage:{totalTokens:315}},
  {stage:'creative',usage:null}
 ]};
 const events=serverDiagnosticEvents(source);
 assert.deepEqual(events.slice(0,3).map(e=>[e.stage,e.attempt,e.tokens]),[['creative',1,300],['creative',2,315],['creative',3,undefined]]);
 assert.equal(events.at(-1).used,3);
 assert.equal(events.at(-1).limit,24);
 assert.deepEqual(events.at(-1).details,['creative-motion','creative-goals']);
 assert.doesNotMatch(JSON.stringify(events),/DO_NOT_STORE|secret|<img|alert/);
});

test('local history tracks elapsed time, retries, save state and safe copy without network',()=>{
 const storage=memoryStorage();
 let now=Date.parse('2026-12-23T00:00:00.000Z');
 const clock=()=>now;
 const tracker=createGenerationDiagnostics({storage,now:clock});
 const id=tracker.start();
 now+=2400;
 tracker.mark('stage','content');
 tracker.mark('retry','content',{attempt:2,httpStatus:429,providerOutput:'secret-token'});
 now+=1100;
 tracker.server({source:'unavailable',failureStage:'creative',failureKind:'stage-response',failureDetails:['creative-typography','PRIVATE_SECRET'],budget:{used:3,limit:24},stageUsage:[{stage:'creative',usage:{totalTokens:123}}]});
 now+=1600;
 tracker.finish('partial','pending');
 assert.equal(tracker.current(),null);
 assert.equal(tracker.history()[0].durationMs,5100);
 const report=tracker.safeReport(id);
 assert.match(report,/"status": "partial"/);
 assert.match(report,/"projectSave": "pending"/);
 assert.match(report,/"attempt": 2/);
 assert.match(report,/"creative-typography"/);
 assert.doesNotMatch(report,/secret-token|PRIVATE_SECRET|providerOutput|prompt|apiKey/);
 assert.equal(JSON.parse(storage.getItem(GENERATION_DIAGNOSTICS_KEY)).length,1);
 const restored=createGenerationDiagnostics({storage,now:clock});
 assert.equal(restored.history()[0].status,'partial');
 assert.equal(restored.safeReport(id),report);
});

test('history limits records, rejects corrupted storage and signals write failure',()=>{
 const storage=memoryStorage();
 let ms=Date.parse('2026-12-23T00:00:00.000Z');
 const tracker=createGenerationDiagnostics({storage,now:()=>ms});
 for(let i=0;i<24;i++){tracker.start();tracker.mark('stage','design',{details:['secret'],code:'fake-secret'});tracker.finish('ready','saved');ms+=1000;}
 assert.equal(tracker.history().length,20);
 assert.equal(JSON.parse(storage.getItem(GENERATION_DIAGNOSTICS_KEY)).length,20);
 assert.doesNotMatch(tracker.safeReport(tracker.history()[0].id),/fake-secret/);
 const broken=createGenerationDiagnostics({storage:{getItem:()=>'{broken',setItem:()=>{throw Error('quota')}}});
 broken.start();broken.finish('failed','failed');
 assert.equal(broken.historySaved,false);
 assert.match(broken.safeReport(broken.history()[0].id),/"historyStorage": "unavailable"/);
});

test('Worker mock reproduces LUMERA creative refusal after 3 calls under unchanged 24-call cap',async()=>{
 const prompts=[];
 const env={AI:{run:async(_model,options)=>{
  prompts.push(options.messages[0].content);
  return {response:JSON.stringify({...direction,motion:'x'.repeat(301)}),usage:{prompt_tokens:12,completion_tokens:8,total_tokens:20}};
 }}};
 const body={task:'ai-design-pipeline',maxCalls:24,qualityProfile:'maximum',compare:true,variantCount:2,
  brief:{content:{title:'LUMERA'},requiredKeys:['title']}};
 const res=await worker.fetch(new Request('https://worker.example/api/generate-landing',{
  method:'POST',headers:{Origin:'https://marcostavar24633-cyber.github.io','Content-Type':'application/json'},body:JSON.stringify(body)}),env);
 const output=await res.json();
 assert.equal(res.status,502);
 assert.equal(output.stage,'creative');
 assert.equal(output.failureKind,'stage-response');
 assert.deepEqual(output.failureDetails,['creative-motion']);
 assert.equal(output.budget.used,3);
 assert.equal(output.budget.limit,24);
 assert.equal(prompts.length,3);
 assert.match(prompts.at(-1),/Correct these creative fields: motion/);
 assert.deepEqual(output.usage.map(item=>item.stage),['creative','creative','creative']);
 const report=JSON.stringify(serverDiagnosticEvents({source:'unavailable',failureStage:output.stage,failureKind:output.failureKind,failureDetails:output.failureDetails,budget:output.budget,stageUsage:output.usage}));
 assert.match(report,/creative-motion/);
 assert.doesNotMatch(report,/x{40}|LUMERA/);
});
