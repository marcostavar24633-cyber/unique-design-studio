import test from 'node:test';
import assert from 'node:assert/strict';
import {generateScene,validateScene} from '../src/engine/ai-scene.js';
const object={geometry:'torus',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:0.4,metalness:0.2};
const scene={background:'#ffffff',camera:[0,0,5],objects:[object]};
test('accepts original bounded scene',async()=>assert.equal((await generateScene({}, {request:async()=>scene})).source,'ai'));
test('rejects unsafe and oversized scenes',()=>{
 for(const s of [{...scene,camera:[0,0,0]},{...scene,objects:Array(25).fill(object)},{...scene,objects:[{...object,geometry:'script'}]},{...scene,objects:[{...object,scale:Infinity}]}])assert.equal(validateScene(s).valid,false);
});
