import test from 'node:test';
import assert from 'node:assert/strict';
import {sceneTurn} from '../src/engine/scene-player.js';

function setup(compact){
 const rotation={x:.4,y:.75};
 const angles=[];
 let next,completed=0;
 const clock={
  requestAnimationFrame(fn){assert.ok(!next);next=fn;return 0;},
  cancelAnimationFrame(id){assert.equal(id,0);next=null;}
 };
 const cancel=sceneTurn(rotation,()=>angles.push(rotation.y),compact,()=>completed++,clock);
 return {rotation,angles,cancel,step(now){const fn=next;next=null;fn(now);},
  pending:()=>Boolean(next),completed:()=>completed};
}

test('one timed revolution returns to the exact start angle without accumulating frames',()=>{
 for(const compact of [false,true]){
  const turn=setup(compact);
  assert.deepEqual(turn.angles,[]);
  for(let t=0;t<=6000;t+=5)turn.step(t);
  assert.ok(turn.angles.length<=(compact?146:290));
  assert.ok(turn.angles.some(angle=>Math.abs(angle-.75-Math.PI)<.1));
  assert.deepEqual(turn.rotation,{x:.4,y:.75});
  assert.equal(turn.pending(),false);
  assert.equal(turn.completed(),1);
 }
});

test('manual interruption holds the current angle and cancels even a zero-valued frame id',()=>{
 const turn=setup(true);
 turn.step(100);turn.step(3100);
 turn.cancel();
 assert.equal(turn.rotation.y,.75+Math.PI);
 assert.equal(turn.pending(),false);
 assert.equal(turn.completed(),0);
});

import {validateScene} from '../src/engine/ai-scene.js';
test('object motion survives validation with bounded independent parameters',()=>{
 const base={geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#ffffff',roughness:.5,metalness:0};
 const motion={type:'float',axis:'y',amplitude:.3,period:6};
 const input={background:'#ffffff',camera:[0,0,5],objects:[{...base,motion},base]};
 const result=validateScene(input);
 assert.equal(result.valid,true);
 assert.deepEqual(result.scene.objects[0].motion,motion);
 assert.notEqual(result.scene.objects[0].motion,motion);
 assert.equal(result.scene.objects[1].motion,undefined);
 for(const invalid of [{axis:'w'},{period:0},{amplitude:.6},{type:'script'},{amplitude:NaN}]){
  assert.equal(validateScene({...input,objects:[{...base,motion:{...motion,...invalid}}]}).valid,false);
 }
});

import {sceneMotionOffset,scenePlayerMarkup} from '../src/engine/scene-player.js';
test('delayed parts stay at rest until activation and share the exported clock',()=>{
 const motion={type:'float',axis:'y',period:4,amplitude:.25,delay:1};
 const object={geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#ffffff',roughness:.5,metalness:0,motion};
 const input={background:'#ffffff',camera:[0,0,5],objects:[object]};
 assert.deepEqual(validateScene(input).scene.objects[0].motion,motion);
 assert.ok(scenePlayerMarkup(input).includes(sceneMotionOffset.toString()));
 assert.equal(sceneMotionOffset(motion,500),0);
 assert.equal(sceneMotionOffset(motion,1000),0);
 assert.equal(sceneMotionOffset(motion,2000),.25);
 assert.equal(sceneMotionOffset(motion,4000),-.25);
 assert.equal(sceneMotionOffset({...motion,delay:undefined},1000),.25);
 for(const delay of [-1,3.01,null,'1',Infinity]){
  assert.equal(validateScene({...input,objects:[{...object,motion:{...motion,delay}}]}).valid,false);
 }
});
