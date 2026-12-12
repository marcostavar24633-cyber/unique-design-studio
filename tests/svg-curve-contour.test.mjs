import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleClosedContour} from '../src/engine/svg-curve-contour.js';
test('samples closed quadratic and cubic contours',()=>{
 const p=sampleClosedContour([['M',0,0],['Q',1,2,2,0],['C',2,-1,0,-1,0,0],['Z']],4);
 assert.equal(p.length,8);assert.deepEqual(p[2],[1,1]);
 assert.equal(sampleClosedContour([['M',0,0],['L',1,0],['L',1,1]]),null);
 assert.equal(sampleClosedContour([['M',0,0],...Array.from({length:20},()=>['Q',1,2,2,0]),['Z']],16),null);
});
