import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {root} from '../helpers.mjs';

async function download(page,id){
 const pending=page.waitForEvent('download');
 await page.click('#'+id);
 return readFile(await (await pending).path(),'utf8');
}
async function orbit(page,canvas,mobile){
 await canvas.scrollIntoViewIfNeeded();
 const rect=await canvas.boundingBox();
 const x=Math.round(rect.x+rect.width*.15),y=Math.round(rect.y+rect.height*.25);
 if(mobile){
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',[{x,y}]);
  for(let i=1;i<=5;i++)await touch('touchMove',[{x:x+i*10,y:y+i*3}]);
  await touch('touchEnd',[]);
  await cdp.detach();
 }else{
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+72,y+24,{steps:5});
  await page.mouse.up();
 }
}

export async function checkCamera(browser,width){
 const mobile=width===390;
 const page=await browser.newPage({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 // Exercise the production import map and real OrbitControls without a network dependency.
 const cdn='https://cdn.jsdelivr.net/npm/three@0.180.0/';
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin==='http://localhost')return route.fulfill({path:join(root,url.pathname)});
  if(url.href.startsWith(cdn))return route.fulfill({
   path:join(root,'node_modules/three',url.href.slice(cdn.length)),
   contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'}
  });
  return route.abort();
 });
 try{
  await page.goto('http://localhost/studio/scene-editor.html');
  const capture=page.locator('#camera-capture:enabled');
  await capture.waitFor({timeout:15000});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.selectOption('#lighting-profile','warm');
  const saved=()=>page.waitForFunction(()=>document.querySelector('#save-status').textContent==='Сохранено');
  const exported=async()=>JSON.parse(await download(page,'export')).scene;
  const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('uds:3d-project:scene-main')).scene);
  await saved();
  const before=await exported();
  assert.equal(before.look.lighting,'warm');
  const canvas=page.locator('#scene-canvas canvas');
  const original=await canvas.screenshot();
  await orbit(page,canvas,mobile);
  assert.ok(!original.equals(await canvas.screenshot()),'OrbitControls must rotate the live view');
  assert.deepEqual(await exported(),before);
  assert.deepEqual(await stored(),before);
  await capture.click();
  const after=await exported();
  assert.notDeepEqual(after.camera,before.camera);
  assert.deepEqual(after,{...before,camera:after.camera});
  await saved();
  assert.deepEqual(await stored(),after);
  await capture.click();
  assert.equal(await page.innerText('#camera-message'),'Текущий вид уже сохранён.');
  await page.click('#undo');
  assert.deepEqual(await exported(),before);
  await page.click('#redo');
  assert.deepEqual(await exported(),after);
  await saved();
  await page.reload();
  await capture.waitFor({timeout:15000});
  assert.deepEqual(await exported(),after);
  for(const id of ['export-scene-html','export-scene-offline']){
   assert.ok((await download(page,id)).includes(JSON.stringify(after)),id+' must include the saved scene');
  }
  await capture.click();
  assert.equal(await page.innerText('#camera-message'),'Текущий вид уже сохранён.');
  assert.deepEqual(await exported(),after);
  assert.deepEqual(errors,[]);
  console.log('OrbitControls capture, history, autosave, reload and exports passed at '+width+' px.');
 }finally{await page.close();}
}
