import {inspectLayout} from './ai-layout-review.js';

const issueKey=i=>JSON.stringify([i.width,i.code,i.sectionId,i.elementIndex,i.code==='photo'?i.message:'']);

export async function reviewComponentVariants(draft, variants, {inspect=inspectLayout,signal}={}){
  const accepted=[];
  if(signal?.aborted || !Array.isArray(variants) || !variants.length)return accepted;
  const baseline=await inspect(draft);
  const known=new Set(baseline.map(issueKey));
  for(const composition of variants.slice(0,10)){
    if(signal?.aborted)return [];
    const issues=await inspect({...draft,composition});
    if(signal?.aborted)return [];
    if(issues.every(issue=>known.has(issueKey(issue))))accepted.push(composition);
  }
  return accepted;
}
