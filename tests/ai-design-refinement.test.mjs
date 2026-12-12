import test from 'node:test';
import assert from 'node:assert/strict';
import {refineAiDesign} from '../src/engine/ai-design-refinement.js';
const brief={content:{title:'Offer'},requiredKeys:['title']};
const composition={sections:[{id:'intro',purpose:'Offer',elements:[{role:'text',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]};
test('accepts improved composition',async()=>{
 const fixed=structuredClone(composition);fixed.sections[0].elements[0].role='heading';
 const result=await refineAiDesign({composition},brief,{request:async()=>fixed});
 assert.equal(result.refinement.status,'passed');assert.equal(result.review.score,100);assert.equal(result.refinement.history[0].accepted,true);
});
test('retains original on repeated invalid responses',async()=>{
 const result=await refineAiDesign({composition},brief,{request:async()=>({}),maxAttempts:99});
 assert.equal(result.refinement.history.length,2);assert.equal(result.refinement.status,'target-not-met');assert.equal(result.composition,composition);
});
