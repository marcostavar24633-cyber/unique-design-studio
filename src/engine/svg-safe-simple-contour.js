 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const on=(a,b,c)=>Math.abs(cross(a,b,c))<1e-9&&c[0]>=Math.min(a[0],b[0])-1e-9&&c[0]<=Math.max(a[0],b[0])+1e-9&&c[1]>=Math.min(a[1],b[1])-1e-9&&c[1]<=Math.max(a[1],b[1])+1e-9;
 const intersects=(a,b,c,d)=>on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)||(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0);
export function isSafeSimpleSvgContour(points){
 if(!Array.isArray(points)||points.length<3||points.length>128||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=4096)))return false;
 const n=points.length;
 for(let i=0;i<n;i++){
  const a=points[i],b=points[(i+1)%n],prev=points[(i+n-1)%n];
  if(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-9)return false;
  if(Math.abs(cross(prev,a,b))<1e-9&&(prev[0]-a[0])*(b[0]-a[0])+(prev[1]-a[1])*(b[1]-a[1])>1e-9)return false;
  for(let j=i+1;j<n;j++){if(j===i+1||(i===0&&j===n-1))continue;if(intersects(a,b,points[j],points[(j+1)%n]))return false;}
 }
 const area=points.reduce((sum,p,i)=>{const q=points[(i+1)%n];return sum+p[0]*q[1]-q[0]*p[1]},0);
 return Math.abs(area)>1e-8;
}

function contains(ring,[x,y]){
 let inside=false;
 for(let i=0;i<ring.length;i++){
  const [ax,ay]=ring[i],[bx,by]=ring[(i+1)%ring.length];
  if((ay>y)!==(by>y)&&x<ax+(y-ay)*(bx-ax)/(by-ay))inside=!inside;
 }
 return inside;
}

function boundariesMeet(a,b){
 return a.some((p,i)=>b.some((q,j)=>intersects(p,a[(i+1)%a.length],q,b[(j+1)%b.length])));
}

// Only one level of cutouts is supported. Touching edges are ambiguous for triangulation.
export function validCutouts(outer,holes){
 if(!Array.isArray(holes)||holes.length>4)return false;
 let count=outer.length;
 for(const [i,hole] of holes.entries()){
  if(!Array.isArray(hole)||(count+=hole.length)>64)return false;
  if(!Array.from(hole).every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])))return false;
  if(!isSafeSimpleSvgContour(hole)||!contains(outer,hole[0])||boundariesMeet(outer,hole))return false;
  for(const other of holes.slice(0,i)){
   if(boundariesMeet(other,hole)||contains(other,hole[0])||contains(hole,other[0]))return false;
  }
 }
 return true;
}
