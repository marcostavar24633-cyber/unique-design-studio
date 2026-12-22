import {validateScene} from '../src/engine/ai-scene.js';
import {luminance} from '../src/engine/color.js';
import {auditSceneOrbit} from './scene-orbit-review.js';

function evidence(audit){
 const m=audit?.metrics;
 if(audit?.method!=='sampled-webgl-angles'||!Array.isArray(m)||m.length!==4||
  m.some((v,i)=>v?.angle!==i*90||!Number.isFinite(v.coverage)||v.coverage<0||v.coverage>1||
   !Number.isInteger(v.edgePixels)||v.edgePixels<0||!Number.isFinite(v.change)||v.change<0||v.change>1))return null;
 return {frames:m.map(v=>({empty:v.coverage<.005,clipped:v.edgePixels>2,small:v.coverage<.03})),
  weak:m.every(v=>v.change<.05),metrics:m};
}
// A local repair is accepted only if at least one measured defect disappears,
// every original visible view stays visible and no new defect is introduced.
export function improvesOrbitEvidence(before,after){
 const a=evidence(before),b=evidence(after);if(!a||!b)return false;
 let repaired=false;
 for(let i=0;i<4;i++){
  for(const key of ['empty','clipped','small']){
   if(!a.frames[i][key]&&b.frames[i][key])return false;
   if(a.frames[i][key]&&!b.frames[i][key])repaired=true;
  }
 }
 if(!a.weak&&b.weak)return false;
 return repaired||(a.weak&&!b.weak);
}

export function proposeOrbitRepair(input,audit,{allowMotion=true}={}){
 const checked=validateScene(input),e=evidence(audit);if(!checked.valid||!e)return null;
 const scene=checked.scene;
 const scaleCamera=factor=>{
  const distance=Math.hypot(...scene.camera);
  const target=Math.max(2.01,Math.min(distance*factor,20/Math.max(...scene.camera.map(x=>Math.abs(x)/distance))));
  const camera=scene.camera.map(v=>v*target/distance);
  if(Math.abs(target-distance)<.001)return false;
  scene.camera=camera;return true;
 };
 let kind;
 if(e.frames.some(f=>f.clipped)){
  if(!scaleCamera(1.2))return null;kind='framing';
 }else if(e.frames.some(f=>f.empty)){
  const look=scene.look??{lighting:'studio',exposure:1,bloom:0};
  const exposure=Math.max(.25,Math.min(3,look.exposure*(luminance(scene.background)>.65?.8:1.25)));
  if(Math.abs(exposure-look.exposure)<.001)return null;
  scene.look={...look,exposure};kind='exposure';
 }else if(e.frames.some(f=>f.small)){
  if(!scaleCamera(.82))return null;kind='framing';
 }else if(e.weak&&allowMotion){
  // Do not change the geometry, identity, pose, or any authored object motion.
  // A subtle float is proposed only when the scene had no authored motion.
  if(scene.objects.some(o=>o.motion))return null;
  let index=0;
  scene.objects.forEach((o,i)=>{if(o.scale>scene.objects[index].scale)index=i;});
  const focal=scene.objects[index];
  focal.motion={type:'float',axis:'y',amplitude:Math.min(.3,Math.max(.08,focal.scale*.16)),period:6};
  kind='motion';
 }else return null;
 const validated=validateScene(scene);
 return validated.valid?{kind,scene:validated.scene}:null;
}

// Only generated assets can be altered automatically. Imported/edited projects,
// the original objects, graphic, composition and all authored content are preserved.
export async function repairGeneratedOrbit(spatial,{active=()=>true,allowMotion=true,audit=auditSceneOrbit}={}){
 if(!['ai','procedural'].includes(spatial?.source)||!validateScene(spatial.scene).valid||!active())return {status:'skipped'};
 try{
  const before=await audit(spatial.scene,{active});
  if(!active()||!evidence(before))return {status:'unavailable'};
  const proposal=proposeOrbitRepair(spatial.scene,before,{allowMotion});
  if(!proposal)return {status:'unchanged',before};
  const after=await audit(proposal.scene,{active});
  if(!active()||!evidence(after))return {status:'unavailable',before};
  if(!improvesOrbitEvidence(before,after))return {status:'unchanged',before,after};
  return {status:'repaired',kind:proposal.kind,before,after,spatial:{...spatial,scene:proposal.scene}};
 }catch{return {status:'unavailable'};}
}
