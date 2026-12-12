import test from 'node:test';
import assert from 'node:assert/strict';
import {auditPreviewMotion} from '../scripts/audit-preview-motion.mjs';
test('Chromium verifies generated CSS respects reduced motion',{skip:process.env.UDS_BROWSER_MOTION_TEST!=='1'},async()=>{
 const html='<main><section id="ai-intro">Offer</section></main>';
 const css='@keyframes ai-motion-0{from{opacity:0}to{opacity:1}}@media(prefers-reduced-motion:no-preference){#ai-intro{animation:ai-motion-0 300ms ease-out}}';
 const result=await auditPreviewMotion({html,css});
 assert.deepEqual(result.animatedSections,['ai-intro']);
 assert.deepEqual(result.reducedMotionViolations,[]);
 const broken=await auditPreviewMotion({html,css:'@keyframes bad{from{opacity:0}to{opacity:1}}#ai-intro{animation:bad 300ms}'});
 assert.deepEqual(broken.reducedMotionViolations,['ai-intro']);
});

test('real preview captures require separate motion evidence', {skip:process.env.UDS_BROWSER_MOTION_TEST!=='1'}, async()=>{
 const {reviewAiPreview}=await import('../scripts/review-ai-preview.mjs');
 const {applyMotionAudit}=await import('../src/engine/ai-visual-critic.js');
 const {renderDraft}=await import('../studio/ai-layout-review.js');
 const draft={content:{title:'Мастерская мебели'},composition:{sections:[{
  id:'intro',purpose:'Offer',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]
 }]}};
 const rendered=renderDraft(draft);
 const sizes=[];
 const review=await reviewAiPreview(rendered,{}, {request:async({images})=>{
  for(const {image} of images){
   const png=Buffer.from(image.split(',')[1],'base64');
   sizes.push([png.readUInt32BE(16),png.readUInt32BE(20)]);
  }
  return {scores:{originality:20,composition:15,business:15,typography:10,color:10,imagery:10,mobile:10,ux:5,motion:5},issues:[]};
 }});
 assert.deepEqual(sizes,[[1440,900],[390,844]]);
 assert.equal(review.score,95);
 const verified=applyMotionAudit(review,await auditPreviewMotion(rendered));
 assert.equal(verified.score,100);
 assert.equal(verified.publicationApproved,false);
});
