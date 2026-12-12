export function sampleClosedContour(commands,segments=8){
 if(!Array.isArray(commands)||commands.length<3||commands.length>128||!Number.isInteger(segments)||segments<2||segments>16)return null;
 const points=[];let current;
 for(let i=0;i<commands.length;i++){
 const c=commands[i];if(!Array.isArray(c))return null;
 const [op,...v]=c;const count={M:2,L:2,Q:4,C:6,Z:0};
 if(!Object.hasOwn(count,op)||v.length!==count[op]||!v.every(x=>Number.isFinite(x)&&Math.abs(x)<=4096))return null;
 if(i===0&&op!=='M'||i>0&&op==='M'||op==='Z'&&i!==commands.length-1)return null;
 if(op==='Z'){if(points.length>1&&points[0].every((x,k)=>x===points.at(-1)[k]))points.pop();return points.length>=3?points:null;}
 if(op==='M'||op==='L'){current=v;points.push(v);}
 else{const start=current;for(let j=1;j<=segments;j++){const t=j/segments,u=1-t;points.push([0,1].map(k=>op==='Q'?u*u*start[k]+2*u*t*v[k]+t*t*v[k+2]:u*u*u*start[k]+3*u*u*t*v[k]+3*u*t*t*v[k+2]+t*t*t*v[k+4]));}current=v.slice(-2);}
 if(points.length>128)return null;
 }
 return null;
}
