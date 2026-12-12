import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePhysicalMaterial,createPhysicalSceneMaterial} from '../src/engine/ai-scene-physical-materials.js';
test('physical material fields are bounded and reject unknown keys',()=>{
 const glass={transmission:1,ior:1.5,thickness:.4,clearcoat:1};
 assert.deepEqual(validatePhysicalMaterial(glass),glass);
 for(const bad of [{ior:3},{transmission:-1},{opacity:NaN},{map:'https://example.com'},{clearcoat:Infinity},[]])assert.equal(validatePhysicalMaterial(bad),null);
});
test('physical material factory retains standard fallback',()=>{
 class Standard{constructor(options){this.options=options;}}
 class Physical extends Standard{}
 const object={color:'#ffffff',roughness:.1,metalness:0,physical:{transmission:1,ior:1.5}};
 assert.ok(createPhysicalSceneMaterial({MeshStandardMaterial:Standard,MeshPhysicalMaterial:Physical},object) instanceof Physical);
 assert.equal(createPhysicalSceneMaterial({MeshStandardMaterial:Standard},object).options.transmission,undefined);
 assert.ok(createPhysicalSceneMaterial({MeshStandardMaterial:Standard},{color:'#ffffff'}) instanceof Standard);
});
