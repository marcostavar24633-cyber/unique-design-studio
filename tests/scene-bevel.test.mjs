import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScene} from '../src/engine/ai-scene.js';
import {editSceneObject} from '../src/engine/ai-scene-editor.js';
import {exportSceneProject,importSceneProject} from '../src/engine/ai-scene-project.js';
import {scenePlayerMarkup} from '../src/engine/scene-player.js';
import {sceneGeometry} from '../src/engine/scene-geometry.js';
const profile=[[-.5,-.5],[.5,-.5],[.5,0],[0,0],[0,.5],[-.5,.5]];
const holes=[[[-.4,-.4],[-.2,-.4],[-.2,-.2],[-.4,-.2]]];
const object={geometry:'extrusion',profile,holes,depth:.2,position:[0,0,0],rotation:[0,0,0],scale:1,color:'#112233',roughness:.5,metalness:0};
const input={background:'#ffffff',camera:[0,0,5],objects:[object]};
const edit=patch=>editSceneObject(input,0,patch);
test('bevel respects depth, narrow walls, segments and geometry type',()=>{
 for(const patch of [{bevelRadius:.026},{depth:.02,bevelRadius:.01},{bevelRadius:-1},{bevelRadius:'0.01'},{bevelRadius:NaN},{bevelSegments:1.5},{bevelSegments:9},{geometry:'box',bevelRadius:.01}]){
  assert.equal(validateScene({...input,objects:[{...object,...patch}]}).valid,false);
 }
});
test('bevel round trip and disabling restore the original v1 scene',()=>{
 const {scene}=edit({bevelRadius:.02});
 assert.equal(scene.objects[0].bevelSegments,3);
 assert.deepEqual(importSceneProject(exportSceneProject(scene)).scene,scene);
 assert.match(scenePlayerMarkup(scene),/"bevelRadius":0.02/);
 assert.deepEqual(editSceneObject(scene,0,{bevelRadius:0}).scene,input);
});
test('extrusion keeps cutouts, outer dimensions and total depth',()=>{
 class Path{moveTo(){}lineTo(){}closePath(){}}
 class Shape extends Path{holes=[];}
 class ExtrudeGeometry{constructor(shape,options){Object.assign(this,{shape,options});}center(){}}
 const build=o=>sceneGeometry({Path,Shape,ExtrudeGeometry},o);
 assert.equal(build(object).options.bevelEnabled,false);
 const {shape,options:o}=build(edit({bevelRadius:.02,bevelSegments:6}).scene.objects[0]);
 assert.equal(shape.holes.length,1);
 assert.equal(o.bevelSegments,6);
 assert.equal(o.depth+2*o.bevelThickness,.2);
 assert.equal(o.bevelOffset+o.bevelSize,0);
});
