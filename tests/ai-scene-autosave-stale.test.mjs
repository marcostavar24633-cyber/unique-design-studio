import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneAutosave} from '../src/engine/ai-scene-autosave.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
test('stale timer cannot save newer snapshot prematurely',()=>{
 const callbacks=[],writes=[];
 const a=createSceneAutosave({save:s=>writes.push(s),setTimer:cb=>{callbacks.push(cb);return callbacks.length;},clearTimer:()=>{}});
 a.schedule(scene);a.schedule({...scene,background:'#000000'});
 callbacks[0]();assert.equal(writes.length,0);assert.equal(a.getState().pending,true);
 callbacks[1]();assert.equal(writes.length,1);assert.equal(writes[0].background,'#000000');
 a.schedule(scene);a.flush();callbacks[2]();assert.equal(writes.length,2);
});

test('cancelled, disposed and already fired callbacks cannot write again',()=>{
 const callbacks=[],writes=[];
 const a=createSceneAutosave({save:s=>writes.push(s),setTimer:cb=>{callbacks.push(cb);return callbacks.length;},clearTimer:()=>{}});
 a.schedule(scene);a.cancel();callbacks[0]();
 assert.equal(writes.length,0);
 a.schedule(scene);callbacks[1]();callbacks[1]();
 assert.equal(writes.length,1);
 a.schedule(scene);a.dispose();callbacks[2]();
 assert.equal(writes.length,1);
});

test('rescheduling invalidates the previous callback before calling clearTimer',()=>{
 const callbacks=[],writes=[];
 const a=createSceneAutosave({save:s=>writes.push(s),setTimer:cb=>{callbacks.push(cb);return callbacks.length;},clearTimer:id=>callbacks[id-1]()});
 a.schedule(scene);a.schedule({...scene,background:'#000000'});
 assert.equal(writes.length,0);
 assert.equal(a.getState().pending,true);
 callbacks[1]();
 assert.equal(writes.length,1);
 assert.equal(writes[0].background,'#000000');
});

test('synchronous scheduler completion leaves no phantom pending timer',()=>{
 const writes=[],states=[];
 const a=createSceneAutosave({save:s=>writes.push(s),setTimer:cb=>{cb();return 1;},clearTimer:()=>{},onStatus:v=>states.push(v.state)});
 assert.equal(a.schedule(scene),true);
 assert.equal(a.getState().pending,false);
 assert.equal(a.getState().dirty,false);
 assert.equal(writes.length,1);
 assert.deepEqual(states,['saved']);
});
