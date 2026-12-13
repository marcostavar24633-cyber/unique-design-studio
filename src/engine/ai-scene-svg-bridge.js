import {renderDecorativeSvg} from './ai-svg.js';
import {validateScene} from './ai-scene.js';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function bounds(s){
 if(s.type==='circle')return[s.cx-s.r,s.cy-s.r,s.r*2,s.r*2];
 if(s.type==='ellipse')return[s.cx-s.rx,s.cy-s.ry,s.rx*2,s.ry*2];
 if(s.type==='rect')return[s.x,s.y,s.width,s.height];
 if(s.type==='line')return[Math.min(s.x1,s.x2),Math.min(s.y1,s.y2),Math.abs(s.x2-s.x1),Math.abs(s.y2-s.y1)];
 const pts=s.type==='path'?s.commands.filter(c=>c[0]!=='Z').flatMap(c=>{const a=c.slice(1);return Array.from({length:Math.floor(a.length/2)},(_,i)=>[a[i*2],a[i*2+1]])}):s.points;
 if(!pts?.length)return[0,0,1,1];
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
 return[x,y,Math.max(1,Math.max(...xs)-x),Math.max(1,Math.max(...ys)-y)];
}
/** Convert validated SVG primitives to safe bounded 3D proxy geometry; not raw SVG extrusion. */
export function convertSvgSceneTo3d(input){
 try{
  renderDecorativeSvg(input);
  if(input.shapes.length>24)return{valid:false,scene:null,error:'too-many-shapes'};
  const objects=input.shapes.map((s,i)=>{
   const[x,y,w,h]=bounds(s),tx=s.transform?.translate??[0,0],sc=s.transform?.scale??[1,1],span=Math.max(1,Math.min(input.width,input.height));
   const color=[s.fill,s.stroke].find(v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v))??'#64748b';
   return{geometry:({circle:'sphere',ellipse:'sphere',rect:'box',line:'cylinder',path:'octahedron',polygon:'octahedron',polyline:'torus'})[s.type],position:[clamp(((x+w/2+tx[0])/input.width-.5)*10,-10,10),clamp((.5-(y+h/2+tx[1])/input.height)*10,-10,10),clamp((i-(input.shapes.length-1)/2)*.12,-2,2)],rotation:[0,0,(s.transform?.rotate??0)*Math.PI/180],scale:clamp(Math.max(w,h)/span*4*sc[0],.1,5),color,roughness:.48,metalness:0};
  });
  const result=validateScene({background:'#f8fafc',camera:[0,0,12],objects});
  return result.valid?{...result,source:'svg-bridge',mapping:'bounded-primitives'}:{valid:false,scene:null,error:'invalid-converted-scene'};
 }catch{return{valid:false,scene:null,error:'invalid-svg-scene'};}
}
