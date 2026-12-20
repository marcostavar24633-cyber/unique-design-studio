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

import {readFileSync} from 'node:fs';
import {generateScene} from '../src/engine/ai-scene.js';
test('every generated light rig remains selectable after opening a project',async()=>{
 const html=readFileSync(new URL('../studio/scene-editor.html',import.meta.url),'utf8');
 const options=html.match(/<select id="lighting-profile">([\s\S]*?)<\/select>/)[1];
 assert.deepEqual([...options.matchAll(/value="([^"]+)"/g)].map(m=>m[1]),sceneLightingNames);
 for(const lighting of sceneLightingNames){
  const look={lighting,exposure:1.2,bloom:.2};
  let prompt;
  const result=await generateScene({}, {request:async p=>{
   prompt=p;
   return {look,background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#ffffff',roughness:.5,metalness:0}]};
  }});
  assert.ok(prompt.includes(lighting));
  assert.deepEqual(result.scene.look,look);
 }
});
