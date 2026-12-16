import test from 'node:test';
import assert from 'node:assert/strict';
import {deformVertices} from '../src/engine/scene-deformation.js';
test('identity preserves vertices without mutating input',()=>{
 const v=[1,.5,0];assert.deepEqual(deformVertices(v),v);
 const out=deformVertices(v,[{type:'twist',amount:Math.PI}]);
 assert.ok(Math.abs(out[0])<1e-12);assert.ok(Math.abs(out[2]-1)<1e-12);
 assert.deepEqual(v,[1,.5,0]);
});
test('bend taper and wave compose in declared order',()=>{
 assert.deepEqual(deformVertices([1,1,1],[{type:'bend',amount:1},{type:'taper',amount:.5}]),[3,1,1.5]);
 assert.deepEqual(deformVertices([0,.25,0],[{type:'wave',amount:.5}]),[.5,.25,0]);
});
test('invalid operations and vertices fail closed',()=>{
 for(const op of [{type:'constructor',amount:0},{type:'bend',amount:2},{type:'wave',amount:NaN}])assert.throws(()=>deformVertices([0,0,0],[op]));
 for(const v of [[NaN,0,0],[1,2],['1',0,0],[11,0,0]])assert.throws(()=>deformVertices(v));
 assert.throws(()=>deformVertices([0,0,0],Array(9).fill({type:'bend',amount:0})));
});
