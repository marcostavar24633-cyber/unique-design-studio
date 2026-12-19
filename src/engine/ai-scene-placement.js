import {validateAiComposition} from './ai-composition.js';

// A spatial asset is opt-in. Prefer sections whose existing content can be
// illustrated, not navigation, payment, legal text or conversion-only controls.
const utility=/^(?:contacts?|checkout|payments?|legal|privacy|terms|footer|navigation|faq|subscribe|newsletter|cta|booking|form)$/u;
const utilityRu=/^(контакт|оплат|политик|юридическ|подписк|навигац|подвал|вопрос)/u;
const visual=/^(product|feature|process|work|portfolio|gallery|visual|showcase|mechanism|material|structure|detail|конструкц|продукт|товар|детал|материал|процесс|работ|портфолио|галере|визуал|устройств|механизм)/u;
const informative=new Set(['heading','text','list','metric']);
const words=value=>String(value??'').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const hasWord=(value,pattern)=>words(value).some(word=>pattern.test(word));

function freeSlot(section){
 const columns=section.style?.columns??12;
 const end=e=>e.row+(e.style?.rowSpan??1)-1;
 const maxRow=Math.max(...section.elements.map(end));
 const mobileOrder=Math.max(...section.elements.map(e=>e.mobileOrder))+1;
 const slots=[];
 for(let row=1;row<=maxRow;row++){
  const elements=section.elements.filter(e=>e.row<=row&&end(e)>=row);
  // A new visual beside a photograph or a row of actions competes for focus.
  if(!elements.some(e=>informative.has(e.role))||elements.some(e=>e.role==='image'))continue;
  const occupied=new Set(elements.flatMap(e=>Array.from({length:e.span},(_,i)=>e.column+i)));
  for(let col=1;col<=columns;){
   if(occupied.has(col)){col++;continue;}
   const start=col;
   while(col<=columns&&!occupied.has(col))col++;
   const space=col-start;
   if(space>=Math.ceil(columns/2)){
    const span=Math.min(space,Math.ceil(columns*2/3));
    slots.push({row,column:col-span,span,mobileOrder});
   }
  }
 }
 slots.sort((a,b)=>b.span-a.span||a.row-b.row||b.column-a.column);
 return slots[0]??{row:maxRow+1,column:1,span:columns,mobileOrder};
}
function candidates(composition){
 const checked=validateAiComposition(composition);
 if(!checked.valid)return null;
 return checked.composition.sections.flatMap((section,index)=>{
  if([section.id,section.purpose].some(value=>hasWord(value,utility)||hasWord(value,utilityRu))||!section.elements.some(e=>informative.has(e.role)))return [];
  const roles=section.elements.map(e=>e.role);
  const slot=freeSlot(section);
  const score=(hasWord(section.id,visual)||hasWord(section.purpose,visual)?8:0)+
   (roles.some(r=>r==='text'||r==='list'||r==='metric')?3:0)+
   (slot.span<(section.style?.columns??12)?2:0)+(roles.includes('image')?1:0)-
   (roles.includes('action')?2:0);
  return [{sectionId:section.id,purpose:section.purpose,roles:[...new Set(roles)],
   contentKeys:[...new Set(section.elements.map(e=>e.contentKey))],slot,score,index}];
 });
}

// Only allowlisted section metadata goes into the existing scene request.
export function scenePlacementCandidates(composition){
 return (candidates(composition)??[]).map(({sectionId,purpose,roles,contentKeys})=>({sectionId,purpose,roles,contentKeys}));
}
export function planScenePlacement(composition,preferredSectionId){
 const available=candidates(composition);
 if(available===null)return {status:'unstructured'};
 if(!available.length)return {status:'no-fit'};
 const selected=available.find(s=>s.sectionId===preferredSectionId)??
  available.sort((a,b)=>b.score-a.score||a.index-b.index)[0];
 return {status:'section',sectionId:selected.sectionId,...selected.slot};
}
