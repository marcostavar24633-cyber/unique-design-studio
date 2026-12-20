import test from 'node:test';
import assert from 'node:assert/strict';
import {generateVectorArt} from '../src/engine/procedural-vector.js';
import {renderDecorativeSvg} from '../src/engine/ai-svg.js';
import {convertSvgSceneTo3d} from '../src/engine/ai-scene-svg-bridge.js';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';
import {exportSceneProject,importSceneProject} from '../src/engine/ai-scene-project.js';
import {editSceneObject} from '../src/engine/ai-scene-editor.js';
import {createPolygonExtrusion} from '../src/engine/ai-svg-extrusion.js';

const rect=(x,y,w,h)=>[['M',x,y],['L',x+w,y],['L',x+w,y+h],['L',x,y+h],['Z']];
const outer=rect(0,0,100,100),inner=rect(10,10,35,35);
const scene=(commands,fillRule='evenodd')=>({width:100,height:100,shapes:[{type:'path',commands,fillRule,fill:'#336699'}]});
const convert=(commands,rule)=>convertSvgSceneTo3d(scene(commands,rule),{extrude:true});

test('SVG, project, edits and fallback preserve cutouts with a shared transform',()=>{
 const input=scene([...outer,...inner,...rect(65,65,20,20)]);
 input.shapes[0].transform={rotate:90,origin:[50,50]};
 assert.match(renderDecorativeSvg(input),/fill-rule="evenodd"/);
 const result=convertSvgSceneTo3d(input,{extrude:true});
 const object=result.scene.objects[0];
 assert.equal(object.holes.length,2);
 assert.deepEqual(object.holes[0][0],[.4,-.4]);
 assert.deepEqual(importSceneProject(exportSceneProject(result.scene)).scene,result.scene);
 assert.match(renderSceneFallback(result.scene),/fill-rule="evenodd" d="M .* Z M .* Z M .* Z"/);
 const edited=editSceneObject(result.scene,0,{depth:.8});
 assert.deepEqual(edited.scene.objects[0].holes,object.holes);
 assert.equal(editSceneObject(result.scene,0,{profile:object.profile}).scene.objects[0].holes,undefined);
 const file=JSON.parse(exportSceneProject(result.scene));
 file.scene.objects[0].holes[0][0]=[1,1];
 assert.equal(importSceneProject(JSON.stringify(file)).valid,false);
});

test('rejects touching, intersecting, nested, open and excess cutouts',()=>{
 for(const extra of [rect(0,10,5,5),rect(90,90,20,20),rect(110,110,5,5),
  [...inner,...rect(15,15,5,5)],[...inner,...rect(40,40,20,20)],inner.slice(0,-1),
  Array.from({length:5},(_,i)=>rect(5+i*15,5,10,10)).flat()]){
  assert.equal(convert([...outer,...extra]).valid,false);
 }
 assert.equal(convert([...outer,...inner],'nonzero').valid,false);
 assert.equal(convert([...outer,['M',10,10],['L',10,45],['L',45,45],['L',45,10],['Z']],'nonzero').valid,true);
 assert.throws(()=>renderDecorativeSvg(scene(outer,'evenodd" onload="bad')));
});

test('three geometry receives opposite winding for cutouts',()=>{
 class Path{points=[];moveTo(...p){this.points.push(p);}lineTo(...p){this.points.push(p);}closePath(){}}
 class Shape extends Path{holes=[];}
 class ExtrudeGeometry{constructor(shape){this.shape=shape;}center(){}}
 const obj=convert([...outer,...inner]).scene.objects[0];
 const g=createPolygonExtrusion({Path,Shape,ExtrudeGeometry},obj.profile,obj.depth,obj.holes);
 assert.equal(g.shape.holes.length,1);
 assert.deepEqual(g.shape.holes[0].points[0],[-.4,.05]);
});

test('procedural rings fit the shared vertex and file budgets',()=>{
 for(const brief of ['кольца','паттерн из колец']){
  for(let variant=0;variant<10;variant++){
   const input=generateVectorArt(brief,{variant});
   const result=convertSvgSceneTo3d(input.scene,{extrude:true});
   assert.ok(result.valid);
   assert.ok(result.scene.objects.every(o=>o.profile.length===32&&o.holes[0].length===32));
   assert.ok(importSceneProject(exportSceneProject(result.scene)).valid);
  }
 }
});
