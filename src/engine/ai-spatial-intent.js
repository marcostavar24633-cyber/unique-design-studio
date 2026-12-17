// Art direction chooses whether spatial UI serves the brief. Neither this
// contract nor its assessment invents shapes, content or a site template.
export const SPATIAL_UI_CAPABILITY=1;
const modes=new Set(['flat','relief','contour']);
export function validateSpatialIntent(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||
  !modes.has(input.mode)||typeof input.rationale!=='string'||
  !input.rationale.trim()||input.rationale.length>300)return null;
 return {mode:input.mode,rationale:input.rationale.trim()};
}

// Only call with a composition already checked by validateAiComposition.
export function summarizeSpatialUi(composition){
 const result={surfaces:0,extrusions:0,contours:0};
 for(const section of composition.sections){
  for(const style of [section.style,...section.elements.map(e=>e.style)]){
   const spatial=style?.spatial;
   if(spatial?.type==='surface'){result.surfaces++;if(spatial.contour)result.contours++;}
   if(spatial?.type==='extrusion')result.extrusions++;
  }
 }
 return result;
}

export function assessSpatialIntent(composition,intent){
 const plan=validateSpatialIntent(intent);
 if(!plan)return null;
 const counts=summarizeSpatialUi(composition);
 const effects=counts.surfaces+counts.extrusions;
 const applied=plan.mode==='flat'?effects===0:plan.mode==='relief'?effects>0:counts.contours>0;
 const correction=applied?'':plan.mode==='flat'?
  'The creative spatial intent is flat: omit spatial UI styles from sections and elements.':
  plan.mode==='relief'?
   'The creative spatial intent is relief: apply an appropriate validated spatial surface or heading extrusion to at least one focal element.':
   'The creative spatial intent is contour: provide an original valid convex contour on at least one appropriate surface; keep other content readable.';
 return {mode:plan.mode,applied,correction};
}

export const SPATIAL_INTENT_WARNING='spatial UI intent not applied';
export const SPATIAL_DECORATION_WARNING='invalid spatial decoration omitted';
