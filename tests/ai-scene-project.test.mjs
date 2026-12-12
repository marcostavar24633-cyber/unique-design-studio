import test from 'node:test';
import assert from 'node:assert/strict';
import {exportSceneProject,importSceneProject} from '../src/engine/ai-scene-project.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
test('exports and restores a versioned scene project',()=>{
 const file=exportSceneProject(scene,{name:'Landing hero'});const restored=importSceneProject(file);
 assert.equal(restored.valid,true);assert.equal(restored.name,'Landing hero');assert.deepEqual(restored.scene,scene);assert.equal(restored.version,1);
});
test('rejects invalid JSON, oversized and unsupported project formats',()=>{
 assert.equal(importSceneProject('{').error,'invalid-json');
 assert.equal(importSceneProject('x'.repeat(128*1024+1)).error,'invalid-size');
 assert.equal(importSceneProject(JSON.stringify({format:'other',version:1,name:'x',scene})).error,'unsupported-format');
});
test('rejects invalid scenes and unsafe export metadata',()=>{
 const file=JSON.parse(exportSceneProject(scene));file.scene.objects[0].position=[999,0,0];
 assert.equal(importSceneProject(JSON.stringify(file)).error,'invalid-scene');
 assert.equal(exportSceneProject(scene,{name:' '.repeat(2)}),null);
});
