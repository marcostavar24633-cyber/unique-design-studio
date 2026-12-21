import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {gunzipSync} from 'node:zlib';
import {payload} from '../../studio/three-runtime.js';
import {sceneImportMap,scenePlayerMarkup} from '../../src/engine/scene-player.js';
import {generateScene} from '../../src/engine/ai-scene.js';
import {renderEnrichment} from '../../src/engine/ai-enrichment-render.js';
import {renderAiComposition} from '../../src/engine/ai-composition-render.js';

const result=await generateScene({concept:'Modular frame'},{request:async()=>({
 background:'#ffffff',camera:[0,0,8],assemblies:[
  {part:'Frame',children:[{geometry:'extrusion',profile:[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]],depth:.2,materialPreset:'chrome'},{geometry:'box',position:[1,0,0]}]},
  {part:'Support',children:[{geometry:'sphere',position:[-1,0,0]}]}
 ]
})});
assert.equal(result.source,'ai');
const composition={sections:[
 {id:'intro',purpose:'Introduction',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]},
 {id:'product',purpose:'Product construction',elements:[
  {role:'heading',contentKey:'product',column:1,span:6,row:1,mobileOrder:1},
  {role:'text',contentKey:'description',column:1,span:6,row:2,mobileOrder:2}
 ]},
 {id:'contact',purpose:'Contact details',elements:[{role:'heading',contentKey:'contact',column:1,span:12,row:1,mobileOrder:1}]}
]};
const base=renderAiComposition(composition,{title:'Original composition',product:'Modular frame',description:'Original assembled parts',contact:'Contact'});
const preview=renderEnrichment(base,composition,{spatial:result});
const exported=renderEnrichment(base,composition,{spatial:result},{interactive:true});
assert.deepEqual(preview.warnings,[]);
assert.deepEqual(exported.warnings,[]);
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader'],...(process.env.UDS_CHROMIUM_PATH?{executablePath:process.env.UDS_CHROMIUM_PATH}:{})});
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:800}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://cdn.jsdelivr.net/**',route=>route.abort());
  const documentFor=rendered=>'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}'+rendered.css+'</style>'+rendered.html;
  await page.setContent(documentFor(preview));
  const target=page.locator('#ai-product > .ai-spatial');
  assert.equal(await target.count(),1);
  assert.equal(await target.locator('svg').isVisible(),true);
  const sceneBox=await target.boundingBox();
  const headingBox=await page.locator('#ai-product > .ai-element').first().boundingBox();
  const descriptionBox=await page.locator('#ai-product > .ai-element').last().boundingBox();
  assert.ok(sceneBox&&headingBox&&descriptionBox);
  if(width>700)assert.ok(sceneBox.x>=headingBox.x+headingBox.width-1,'desktop scene must occupy free columns');
  else assert.ok(sceneBox.y>=descriptionBox.y+descriptionBox.height-1,'mobile scene must follow content');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));

  await page.setContent(documentFor(exported));
  const player=page.locator('#ai-product > .ai-spatial [data-uds-player]');
  assert.equal(await player.count(),1);
  const frame=player.getByRole('checkbox',{name:'Frame',exact:true});
  await frame.waitFor();
  assert.equal(await frame.count(),1);
  await frame.check();
  assert.equal(await frame.isChecked(),true);
  assert.equal(await player.getByRole('checkbox',{name:'Support',exact:true}).isChecked(),false);
  assert.equal(await player.locator('svg').isVisible(),true);
  await player.scrollIntoViewIfNeeded();
  assert.equal(await player.getByRole('button',{name:'Открыть в 3D'}).count(),0);
  await player.getByRole('status').filter({hasText:'3D недоступно'}).waitFor();
  assert.equal(await player.locator('svg').isVisible(),true);
  assert.deepEqual(errors,[]);
  await page.close();
 }
 // Test the visitor path with actual bundled Three.js, not CDN or a mocked canvas.
 const runtime='data:text/javascript;base64,'+gunzipSync(Buffer.from(payload,'base64')).toString('base64');
 const scene={background:'#101018',camera:[0,1,6],objects:[
  {geometry:'box',position:[.7,0,0],rotation:[.3,.2,0],scale:1.7,color:'#ffb847',roughness:.5,metalness:.2},
  {geometry:'cone',position:[-1,.4,.3],rotation:[0,0,.4],scale:1,color:'#40a5ff',roughness:.5,metalness:0}
 ]};
 const html=scenePlayerMarkup(scene,{autoplay:true}).replace(sceneImportMap,()=>'<script type="importmap">'+JSON.stringify({imports:{three:runtime}})+'</script>');
 for(const width of [390,1000]){
  const page=await browser.newPage({offline:true,viewport:{width,height:800}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setContent('<div style="height:1400px"></div>'+html+'<div style="height:1400px"></div>');
  const canvas=page.locator('canvas');
  assert.equal(await canvas.count(),0,'offscreen player must not load before visibility');
  await page.locator('[data-uds-autoplay]').scrollIntoViewIfNeeded();
  await canvas.waitFor({timeout:30000});
  assert.equal(await page.locator('[data-uds-autoplay]').getByRole('button',{name:'Открыть в 3D'}).count(),0);
  const a=await canvas.screenshot();
  await page.waitForTimeout(1000);
  assert.notDeepEqual(await canvas.screenshot(),a,'visitor scene must move without input');
  await canvas.focus();await canvas.press('Space');
  assert.equal(await canvas.getAttribute('aria-pressed'),'true');
  await page.waitForTimeout(150);
  const stopped=await canvas.screenshot();
  await page.waitForTimeout(500);
  assert.deepEqual(await canvas.screenshot(),stopped,'paused scene must remain still');
  await canvas.press('Space');
  await page.waitForTimeout(800);
  assert.notDeepEqual(await canvas.screenshot(),stopped,'scene must resume');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForTimeout(200);
  const reduced=await canvas.screenshot();
  await page.waitForTimeout(500);
  assert.deepEqual(await canvas.screenshot(),reduced,'reduced motion stops automatic animation');
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('Compound scene: semantic desktop grid/mobile order, selectable exported parts and offline SVG');
}finally{await browser.close();}
