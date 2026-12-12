import test from 'node:test';
import assert from 'node:assert/strict';
import {graphicsDirection} from '../src/engine/ai-graphics-director.js';
test('graphics direction respects device and accessibility constraints',()=>{
 const desktop=graphicsDirection('cinematic');
 const mobile=graphicsDirection('cinematic',{mobile:true,reducedMotion:true});
 assert.equal(desktop.quality,'cinematic');assert.equal(mobile.quality,'balanced');assert.equal(mobile.motion,false);assert.equal(mobile.maxObjects,8);assert.ok(mobile.bloom<=.15);
 assert.equal(graphicsDirection('constructor').mode,'professional');
 assert.equal(graphicsDirection('minimal').bloom,0);
 desktop.exposure=99;assert.equal(graphicsDirection('cinematic').exposure,1);
});
