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

import {configureSceneShadows} from '../src/engine/ai-scene-shadows.js';
function shadowFixture(){
 const disposed=[];const renderer={shadowMap:{enabled:false,type:null}};
 const map={dispose(){disposed.push('map')}};
 const light={shadow:{map,mapSize:{x:512,y:512,set(x,y){this.x=x;this.y=y;}},camera:{updateProjectionMatrix(){this.updated=true;}}}};
 const unusedLight={shadow:{map:null,mapSize:{x:512,y:512,set(x,y){this.x=x;this.y=y;}},camera:{updateProjectionMatrix(){}}}};
 const mesh={castShadow:false,receiveShadow:false};
 return {renderer,light,lights:[unusedLight,light],mesh,disposed};
}
test('economy quality disables shadow rendering',()=>{
 const f=shadowFixture();
 assert.equal(configureSceneShadows({PCFSoftShadowMap:7},f.renderer,f.lights,[f.mesh],'economy'),false);
 assert.equal(f.renderer.shadowMap.enabled,false);assert.equal(f.light.castShadow,false);
 assert.equal(f.mesh.castShadow,false);assert.equal(f.disposed.length,0);
});
test('balanced and cinematic profiles cap shadow map allocations',()=>{
 for(const [quality,size] of [['balanced',1024],['cinematic',2048]]){
  const f=shadowFixture();
  assert.equal(configureSceneShadows({PCFSoftShadowMap:7},f.renderer,f.lights,[f.mesh],quality),true);
  assert.deepEqual([f.light.shadow.mapSize.x,f.light.shadow.mapSize.y],[size,size]);
  assert.deepEqual(f.disposed,['map']);assert.equal(f.light.shadow.camera.updated,true);
  assert.equal(f.mesh.castShadow,true);assert.equal(f.mesh.receiveShadow,true);
 }
});
test('unknown quality safely uses balanced shadow budget',()=>{
 const f=shadowFixture();configureSceneShadows({PCFSoftShadowMap:7},f.renderer,f.lights,[f.mesh],'unexpected');
 assert.deepEqual([f.light.shadow.mapSize.x,f.light.shadow.mapSize.y],[1024,1024]);
});
