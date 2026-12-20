const finite=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=4096;
export function sampleSafeClosedSvgContour(commands,segments=8){
 if(!Array.isArray(commands)||commands.length<3||commands.length>128||!Number.isInteger(segments)||segments<2||segments>16)return null;
 const points=[];let current=null,closed=false;
 for(let i=0;i<commands.length;i++){
  const c=commands[i];if(!Array.isArray(c)||!c.length)return null;
  const [op,...v]=c,arity={M:2,L:2,Q:4,C:6,Z:0}[op];
  if(arity===undefined||v.length!==arity||v.some(x=>!finite(x)))return null;
  if(i===0&&op!=='M'||i>0&&op==='M'||closed)return null;
  if(op==='Z'){if(i!==commands.length-1||points.length<3)return null;closed=true;continue;}
  if(op==='M'||op==='L'){current=[v[0],v[1]];points.push(current);continue;}
  const start=current;if(!start)return null;
  const end=op==='Q'?[v[2],v[3]]:[v[4],v[5]];
  for(let j=1;j<=segments;j++){
   const t=j/segments,u=1-t;
   const point=op==='Q'?[0,1].map(k=>u*u*start[k]+2*u*t*v[k]+t*t*end[k]):[0,1].map(k=>u*u*u*start[k]+3*u*u*t*v[k]+3*u*t*t*v[k+2]+t*t*t*end[k]);
   points.push(point);
   if(points.length>128)return null;
  }
  current=end;
 }
 if(!closed||points.length<3)return null;
 if(points[0][0]===points.at(-1)[0]&&points[0][1]===points.at(-1)[1])points.pop();
 return points.length>=3&&points.length<=128?points:null;
}
