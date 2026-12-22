import {scenePlayerMarkup} from './scene-player.js';
import {renderSceneFallback} from './ai-scene-preview.js';
import {renderDecorativeSvg} from './ai-svg.js';
import {validateMotionPlan} from './ai-motion.js';
import {planScenePlacement} from './ai-scene-placement.js';

// The composition renderer emits flat sections with escaped content and exact IDs.
// Insert only inside that known section opening; never substitute provider HTML.
function insertSceneSection(html,placement,markup){
 const id=' id="ai-'+placement.sectionId+'"';
 const at=html.indexOf(id);
 if(at<0||html.indexOf(id,at+id.length)!==-1)return null;
 const start=html.lastIndexOf('<section ',at),openEnd=html.indexOf('>',at);
 if(start<0||openEnd<0||html.indexOf('>',start)!==openEnd||!html.slice(start,openEnd).includes('class="ai-section"'))return null;
 const end=html.indexOf('</section>',openEnd);
 if(end<0||html.slice(openEnd+1,end).includes('<section '))return null;
 const style='--scene-col:'+placement.column+';--scene-span:'+placement.span+';--scene-row:'+placement.row+';--scene-mobile:'+placement.mobileOrder;
 const wrapped='<div class="ai-spatial" data-ai-spatial-section="'+placement.sectionId+'" style="'+style+'">'+markup+'</div>';
 return html.slice(0,end)+wrapped+html.slice(end);
}
export function renderEnrichment(rendered,composition,assets={},{interactive=false}={}){
 let html=rendered.html,css=rendered.css;
 const warnings=[];
 if(['ai','procedural'].includes(assets.graphic?.source)){
  try{
   const svg=renderDecorativeSvg(assets.graphic.scene);
   const decoration='<div class="ai-decoration" aria-hidden="true">'+svg+'</div>';
   const placement=planScenePlacement(composition);
   const hasSpatial=['ai','procedural','project','assembly'].includes(assets.spatial?.source);
   const placed=!hasSpatial&&placement.status==='section'?insertSceneSection(html,placement,decoration):null;
   html=placed??html.replace('</main>',()=>decoration+'</main>');
   if(placed)css+='.ai-spatial{min-width:0;width:100%;grid-column:var(--scene-col)/span var(--scene-span);grid-row:var(--scene-row)}@media(max-width:700px){.ai-spatial{grid-column:1/-1;grid-row:auto;order:var(--scene-mobile)}}';
   css+='.ai-decoration{max-width:480px;margin:24px auto;pointer-events:none}.ai-decoration svg{display:block;width:100%;height:auto}';
  }catch{warnings.push('Invalid decorative scene');}
 }
 if(assets.animation?.source==='ai'){
  const ids=composition.sections.map(s=>s.id);
  const plan=validateMotionPlan(assets.animation,ids);
  if(!plan.valid)warnings.push('Invalid motion plan');
  else css+='@media(prefers-reduced-motion:no-preference){'+plan.effects.map((e,i)=>{
   const name='ai-motion-'+i;
   const index=e.elementIndex;
   if(index!==undefined&&!composition.sections.find(s=>s.id===e.sectionId)?.elements?.[index])return '';
   const target=index===undefined?'':' > .ai-element:nth-child('+(index+1)+')';
   const selector='#ai-'+e.sectionId+target+(e.trigger==='hover'?':hover':'');
   if(!/^[a-z0-9-]{1,40}$/.test(e.sectionId))return '';
   return '@keyframes '+name+'{from{opacity:'+e.opacity+';transform:translateY('+e.translateY+'px) scale('+e.scale+')}to{opacity:1;transform:none}}'+selector+'{animation:'+name+' '+e.duration+'ms ease-out '+e.delay+'ms}'+'@media(max-width:700px){@keyframes '+name+'{from{opacity:'+Math.max(.7,e.opacity)+';transform:translateY('+Math.max(-12,Math.min(12,e.translateY))+'px)}to{opacity:1;transform:none}}'+selector+'{animation-duration:'+Math.min(450,e.duration)+'ms;animation-delay:'+Math.min(100,e.delay)+'ms}}'+(e.trigger==='hover'?'@media(hover:none){'+selector+'{animation:none}}':'');
  }).join('')+'}';
 }
 if(['ai','procedural','project','assembly'].includes(assets.spatial?.source)){
  try{
   const placement=planScenePlacement(composition,assets.spatial.placement?.sectionId);
   if(placement.status==='no-fit'){
    if(assets.spatial.source==='procedural'){
     const markup=interactive?scenePlayerMarkup(assets.spatial.scene,{autoplay:true}):'<div class="ai-scene-fallback" aria-hidden="true">'+renderSceneFallback(assets.spatial.scene,{thumbnail:true})+'</div>';
     if(!html.includes('</main>'))throw new Error('Spatial appendix target missing');
     html=html.replace('</main>',()=>'<section class="ai-spatial-appendix" aria-label="3D">'+markup+'</section></main>');
     css+='.ai-spatial-appendix{width:100%;max-width:640px;margin:24px auto;min-width:0}.ai-spatial-appendix svg,.ai-spatial-appendix [data-uds-player]{display:block;width:100%;max-width:100%;height:auto}';
    }else warnings.push('No suitable section for spatial scene');
   }else{
    const markup=interactive?scenePlayerMarkup(assets.spatial.scene,{autoplay:true}):
     '<div class="ai-scene-fallback" aria-hidden="true">'+renderSceneFallback(assets.spatial.scene,{thumbnail:true})+'</div>';
    if(placement.status==='section'){
     const placed=insertSceneSection(html,placement,markup);
     if(placed===null)throw new Error('Spatial target missing');
     html=placed;
     css+='.ai-spatial{min-width:0;width:100%;grid-column:var(--scene-col)/span var(--scene-span);grid-row:var(--scene-row);align-self:center;overflow-wrap:anywhere}.ai-spatial [data-uds-player]{max-width:100%}@media(max-width:700px){.ai-spatial{grid-column:1/-1;grid-row:auto;order:var(--scene-mobile)}}';
    }else{
     // Unstructured/standalone callers keep the existing appendix behavior.
     html=html.replace('</main>',()=>markup+'</main>');
    }
    if(!interactive)css+='.ai-scene-fallback{max-width:640px;margin:24px auto}.ai-scene-fallback svg{display:block;width:100%;height:auto}';
   }
  }catch{warnings.push('Invalid spatial scene');}
 }
 return {html,css,warnings};
}
