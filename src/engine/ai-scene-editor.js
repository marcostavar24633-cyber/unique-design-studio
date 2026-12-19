import {surfaceNames} from './scene-surface.js';
import {validateScene} from './ai-scene.js';
const limits={position:[-10,10],rotation:[-7,7],scale:[.1,5],roughness:[0,1],metalness:[0,1]};
export function editSceneObject(input,index,patch){
 const checked=validateScene(input);
 if(!checked.valid||!Number.isInteger(index)||index<0||index>=checked.scene.objects.length||!patch||typeof patch!=='object')return {valid:false,scene:null};
 const allowed=new Set(['position','rotation','scale','color','roughness','metalness','geometry','physical','profile','holes','depth','bevelRadius','bevelSegments','part','relief','deformations']);
 if(Object.keys(patch).some(k=>!allowed.has(k)))return {valid:false,scene:null};
 const objects=checked.scene.objects.map((object,i)=>{
  if(i!==index)return object;
  const next={...object};
  if(Object.hasOwn(patch,"profile")&&!Object.hasOwn(patch,"holes"))delete next.holes;
  for(const [key,value] of Object.entries(patch)){
   if(key==='position'||key==='rotation'){
    const [min,max]=limits[key];
    if(!Array.isArray(value)||value.length!==3||value.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<min||n>max))return null;
   }else if(key==='scale'||key==='roughness'||key==='metalness'){
    const [min,max]=limits[key];if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)return null;
   }else if(key==='color'&&!(typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)))return null;
   else if(key==='geometry'&&!['box','sphere','torus','cone','cylinder','octahedron','knot',...surfaceNames,'extrusion'].includes(value))return null;
   next[key]=Array.isArray(value)?[...value]:value;
  }
  if(patch.geometry&&next.geometry!=='extrusion'){
   delete next.profile;delete next.holes;delete next.depth;
  }
  if(patch.geometry&&!['extrusion','box'].includes(next.geometry)){
   delete next.bevelRadius;
   delete next.bevelSegments;
  }
  return next;
 });
 if(objects.some(x=>x===null))return {valid:false,scene:null};
 const result=validateScene({...checked.scene,objects});
 return result.valid?result:{valid:false,scene:null};
}
export function serializeScene(input){
 const checked=validateScene(input);
 return checked.valid?JSON.stringify(checked.scene,null,2):null;
}
