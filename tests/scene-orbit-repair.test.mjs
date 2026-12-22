import test from 'node:test';
import assert from 'node:assert/strict';
import {improvesOrbitEvidence,proposeOrbitRepair,repairGeneratedOrbit} from '../studio/scene-orbit-repair.js';
const object={geometry:'box',position:[0,0,0],rotation:[.3,.2,0],scale:1,color:'#ffaa33',roughness:.5,metalness:.2};
const scene={background:'#101018',camera:[0,1,10],objects:[object]};
const audit=(coverage=.12,change=.3,edges=0)=>({method:'sampled-webgl-angles',metrics:[0,90,180,270].map(angle=>({angle,coverage,change,edgePixels:edges})),issues:[]});
test('proposes bounded camera, exposure or subtle motion without mutation or replacing objects',()=>{
 const original=structuredClone(scene);
 const framing=proposeOrbitRepair(scene,audit(.01));assert.equal(framing.kind,'framing');assert.ok(Math.hypot(...framing.scene.camera)<Math.hypot(...scene.camera));assert.deepEqual(framing.scene.objects,scene.objects);
 const clipped=proposeOrbitRepair(scene,audit(.1,.3,4));assert.ok(Math.hypot(...clipped.scene.camera)>Math.hypot(...scene.camera));
 const exposure=proposeOrbitRepair(scene,audit(.001));assert.equal(exposure.kind,'exposure');assert.ok(exposure.scene.look.exposure>1);assert.deepEqual(exposure.scene.objects,scene.objects);
 const movement=proposeOrbitRepair(scene,audit(.12,.01));assert.equal(movement.kind,'motion');const {motion,...same}=movement.scene.objects[0];assert.deepEqual(same,object);assert.equal(motion.type,'float');
 assert.deepEqual(scene,original);assert.equal(proposeOrbitRepair(scene,audit(.12,.01),{allowMotion:false}),null);
 assert.equal(proposeOrbitRepair({...scene,objects:[{...object,motion:{type:'float',axis:'x',amplitude:.2,period:5}}]},audit(.12,.01)),null);
});
test('accepts only removal of a measured issue without introducing a different issue at any angle',()=>{
 assert.equal(improvesOrbitEvidence(audit(.01),audit(.08)),true);
 assert.equal(improvesOrbitEvidence(audit(.01),audit(.02)),false);
 assert.equal(improvesOrbitEvidence(audit(.01),audit(.08,.3,3)),false);
 assert.equal(improvesOrbitEvidence(audit(.12,.01),audit(.12,.1)),true);
 assert.equal(improvesOrbitEvidence(audit(.01),audit(.08,.01)),false);
 const a=audit(.12),b=audit(.12);a.metrics[0].coverage=.01;b.metrics[1].coverage=.01;
 assert.equal(improvesOrbitEvidence(a,b),false);
 assert.equal(improvesOrbitEvidence(audit(.01),{...audit(.08),method:'fake'}),false);
});
test('one re-audit maximum; no mutation, model request, or correction of user projects',async()=>{
 const original={source:'ai',placement:{sectionId:'intro'},scene};
 let calls=0;
 const result=await repairGeneratedOrbit(original,{audit:async()=>++calls===1?audit(.01):audit(.08)});
 assert.equal(result.status,'repaired');assert.equal(calls,2);assert.equal(result.spatial.placement,original.placement);
 assert.notEqual(result.spatial.scene,original.scene);assert.deepEqual(original.scene,scene);
 calls=0;assert.equal((await repairGeneratedOrbit({...original,source:'project'},{audit:async()=>{calls++;return audit(.01);}})).status,'skipped');assert.equal(calls,0);
 const worse=await repairGeneratedOrbit(original,{audit:async()=>++calls===1?audit(.01):audit(.08,.3,4)});assert.equal(worse.status,'unchanged');assert.equal(worse.spatial,undefined);
 let active=true;
 const stopped=await repairGeneratedOrbit(original,{active:()=>active,audit:async()=>{active=false;return audit(.01);}});assert.equal(stopped.status,'unavailable');
});
