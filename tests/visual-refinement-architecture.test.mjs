import test from 'node:test';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
import assert from 'node:assert/strict';
import {refineVisualPreview} from '../scripts/refine-visual-preview.mjs';
test('visual refinement rejects renamed planned sections before screenshot review',async()=>{
 const elements=[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}];
 const composition={sections:[{id:'intro',purpose:'Offer',elements}]};
 const design={composition,architecture:{sections:[{id:'intro',contentKeys:['title']}]}};
 let captures=0,requests=0;
 const result=await refineVisualPreview(design,{content:{title:'Offer'},requiredKeys:['title']},{title:'Offer'},{
 motionAudit:async()=>({method:'computed-style',reducedMotionViolations:[]}),
 capture:async()=>{captures++;return {desktop:png,mobile:png}},
 visionRequest:async()=>({scores:{originality:10,composition:10,business:10,typography:5,color:5,imagery:5,mobile:5,ux:3,motion:0},issues:[{severity:'medium',message:'Improve hierarchy'}]}),
 request:async(prompt)=>{requests++;if(requests===2)assert.match(typeof prompt==='string'?prompt:JSON.stringify(prompt),/different targeted change/);return {sections:[{id:'changed',purpose:'Offer',elements}]}}
 });
 assert.equal(requests,2);
 assert.equal(captures,1);
 assert.deepEqual(result.composition,composition);
 assert.deepEqual(result.history.map(x=>x.reason),['architecture drift','architecture drift']);
 assert.equal(result.publicationApproved,false);
});

test('cancelled refinement retains the original composition without provider calls',async()=>{
 const composition={sections:[]};
 const controller=new AbortController();
 controller.abort();
 const result=await refineVisualPreview({composition},{},{},{
  signal:controller.signal,
  visionRequest:async()=>{assert.fail('cancelled vision request');},
  request:async()=>{assert.fail('cancelled generation request');}
 });
 assert.equal(result.cancelled,true);
 assert.equal(result.visionRequests,0);
 assert.deepEqual(result.composition,composition);
 assert.deepEqual(result.history,[]);
 assert.equal(result.publicationApproved,false);
});

test('unplanned screenshot fixes cannot replace optional copy, change roles or relight the page',async()=>{
 const content={title:'Studio',body:'About',other:'Offers'};
 const composition={lighting:{angle:20},sections:[{id:'intro',purpose:'Offer',elements:[
  {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1},
  {role:'text',contentKey:'body',column:1,span:12,row:2,mobileOrder:2}
 ]}]};
 for(const edit of [c=>c.lighting.angle=80,c=>c.sections[0].elements[1].contentKey='other',c=>c.sections[0].elements[1].role='heading']){
  const candidate=structuredClone(composition);
  edit(candidate);
  const result=await refineVisualPreview({composition},{content},content,{
   motionAudit:async()=>({method:'computed-style',reducedMotionViolations:[]}),
   capture:async()=>({desktop:png,mobile:png}),
   visionRequest:async()=>({scores:{originality:10,composition:10,business:10,typography:5,color:5,imagery:5,mobile:5,ux:3,motion:0},issues:[]}),
   request:async()=>candidate
  });
  assert.equal(result.visionRequests,1);
  assert.equal(result.composition,composition);
  assert.equal(result.history[0].reason,'architecture drift');
 }
});
