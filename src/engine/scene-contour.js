import {sampleSafeClosedSvgContour} from './svg-safe-contour.js';
import {isSafeSimpleSvgContour} from './svg-safe-simple-contour.js';

export function validProfile(points){
 if(!Array.isArray(points)||points.length>64||!Array.from(points).every(p=>
  Array.isArray(p)&&p.length===2&&[p[0],p[1]].every(n=>Number.isFinite(n)&&Math.abs(n)<=.5)
 ))return false;
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 return Math.abs(Math.max(...xs)+Math.min(...xs))<.000002&&
  Math.abs(Math.max(...ys)+Math.min(...ys))<.000002&&
  Math.max(...xs,...ys)===.5&&isSafeSimpleSvgContour(points);
}

function outline(s){
 if(s.type==='path')return sampleSafeClosedSvgContour(s.commands);
 if(s.type==='polygon'){
  const first=s.points[0],last=s.points.at(-1);
  return first[0]===last[0]&&first[1]===last[1]?s.points.slice(0,-1):s.points;
 }
 if(s.type==='rect'&&!s.rx)return [[s.x,s.y],[s.x+s.width,s.y],[s.x+s.width,s.y+s.height],[s.x,s.y+s.height]];
 if(s.type==='circle'||s.type==='ellipse')return Array.from({length:32},(_,i)=>{
  const t=i*Math.PI/16;
  return [s.cx+(s.type==='circle'?s.r:s.rx)*Math.cos(t),s.cy+(s.type==='circle'?s.r:s.ry)*Math.sin(t)];
 });
 return null;
}

// Bake the complete SVG transform into the outline before fitting the shared viewBox.
export function extrudedObject(s,input,depth,color){
 const points=outline(s);
 if(!points||points.length>64)return null;
 const {translate:[tx,ty]=[0,0],scale:[sx,sy]=[1,1],rotate=0,origin:[ox,oy]=[0,0]}=s.transform??{};
 const angle=rotate*Math.PI/180,c=Math.cos(angle),sn=Math.sin(angle);
 const transformed=points.map(([x,y])=>[
  tx+sx*(ox+(x-ox)*c-(y-oy)*sn),ty+sy*(oy+(x-ox)*sn+(y-oy)*c)
 ]);
 const xs=transformed.map(p=>p[0]),ys=transformed.map(p=>p[1]);
 const x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2;
 const size=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
 const unit=4/Math.max(input.width,input.height);
 const profile=transformed.map(([px,py])=>[+((px-x)/size).toFixed(6),+((py-y)/size).toFixed(6)]);
 return {geometry:'extrusion',profile,depth,scale:size*unit,position:[(x-input.width/2)*unit,(input.height/2-y)*unit,0],
  color,rotation:[0,0,0],roughness:.48,metalness:0};
}
