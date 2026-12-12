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
    const sections=page.locator('section[id^="ai-"]');
    const rows=[];
    for(let i=0;i<await sections.count();i++){
     const section=sections.nth(i),id=await section.getAttribute('id');
     const initial=await section.evaluate(node=>{const s=getComputedStyle(node);return {animation:s.animationName,duration:s.animationDuration};});
     let hover={animation:'none',duration:'0s'};
     const bounds=await section.boundingBox();
     if(bounds){await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);hover=await section.evaluate(node=>{const s=getComputedStyle(node);return {animation:s.animationName,duration:s.animationDuration};});}
     rows.push({id,...initial,hoverAnimation:hover.animation,hoverDuration:hover.duration});
    }
    results[preference]=rows;
   }finally{await context.close();}
  }
  const normal=results['no-preference'],reduced=results.reduce;
  return {method:'computed-style',animatedSections:normal.filter(x=>x.animation!=='none').map(x=>x.id),hoverAnimatedSections:normal.filter(x=>x.hoverAnimation!=='none').map(x=>x.id),reducedMotionViolations:reduced.filter(x=>x.animation!=='none'||x.hoverAnimation!=='none').map(x=>x.id),limitations:['Computed CSS animations only; visual smoothness and frame pacing not verified'],publicationApproved:false};
 }finally{await browser.close();}
}
