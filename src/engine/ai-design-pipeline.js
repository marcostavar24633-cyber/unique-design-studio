import {reviewAiComposition} from './ai-composition-review.js';
import {generateCreativeDirection} from './ai-creative-direction.js';
import {generateUxArchitecture} from './ai-ux-architecture.js';
import {compactUiPrompt,generateAiComposition,planSectionRepair,validateAiComposition} from './ai-composition.js';
import {applyCreativePalette} from './ai-color-director.js';
import {completeDepth} from './ai-spatial-depth.js';
import {assessSpatialIntent} from './ai-spatial-intent.js';
// The approved UX owns the IDs. Restore only an unambiguous one-to-one
// match of complete key sets. Do not silently relabel duplicate or swapped IDs.
function restoreSectionMetadata(page,planned){
 const sections=page?.sections;
 if(!Array.isArray(sections)||sections.length!==planned.length||
    new Set(sections.map(s=>s?.id)).size!==sections.length)return page;
 const ids=new Set(planned.map(s=>s.id));
 const used=new Set(),restored=[];
 let changed=false;
 for(const section of sections){
  if(!section||!Array.isArray(section.elements)||section.elements.length>16)return page;
  if(section.id!=null&&typeof section.id!=='string')return page;
  const keys=new Set(section.elements.map(e=>e?.contentKey));
  const matches=planned.filter(p=>p.contentKeys.length===keys.size&&p.contentKeys.every(k=>keys.has(k)));
  if(matches.length!==1)return page;
  const plan=matches[0];
  if(used.has(plan.id)||(ids.has(section.id)&&plan.id!==section.id))return page;
  used.add(plan.id);
  const purpose=section.purpose??plan.purpose;
  if(plan.id!==section.id||purpose!==section.purpose)changed=true;
  restored.push({...section,id:plan.id,purpose});
 }
 return changed?{...page,sections:restored}:page;
}

function uiFeedback(kind,details){
 const hints={
  'invalid-json':'Return a complete JSON object without prose, fences or comments. Shorten optional styling first.',
  'invalid-layout':'Check section metadata, integer grid bounds, non-overlap, unique mobileOrder and allowed styles.',
  'content-mismatch':'Copy only the planned contentKey identifiers and the allowed role for each one.',
  'architecture-mismatch':'Use exactly the requested section IDs in order with all and only their own keys.',
  'structural-review':'Include a page heading and every required action.',
  'spatial-intent-missing':'Implement the required spatial treatment on a validated focal surface.'
 };
 return [kind,...details,hints[kind]].join(' ');
}

export async function generateAiDesign(brief,{request,signal,uiBudget,allowRescue=true}={}){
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
 const planned=ux.architecture.sections;
 let repair=null,previousTargets=planned.length;
 let feedback='',attempts=0,failureKind='stage-response',failureDetails=[];
 // Two ordinary attempts. Only Maximum may rescue a still-unusable design.
 // A fourth dispatch requires measurable progress on the third (fewer bad sections).
 for(let attempt=0;attempt<4&&!signal?.aborted;attempt++){
  const rescue=attempt>=2;
  const targets=repair?.targetCount??planned.length;
  if(rescue&&(!uiBudget||!allowRescue||uiBudget()<1||
    (attempt===3&&targets>=previousTargets)))break;
  previousTargets=targets;
  attempts=attempt+1;
  const correction=uiBudget&&attempt?uiFeedback(failureKind,failureDetails):feedback;
  const context={...brief,creativeDirection:creative.direction,uxArchitecture:ux.architecture,correction};
  let draft,restored=false;
  const result=await generateAiComposition(context,{
    request:async fullPrompt=>{
     const compact=rescue&&creative.direction.spatialIntent.mode!=='contour';
     const base=repair?.prompt??(compact?compactUiPrompt(context):fullPrompt);
     const guidance=rescue
      ? 'Recover only the requested layout. First match each section and key exactly once. Omit optional decoration except required spatial treatment.\n'
      : '';
     const hint=uiBudget&&attempt&&(repair||compact)?correction+'\n':'';
     const prompt=guidance+hint+base;
     const reply=await call('ui',repair?.maxTokens)(prompt);
     if(repair)return reply===''?'':repair.merge(reply);
     if(!uiBudget)return reply;
     const page=restoreSectionMetadata(reply,planned);
     restored=page!==reply;
     return page;
    },
    inspectCandidate:value=>{draft=value;},
    honorFlat:true,recoverSpatial:true,recoverLayout:true,recoverContract:true
  });
  const retainSections=()=>{
   if(attempt&&!uiBudget)return;
   const next=planSectionRepair(draft,context,{strictKeys:Boolean(uiBudget)});
   if(next&&next.targetCount<targets)repair=next;
  };
  if(result.source!=='ai'){
   feedback=result.fallbackReason;failureKind=result.failureKind;failureDetails=result.failureDetails;
   if(uiBudget&&failureKind==='response-unavailable')break;
   retainSections();
   continue;
  }
  if(restored)result.warnings=[...(result.warnings??[]),'UX section metadata restored'];
  if(rescue)result.warnings=[...(result.warnings??[]),'UI recovered after validation'];
  failureDetails=[];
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
   retainSections();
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
