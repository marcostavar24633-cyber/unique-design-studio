import test from 'node:test';
import assert from 'node:assert/strict';
import {mountSceneEnvironment} from '../src/engine/ai-scene-environment.js';
test('environment restores prior texture and disposes resources once',()=>{
 const calls=[];const target={texture:{},dispose(){calls.push('target');}};
 class PMREMGenerator{fromScene(){return target;}dispose(){calls.push('generator');}}
 class RoomEnvironment{dispose(){calls.push('room');}}
 const scene={environment:'previous'};
 const env=mountSceneEnvironment({PMREMGenerator},{},scene,RoomEnvironment);
 assert.equal(scene.environment,target.texture);env.dispose();env.dispose();
 assert.equal(scene.environment,'previous');assert.deepEqual(calls,['room','generator','target']);
 assert.equal(mountSceneEnvironment({}, {},scene),null);
});
