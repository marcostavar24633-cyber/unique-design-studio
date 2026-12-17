import test from 'node:test';
import assert from 'node:assert/strict';

import {gunzipSync} from 'node:zlib';
import {payload} from '../studio/three-runtime.js';
import {appendTransitionPlayer} from '../src/engine/ai-transition-player.js';
import {sceneImportMap} from '../src/engine/scene-player.js';
test('offline transition player renders without network',{skip:process.env.UDS_OFFLINE_TRANSITION_TEST!=='1'},async()=>{
 const {chromium}=await import('playwright');
 const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
 try{
  for(const width of [390,1280]){
   const context=await browser.newContext({offline:true,viewport:{width,height:800}});
   try{
    const page=await context.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const data='data:text/javascript;base64,'+gunzipSync(Buffer.from(payload,'base64')).toString('base64');
    const settings=JSON.stringify({kind:'bend',amplitude:60,mobileAmplitude:30,frequency:2});
    const body='<div style="height:160px" data-ai-transition-geometry=\''+settings+'\' data-ai-transition-from="#112233" data-ai-transition-to="#445566" data-ai-transition-light="45"></div>';
    await page.setContent(appendTransitionPlayer(body).replace(sceneImportMap,()=>'<script type="importmap">'+JSON.stringify({imports:{three:data}})+'</script>'));
    await page.locator('canvas').waitFor({state:'visible',timeout:15000});
    assert.equal(await page.locator('canvas').count(),1);
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
 }finally{await browser.close();}
});
