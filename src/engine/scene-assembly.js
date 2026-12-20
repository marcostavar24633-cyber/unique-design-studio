import {validateScene} from './ai-scene.js';

// Bounded declarative hierarchy, compiled to the existing flat 3D scene schema.
const identity=[0,0,0,1],origin=[0,0,0];
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const vec3=(v,min,max)=>Array.isArray(v)&&v.length===3&&[0,1,2].every(i=>Object.hasOwn(v,i)&&finite(v[i],min,max));
const nameOk=v=>typeof v==='string'&&v.length<=64&&!/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(v);
const multiply=(a,b)=>[
 a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],
 a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
 a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],
 a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]
];
function quaternion([x,y,z]){
 const a=Math.sin(x/2),b=Math.sin(y/2),c=Math.sin(z/2);
 const d=Math.cos(x/2),e=Math.cos(y/2),f=Math.cos(z/2);
 return [a*e*f+d*b*c,d*b*f-a*e*c,d*e*c+a*b*f,d*e*f-a*b*c];
}
function euler([x,y,z,w]){
 const m13=2*(x*z+y*w),m23=2*(y*z-x*w),m33=1-2*(x*x+y*y);
 const m12=2*(x*y-z*w),m11=1-2*(y*y+z*z);
 const m32=2*(y*z+x*w),m22=1-2*(x*x+z*z);
 const ry=Math.asin(Math.max(-1,Math.min(1,m13)));
 const angles=Math.abs(m13)<.9999999?[Math.atan2(-m23,m33),ry,Math.atan2(-m12,m11)]:[Math.atan2(m32,m22),ry,0];
 return angles.map(v=>v===0?0:v);
}
function rotate([x,y,z],[qx,qy,qz,qw]){
 const uv=[qy*z-qz*y,qz*x-qx*z,qx*y-qy*x];
 const uuv=[qy*uv[2]-qz*uv[1],qz*uv[0]-qx*uv[2],qx*uv[1]-qy*uv[0]];
 return [x+2*(qw*uv[0]+uuv[0]),y+2*(qw*uv[1]+uuv[1]),z+2*(qw*uv[2]+uuv[2])];
}
const bad=()=>({valid:false,scene:null,error:'invalid-assembly'});

/**
 * Flatten transform-only groups and renderable child nodes into existing scene objects.
 * No runtime graph or executable input is retained in the output.
 */
export function compileSceneAssembly(input,{maxObjects=24,maxDepth=5}={}){
 if(!input||typeof input!=='object'||!Array.isArray(input.assemblies)||!input.assemblies.length||
  !Number.isInteger(maxObjects)||maxObjects<1||maxObjects>24||
  !Number.isInteger(maxDepth)||maxDepth<1||maxDepth>8)return bad();
 if(input.objects!==undefined&&!Array.isArray(input.objects))return bad();
 const output=Array.isArray(input.objects)?[...input.objects]:[];
 if(output.length>maxObjects||input.assemblies.length>maxObjects)return bad();
 const active=new Set();
 let nodes=0;
 function walk(node,parent,depth){
  if(!node||typeof node!=='object'||Array.isArray(node)||active.has(node)||depth>maxDepth||++nodes>64)return false;
  active.add(node);
  const pos=node.position??origin,rot=node.rotation??origin,scale=node.scale??1;
  if(!vec3(pos,-10,10)||!vec3(rot,-7,7)||!finite(scale,.1,5)||
   (node.part!==undefined&&!nameOk(node.part)))return false;
  if(node.geometry===undefined&&node.deformations!==undefined)return false;
  const name=node.part?.trim()||parent.part;
  const q=multiply(parent.q,quaternion(rot));
  const shifted=rotate(pos.map(v=>v*parent.scale),parent.q);
  const worldPos=parent.position.map((v,i)=>v+shifted[i]);
  const worldScale=scale*parent.scale;
  if(node.geometry!==undefined){
   if(output.length>=maxObjects||!finite(worldScale,.1,5)||!vec3(worldPos,-10,10))return false;
   const material={...parent.material};
   for(const key of ['color','roughness','metalness','physical','relief','profile','holes','depth','bevelRadius','bevelSegments','deformations','materialPreset']){
    if(Object.hasOwn(node,key))material[key]=node[key];
   }
   const part={geometry:node.geometry,position:worldPos,rotation:euler(q),scale:worldScale,...material,...(name?{part:name}:{})};
   output.push(part);
  }
  if(node.children!==undefined){
   if(!Array.isArray(node.children)||node.children.length>24)return false;
   const material={...parent.material};
   for(const key of ['color','roughness','metalness','physical'])if(Object.hasOwn(node,key))material[key]=node[key];
   for(const child of node.children)if(!walk(child,{q,position:worldPos,scale:worldScale,part:name,material},depth+1))return false;
  }
  active.delete(node);
  return node.geometry!==undefined||node.children?.length>0;
 }
 const parent={q:identity,position:origin,scale:1,part:undefined,material:{color:'#7189ff',roughness:.45,metalness:.15}};
 for(const root of input.assemblies)if(!walk(root,parent,1))return bad();
 const validated=validateScene({background:input.background,camera:input.camera,look:input.look,objects:output});
 return validated.valid?{...validated,source:'assembly',partCount:output.length,assemblyCount:input.assemblies.length}:bad();
}
