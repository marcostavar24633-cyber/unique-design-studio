import test from 'node:test';
import assert from 'node:assert/strict';
import {selectSceneObject,nudgeSelectedObject,sceneEditorKeyAction} from '../src/engine/ai-scene-interaction.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2},{geometry:'sphere',position:[1,0,0],rotation:[0,0,0],scale:1,color:'#abcdef',roughness:.5,metalness:.2}]};
test('selects only existing scene objects',()=>{assert.equal(selectSceneObject(scene,1).selectedIndex,1);assert.equal(selectSceneObject(scene,3).selectedIndex,null);});
test('keyboard nudge moves selected object and preserves others',()=>{const result=nudgeSelectedObject(scene,1,{axis:'x',amount:.1});assert.equal(result.valid,true);assert.equal(result.scene.objects[1].position[0],1.1);assert.equal(result.scene.objects[0].position[0],0);});
test('rejects invalid nudge and maps accessible keyboard controls',()=>{assert.equal(nudgeSelectedObject(scene,0,{axis:'q',amount:1}).valid,false);assert.deepEqual(sceneEditorKeyAction('PageUp',{selectedIndex:0}),{type:'nudge',axis:'z',amount:.1,index:0});assert.equal(sceneEditorKeyAction('Escape',{selectedIndex:0}),null);});
