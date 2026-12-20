import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneEditorSession} from '../src/engine/ai-scene-session.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
test('selected property and gizmo edits share undo redo history',()=>{
 const changes=[];const s=createSceneEditorSession(scene,{onChange:v=>changes.push(v)});assert.equal(s.select(0),0);
 assert.equal(s.update({color:'#abcdef'}),true);assert.equal(s.transform({mode:'translate',axis:'x',delta:2}),true);
 assert.equal(s.snapshot().scene.objects[0].position[0],2);assert.equal(s.undo(),true);assert.equal(s.snapshot().scene.objects[0].position[0],0);assert.equal(s.redo(),true);assert.equal(s.snapshot().scene.objects[0].position[0],2);assert.equal(changes.length,4);
});
test('invalid edits and missing selection do not pollute history',()=>{
 const s=createSceneEditorSession(scene);assert.equal(s.update({scale:2}),false);s.select(0);assert.equal(s.update({scale:99}),false);assert.equal(s.snapshot().length,1);assert.equal(s.reset({...scene,objects:[]}),false);
});
test('selection clears when resetting a valid scene',()=>{
 const s=createSceneEditorSession(scene);s.select(0);assert.equal(s.reset(scene),true);assert.equal(s.snapshot().selectedIndex,null);
});

test('session transform and property edits publish immutable snapshots',()=>{
 const snapshots=[];const s=createSceneEditorSession(scene,{onChange:v=>snapshots.push(v)});s.select(0);
 assert.equal(s.update({roughness:.7}),true);assert.equal(s.transform({mode:'rotate',axis:'z',delta:.25}),true);
 assert.equal(s.snapshot().scene.objects[0].rotation[2],.25);assert.equal(s.undo(),true);assert.equal(s.snapshot().scene.objects[0].rotation[2],0);
 assert.equal(s.snapshot().scene.objects[0].roughness,.7);assert.equal(snapshots.length,3);
});

test('session schedules autosave after edits and flushes pending project save',()=>{
 const saved=[];const autosave={schedule:value=>saved.push(value),flush:()=>true,dispose:()=>true};
 const s=createSceneEditorSession(scene,{autosave});s.select(0);assert.equal(s.update({scale:1.5}),true);
 assert.equal(saved.length,1);assert.equal(saved[0].objects[0].scale,1.5);assert.equal(s.flushAutosave(),true);assert.equal(s.dispose(),true);
});

test('adds and removes objects while keeping valid selection and undo history',()=>{
 const s=createSceneEditorSession(scene);assert.equal(s.addObject(),true);assert.equal(s.snapshot().scene.objects.length,2);assert.equal(s.snapshot().selectedIndex,1);
 assert.equal(s.removeSelectedObject(),true);assert.equal(s.snapshot().scene.objects.length,1);assert.equal(s.snapshot().selectedIndex,0);
 assert.equal(s.removeSelectedObject(),false);assert.equal(s.undo(),true);assert.equal(s.snapshot().scene.objects.length,2);
});
test('refuses invalid or over-limit object additions',()=>{
 const s=createSceneEditorSession(scene);assert.equal(s.addObject({geometry:'invalid'}),false);for(let i=0;i<23;i++)assert.equal(s.addObject(),true);assert.equal(s.addObject(),false);assert.equal(s.snapshot().scene.objects.length,24);
});

test('batch append validates every object before one undoable autosave',()=>{
 const saves=[];
 const editor=createSceneEditorSession(scene,{autosave:{schedule:value=>saves.push(value)}});
 const box=scene.objects[0];
 for(const invalid of [[],[box,{...box,scale:-1}],Array(24).fill(box)]){
  assert.equal(editor.appendObjects(invalid),false);
  assert.equal(editor.snapshot().canUndo,false);
 }
 assert.equal(saves.length,0);
 assert.ok(editor.appendObjects([box,box]));
 assert.equal(saves.length,1);
 assert.equal(editor.snapshot().selectedIndex,1);
 assert.ok(editor.undo());
 assert.equal(editor.snapshot().selectedIndex,0);
 assert.equal(editor.snapshot().scene.objects.length,1);
 assert.ok(editor.redo());
 assert.equal(editor.snapshot().scene.objects.length,3);
});
