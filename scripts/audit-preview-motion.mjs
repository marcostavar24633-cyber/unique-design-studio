export async function auditPreviewMotion({html,css},{launch}={}){
 if(typeof html!=='string'||typeof css!=='string'||html.length+css.length>1000000)throw new Error('Invalid preview');
 const browser=launch?await launch({headless:true}):await (await import('playwright')).chromium.launch({headless:true});
 try{
  const results={};
  for(const preference of ['no-preference','reduce']){
   const context=await browser.newContext({viewport:{width:390,height:844},javaScriptEnabled:false,reducedMotion:preference,serviceWorkers:'block'});
   try{
    await context.route('**/*',route=>route.abort());
    const page=await context.newPage();
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:"><style>'+css+'</style>'+html,{waitUntil:'load',timeout:15000});
    results[preference]=await page.locator('section[id^="ai-"]').evaluateAll(nodes=>nodes.map(node=>({id:node.id,animation:getComputedStyle(node).animationName})));
   }finally{await context.close();}
  }
  const normal=results['no-preference'],reduced=results.reduce;
  return {method:'computed-style',animatedSections:normal.filter(x=>x.animation!=='none').map(x=>x.id),reducedMotionViolations:reduced.filter(x=>x.animation!=='none').map(x=>x.id),limitations:['Enter animations only; hover and visual smoothness not verified'],publicationApproved:false};
 }finally{await browser.close();}
}
