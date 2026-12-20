import {inspectLayout, correctTypography, improvesLayout} from './ai-layout-review.js';
import {validateVisualReview, improvesVisualReview} from '../src/engine/ai-visual-critic.js';

// Only the isolated, script-free draft is rasterized. Never capture the editor or desktop.
async function snapshot(doc,width,sectionId){
 const scale=width===1280 ? .6 : .8;
 const canvas=document.createElement('canvas');
 canvas.width=width*scale;
 canvas.height=800*scale;
 const ctx=canvas.getContext('2d');
 const body=doc.body.cloneNode(true);
 if(sectionId!==undefined){
  const sections=[...body.querySelectorAll('.ai-section')].filter(s=>s.id==='ai-'+sectionId);
  if(sections.length!==1)throw Error('Missing review section');
  // Keep the layout ancestors and inherited styles without rasterizing other sections.
  for(let child=sections[0];child!==body;child=child.parentElement){
   child.parentElement.replaceChildren(child);
  }
 }
 for(const img of body.querySelectorAll('img')){
  if(!img.getAttribute('src')?.startsWith('data:image/'))img.removeAttribute('src');
  img.removeAttribute('srcset');
 }
 const style=doc.createElement('style');
 style.textContent=[...doc.querySelectorAll('style')].map(s=>s.textContent).join('\n');
 body.prepend(style);
 const markup=new XMLSerializer().serializeToString(body);
 if(markup.length>6000000)throw Error('Large page');
 const image=new Image();
 image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="800"><foreignObject width="100%" height="100%">'+markup+'</foreignObject></svg>');
 await image.decode();
 ctx.fillStyle='#fff';
 ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(image,0,0,canvas.width,canvas.height);
 const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
 if(!data.some((v,i)=>v!==data[i%4]))throw Error('Empty image');
 return canvas.toDataURL('image/png');
}

export async function evaluateDraft(draft,url,active,signal,previous,sectionId){
 const images={};
 const issues=await inspectLayout(draft,async(doc,width)=>{
  if(!active())throw Error('Stale');
  if(width===1280||width===390)images[width===390?'mobile':'desktop']=await snapshot(doc,width,sectionId);
 });
 if(!active())throw Error('Stale');
 if(previous&&previous.desktop===images.desktop&&previous.mobile===images.mobile)return null;
 const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(images),credentials:'omit',redirect:'error',cache:'no-store',signal});
 if(!response.ok)throw Error('Review unavailable');
 const review=validateVisualReview((await response.json()).review);
 if(!review||review.scores.motion!==0)throw Error('Invalid review');
 return {review,issues,images};
}

export async function checkAndRepair(draft,url,active,signal,progress,sectionId){
 const before=await evaluateDraft(draft,url,active,signal,undefined,sectionId);
 const findings=sectionId===undefined?before.issues:before.issues.filter(i=>i.sectionId===sectionId);
 if(!active()||!findings.some(i=>i.fix))return {before};
 const candidate={...draft,composition:correctTypography(draft.composition,findings)};
 if(sectionId!==undefined){
  const edited=candidate.composition.sections.find(s=>s.id===sectionId);
  candidate.composition={...draft.composition,sections:draft.composition.sections.map(s=>s.id===sectionId?edited:s)};
 }
 const next=await inspectLayout(candidate);
 if(!active()||!improvesLayout(before.issues,next))return {before};
 progress();
 try{
  const after=await evaluateDraft(candidate,url,active,signal,before.images,sectionId);
  if(!after)return {before};
  const improved=improvesLayout(before.issues,after.issues)&&improvesVisualReview(before.review,after.review);
  return {before,after,candidate:improved?candidate:null};
 }catch{return {before,failed:true};}
}
