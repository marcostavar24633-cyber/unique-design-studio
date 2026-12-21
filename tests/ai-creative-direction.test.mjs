import test from 'node:test';
import assert from 'node:assert/strict';
import {generateCreativeDirection,validateCreativeDirection} from '../src/engine/ai-creative-direction.js';
const direction={concept:'Editorial rhythm',audience:'Readers',visualLanguage:'Asymmetric grid',typography:'Clear hierarchy',colorStrategy:'High contrast',imagery:'Original illustrations',motion:'Reduced motion support',goals:['Explain offer']};
test('accept original structured direction',async()=>{
 const result=await generateCreativeDirection({brand:'Example'},{request:async prompt=>{assert.match(prompt,/not a named template/);return JSON.stringify(direction);}});
 assert.equal(result.source,'ai');assert.deepEqual(result.direction,direction);
});
test('reject incomplete or malformed direction',async()=>{
 assert.equal(validateCreativeDirection({...direction,goals:[]}).valid,false);
 assert.equal((await generateCreativeDirection({}, {request:async()=>'<html>'})).source,'unavailable');
 assert.equal((await generateCreativeDirection({})).source,'unavailable');
});
test('creative prompt exposes all strict field lengths without relaxing validation',async()=>{
 const result=await generateCreativeDirection({}, {request:async prompt=>{
  for(const [field,limit] of Object.entries({concept:500,audience:300,visualLanguage:500,typography:300,colorStrategy:300,imagery:300,motion:300}))assert.ok(prompt.includes(field+' <= '+limit));
  assert.match(prompt,/Each goal must be nonempty and <= 200/);
  return {...direction,typography:'x'.repeat(301)};
 }});
 assert.equal(result.source,'unavailable');
});
