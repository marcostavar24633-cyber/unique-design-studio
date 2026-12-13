import test from 'node:test';
import assert from 'node:assert/strict';
import {editSceneObject,serializeScene} from '../src/engine/ai-scene-editor.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
test('edits selected object immutably and serializes validated scene',()=>{
 const result=editSceneObject(scene,0,{position:[1,2,3],color:'#abcdef',scale:2});
 assert.equal(result.valid,true);assert.deepEqual(scene.objects[0].position,[0,0,0]);assert.deepEqual(result.scene.objects[0].position,[1,2,3]);
 assert.equal(JSON.parse(serializeScene(result.scene)).objects[0].color,'#abcdef');
});
test('rejects invalid object index, out-of-range values and unknown keys',()=>{
 assert.equal(editSceneObject(scene,4,{scale:2}).valid,false);
 assert.equal(editSceneObject(scene,0,{scale:99}).valid,false);
 assert.equal(editSceneObject(scene,0,{script:'alert(1)'}).valid,false);
 assert.equal(editSceneObject(scene,0,{position:[NaN,0,0]}).valid,false);
});
test('supports the procedural knot geometry without changing other scene data',()=>{
 const result=editSceneObject(scene,0,{geometry:'knot'});
 assert.equal(result.valid,true);assert.equal(result.scene.objects[0].geometry,'knot');
 assert.equal(scene.objects[0].geometry,'box');
});
test('invalid scenes cannot be serialized',()=>assert.equal(serializeScene({...scene,objects:[]}),null));
