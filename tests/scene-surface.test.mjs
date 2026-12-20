import test from 'node:test';
import assert from 'node:assert/strict';
import {generateProceduralScene} from '../src/engine/procedural-scene.js';
import {sceneGeometry} from '../src/engine/scene-geometry.js';
import {surfaceNames} from '../src/engine/scene-surface.js';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';
import {editSceneObject} from '../src/engine/ai-scene-editor.js';
import {exportSceneProject,importSceneProject} from '../src/engine/ai-scene-project.js';

test('named surfaces are opt-in, editable and transferable to saved projects',()=>{
 const {scene}=generateProceduralScene('Капля, ребристое веретено, гладкая органическая форма');
 assert.deepEqual(scene.objects.map(o=>o.geometry),surfaceNames);
 assert.deepEqual(scene.objects.map(o=>o.relief),[.75,1,.2]);
 for(let i=0;i<32;i++){
  const result=generateProceduralScene('design '+i);
  assert.ok(result.automatic);
  assert.ok(result.scene.objects.every(o=>!surfaceNames.includes(o.geometry)));
 }
 for(const relief of [-1,1.1,null,NaN,'0'])assert.equal(editSceneObject(scene,0,{relief}).valid,false);
 const edited=editSceneObject(scene,0,{relief:0}).scene;
 assert.deepEqual(importSceneProject(exportSceneProject(edited)).scene,edited);
 assert.notEqual(renderSceneFallback(scene),renderSceneFallback(edited));
 assert.doesNotMatch(renderSceneFallback(scene),/NaN|Infinity|undefined/);
 assert.equal(editSceneObject(edited,0,{geometry:'box'}).scene.objects[0].relief,undefined);
});

test('indexed surfaces have closed seams, shared poles and consistent edge orientation',()=>{
 const T={
  Float32BufferAttribute:Float32Array,
  BufferGeometry:class{
   setAttribute(_,points){this.points=points;}
   setIndex(indices){this.indices=indices;}
   computeVertexNormals(){}
  }
 };
 for(const geometry of surfaceNames)for(const relief of [0,1]){
  const {points,indices}=sceneGeometry(T,{geometry,relief});
  assert.ok(points.every(Number.isFinite));
  assert.ok(indices.length/3<8000);
  const edges=new Set();
  for(let i=0;i<indices.length;i+=3){
   for(let j=0;j<3;j++){
    const a=indices[i+j],b=indices[i+(j+1)%3];
    assert.ok(a!==b&&a>=0&&a<points.length/3);
    edges.add(a+':'+b);
   }
  }
  assert.equal(edges.size,indices.length);
  for(const key of edges)assert.ok(edges.has(key.split(':').reverse().join(':')));
 }
});
