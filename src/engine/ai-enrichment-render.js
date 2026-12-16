import {scenePlayerMarkup} from './scene-player.js';
import {renderSceneFallback} from './ai-scene-preview.js';
import {renderDecorativeSvg} from './ai-svg.js';
import {validateMotionPlan} from './ai-motion.js';
export function renderEnrichment(rendered,composition,assets={},{interactive=false}={}){
 let html=rendered.html,css=rendered.css;
 const warnings=[];
 if(['ai','procedural'].includes(assets.graphic?.source)){
  try{
   const svg=renderDecorativeSvg(assets.graphic.scene);
   html=html.replace('</main>','<div class="ai-decoration" aria-hidden="true">'+svg+'</div></main>');
   css+='.ai-decoration{max-width:480px;margin:24px auto;pointer-events:none}.ai-decoration svg{display:block;width:100%;height:auto}';
  }catch{warnings.push('Invalid decorative scene');}
 }
 if(assets.animation?.source==='ai'){
  const ids=composition.sections.map(s=>s.id);
  const plan=validateMotionPlan(assets.animation,ids);
  if(!plan.valid)warnings.push('Invalid motion plan');
  else css+='@media(prefers-reduced-motion:no-preference){'+plan.effects.map((e,i)=>{
   const name='ai-motion-'+i;
   const selector='#ai-'+e.sectionId+(e.trigger==='hover'?':hover':'');
   if(!/^[a-z0-9-]{1,40}$/.test(e.sectionId))return '';
   return '@keyframes '+name+'{from{opacity:'+e.opacity+';transform:translateY('+e.translateY+'px) scale('+e.scale+')}to{opacity:1;transform:none}}'+selector+'{animation:'+name+' '+e.duration+'ms ease-out '+e.delay+'ms}';
  }).join('')+'}';
 }
 if(['ai','procedural','project','assembly'].includes(assets.spatial?.source)){
  try{
   if(interactive){
    const player=scenePlayerMarkup(assets.spatial.scene);
    html=html.replace('</main>',()=>player+'</main>');
   }else{
    const svg=renderSceneFallback(assets.spatial.scene,{thumbnail:true});
    html=html.replace('</main>','<div class="ai-scene-fallback" aria-hidden="true">'+svg+'</div></main>');
    css+='.ai-scene-fallback{max-width:640px;margin:24px auto}.ai-scene-fallback svg{display:block;width:100%;height:auto}';
   }
  }catch{warnings.push('Invalid spatial scene');}
 }
 return {html,css,warnings};
}
