import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAiDesign} from '../src/engine/ai-design-pipeline.js';
import {generateEnrichedDesign} from '../src/engine/ai-design-enrichment.js';
import {refineAiDesign} from '../src/engine/ai-design-refinement.js';
import {validateCreativeDirection} from '../src/engine/ai-creative-direction.js';
import {generateAiComposition} from '../src/engine/ai-composition.js';
import {renderAiComposition} from '../src/engine/ai-composition-render.js';
import {assessSpatialIntent} from '../src/engine/ai-spatial-intent.js';

const brief={content:{title:'Sculptural product',cta:{href:'#ai-hero',label:'Explore'},body:'Details'},requiredKeys:['title','cta','body']};
const baseDirection={concept:'Original',audience:'Readers',visualLanguage:'Sculptural',typography:'Clear',colorStrategy:'Contrast',imagery:'Vector',motion:'Static',goals:['Explain']};
const direction=mode=>({...baseDirection,spatialIntent:{mode,rationale:'Appropriate visual emphasis'}});
const ux={sections:[{id:'hero',purpose:'Product',journey:'Discover',mobilePriority:'Title',contentKeys:brief.requiredKeys}]};
const element=(role,contentKey,row)=>({role,contentKey,column:1,span:12,row,mobileOrder:row});
const flat=()=>({sections:[{id:'hero',purpose:'Product',elements:[element('heading','title',1),element('action','cta',2),element('text','body',3)]}]});
const shape=[[0,18],[18,0],[86,0],[100,14],[100,80],[80,100],[10,100],[0,90]];
const sculpted=()=>{
 const layout=flat();
 layout.sections[0].elements[0].style={spatial:{type:'extrusion',depth:4}};
 layout.sections[0].elements[1].style={spatial:{type:'surface',depth:5,contour:shape}};
 return layout;
};
const provider=(mode,replies,calls)=>async(prompt,{stage})=>{
 calls.push({stage,prompt});
 if(stage==='creative')return direction(mode);
 if(stage==='ux')return ux;
 return replies.shift();
};

test('AI chooses intent and UI creates original contour and relief automatically after one correction',async()=>{
 const calls=[];
 const result=await generateAiDesign(brief,{request:provider('contour',[flat(),sculpted()],calls)});
 assert.equal(result.source,'ai');assert.equal(result.attempts,2);
 assert.deepEqual(calls.map(c=>c.stage),['creative','ux','ui','ui']);
 assert.match(calls[0].prompt,/Choose spatialIntent/);
 assert.match(calls[2].prompt,/"spatialIntent":\{"mode":"contour"/);
 assert.match(calls[3].prompt,/creative spatial intent is contour/);
 assert.equal(result.spatialIntent.applied,true);
 assert.deepEqual(result.spatialUi,{surfaces:1,extrusions:1,contours:1});
 const {html}=renderAiComposition(result.composition,brief.content);
 assert.match(html,/data-ai-spatial-contour="true"/);
 assert.match(html,/data-ai-spatial-ui="extrusion"/);
 assert.match(html,/<a href="#ai-hero">Explore<\/a>/);
 assert.deepEqual(result.composition.sections[0].elements[1].style.spatial.contour,shape);
});

test('flat direction is normalized and repaired within the existing budget',async()=>{
 const calls=[];
 const r=await generateAiDesign(brief,{request:provider('flat',[flat(),sculpted()],calls)});
 assert.equal(r.source,'ai');assert.equal(r.attempts,2);
 assert.deepEqual(r.spatialUi,{surfaces:1,extrusions:1,contours:1});
 assert.equal(r.spatialIntent.applied,true);
 assert.equal(calls.length,4);
});

test('failed mandatory correction rejects the incomplete site',async()=>{
 for(const second of [flat(),null]){
  const calls=[];
  const r=await generateEnrichedDesign(brief,{request:provider('contour',[flat(),second],calls),svg:false,motion:false,scene:false});
  assert.equal(r.source,'unavailable');
  assert.equal(r.composition,null);assert.equal(calls.length,4);
 }
});

test('refinement cannot silently remove a realized art direction',async()=>{
 const layout=sculpted();layout.sections[0].elements[2].style={fontSize:12,mobileFontSize:12};
 const initial=await generateAiComposition(brief,{request:async()=>layout});
 const refined=await refineAiDesign({...initial,direction:direction('contour'),architecture:ux},brief,{target:100,maxAttempts:1,request:async()=>flat()});
 assert.equal(refined.spatialIntent.applied,true);assert.equal(refined.spatialUi.contours,1);
 assert.deepEqual(refined.refinement.history,[{accepted:false,reason:'spatial intent regression'}]);
});

test('legacy direction remains valid and malformed optional intent is not treated as a directive',()=>{
 assert.equal(validateCreativeDirection(baseDirection).valid,true);
 for(const spatialIntent of [{mode:'unknown',rationale:'x'},{mode:'relief',rationale:''},'contour',null]){
  const r=validateCreativeDirection({...baseDirection,spatialIntent});
  assert.equal(r.valid,true);assert.equal(r.direction.spatialIntent,undefined);
  assert.equal(assessSpatialIntent(flat(),spatialIntent),null);
 }
});

test('legacy flat direction preserves generated relief without touching source data',async()=>{
 const input=sculpted(),calls=[];
 input.lighting={angle:195};
 input.sections[0].style={gap:32,spatial:{type:'surface',depth:6}};
 input.sections[0].elements[0].style.fontSize=44;
 const original=structuredClone(input);
 const result=await generateAiDesign(brief,{request:provider('flat',[input],calls)});
 assert.deepEqual(calls.map(c=>c.stage),['creative','ux','ui']);
 assert.equal(result.spatialIntent.applied,true);
 assert.deepEqual(result.spatialUi,{surfaces:2,extrusions:1,contours:1});
 assert.deepEqual(result.composition.lighting,{angle:195});
 assert.equal(result.composition.sections[0].style.gap,32);
 assert.equal(result.composition.sections[0].elements[0].style.fontSize,44);
 assert.deepEqual(input,original);
 const strict=await generateAiComposition({...brief,creativeDirection:direction('flat')},{request:async()=>input});
 assert.equal(strict.spatialUi.contours,1);
});

test('missing relief is recovered locally after the bounded UI retry',async()=>{
 const calls=[];
 const result=await generateAiDesign(brief,{request:provider('relief',[flat(),flat()],calls)});
 assert.equal(result.source,'ai');
 assert.equal(result.attempts,2);
 assert.equal(result.spatialIntent.applied,true);
 assert.ok(result.spatialUi.extrusions+result.spatialUi.surfaces>0);
 assert.deepEqual(calls.map(c=>c.stage),['creative','ux','ui','ui']);
});
