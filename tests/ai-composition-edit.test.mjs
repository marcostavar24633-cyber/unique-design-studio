import test from 'node:test';
import assert from 'node:assert/strict';
import { editAiComposition } from '../src/engine/ai-composition-edit.js';
const fixture = () => ({sections:['intro','details'].map(id=>({id,purpose:id,elements:[{role:'heading',contentKey:'title',column:1,span:6,row:1,mobileOrder:1},{role:'text',contentKey:'description',column:7,span:6,row:1,mobileOrder:2}]}))});
test('move section without changing source',()=>{
 const input=fixture(), before=JSON.stringify(input);
 const result=editAiComposition(input,{type:'move-section',sectionId:'intro',index:1});
 assert.equal(result.valid,true);
 assert.deepEqual(result.composition.sections.map(s=>s.id),['details','intro']);
 assert.equal(JSON.stringify(input),before);
});
test('valid typography and section styles',()=>{
 const result=editAiComposition(fixture(),{type:'element-style',sectionId:'intro',elementIndex:0,style:{fontSize:48,mobileFontSize:28}});
 assert.equal(result.valid,true);
 assert.equal(result.composition.sections[0].elements[0].style.mobileFontSize,28);
 assert.equal(editAiComposition(result.composition,{type:'section-style',sectionId:'intro',style:{background:'#111111',foreground:'#ffffff'}}).valid,true);
});
test('reject overlap, duplicate mobile order and poor contrast',()=>{
 for(const operation of [{type:'element-placement',elementIndex:1,column:1},{type:'element-placement',elementIndex:1,mobileOrder:1},{type:'section-style',style:{background:'#ffffff',foreground:'#eeeeee'}},{type:'element-style',elementIndex:0,style:{fontSize:999}},{type:'move-section',index:99},{type:'unknown'}]){
  const input=fixture(),before=JSON.stringify(input);
  assert.equal(editAiComposition(input,{sectionId:'intro',...operation}).valid,false);
  assert.equal(JSON.stringify(input),before);
 }
});

test('editor can swap occupied mobile positions atomically without moving desktop cells',()=>{
 const input=fixture(),before=structuredClone(input);
 const op={type:'element-placement',sectionId:'intro',elementIndex:1,mobileOrder:1,swapMobile:true};
 const result=editAiComposition(input,op);
 assert.equal(result.valid,true);
 assert.deepEqual(result.composition.sections[0].elements.map(e=>[e.column,e.mobileOrder]),[[1,2],[7,1]]);
 assert.deepEqual(result.composition.sections[1].elements.map(e=>e.mobileOrder),[1,2]);
 assert.equal(editAiComposition(input,{...op,column:1}).valid,false);
 assert.equal(editAiComposition(input,{...op,swapMobile:false}).valid,false);
 assert.deepEqual(input,before);
});
