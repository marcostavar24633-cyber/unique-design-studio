export function isSimpleContour(points){
 if(!Array.isArray(points)||points.length<3||points.length>128||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<=4096)))return false;
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const on=(a,b,c)=>cross(a,b,c)===0&&c.every((v,k)=>v>=Math.min(a[k],b[k])&&v<=Math.max(a[k],b[k]));
 const intersects=(a,b,c,d)=>on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)||(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0);
 const n=points.length;
 for(let i=0;i<n;i++){const a=points[i],b=points[(i+1)%n];if(a[0]===b[0]&&a[1]===b[1])return false;
 const prev=points[(i+n-1)%n];if(cross(prev,a,b)===0&&(prev[0]-a[0])*(b[0]-a[0])+(prev[1]-a[1])*(b[1]-a[1])>0)return false;
 for(let j=i+1;j<n;j++){if(j===i+1||(i===0&&j===n-1))continue;if(intersects(a,b,points[j],points[(j+1)%n]))return false;}}
 return true;
}
