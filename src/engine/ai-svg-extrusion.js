import {isSimpleContour} from './svg-simple-contour.js';
import {isSimpleContour} from './svg-simple-contour.js';
export function createPolygonExtrusion(THREE,points,depth=.2,{bevel=0}={}){
 if(!isSimpleContour(points)||!Number.isFinite(bevel)||bevel<0||bevel>Math.min(.1,depth/2))return null;
 if(!isSimpleContour(points)||!Number.isFinite(bevel)||bevel<0||bevel>Math.min(.1,depth/2))return null;
 if(!Array.isArray(points)||points.length<3||points.length>128||!Number.isFinite(depth)||depth<.01||depth>2)return null;
 if(!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<=4096)))return null;
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys),size=Math.max(w,h);
 if(w<=0||h<=0||!THREE?.Shape||!THREE?.ExtrudeGeometry)return null;
 const cx=(Math.max(...xs)+Math.min(...xs))/2,cy=(Math.max(...ys)+Math.min(...ys))/2;
 const normalized=points.map(([x,y])=>[(x-cx)/size,(cy-y)/size]);
 const area=normalized.reduce((sum,p,i)=>{const q=normalized[(i+1)%normalized.length];return sum+p[0]*q[1]-q[0]*p[1];},0);
 if(Math.abs(area)<1e-8)return null;
 const shape=new THREE.Shape();shape.moveTo(...normalized[0]);for(const p of normalized.slice(1))shape.lineTo(...p);shape.closePath();
 const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,steps:1});geometry.center();return geometry;
}
