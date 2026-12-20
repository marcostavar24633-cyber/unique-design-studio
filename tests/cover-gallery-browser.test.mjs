import test from 'node:test';
import assert from 'node:assert/strict';
import {generate} from '../src/engine/index.js';

const project={architecture:'immersive',surfaceDepth:'cinematic',brand:'Forma',niche:'Архитектура',
 title:'Пространство для жизни',email:'studio@example.org',
 imageArtDirection:{mobileSources:{gallery:['','https://example.org/mobile.jpg']}},
 gallery:[1,2,3,4].map(n=>({src:'https://example.org/'+n+'.jpg',caption:'Дом '+n}))};
const render=n=>generate({...project,gallery:project.gallery.slice(0,n)}).html;
test('short cinematic sequences retain the static and 3D boundaries',()=>{
 assert.doesNotMatch(render(1),/cover-gallery/);
 assert.match(render(2),/cover-gallery/);
 assert.match(render(3),/cover-gallery/);
 assert.doesNotMatch(render(4),/cover-gallery/);
 assert.match(render(4),/photo-cube/);
 assert.doesNotMatch(generate({...project,gallery:project.gallery.slice(0,2),surfaceDepth:'off'}).html,/cover-gallery/);
});
test('cover respects mobile sources, wraparound and reduced motion',{skip:!process.env.UDS_BROWSER_MOTION_TEST},async()=>{
 const {chromium}=await import('playwright');
 const b=await chromium.launch();
 try{
  const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await p.route('**/*',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>'}));
  await p.setContent(render(3));
  p.setDefaultTimeout(3000);
  const next=p.locator('.cover-gallery button').last();
  await next.click();
  const current=p.locator('img.cover-frame,.cover-frame img');
  await current.waitFor();
  assert.match(await current.evaluate(i=>i.currentSrc),/mobile.jpg/);
  assert.match(await p.locator('.cover-gallery span').innerText(),/Дом 2/);
  await p.setViewportSize({width:1440,height:900});
  await p.waitForFunction(()=>document.querySelector('.cover-frame img')?.currentSrc.endsWith('/2.jpg'));
  await next.press('ArrowLeft');
  await current.waitFor({state:'detached'});
  await next.press('ArrowLeft');
  await current.waitFor();
  assert.match(await current.evaluate(i=>i.currentSrc),/3.jpg/);
 }finally{await b.close();}
});
