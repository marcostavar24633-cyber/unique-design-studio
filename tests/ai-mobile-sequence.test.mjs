import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAiComposition} from '../src/engine/ai-composition.js';

test('recover absent phone order from a matching section without changing desktop or explicit order',async()=>{
 const content={title:'Studio',body:'Process'};
 const elements=Object.keys(content).map((contentKey,i)=>({contentKey,role:i?'text':'heading',column:1,span:12,row:i+1}));
 const run=(mobileSequence,input=elements)=>generateAiComposition({content,uxArchitecture:{sections:[
  {id:'intro',contentKeys:Object.keys(content),layoutIntent:{mobileSequence}}
 ]}},{recoverContract:true,request:async()=>({sections:[{id:'intro',purpose:'Cover',elements:input}]})});
 const sequence=['body','title'];
 const result=await run(sequence);
 assert.equal(result.source,'ai');
 const output=result.composition.sections[0].elements;
 assert.deepEqual(output.map(e=>[e.row,e.mobileOrder]),[[1,2],[2,1]]);
 assert.ok(elements.every(e=>e.mobileOrder===undefined));
 const explicit=elements.map((e,i)=>({...e,mobileOrder:i+1}));
 assert.deepEqual((await run(sequence,explicit)).composition.sections[0].elements.map(e=>e.mobileOrder),[1,2]);
 for(const order of [['title'],['title','title'],['title','unknown']])assert.equal((await run(order)).source,'unavailable');
 assert.equal((await run(sequence,[explicit[0],elements[1]])).source,'unavailable');
});
