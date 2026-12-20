import test from 'node:test';
import assert from 'node:assert/strict';
import {getSelectedObjectProperties,updateSelectedObjectProperty,createPropertyControlModel} from '../src/engine/ai-scene-properties.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
test('selected object exposes editable properties and control definitions',()=>{
 const model=createPropertyControlModel(scene,0);assert.equal(model.geometry,'box');assert.equal(model.controls.length,7);assert.equal(model.controls[0].type,'vector3');assert.equal(model.controls[3].type,'color');
});
test('geometry control model exposes the procedural knot option',()=>{
 const model=createPropertyControlModel(scene,0);
 const geometry=model.controls.find(control=>control.key==='geometry');
 assert.ok(geometry.options.includes('knot'));
});
test('property updates are validated and immutable',()=>{
 const result=updateSelectedObjectProperty(scene,0,'roughness',.8);assert.equal(result.valid,true);assert.equal(result.scene.objects[0].roughness,.8);assert.equal(scene.objects[0].roughness,.5);
 assert.equal(updateSelectedObjectProperty(scene,0,'position',[50,0,0]).valid,false);assert.equal(updateSelectedObjectProperty(scene,0,'onClick','x').valid,false);
});
test('invalid selection has no property panel model',()=>{assert.equal(getSelectedObjectProperties(scene,4),null);assert.equal(createPropertyControlModel(scene,-1),null);});
