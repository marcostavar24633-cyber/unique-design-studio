import test from 'node:test';
import assert from 'node:assert/strict';
import {scenePixelRatio} from '../src/engine/ai-scene-quality.js';
test('quality bounds physical framebuffer dimensions',()=>{
 for(const [quality,side,pixels] of [['economy',1280,1000000],['balanced',1600,1800000],['cinematic',2048,3000000]]){
 for(const [w,h] of [[390,844],[1920,1080],[5000,3000]]){
 const ratio=scenePixelRatio(w,h,3,quality);
 assert.ok(ratio*Math.max(w,h)<=side+1e-8);
 assert.ok(ratio*ratio*w*h<=pixels+1e-6);
 }}
 assert.equal(scenePixelRatio(390,844,3,'economy'),1);
 assert.ok(Number.isFinite(scenePixelRatio(NaN,0,Infinity,'unknown')));
});
