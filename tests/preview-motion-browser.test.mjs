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
