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
