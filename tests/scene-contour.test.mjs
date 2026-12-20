import test from 'node:test';
import assert from 'node:assert/strict';
import {generateVectorArt} from '../src/engine/procedural-vector.js';
import {convertSvgSceneTo3d} from '../src/engine/ai-scene-svg-bridge.js';
import {exportSceneProject,importSceneProject} from '../src/engine/ai-scene-project.js';
import {createSceneEditorSession} from '../src/engine/ai-scene-session.js';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';

const polygon={type:'polygon',fill:'#123456',points:[[10,10],[30,10],[30,20],[10,20]]};
const convert=(shape,depth=.25)=>convertSvgSceneTo3d({width:100,height:100,shapes:[shape]},{extrude:true,depth});

test('generated ornaments remain simple across variants',()=>{
 for(const brief of ['Лепестки на закате #fd623c #5b38cd','паттерн','кристалл','паттерн кристалл']){
  for(let variant=0;variant<50;variant++){
   const {scene}=generateVectorArt(brief,{variant});
   const result=convertSvgSceneTo3d(scene,{extrude:true});
   assert.ok(result.valid,brief+' '+variant);
   assert.equal(result.scene.objects.length,scene.shapes.length);
   assert.ok(result.scene.objects.every(o=>o.geometry==='extrusion'));
  }
 }
});

test('extrusion bakes transforms, restores depth and supports undo',()=>{
 const {scene}=convert({...polygon,transform:{rotate:90,origin:[20,15],scale:[2,1],translate:[10,35]}});
 const obj=scene.objects[0];
 assert.deepEqual(obj.position,[0,0,0]);
 assert.equal(obj.scale,.8);
 assert.deepEqual(obj.profile[0],[.5,-.5]);
 assert.match(renderSceneFallback(scene),/<polygon/);
 const editor=createSceneEditorSession(scene);
 editor.select(0);
 assert.ok(editor.update({depth:.4}));
 assert.ok(editor.update({geometry:'box'}));
 assert.equal(editor.snapshot().scene.objects[0].profile,undefined);
 editor.undo();
 assert.equal(editor.snapshot().scene.objects[0].depth,.4);
 editor.undo();
 assert.deepEqual(editor.snapshot().scene,scene);
 assert.deepEqual(importSceneProject(exportSceneProject(scene)).scene,scene);
});

test('rejects open, intersecting, unfilled and malformed contours',()=>{
 for(const shape of [{...polygon,fill:'none'},{...polygon,points:[[0,0],[20,20],[0,20],[20,0]]},
  {type:'path',fill:'#abcdef',commands:[['M',0,0],['L',10,0],['L',10,20]]}]){
  assert.equal(convert(shape).valid,false);
 }
 for(const depth of [0,2,'1',NaN])assert.equal(convert(polygon,depth).valid,false);
 const file=JSON.parse(exportSceneProject(convert(polygon).scene));
 for(const profile of [[[-.5,-.5],[.5,.5],[-.5,.5],[.5,-.5]],[[0,0],['" onload="',1],[0,1]],Array(65).fill([0,0])]){
  file.scene.objects[0].profile=profile;
  assert.equal(importSceneProject(JSON.stringify(file)).valid,false);
 }
});

test('dense profiles round-trip within project size limit',()=>{
 const {scene}=convert(polygon);
 const profile=Array.from({length:64},(_,i)=>[Math.cos(i*Math.PI/32)/2,Math.sin(i*Math.PI/32)/2]);
 scene.objects=Array.from({length:24},()=>({...scene.objects[0],profile}));
 const file=exportSceneProject(scene);
 assert.ok(file&&file.length<128*1024);
 assert.deepEqual(importSceneProject(file).scene,scene);
});
