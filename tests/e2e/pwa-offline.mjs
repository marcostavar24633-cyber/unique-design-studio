import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { root } from '../helpers.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
execFileSync(process.execPath,['scripts/build.mjs'],{cwd:root,stdio:'inherit'});
const dist=resolve(root,'dist');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const manifest = readFileSync(resolve(dist,'studio/pwa-assets.js'),'utf8');
const worker = readFileSync(resolve(dist,'studio/sw.js'),'utf8');
assert.ok(worker.includes(manifest));
let previous = true;
let newerDocument = false;
let originUnavailable=false;
const server=createServer((req,res)=>{
 if (originUnavailable) { res.destroy(); return; }
 try{
  let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname.endsWith('/'))pathname+='index.html';
  const file=resolve(dist,'.'+pathname);
  if(!file.startsWith(dist+sep)||!statSync(file).isFile())throw Error('not found');
  if (previous && pathname === '/studio/sw.js') {
    res.writeHead(200,{'Content-Type':'text/javascript'});
    return res.end(worker.replace(manifest,"importScripts('./pwa-assets.js');"));
  }
  if (previous && pathname === '/studio/pwa-assets.js') {
    res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'max-age=86400'});
    return res.end(manifest.replace(/"([a-f0-9]{24})"/,'"previous"'));
  }
  res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});
  if (newerDocument && pathname === '/studio/index.html') {
    return res.end(readFileSync(file,'utf8').replace('</head>','<meta name="test-new-shell" content="new"></head>'));
  }
  res.end(readFileSync(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch();
 const context=await browser.newContext();
 const page=await context.newPage();
 const base='http://127.0.0.1:'+server.address().port;
 await page.goto(base+'/studio/');
 await page.waitForFunction(()=>navigator.serviceWorker.getRegistration().then(r=>r?.active?.state==='activated'),null,{timeout:60000});
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.waitForSelector('#form [data-path="brand"]', {state:"attached"});
 await page.fill('#qs-niche','Offline studio');
 await page.fill('#qs-brand','OFFLINE E2E');
 await page.click('#quick-start [type="submit"]');
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('uds:studio:v1')||'null')?.raw?.brand==='OFFLINE E2E');
 const cacheKeys = () => page.evaluate(async () => {
   const [key] = (await caches.keys()).filter(name => name.startsWith('uds-shell-'));
   return (await (await caches.open(key)).keys()).map(request => request.url).sort();
 });
 const before = await cacheKeys();
 assert.ok(before.includes(base+'/studio/index.html'));
 assert.ok(before.every(url => !/[?]|\/(api|projects|private)\//.test(url)));
 await page.evaluate(() => Promise.all(['../api/user','./projects/test.json','./studio.js?private=1'].map(url => fetch(url))));
 assert.deepEqual(await cacheKeys(), before);
 originUnavailable=true;
 await context.setOffline(true);
 await page.locator('#network-offline').waitFor({state:'visible'});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#form [data-path="brand"]')?.value==='OFFLINE E2E');
 assert.equal(await page.locator('#form [data-path="brand"]').inputValue(),'OFFLINE E2E');
 assert.ok(await page.evaluate(() => document.styleSheets.length > 0));
 await page.locator('#network-offline').waitFor({state:'visible'});
 const vectorPage=await context.newPage();
 await vectorPage.setViewportSize({width:320,height:740});
 await vectorPage.emulateMedia({reducedMotion:'reduce'});
 await vectorPage.goto(base+'/studio/vector.html');
 await vectorPage.fill('#brief','Паттерн #123456 #908070');
 await vectorPage.click('#next');
 await vectorPage.check('#motion');
 await vectorPage.locator('#reduced').waitFor();
 const previewBeforeSave=await vectorPage.locator("figure img").evaluate(async img=>fetch(img.src).then(r=>r.text()));
 await vectorPage.click('#save-vector');
 await vectorPage.click('#previous');
 assert.equal(await vectorPage.locator('#previous').isDisabled(),true);
 await vectorPage.reload();
 await vectorPage.locator('#reduced').waitFor();
 assert.equal(await vectorPage.inputValue('#brief'),'Паттерн #123456 #908070');
 assert.match(await vectorPage.locator('figcaption').textContent(),/Вариант 1/);
 await vectorPage.locator('#library').evaluate(el=>{el.open=true;});
 await vectorPage.locator('#saved li button:first-child').click();
 assert.equal(await vectorPage.locator('#saved-count').textContent(),'1');
 await vectorPage.locator('figure img').evaluate(img=>img.decode());
 assert.equal(await vectorPage.locator("figure img").evaluate(async img=>fetch(img.src).then(r=>r.text())),previewBeforeSave);
 assert.equal(await vectorPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.match(await vectorPage.locator('figcaption').textContent(),/Вариант 2/);
 let downloadedArt;
 for(const id of ['svg','json']){
  const download=vectorPage.waitForEvent('download');
  await vectorPage.click('#'+id);
  const data=readFileSync(await (await download).path(),'utf8');
  if(id==='json'){downloadedArt=Buffer.from(data);assert.equal(JSON.parse(data).shapes.length,16);}
  else assert.match(data,/prefers-reduced-motion:no-preference/);
 }
 await vectorPage.close();
 const scene=await context.newPage();
 const errors=[];
 scene.on('pageerror',error=>errors.push(error.message));
 await scene.goto(base+'/studio/scene-editor.html');
 await scene.locator('#scene-canvas svg').waitFor();
 await scene.selectOption('#geometry','sphere');
 await scene.locator('#scene-canvas circle').waitFor();
 await scene.selectOption('#vector-mode','extrude');
 await scene.setInputFiles('#vector-file',{name:'ornament.json',mimeType:'application/json',buffer:downloadedArt});
 await scene.waitForFunction(()=>document.querySelectorAll('#scene-canvas polygon').length===16);
 await scene.fill('#profile-depth','0.35');
 await scene.locator('#profile-depth').blur();
 await scene.click('#undo');
 assert.equal(await scene.inputValue('#profile-depth'),'0.15');
 await scene.click('#undo');
 assert.equal(await scene.locator('#scene-canvas polygon').count(),0);
 await scene.selectOption('#vector-mode','proxy');
 const shape={type:'circle',cx:25,cy:25,r:10,fill:'#336699'};
 const vector={width:100,height:100,shapes:[shape,{...shape,cx:75}]};
 await scene.setInputFiles('#vector-file',{name:'art.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(vector))});
 await scene.waitForFunction(()=>document.querySelectorAll('#object option').length===3);
 await scene.click('#undo');
 assert.equal(await scene.locator('#object option').count(),1);
 await scene.click('#add-object');
 assert.equal(await scene.locator('#object option').count(),2);
 await scene.click('#undo');
 assert.equal(await scene.locator('#object option').count(),1);
 await scene.click('#redo');
 await scene.click('#save');
 await scene.reload();
 await scene.locator('#scene-canvas circle').waitFor();
 assert.equal(await scene.locator('#object option').count(),2);
 assert.deepEqual(errors,[]);
 await scene.close();
 await context.setOffline(false);
 await page.evaluate(() => window.dispatchEvent(new Event('online')));
 await page.waitForFunction(()=>document.querySelector('#network-offline').textContent.includes('Нет связи'));
 assert.equal(await page.locator('#network-offline').isVisible(),true);
 originUnavailable=false;
 await page.evaluate(() => window.dispatchEvent(new Event('online')));
 await page.locator('#network-offline').waitFor({state:'hidden'});
 assert.ok(await page.evaluate(async () => (await caches.keys()).includes('uds-shell-'+encodeURIComponent(location.origin+'/studio/')+':previous')));
 const foreign = await page.evaluate(async () => {
   const other = 'uds-shell-'+encodeURIComponent(location.origin+'/other/studio/')+':previous';
   const legacy = 'uds-shell-'+'a'.repeat(24);
   await (await caches.open(other)).put('/other/studio/index.html',new Response('other'));
   await (await caches.open(legacy)).put('/other/studio/index.html',new Response('legacy'));
   await (await caches.open('uds-shell-'+'b'.repeat(24))).put('/studio/index.html',new Response('local'));
   return [other,legacy];
 });
 newerDocument = true;
 await page.reload({waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('meta[name="test-new-shell"]').count(),0,'active shell must not mix revisions');
 previous = false;
 await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
 await page.waitForSelector('#pwa-update',{state:'attached'});
 await page.setViewportSize({width:375,height:812});
 await page.evaluate(()=>{
   document.body.classList.remove('dashboard-mode','workspace-settings-collapsed');
   document.querySelector('#auto-go').disabled=true;
 });
 const notice = page.locator('.panel #pwa-update');
 await notice.waitFor({state:'attached'});
 assert.equal(await notice.isVisible(),false,'update must wait for generation');
 await page.evaluate(()=>document.querySelector('#auto-go').disabled=false);
 await notice.waitFor({state:'visible'});
 assert.equal(await notice.evaluate(el=>getComputedStyle(el).position),'static');
 await notice.getByRole('button',{name:'Позже'}).click();
 assert.equal(await notice.isVisible(),false);
 await page.close();
 const reopened = await context.newPage();
 await reopened.goto(base+'/studio/');
 await reopened.waitForFunction(async () => !(await caches.keys()).includes('uds-shell-'+encodeURIComponent(location.origin+'/studio/')+':previous'));
 await reopened.reload({waitUntil:'domcontentloaded'});
 const remaining = await reopened.evaluate(()=>caches.keys());
 for (const name of foreign) assert.ok(remaining.includes(name),'preserve other registrations');
 assert.ok(!remaining.includes('uds-shell-'+'b'.repeat(24)),'remove own legacy shell');
 assert.equal(await reopened.locator('meta[name="test-new-shell"]').count(),1,'new shell is served after activation');
 await reopened.waitForFunction(()=>document.querySelector('#form [data-path="brand"]')?.value==='OFFLINE E2E');
 assert.equal(await reopened.locator('#dashboard').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(13, 20, 22)');
 await context.close();
 const apple = await browser.newContext({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',isMobile:true,hasTouch:true});
 const applePage = await apple.newPage();
 await applePage.goto(base+'/studio/');
 await applePage.waitForFunction(()=>!document.querySelector('#ws-install').hidden);
 await applePage.locator('#ws-install').evaluate(button=>button.click());
 await applePage.locator('#pwa-apple-help').waitFor({state:'visible'});
 assert.match(await applePage.locator('#pwa-apple-help').textContent(),/На экран Домой/);
 await apple.close();

 console.log('PWA offline reload and local project restoration passed');
}finally{await browser?.close();server.close();}
