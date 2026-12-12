export async function captureAiPreview({html,css}){
 if(typeof html!=='string'||typeof css!=='string'||html.length+css.length>1000000)throw new Error('Invalid preview');
 const {chromium}=await import('playwright');
 const browser=await chromium.launch({headless:true});
 try{
  const images={};
  for(const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]){
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,javaScriptEnabled:false,reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    await context.route('**/*',route=>route.abort());
    const page=await context.newPage();
    await page.setContent('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:"><style>'+css+'</style>'+html,{waitUntil:'load',timeout:15000});
    images[name]=await page.screenshot({type:'png',animations:'disabled',timeout:15000});
   }finally{await context.close();}
  }
  return {...images,limitations:['External images blocked','Viewport-only screenshots','Motion disabled']};
 }finally{await browser.close();}
}
