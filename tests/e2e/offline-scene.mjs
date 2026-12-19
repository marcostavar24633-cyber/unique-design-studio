import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {root} from '../helpers.mjs';

const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
const folder=await mkdtemp(join(tmpdir(),'uds-offline-'));
try{
 const editor=await browser.newPage();
 await editor.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://localhost')return route.abort();
  return route.fulfill({path:join(root,url.pathname)});
 });
 await editor.goto('http://localhost/studio/scene-editor.html#orbit');
 await editor.locator('#scene-canvas svg').waitFor();
 await editor.locator('#bloom').press('ArrowRight');
 const download=editor.waitForEvent('download');
 await editor.click('#export-scene-offline');
 const file=join(folder,'scene.html');
 await (await download).saveAs(file);
 await editor.close();
 for(const width of [390,1000]){
  const page=await browser.newPage({offline:true,viewport:{width,height:800},reducedMotion:'reduce'});
  const errors=[],network=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
  await page.goto(pathToFileURL(file).href);
  const canvas=page.locator('canvas');
  assert.equal(await canvas.count(),0);
  await page.getByText('Открыть в 3D',{exact:true}).click();
  await canvas.waitFor({timeout:15000});
  const original=await canvas.screenshot();
  const fit=page.getByRole('button',{name:'Вписать в экран',exact:true});
  await fit.click();
  assert.ok(!original.equals(await canvas.screenshot()),'Offline camera framing changes the rendered view');
  await canvas.press('Home');
  const before=await canvas.screenshot();
  await canvas.press('ArrowRight');
  assert.ok(!before.equals(await canvas.screenshot()));
  const step=page.getByRole('button',{name:'Повернуть на 45°'});
  await step.click();
  const stepped=await canvas.screenshot();
  await canvas.press('Home');
  assert.ok(!stepped.equals(await canvas.screenshot()));
  await page.emulateMedia({reducedMotion:'no-preference'});
  const turn=page.getByRole('button',{name:'Обзор 360°'});
  await turn.click();
  await page.getByRole('button',{name:'Остановить обзор'}).waitFor();
  await page.emulateMedia({reducedMotion:'reduce'});
  await step.waitFor();
  await page.getByText('Вернуть рисунок',{exact:true}).click();
  assert.equal(await canvas.count(),0);
  assert.equal(await step.count(),0);
  assert.ok(await page.locator('svg').isVisible());
  assert.deepEqual(network,[]);
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('Standalone WebGL file opened and rotated offline at 390 and 1000 px.');
}finally{
 await browser.close();
 await rm(folder,{recursive:true,force:true});
}
