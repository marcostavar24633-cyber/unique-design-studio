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

test('typed vertex buffers remain unchanged and produce finite results',()=>{
 const vertices=new Float32Array([-.5,-.5,0,.5,.5,0,0,.25,.5]);
 const before=Array.from(vertices);
 const result=deformVertices(vertices,[{type:'twist',amount:2},{type:'bend',amount:.4},{type:'wave',amount:.2}]);
 assert.equal(result.length,vertices.length);
 assert.ok(result.every(Number.isFinite));
 assert.deepEqual(Array.from(vertices),before);
 assert.notDeepEqual(result,before);
});
test('sparse operations and vertex budgets fail closed',()=>{
 assert.throws(()=>deformVertices([0,0,0],Array(2)));
 assert.throws(()=>deformVertices(new Float32Array(300003)));
 assert.throws(()=>deformVertices([0,10,0],Array(8).fill({type:'bend',amount:1})));
});

test('rejects DataView as a vertex buffer',()=>{
 assert.throws(()=>deformVertices(new DataView(new ArrayBuffer(12))),TypeError);
});
