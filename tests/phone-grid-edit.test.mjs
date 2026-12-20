import test from 'node:test';
import assert from 'node:assert/strict';
import {editAiComposition} from '../src/engine/ai-composition-edit.js';

test('phone grid resizes atomically and preserves desktop, order and other sections',()=>{
 const input={sections:['intro','more'].map(id=>({id,purpose:id,style:{columns:24,mobileColumns:4},elements:[
  {role:'heading',contentKey:'title',column:1,span:16,row:1,mobileOrder:2,style:{mobileSpan:4}},
  {role:'text',contentKey:'body',column:17,span:8,row:1,mobileOrder:1,style:{mobileSpan:3}}
 ]}))};
 const before=structuredClone(input);
 const edit={type:'phone-grid',sectionId:'intro',elementIndex:0,columns:2,span:1};
 const result=editAiComposition(input,edit);
 assert.equal(result.valid,true);
 const [intro,more]=result.composition.sections;
 assert.deepEqual(intro.style,{columns:24,mobileColumns:2});
 assert.deepEqual(intro.elements.map(e=>[e.column,e.span,e.mobileOrder,e.style.mobileSpan]),[[1,16,2,1],[17,8,1,2]]);
 assert.deepEqual(more,input.sections[1]);
 const reset=editAiComposition(result.composition,{...edit,span:null});
 assert.equal(reset.composition.sections[0].elements[0].style.mobileSpan,undefined);
 for(const patch of [{columns:5},{columns:0},{span:3},{span:0},{elementIndex:-1},{columns:1.5}]){
  assert.equal(editAiComposition(input,{...edit,...patch}).valid,false);
 }
 assert.deepEqual(input,before);
});
