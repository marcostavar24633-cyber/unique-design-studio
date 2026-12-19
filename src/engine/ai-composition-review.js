import {validateAiComposition} from './ai-composition.js';

/** Structural heuristics only; not a screenshot or artistic assessment. */
export function reviewAiComposition(input, brief={}) {
  const checked=validateAiComposition(input);
  if(!checked.valid) return {score:0,issues:checked.errors.map(message=>({severity:'critical',message})),method:'structural'};
  const issues=[];
  const add=(severity,message,sectionId)=>issues.push({severity,message,...(sectionId?{sectionId}:{})});
  const sections=checked.composition.sections;
  const elements=sections.flatMap(s=>s.elements);
  const used=new Set(elements.map(e=>e.contentKey));
  for(const key of brief.requiredKeys||[]) if(!used.has(key)) add('critical','Missing required content: '+key);
  if(!elements.some(e=>e.role==='heading')) add('high','No page heading');
  if(brief.content?.cta&&!elements.some(e=>e.role==='action'&&e.contentKey==='cta')) add('high','Primary action missing');
  for(const section of sections){
    for(const e of section.elements){
      if(['text','list','action'].includes(e.role)&&(e.style.mobileFontSize??e.style.fontSize??16)<14) add('medium','Small mobile text in '+section.id,section.id);
      if(e.role==='heading'&&e.span<=3&&(e.style.fontSize??32)>48) add('medium','Large heading in narrow grid area: '+section.id,section.id);
    }
  }
  const weights={critical:25,high:10,medium:3};
  return {score:Math.max(0,100-issues.reduce((sum,i)=>sum+weights[i.severity],0)),issues,method:'structural'};
}
