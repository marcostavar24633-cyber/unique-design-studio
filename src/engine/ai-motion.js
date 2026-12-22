const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function validateMotionPlan(plan,sectionIds){
 const errors=[],effects=[],seen=new Set();
 if(!Array.isArray(plan?.effects)||plan.effects.length>40)return {valid:false,errors:['Invalid effects'],effects:[]};
 for(const e of plan.effects){
  const target=JSON.stringify([e?.sectionId,e?.elementIndex??null]);
  if(!e||(e.elementIndex!==undefined&&(!Number.isInteger(e.elementIndex)||e.elementIndex<0||e.elementIndex>99))||!sectionIds.includes(e.sectionId)||seen.has(target)||!['enter','hover'].includes(e.trigger)||!finite(e.duration,100,1200)||!finite(e.delay,0,500)||!finite(e.translateY,-40,40)||!finite(e.opacity,0,1)||!finite(e.scale,0.95,1.05)){errors.push('Invalid effect');continue;}
  seen.add(target);
  effects.push({...(e.elementIndex===undefined?{}:{elementIndex:e.elementIndex}),sectionId:e.sectionId,trigger:e.trigger,duration:e.duration,delay:e.delay,translateY:e.translateY,opacity:e.opacity,scale:e.scale});
 }
 return {valid:!errors.length,errors,effects:errors.length?[]:effects};
}
export function motionKeyframes(effect,{reducedMotion=false}={}){
 if(reducedMotion)return null;
 return [{opacity:effect.opacity,transform:'translateY('+effect.translateY+'px) scale('+effect.scale+')'},{opacity:1,transform:'translateY(0px) scale(1)'}];
}
export async function generateMotionPlan(brief,sectionIds,{request}={}){
 try{
  const raw=await request('Design intentional original motion matching the art direction. When graphicsPlan.scenePlayback is automatic-orbit, the continuous 3D motion is handled by the scene player; use only complementary short entrances or hover accents for HTML elements. Echo the SVG contour rhythm and section transition without animating the entire reading surface or delaying the offer. Keep essential text and actions visible immediately; never invent play controls or animate disabled assets. JSON only: effects array with sectionId, trigger enter or hover, duration 100–1200 ms, delay 0–500 ms, translateY -40–40 px, opacity 0–1, scale 0.95–1.05. Use optional zero-based elementIndex from targets for individual elements. One effect per target. Follow mobile reading order and avoid delaying actions. Reduced motion disables effects. Data: '+JSON.stringify({brief,sectionIds}));
  const checked=validateMotionPlan(typeof raw==='string'?JSON.parse(raw):raw,sectionIds);
  if(checked.valid){
   const targets=Array.isArray(brief?.targets)?brief.targets:[];
   checked.effects=checked.effects.map(effect=>{
    const section=targets.find(s=>s.id===effect.sectionId);
    const elements=Array.isArray(section?.elements)?section.elements:[];
    const action=effect.elementIndex===undefined?elements.some(e=>e.role==='action'):elements.some(e=>e.index===effect.elementIndex&&e.role==='action');
    if(action&&effect.trigger==='enter')return {...effect,delay:0,opacity:1,translateY:0,scale:1};
    if(brief?.mobile===true)return {...effect,duration:Math.min(effect.duration,450),delay:Math.min(effect.delay,100),translateY:Math.max(-12,Math.min(12,effect.translateY)),scale:1};
    return effect;
   });
  }
  return {...checked,source:checked.valid?'ai':'unavailable'};
 }catch{return {source:'unavailable',effects:[],errors:['Motion generation failed']};}
}
