import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {payload} from '../studio/three-runtime.js';
import {sceneGeometry} from '../src/engine/scene-geometry.js';
import {generateScene,validateScene} from '../src/engine/ai-scene.js';
import {editSceneObject} from '../src/engine/ai-scene-editor.js';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';
import {scenePlayerMarkup} from '../src/engine/scene-player.js';

const T=await import('data:text/javascript;base64,'+gunzipSync(Buffer.from(payload,'base64')).toString('base64'));
const box={geometry:'box',position:[0,0,0],rotation:[.3,.5,0],scale:1,color:'#112233',roughness:.5,metalness:.2};
const scene={background:'#FFFFFF',camera:[0,0,4],objects:[box]};
const rounded={...box,bevelRadius:.2,bevelSegments:8};

test('box radius survives AI generation, export and edits with strict geometry limits',async()=>{
 const result=await generateScene({}, {request:async prompt=>{
  assert.match(prompt,/box geometry only/);
  return {...scene,objects:[rounded]};
 }});
 assert.ok(result.valid);
 assert.match(scenePlayerMarkup(result.scene),/"bevelRadius":0.2/);
 assert.match(renderSceneFallback(result.scene),/ rx="18"/);
 for(const patch of [{bevelRadius:.251},{bevelRadius:'0.1'},{bevelSegments:0},{bevelSegments:9},{geometry:'cone'},{depth:1}]){
  assert.equal(validateScene({...scene,objects:[{...rounded,...patch}]}).valid,false);
 }
 assert.deepEqual(editSceneObject(result.scene,0,{bevelRadius:0}).scene,scene);
 assert.deepEqual(editSceneObject(result.scene,0,{geometry:'sphere'}).scene.objects[0],{...box,geometry:'sphere'});
});

test('export runtime keeps unit bounds and smooth seam normals with fewer triangles on compact devices',()=>{
 const full=sceneGeometry(T,rounded),compact=sceneGeometry(T,rounded,true);
 assert.ok(compact.index.count<full.index.count/2);
 assert.equal(rounded.bevelSegments,8);
 for(const g of [full,compact]){
  g.computeBoundingBox();
  assert.deepEqual(g.boundingBox.min.toArray(),[-.5,-.5,-.5]);
  assert.deepEqual(g.boundingBox.max.toArray(),[.5,.5,.5]);
  const {position:p,normal:n}=g.attributes,seen=new Map();
  for(let i=0;i<p.count;i++){
   const point=[p.getX(i),p.getY(i),p.getZ(i)];
   const normal=[n.getX(i),n.getY(i),n.getZ(i)];
   assert.ok(Math.abs(Math.hypot(...normal)-1)<1e-6);
   assert.ok(Math.abs(Math.hypot(...point.map(x=>Math.max(0,Math.abs(x)-.3)))-.2)<1e-6);
   if(seen.has(point.join()))assert.deepEqual(normal,seen.get(point.join()));
   seen.set(point.join(),normal);
  }
  assert.ok(seen.size<p.count);
  g.dispose();
 }
});

test('compact mode retains procedural profiles and extrusion depth',()=>{
 for(const geometry of ['spindle','blob','droplet','extrusion']){
  const o={...rounded,geometry,relief:.8,profile:[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]],depth:.4,bevelRadius:.05};
  const full=sceneGeometry(T,o),compact=sceneGeometry(T,o,true);
  assert.ok(compact.attributes.position.count<full.attributes.position.count);
  compact.computeBoundingBox();
  if(geometry==='extrusion')assert.ok(Math.abs(compact.boundingBox.max.z-.2)<1e-6);
  assert.ok(compact.attributes.normal.array.every(Number.isFinite));
  full.dispose();compact.dispose();
 }
});
