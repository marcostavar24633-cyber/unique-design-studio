import test from 'node:test';
import assert from 'node:assert/strict';
import {applySceneGizmo,sceneGizmoModel} from '../src/engine/ai-scene-gizmos.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
test('gizmo translates and rotates along selected axis',()=>{
 const moved=applySceneGizmo(scene,0,{mode:'translate',axis:'z',delta:2});assert.equal(moved.scene.objects[0].position[2],2);
 const rotated=applySceneGizmo(scene,0,{mode:'rotate',axis:'y',delta:.5});assert.equal(rotated.scene.objects[0].rotation[1],.5);
});
test('gizmo scales within limits and rejects unsafe values',()=>{
 assert.equal(applySceneGizmo(scene,0,{mode:'scale',delta:9}).scene.objects[0].scale,5);
 assert.equal(applySceneGizmo(scene,0,{mode:'scale',delta:-9}).scene.objects[0].scale,.1);
 assert.equal(applySceneGizmo(scene,0,{mode:'hack',delta:1}).valid,false);
 assert.equal(applySceneGizmo(scene,0,{axis:'q',delta:1}).valid,false);
});
test('gizmo model describes selected object controls',()=>{assert.equal(sceneGizmoModel(0).axes.length,3);assert.equal(sceneGizmoModel(-1),null);});
