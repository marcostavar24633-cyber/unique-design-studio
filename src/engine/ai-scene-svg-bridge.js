import {extrudedObject} from './scene-contour.js';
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
/** Convert validated SVG data into bounded primitives or extruded profiles. */
export function convertSvgSceneTo3d(input,{extrude=false,depth=.15}={}){
 try{
  renderDecorativeSvg(input);
  if(input.shapes.length>24)return{valid:false,scene:null,error:'too-many-shapes'};
  if(input.shapes.some(shape=>shape.mask!==undefined))return{valid:false,scene:null,error:'unsupported-mask'};
  const objects=input.shapes.map((s,i)=>{
   if(extrude){
    const paint=input.gradients?.[s.fillGradient]?.stops[0]?.color??s.fill;
    return extrudedObject(s,input,depth,paint);
   }
   const [x,y,w,h]=bounds(s);
   const {translate:[tx,ty]=[0,0],scale:[sx,sy]=[1,1],rotate=0,origin=[0,0]}=s.transform??{};
   if(!Array.isArray(origin)||origin.length!==2||!Number.isFinite(origin[0])||!Number.isFinite(origin[1]))throw new Error('Invalid pivot');
   const [ox,oy]=origin, angle=rotate*Math.PI/180;
   const cos=Math.cos(angle),sin=Math.sin(angle);
   // SVG translate scale rotate applies rotation first, in a downward Y axis.
   const dx=x+w/2-ox,dy=y+h/2-oy;
   const cx=tx+sx*(ox+dx*cos-dy*sin);
   const cy=ty+sy*(oy+dx*sin+dy*cos);
   const span=Math.min(input.width,input.height);
   const extent=Math.max(w*Math.hypot(sx*cos,sy*sin),h*Math.hypot(sx*sin,sy*cos));
   const rotation=rotate===0?0:Math.atan2(-sy*sin,sx*cos);
   const color=[s.fill,s.stroke].find(v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v))??'#64748b';
   return{geometry:({circle:'sphere',ellipse:'sphere',rect:'box',line:'cylinder',path:'octahedron',polygon:'octahedron',polyline:'torus'})[s.type],position:[clamp((cx/input.width-.5)*10,-10,10),clamp((.5-cy/input.height)*10,-10,10),clamp((i-(input.shapes.length-1)/2)*.12,-2,2)],rotation:[0,0,rotation],scale:clamp(extent/span*4,.1,5),color,roughness:.48,metalness:0};
  });
  const result=validateScene({background:'#f8fafc',camera:[0,0,12],objects});
  return result.valid?{...result,source:'svg-bridge',mapping:extrude?'extrusion':'bounded-primitives'}:{valid:false,scene:null,error:'invalid-converted-scene'};
 }catch{return{valid:false,scene:null,error:'invalid-svg-scene'};}
}
