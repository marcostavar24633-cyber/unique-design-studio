import test from 'node:test';
import assert from 'node:assert/strict';
import {configureSceneShadows} from '../src/engine/ai-scene-shadows.js';
function fixture(){
 const disposed=[],renderer={shadowMap:{enabled:false,type:null}};
 const map={dispose(){disposed.push('map')}};
 const inactive={shadow:{map:null,mapSize:{x:512,y:512,set(x,y){this.x=x;this.y=y}},camera:{updateProjectionMatrix(){}}}};
 const key={shadow:{map,mapSize:{x:512,y:512,set(x,y){this.x=x;this.y=y}},camera:{updateProjectionMatrix(){this.updated=true}}}};
 const mesh={castShadow:false,receiveShadow:false};
 return {renderer,lights:[inactive,key],key,mesh,disposed};
}
test('economy disables shadow rendering on meshes and key light',()=>{
 const f=fixture();assert.equal(configureSceneShadows({PCFSoftShadowMap:7},f.renderer,f.lights,[f.mesh],'economy'),false);
 assert.equal(f.renderer.shadowMap.enabled,false);assert.equal(f.key.castShadow,false);assert.equal(f.mesh.castShadow,false);assert.deepEqual(f.disposed,[]);
});
test('balanced and cinematic profiles allocate bounded key-light maps',()=>{
 for(const [quality,size] of [['balanced',1024],['cinematic',2048]]){
  const f=fixture();assert.equal(configureSceneShadows({PCFSoftShadowMap:7},f.renderer,f.lights,[f.mesh],quality),true);
  assert.deepEqual([f.key.shadow.mapSize.x,f.key.shadow.mapSize.y],[size,size]);assert.deepEqual(f.disposed,['map']);
  assert.equal(f.key.shadow.camera.updated,true);assert.equal(f.mesh.castShadow,true);assert.equal(f.mesh.receiveShadow,true);
 }
});
test('unknown quality safely uses balanced shadow budget',()=>{
 const f=fixture();configureSceneShadows({PCFSoftShadowMap:7},f.renderer,f.lights,[f.mesh],'unexpected');
 assert.deepEqual([f.key.shadow.mapSize.x,f.key.shadow.mapSize.y],[1024,1024]);
});
