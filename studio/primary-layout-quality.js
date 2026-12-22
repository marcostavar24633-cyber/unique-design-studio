import {inspectLayout, correctTypography, improvesLayout, widths} from './ai-layout-review.js';

// Local, bounded post-render check: no provider calls, screenshots or remote assets.
// The validated primary document remains the fallback if the review cannot improve it.
export async function reviewPrimaryLayout(snapshot,document,{signal,isCurrent=()=>true,inspect=typeof globalThis.document==='undefined'?null:inspectLayout,validate}={}){
 const active=()=>!signal?.aborted&&isCurrent();
 const unchanged=(status,before=null,after=null)=>({snapshot,document,layoutQuality:{status,before,after,widths:inspect?[...widths]:[]}});
 if(!active())return unchanged('cancelled');
 if(!inspect)return unchanged('unavailable');
 try{
  const before=await inspect(snapshot);
  if(!active())return unchanged('cancelled');
  if(!Array.isArray(before))return unchanged('unavailable');
  if(!before.some(i=>i.fix))return unchanged(before.length?'reviewed':'clean',before.length,before.length);
  const candidate={...snapshot,composition:correctTypography(snapshot.composition,before)};
  const candidateDocument=validate?.(candidate);
  if(!candidateDocument)return unchanged('reviewed',before.length,before.length);
  const after=await inspect(candidate);
  if(!active())return unchanged('cancelled');
  if(!Array.isArray(after)||!improvesLayout(before,after))return unchanged('reviewed',before.length,before.length);
  return {snapshot:candidate,document:candidateDocument,layoutQuality:{status:'corrected',before:before.length,after:after.length,widths:[...widths]}};
 }catch{return unchanged(active()?'unavailable':'cancelled');}
}
