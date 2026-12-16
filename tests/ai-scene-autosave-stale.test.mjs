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
