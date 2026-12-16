import test from 'node:test';
import assert from 'node:assert/strict';
import {exportSceneProject,importSceneProject} from '../src/engine/ai-scene-project.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
test('UTF-8 project limit counts bytes rather than characters',()=>{
 const file=exportSceneProject(scene,{name:'Проект'});
 assert.equal(importSceneProject(file).valid,true);
 const oversized=JSON.stringify({...JSON.parse(file),padding:'я'.repeat(70000)});
 assert.ok(oversized.length<128*1024);
 assert.equal(importSceneProject(oversized).error,'invalid-size');
});
