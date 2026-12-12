import test from 'node:test';
import assert from 'node:assert/strict';
import {isSimpleContour} from '../src/engine/svg-simple-contour.js';
test('simple contour rejects crossings and repeated vertices',()=>{
 assert.equal(isSimpleContour([[0,0],[2,0],[2,2],[1,1],[0,2]]),true);
 assert.equal(isSimpleContour([[0,0],[2,2],[0,2],[2,0]]),false);
 assert.equal(isSimpleContour([[0,0],[2,0],[2,0],[0,2]]),false);
});

test('adjacent edges cannot backtrack',()=>{assert.equal(isSimpleContour([[0,0],[3,0],[1,0],[1,2],[0,2]]),false);assert.equal(isSimpleContour([[0,0],[1,0],[3,0],[3,2],[0,2]]),true);});
