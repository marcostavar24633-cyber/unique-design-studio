import test from 'node:test';
import assert from 'node:assert/strict';
import {applySceneExposure} from '../src/engine/ai-scene-exposure.js';
test('exposure is bounded and invalid input leaves renderer unchanged',()=>{
 const renderer={toneMappingExposure:1};
 assert.equal(applySceneExposure(renderer,1.5),true);
 for(const value of [0,4,NaN,Infinity,'1',null])assert.equal(applySceneExposure(renderer,value),false);
 assert.equal(renderer.toneMappingExposure,1.5);
 assert.equal(applySceneExposure(null,1),false);
});
