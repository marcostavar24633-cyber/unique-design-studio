import test from 'node:test';
import assert from 'node:assert/strict';
import {generateScene} from '../src/engine/ai-scene.js';
import {renderEnrichment} from '../src/engine/ai-enrichment-render.js';
import {exportSceneProject,importSceneProject} from '../src/engine/ai-scene-project.js';

const profile=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
const holes=[[[-.2,-.2],[-.2,.2],[.2,.2],[.2,-.2]]];
const input=()=>({background:'#ffffff',camera:[0,0,8],
 objects:[{geometry:'sphere',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}],
 assemblies:[{part:'Frame',position:[1,0,0],scale:2,color:'#abcdef',physical:{clearcoat:.6},
  children:[{geometry:'extrusion',profile,holes,depth:.2,scale:.5,position:[1,0,0],materialPreset:'chrome',deformations:[{type:'twist',amount:.3}]},
   {geometry:'box',position:[0,1,0],scale:.5}]}]});
const generate=(data,options={})=>generateScene({concept:'Original modular sculpture'},{request:async()=>JSON.stringify(data),...options});

test('AI compound response integrates custom contours, transforms, material and existing export',async()=>{
 const result=await generate(input(),{graphicsMode:'professional',deviceOptions:{mobile:true}});
 assert.equal(result.source,'ai');assert.equal(result.valid,true);
 const [flat,frame,sibling]=result.scene.objects;
 assert.equal(flat.geometry,'sphere');assert.equal(frame.geometry,'extrusion');
 assert.deepEqual(frame.profile,profile);assert.deepEqual(frame.holes,holes);assert.equal(frame.depth,.2);
 assert.deepEqual(frame.position,[3,0,0]);assert.equal(frame.scale,1);assert.equal(frame.part,'Frame');
 assert.equal(frame.metalness,1);assert.equal(frame.roughness,.12);assert.equal(frame.physical.clearcoat,.6);
 assert.equal(sibling.metalness,.15);assert.equal(sibling.deformations,undefined);
 assert.deepEqual(frame.deformations,[{type:'twist',amount:.3}]);
 const file=exportSceneProject(result.scene,{name:'Original compound scene'});
 assert.deepEqual(importSceneProject(file).scene,result.scene);
 for(const interactive of [false,true]){
  const rendered=renderEnrichment({html:'<main></main>',css:''},{sections:[]},{spatial:result},{interactive});
  assert.deepEqual(rendered.warnings,[]);
  assert.match(rendered.html,interactive?/data-uds-player/:/ai-scene-fallback/);
 }
});

test('AI compound response fails closed on mixed malformed data and preserves device budget',async()=>{
 for(const objects of [null,42,'invalid',{}]){
  const result=await generate({...input(),objects});
  assert.equal(result.valid,false);assert.equal(result.source,'unavailable');
 }
 const oversized=input();
 oversized.assemblies[0].children=Array.from({length:8},()=>({geometry:'box',scale:.5}));
 assert.equal((await generate(oversized,{graphicsMode:'professional',deviceOptions:{mobile:true}})).valid,false);
 const broken=input();broken.assemblies[0].children[0].materialPreset='unknown';
 assert.equal((await generate(broken)).source,'unavailable');
 const sparse=input();sparse.assemblies[0].position=[0,,0];
 const result=await generateScene({}, {request:async()=>sparse});assert.equal(result.valid,false);
});
