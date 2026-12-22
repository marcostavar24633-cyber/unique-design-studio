// Full-page evidence is opt-in and remains local; reviewAiPreview still sends only viewport PNGs.
const MAX_PAGE_PIXELS = 12_000_000;
const MAX_PAGE_HEIGHT = 12_000;

export async function captureAiPreview({html,css},{sectionId,fullPage=false}={}){
 if(typeof fullPage!=='boolean'||(fullPage&&sectionId!==undefined))throw new Error('Invalid capture scope');
 if(typeof html!=='string'||typeof css!=='string'||html.length+css.length>1000000)throw new Error('Invalid preview');
 if(sectionId!==undefined&&(typeof sectionId!=='string'||!/^[a-z][a-z0-9-]{0,39}$/.test(sectionId)))throw new Error('Invalid preview section');
 const {chromium}=await import('playwright');
 const browser=await chromium.launch({headless:true});
 try{
  const images={};
  const coverage={};
  for(const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]){
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,javaScriptEnabled:false,reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    await context.route('**/*',route=>route.abort());
    const page=await context.newPage();
    // With page scripts disabled, a dynamically injected style can wait for
    // a load event indefinitely. Parse the static override with the document.
    const freeze=fullPage?'*,*::before,*::after{animation:none!important;transition:none!important}':'';
    await page.setContent('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:"><style>'+css+freeze+'</style>'+html,{waitUntil:'load',timeout:15000});
    if(sectionId!==undefined){
     const target=page.locator('section.ai-section#ai-'+sectionId);
     if(await target.count()!==1)throw new Error('Missing or ambiguous preview section');
     await target.evaluate(node=>node.scrollIntoView({block:'start',behavior:'instant'}));
     const box=await target.boundingBox();
     if(!box||box.width<=0||box.height<=0||box.y>=height||box.y+box.height<=0||box.x>=width||box.x+box.width<=0)
      throw new Error('Section outside preview');
    }
    let captureFullPage=false;
    if(fullPage){
     const documentSize=await page.evaluate(()=>({
      width:Math.max(document.documentElement.scrollWidth,document.body?.scrollWidth??0,innerWidth),
      height:Math.max(document.documentElement.scrollHeight,document.body?.scrollHeight??0,innerHeight)
     }));
     captureFullPage=documentSize.width<=width&&documentSize.height<=MAX_PAGE_HEIGHT&&
      documentSize.width*documentSize.height<=MAX_PAGE_PIXELS;
     coverage[name]={documentSize,scope:captureFullPage?'full-page':'viewport',
      reason:captureFullPage?null:documentSize.width>width?'horizontal-overflow':'capture-limit'};
    }
    images[name]=await page.screenshot({type:'png',fullPage:captureFullPage,animations:'disabled',timeout:15000});
    if(fullPage){
     coverage[name].imageSize={width:images[name].readUInt32BE(16),height:images[name].readUInt32BE(20)};
     if(captureFullPage&&(coverage[name].imageSize.width!==coverage[name].documentSize.width||
       coverage[name].imageSize.height!==coverage[name].documentSize.height)){
      coverage[name].scope='unverified';
      coverage[name].reason='size-mismatch';
     }
    }
   }finally{await context.close();}
  }
  return {...images,sectionId,...(fullPage?{coverage}:{}),limitations:[...(sectionId?['Section viewport: '+sectionId]:[]),'External images blocked',...(fullPage?['Local full-page capture requested; inspect coverage for each viewport']:['Viewport-only screenshots']),'Motion disabled']};
 }finally{await browser.close();}
}
