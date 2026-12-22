import {validateScene} from '../src/engine/ai-scene.js';
import {sceneGeometry} from '../src/engine/scene-geometry.js';
import {createPhysicalSceneMaterial} from '../src/engine/ai-scene-physical-materials.js';
import {createSceneLights} from '../src/engine/ai-scene-lighting.js';
import {mountSceneEnvironment} from '../src/engine/ai-scene-environment.js';
import {sceneMotionOffset} from '../src/engine/scene-player.js';

const width=192,height=128;
const difference=(a,b,i)=>Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
// Compare rendered pixels with the actual empty renderer background; no assumptions
// about color space, material opacity or tone mapping. Sampled views are not FPS evidence.
export function assessOrbitPixels(background,frames,w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<4||h<4||w*h>256*256||
  !Array.isArray(frames)||frames.length!==4||background?.length!==w*h*4||
  frames.some(f=>f?.length!==background.length))return null;
 const n=w*h;const metrics=frames.map((pixels,index)=>{
  let occupied=0,edge=0,changed=0,union=0;
  const previous=frames[(index+3)%4];
  for(let pixel=0;pixel<n;pixel++){
   const i=pixel*4,x=pixel%w,y=Math.floor(pixel/w);
   const visible=difference(pixels,background,i)>12,wasVisible=difference(previous,background,i)>12;
   if(visible){occupied++;if(x<1||y<1||x>=w-1||y>=h-1)edge++;}
   if(visible||wasVisible){union++;if(difference(pixels,previous,i)>12)changed++;}
  }
  return {angle:index*90,coverage:occupied/n,edgePixels:edge,change:union?changed/union:0};
 });
 const issues=[];
 const empty=metrics.filter(m=>m.coverage<.005).map(m=>m.angle);
 const clipped=metrics.filter(m=>m.edgePixels>2).map(m=>m.angle);
 const small=metrics.filter(m=>m.coverage>=.005&&m.coverage<.03).map(m=>m.angle);
 const list=angles=>angles.map(a=>a+'°').join(', ');
 if(empty.length)issues.push({severity:'high',message:'3D: объект почти не различим на ракурсах '+list(empty)+'. Проверьте освещение, контраст и масштаб.'});
 if(clipped.length)issues.push({severity:'high',message:'3D: объект касается границы кадра на ракурсах '+list(clipped)+'. Проверьте запас кадрирования.'});
 if(small.length)issues.push({severity:'medium',message:'3D: слишком малая видимая площадь на ракурсах '+list(small)+'. Проверьте размер фокусного объекта.'});
 if(!empty.length&&metrics.every(m=>m.change<.05))issues.push({severity:'medium',message:'3D: четыре ракурса почти не различаются. Проверьте, достаточно ли выразительны силуэт, глубина и материал при вращении.'});
 return {method:'sampled-webgl-angles',motionQualityVerified:false,metrics,issues};
}
async function loadRuntime(){
 const {payload}=await import('./three-runtime.js');
 const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const url=URL.createObjectURL(new Blob([await new Response(stream).arrayBuffer()],{type:'text/javascript'}));
 try{return await import(url);}finally{URL.revokeObjectURL(url);}
}
// A fixed local diagnostic renderer. No remote URLs, no model request, no capture
// of the user's screen. Effects such as bloom and continuous frame timing are not measured.
export async function auditSceneOrbit(input,{active=()=>true,runtime=loadRuntime}={}){
 const checked=validateScene(input);
 if(!checked.valid||!active())return null;
 let renderer,environment;const geometries=[],materials=[];
 try{
  const T=await runtime();if(!active())return null;
  const data=checked.scene,scene=new T.Scene(),group=new T.Group();
  scene.background=new T.Color(data.background);scene.add(group);
  renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(1);renderer.setSize(width,height,false);
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=data.look?.exposure??1;
  renderer.transmissionResolutionScale=.5;
  environment=mountSceneEnvironment(T,renderer,scene,T.RoomEnvironment);
  scene.add(...createSceneLights(T,data.look?.lighting??'studio'));
  let radius=0;
  const meshes=data.objects.map(o=>{
   const g=sceneGeometry(T,o,true);geometries.push(g);g.computeBoundingSphere();
   const material=createPhysicalSceneMaterial(T,o);materials.push(material);
   const mesh=new T.Mesh(g,material);mesh.position.set(...o.position);mesh.rotation.set(...o.rotation);mesh.scale.setScalar(o.scale);group.add(mesh);
   const sphere=g.boundingSphere;
   // A conservative full-rotation radius, with a bound on local floating motion.
   radius=Math.max(radius,Math.hypot(...o.position)+(sphere.center.length()+sphere.radius)*o.scale+(o.motion?.type==='float'?o.motion.amplitude:0));
   return mesh;
  });
  const camera=new T.PerspectiveCamera(45,width/height,.1,100);
  const fitted=Math.max(Math.hypot(...data.camera),radius/Math.sin(Math.atan(Math.tan(Math.PI/8)*.9))+.1);
  camera.position.set(...data.camera).normalize().multiplyScalar(fitted);
  camera.far=Math.max(100,fitted+radius+1);camera.lookAt(0,0,0);camera.updateProjectionMatrix();
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return null;
  const capture=()=>{renderer.render(scene,camera);ctx.clearRect(0,0,width,height);ctx.drawImage(renderer.domElement,0,0);return ctx.getImageData(0,0,width,height).data;};
  group.visible=false;const background=capture();group.visible=true;
  const frames=[];
  for(let i=0;i<4;i++){
   if(!active()||renderer.getContext().isContextLost())return null;
   group.rotation.y=i*Math.PI/2;
   data.objects.forEach((o,j)=>{
    if(!o.motion)return;
    const mesh=meshes[j],axis=o.motion.axis,slot=['x','y','z'].indexOf(axis),offset=sceneMotionOffset(o.motion,i*4500);
    if(o.motion.type==='float')mesh.position[axis]=o.position[slot]+offset;
    else mesh.rotation[axis]=o.rotation[slot]+offset;
   });
   frames.push(capture());
   // Give cancellation and rendering work an opportunity to complete.
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  return active()?assessOrbitPixels(background,frames,width,height):null;
 }catch{return null;}
 finally{for(const g of geometries)g.dispose();for(const m of materials)m.dispose();environment?.dispose();renderer?.dispose();renderer?.forceContextLoss?.();}
}
