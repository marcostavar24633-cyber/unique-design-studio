import test from 'node:test';
import assert from 'node:assert/strict';
import {mountInteractiveScene} from '../src/engine/ai-scene-interactive.js';
test('invalid input or missing renderer returns fallback signal',()=>{
 assert.equal(mountInteractiveScene({},{}),null);
 assert.equal(mountInteractiveScene({}, {background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]}),null);
});

test('valid scene falls back if WebGL construction fails',()=>{
 const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
 let attempted=false;
 const THREE={Scene:class{},Color:class{},Raycaster:class{},Vector2:class{},PerspectiveCamera:class{position={set(){}}},WebGLRenderer:class{constructor(){attempted=true;throw Error('WebGL unavailable')}}};
 assert.equal(mountInteractiveScene({},scene,{THREE,OrbitControls:class{}}),null);
 assert.equal(attempted,true);
});
