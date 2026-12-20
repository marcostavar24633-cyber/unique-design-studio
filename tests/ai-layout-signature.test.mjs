import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutSignature,layoutSimilarity} from '../src/engine/ai-design-ranking.js';
test('element array order and section names do not disguise duplicate layouts',()=>{
 const a={role:'heading',column:1,span:6,row:1,mobileOrder:1};
 const b={role:'image',column:7,span:6,row:1,mobileOrder:2};
 const layout=elements=>({sections:[{elements}]});
 assert.equal(layoutSignature(layout([a,b])),layoutSignature(layout([b,a])));
 assert.notEqual(layoutSignature(layout([a,b])),layoutSignature(layout([a,{...b,row:2}])));
});

test('structural similarity distinguishes partial and exact overlap',()=>{
 const a={role:'heading',column:1,span:6,row:1,mobileOrder:1};
 const b={role:'image',column:7,span:6,row:1,mobileOrder:2};
 const layout=elements=>({sections:[{elements}]});
 assert.equal(layoutSimilarity(layout([a,b]),layout([b,a])),1);
 assert.equal(layoutSimilarity(layout([a,b]),layout([a,{...b,row:2}])),1/3);
});
test('mobile redesigns do not trigger duplicate retries for identical desktop geometry',()=>{
 const original={sections:[{style:{mobileColumns:2},elements:[{role:'image',column:1,span:12,row:1,mobileOrder:1}]}]};
 const variant=structuredClone(original);
 variant.sections[0].elements[0].style={mobileSpan:1};
 assert.equal(layoutSimilarity(original,variant),0);
});

test('unused mobile order numbers do not disguise a repeated phone design',()=>{
 const original={sections:[{style:{mobileColumns:2},elements:[
  {role:'heading',column:1,span:12,row:1,mobileOrder:1},
  {role:'image',column:1,span:12,row:2,mobileOrder:2,style:{mobileSpan:1}}
 ]}]};
 const variant=structuredClone(original);
 const [title,image]=variant.sections[0].elements;
 title.mobileOrder=4;
 image.mobileOrder=8;
 assert.equal(layoutSignature(original),layoutSignature(variant));
 assert.equal(layoutSimilarity(original,variant),1);
 image.mobileOrder=2;
 assert.notEqual(layoutSignature(original),layoutSignature(variant));
 assert.equal(layoutSimilarity(original,variant),0);
});
