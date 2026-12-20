import {contrast} from './color.js';

const presets=Object.freeze({
 matte:Object.freeze({roughness:.85,metalness:0}),
 ceramic:Object.freeze({roughness:.28,metalness:0}),
 chrome:Object.freeze({roughness:.12,metalness:1}),
 brushedMetal:Object.freeze({roughness:.42,metalness:.85}),
 plastic:Object.freeze({roughness:.38,metalness:0}),
 glass:Object.freeze({roughness:.08,metalness:0,physical:Object.freeze({transmission:.95,ior:1.5,thickness:.25})}),
 frostedGlass:Object.freeze({roughness:.55,metalness:0,physical:Object.freeze({transmission:.85,ior:1.5,thickness:.25})}),
 acrylic:Object.freeze({roughness:.16,metalness:0,physical:Object.freeze({transmission:.8,ior:1.49,thickness:.18})}),
 polishedMetal:Object.freeze({roughness:.08,metalness:1}),
 lacquer:Object.freeze({roughness:.32,metalness:0,physical:Object.freeze({clearcoat:1,clearcoatRoughness:.12})})
});
export const sceneMaterialNames=Object.freeze(Object.keys(presets));
export function sceneMaterialPreset(name){
 if(typeof name!=='string'||!Object.hasOwn(presets,name))return null;
 const preset=presets[name];
 return {...preset,...(preset.physical?{physical:{...preset.physical}}:{})};
}
export function applySceneMaterialPreset(object,name){
 const preset=sceneMaterialPreset(name);
 return object&&typeof object==='object'&&preset?{...object,...preset}:null;
}

// Material words here describe the scene subject. Mood and brand prose can
// mention a medium metaphorically, so only explicit scene descriptions opt in.
function sceneMaterialIntent(text){
 const subject=typeof text==='string'?text.toLowerCase():'';
 return {
  glass:/стекл|\bglass\b/.test(subject),
  metal:/золот|серебр|металл|хром|\b(?:metal|gold|silver|chrome)\b/.test(subject),
  matte:/матов|\bmatte\b/.test(subject),
  gloss:/глян|лак|\bgloss(?:y)?\b/.test(subject)
 };
}

export function reviewSceneMaterials(scene,description){
 const issues=[];
 const objects=scene.objects;
 const clauses=(typeof description==='string'?description:'').slice(0,1000)
  .split(/[,;\n+]|\s+(?:и|and)\s+/i);
 for(const clause of clauses){
  if(/(?:^|\s)(?:не|без|no|not|without)(?:\s|$)/i.test(clause))continue;
  const {glass,metal,matte,gloss}=sceneMaterialIntent(clause);
  const glassObjects=objects.filter(o=>(o.physical?.transmission??0)>=.45&&o.metalness<.5);
  const metalObjects=objects.filter(o=>o.metalness>=.55&&(o.physical?.transmission??0)<.45);
  if(glass&&!glassObjects.length)issues.push({kind:'missing-material',intent:'glass'});
  if(metal&&!metalObjects.length)issues.push({kind:'missing-material',intent:'metal'});
  const candidates=glass===metal?objects:glass?glassObjects:metalObjects;
  if(!candidates.length)continue;
  if(matte&&!candidates.some(o=>o.roughness>=.35&&(o.physical?.clearcoat??0)<.5)){
   issues.push({kind:'missing-finish',intent:'matte'});
  }
  if(gloss&&!candidates.some(o=>o.roughness<=.3||(o.physical?.clearcoat??0)>=.5)){
   issues.push({kind:'missing-finish',intent:'gloss'});
  }
 }
 objects.forEach((o,index)=>{
  if((o.physical?.transmission??0)<.45 && contrast(o.color,scene.background)<1.5){
   issues.push({kind:'low-base-color-contrast',index});
  }
 });
 return {issues};
}
