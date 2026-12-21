import {generateDecorativeSvg,renderDecorativeSvg} from '../../src/engine/ai-svg.js';
import {generateAiPreview,generate} from '../../src/engine/index.js';
import {examples} from '../helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {generateAiDesign} from '../../src/engine/ai-design-pipeline.js';
import {renderAiComposition} from '../../src/engine/ai-composition-render.js';

const content={title:'Custom geometry',body:'Readable text for the original design.',cta:{label:'View details',href:'#ai-details'},details:'Product details'};
const brief={content,requiredKeys:Object.keys(content)};
const ui={sections:[
 {id:'intro',purpose:'Product introduction',style:{background:'#152333',foreground:'#ffffff',radius:40,spatial:{type:'surface',depth:7,radius:18,gloss:65}},elements:[
  {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1,style:{fontSize:42,mobileFontSize:28,spatial:{type:'extrusion',depth:5,lightAngle:170}}},
  {role:'text',contentKey:'body',column:1,span:7,row:2,mobileOrder:2,style:{fontSize:18,spatial:{type:'surface',depth:3,radius:8}}},
  {role:'action',contentKey:'cta',column:8,span:5,row:2,mobileOrder:3,style:{fontSize:16,spatial:{type:'surface',depth:6,radius:18,tiltX:5,tiltY:-4}}}
 ]},
 {id:'details',purpose:'Product details',elements:[{role:'heading',contentKey:'details',column:1,span:12,row:1,mobileOrder:1}]}
]};
const stages=[];
const generated=await generateAiDesign(brief,{request:async(prompt,{stage})=>{
 stages.push(stage);
 if(stage==='creative')return {concept:'Original depth',audience:'Readers',visualLanguage:'Spatial detail',typography:'Clear',colorStrategy:'Contrast',imagery:'Original',motion:'Subtle',goals:['Explain'],spatialIntent:{mode:'relief',rationale:'Highlight the action and headline'}};
 if(stage==='ux')return {sections:[{id:'intro',purpose:'Explain',journey:'Discover',mobilePriority:'Title',contentKeys:['title','body','cta']},{id:'details',purpose:'Details',journey:'Learn',mobilePriority:'Details',contentKeys:['details']}]};
 assert.match(prompt,/Optional spatial UI/);
 assert.match(prompt,/"spatialIntent":\{"mode":"relief"/);
 return ui;
}});
assert.equal(generated.source,'ai');
assert.equal(generated.spatialIntent.applied,true);
assert.deepEqual(generated.spatialUi,{surfaces:3,extrusions:1,contours:0});
assert.deepEqual(stages,['creative','ux','ui']);
const result=renderAiComposition(generated.composition,content);
const doc='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}'+result.css+'</style>'+result.html;
const damaged=structuredClone(ui);
damaged.sections[0].elements[0].style.fontSize='42px';
damaged.sections[0].elements[0].role='text';
damaged.sections[0].elements[1].style.lineHeight=1.5;
damaged.sections[0].elements[1].role='paragraph';
damaged.sections[0].elements[2].role='heading';
damaged.sections[0].elements[2].column=7;
damaged.sections[0].elements[2].mobileOrder=2;
const recovered=await generateAiDesign(brief,{request:async(_,{stage})=>stage==='creative'?generated.direction:stage==='ux'?generated.architecture:damaged});
assert.equal(recovered.source,'ai');assert.equal(recovered.attempts,1);
assert.ok(recovered.warnings.includes('numeric layout repaired'));
assert.ok(recovered.warnings.includes('element notation repaired'));
assert.ok(recovered.warnings.includes('content role repaired'));
assert.deepEqual(recovered.spatialUi,generated.spatialUi);
const repaired=renderAiComposition(recovered.composition,content);
const repairedDoc='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}'+repaired.css+'</style>'+repaired.html;
const project={title:'Light',description:'Table light',brand:'Form',cta:'Catalog',ctaUrl:'#catalog',
 images:{hero:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='}};
const depth=await generateAiPreview(project,{request:async()=>({sections:[{
 id:'hero',purpose:'Light',style:{background:'#17221c',foreground:'#e8ffca'},elements:
 ['title','description','cta','hero'].map((contentKey,i)=>({contentKey,role:['heading','text','action','image'][i],column:1,row:i+1,span:12,mobileOrder:i+1}))
}]})});
assert.equal(depth.source,'ai');
const classic=generate(examples.find(e=>e.id==='hair')).html;
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
try{
 // Rasterize the same AI decoration before/after framing in real Chromium.
 // Alpha coverage proves the original was blank and the recovered SVG paints.
 const outside={width:200,height:100,shapes:[
  {type:'circle',cx:30,cy:40,r:20,fill:'#aabbcc',transform:{translate:[400,0]}},
  {type:'path',commands:[['M',55,30],['Q',70,10,85,30],['L',70,55],['Z']],fill:'#123456',transform:{translate:[400,0]}}
 ]};
 const framed=await generateDecorativeSvg({}, {request:async()=>outside});
 for(const width of [320,1280]){
  const svgPage=await browser.newPage({viewport:{width,height:800}});
  const coverage=await svgPage.evaluate(async ({before,after,width})=>{
   async function pixels(svg){
    const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    await img.decode();
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=width/2;
    const c=canvas.getContext('2d');c.drawImage(img,0,0,canvas.width,canvas.height);
    return c.getImageData(0,0,canvas.width,canvas.height).data.reduce((n,v,i)=>n+(i%4===3&&v>0?1:0),0);
   }
   return [await pixels(before),await pixels(after)];
  },{before:renderDecorativeSvg(outside),after:framed.svg,width});
  assert.equal(coverage[0],0);
  assert.ok(coverage[1]>width*width*.01,'recovered SVG should paint a visible motif at '+width);
  await svgPage.close();
 }
 for(const width of [1280,390,320]){
  const page=await browser.newPage({viewport:{width,height:800},reducedMotion:'no-preference',isMobile:width<700,hasTouch:width<700});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.setContent(doc);
  const title=page.getByRole('heading',{name:'Custom geometry'});
  const link=page.getByRole('link',{name:'View details'});
  const section=page.locator('#ai-intro');
  assert.equal(await title.count(),1);
  assert.notEqual(await title.evaluate(el=>getComputedStyle(el).textShadow),'none');
  assert.notEqual(await section.evaluate(el=>getComputedStyle(el).boxShadow),'none');
  assert.equal(await section.evaluate(el=>getComputedStyle(el).borderRadius),'18px');
  assert.notEqual(await link.evaluate(el=>getComputedStyle(el).boxShadow),'none');
  assert.equal(await link.evaluate(el=>getComputedStyle(el).borderRadius),'18px');
  assert.ok((await link.boundingBox()).height>=44);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'horizontal overflow at '+width);
  const body=page.getByText('Readable text for the original design.');
  const [tb,bb,lb]=await Promise.all([title.boundingBox(),body.boundingBox(),link.boundingBox()]);
  if(width<700){assert.ok(tb.y+tb.height<=bb.y);assert.ok(bb.y+bb.height<=lb.y);}
  else assert.ok(bb.x+bb.width<=lb.x,'desktop content and action overlap');
  if(width>=700){
   await link.hover();
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('#ai-intro a')).transform!=='none');
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await link.evaluate(el=>getComputedStyle(el).transform),'none');
  await page.keyboard.press('Tab');
  assert.equal(await link.evaluate(el=>document.activeElement===el),true);
  assert.notEqual(await link.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
  await link.press('Enter');
  await page.waitForFunction(()=>location.hash==='#ai-details');
  await page.emulateMedia({forcedColors:'active'});
  assert.equal(await title.evaluate(el=>getComputedStyle(el).textShadow),'none');
  assert.equal(await link.evaluate(el=>getComputedStyle(el).boxShadow),'none');
  assert.deepEqual(errors,[]);
  // The actual repaired geometry also has readable, non-overlapping native HTML.
  await page.emulateMedia({forcedColors:'none',reducedMotion:'reduce'});
  await page.setContent(repairedDoc);
  const [rt,rb,rl]=await Promise.all([title.boundingBox(),body.boundingBox(),link.boundingBox()]);
  if(width<700){assert.ok(rt.y+rt.height<=rb.y);assert.ok(rb.y+rb.height<=rl.y);}
  else assert.ok(rb.x+rb.width<=rl.x,'repaired grid must not overlap');
  assert.ok(rl.height>=44);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'repaired horizontal overflow at '+width);
  assert.notEqual(await title.evaluate(el=>getComputedStyle(el).textShadow),'none');
  assert.notEqual(await link.evaluate(el=>getComputedStyle(el).boxShadow),'none');
  assert.equal(await link.getAttribute('href'),'#ai-details');
  assert.deepEqual(errors,[]);
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+depth.css+'</style>'+depth.html);
  const photo=page.locator('[data-ai-spatial-role="image"]');
  const action=page.getByRole('link',{name:'Catalog'});
  const reading=page.locator('[data-ai-spatial-role="text"]');
  const surface=page.locator('#ai-hero');
  assert.notEqual(await reading.evaluate(el=>getComputedStyle(el).boxShadow),'none');
  assert.match(await surface.evaluate(el=>getComputedStyle(el).backgroundImage),/data:image\/svg\+xml/);
  assert.notEqual(await surface.evaluate(el=>getComputedStyle(el).boxShadow),'none');
  for(const block of [photo,action])assert.notEqual(await block.evaluate(el=>getComputedStyle(el).boxShadow),'none');
  assert.equal(await action.evaluate(el=>getComputedStyle(el).color),'rgb(23, 34, 28)');
  assert.equal(await action.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(232, 255, 202)');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
  if(width===1280){
   await photo.hover();
   assert.equal(await photo.evaluate(el=>getComputedStyle(el).transform),'none');
   await page.emulateMedia({reducedMotion:'no-preference'});
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-ai-spatial-role="image"]')).transform!=='none');
  }
  await page.emulateMedia({forcedColors:'active'});
  for(const block of [photo,action,reading,surface])assert.equal(await block.evaluate(el=>getComputedStyle(el).boxShadow),'none');
  assert.equal(await surface.evaluate(el=>getComputedStyle(el).backgroundImage),'none');
  await page.emulateMedia({forcedColors:'none',reducedMotion:'reduce'});
  await page.route('https://**/*',route=>route.abort());
  await page.setContent(classic,{waitUntil:'domcontentloaded'});
  for(const selector of ['.ds-button','.items>.item']){
   const css=await page.locator(selector).first().evaluate(el=>getComputedStyle(el).boxShadow);
   assert.notEqual(css,'none',selector+' needs default depth');
  }
  await page.close();
 }
 // Verify the ordinary export, independently of the AI preview and its player toggle.
 for(const width of [390,1280]){
  const page=await browser.newPage({offline:true,viewport:{width,height:820},reducedMotion:'reduce'});
  const gallery=await page.evaluate(()=>['#ac372e','#228863','#464688','#c3832a'].map((color,i)=>{
   const c=document.createElement('canvas'),ctx=c.getContext('2d');
   ctx.fillStyle=color;ctx.fillRect(0,0,c.width,c.height);
   return {src:c.toDataURL(),alt:'Frame '+i};
  }));
  const {html}=generate({architecture:'immersive',brand:'Studio',niche:'Фотограф',title:'Живые кадры',gallery});
  await page.setContent(html);
  const scene=page.locator('.photo-view canvas');
  await scene.waitFor({timeout:15000});
  const first=await scene.screenshot();
  await page.locator('.photo-view').press('ArrowRight');
  assert.ok(!first.equals(await scene.screenshot()));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.close();
 }
 console.log('Spatial UI: AI design pipeline, desktop/mobile layout, semantic link, reduced motion and forced colors.');
}finally{await browser.close();}
