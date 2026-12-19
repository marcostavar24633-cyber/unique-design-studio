import {reviewAiComposition} from './ai-composition-review.js';
import {generateCreativeDirection} from './ai-creative-direction.js';
import {generateUxArchitecture} from './ai-ux-architecture.js';
import {generateAiComposition,planSectionRepair} from './ai-composition.js';
import {assessSpatialIntent,SPATIAL_INTENT_WARNING} from './ai-spatial-intent.js';
export async function generateAiDesign(brief,{request,signal}={}){
 const stages=[];
 const call=(stage,maxTokens)=>async prompt=>{
  if(signal?.aborted)throw new Error('Cancelled');
  const response=await request(prompt,{stage,signal,...(maxTokens?{maxTokens}:{})});
  if(signal?.aborted)throw new Error('Cancelled');
  return response;
 };
 const fail=(stage,errors,failureKind='stage-response',failureDetails=[])=>({source:'unavailable',stage,errors,stages,composition:null,failureKind,failureDetails});
 if(typeof request!=='function')return fail('creative',['AI provider unavailable']);
 const creative=await generateCreativeDirection(brief,{request:call('creative')});
 if(creative.source!=='ai')return fail('creative',creative.errors);
 stages.push('creative');
 const ux=await generateUxArchitecture(brief,creative.direction,{request:call('ux')});
 if(ux.source!=='ai')return fail('ux',ux.errors);
 stages.push('ux');
 let repair=null;
 let feedback='',safeCandidate=null,attempts=0,failureKind='stage-response',failureDetails=[];
 for(let attempt=0;attempt<2&&!signal?.aborted;attempt++){
  attempts=attempt+1;
  const context={...brief,creativeDirection:creative.direction,uxArchitecture:ux.architecture,correction:feedback};
  let draft;
  const result=await generateAiComposition(context,{
    request:repair?async()=>repair.merge(await call('ui',repair.maxTokens)(repair.prompt)):call('ui'),
    inspectCandidate:value=>{draft=value;},
    recoverSpatial:true,recoverLayout:true,recoverContract:true
  });
  if(!attempt&&result.source!=='ai')repair=planSectionRepair(draft,context);
  if(result.source!=='ai'){feedback=result.fallbackReason;failureKind=result.failureKind;failureDetails=result.failureDetails;continue;}
  failureDetails=[];
  const planned=ux.architecture.sections;
  const actual=result.composition.sections;
  if(actual.length!==planned.length||planned.some((s,i)=>s.id!==actual[i].id||s.contentKeys.some(k=>!actual[i].elements.some(e=>e.contentKey===k)))){
   if(!attempt)repair=planSectionRepair(draft,context);
   feedback='Preserve planned section IDs, order and content coverage.';failureKind='architecture-mismatch';continue;
  }
  const review = reviewAiComposition(result.composition, brief);
  const blocking = review.issues.filter(issue => ['critical','high'].includes(issue.severity));
  if (blocking.length) {
    feedback = blocking.map(issue => issue.message).join('; ');
    failureKind='structural-review';
    continue;
  }
  const spatialIntent=assessSpatialIntent(result.composition,creative.direction.spatialIntent);
  const candidate={...result,review,direction:creative.direction,architecture:ux.architecture,stages,spatialIntent};
  if(spatialIntent&&!spatialIntent.applied){
   // Preserve the valid functional layout if the already-budgeted correction
   // cannot achieve optional styling, rather than invent geometry or fail it.
   if(!safeCandidate||review.score>safeCandidate.review.score)safeCandidate=candidate;
   feedback=spatialIntent.correction;continue;
  }
  stages.push('ui');
  return {...candidate,attempts};
 }
 if(safeCandidate&&!signal?.aborted){
  stages.push('ui');
  return {...safeCandidate,attempts,warnings:[...(safeCandidate.warnings??[]),SPATIAL_INTENT_WARNING]};
 }
 return fail('ui',[signal?.aborted?'Cancelled':feedback],signal?.aborted?'cancelled':failureKind,failureDetails);
}
