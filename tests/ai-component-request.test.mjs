import test from 'node:test';
import assert from 'node:assert/strict';
import {requestComponentVariants} from '../src/engine/ai-component-request.js';
const input={sections:[{id:'hero',purpose:'Hero',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]};
const opts={sectionId:'hero',elementIndex:0};
test('validated spatial proposals preserve semantic role',async()=>{
 const result=await requestComponentVariants(input,{...opts,request:async()=>({styles:[{spatial:{type:'extrusion',depth:6}},{spatial:{type:'surface',depth:99}}]})});
 assert.equal(result.source,'ai');
 assert.equal(result.variants.length,1);
 assert.equal(result.variants[0].sections[0].elements[0].style.spatial.depth,6);
 assert.equal(result.variants[0].sections[0].elements[0].contentKey,'title');
});
test('provider failures and cancellation are explicit',async()=>{
 const bad=await requestComponentVariants(input,{...opts,request:async()=>'{broken'});
 assert.equal(bad.source,'unavailable');
 const controller=new AbortController();
 const cancelled=await requestComponentVariants(input,{...opts,signal:controller.signal,request:async()=>{controller.abort();return {styles:[{fontSize:40}]};}});
 assert.equal(cancelled.reason,'cancelled');
 assert.deepEqual(cancelled.variants,[]);
});
