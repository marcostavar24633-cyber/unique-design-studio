import test from 'node:test';
import assert from 'node:assert/strict';
import {generateScene,validateScene} from '../src/engine/ai-scene.js';
const object={geometry:'torus',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:0.4,metalness:0.2};
const scene={background:'#ffffff',camera:[0,0,5],objects:[object]};
test('accepts original bounded scene',async()=>assert.equal((await generateScene({}, {request:async()=>scene})).source,'ai'));
test('rejects unsafe and oversized scenes',()=>{
 for(const s of [{...scene,camera:[0,0,0]},{...scene,objects:Array(25).fill(object)},{...scene,objects:[{...object,geometry:'script'}]},{...scene,objects:[{...object,scale:Infinity}]}])assert.equal(validateScene(s).valid,false);
});

test('cylinder survives AI generation and renders an offline fallback',async()=>{
 const input={...scene,objects:[{...object,geometry:'cylinder'}]};
 const result=await generateScene({}, {request:async()=>input});
 assert.equal(result.source,'ai');assert.equal(result.scene.objects[0].geometry,'cylinder');
 const {renderSceneFallback}=await import('../src/engine/ai-scene-preview.js');
 assert.match(renderSceneFallback(result.scene),/<ellipse/);
});

test('octahedron survives generation and has a faceted fallback',async()=>{
 const result=await generateScene({}, {request:async()=>({...scene,objects:[{...object,geometry:'octahedron'}]})});
 assert.equal(result.source,'ai');assert.equal(result.scene.objects[0].geometry,'octahedron');
 const {renderSceneFallback}=await import('../src/engine/ai-scene-preview.js');
 assert.equal((renderSceneFallback(result.scene).match(/<path /g)||[]).length,2);
});

test('procedural knot survives AI validation and SVG fallback',async()=>{
 const result=await generateScene({}, {request:async()=>({...scene,objects:[{...object,geometry:'knot'}]})});
 assert.equal(result.source,'ai');assert.equal(result.scene.objects[0].geometry,'knot');
 const {renderSceneFallback}=await import('../src/engine/ai-scene-preview.js');
 assert.match(renderSceneFallback(result.scene),/stroke-linecap="round"/);
});

test('AI material preset resolves to existing scene material fields',async()=>{
 const result=await generateScene({}, {request:async()=>({...scene,objects:[{...object,materialPreset:'chrome'}]})});
 assert.equal(result.source,'ai');assert.equal(result.scene.objects[0].roughness,.12);assert.equal(result.scene.objects[0].metalness,1);
 assert.equal(validateScene({...scene,objects:[{...object,materialPreset:'constructor'}]}).valid,false);
});

test('rejects sparse coordinate vectors before rendering or export',()=>{
 const sparse=[0,,5];
 for(const input of [{...scene,camera:sparse},{...scene,objects:[{...object,position:sparse}]},{...scene,objects:[{...object,rotation:Array(3)}]}])assert.equal(validateScene(input).valid,false);
 assert.equal(validateScene(scene).valid,true);
});

test('AI scene preserves bounded deformation operations',()=>{
 const deformations=[{type:'twist',amount:1},{type:'wave',amount:.2}];
 const input={...scene,objects:[{...object,deformations}]};
 assert.deepEqual(validateScene(input).scene.objects[0].deformations,deformations);
 for(const invalid of [[{type:'wave',amount:2}],[{type:'unknown',amount:0}],Array(9).fill(deformations[0])])assert.equal(validateScene({...scene,objects:[{...object,deformations:invalid}]}).valid,false);
});

test('rejects sparse deformation lists even before geometry creation',()=>{
 assert.equal(validateScene({...scene,objects:[{...object,deformations:Array(2)}]}).valid,false);
});

test('AI prompt exposes custom contours and semantic parts',async()=>{
 const profile=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
 const result=await generateScene({}, {request:async prompt=>{
  assert.match(prompt,/geometry extrusion/);assert.match(prompt,/shared part names/);
  return {...scene,objects:[{...object,geometry:'extrusion',profile,depth:.2,part:'Frame'}]};
 }});
 assert.equal(result.source,'ai');assert.deepEqual(result.scene.objects[0].profile,profile);assert.equal(result.scene.objects[0].part,'Frame');
});

test('AI generates compound scenes with inherited transforms',async()=>{
 const result=await generateScene({}, {request:async prompt=>{
  assert.match(prompt,/return assemblies instead of objects/);
  assert.match(prompt,/geometry extrusion/);
  return {background:scene.background,camera:scene.camera,assemblies:[{part:'Frame',position:[1,0,0],children:[{geometry:'box',position:[1,0,0]}]}]};
 }});
 assert.equal(result.source,'ai');assert.equal(result.valid,true);assert.deepEqual(result.scene.objects[0].position,[2,0,0]);assert.equal(result.scene.objects[0].part,'Frame');
 const invalid=await generateScene({}, {request:async()=>({...scene,assemblies:[]})});assert.equal(invalid.valid,false);
});

test('scene art direction receives brand palette and material guidance',async()=>{
 const brief={palette:['#123456','#abcdef'],subject:'Ceramic vessel'};
 const result=await generateScene(brief,{request:async prompt=>{
  assert.match(prompt,/coherent material palette/);
  assert.match(prompt,/contrasting roughness/);
  assert.match(prompt,/Ceramic vessel/);
  assert.match(prompt,/#abcdef/);
  return scene;
 }});
 assert.equal(result.source,'ai');
});

test('generated scenes report material and base color fit without another model call',async()=>{
 let calls=0;
 const result=await generateScene({sceneBrief:'frosted glass sculpture and matte metal base'},{
  request:async()=>{
   calls++;
   return {...scene,objects:[{...object,color:scene.background,materialPreset:'chrome'}]};
  }
 });
 assert.equal(calls,1);
 assert.equal(result.source,'ai');
 assert.deepEqual(result.materialReview.issues,[
  {kind:'missing-material',intent:'glass'},
  {kind:'missing-finish',intent:'matte'},
  {kind:'low-base-color-contrast',index:0}
 ]);
 assert.equal(result.scene.objects[0].metalness,1);
});
