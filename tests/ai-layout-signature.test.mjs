import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutSignature} from '../src/engine/ai-design-ranking.js';
test('element array order and section names do not disguise duplicate layouts',()=>{
 const a={role:'heading',column:1,span:6,row:1,mobileOrder:1};
 const b={role:'image',column:7,span:6,row:1,mobileOrder:2};
 const layout=elements=>({sections:[{elements}]});
 assert.equal(layoutSignature(layout([a,b])),layoutSignature(layout([b,a])));
 assert.notEqual(layoutSignature(layout([a,b])),layoutSignature(layout([a,{...b,row:2}])));
});
