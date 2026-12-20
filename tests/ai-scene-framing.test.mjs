import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewSceneFraming} from '../src/engine/ai-scene-framing.js';
const object={geometry:'sphere',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.4,metalness:.2};
const scene={background:'#ffffff',camera:[0,0,5],objects:[object]};
test('centered object is visible even on narrow screens',()=>{
 assert.deepEqual(reviewSceneFraming(scene,{aspect:.5}),{valid:true,issues:[]});
});
test('narrow framing detects an off-center object missed by desktop',()=>{
 const input={...scene,objects:[{...object,position:[1.5,0,0]}]};
 assert.deepEqual(reviewSceneFraming(input,{aspect:1.6}).issues,[]);
 assert.deepEqual(reviewSceneFraming(input,{aspect:.5}).issues,[{index:0,kind:'center-outside-frame'}]);
});
test('behind-camera and invalid input are distinguished',()=>{
 assert.deepEqual(reviewSceneFraming({...scene,objects:[{...object,position:[0,0,6]}]}).issues,[{index:0,kind:'behind-camera'}]);
 assert.equal(reviewSceneFraming(scene,{aspect:0}).valid,false);
 assert.equal(reviewSceneFraming({...scene,camera:[0,0,0]}).valid,false);
});
test('vertical camera remains numerically stable',()=>{
 assert.deepEqual(reviewSceneFraming({...scene,camera:[0,5,0]}),{valid:true,issues:[]});
});
