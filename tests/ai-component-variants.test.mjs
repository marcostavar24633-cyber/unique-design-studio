import test from 'node:test';
import assert from 'node:assert/strict';
import { componentVariants } from '../src/engine/ai-component-variants.js';
import { validateAiComposition } from '../src/engine/ai-composition.js';
const fixture=()=>({sections:['intro','details'].map(id=>({id,purpose:id,elements:[
 {role:'heading',contentKey:'title',column:1,span:6,row:1,mobileOrder:1,style:{fontSize:32}},
 {role:'action',contentKey:'cta',column:7,span:6,row:1,mobileOrder:2}
]}))});
test('variants preserve all other elements and source',()=>{
 const input=fixture(), before=JSON.stringify(input), base=validateAiComposition(input).composition;
 const variants=componentVariants(input,'intro',0,[{fontSize:40},{fontSize:48},{fontSize:56},{fontSize:64}]);
 assert.equal(variants.length,3);
 for(const variant of variants){
  assert.deepEqual(variant.sections[1],base.sections[1]);
  assert.deepEqual(variant.sections[0].elements[1],base.sections[0].elements[1]);
  const {style,...target}=variant.sections[0].elements[0];
  const {style:old,...original}=base.sections[0].elements[0];
  assert.deepEqual(target,original);
 }
 assert.equal(JSON.stringify(input),before);
});
test('reject invalid, unchanged and duplicate proposals',()=>{
 const variants=componentVariants(fixture(),'intro',0,[null,[],{fontSize:999},{fontSize:32},{fontSize:40,align:'center'},{align:'center',fontSize:40},{fontSize:48}]);
 assert.equal(variants.length,2);
});
test('invalid targets and missing proposals return no variants',()=>{
 assert.deepEqual(componentVariants(fixture(),'missing',0,[{fontSize:40}]),[]);
 assert.deepEqual(componentVariants(fixture(),'intro',-1,[{fontSize:40}]),[]);
 assert.deepEqual(componentVariants(fixture(),'intro',0,null),[]);
 assert.deepEqual(componentVariants({},'intro',0,[{fontSize:40}]),[]);
});
