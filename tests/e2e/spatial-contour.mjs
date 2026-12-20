import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {generateAiComposition} from '../../src/engine/ai-composition.js';
import {renderAiComposition} from '../../src/engine/ai-composition-render.js';

const contour=[[0,18],[18,0],[86,0],[100,14],[100,80],[80,100],[10,100],[0,90]];
const actionContour=[[0,10],[28,0],[100,0],[100,60],[76,100],[0,100]];
const content={title:'Individual outline',body:'Readable explanation of the product.',cta:{label:'See details',href:'#ai-details'},details:'Details'};
const ui={sections:[
 {id:'intro',purpose:'Product',style:{background:'#152333',foreground:'#ffffff',spatial:{type:'surface',depth:8,lightAngle:140,contour}},elements:[
  {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1,style:{fontSize:42,mobileFontSize:28}},
  {role:'text',contentKey:'body',column:1,span:7,row:2,mobileOrder:2,style:{fontSize:18}},
  {role:'action',contentKey:'cta',column:8,span:5,row:2,mobileOrder:3,style:{fontSize:16,spatial:{type:'surface',depth:7,lightAngle:23,contour:actionContour,tiltX:3,tiltY:-4}}}
 ]},
 {id:'details',purpose:'Details',elements:[{role:'heading',contentKey:'details',column:1,span:12,row:1,mobileOrder:1}]}
]};
const result=await generateAiComposition({content,requiredKeys:Object.keys(content)},{request:async prompt=>{
 assert.match(prompt,/4–12 ordered convex vertices/);
 return ui;
}});
assert.equal(result.source,'ai');
const rendered=renderAiComposition(result.composition,content);
const doc='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}'+rendered.css+'</style>'+rendered.html;
const browser=await chromium.launch({headless:true});
try{
 for(const width of [1280,390,320]){
  const page=await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce',isMobile:width<700,hasTouch:width<700});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const remote=[];
  page.on('request',req=>{if(/^https?:/.test(req.url()))remote.push(req.url());});
  await page.setContent(doc);
  const title=page.getByRole('heading',{name:'Individual outline'});
  const section=page.locator('#ai-intro');
  const link=page.getByRole('link',{name:'See details'});
  const images=await Promise.all([section,link].map(el=>el.evaluate(n=>getComputedStyle(n).backgroundImage)));
  for(const image of images)assert.match(image,/data:image\/svg\+xml/);
  assert.notEqual(images[0],images[1],'original shapes must differ');
  assert.match(decodeURIComponent(images[0]),/<polygon/);
  for(const el of [section,link]){
   assert.equal(await el.evaluate(n=>getComputedStyle(n).clipPath),'none');
   assert.equal(await el.evaluate(n=>getComputedStyle(n).boxShadow),'none');
  }
  assert.equal(await title.count(),1);
  assert.ok((await link.boundingBox()).height>=44);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'horizontal overflow at '+width);
  assert.equal(await link.evaluate(n=>getComputedStyle(n).transform),'none');
  await page.keyboard.press('Tab');
  assert.equal(await link.evaluate(n=>document.activeElement===n),true);
  assert.notEqual(await link.evaluate(n=>getComputedStyle(n).outlineStyle),'none');
  await link.press('Enter');
  await page.waitForFunction(()=>location.hash==='#ai-details');
  await page.emulateMedia({forcedColors:'active'});
  for(const el of [section,link]){
   assert.equal(await el.evaluate(n=>getComputedStyle(n).backgroundImage),'none');
   assert.notEqual(await el.evaluate(n=>getComputedStyle(n).borderStyle),'none');
  }
  assert.deepEqual(remote,[],'no external shape asset is allowed');
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('Spatial contour: independent shapes, SVG-side projection, desktop/mobile, real keyboard links and contrast fallback.');
}finally{await browser.close();}
