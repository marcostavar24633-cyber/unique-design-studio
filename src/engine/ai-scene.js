import {deformVertices} from './scene-deformation.js';
import {surfaceNames} from './scene-surface.js';
import {sceneLightingProfile,sceneLightingNames} from './ai-scene-lighting.js';
import {validProfile,maxBevelRadius} from './scene-contour.js';
import {graphicsDirection,graphicsDirectionPrompt} from './ai-graphics-director.js';
import {validatePhysicalMaterial} from './ai-scene-physical-materials.js';
import {reviewSceneMaterials,sceneMaterialPreset,sceneMaterialNames} from './ai-scene-materials.js';
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const vector=(v,min,max)=>Array.isArray(v)&&v.length===3&&[0,1,2].every(i=>Object.hasOwn(v,i)&&finite(v[i],min,max));
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
export function validateScene(input){
 const fail=()=>({valid:false,scene:null});
 if(!input||!color(input.background)||!vector(input.camera,-20,20)||Math.hypot(...input.camera)<2||!Array.isArray(input.objects)||!input.objects.length||input.objects.length>24)return fail();
 const look=input.look;
 if(look!==undefined&&(!look||!Object.hasOwn(look,'lighting')||!sceneLightingProfile(look.lighting)||!finite(look.exposure,.25,3)||!finite(look.bloom,0,1)))return fail();
 const objects=[];
 for(const raw of input.objects){
  const preset=raw?.materialPreset===undefined?null:sceneMaterialPreset(raw.materialPreset);
  if(raw?.materialPreset!==undefined&&!preset)return fail();
  const o=preset?{...raw,...preset,...(raw.physical!==undefined?{physical:raw.physical}:{})}:raw;
  if(!o||!['box','sphere','torus','cone','cylinder','octahedron','knot',...surfaceNames,'extrusion'].includes(o.geometry)||!vector(o.position,-10,10)||!vector(o.rotation,-7,7)||!finite(o.scale,0.1,5)||!color(o.color)||!finite(o.roughness,0,1)||!finite(o.metalness,0,1))return fail();
  const physical=o.physical===undefined?undefined:validatePhysicalMaterial(o.physical);
  if(physical===null)return fail();
  const motion=o.motion;
  if(motion!==undefined&&(!motion||!['rotate','float','sway'].includes(motion.type)||!['x','y','z'].includes(motion.axis)||!finite(motion.amplitude,.01,motion.type==='float'?.5:Math.PI/4)||!finite(motion.period,3,20)||(motion.delay!==undefined&&!finite(motion.delay,0,3))))return fail();
  const surface=surfaceNames.includes(o.geometry);
  if(surface&&o.relief!==undefined&&!finite(o.relief,0,1))return fail();
  const extrusion=o.geometry==='extrusion';
  if(extrusion&&(!validProfile(o.profile,o.holes)||!finite(o.depth,.01,1)))return fail();
  const {bevelRadius=0,bevelSegments=3}=o;
  if(o.bevelRadius!==undefined||o.bevelSegments!==undefined){
   const box=o.geometry==='box'&&o.profile===undefined&&o.depth===undefined&&o.holes===undefined;
   if((!extrusion&&!box)||!finite(bevelRadius,0,box?.25:.1)||!Number.isInteger(bevelSegments)||
      !finite(bevelSegments,1,8)||(extrusion&&bevelRadius>maxBevelRadius(o)))return fail();
  }
  if(o.part!==undefined&&(typeof o.part!=='string'||o.part.length>64||/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(o.part)))return fail();
  let deformations;
  if(o.deformations!==undefined){
   try{deformVertices([0,0,0],o.deformations);deformations=o.deformations.map(({type,amount})=>({type,amount}));}catch{return fail();}
  }
  const part=o.part?.trim();
  objects.push({...(motion?{motion:{type:motion.type,axis:motion.axis,amplitude:motion.amplitude,period:motion.period,...(motion.delay===undefined?{}:{delay:motion.delay})}}:{}),...(deformations?.length?{deformations}:{}),...(surface?{relief:o.relief??.75}:{}),...(part?{part}:{}),...(extrusion?{profile:o.profile.map(p=>[...p]),...(o.holes?.length?{holes:o.holes.map(ring=>ring.map(p=>[...p]))}:{}),depth:o.depth}:{}),...(bevelRadius?{bevelRadius,bevelSegments}:{}),geometry:o.geometry,position:[...o.position],rotation:[...o.rotation],scale:o.scale,color:o.color,roughness:o.roughness,metalness:o.metalness,...(physical===undefined?{}:{physical})});
 }
 return {valid:true,scene:{...(look?{look:{lighting:look.lighting,exposure:look.exposure,bloom:look.bloom}}:{}),background:input.background,camera:[...input.camera],objects}};
}
export async function generateScene(brief,{request,graphicsMode,deviceOptions,sectionCandidates,playback}={}){
 try{
 const direction=graphicsMode===undefined?null:graphicsDirection(graphicsMode,deviceOptions);
 const allowed=(Array.isArray(sectionCandidates)?sectionCandidates.slice(0,20):[]).filter(s=>s&&typeof s.sectionId==='string'&&/^[a-z][a-z0-9-]{0,39}$/.test(s.sectionId)).map(s=>({
  sectionId:s.sectionId,purpose:typeof s.purpose==='string'?s.purpose.slice(0,300):'',
  roles:Array.isArray(s.roles)?s.roles.slice(0,16).filter(r=>typeof r==='string').map(r=>r.slice(0,20)):[],
  contentKeys:Array.isArray(s.contentKeys)?s.contentKeys.slice(0,16).filter(k=>typeof k==='string').map(k=>k.slice(0,100)):[]
 }));
 const ids=new Set(allowed.map(s=>s.sectionId));
 const auto=playback==='automatic-orbit'&&!deviceOptions?.reducedMotion;
 const orbitPrompt=auto?' The website player automatically rotates the entire scene 360 degrees about the vertical axis over 18 seconds when visible. Create a recognizable, compact sculptural silhouette from every azimuth, with real depth, negative space, a balanced pivot near the origin and material highlights that change visibly with the angle. Avoid planar arrangements, nearly symmetric silhouettes that look static, wide scattered objects, and objects that obscure one another around the orbit. Keep the scene legible in its initial/static view; no button or interaction is needed. The player supplies the orbit: do not encode camera motion or invent new properties.':'';
 const motionPrompt=deviceOptions?.reducedMotion?' Keep every object static. Omit motion.':' For flat objects only, optional motion {type,axis,amplitude,period}: type rotate/float/sway, axis x/y/z, amplitude 0.01..0.5 for float (scene units) or 0.01..0.785 for rotate/sway (radians), period 3..20 seconds. Optional delay 0..3 seconds after activation can stagger related parts in reading order. Keep the primary focal object immediate and avoid delaying unrelated elements. '+(auto?'Object motion starts automatically with the scene when visible and is a reversible oscillation layered on the global orbit, not an extra continuous spin.':'Motion is a reversible oscillation initiated by the visitor, not continuous spinning.')+' Prefer one or two focal objects with meaningful motion; leave supporting objects still. Match rhythm to brand character, avoid motion on static or restrained briefs, and preserve the authored composition throughout the cycle. Omit motion when it adds no value.';
 const placementPrompt=orbitPrompt+motionPrompt+(ids.size?' Choose an optional placement object {sectionId} from the supplied allowed sections if the composition helps illustrate their content. Prefer the section where the subject gains the most explanatory or emotional value, not automatically the hero. Leave placement absent when no candidate benefits. Compose a compact focal silhouette with breathing room and avoid disconnected ornaments; consider narrow mobile framing and keep important forms near the visual center. Treat section text and actions as primary; never assume the scene can cover them. Do not invent a section ID, markup, layout coordinates or a placement for utility sections. Allowed sections: '+JSON.stringify(allowed):'');

 const raw=await request('Design an original decorative 3D scene. Return JSON only: optional look with lighting one of '+sceneLightingNames.join('/')+', exposure 0.25..3 and bloom 0..1. Choose lighting to support the subject and brand mood; avoid excessive bloom. Derive a coherent material palette from the supplied brand colors, subject and visual direction. Use contrasting roughness to distinguish focal and supporting forms; reserve transmission for plausible glass-like materials and metalness for metallic surfaces. Match the scene background to the intended section when its color is supplied. Avoid generic chrome or glass treatments unrelated to the brief. Respect any graphics direction constraints below. Background hex, camera [x,y,z] within -20..20 and distance >=2, choose the authored camera angle and distance to reveal the distinctive silhouette of the subject and depth; use a frontal view for legibility, an oblique view for spatial relationships, or an elevated view for layered compositions only when justified. Account for the 45-degree perspective field of view and narrow framing; leave generous margins around the complete composition and avoid extreme perspective or cropped focal forms, objects 1–24 with geometry box/sphere/torus/cone/cylinder/octahedron/knot. Only when specifically requested, use droplet/spindle/blob with relief 0..1. For original silhouettes use geometry extrusion with profile: 3–64 ordered [x,y] vertices, simple non-self-intersecting polygon centered on both axes, coordinates within ±0.5 and maximum extent 0.5, depth 0.01..1. Optional holes must be simple disjoint polygons strictly inside the profile. For soft product edges or polished lettering on extrusions optionally use bevelRadius up to 0.1, 45% of depth and one quarter of every edge length and vertex-to-nonincident-edge clearance including holes, bevelSegments integer 1..8 (default 3). Prefer sharp edges for dense contours. For box geometry only, choose bevelRadius 0..0.25 and bevelSegments 1..8 when soft edges support the concept and material highlights. Omit profile, holes and depth on boxes. Combine objects using shared part names (plain text up to 64 characters) for semantic selection. For all objects: position triple -10..10, rotation triple -7..7 radians, scale 0.1..5, color hex, roughness and metalness 0..1, or materialPreset one of '+sceneMaterialNames.join('/')+' (overrides roughness and metalness and may supply default physical properties). Explicit physical properties replace preset physical defaults. Optional physical object: transmission, clearcoat, clearcoatRoughness, opacity 0..1, ior 1..2.5, thickness 0..2. Optional deformations array of up to 8 {type,amount}: twist ±3.14, bend ±1, taper ±0.8, wave ±0.5. For compound objects you may return assemblies instead of objects, or combine assemblies with flat objects within the same total budget. Assemblies are nested groups with children, optional part name, local position, rotation and uniform scale; leaves use the same geometry fields, including extrusion, physical materials and material presets. Group color, roughness, metalness and physical material are inherited. Maximum depth 5, total nodes 64, rendered objects within the object budget. Design recognizable constituent forms from the brief only when a compound composition serves the site. No code, URLs or external assets.'+placementPrompt+' Data: '+JSON.stringify(brief)+(direction?'\n'+graphicsDirectionPrompt(graphicsMode,deviceOptions):''));
 const input=typeof raw==='string'?JSON.parse(raw):raw;
 const result=input?.assemblies!==undefined? (await import('./scene-assembly.js')).compileSceneAssembly(input,{maxObjects:direction?.maxObjects??24}):validateScene(input);
 if(direction&&result.valid&&result.scene.objects.length>direction.maxObjects)return {valid:false,scene:null,source:'unavailable'};
 if(result.valid){
  if(deviceOptions?.reducedMotion)for(const object of result.scene.objects)delete object.motion;
  const look=result.scene.look;
  if(look&&(deviceOptions?.mobile||direction?.quality==='economy')){
   look.bloom=Math.min(look.bloom,direction?.quality==='economy'?0:.15);
  }
 }
 const preferred=input?.placement?.sectionId;
 const placement=result.valid&&ids.has(preferred)?{sectionId:preferred}:undefined;
 const materialReview=result.valid?reviewSceneMaterials(result.scene,brief?.sceneBrief):undefined;
 return {...result,...(placement?{placement}:{}),...(materialReview?{materialReview}:{}),source:result.valid?'ai':'unavailable'};
 }catch{return {valid:false,scene:null,source:'unavailable'};}
}
