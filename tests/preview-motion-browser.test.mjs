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

test('standard generated site has visible 3D geometry in four modes and mobile export', {skip:process.env.UDS_BROWSER_MOTION_TEST!=='1'},async()=>{
 const {chromium}=await import('playwright');
 const {generate,autopilot}=await import('../src/engine/index.js');
 const fs=await import('node:fs/promises');
 const fixture='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450"><rect width="600" height="450" fill="#66817d"/><path fill="#d2c8a9" d="M0 450 250 0H425L600 450Z"/><path fill="#40534a" d="M250 0 425 0 560 450H390Z"/></svg>');
 const raw=autopilot({niche:'Архитектурная студия и премиальные интерьеры',brand:'FORMA',tier:'luxury',email:'studio@example.com'}).project;
 raw.images={hero:fixture,heroAlt:'Тестовый кадр'};
 raw.gallery=[{src:fixture,alt:'Тестовый кадр 1',caption:'Материалы'},{src:fixture,alt:'Тестовый кадр 2',caption:'Интерьер'}];
 const browser=await chromium.launch({headless:true});
 const snapshots='artifacts/spatial-depth';
 await fs.mkdir(snapshots,{recursive:true});
 try {
  for(const width of [375,1280]){
   const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'no-preference'});
   try {
    let edgeBefore=0;
    for(const mode of ['off','soft','spatial','cinematic']){
     // Render the actual exported HTML, not a bespoke 3D demo.
     const {html}=generate({...raw,surfaceDepth:mode});
     await page.setContent(html,{waitUntil:'domcontentloaded'});
     await page.locator('.hero h1.uds-fit-text').waitFor({state:'attached',timeout:5000});
     const metrics=await page.evaluate(()=>{
      const body=document.documentElement;
      const button=document.querySelector('.ds-button');
      const heading=document.querySelector('.hero h1');
      const figure=document.querySelector('.hero__figure');
      const gallery=document.querySelector('.gallery>li>figure');
      return {viewport:body.clientWidth,scrollWidth:body.scrollWidth,mode:getComputedStyle(body).getPropertyValue('--uds-depth-mode').trim(),
       headingSize:parseFloat(getComputedStyle(heading).fontSize),edge:button?parseFloat(getComputedStyle(button).borderBottomWidth):null,heading:heading?getComputedStyle(heading).textShadow:null,
       heroRotate:figure?getComputedStyle(figure).rotate:null,galleryRotate:gallery?getComputedStyle(gallery).rotate:null,
       galleryEdge:gallery?parseFloat(getComputedStyle(gallery).borderBottomWidth):null};
     });
     assert.equal(metrics.scrollWidth,metrics.viewport,'horizontal overflow: '+width+' '+mode);
     assert.ok(metrics.headingSize>=28,'hero title lost its hierarchy');
     assert.notEqual(metrics.edge,null,'missing CTA fixture');
     if(mode==='off'){assert.equal(metrics.mode,'');continue;}
     assert.equal(metrics.mode,mode);
     assert.ok(metrics.edge>edgeBefore,'each depth increases the visible CTA edge');
     edgeBefore=metrics.edge;
     assert.notEqual(metrics.heading,'none');
     assert.ok(metrics.galleryEdge>0,'gallery has a physical side face');
     if(width===1280)assert.ok([metrics.heroRotate,metrics.galleryRotate].some(v=>v&&v!=='none'),'missing 3D rotation');
     if(mode==='cinematic'){
      await page.waitForTimeout(1400);
      await page.screenshot({path:snapshots+'/forma-'+width+'.png'});
     }
    }
   } finally {await page.close();}
  }
 } finally {await browser.close();}
});

test('local full-page evidence is bounded and explicitly reports incomplete coverage', {timeout:120_000,skip:process.env.UDS_BROWSER_MOTION_TEST!=='1'},async()=>{
 const {captureAiPreview}=await import('../scripts/capture-ai-preview.mjs');
 const fs=await import('node:fs/promises');
 const {createHash}=await import('node:crypto');
 const rendered={html:'<main><section class="ai-section" id="ai-intro">Studio</section><section class="ai-section" id="ai-proof">Proof</section><section class="ai-section" id="ai-contact">Contact</section></main>',css:'@keyframes grow{from{min-height:800px}to{min-height:1000px}}body{margin:0}section{animation:grow 2s infinite;min-height:600px;padding:24px;box-sizing:border-box}#ai-proof{background:#ccbba8}#ai-contact{background:#514238;color:white}'};
 const result=await captureAiPreview(rendered,{fullPage:true});
 const report={fixture:'synthetic layout, no live AI output',limitations:result.limitations,coverage:result.coverage};
 const path='artifacts/spatial-depth/local-full-page';
 await fs.mkdir(path,{recursive:true});
 for(const name of ['desktop','mobile']){
  const info=result.coverage[name];
  assert.equal(info.scope,'full-page');
  assert.equal(info.imageSize.height,1800);
  assert.equal(info.imageSize.width,name==='desktop'?1440:390);
  assert.deepEqual(info.imageSize,info.documentSize);
  assert.equal(info.reason,null);
  info.sha256=createHash('sha256').update(result[name]).digest('hex');
  await fs.writeFile(path+'/'+name+'.png',result[name]);
 }
 await fs.writeFile(path+'/coverage.json',JSON.stringify(report,null,2)+'\n');
 const limited=await captureAiPreview({...rendered,css:rendered.css+'main{min-height:15000px}'},{fullPage:true});
 assert.equal(limited.coverage.desktop.scope,'viewport');
 assert.equal(limited.coverage.desktop.reason,'capture-limit');
 assert.equal(limited.coverage.desktop.imageSize.height,900);
 assert.equal(limited.coverage.mobile.imageSize.height,844);
 const pixelLimited=await captureAiPreview({...rendered,css:rendered.css+'main{min-height:9000px}'},{fullPage:true});
 assert.equal(pixelLimited.coverage.desktop.reason,'capture-limit');
 assert.equal(pixelLimited.coverage.mobile.scope,'full-page');
 assert.equal(pixelLimited.coverage.mobile.imageSize.height,9000);
 const overflow=await captureAiPreview({...rendered,css:rendered.css+'main{min-width:1600px}'},{fullPage:true});
 for(const name of ['desktop','mobile']){
  assert.equal(overflow.coverage[name].scope,'viewport');
  assert.equal(overflow.coverage[name].reason,'horizontal-overflow');
 }
});
