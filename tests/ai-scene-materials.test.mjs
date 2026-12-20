import test from 'node:test';
import assert from 'node:assert/strict';
import {sceneMaterialNames,sceneMaterialPreset,applySceneMaterialPreset} from '../src/engine/ai-scene-materials.js';
test('material presets are bounded and independent',()=>{
 for(const name of sceneMaterialNames){
 const p=sceneMaterialPreset(name);
 assert.ok(p.roughness>=0&&p.roughness<=1&&p.metalness>=0&&p.metalness<=1);
 p.roughness=99;assert.notEqual(sceneMaterialPreset(name).roughness,99);
 }
 assert.equal(sceneMaterialPreset('constructor'),null);
 const original={color:'#123456',roughness:1};
 assert.deepEqual(applySceneMaterialPreset(original,'chrome'),{color:'#123456',roughness:.12,metalness:1});
 assert.equal(original.roughness,1);
});

import {validatePhysicalMaterial} from '../src/engine/ai-scene-physical-materials.js';
test('new physical presets are valid and nested values are independent',()=>{
 for(const name of ['glass','frostedGlass','acrylic','lacquer']){
  const preset=sceneMaterialPreset(name);
  assert.deepEqual(validatePhysicalMaterial(preset.physical),preset.physical);
  const original=sceneMaterialPreset(name);
  preset.physical.opacity=0;
  assert.deepEqual(sceneMaterialPreset(name),original);
 }
 assert.equal(sceneMaterialPreset('polishedMetal').metalness,1);
 assert.ok(sceneMaterialPreset('frostedGlass').roughness>sceneMaterialPreset('glass').roughness);
});

import {validateScene} from '../src/engine/ai-scene.js';
test('scene preserves explicit physical overrides and rejects invalid ones',()=>{
 const object={geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#ffffff',materialPreset:'glass'};
 const scene=physical=>validateScene({background:'#ffffff',camera:[0,0,5],objects:[{...object,...(physical===undefined?{}:{physical})}]});
 const defaults=scene();assert.equal(defaults.valid,true);assert.deepEqual(defaults.scene.objects[0].physical,sceneMaterialPreset('glass').physical);
 const custom=scene({transmission:.4,ior:1.3});assert.equal(custom.valid,true);assert.deepEqual(custom.scene.objects[0].physical,{transmission:.4,ior:1.3});
 assert.equal(scene({transmission:2}).valid,false);
});
