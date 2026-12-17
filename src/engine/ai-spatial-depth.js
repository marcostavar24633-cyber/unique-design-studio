import {validateAiComposition} from './ai-composition.js';
import {summarizeSpatialUi} from './ai-spatial-intent.js';

// The model owns layout and content. Derive only missing surface geometry from
// the validated section's spacing, column span and existing lighting.
export function completeDepth(design,requested=true){
 if(!requested)return design;
 const checked=validateAiComposition(design.composition);
 if(!checked.valid)return design;
 let count=0;
 for(const section of checked.composition.sections){
  const gap=section.style.gap??16;
  const lightAngle=section.style.spatial?.lightAngle??255;
  for(const element of section.elements){
   const {style,role,span}=element;
   if(style.spatial||!['action','image'].includes(role))continue;
   const action=role==='action';
   const depth=Math.max(1,Math.min(action?6:9,Math.floor(gap/2),span+2));
   style.spatial={
    type:'surface',depth,lightAngle,gloss:action?65:38,
    radius:action?Math.min(32,16+span*2):Math.min(32,(style.imageRadius??section.style.radius??12)+depth),
    ...(action?{tiltX:4,tiltY:-2}:{})
   };
   count++;
  }
 }
 if(!count)return design;
 const validated=validateAiComposition(checked.composition);
 if(!validated.valid)return design;
 return {...design,composition:validated.composition,spatialUi:summarizeSpatialUi(validated.composition)};
}
