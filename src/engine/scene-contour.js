import {sampleSafeClosedSvgContour} from './svg-safe-contour.js';
import {isSafeSimpleSvgContour,validCutouts} from './svg-safe-simple-contour.js';

export function validProfile(points,holes=[]){
 if(!Array.isArray(points)||points.length>64||!Array.from(points).every(p=>
  Array.isArray(p)&&p.length===2&&[p[0],p[1]].every(n=>Number.isFinite(n)&&Math.abs(n)<=.5)
 ))return false;
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 return Math.abs(Math.max(...xs)+Math.min(...xs))<.000002&&
  Math.abs(Math.max(...ys)+Math.min(...ys))<.000002&&
  Math.max(...xs,...ys)===.5&&isSafeSimpleSvgContour(points)&&validCutouts(points,holes);
}

function pathRings(shape){
 const rings=[];
 let start=0;
 for(const [i,cmd] of shape.commands.entries()){
  if(cmd[0]!=='Z')continue;
  const ring=sampleSafeClosedSvgContour(shape.commands.slice(start,i+1));
  if(!ring||rings.length>=5)return null;
  rings.push(ring);
  start=i+1;
 }
 if(start!==shape.commands.length||!rings.length)return null;
 // Nonzero fill carves a hole only when its winding opposes the outer ring.
 const winding=ring=>Math.sign(ring.reduce((sum,[x,y],i)=>{
  const [u,v]=ring[(i+1)%ring.length];
  return sum+x*v-y*u;
 },0));
 if(shape.fillRule!=='evenodd'&&rings.slice(1).some(ring=>winding(ring)===winding(rings[0])))return null;
 return rings;
}

function outline(s){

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
 const [points,...inner]=s.type==='path'?(pathRings(s)??[]):[outline(s)];
 if(!points||points.length>64)return null;
 const {translate:[tx,ty]=[0,0],scale:[sx,sy]=[1,1],rotate=0,origin:[ox,oy]=[0,0]}=s.transform??{};
 const angle=rotate*Math.PI/180,c=Math.cos(angle),sn=Math.sin(angle);
 const transform=ring=>ring.map(([x,y])=>[
  tx+sx*(ox+(x-ox)*c-(y-oy)*sn),ty+sy*(oy+(x-ox)*sn+(y-oy)*c)
 ]);
 const transformed=transform(points);
 const xs=transformed.map(p=>p[0]),ys=transformed.map(p=>p[1]);
 const x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2;
 const size=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
 const unit=4/Math.max(input.width,input.height);
 const normalize=ring=>ring.map(([px,py])=>[+((px-x)/size).toFixed(6),+((py-y)/size).toFixed(6)]);
 const profile=normalize(transformed);
 const holes=inner.map(ring=>normalize(transform(ring)));
 return {geometry:'extrusion',profile,...(holes.length?{holes}:{}),depth,scale:size*unit,position:[(x-input.width/2)*unit,(input.height/2-y)*unit,0],
  color,rotation:[0,0,0],roughness:.48,metalness:0};
}

// For validated rings only. Three.js limits miter displacement to sqrt(2)
// times the inset. Reserve clearance on both sides, including across holes.
export function maxBevelRadius({profile,holes=[],depth}){
 const rings=[profile,...holes];
 let limit=Math.min(.1,depth*.45);
 for(const ring of rings){
  for(let i=0;i<ring.length;i++){
   const a=ring[i],b=ring[(i+1)%ring.length];
   const dx=b[0]-a[0],dy=b[1]-a[1],length2=dx*dx+dy*dy;
   if(!length2)return 0;
   limit=Math.min(limit,Math.sqrt(length2)/4);
   for(const points of rings)for(const p of points){
    if(p===a||p===b)continue;
    const x=p[0]-a[0],y=p[1]-a[1];
    const t=Math.max(0,Math.min(1,(x*dx+y*dy)/length2));
    limit=Math.min(limit,Math.hypot(x-t*dx,y-t*dy)/4);
   }
  }
 }
 return Math.floor(limit*1e6)/1e6;
}
