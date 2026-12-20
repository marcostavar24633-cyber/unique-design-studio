import test from 'node:test';
import assert from 'node:assert/strict';
import {generateUxArchitecture,validateUxArchitecture} from '../src/engine/ai-ux-architecture.js';

test('UX plans optional navigation with distinct existing destinations',async()=>{
 const sections=['intro','proof','contact'].map(id=>({id,purpose:id,journey:'Discover',contentKeys:[id],mobilePriority:'Read'}));
 const navigation=['proof','contact'];
 const result=await generateUxArchitecture({content:{intro:'Title',proof:'Evidence',contact:'Phone'}},{},{request:async prompt=>{
  assert.match(prompt,/navigation/);
  return {sections,navigation};
 }});
 assert.deepEqual(result.architecture.navigation,navigation);
 assert.notEqual(result.architecture.navigation,navigation);
 assert.equal(validateUxArchitecture({sections}).valid,true);
 for(const invalid of [null,{},'intro',['intro','intro'],['missing'],['#contact']]){
  assert.equal(validateUxArchitecture({sections,navigation:invalid}).valid,false);
 }
});
