import {validateAiComposition} from './ai-composition.js';
import {summarizeSpatialUi,validateSpatialIntent} from './ai-spatial-intent.js';
import {resolveSurfaceDepth,SURFACE_DEPTH_MODES} from './site-depth.js';

// Complete missing depth on the validated model layout; keep deliberate model/author styles.
export function completeDepth(design,requested=true,{expand=true}={}){
 const mode=resolveSurfaceDepth(requested);
 if(mode==='off'||validateSpatialIntent(design.direction?.spatialIntent)?.mode==='flat')return design;
 const checked=validateAiComposition(design.composition);
 if(!checked.valid)return design;
 const amount=!expand&&mode==='spatial'?7:SURFACE_DEPTH_MODES[mode].ai;
  // New art-directed pages use the model's own depth hierarchy. Do not turn
  // every reading surface into the same raised card. If relief was entirely
  // omitted, add one focal effect without fabricating a contour or a grid.
  if(checked.composition.pageStyle){
    const counts=summarizeSpatialUi(checked.composition);
    if(counts.surfaces+counts.extrusions>0)return design;
    const focal=checked.composition.sections.flatMap(s=>s.elements).find(e=>e.contentKey==='title'&&e.role==='heading')??checked.composition.sections.flatMap(s=>s.elements).find(e=>['heading','metric','action','image'].includes(e.role));
    if(!focal)return design;
    const lightAngle=checked.composition.lighting?.angle??255;
    const height=Math.max(1,Math.min(12,Math.round(amount*.65)));
    focal.style.spatial=['heading','metric'].includes(focal.role)?{type:'extrusion',depth:height,lightAngle,gloss:44}:{type:'surface',depth:height,lightAngle,gloss:32,radius:12};
    const valid=validateAiComposition(checked.composition);
    return valid.valid?{...design,composition:valid.composition,spatialUi:summarizeSpatialUi(valid.composition)}:design;
  }
 let count=0;
 for(const section of checked.composition.sections){
  const lightAngle=section.style.spatial?.lightAngle??checked.composition.lighting?.angle??255;
  const sectionDepth=section.style.spatial?.depth??amount;
  if((mode==='cinematic'||(expand&&mode==='spatial'))&&!section.style.spatial&&!section.style.edge&&!section.style.transition){
   section.style.spatial={type:'surface',depth:Math.max(3,Math.round(amount*.65)),radius:Math.min(32,section.style.radius??12),lightAngle,gloss:32};
   count++;
  }
  for(const element of section.elements){
   const {style,role,span}=element;
   if(style.spatial)continue;
   if(role==='heading'||role==='metric'){
    style.spatial={type:'extrusion',depth:Math.max(1,Math.round(sectionDepth*.65)),lightAngle,gloss:50};
    count++;continue;
   }
   // Secondary reading surfaces stay shallow; no extrusion on body copy.
   if(expand&&mode!=='soft'&&['text','list'].includes(role)){
    style.spatial={type:'surface',depth:Math.min(4,Math.max(1,Math.round(sectionDepth*.35))),lightAngle,gloss:18,radius:Math.min(16,section.style.radius??8)};
    count++;continue;
   }
   if(!['action','image'].includes(role))continue;
   const action=role==='action';
   const depth=Math.max(1,Math.min(12,action?Math.ceil(sectionDepth*.75):sectionDepth));
   style.spatial={
    type:'surface',depth,lightAngle,gloss:action?65:38,
    radius:action?Math.min(32,16+span*2):Math.min(32,(style.imageRadius??section.style.radius??12)+depth),
    ...(action?{tiltX:Math.min(8,depth),tiltY:-Math.min(4,depth)}:{})
   };
   count++;
  }
 }
 if(!count)return design;
 const validated=validateAiComposition(checked.composition);
 if(!validated.valid)return design;
 return {...design,composition:validated.composition,spatialUi:summarizeSpatialUi(validated.composition)};
}
