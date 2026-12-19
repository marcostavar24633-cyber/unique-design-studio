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
