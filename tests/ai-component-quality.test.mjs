import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewComponentVariants} from '../studio/ai-component-quality.js';
test('reject new responsive defects but preserve existing ones',async()=>{
 const original={},good={},bad={},issue={width:320,code:'small',sectionId:'hero',elementIndex:0};
 const inspect=async draft=>draft.composition===bad?[issue,{width:375,code:'overflow'}]:[issue];
 assert.deepEqual(await reviewComponentVariants({composition:original},[good,bad],{inspect}),[good]);
});
test('discard review after cancellation',async()=>{
 const controller=new AbortController();
 const result=await reviewComponentVariants({composition:{}},[{}],{signal:controller.signal,inspect:async()=>{controller.abort();return [];}});
 assert.deepEqual(result,[]);
});
