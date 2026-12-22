import {reviewAiComposition} from './ai-composition-review.js';
import {generateCreativeDirection} from './ai-creative-direction.js';
import {generateUxArchitecture} from './ai-ux-architecture.js';
import {generateAiComposition,planSectionRepair,validateAiComposition} from './ai-composition.js';
import {applyCreativePalette} from './ai-color-director.js';
import {completeDepth} from './ai-spatial-depth.js';
import {assessSpatialIntent} from './ai-spatial-intent.js';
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
 if(creative.source!=='ai')return fail('creative',creative.errors,creative.failureKind,creative.failureDetails??[]);
 if(!creative.direction.spatialIntent||creative.direction.spatialIntent.mode==='flat')creative.direction.spatialIntent={mode:'relief',rationale:'Required dimensional focal treatment adapted to the brief.'};
 stages.push('creative');
 let ux=await generateUxArchitecture(brief,creative.direction,{request:call('ux'),recover:true});
 if(ux.source!=='ai'&&['stage-response','invalid-json'].includes(ux.failureKind)&&!signal?.aborted){
  // Keep the accepted concept. One bounded repair only for model contract errors;
  // the Worker must reserve a remaining UI call before dispatching this retry.
  ux=await generateUxArchitecture(brief,creative.direction,{request:call('ux'),recover:true,feedback:ux.failureDetails.length?ux.failureDetails:['invalid-json']});
  if(ux.source==='ai')ux.warnings=[...(ux.warnings??[]),'UX contract corrected'];
 }
 if(ux.source!=='ai')return fail('ux',ux.errors,signal?.aborted?'cancelled':ux.failureKind,ux.failureDetails);
 stages.push('ux');
 let repair=null;
 let feedback='',attempts=0,failureKind='stage-response',failureDetails=[];
 for(let attempt=0;attempt<2&&!signal?.aborted;attempt++){
  attempts=attempt+1;
  const context={...brief,creativeDirection:creative.direction,uxArchitecture:ux.architecture,correction:feedback};
  let draft;
  const result=await generateAiComposition(context,{
    request:repair?async()=>repair.merge(await call('ui',repair.maxTokens)(repair.prompt)):call('ui'),
    inspectCandidate:value=>{draft=value;},
    honorFlat:true,recoverSpatial:true,recoverLayout:true,recoverContract:true
  });
  if(!attempt&&result.source!=='ai')repair=planSectionRepair(draft,context);
  if(result.source!=='ai'){feedback=result.fallbackReason;failureKind=result.failureKind;failureDetails=result.failureDetails;continue;}
  failureDetails=[];
  const planned=ux.architecture.sections;
  let actual=result.composition.sections;
  // A permutation is losslessly recoverable only for a complete set of unique IDs.
  if(actual.length===planned.length&&planned.some((s,i)=>s.id!==actual[i].id)){
   const byId=new Map(actual.map(section=>[section.id,section]));
   if(byId.size===planned.length&&planned.every(s=>byId.has(s.id))){
    const ordered=validateAiComposition({...result.composition,sections:planned.map(s=>byId.get(s.id))});
    if(ordered.valid){
     result.composition=ordered.composition;
     actual=ordered.composition.sections;
     result.warnings=[...(result.warnings??[]),'section order restored'];
    }
   }
  }
  if(repair&&!repair.accepts(actual)){
   feedback='Replacement used content outside its planned section.';
   failureKind='architecture-mismatch';
   continue;
  }
  if(actual.length!==planned.length||planned.some((s,i)=>s.id!==actual[i].id||s.contentKeys.some(k=>!actual[i].elements.some(e=>e.contentKey===k)))){
   if(!attempt)repair=planSectionRepair(draft,context);
   feedback='Preserve planned section IDs, order and content coverage.';failureKind='architecture-mismatch';continue;
  }
  const colored=applyCreativePalette(result.composition,creative.direction);
  if(colored!==result.composition&&JSON.stringify(colored)!==JSON.stringify(result.composition)){
   const checked=validateAiComposition(colored);
   if(checked.valid){
    result.composition=checked.composition;
    result.warnings=[...(result.warnings??[]),'creative palette applied'];
   }
  }
  const review = reviewAiComposition(result.composition, brief);
  const blocking = review.issues.filter(issue => ['critical','high'].includes(issue.severity));
  if (blocking.length) {
    feedback = blocking.map(issue => issue.message).join('; ');
    failureKind='structural-review';
    continue;
  }
  if(creative.direction.spatialIntent.mode==='relief'&&!assessSpatialIntent(result.composition,creative.direction.spatialIntent)?.applied){
   // The structural repair path keeps unrelated sections unchanged. The client
   // completes the wider design after receiving the validated result.
   Object.assign(result,completeDepth({...result,direction:creative.direction},true,{expand:false}));
  }
  const spatialIntent=assessSpatialIntent(result.composition,creative.direction.spatialIntent);
  const candidate={...result,warnings:[...(ux.warnings??[]),...(result.warnings??[])],review,direction:creative.direction,architecture:ux.architecture,stages,spatialIntent};
  if(spatialIntent&&!spatialIntent.applied){
   failureKind='spatial-intent-missing';
   feedback=spatialIntent.correction;continue;
  }
  stages.push('ui');
  return {...candidate,attempts};
 }
 return fail('ui',[signal?.aborted?'Cancelled':feedback],signal?.aborted?'cancelled':failureKind,failureDetails);
}
