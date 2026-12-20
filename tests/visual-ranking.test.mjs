import test from 'node:test';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
import assert from 'node:assert/strict';
import {rankVisualPreviews,refineVisualPreview,createVisualSelector} from '../scripts/refine-visual-preview.mjs';

const content = {title:'Studio'};
const brief = {content, requiredKeys:['title']};
function candidate(span) {
  const elements = [{role:'heading',contentKey:'title',column:1,span,row:1,mobileOrder:1}];
  return {variant:span, design:{composition:{sections:[{id:'intro',purpose:'Offer',elements}]}}};
}
const variants = [12,10,8,6,4].map(candidate);
const scores = originality => ({scores:{originality,composition:15,business:15,typography:10,color:10,imagery:10,mobile:10,ux:5,motion:0},issues:[]});
const options = {
  capture:async()=>({desktop:png, mobile:png}),
  motionAudit:async()=>({method:'computed-style',reducedMotionViolations:[]}),
  visionRequest:async()=>scores(20)
};

test('visual ranking limits attempts, charges provider failures, and retains manual choices', async()=>{
  const results = [scores(5),null,scores(20),scores(10)];
  const ranked = await rankVisualPreviews(variants,brief,content,{
    ...options,maxVisionRequests:100,visionRequest:async()=>results.shift()
  });
  assert.equal(ranked.visionRequests,4);
  assert.equal(ranked.candidates.length,4);
  assert.equal(ranked.recommended.variant,8);
  assert.equal(ranked.candidates[1].visual.source,'unavailable');
  assert.equal(ranked.publicationApproved,false);
  assert.equal(variants[0].visual,undefined);
});

test('missing evidence, duplicates, exhausted budget or cancellation cannot produce a winner', async()=>{
  for (const maxVisionRequests of [0,-1,1,1.5]) {
    const ranked = await rankVisualPreviews(variants,brief,content,{...options,maxVisionRequests});
    assert.equal(ranked.recommended,null);
    assert.equal(ranked.visionRequests,maxVisionRequests===1 ? 1 : 0);
  }
  const duplicates = await rankVisualPreviews([variants[0],variants[0]],brief,content,options);
  assert.equal(duplicates.visionRequests,1);
  assert.equal(duplicates.recommended,null);
  const controller = new AbortController();
  const stopped = await rankVisualPreviews(variants,brief,content,{...options,signal:controller.signal,
    visionRequest:async()=>{controller.abort();return scores(20);}});
  assert.equal(stopped.source,'cancelled');
  assert.equal(stopped.recommended,null);
  assert.equal(stopped.visionRequests,1);
});

test('refinement rejects noncomparable captures, broken motion evidence and reduced-motion violations', async()=>{
  for (const change of [
    {capture:async()=>({...await options.capture(),limitations:['images blocked']})},
    {motionAudit:async()=>{throw new Error('browser unavailable');}},
    {motionAudit:async()=>({method:'computed-style',reducedMotionViolations:['ai-intro']})},
    {motionAudit:async()=>null}
  ]) {
    let calls=0;
    const initial=variants[0].design;
    const result=await refineVisualPreview(initial,brief,content,{
      capture:rendered=>(calls && change.capture || options.capture)(rendered),
      motionAudit:rendered=>(calls && change.motionAudit || options.motionAudit)(rendered),
      visionRequest:async()=>scores(calls++ ? 20 : 2),
      request:async()=>variants[1].design.composition
    });
    assert.equal(result.composition,initial.composition);
    assert.equal(result.history[0].accepted,false);
    assert.equal(result.publicationApproved,false);
  }
});

test('accepts a verified improvement and avoids generating proposals without a review budget', async()=>{
  for (const maxVisionRequests of [1,2]) {
    let requests=0;
    const results=[scores(5),scores(20)];
    const refined=await refineVisualPreview(variants[0].design,brief,content,{
      ...options,maxVisionRequests,visionRequest:async()=>results.shift(),
      request:async()=>{requests++;return variants[1].design.composition;}
    });
    assert.equal(requests,maxVisionRequests-1);
    assert.equal(refined.visionRequests,maxVisionRequests);
    assert.equal(refined.composition.sections[0].elements[0].span,maxVisionRequests===1 ? 12 : 10);
    assert.equal(refined.visual.motionVerified,true);
  }
});

test('Chromium compares screenshots with real motion checks and mock vision scores',
  {skip:process.env.UDS_BROWSER_MOTION_TEST!=='1'},async()=>{
    const results=[scores(5),scores(20)];
    const ranked=await rankVisualPreviews(variants.slice(0,2),brief,content,{
      visionRequest:async({images})=>{
        assert.equal(images.length,2);
        for (const item of images) assert.match(item.image,/^data:image\/png;base64,iVBOR/);
        return results.shift();
      }
    });
    assert.equal(ranked.recommended?.variant,10);
    for(const {visual} of ranked.candidates){
      assert.deepEqual(visual.viewports,[[1440,900],[390,844]]);
      assert.equal(visual.motionVerified,true);
    }
  });

test('failed composition proposal is recorded without spending another vision request', async()=>{
  const initial=variants[0].design;
  const result=await refineVisualPreview(initial,brief,content,{
    ...options,visionRequest:async()=>scores(2),
    request:async()=>{throw new Error('provider unavailable');}
  });
  assert.equal(result.composition,initial.composition);
  assert.equal(result.visionRequests,1);
  assert.deepEqual(result.history,[{accepted:false,reason:'composition generation unavailable'}]);
  assert.equal(result.publicationApproved,false);
});

test('a higher total cannot hide worse usability in screenshot refinement',async()=>{
 for(const key of ['mobile','typography','ux']){
  const next=scores(20);
  next.scores[key]--;
  const reviews=[scores(5),next];
  const initial=variants[0].design;
  const result=await refineVisualPreview(initial,brief,content,{
   ...options,maxVisionRequests:2,visionRequest:async()=>reviews.shift(),
   request:async()=>variants[1].design.composition
  });
  assert.equal(result.visionRequests,2);
  assert.equal(result.composition,initial.composition);
  assert.equal(result.history[0].reason,'visual quality gate');
 }
});

test('visual selector returns only a verified winner and honors cancellation',async()=>{
 const results=[scores(5),scores(20)];
 const select=createVisualSelector(brief,content,{...options,visionRequest:async()=>results.shift()});
 assert.equal(await select(variants.slice(0,2)),10);
 const limited=createVisualSelector(brief,content,{...options,maxVisionRequests:1});
 assert.equal(await limited(variants.slice(0,2)),undefined);
 const controller=new AbortController();controller.abort();
 assert.equal(await select(variants.slice(0,2),{signal:controller.signal}),undefined);
});
