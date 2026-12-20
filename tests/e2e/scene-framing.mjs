import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {sceneImportMap,scenePlayerMarkup} from '../../src/engine/scene-player.js';
import {payload} from '../../studio/three-runtime.js';

const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
try{
 // Deliberately put the deformed object behind the authored camera.
 const runtime='data:text/javascript;base64,'+gunzipSync(Buffer.from(payload,'base64')).toString('base64');
 const framing=scenePlayerMarkup({
  background:'#000000',camera:[0,0,3],objects:[{
   geometry:'box',position:[3,0,4],rotation:[.2,.3,.1],scale:2,
   color:'#ffffff',roughness:.7,metalness:0,
   motion:{type:'sway',axis:'y',period:3,amplitude:.7},
   deformations:[{type:'bend',amount:.8}]
  }]
 }).replace(sceneImportMap,()=>'<script type="importmap">'+JSON.stringify({imports:{three:runtime}})+'</script>');
 const page=await browser.newPage({offline:true,viewport:{width:320,height:800},reducedMotion:'reduce'});
 await page.setContent('<style>html{background:#000}</style>'+framing);
 await page.getByRole('button',{name:'Открыть в 3D'}).click();
 const canvas=page.locator('canvas');
 for(const width of [320,390,1000,320]){
  await page.setViewportSize({width,height:800});
  await canvas.waitFor();
  await page.waitForFunction(()=>{
   const canvas=document.querySelector('[data-uds-player] canvas');
   return canvas.width===canvas.clientWidth&&canvas.height===canvas.clientHeight;
  });
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const png=(await canvas.screenshot()).toString('base64');
  const bounds=await page.evaluate(async data=>{
   const image=new Image();
   image.src='data:image/png;base64,'+data;
   await image.decode();
   const canvas=document.createElement('canvas');
   canvas.width=image.width;
   canvas.height=image.height;
   const ctx=canvas.getContext('2d');
   ctx.drawImage(image,0,0);
   const {data:pixels}=ctx.getImageData(0,0,image.width,image.height);
   let left=image.width,right=-1,top=image.height,bottom=-1;
   for(let j=0;j<image.height;j++)for(let i=0;i<image.width;i++){
    const offset=(j*image.width+i)*4;
    if(Math.max(pixels[offset],pixels[offset+1],pixels[offset+2])<=32)continue;
    left=Math.min(left,i);right=Math.max(right,i);
    top=Math.min(top,j);bottom=Math.max(bottom,j);
   }
   return {left,right,top,bottom,width:image.width,height:image.height};
  },png);
  assert.ok(bounds.right>bounds.left && bounds.bottom>bounds.top,'object must render at '+width);
  assert.ok(bounds.left>2 && bounds.top>2 && bounds.right<bounds.width-3 && bounds.bottom<bounds.height-3,'whole object must fit at '+width+' '+JSON.stringify(bounds));
 }
 await page.close();
 console.log('Full deformed WebGL scene at 320, 390 and 1000 px.');
}finally{await browser.close();}
