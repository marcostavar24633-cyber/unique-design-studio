import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAiDesign} from '../src/engine/ai-design-pipeline.js';
import {generateAiComposition,validateAiComposition} from '../src/engine/ai-composition.js';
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

test('AI team binds the title to a heading without changing its content or spending another call', async () => {
 for (const role of ['text','image','metric']) {
   const broken=structuredClone(ui);
   broken.sections[0].elements[0].role=role;
   const strict=await generateAiComposition(brief,{request:async()=>broken});
   if(role==='image')assert.equal(strict.source,'unavailable');
   let attempts=0;
   const result=await generateAiDesign(brief,{request:async(prompt,{stage})=>{
     if(stage==='creative') return direction;
     if(stage==='ux') return ux;
     attempts++;return broken;
   }});
   assert.equal(attempts,1);
   assert.equal(result.review.score,100);
   assert.equal(result.composition.sections[0].elements[0].role,'heading');
   assert.ok(result.warnings.includes('content role repaired'));
 }
});

test('structural review still blocks a page without a heading when content has no canonical title',async()=>{
 const b={content:{description:'Original text'},requiredKeys:['description']};
 const plan={sections:[{...ux.sections[0],contentKeys:['description']}]};
 const bad={sections:[{...ui.sections[0],elements:[{...ui.sections[0].elements[0],contentKey:'description',role:'text'}]}]};
 let attempts=0;
 const r=await generateAiDesign(b,{request:async(_,{stage})=>stage==='creative'?direction:stage==='ux'?plan:(attempts++,bad)});
 assert.equal(r.source,'unavailable');assert.equal(r.failureKind,'structural-review');assert.equal(attempts,2);
});

test('only the model generation boundary can discard invalid optional spatial decoration',async()=>{
 const input=structuredClone(ui);
 input.sections[0].style={background:'#112233',foreground:'#ffffff',spatial:{type:'surface',depth:5,contour:[[0,0],[100,100],[100,0],[0,100]]}};
 input.sections[0].elements[0].style={fontSize:32,spatial:{type:'extrusion',depth:5,unknown:'url(javascript:bad)'}};
 const before=structuredClone(input);
 assert.equal(validateAiComposition(input).valid,false);
 assert.equal((await generateAiComposition(brief,{request:async()=>input})).source,'unavailable');
 const recovered=await generateAiComposition(brief,{request:async()=>input,recoverSpatial:true});
 assert.equal(recovered.source,'ai');assert.equal(validateAiComposition(recovered.composition).valid,true);
 assert.deepEqual(recovered.warnings,['invalid spatial decoration omitted']);
 assert.equal(recovered.composition.sections[0].style.spatial.type,'surface');
 assert.equal(recovered.composition.sections[0].style.spatial.contour,undefined);
 assert.equal(recovered.composition.sections[0].elements[0].style.spatial,undefined);
 assert.equal(recovered.composition.sections[0].elements[0].style.fontSize,32);
 assert.deepEqual(input,before,'provider response must not be mutated');
 for(const damage of [s=>{s.elements[0].column=12;},s=>{s.style.foreground='#112233';},s=>{s.elements[0].contentKey='invented';}]){
  const corrupt=structuredClone(input);damage(corrupt.sections[0]);
  assert.equal((await generateAiComposition(brief,{request:async()=>corrupt,recoverSpatial:true})).source,'unavailable');
 }
});

test('recovery retains valid spatial details and limits excess contours without changing layout',async()=>{
 const contour=[[0,0],[100,0],[100,100],[0,100]];
 const surface={type:'surface',depth:5,contour};
 const input={sections:Array.from({length:4},(_,i)=>({id:'s'+i,purpose:'Product',style:{spatial:surface},elements:Array.from({length:16},(_,j)=>({role:'heading',contentKey:'title',column:1,span:12,row:j+1,mobileOrder:j+1,style:{spatial:surface}}))}))};
 assert.equal(validateAiComposition(input).valid,false);
 const result=await generateAiComposition(brief,{request:async()=>input,recoverSpatial:true});
 assert.equal(result.source,'ai');assert.equal(validateAiComposition(result.composition).valid,true);
 assert.deepEqual(result.spatialUi,{surfaces:68,extrusions:0,contours:48});
 assert.deepEqual(result.composition.sections[0].style.spatial.contour,contour);
 assert.equal(input.sections[3].elements[15].style.spatial.contour.length,4);
});

test('failed mandatory contour correction rejects incomplete generation',async()=>{
 const broken=structuredClone(ui);
 broken.sections[0].style={spatial:{type:'surface',depth:4,contour:[[0,0],[100,100],[0,100],[100,0]]}};
 const calls=[];
 const result=await generateAiDesign(brief,{request:async(prompt,{stage})=>{
  calls.push(stage);if(stage==='creative')return {...direction,spatialIntent:{mode:'contour',rationale:'Product emphasis'}};
  if(stage==='ux')return ux;
  return calls.length===3?broken:null;
 }});
 assert.equal(result.source,'unavailable');assert.deepEqual(calls,['creative','ux','ui','ui']);
 assert.equal(result.composition,null);
});

test('model-only numeric repair preserves valid placement, spatial effects and content',async()=>{
 const model={sections:[{id:'intro',purpose:'Offer',style:{background:'#112',foreground:'#112233',gap:'18px',padding:500,spatial:{type:'surface',depth:4}},elements:[
  {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1,style:{fontSize:'42px',lineHeight:1.5,spatial:{type:'extrusion',depth:4}}},
  {role:'text',contentKey:'description',column:1,span:7,row:2,mobileOrder:2,style:{fontWeight:1200,align:'unknown'}},
  {role:'action',contentKey:'cta',column:7,span:5,row:2,mobileOrder:2,style:{fontSize:'16px',imageRatio:'16:9',spatial:{type:'surface',depth:5,contour:[[0,0],[100,100],[100,0],[0,100]]}}}
 ]}]};
 const b={content:{title:'Offer',description:'Original work',cta:{role:'action',label:'Explore'}},requiredKeys:['title','description','cta']};
 const original=structuredClone(model);
 const raw=await generateAiComposition(b,{request:async()=>model});
 assert.equal(raw.source,'unavailable');assert.equal(validateAiComposition(model).valid,false);
 const fixed=await generateAiComposition(b,{request:async()=>model,recoverSpatial:true,recoverLayout:true});
 assert.equal(fixed.source,'ai');assert.equal(validateAiComposition(fixed.composition).valid,true);
 assert.deepEqual(fixed.warnings,['invalid spatial decoration omitted','numeric layout repaired']);
 const [s]=fixed.composition.sections,[h,t,a]=s.elements;
 assert.deepEqual(s.elements.map(e=>[e.role,e.contentKey,e.column,e.span,e.row,e.mobileOrder]),[
  ['heading','title',1,12,1,1],['text','description',1,7,2,2],['action','cta',8,5,2,3]
 ]);
 assert.equal(s.style.background,'#111122');assert.equal(s.style.foreground,'#ffffff');assert.equal(s.style.padding,128);assert.equal(s.style.gap,18);
 assert.equal(h.style.fontSize,42);assert.equal(h.style.lineHeight,150);assert.equal(t.style.fontWeight,900);assert.equal(t.style.align,undefined);
 assert.equal(a.style.imageRatio,undefined,'image-only geometry must not be applied to buttons');assert.deepEqual(fixed.spatialUi,{surfaces:2,extrusions:1,contours:0});
 assert.deepEqual(model,original,'do not mutate provider content');
});

test('a saturated conflicting grid is repaired deterministically within 16 rows',async()=>{
 const model={sections:[{id:'intro',purpose:'Offer',elements:Array.from({length:16},()=>({role:'heading',contentKey:'title',column:'12',span:20,row:99,mobileOrder:0}))}]};
 const r=await generateAiComposition(brief,{request:async()=>model,recoverLayout:true});
 assert.equal(r.source,'ai');assert.equal(validateAiComposition(r.composition).valid,true);
 const elements=r.composition.sections[0].elements;
 assert.equal(new Set(elements.map(e=>e.row)).size,16);
 assert.ok(elements.every(e=>e.column===1&&e.span===12));
 assert.deepEqual(elements.map(e=>e.mobileOrder),Array.from({length:16},(_,i)=>i+1));
 assert.deepEqual(r.composition,(await generateAiComposition(brief,{request:async()=>model,recoverLayout:true})).composition);
});

test('numeric repair refuses missing semantics, invalid architecture and unrecognizable geometry',async()=>{
 const cases=[
  [s=>{s.id='INVALID!';},'section-metadata'],
  [s=>{s.elements[0].role='script';},'element-placement'],
  [s=>{for(const key of ['column','span','row','mobileOrder'])delete s.elements[0][key];},'element-placement']
 ];
 for(const [damage,detail] of cases){
  const model=structuredClone(ui);damage(model.sections[0]);
  const r=await generateAiComposition(brief,{request:async()=>model,recoverLayout:true});
  assert.equal(r.source,'unavailable');assert.equal(r.failureKind,'invalid-layout');assert.ok(r.failureDetails.includes(detail));
 }
 const wrong=structuredClone(ui);wrong.sections[0].elements[0].contentKey='unknown';wrong.sections[0].elements[0].span=13;
 const r=await generateAiComposition(brief,{request:async()=>wrong,recoverLayout:true});assert.equal(r.source,'unavailable');assert.equal(r.failureKind,'content-mismatch');
 const wrongArchitecture=structuredClone(ui);wrongArchitecture.sections[0].id='other';wrongArchitecture.sections[0].elements[0].span=13;
 const p=await generateAiDesign(brief,{request:async(_,{stage})=>stage==='creative'?direction:stage==='ux'?ux:wrongArchitecture});
 assert.equal(p.source,'unavailable');assert.equal(p.failureKind,'architecture-mismatch');assert.deepEqual(p.failureDetails,[]);
});

test('AI team recovers explicit element notation aliases and exact content binding before spatial validation',async()=>{
 const b={content:{title:'Мебель как скульптура',description:'Original work',cta:{role:'action',label:'Explore'}},requiredKeys:['title','description','cta']};
 const planned={sections:[{...ux.sections[0],contentKeys:b.requiredKeys}]};
 const model={sections:[{id:'intro',purpose:'Offer',elements:[
  {type:'h1',contentKey:'Мебель как скульптура',grid:{col:1,colSpan:12,row:1,mobile_order:1},style:{spatial:{type:'extrusion',depth:5}}},
  {role:'paragraph',content_key:'description',layout:{column:1,columnSpan:7,row:2,mobileOrder:2}},
  {role:'button',key:'cta',placement:{column:8,span:5,row:2,mobileOrder:3},style:{spatial:{type:'surface',depth:4,tiltX:3}}}
 ]}]};
 const before=structuredClone(model);
 assert.equal(validateAiComposition(model).valid,false);
 assert.equal((await generateAiComposition(b,{request:async()=>model})).source,'unavailable');
 const calls=[];
 const r=await generateAiDesign(b,{request:async(prompt,{stage})=>{
  calls.push(stage);
  if(stage==='creative')return direction;
  if(stage==='ux')return planned;
  assert.match(prompt,/"contentKey":"cta","roles":\["action"\]/);
  return model;
 }});
 assert.equal(r.source,'ai');assert.deepEqual(calls,['creative','ux','ui']);
 assert.deepEqual(r.warnings,['element notation repaired']);
 assert.deepEqual(r.composition.sections[0].elements.map(e=>[e.role,e.contentKey,e.column,e.span,e.row,e.mobileOrder]),[
  ['heading','title',1,12,1,1],['text','description',1,7,2,2],['action','cta',8,5,2,3]
 ]);
 assert.deepEqual(r.spatialUi,{surfaces:1,extrusions:1,contours:0});
 assert.deepEqual(model,before);
});

test('notation repair refuses ambiguous keys, conflicts and unknown roles; reports precise subrules',async()=>{
 const b={content:{title:'Same text',other:'Same text'},requiredKeys:['title']};
 for(const [mutate,issue] of [
  [e=>{e.role='script';},'element-role'],
  [e=>{e.contentKey='Same text';},'element-content-key'],
  [e=>{delete e.contentKey;e.key='title';e.content_key='other';},'element-content-key'],
  [e=>{delete e.column;delete e.span;delete e.row;delete e.mobileOrder;e.grid={col:1,column:2};},'element-geometry']
 ]){
  const model=structuredClone(ui);mutate(model.sections[0].elements[0]);
  const r=await generateAiComposition(b,{request:async()=>model,recoverContract:true,recoverLayout:true,recoverSpatial:true});
  assert.equal(r.source,'unavailable');assert.equal(r.failureKind,'invalid-layout');assert.ok(r.failureDetails.includes(issue));assert.ok(r.failureDetails.includes('element-placement'));
 }
 const unknown=structuredClone(ui);unknown.sections[0].elements[0].contentKey='made-up';
 const r=await generateAiComposition(b,{request:async()=>unknown,recoverContract:true});
 assert.equal(r.source,'unavailable');assert.equal(r.failureKind,'content-mismatch');assert.deepEqual(r.failureDetails,['element-content-key']);
});

test('notation repair recognizes a unique exact value even when its spelling is a valid key',async()=>{
 const b={content:{title:'Offer'},requiredKeys:['title']};
 const model=structuredClone(ui);model.sections[0].elements[0].contentKey='Offer';
 const r=await generateAiComposition(b,{request:async()=>model,recoverContract:true});
 assert.equal(r.source,'ai');assert.equal(r.composition.sections[0].elements[0].contentKey,'title');
 assert.deepEqual(r.warnings,['element notation repaired']);
 assert.equal((await generateAiComposition(b,{request:async()=>model})).source,'unavailable');
});

test('typed role recovery preserves explicit canonical content keys, geometry and native links',async()=>{
 const b={content:{title:'Offer',description:'Original work',cta:{role:'action',label:'Explore'},hero:{role:'image',alt:'Product'},features:['a','b'],metric:99},requiredKeys:['title','description','cta','hero','features','metric']};
 const roles=['text','action','heading','text','image','metric'];
 const keys=b.requiredKeys;
 const model={sections:[{id:'intro',purpose:'Offer',elements:keys.map((contentKey,i)=>({role:roles[i],contentKey,column:1,span:12,row:i+1,mobileOrder:i+1,...(i===0?{style:{spatial:{type:'extrusion',depth:5}}}:i===2?{style:{spatial:{type:'surface',depth:4,tiltX:3}}}:{})}))}]};
 const before=structuredClone(model);
 const strict=await generateAiComposition(b,{request:async()=>model});
 assert.equal(strict.source,'unavailable');
 assert.equal(strict.failureKind,'invalid-layout'); // Under incorrect roles, optional spatial properties are also invalid.
 const repaired=await generateAiComposition(b,{request:async()=>model,recoverContract:true,recoverSpatial:true,recoverLayout:true});
 assert.equal(repaired.source,'ai');
 assert.deepEqual(repaired.warnings,['content role repaired']);
 assert.deepEqual(repaired.composition.sections[0].elements.map(e=>[e.role,e.contentKey,e.row]),[
  ['heading','title',1],['text','description',2],['action','cta',3],['image','hero',4],['list','features',5],['metric','metric',6]
 ]);
 assert.deepEqual(repaired.spatialUi,{surfaces:1,extrusions:1,contours:0});
 assert.deepEqual(model,before);
 const plain=structuredClone(model);for(const e of plain.sections[0].elements)delete e.style;
 const incompatible=await generateAiComposition(b,{request:async()=>plain});
 assert.equal(incompatible.failureKind,'content-mismatch');assert.deepEqual(incompatible.failureDetails,['element-role']);
});

test('UX schema recovery preserves accepted direction and uses one retry, not a new creative call',async()=>{
 const calls=[];
 const r=await generateAiDesign(brief,{request:async(prompt,{stage})=>{
  calls.push(stage);
  if(stage==='creative')return direction;
  if(stage==='ux'&&calls.length===2)return {sections:[{...ux.sections[0],contentKeys:['invented']}]};
  if(stage==='ux'){assert.match(prompt,/ux-required-content/);assert.match(prompt,/Original/);return ux;}
  return ui;
 }});
 assert.equal(r.source,'ai');assert.equal(r.direction.concept,direction.concept);
 assert.deepEqual(calls,['creative','ux','ux','ui']);
 assert.deepEqual(r.architecture,ux);assert.ok(r.warnings.includes('UX contract corrected'));
});
test('UX notation repair saves a call without replacing section order or content',async()=>{
 const broken={sections:[{...ux.sections[0],contentKeys:[' title ']}],navigation:['intro','intro','invented']};
 const before=structuredClone(broken),calls=[];
 const r=await generateAiDesign(brief,{request:async(_,{stage})=>{calls.push(stage);return stage==='creative'?direction:stage==='ux'?broken:ui;}});
 assert.equal(r.source,'ai');assert.deepEqual(calls,['creative','ux','ui']);
 assert.deepEqual(r.architecture,{...ux,navigation:['intro']});assert.ok(r.warnings.includes('UX notation repaired'));assert.deepEqual(broken,before);
});
test('UX refuses repeated missing content and does not retry transport errors or cancellation',async()=>{
 for(const mode of ['schema','transport','cancel']){
  const calls=[],controller=new AbortController();
  const r=await generateAiDesign(brief,{signal:controller.signal,request:async(_,{stage})=>{
   calls.push(stage);if(stage==='creative')return direction;
   if(mode==='transport')throw Error('provider failed');
   if(mode==='cancel')controller.abort();
   return {sections:[{...ux.sections[0],contentKeys:['invented']}]};
  }});
  assert.equal(r.source,'unavailable');assert.equal(r.stage,'ux');assert.equal(r.composition,null);
  assert.deepEqual(calls,mode==='schema'?['creative','ux','ux']:['creative','ux']);
  assert.equal(r.failureKind,mode==='schema'?'stage-response':mode==='cancel'?'cancelled':'response-unavailable');
  if(mode==='schema')assert.deepEqual(r.failureDetails,['ux-required-content']);
 }
});
