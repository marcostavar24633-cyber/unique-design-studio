import test from 'node:test';
import assert from 'node:assert/strict';
import {sceneLightingNames,sceneLightingProfile,createSceneLights} from '../src/engine/ai-scene-lighting.js';
test('lighting profiles are bounded and create four lights',()=>{
 class Light{constructor(...args){this.args=args;this.position={set:(...p)=>{this.xyz=p;}};}}
 for(const name of sceneLightingNames){
 const p=sceneLightingProfile(name);
 for(const key of ['ambient','key','fill','rim'])assert.ok(p[key]>=0&&p[key]<=4);
 const lights=createSceneLights({HemisphereLight:Light,DirectionalLight:Light},name);
 assert.equal(lights.length,4);assert.deepEqual(lights[3].xyz,[0,4,-6]);
 p.key=99;assert.notEqual(sceneLightingProfile(name).key,99);
 }
 assert.equal(sceneLightingProfile('constructor'),null);
 assert.throws(()=>createSceneLights({},'invalid'));
});
