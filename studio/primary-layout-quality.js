import {inspectLayout, correctTypography, improvesLayout, widths} from './ai-layout-review.js';

// Read the same isolated composition that produced the layout findings.
// Keep the identity of each action: another visible link cannot stand in for it.
function openingProbe(){
 const views=new Map();
 function measure(doc,width){
  const height=doc.documentElement.clientHeight;
  if(views.has(width)||!widths.includes(width)||!(height>0))throw new Error('Invalid review viewport');
  const nodes=[...doc.querySelectorAll('.ai-element h1, .ai-element a')];
  const visible=nodes.map(node=>{
   const {left,top,right,bottom}=node.getBoundingClientRect();
   if(![left,top,right,bottom].every(Number.isFinite))throw new Error('Invalid review bounds');
   return right>left && bottom>top && left>=-0.5 && top>=-0.5 && right<=width+0.5 && bottom<=height+0.5;
  });
  views.set(width,{height,visible});
 }
 function preservedBy(after){
  return widths.every(width=>{
   const a=views.get(width), b=after.views.get(width);
   return a && b && a.height===b.height && a.visible.length===b.visible.length &&
    a.visible.every((shown,index)=>!shown||b.visible[index]);
  });
 }
 return {views,measure,preservedBy};
}

// Local, bounded post-render check: no provider calls, screenshots or remote assets.
// The validated primary document remains the fallback if the review cannot improve it.
export async function reviewPrimaryLayout(snapshot,document,{signal,isCurrent=()=>true,inspect=typeof globalThis.document==='undefined'?null:inspectLayout,validate}={}){
 const active=()=>!signal?.aborted&&isCurrent();
 const unchanged=(status,before=null,after=null)=>({snapshot,document,layoutQuality:{status,before,after,widths:inspect?[...widths]:[]}});
 if(!active())return unchanged('cancelled');
 if(!inspect)return unchanged('unavailable');
 try{
  const original=openingProbe(), revised=openingProbe();
  const before=await inspect(snapshot,original.measure);
  if(!active())return unchanged('cancelled');
  if(!Array.isArray(before))return unchanged('unavailable');
  if(!before.some(i=>i.fix))return unchanged(before.length?'reviewed':'clean',before.length,before.length);
  const candidate={...snapshot,composition:correctTypography(snapshot.composition,before)};
  const candidateDocument=validate?.(candidate);
  if(!candidateDocument)return unchanged('reviewed',before.length,before.length);
  const after=await inspect(candidate,revised.measure);
  if(!active())return unchanged('cancelled');
  if(!Array.isArray(after)||!improvesLayout(before,after)||!original.preservedBy(revised))return unchanged('reviewed',before.length,before.length);
  return {snapshot:candidate,document:candidateDocument,layoutQuality:{status:'corrected',before:before.length,after:after.length,widths:[...widths]}};
 }catch{return unchanged(active()?'unavailable':'cancelled');}
}
