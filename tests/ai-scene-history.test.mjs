import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneHistory} from '../src/engine/ai-scene-history.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
const moved={...scene,objects:[{...scene.objects[0],position:[1,0,0]}]};
test('undo and redo restore immutable validated snapshots',()=>{
 const h=createSceneHistory(scene);assert.equal(h.commit(moved),true);assert.equal(h.undo(),true);assert.deepEqual(h.snapshot().scene,scene);assert.equal(h.redo(),true);assert.deepEqual(h.snapshot().scene,moved);
});
test('new edits clear redo and invalid edits are rejected',()=>{
 const h=createSceneHistory(scene);h.commit(moved);h.undo();assert.equal(h.commit({...scene,objects:[]}),false);assert.equal(h.snapshot().canRedo,true);
 const other={...scene,background:'#000000'};h.commit(other);assert.equal(h.snapshot().canRedo,false);
});
test('history remains bounded and reset clears prior versions',()=>{
 const h=createSceneHistory(scene,{limit:3});for(let i=1;i<6;i++)h.commit({...scene,background:'#'+i.toString(16).padStart(6,'0')});assert.equal(h.snapshot().length,3);assert.equal(h.reset(scene),true);assert.equal(h.snapshot().length,1);
});
