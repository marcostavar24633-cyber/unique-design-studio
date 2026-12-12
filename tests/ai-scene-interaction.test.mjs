import test from 'node:test';
import assert from 'node:assert/strict';
import {selectSceneObject,nudgeSelectedObject,sceneEditorKeyAction,createScenePointerController} from '../src/engine/ai-scene-interaction.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2},{geometry:'sphere',position:[1,0,0],rotation:[0,0,0],scale:1,color:'#abcdef',roughness:.5,metalness:.2}]};
test('selects only existing scene objects',()=>{assert.equal(selectSceneObject(scene,1).selectedIndex,1);assert.equal(selectSceneObject(scene,3).selectedIndex,null);});
test('keyboard nudge moves selected object and preserves others',()=>{const result=nudgeSelectedObject(scene,1,{axis:'x',amount:.1});assert.equal(result.valid,true);assert.equal(result.scene.objects[1].position[0],1.1);assert.equal(result.scene.objects[0].position[0],0);});
test('rejects invalid nudge and maps accessible keyboard controls',()=>{assert.equal(nudgeSelectedObject(scene,0,{axis:'q',amount:1}).valid,false);assert.deepEqual(sceneEditorKeyAction('PageUp',{selectedIndex:0}),{type:'nudge',axis:'z',amount:.1,index:0});assert.equal(sceneEditorKeyAction('Escape',{selectedIndex:0}),null);});

test('pointer tap selects once and drag emits deltas without selecting',()=>{
 const selected=[],moves=[];
 const c=createScenePointerController({pick:()=>1,onSelect:i=>selected.push(i),onMove:d=>moves.push(d)});
 c.pointerDown({pointerId:7,clientX:10,clientY:10});c.pointerUp({pointerId:7,clientX:10,clientY:10});
 assert.deepEqual(selected,[1]);
 c.pointerDown({pointerId:8,clientX:0,clientY:0});c.pointerMove({pointerId:8,clientX:8,clientY:0});c.pointerMove({pointerId:8,clientX:12,clientY:3});c.pointerUp({pointerId:8,clientX:12,clientY:3});
 assert.equal(selected.length,1);assert.deepEqual(moves.map(m=>[m.dx,m.dy]),[[8,0],[4,3]]);
});
test('pointer cancel and unrelated pointers do not change selection',()=>{
 const selected=[];const c=createScenePointerController({pick:()=>0,onSelect:i=>selected.push(i),onMove:()=>{}});
 c.pointerDown({pointerId:1,clientX:0,clientY:0});c.pointerUp({pointerId:2,clientX:0,clientY:0});assert.equal(selected.length,0);c.cancel();assert.equal(selected.length,0);
});
