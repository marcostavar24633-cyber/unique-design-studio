import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {generateScene} from '../../src/engine/ai-scene.js';
import {renderEnrichment} from '../../src/engine/ai-enrichment-render.js';

const result=await generateScene({concept:'Modular frame'},{request:async()=>({
 background:'#ffffff',camera:[0,0,8],assemblies:[
  {part:'Frame',children:[{geometry:'extrusion',profile:[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]],depth:.2,materialPreset:'chrome'},{geometry:'box',position:[1,0,0]}]},
  {part:'Support',children:[{geometry:'sphere',position:[-1,0,0]}]}
 ]
})});
assert.equal(result.source,'ai');
const exported=renderEnrichment({html:'<main></main>',css:''},{sections:[]},{spatial:result},{interactive:true});
assert.deepEqual(exported.warnings,[]);
const browser=await chromium.launch({headless:true});
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:800}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://cdn.jsdelivr.net/**',route=>route.abort());
  await page.setContent('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+exported.html);
  const player=page.locator('[data-uds-player]');
  const frame=player.getByRole('checkbox',{name:'Frame',exact:true});
  await frame.waitFor();
  assert.equal(await frame.count(),1);
  await frame.check();
  assert.equal(await frame.isChecked(),true);
  assert.equal(await player.getByRole('checkbox',{name:'Support',exact:true}).isChecked(),false);
  assert.equal(await player.locator('svg').isVisible(),true);
  await player.getByRole('button',{name:'Открыть в 3D'}).click();
  await player.getByRole('status').filter({hasText:'3D недоступно'}).waitFor();
  assert.equal(await player.locator('svg').isVisible(),true);
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('Compound scene: desktop/mobile HTML export preserves selectable parts and offline SVG');
}finally{await browser.close();}
