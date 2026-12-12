import {generateAiComposition} from '../src/engine/ai-composition.js';
import {renderAiComposition} from '../src/engine/ai-composition-render.js';
import {reviewAiComposition} from '../src/engine/ai-composition-review.js';
import {reviewAiPreview} from './review-ai-preview.mjs';
export async function refineVisualPreview(design,brief,content,{request,visionRequest,capture,signal}={}){
 let composition=design.composition;
 const inspect=async c=>reviewAiPreview(renderAiComposition(c,content),brief,{request:visionRequest,capture,signal});
 let visual=await inspect(composition);
 const history=[];
 for(let i=0;i<2&&visual.source==='ai'&&!visual.passed&&!signal?.aborted&&typeof request==='function';i++){
  const candidate=await generateAiComposition({...brief,creativeDirection:design.direction,uxArchitecture:design.architecture,previousComposition:composition,correction:visual.issues.map(x=>x.message)},{request});
  if(candidate.source!=='ai'||signal?.aborted)break;
  const planned=design.architecture?.sections;
  const actual=candidate.composition.sections;
  if(planned&&(planned.length!==actual.length||planned.some((s,j)=>s.id!==actual[j].id||s.contentKeys.some(k=>!actual[j].elements.some(e=>e.contentKey===k))))){history.push({accepted:false,reason:'architecture drift'});continue;}
  const structural=reviewAiComposition(candidate.composition,brief);
  if(structural.issues.some(x=>['critical','high'].includes(x.severity))){history.push({accepted:false,reason:'structural gate'});continue;}
  const next=await inspect(candidate.composition);
  const severe=(v,s)=>v.issues.filter(x=>x.severity===s).length;
  const accepted=next.source==='ai'&&!signal?.aborted&&next.score>visual.score&&severe(next,'critical')<=severe(visual,'critical')&&severe(next,'high')<=severe(visual,'high');
  history.push({accepted,score:next.score});
  if(accepted){composition=candidate.composition;visual=next;}
 }
 return {...design,composition,visual,history,publicationApproved:false};
}
