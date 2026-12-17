import {generateAiComposition} from './ai-composition.js';
import {reviewAiComposition} from './ai-composition-review.js';
import {assessSpatialIntent,summarizeSpatialUi,SPATIAL_INTENT_WARNING} from './ai-spatial-intent.js';
export async function refineAiDesign(design,brief,{request,signal,target=90,maxAttempts=2}={}){
 let best=design.composition,review=reviewAiComposition(best,brief);
 const history=[];
 const threshold=Number.isFinite(target)?Math.max(0,Math.min(100,target)):90;
 const limit=Number.isInteger(maxAttempts)?Math.max(0,Math.min(2,maxAttempts)):2;
 const critical=r=>r.issues.filter(i=>i.severity==='critical').length;
 const high=r=>r.issues.filter(i=>i.severity==='high').length;
 const passed=r=>r.score>=threshold&&!critical(r)&&!high(r);
 for(let i=0;i<limit&&!passed(review)&&!signal?.aborted&&typeof request==='function';i++){
  const candidate=await generateAiComposition({...brief,creativeDirection:design.direction,uxArchitecture:design.architecture,previousComposition:best,correction:review.issues.map(x=>x.message)},{request:async prompt=>request(prompt,{stage:'refine',signal})});
  if(signal?.aborted)break;
  if(candidate.source!=='ai'){history.push({accepted:false,reason:'invalid candidate'});continue;}
  const planned=design.architecture?.sections;
  if(planned&&(planned.length!==candidate.composition.sections.length||planned.some((s,j)=>s.id!==candidate.composition.sections[j].id||s.contentKeys.some(k=>!candidate.composition.sections[j].elements.some(e=>e.contentKey===k))))){history.push({accepted:false,reason:'architecture drift'});continue;}
  const next=reviewAiComposition(candidate.composition,brief);
  const oldIntent=assessSpatialIntent(best,design.direction?.spatialIntent);
  const newIntent=assessSpatialIntent(candidate.composition,design.direction?.spatialIntent);
  if(oldIntent?.applied&&!newIntent?.applied){history.push({accepted:false,reason:'spatial intent regression'});continue;}
  const accepted=critical(next)<=critical(review)&&high(next)<=high(review)&&next.score>review.score;
  history.push({accepted,score:next.score});
  if(accepted){best=candidate.composition;review=next;}
 }
 const spatialIntent=assessSpatialIntent(best,design.direction?.spatialIntent);
 const warnings=(design.warnings??[]).filter(w=>w!==SPATIAL_INTENT_WARNING);
 if(spatialIntent&&!spatialIntent.applied)warnings.push(SPATIAL_INTENT_WARNING);
 return {...design,composition:best,review,spatialIntent,spatialUi:summarizeSpatialUi(best),warnings,refinement:{history,target:threshold,status:signal?.aborted?'cancelled':passed(review)?'passed':'target-not-met'}};
}
