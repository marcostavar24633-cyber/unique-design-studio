import {generateProceduralScene} from './procedural-scene.js';
import {compileSceneAssembly} from './scene-assembly.js';
import {generateVectorArt} from './procedural-vector.js';
import {rankAiDesigns} from './ai-design-ranking.js';
import {refineAiDesign} from './ai-design-refinement.js';
import {generateAiDesign} from './ai-design-pipeline.js';
import {generateDecorativeSvg} from './ai-svg.js';
import {generateMotionPlan} from './ai-motion.js';
import {generateScene} from './ai-scene.js';
import {scenePlacementCandidates} from './ai-scene-placement.js';
export async function generateEnrichedDesign(brief,{request,signal,svg=true,motion=true,scene='procedural',variants=1,refine=false,selectVisual,uiBudget}={}){
 // These are runtime capabilities, not provider-authored fields or template names.
 const graphicsPlan={
  svg:svg==='procedural'?'procedural':svg?'ai':'disabled',
  scene:scene==='assembly'?'assembly':scene==='procedural'?'procedural':scene?'ai':'disabled',
  pageMotion:motion?'enabled':'disabled',
  scenePlayback:scene?'automatic-orbit':'disabled'
 };
 brief={...brief,graphicsPlan};
 let design;
 let ranking,variant,alternatives,selectionMethod;
 if(variants>1){
  const ranked=await rankAiDesigns(brief,{request,signal,count:variants,uiBudget});
  if(!ranked.recommended){
   if(signal?.aborted)return {source:'unavailable',stage:'cancelled',composition:null};
   // Report the most advanced failed stage, rather than hiding all failures as ranking.
   const stages=['creative','ux','ui'];
   const failure=ranked.failures.filter(f=>stages.includes(f.stage))
    .sort((a,b)=>stages.indexOf(b.stage)-stages.indexOf(a.stage)||b.variant-a.variant)[0];
   return {source:'unavailable',stage:failure?.stage??'ranking',composition:null,
    failureKind:failure?.failureKind,failureDetails:failure?.failureDetails};
  }
  let selected=ranked.recommended;
  selectionMethod='structural';
  const eligible=ranked.candidates.filter(c=>!c.review.issues.some(i=>['critical','high'].includes(i.severity)));
  if(typeof selectVisual==='function'&&eligible.length>=2&&!signal?.aborted){
   try{
    const choice=await selectVisual(eligible.map(c=>structuredClone(c)),{signal});
    const match=eligible.find(c=>c.variant===choice);
    if(match&&!signal?.aborted){selected=match;selectionMethod='visual';}
   }catch{/* Preserve the structural recommendation when visual selection fails. */}
  }
  if(signal?.aborted)return {source:'unavailable',stage:'cancelled',composition:null};
  design=selected.design;
  variant=selected.variant;
  // Assets belong only to the selected architecture. Keep alternatives unadorned.
  alternatives=ranked.candidates.filter(c=>c!==selected&&!c.duplicate).slice(0,9)
   .map(c=>({variant:c.variant,composition:c.design.composition,direction:c.design.direction}));
  ranking=ranked.candidates.map(c=>({variant:c.variant,score:c.review.score,duplicate:c.duplicate,similarity:c.similarity}));
 }else design=await generateAiDesign(brief,{request,signal,uiBudget});
 if(design.source==='ai'&&refine===true)design=await refineAiDesign(design,brief,{request,signal});
 if(design.source!=='ai'||signal?.aborted)return signal?.aborted?{source:'unavailable',stage:'cancelled',composition:null}:design;
 const context={direction:design.direction,architecture:design.architecture,graphicsPlan,visualConsistency:{palette:design.composition.pageStyle?{background:design.composition.pageStyle.background,foreground:design.composition.pageStyle.foreground}:design.composition.palette??design.composition.theme??null,lighting:design.composition.lighting??null,guidance:'Coordinate vector colors, 3D materials and lighting with the validated composition; preserve text contrast and original subject-specific geometry. Share a silhouette/edge rhythm, light direction and material palette; SVG complements rather than duplicates the rotating focal scene. Keep text and actions independent of decorative motion.'}};
 const call=stage=>async prompt=>{
  if(signal?.aborted)throw new Error('Cancelled');
  const result=await request(prompt,{stage,signal});
  if(signal?.aborted)throw new Error('Cancelled');
  return result;
 };
 const ids=design.composition.sections.map(s=>s.id);
 const targets=design.composition.sections.map(s=>({id:s.id,elements:s.elements.map((e,index)=>({index,role:e.role,mobileOrder:e.mobileOrder}))}));
 const subject=design.composition.sections.flatMap(s=>s.elements.filter(e=>e.role==='heading')
  .map(e=>brief.content?.[e.contentKey])).filter(t=>typeof t==='string').slice(0,4).map(t=>t.slice(0,120));
 const identity={...(typeof brief.brand==='string'?{brand:brief.brand.slice(0,200)}:{}),...(typeof brief.niche==='string'?{niche:brief.niche.slice(0,200)}:{})};
 const sceneBrief=typeof brief.sceneBrief==='string'?brief.sceneBrief.trim().slice(0,1000):'';
 const localScene=()=>generateProceduralScene(sceneBrief||String(brief.content?.title||design.direction.concept).slice(0,1000),
  {niche:brief.niche,brand:brief.brand,variant:variant??0});
 const candidates=scene?scenePlacementCandidates(design.composition):[];
 const [requestedGraphic,animation,requestedSpatial]=await Promise.all([
  svg==='procedural'?generateVectorArt(JSON.stringify(brief)??''):svg?generateDecorativeSvg({...context,...identity,subject},{request:call('svg')}):{source:'disabled',svg:null},
  motion?generateMotionPlan({...context,...identity,subject,targets},ids,{request:call('motion')}):{source:'disabled',effects:[]},
  // Default to local brief-derived geometry without extra provider calls; explicit modes remain supported.
  scene==='assembly'?compileSceneAssembly(brief.sceneAssembly??{}):
  scene==='procedural'?localScene():
  scene?(candidates.length?generateScene({...context,...identity,subject,...(sceneBrief?{sceneBrief}:{})},{request:call('scene'),sectionCandidates:candidates,playback:'automatic-orbit'}):{source:'unavailable',scene:null,valid:false,reason:'no-suitable-section'}):{source:'disabled',scene:null}
 ]);
 if(signal?.aborted)return {source:'unavailable',stage:'cancelled',composition:null};
 const graphic=svg===true&&(!requestedGraphic.scene||requestedGraphic.source==='unavailable')
  ?generateVectorArt(JSON.stringify({subject,direction:design.direction}).slice(0,2000))
  :requestedGraphic;
 const spatial=scene===true&&(!requestedSpatial.scene||requestedSpatial.valid===false)
  ?localScene()
  :requestedSpatial;
 return {...design,ranking,variant,alternatives,selectionMethod,assets:{graphic,animation,spatial},warnings:[...(design.warnings??[]),...Object.entries({graphic,animation,spatial}).filter(([,v])=>v.source==='unavailable'||v.valid===false).map(([key])=>key+' unavailable')]};
}
