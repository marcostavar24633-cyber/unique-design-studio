import {reviewAiComposition} from './ai-composition-review.js';
import {generateCreativeDirection} from './ai-creative-direction.js';
import {generateUxArchitecture} from './ai-ux-architecture.js';
import {generateAiComposition} from './ai-composition.js';
export async function generateAiDesign(brief,{request,signal}={}){
 const stages=[];
 const call=stage=>async prompt=>{
  if(signal?.aborted)throw new Error('Cancelled');
  const response=await request(prompt,{stage,signal});
  if(signal?.aborted)throw new Error('Cancelled');
  return response;
 };
 const fail=(stage,errors)=>({source:'unavailable',stage,errors,stages,composition:null});
 if(typeof request!=='function')return fail('creative',['AI provider unavailable']);
 const creative=await generateCreativeDirection(brief,{request:call('creative')});
 if(creative.source!=='ai')return fail('creative',creative.errors);
 stages.push('creative');
 const ux=await generateUxArchitecture(brief,creative.direction,{request:call('ux')});
 if(ux.source!=='ai')return fail('ux',ux.errors);
 stages.push('ux');
 let feedback='';
 for(let attempt=0;attempt<2&&!signal?.aborted;attempt++){
  const result=await generateAiComposition({...brief,creativeDirection:creative.direction,uxArchitecture:ux.architecture,correction:feedback},{request:call('ui')});
  if(result.source!=='ai'){feedback=result.fallbackReason;continue;}
  const planned=ux.architecture.sections;
  const actual=result.composition.sections;
  if(actual.length!==planned.length||planned.some((s,i)=>s.id!==actual[i].id||s.contentKeys.some(k=>!actual[i].elements.some(e=>e.contentKey===k)))){
   feedback='Preserve planned section IDs, order and content coverage.';continue;
  }
  const review = reviewAiComposition(result.composition, brief);
  const blocking = review.issues.filter(issue => ['critical','high'].includes(issue.severity));
  if (blocking.length) {
    feedback = blocking.map(issue => issue.message).join('; ');
    continue;
  }
  stages.push('ui');
  return {...result,review,direction:creative.direction,architecture:ux.architecture,stages,attempts:attempt+1};
 }
 return fail('ui',[signal?.aborted?'Cancelled':feedback]);
}
