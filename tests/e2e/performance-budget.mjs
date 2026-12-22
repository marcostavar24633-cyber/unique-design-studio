import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {gzipSync} from 'node:zlib';
import {createRequire} from 'node:module';
import {generate} from '../../src/engine/index.js';
import {longProject,aiFixture} from '../performance-fixtures.mjs';
import {measureExport,budgetFindings,labFindings} from '../performance-budget.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
// A reproducible cold origin: real HTTP gzip, the actual exported documents,
// controlled image bodies. No external traffic or AI requests.
const photo='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><defs><linearGradient id="g"><stop stop-color="#213233"/><stop offset="1" stop-color="#cfad78"/></linearGradient></defs><rect width="1200" height="900" fill="url(#g)"/><circle cx="850" cy="320" r="220" fill="#ede5d3"/></svg>';
let documents={};
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 const image=path==='/photo.svg',body=image?photo:documents[path];
 if(!body){res.writeHead(404);res.end();return;}
 const data=gzipSync(body);
 res.writeHead(200,{'Content-Type':image?'image/svg+xml':'text/html; charset=utf-8','Content-Encoding':'gzip','Content-Length':data.length,'Cache-Control':'no-store'});
 res.end(data);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
documents={'/long':generate(longProject(origin)).html,'/ai':aiFixture(origin)};
let browser;
try{
 browser=await chromium.launch();
 for(const [path,html] of Object.entries(documents)){
  assert.deepEqual(budgetFindings(measureExport(html)),[],path);
  for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
   const samples=[];
   for(let i=0;i<3;i++){
    const context=await browser.newContext({viewport,reducedMotion:'reduce'});
    try{
     await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
     const page=await context.newPage();
     await page.addInitScript(()=>{
      const stats=window.__perfLab={lcpMs:null,cls:0,blockingMs:0,interactionMs:null,interactionPaintMs:null};
      const supported=PerformanceObserver.supportedEntryTypes;
      for(const type of ['largest-contentful-paint','layout-shift','longtask','event']){
       if(!supported.includes(type))throw Error('Missing timing entry: '+type);
       new PerformanceObserver(list=>{
        for(const entry of list.getEntries()){
         if(type==='largest-contentful-paint')stats.lcpMs=entry.startTime;
         if(type==='layout-shift'&&!entry.hadRecentInput)stats.cls+=entry.value;
         if(type==='longtask')stats.blockingMs+=Math.max(0,entry.duration-50);
         if(type==='event'&&entry.name==='click')stats.interactionMs=entry.duration;
        }
       }).observe({type,buffered:true,...(type==='event'?{durationThreshold:16}:{})});
      }
      // Measure a real trusted click through two animation frames as a lab
      // fallback when Event Timing excludes interactions shorter than 16ms.
      document.addEventListener('click',event=>{
       if(event.isTrusted){const start=event.timeStamp;requestAnimationFrame(()=>requestAnimationFrame(()=>{stats.interactionPaintMs=performance.now()-start;}));}
      },{capture:true});
     });
     await page.goto(origin+path,{waitUntil:'load',timeout:15000});
     await page.waitForFunction(()=>Number.isFinite(window.__perfLab?.lcpMs),null,{timeout:10000});
     // Let layout settle before user input stops the LCP observer.
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
     const before=await page.evaluate(()=>{
      const entry=performance.getEntriesByType('navigation')[0];
      const stats=window.__perfLab;
      return {lcpMs:stats.lcpMs,cls:stats.cls,blockingMs:stats.blockingMs,loadMs:entry.loadEventEnd,encodedBodySize:entry.encodedBodySize,
       fcpMs:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null};
     });
     assert.ok(before.encodedBodySize>0,path+' missing encoded transport bytes');
     assert.ok(Number.isFinite(before.fcpMs),path+' missing FCP');
     const hash=path==='/ai'?'#ai-details':'#contact';
     const cta=page.locator('a[data-cta="primary"][href="'+hash+'"]:visible').first();
     await cta.click({timeout:5000});
     await page.waitForFunction(()=>Number.isFinite(window.__perfLab?.interactionPaintMs),null,{timeout:5000});
     assert.equal(new URL(page.url()).hash,hash,path+' CTA must continue to work');
     const interaction=await page.evaluate(()=>{const s=window.__perfLab;return Math.max(s.interactionMs??0,s.interactionPaintMs);});
     samples.push({...before,interactionMs:interaction});
    }finally{await context.close();}
   }
   console.log(JSON.stringify({fixture:path,viewport,samples}));
   assert.deepEqual(labFindings(samples),[],path+' '+viewport.width+'px performance regression');
  }
 }
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
console.log('Export performance lab: desktop/mobile, cold gzip transfer, LCP, CLS, blocking and click-to-paint passed.');
