import test from 'node:test';
import assert from 'node:assert/strict';
import {photoStageMarkup} from '../src/engine/photo-stage.js';

test('photo cube retains rapid key turns and announces the front face',{skip:!process.env.UDS_BROWSER_MOTION_TEST},async()=>{
 const {chromium}=await import('playwright');
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const imgs=['red','green','blue','gold'].map((color,i)=>
   `<img alt="Кадр ${i+1}" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3Crect width='8' height='8' fill='${color}'/%3E%3C/svg%3E">`);
  await page.setContent('<section class="hero--immersive"></section><div class="gallery">'+imgs.join('')+'</div><script>window.WebGL2RenderingContext=undefined</script>'+photoStageMarkup());
  const view=page.locator('.photo-view');
  await view.focus({timeout:3000});
  await view.press('ArrowRight');
  await view.press('ArrowRight');
  await page.waitForFunction(()=>document.querySelector('.photo-cube').style.transform.includes('rotateY(-3.14159'),null,{timeout:2000});
  const status=page.locator('.photo-stage [role=status]');
  assert.match(await status.textContent(),/Кадр 3/);
  await page.emulateMedia({reducedMotion:'reduce'});
  await view.press('ArrowLeft');
  assert.match(await status.textContent(),/Кадр 2/);
 }finally{await browser.close();}
});
