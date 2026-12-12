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
const server=createServer((req,res)=>{
 try{
  let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname.endsWith('/'))pathname+='index.html';
  const file=resolve(dist,'.'+pathname);
  if(!file.startsWith(dist+sep)||!statSync(file).isFile())throw Error('not found');
  res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(readFileSync(file));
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
 await page.reload();
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.waitForSelector('#form [data-path="brand"]');
 await page.fill('#qs-niche','Offline studio');
 await page.fill('#qs-brand','OFFLINE E2E');
 await page.click('#quick-start [type="submit"]');
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('uds:studio:v1')||'null')?.raw?.brand==='OFFLINE E2E');
 await context.setOffline(true);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#form [data-path="brand"]')?.value==='OFFLINE E2E');
 assert.equal(await page.locator('#form [data-path="brand"]').inputValue(),'OFFLINE E2E');
 await context.close();
 console.log('PWA offline reload and local project restoration passed');
}finally{await browser?.close();server.close();}
