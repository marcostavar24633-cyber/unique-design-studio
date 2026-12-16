import {validCutouts,isSafeSimpleSvgContour} from './svg-safe-simple-contour.js';

export function createPolygonExtrusion(THREE,points,depth=.2,holes=[]){
 if(!Array.isArray(points)||points.length<3||points.length>128||!Number.isFinite(depth)||depth<.01||depth>2)return null;
 if(!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<=4096)))return null;
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys),size=Math.max(w,h);
 if(w<=0||h<=0||!THREE?.Shape||!THREE?.ExtrudeGeometry)return null;
 const cx=(Math.max(...xs)+Math.min(...xs))/2,cy=(Math.max(...ys)+Math.min(...ys))/2;
 const normalized=points.map(([x,y])=>[(x-cx)/size,(cy-y)/size]);
 const area=normalized.reduce((sum,p,i)=>{const q=normalized[(i+1)%normalized.length];return sum+p[0]*q[1]-q[0]*p[1];},0);
 if(Math.abs(area)<1e-8)return null;
 if(!Array.isArray(holes)||holes.length&&(!THREE.Path||!isSafeSimpleSvgContour(points)||!validCutouts(points,holes)))return null;
 const shape=new THREE.Shape();shape.moveTo(...normalized[0]);for(const p of normalized.slice(1))shape.lineTo(...p);shape.closePath();
 for(const ring of holes){
  const path=new THREE.Path();
  const vertices=ring.map(([x,y])=>[(x-cx)/size,(cy-y)/size]);
  const signed=vertices.reduce((sum,[x,y],i)=>{
   const [u,v]=vertices[(i+1)%vertices.length];
   return sum+x*v-y*u;
  },0);
  if(signed*area>0)vertices.reverse();
  path.moveTo(...vertices[0]);
  for(const point of vertices.slice(1))path.lineTo(...point);
  path.closePath();
  shape.holes.push(path);
 }
 const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,steps:1});geometry.center();return geometry;
}
