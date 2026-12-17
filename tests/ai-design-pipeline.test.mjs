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

test('director requests a heading and rejects incompatible media roles before rendering', async () => {
 for (const role of ['text','image']) {
   let attempts=0;
   const result=await generateAiDesign(brief,{request:async(prompt,{stage})=>{
     if(stage==='creative') return direction;
     if(stage==='ux') return ux;
     if(++attempts===2){
       assert.match(prompt,role==='text'?/No page heading/:/Incompatible role for title/);
       return ui;
     }
     const broken=structuredClone(ui);
     broken.sections[0].elements[0].role=role;
     return broken;
   }});
   assert.equal(attempts,2);
   assert.equal(result.review.score,100);
 }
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

test('failed contour correction retains the recovered layout and both warnings',async()=>{
 const broken=structuredClone(ui);
 broken.sections[0].style={spatial:{type:'surface',depth:4,contour:[[0,0],[100,100],[0,100],[100,0]]}};
 const calls=[];
 const result=await generateAiDesign(brief,{request:async(prompt,{stage})=>{
  calls.push(stage);if(stage==='creative')return {...direction,spatialIntent:{mode:'contour',rationale:'Product emphasis'}};
  if(stage==='ux')return ux;
  return calls.length===3?broken:null;
 }});
 assert.equal(result.source,'ai');assert.deepEqual(calls,['creative','ux','ui','ui']);
 assert.equal(result.spatialIntent.applied,false);assert.equal(result.spatialUi.surfaces,1);
 assert.deepEqual(result.warnings,['invalid spatial decoration omitted','spatial UI intent not applied']);
});
