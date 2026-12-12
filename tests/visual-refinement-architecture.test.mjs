import test from 'node:test';
import assert from 'node:assert/strict';
import {refineVisualPreview} from '../scripts/refine-visual-preview.mjs';
test('visual refinement rejects renamed planned sections before screenshot review',async()=>{
 const elements=[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}];
 const composition={sections:[{id:'intro',purpose:'Offer',elements}]};
 const design={composition,architecture:{sections:[{id:'intro',contentKeys:['title']}]}};
 let captures=0,requests=0;
 const result=await refineVisualPreview(design,{content:{title:'Offer'},requiredKeys:['title']},{title:'Offer'},{
 capture:async()=>{captures++;return {desktop:Buffer.from('a'),mobile:Buffer.from('b')}},
 visionRequest:async()=>({scores:{originality:10,composition:10,business:10,typography:5,color:5,imagery:5,mobile:5,ux:3,motion:0},issues:[{severity:'medium',message:'Improve hierarchy'}]}),
 request:async()=>{requests++;return {sections:[{id:'changed',purpose:'Offer',elements}]}}
 });
 assert.equal(requests,2);
 assert.equal(captures,1);
 assert.deepEqual(result.composition,composition);
 assert.deepEqual(result.history.map(x=>x.reason),['architecture drift','architecture drift']);
 assert.equal(result.publicationApproved,false);
});
