import {validateSpatialStyle} from './ai-spatial-ui.js';
import {validateScene} from './ai-scene.js';
import {exportSceneProject} from './ai-scene-project.js';
import {luminance} from './color.js';

// Convert the validated 2D silhouette to the existing native 3D extrusion
// contract. The intrinsic aspect ratio is explicit, never inferred from CSS.
export function spatialMeshScene(style,options={}){
 if(!options||typeof options!=='object'||Array.isArray(options))return null;
 const {role='section',color='#ffffff',aspect=1}=options;
 const s=validateSpatialStyle(style,role);
 if(s?.type!=='surface'||!s.contour||typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)||
  typeof aspect!=='number'||!Number.isFinite(aspect)||aspect<.25||aspect>4)return null;
 const xs=s.contour.map(p=>p[0]*aspect),ys=s.contour.map(p=>-p[1]);
 const center=values=>(Math.min(...values)+Math.max(...values))/2;
 const widest=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
 const cx=center(xs),cy=center(ys),round=n=>Math.round(n*1e6)/1e6||0;
 const profile=xs.map((x,i)=>[round((x-cx)/widest),round((ys[i]-cy)/widest)]);
 const gloss=s.gloss/100;
 const checked=validateScene({
  background:luminance(color)>.36?'#17212b':'#e7eaf0',camera:[2.5,2,5.5],
  look:{lighting:'studio',exposure:1,bloom:0},objects:[{
   geometry:'extrusion',part:'Spatial UI',profile,depth:round(s.depth*.025),scale:3,
   position:[0,0,0],rotation:[0,0,0],color:color.toLowerCase(),roughness:round(.9-.8*gloss),metalness:0,
   physical:{clearcoat:gloss,clearcoatRoughness:round(.8-.65*gloss)}
  }]
 });
 return checked.valid?checked.scene:null;
}

export function exportSpatialMeshProject(style,options){
 const scene=spatialMeshScene(style,options);
 return scene?exportSceneProject(scene,{name:'Spatial UI'}):null;
}
