import {generateAiDesign} from './ai-design-pipeline.js';
import {reviewAiComposition} from './ai-composition-review.js';
export const layoutSignature=c=>JSON.stringify(c.sections.map(s=>[s.style?.columns??12,s.style?.mobileColumns??1,s.elements.map(e=>[e.role,e.column,e.span,e.row,e.mobileOrder,e.style?.rowSpan??1,e.style?.mobileSpan??s.style?.mobileColumns??1]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))]));
// Compare structural tokens, not pixels or aesthetic quality.
export function layoutSimilarity(a,b){
 const tokens=c=>new Set(c.sections.flatMap((s,i)=>s.elements.map(e=>JSON.stringify([i,e.role,e.column,e.span,e.row,e.mobileOrder]))));
 const x=tokens(a),y=tokens(b);
 const union=new Set([...x,...y]);
 return union.size?[...x].filter(k=>y.has(k)).length/union.size:0;
}
export async function rankAiDesigns(brief,{request,signal,count=2}={}){
 const candidates=[],failures=[],seen=new Set();
 const limit=Number.isInteger(count)?Math.max(1,Math.min(10,count)):2;
 let extraAttempt=false;
 for(let i=0;i<Math.min(10,limit+Number(extraAttempt))&&!signal?.aborted;i++){
  const result=await generateAiDesign({...brief,variantInstruction:'Create a distinct original composition, variant '+(i+1)+'. Change section geometry, grid placement and mobile hierarchy rather than only wording or colors. Avoid these previous layout signatures: '+JSON.stringify([...seen])},{request,signal});
  if(result.source!=='ai'){failures.push({variant:i+1,stage:result.stage});continue;}
  const key=layoutSignature(result.composition);
  const duplicate=seen.has(key);
  if(duplicate){failures.push({variant:i+1,stage:'duplicate-layout'});extraAttempt=true;continue;}
  seen.add(key);
  const review=reviewAiComposition(result.composition,brief);
  const similarity=Math.max(0,...candidates.map(c=>layoutSimilarity(c.design.composition,result.composition)));
  candidates.push({variant:i+1,design:result,review,duplicate,similarity});
  if(limit>1&&i===limit-1&&similarity>=0.8)extraAttempt=true;
 }
 const severity=(c,s)=>c.review.issues.filter(i=>i.severity===s).length;
 candidates.sort((a,b)=>severity(a,'critical')-severity(b,'critical')||severity(a,'high')-severity(b,'high')||Number(a.duplicate)-Number(b.duplicate)||b.review.score-a.review.score||a.similarity-b.similarity||a.variant-b.variant);
 return {source:signal?.aborted?'cancelled':candidates.length?'ai':'unavailable',recommended:signal?.aborted?null:candidates.find(c=>!severity(c,'critical'))??null,candidates,failures,method:'structural'};
}
