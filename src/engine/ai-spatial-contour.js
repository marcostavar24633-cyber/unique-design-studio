import {isSafeSimpleSvgContour} from './svg-safe-simple-contour.js';
import {contrast,luminance,mix} from './color.js';

const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const signedArea=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
export const MAX_SPATIAL_CONTOURS=48;

// A convex, ordered silhouette with a broad central face for live HTML text.
// The geometry is decorative; it never clips content or the hit target.
export function validateSpatialContour(input){
 if(!Array.isArray(input)||input.length<4||input.length>12||
  !Array.from(input).every(p=>Array.isArray(p)&&p.length===2&&[p[0],p[1]].every(n=>integer(n,0,100))))return null;
 const points=input.map(p=>[...p]);
 if(!isSafeSimpleSvgContour(points))return null;
 const area=signedArea(points);
 if(Math.abs(area)<5000)return null;
 if(area<0)points.reverse();
 if(points.some((p,i)=>cross(p,points[(i+1)%points.length],points[(i+2)%points.length])<=0))return null;
 const center=[[20,20],[80,20],[80,80],[20,80]];
 if(center.some(c=>points.some((p,i)=>cross(p,points[(i+1)%points.length],c)<0)))return null;
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 if(Math.min(...xs)>10||Math.max(...xs)<90||Math.min(...ys)>10||Math.max(...ys)<90)return null;
 // Deterministic serialization regardless of supplied winding or starting vertex.
 const start=points.reduce((best,p,i)=>p[0]<points[best][0]||(p[0]===points[best][0]&&p[1]<points[best][1])?i:best,0);
 return [...points.slice(start),...points.slice(0,start)];
}

const hex=c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c);
const fmt=n=>String(Math.round(n*100)/100||0);
const pointsAttr=points=>points.map(([x,y])=>fmt(x)+','+fmt(y)).join(' ');
function shade(background,foreground,target,amount){
 // Even a side facet is kept on the original contrast-safe side of the palette.
 // At a marginal contrast ratio the effect is intentionally reduced.
 for(const destination of [target,target==='#000000'?'#ffffff':'#000000']){
  for(let i=0;i<12;i++){
   const color=mix(background,destination,amount*(1-i/12));
   if(color!==background.toLowerCase()&&contrast(color,foreground)>=4.5)return color;
  }
 }
 return background;
}

// Project a small constant-depth extrusion into a vector surface. Only visible
// side quads and the front polygon are emitted. This is not a WebGL/PBR mesh.
export function spatialContourSvg(input,{background='#ffffff',foreground='#111111'}={}){
 const points=validateSpatialContour(input?.contour);
 if(!points||!integer(input.depth,1,12)||!integer(input.lightAngle,0,359)||!integer(input.gloss,0,100)||
   !hex(background)||!hex(foreground)||contrast(background,foreground)<4.5)return null;
 const radians=input.lightAngle*Math.PI/180;
 const light=[Math.cos(radians),Math.sin(radians)];
 const distance=input.depth*.5;
 const delta=light.map(v=>-v*distance);
 // Fit the front and back faces entirely inside the viewBox, for any angle.
 const inset=7;
 const face=points.map(p=>p.map(v=>inset+(100-2*inset)*v/100));
 const rear=face.map(p=>p.map((v,i)=>v+delta[i]));
 const dark=luminance(background)>.36, target=dark?'#000000':'#ffffff';
 const sides=[];
 for(let i=0;i<face.length;i++){
  const j=(i+1)%face.length, a=face[i],b=face[j];
  const normal=[b[1]-a[1],a[0]-b[0]],length=Math.hypot(...normal);
  const alignment=(normal[0]*delta[0]+normal[1]*delta[1])/length/distance;
  if(alignment<=1e-8)continue;
  const amount=Math.min(.48,.12+.20*alignment+.12*input.gloss/100);
  sides.push('<polygon points="'+pointsAttr([a,b,rear[j],rear[i]])+'" fill="'+shade(background,foreground,target,amount)+'"/>');
 }
 const rim=shade(background,foreground,target,.26+.10*input.gloss/100);
 const front='<polygon points="'+pointsAttr(face)+'" fill="'+background+'" stroke="'+rim+'" stroke-width="1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+sides.join('')+front+'</svg>';
}

export function spatialContourImage(input,palette){
 const svg=spatialContourSvg(input,palette);
 if(!svg)return null;
 const encoded=encodeURIComponent(svg).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
 return 'url(data:image/svg+xml,'+encoded+')';
}
