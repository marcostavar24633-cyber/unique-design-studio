import test from 'node:test';
import assert from 'node:assert/strict';
import {generateEnrichedDesign} from '../src/engine/ai-design-enrichment.js';
const brief={content:{title:'Offer'},requiredKeys:['title']};
const responses={creative:{concept:'Original',audience:'Readers',visualLanguage:'Grid',typography:'Clear',colorStrategy:'Contrast',imagery:'Vector',motion:'Static',goals:['Explain']},ux:{sections:[{id:'intro',purpose:'Offer',journey:'Discover',mobilePriority:'Title',contentKeys:['title']}]},ui:{sections:[{id:'intro',purpose:'Offer',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1,style:{spatial:{type:'extrusion',depth:4}}}]}]},svg:{width:100,height:100,shapes:[{type:'circle',cx:50,cy:50,r:20,fill:'#123456'}]},motion:{effects:[]}};
test('rejected creative candidates retain the original failure and bounded recovery prompt',async()=>{
 const prompts=[];
 const result=await generateEnrichedDesign(brief,{variants:2,request:async(prompt,{stage})=>{prompts.push([stage,prompt]);return {};}});
 assert.deepEqual(prompts.map(([stage])=>stage),['creative','creative','creative']);
 assert.equal(result.source,'unavailable');assert.equal(result.stage,'creative');assert.equal(result.failureKind,'stage-response');
 assert.match(prompts[1][1],/preceding candidate failed validation at the creative stage/);
});
test('third candidate recovers two invalid creative responses within the existing comparison allowance',async()=>{
 const stages=[];
 const result=await generateEnrichedDesign(brief,{variants:2,svg:false,motion:false,scene:false,request:async(_, {stage})=>{stages.push(stage);return stages.length<=2?{}:responses[stage];}});
 assert.equal(result.source,'ai');assert.equal(result.variant,3);
 assert.deepEqual(stages,['creative','creative','creative','ux','ui']);
});
test('valid second candidate survives first creative failure with no extra comparison attempt',async()=>{
 const stages=[];
 const result=await generateEnrichedDesign(brief,{variants:2,svg:false,motion:false,scene:false,request:async(_, {stage})=>{stages.push(stage);return stages.length===1?{}:responses[stage];}});
 assert.equal(result.source,'ai');assert.equal(result.variant,2);
 assert.deepEqual(stages,['creative','creative','ux','ui']);
});
test('one asset request each receives the actual subject and bounded element targets',async()=>{
 const prompts=[];
 await generateEnrichedDesign(brief,{request:async(prompt,{stage})=>{prompts.push([stage,prompt]);return responses[stage];}});
 assert.equal(prompts.filter(([s])=>s==='svg').length,1);
 assert.match(Object.fromEntries(prompts).svg,/"subject":\["Offer"\]/);
 assert.match(Object.fromEntries(prompts).motion,/"index":0,"role":"heading"/);
 for(const stage of ["svg","motion"]){
  assert.match(Object.fromEntries(prompts)[stage],/"visualConsistency"/);
  assert.match(Object.fromEntries(prompts)[stage],/preserve text contrast/);
 }
});
test('AI scene failure recovers procedural geometry and preserves core design',async()=>{
 const result=await generateEnrichedDesign(brief,{scene:true,request:async(_, {stage})=>{if(stage==='scene')throw Error('offline');return responses[stage];}});
 assert.equal(result.source,'ai');assert.equal(result.assets.graphic.source,'ai');assert.equal(result.assets.animation.source,'ai');assert.equal(result.assets.spatial.source,'procedural');assert.ok(result.assets.spatial.scene.objects.length>0);assert.deepEqual(result.warnings,[]);
});
test('pre-cancelled pipeline never calls provider',async()=>{
 const controller=new AbortController();controller.abort();let calls=0;
 const result=await generateEnrichedDesign(brief,{signal:controller.signal,request:async()=>{calls++;}});
 assert.equal(result.source,'unavailable');assert.equal(calls,0);
});

test('procedural option builds vector art from the brief without a graphics request',async()=>{
 const stages=[];
 const result=await generateEnrichedDesign(brief,{svg:'procedural',request:async(_, {stage})=>{stages.push(stage);return responses[stage];}});
 assert.equal(result.assets.graphic.source,'procedural');
 assert.equal(stages.includes('svg'),false);
});

test('procedural spatial option uses scene brief without a scene provider request',async()=>{
 const stages=[];
 const result=await generateEnrichedDesign({...brief,sceneBrief:'2 золотых кольца'},{scene:'procedural',request:async(_, {stage})=>{stages.push(stage);return responses[stage];}});
 assert.equal(result.assets.spatial.source,'procedural');
 assert.equal(result.assets.spatial.scene.objects.length,2);
 assert.equal(stages.includes('scene'),false);
});

test('AI scene stage receives explicit description and generates original compound assets only when enabled',async()=>{
 const stageCalls=[];
 const request=async(prompt,{stage})=>{
  stageCalls.push(stage);
  if(stage!=='scene')return responses[stage];
  assert.match(prompt,/custom modular frame/);
  assert.match(prompt,/return assemblies instead of objects/);
  return {background:'#ffffff',camera:[0,0,8],assemblies:[{part:'Frame',children:[{geometry:'box'},{geometry:'torus',position:[1,0,0]}]}]};
 };
 const described={...brief,sceneBrief:'custom modular frame'};
 const disabled=await generateEnrichedDesign(described,{request,scene:false});
 assert.equal(disabled.assets.spatial.source,'disabled');assert.equal(stageCalls.includes('scene'),false);
 const enabled=await generateEnrichedDesign(described,{request,scene:true});
 assert.equal(enabled.source,'ai');assert.equal(enabled.assets.spatial.source,'ai');
 assert.equal(enabled.assets.spatial.scene.objects.length,2);
 assert.deepEqual(enabled.assets.spatial.scene.objects.map(o=>o.part),['Frame','Frame']);
 assert.deepEqual(enabled.warnings,[]);
});

test('scene stage receives allowed section metadata and returns validated placement without another call',async()=>{
 const stages=[];
 const result=await generateEnrichedDesign(brief,{svg:false,motion:false,scene:true,request:async(prompt,{stage})=>{
  stages.push(stage);
  if(stage!=='scene')return responses[stage];
  assert.match(prompt,/"sectionId":"intro"/);
  return {background:'#ffffff',camera:[0,0,8],assemblies:[{geometry:'box'}],placement:{sectionId:'intro'}};
 }});
 assert.deepEqual(stages,['creative','ux','ui','scene']);
 assert.deepEqual(result.assets.spatial.placement,{sectionId:'intro'});
});

test('utility-only composition does not spend an AI scene request',async()=>{
 const stages=[];
 const result=await generateEnrichedDesign(brief,{svg:false,motion:false,scene:true,request:async(_, {stage})=>{
  stages.push(stage);
  if(stage==='ux')return {sections:[{...responses.ux.sections[0],id:'contact',purpose:'Contact details'}]};
  if(stage==='ui')return {sections:[{...responses.ui.sections[0],id:'contact',purpose:'Contact details'}]};
  return responses[stage];
 }});
 assert.equal(result.source,'ai');
 assert.deepEqual(stages,['creative','ux','ui']);
 assert.equal(result.assets.spatial.source,'procedural');
 assert.ok(result.assets.spatial.scene.objects.length>0);
 assert.deepEqual(result.warnings,[]);
});

 test('visual selection is optional and cannot override structural checks with an unknown variant',async()=>{
  for(const mode of ['unknown','failure','valid']){
   let ui=0,called=0;
   const result=await generateEnrichedDesign(brief,{variants:2,svg:false,motion:false,request:async(_, {stage})=>{
    if(stage==='ui'){ui++;return {sections:[{...responses.ui.sections[0],elements:[{...responses.ui.sections[0].elements[0],span:ui===1?12:10}]}]};}
    return responses[stage];
   },selectVisual:async candidates=>{called++;if(mode==='failure')throw Error('offline');return mode==='valid'?candidates.at(-1).variant:999;}});
   assert.equal(result.source,'ai');assert.equal(called,1);
   assert.equal(result.selectionMethod,mode==='valid'?'visual':'structural');
   assert.equal(result.alternatives.some(c=>c.variant===result.variant),false);
  }
 });

test('default enrichment creates validated procedural geometry without a scene request',async()=>{
 const stages=[];
 const result=await generateEnrichedDesign(brief,{svg:false,motion:false,request:async(_, {stage})=>{stages.push(stage);return responses[stage];}});
 assert.equal(result.source,'ai');
 assert.equal(result.assets.spatial.source,'procedural');
 assert.ok(result.assets.spatial.scene.objects.length>0);
 assert.deepEqual(stages,['creative','ux','ui']);
});

test('AI SVG failure recovers original local vector artwork',async()=>{
 const stages=[];
 const result=await generateEnrichedDesign(brief,{scene:false,motion:false,request:async(_, {stage})=>{
  stages.push(stage);
  if(stage==='svg')throw Error('offline');
  return responses[stage];
 }});
 assert.equal(result.source,'ai');
 assert.equal(result.assets.graphic.source,'procedural');
 assert.ok(result.assets.graphic.scene.shapes.length>0);
 assert.match(result.assets.graphic.svg,/<svg/);
 assert.equal(stages.filter(s=>s==='svg').length,1);
});

test('provider failure uses the same subject-aware geometry without retrying the scene',async()=>{
 const input={...brief,niche:'Мебель',brand:'Север',sceneBrief:'  '};
 const stages=[];
 const request=async(_, {stage})=>{stages.push(stage);if(stage==='scene')throw Error('offline');return responses[stage];};
 const local=await generateEnrichedDesign(input,{request});
 assert.equal(local.assets.spatial.layout,'steps');
 assert.ok(!stages.includes('scene'));
 const fallback=await generateEnrichedDesign(input,{request,scene:true});
 assert.equal(stages.filter(s=>s==='scene').length,1);
 assert.deepEqual(fallback.assets.spatial,local.assets.spatial);
});

test('all AI roles receive coordinated enabled graphics and autoplay without extra calls',async()=>{
 const prompts=new Map(),fixture={...brief,brand:'Aureum',niche:'Architecture',sceneBrief:'Asymmetric brass sculpture'};
 const scene={background:'#101018',camera:[0,1,6],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#cfa55a',roughness:.4,metalness:.8}]};
 const result=await generateEnrichedDesign(fixture,{scene:true,svg:true,motion:true,request:async(prompt,{stage})=>{
  assert.ok(!prompts.has(stage));prompts.set(stage,prompt);
  return stage==='scene'?scene:responses[stage];
 }});
 assert.equal(result.source,'ai');
 assert.equal(result.assets.spatial.source,'ai');
 assert.deepEqual([...prompts.keys()],['creative','ux','ui','svg','motion','scene']);
 for(const p of prompts.values())assert.match(p,/"graphicsPlan":\{"svg":"ai","scene":"ai","pageMotion":"enabled","scenePlayback":"automatic-orbit"\}/);
 assert.match(prompts.get('creative'),/subject-specific focal silhouette/);
 assert.match(prompts.get('ux'),/without a click or instruction/);
 assert.match(prompts.get('ui'),/non-overlapping free desktop region/);
 assert.match(prompts.get('svg'),/complementary 2D accent/);
 assert.match(prompts.get('motion'),/continuous 3D motion is handled by the scene player/);
 assert.match(prompts.get('scene'),/360 degrees.*18 seconds/);
 assert.match(prompts.get('scene'),/Object motion starts automatically/);
 assert.doesNotMatch(prompts.get('scene'),/initiated by the visitor/);
 for(const stage of ['svg','scene']) {
  assert.match(prompts.get(stage),/"brand":"Aureum"/);
  assert.match(prompts.get(stage),/"niche":"Architecture"/);
  assert.match(prompts.get(stage),/"subject":\["Offer"\]/);
 }
});

test('disabled asset flags override brief claims; no extra graphics calls',async()=>{
 const prompts=new Map();
 const result=await generateEnrichedDesign({...brief,graphicsPlan:{svg:'ai',scene:'ai'}},{svg:false,scene:false,motion:false,request:async(prompt,{stage})=>{prompts.set(stage,prompt);return responses[stage];}});
 assert.equal(result.source,'ai');
 assert.deepEqual([...prompts.keys()],['creative','ux','ui']);
 for(const p of prompts.values())assert.match(p,/"graphicsPlan":\{"svg":"disabled","scene":"disabled","pageMotion":"disabled","scenePlayback":"disabled"\}/);
});
