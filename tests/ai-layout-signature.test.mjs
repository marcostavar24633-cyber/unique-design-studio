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

test('proportionally identical desktop tracks and shifted leading rows are one structural layout',()=>{
 const original={sections:[{style:{columns:12},elements:[
  {role:'heading',column:1,span:6,row:1,mobileOrder:1},
  {role:'image',column:7,span:6,row:1,mobileOrder:2}
 ]}]};
 const scaled=structuredClone(original);
 scaled.sections[0].style.columns=24;
 for(const e of scaled.sections[0].elements){e.column=(e.column-1)*2+1;e.span*=2;e.row+=3;}
 assert.equal(layoutSignature(original),layoutSignature(scaled));
 assert.equal(layoutSimilarity(original,scaled),1);
 scaled.sections[0].elements[1].row++;
 assert.notEqual(layoutSignature(original),layoutSignature(scaled));
 scaled.sections[0].elements[1].row--;
 scaled.sections[0].elements[1].span=8;
 assert.notEqual(layoutSignature(original),layoutSignature(scaled));
});

test('three proportional section grids with different content are still repetitive',async()=>{
 const {reviewAiComposition}=await import('../src/engine/ai-composition-review.js');
 const sections=[8,12,24].map((columns,i)=>({
  id:'group-'+i,purpose:'Group '+i,style:{columns},elements:[
   {role:'heading',contentKey:'topic'+i+'.title',column:1,span:columns/2,row:1+i,mobileOrder:1},
   {role:'image',contentKey:'topic'+i+'.image',column:columns/2+1,span:columns/2,row:1+i,mobileOrder:2}
  ]
 }));
 const review=reviewAiComposition({sections},{graphicsPlan:{}});
 assert.ok(review.issues.some(i=>i.code==='repeated-composition'));
 sections[2].elements[1].span=6;
 assert.ok(!reviewAiComposition({sections},{graphicsPlan:{}}).issues.some(i=>i.code==='repeated-composition'));
});
