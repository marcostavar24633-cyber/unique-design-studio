import {sampleSafeClosedSvgContour} from './svg-safe-contour.js';
import {isSafeSimpleSvgContour} from './svg-safe-simple-contour.js';

export function createSvgPathExtrusion(THREE,commands,depth=.2,options={}){
 if(!options||typeof options!=='object'||Array.isArray(options))return null;
 const {segments=8,bevel=0}=options;
 if(typeof THREE?.Shape!=='function'||typeof THREE?.ExtrudeGeometry!=='function'||!Number.isFinite(depth)||depth<.01||depth>2||!Number.isFinite(bevel)||bevel<0||bevel>Math.min(.1,depth/2))return null;
 const points=sampleSafeClosedSvgContour(commands,segments);
 if(!points||!isSafeSimpleSvgContour(points))return null;
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),size=Math.max(maxX-minX,maxY-minY);
 if(!Number.isFinite(size)||size<=1e-8)return null;
 const cx=(minX+maxX)/2,cy=(minY+maxY)/2,normalized=points.map(([x,y])=>[(x-cx)/size,(cy-y)/size]);
 let geometry=null;
 try{
  const shape=new THREE.Shape();shape.moveTo(...normalized[0]);for(const p of normalized.slice(1))shape.lineTo(...p);shape.closePath();
  geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:bevel>0?3:0,steps:1});
  if(typeof geometry?.center!=='function')throw new TypeError('Invalid extrusion geometry');
  geometry.center();
  return geometry;
 }catch{
  try{geometry?.dispose?.();}catch{}
  return null;
 }
}
