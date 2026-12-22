import {validateAiComposition} from './ai-composition.js';
import {desktopGeometry} from './ai-layout-geometry.js';

/** Structural heuristics only; not a screenshot or artistic assessment. */
export function reviewAiComposition(input, brief={}) {
  const checked=validateAiComposition(input);
  if(!checked.valid) return {score:0,issues:checked.errors.map(message=>({severity:'critical',message})),method:'structural'};
  const issues=[],adjustments=[];
  const add=(severity,message,sectionId,code)=>issues.push({severity,message,...(sectionId?{sectionId}:{}),...(code?{code}:{})});
  const sections=checked.composition.sections;
  const elements=sections.flatMap(s=>s.elements);
  const used=new Set(elements.map(e=>e.contentKey));
  for(const key of brief.requiredKeys||[]) if(!used.has(key)) add('critical','Missing required content: '+key);
  if(!elements.some(e=>e.role==='heading')) add('high','No page heading');
  if(brief.content?.cta&&!elements.some(e=>e.role==='action'&&e.contentKey==='cta')) add('high','Primary action missing');
  for(const section of sections){
    const columns=section.style?.mobileColumns??1;
    const bodySize=Math.max(0,...section.elements.filter(e=>['text','list'].includes(e.role))
      .map(e=>Math.max(e.role==='list'?16:0,e.style.mobileFontSize??e.style.fontSize??16)));
    for(const [index,e] of section.elements.entries()){
      const style={};
      const size=e.style.mobileFontSize??e.style.fontSize??(e.role==='heading'?32:16);
      if(e.role==='heading'&&bodySize>0&&size<=bodySize&&bodySize<=56){
        add('medium','Mobile heading loses hierarchy in '+section.id,section.id);
        style.mobileFontSize=bodySize+8;
      }
      // Estimate width at 320px. Reserve at least half the grid for prose
      // and the full line for a large headline.
      const span=e.style.mobileSpan??columns;
      if((['text','list','action'].includes(e.role)&&span*2<columns)||
         (e.role==='heading'&&(style.mobileFontSize??size)>=32&&span<columns)){
        add('medium','Mobile reading width too narrow in '+section.id,section.id);
        style.mobileSpan=e.role==='action'?Math.ceil(columns/2):columns;
      }
      if(['list','action'].includes(e.role)&&size<16)style.mobileFontSize=16;
      if(['text','list'].includes(e.role)&&(e.style.mobileLineHeight??e.style.lineHeight??150)<130){
        add('medium','Tight mobile line spacing in '+section.id,section.id);
        style.mobileLineHeight=150;
      }
      if(Object.keys(style).length)adjustments.push({sectionId:section.id,index,style});
      if(['text','list','action'].includes(e.role)&&size<(e.role==='text'?14:16)) add('medium','Small mobile text in '+section.id,section.id);
      if(e.role==='heading'&&e.span<=3&&(e.style.fontSize??32)>48) add('medium','Large heading in narrow grid area: '+section.id,section.id);
    }
  }
  // Evaluate actual geometry, not section names or artificially different IDs.
  // Similar grids for related inventory remain legitimate; only flag a long
  // sequence of repeated multi-element compositions in the new art system.
  if(brief.graphicsPlan||checked.composition.pageStyle||sections.some(s=>s.style.frameWidth!==undefined)){
    const signature=s=>{
      const rows=[...new Set(s.elements.map(e=>e.row))].sort((a,b)=>a-b);
      return JSON.stringify([s.style.frameWidth??100,s.style.frameAlign??'center',
       [...s.elements].sort((a,b)=>a.row-b.row||a.column-b.column).map(e=>{
        const [start,span,,rowSpan]=desktopGeometry(e,s.style.columns??12,rows[0]);
        return [e.role,start,span,rows.indexOf(e.row),rowSpan];
       })]);
    };
    for(let i=2;i<sections.length;i++){
      const group=sections.slice(i-2,i+1);
      const keys=group.map(s=>new Set(s.elements.map(e=>e.contentKey.split('.')[0])));
      const sameGroup=keys.every(k=>k.size===1&&[...k][0]===[...keys[0]][0]);
      if(!sameGroup&&group.every(s=>s.elements.length>1&&signature(s)===signature(group[0]))){
        add('medium','Three successive sections repeat the same composition',group[2].id,'repeated-composition');
      }
    }
  }
  const weights={critical:25,high:10,medium:3};
  return {score:Math.max(0,100-issues.reduce((sum,i)=>sum+weights[i.severity],0)),issues,...(adjustments.length?{adjustments}:{}),method:'structural'};
}
