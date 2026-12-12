import {generateAiDesign} from './ai-design-pipeline.js';
import {generateDecorativeSvg} from './ai-svg.js';
import {generateMotionPlan} from './ai-motion.js';
import {generateScene} from './ai-scene.js';
export async function generateEnrichedDesign(brief,{request,signal,svg=true,motion=true,scene=false}={}){
 const design=await generateAiDesign(brief,{request,signal});
 if(design.source!=='ai'||signal?.aborted)return signal?.aborted?{source:'unavailable',stage:'cancelled',composition:null}:design;
 const context={direction:design.direction,architecture:design.architecture};
 const call=stage=>async prompt=>{
  if(signal?.aborted)throw new Error('Cancelled');
  const result=await request(prompt,{stage,signal});
  if(signal?.aborted)throw new Error('Cancelled');
  return result;
 };
 const ids=design.composition.sections.map(s=>s.id);
 const [graphic,animation,spatial]=await Promise.all([
  svg?generateDecorativeSvg(context,{request:call('svg')}):{source:'disabled',svg:null},
  motion?generateMotionPlan(context,ids,{request:call('motion')}):{source:'disabled',effects:[]},
  scene?generateScene(context,{request:call('scene')}):{source:'disabled',scene:null}
 ]);
 if(signal?.aborted)return {source:'unavailable',stage:'cancelled',composition:null};
 return {...design,assets:{graphic,animation,spatial},warnings:Object.entries({graphic,animation,spatial}).filter(([,v])=>v.source==='unavailable').map(([key])=>key+' unavailable')};
}
