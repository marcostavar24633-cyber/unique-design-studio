import test from 'node:test';
import assert from 'node:assert/strict';
import {graphicsDirection,graphicsDirectionPrompt} from '../src/engine/ai-graphics-director.js';
test('graphics direction respects device and accessibility constraints',()=>{
 const desktop=graphicsDirection('cinematic');
 const mobile=graphicsDirection('cinematic',{mobile:true,reducedMotion:true});
 assert.equal(desktop.quality,'cinematic');assert.equal(mobile.quality,'balanced');assert.equal(mobile.motion,false);assert.equal(mobile.maxObjects,8);assert.ok(mobile.bloom<=.15);
 assert.equal(graphicsDirection('constructor').mode,'professional');
 assert.equal(graphicsDirection('minimal').bloom,0);
 desktop.exposure=99;assert.equal(graphicsDirection('cinematic').exposure,1);
});

test('mobile static direction constrains generated composition',()=>{
 const prompt=graphicsDirectionPrompt('experimental',{mobile:true,reducedMotion:true});
 assert.match(prompt,/at most 8 objects/);assert.match(prompt,/without motion/);
});

import {generateScene} from '../src/engine/ai-scene.js';
test('AI scene generation enforces requested graphics budget',async()=>{
 const object={geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#ffffff',roughness:.5,metalness:0};
 const scene={background:'#ffffff',camera:[0,0,5],objects:Array.from({length:5},()=>object)};
 const result=await generateScene({}, {graphicsMode:'minimal',request:async prompt=>{assert.match(prompt,/at most 4 objects/);return scene;}});
 assert.equal(result.valid,false);
 assert.equal((await generateScene({}, {request:async()=>scene})).valid,true);
});

test('art direction retains subject-specific hierarchy and accessible composition across modes',()=>{
 for(const mode of ['minimal','professional','premium','cinematic','experimental']){
  const prompt=graphicsDirectionPrompt(mode,{mobile:true,reducedMotion:true});
  for(const instruction of [/focal silhouette/,/dominant-to-supporting scale/,/quiet space around text and calls to action/,/fewer meaningful objects/,/avoid obscuring navigation/,/without motion/])assert.match(prompt,instruction);
  assert.ok(graphicsDirection(mode,{mobile:true}).maxObjects<=8);
 }
});

test('static generation omits motion even if a model ignores device constraints',async()=>{
 const motion={type:'float',axis:'y',amplitude:.1,period:4,delay:1};
 const object={geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#ffffff',roughness:.5,metalness:0,motion};
 const input={look:{lighting:'daylight',exposure:1,bloom:.9},background:'#ffffff',camera:[0,0,5],objects:[object]};
 for(const graphicsMode of [undefined,'minimal','cinematic']){
  const result=await generateScene({},{graphicsMode,deviceOptions:{mobile:true,reducedMotion:true},request:async()=>input});
  assert.equal(result.valid,true);
  assert.equal(result.scene.objects[0].motion,undefined);
  assert.equal(result.scene.look.bloom,graphicsMode==='minimal'?0:.15);
  assert.equal(result.scene.look.lighting,'daylight');
 }
 assert.deepEqual((await generateScene({},{request:async()=>input})).scene,input);
});

test('site orbit guidance does not leak into standalone or reduced-motion generation',async()=>{
 const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#ffffff',roughness:.5,metalness:0}]};
 for(const options of [{},{playback:'automatic-orbit',deviceOptions:{reducedMotion:true}}]){
  const result=await generateScene({}, {...options,request:async prompt=>{
   assert.doesNotMatch(prompt,/automatically rotates the entire scene/);
   if(options.deviceOptions)assert.match(prompt,/Keep every object static/);
   else assert.match(prompt,/initiated by the visitor/);
   return scene;
  }});
  assert.equal(result.valid,true);
 }
});
