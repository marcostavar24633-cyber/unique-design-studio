import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewSceneFraming,sceneFramingPlanes} from '../src/engine/ai-scene-framing.js';
import {renderSceneFallback} from "../src/engine/ai-scene-preview.js";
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

test('fit accounts for full bounds, depth and motion at the narrowest aspect',()=>{
 const points=[[1,1,3,.4],[-1,-1,-2,.1]];
 const narrow=sceneFramingPlanes(points,{aspect:.5});
 const wide=sceneFramingPlanes(points,{aspect:1.6});
 assert.ok(narrow.distance>wide.distance);
 assert.equal(narrow.farthest,2.1);
 for(const [x,y,z,padding] of points){
  const depth=narrow.distance-z-padding;
  assert.ok(depth>=.1);
  assert.ok((Math.abs(x)+padding)/(depth*Math.tan(Math.PI/8)*.5)<=.900001);
  assert.ok((Math.abs(y)+padding)/(depth*Math.tan(Math.PI/8))<=.900001);
 }
});

test('the SVG fallback keeps large, near and off-axis forms visible',()=>{
 const input={...scene,objects:[{...object,position:[5,0,6],scale:5}]};
 const svg=renderSceneFallback(input,{thumbnail:true});
 const [,cx,r]=svg.match(/<circle cx="([^"]+)" cy="[^"]+" r="([^"]+)"/);
 assert.ok(Number(cx)+Number(r)<480);
});
