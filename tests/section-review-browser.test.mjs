import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {root} from './helpers.mjs';

test('section review excludes neighboring content and only repairs the target',
 {skip:process.env.UDS_BROWSER_MOTION_TEST!=='1'},async()=>{
 const {chromium}=await import('playwright');
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage();
  const images=[];
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='http://localhost')return route.abort();
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
   if(url.pathname==='/review'){
    images.push(route.request().postDataJSON());
    const scores={originality:20,composition:15,business:15,typography:images.length===1?4:10,color:10,imagery:10,mobile:10,ux:5,motion:0};
    return route.fulfill({json:{review:{scores,issues:[]}}});
   }
   if(!/^\/(studio|src\/engine)\/[a-z0-9/-]+\.js$/.test(url.pathname))return route.abort();
   return route.fulfill({path:join(root,url.pathname)});
  });
  await page.goto('http://localhost/');
  const result=await page.evaluate(async()=>{
   const {checkAndRepair,evaluateDraft}=await import('/studio/visual-review.js');
   const sections=['intro','proof'].map(id=>({id,purpose:id,elements:[
    {role:'text',contentKey:id,column:1,row:1,span:12,mobileOrder:1,style:{mobileFontSize:12}}
   ]}));
   const draft={composition:{sections},content:{intro:'Private headline',proof:'Visible evidence'}};
   const options=['/review',()=>true,new AbortController().signal];
   const {candidate}=await checkAndRepair(draft,...options,()=>{},'proof');
   const other={...draft,content:{...draft.content,intro:'A completely different title'}};
   await evaluateDraft(other,...options,undefined,'proof');
   let missing=false;
   try{await evaluateDraft(draft,...options,undefined,'absent');}catch{missing=true;}
   return [missing,candidate?.composition.sections[0]===sections[0],
    candidate?.composition.sections[1].elements[0].style.mobileFontSize,sections[1].elements[0].style.mobileFontSize];
  });
  assert.deepEqual(result,[true,true,16,12]);
  assert.equal(images.length,3);
  assert.deepEqual(Object.keys(images[0]).sort(),['desktop','mobile']);
  assert.deepEqual(images[0],images[2]);
  assert.notEqual(images[0].mobile,images[1].mobile);
 }finally{await browser.close();}
});
