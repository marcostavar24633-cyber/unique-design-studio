// Pure local-space deformation, independent of Three.js and rendering.
export function deformVertices(vertices, operations=[]){
 if(!Array.isArray(vertices)&&!(ArrayBuffer.isView(vertices)&&Number.isInteger(vertices.length)))throw new TypeError('Invalid vertices');
 if(vertices.length%3||vertices.length>300000||!Array.isArray(operations)||operations.length>8)throw new RangeError('Geometry budget exceeded');
 const limits={twist:Math.PI,bend:1,taper:.8,wave:.5};
 const ops=Array.from(operations,op=>{
  if(!op||!Object.hasOwn(limits,op.type)||typeof op.amount!=='number'||!Number.isFinite(op.amount)||Math.abs(op.amount)>limits[op.type])throw new RangeError('Invalid deformation');
  return {type:op.type,amount:op.amount};
 });
 const result=Array.from(vertices);
 for(let i=0;i<result.length;i+=3){
  let x=result[i],y=result[i+1],z=result[i+2];
  if(![x,y,z].every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=10))throw new RangeError('Invalid coordinate');
  for(const {type,amount:a} of ops){
   if(type==='twist'){const t=a*y,c=Math.cos(t),s=Math.sin(t);[x,z]=[x*c-z*s,x*s+z*c];}
   else if(type==='bend')x+=a*y*y;
   else if(type==='taper'){const k=1+a*Math.max(-1,Math.min(1,y));x*=k;z*=k;}
   else if(type==='wave')x+=a*Math.sin(Math.PI*2*y);
   if(![x,y,z].every(v=>Number.isFinite(v)&&Math.abs(v)<=100))throw new RangeError('Deformation bounds exceeded');
  }
  result[i]=x===0?0:x;result[i+1]=y===0?0:y;result[i+2]=z===0?0:z;
 }
 return result;
}
