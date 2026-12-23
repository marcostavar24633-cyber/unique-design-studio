// End-to-end: one client request, actual raster, layout audit, persisted draft and offline HTML.
export async function checkMobileFocus(page,context,check) {
  const shot=await page.evaluate(async()=>{
    const {generatePrimaryComposition}=await import('/studio/primary-ai-generation.js');
    const {generate}=await import('/src/engine/index.js');
    const canvas=document.createElement('canvas');
    canvas.width=1600; canvas.height=900;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#18252e';ctx.fillRect(0,0,1600,900);
    ctx.fillStyle='#ffae33';ctx.beginPath();ctx.arc(1360,450,157,0,Math.PI*2);ctx.fill();
    const hero=canvas.toDataURL('image/png');
    const raw={brand:'Detail',niche:'Metalwork',title:'Atelier',description:'Original metalwork',
      cta:'Contact',ctaUrl:'https://example.test/contact',images:{hero,heroAlt:'Copper disc'}};
    let calls=0;
    const result=await generatePrimaryComposition(raw,{endpoint:'https://example.test/api/generate-landing',fetch:async(url,init)=>{
      calls++;
      const {brief}=JSON.parse(init.body);
      const elements=brief.requiredKeys.map((key,i)=>({
        contentKey:key,role:key==='title'?'heading':key==='cta'?'action':key==='hero'?'image':'text',
        column:1,span:12,row:i+1,mobileOrder:i+1,
        ...(key==='hero'?{style:{imageRatio:'16/9',mobileImageRatio:'3/4'}}:{})
      }));
      return new Response(JSON.stringify({design:{source:'ai',composition:{sections:[{id:'intro',purpose:'Offer',elements}]}}}));
    }});
    if(result.status!=='ready')throw Error('Focus fixture failed: '+result.status);
    const {content,...snapshot}=result.snapshot;
    const output=generate({...raw,aiPrimaryDraft:JSON.parse(JSON.stringify(snapshot))});
    const style=snapshot.composition.sections[0].elements.find(e=>e.contentKey==='hero').style;
    return {html:output.html,hero,calls,style,layout:result.layoutQuality,
      same:output.html===result.document.html,ready:output.primary.status==='ready'};
  });
  check(shot.calls===1&&shot.ready&&shot.same,'Focus repair changed the request count or exported document');
  check(shot.style.mobileFocalX>85&&shot.style.focalX===undefined&&shot.layout.status==='corrected',
    'Missing measured phone focus: '+JSON.stringify([shot.style,shot.layout]));
  const output=await context.newPage();
  try{
    await output.route('**/*',route=>route.abort());
    await output.setViewportSize({width:390,height:844});
    await output.setContent(shot.html);
    const img=output.locator('.ai-element img');
    await img.scrollIntoViewIfNeeded();
    await img.evaluate(node=>node.decode());
    for(const width of [320,390,700,701,768,1440]){
      await output.setViewportSize({width,height:844});
      const visible=await img.evaluate((node,src)=>{
        const css=getComputedStyle(node);
        const scale=Math.max(node.clientWidth/node.naturalWidth,node.clientHeight/node.naturalHeight);
        const left=(node.naturalWidth-node.clientWidth/scale)*parseFloat(css.objectPosition)/100;
        return {source:node.currentSrc===src,alt:node.alt,position:css.objectPosition,
          fits:left<=1203&&left+node.clientWidth/scale>=1517};
      },shot.hero);
      check(visible.source&&visible.alt==='Copper disc'&&visible.fits&&
        (width<=700?parseFloat(visible.position)>85:visible.position==='50% 50%'),
        'Cropped detail or changed source at '+width+'px: '+JSON.stringify(visible));
    }
  }finally{await output.close();}
}
