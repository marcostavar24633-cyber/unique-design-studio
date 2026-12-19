import {deformVertices} from './scene-deformation.js';
import {validateScene} from './ai-scene.js';
import {renderSceneFallback} from './ai-scene-preview.js';
import {mountSceneEnvironment} from './ai-scene-environment.js';
import {sceneLightingProfile} from './ai-scene-lighting.js';
import {surfacePoint} from './scene-surface.js';
import {sceneGeometry,baseSceneGeometry} from './scene-geometry.js';

import {configureSceneShadows} from './ai-scene-shadows.js';
import {mountScenePostprocessing} from './ai-scene-postprocessing.js';

// Export only this fixed player and validated scene data. No provider code is executed.
function scenePlayer(data,geometryFor,environmentFor,light,shadowsFor,postprocess){
 const root=document.querySelector('[data-uds-player]');
 const box=root.querySelector('div'),toggle=root.querySelector('button'),status=root.querySelector('span');
 const fallback=box.querySelector('svg');
 const parts=new Map();
 const panel=document.createElement('fieldset');
 const legend=document.createElement('legend');
 legend.textContent='Выберите детали';
 panel.append(legend);
 let highlight=()=>{};
 for(const {part} of data.objects){
  if(!part||parts.has(part))continue;
  const label=document.createElement('label'),input=document.createElement('input');
  label.style.cssText='display:inline-flex;align-items:center;padding:12px;overflow-wrap:anywhere;cursor:pointer';
  input.type='checkbox';
  input.onchange=()=>highlight();
  label.append(input,part);
  panel.append(label);
  parts.set(part,input);
 }
 if(parts.size)root.append(panel);
 let release=null,revision=0;
 function stop(){
  revision++;
  release?.();
  release=null;
  fallback.hidden=false;
  fallback.style.display='block';
  toggle.disabled=false;
  toggle.textContent='Открыть в 3D';
  status.textContent='';
 }
 async function start(){
  const ticket=++revision;
  toggle.disabled=true;
  status.textContent='Загрузка 3D…';
  let renderer,environment,observer,pipeline;
  const compact=box.clientWidth<650||navigator.connection?.saveData||navigator.deviceMemory<=2;
  const lights=[];
  const meshes=[];
  release=()=>{
   highlight=()=>{};
   observer?.disconnect();
   pipeline?.dispose();
   for(const lamp of lights)lamp.shadow?.dispose?.();
   for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose();}
   environment?.dispose();
   renderer?.dispose();
   renderer?.domElement.remove();
  };
  try{
   const T=await import('three');
   const {RoomEnvironment}=T.RoomEnvironment?T:await import('three/addons/environments/RoomEnvironment.js');
   if(ticket!==revision)return;
   const bloom=data.look?.bloom??0;
   const effects=!compact&&bloom>0?(T.EffectComposer?T:await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'),
    import('three/addons/postprocessing/OutputPass.js')
   ]).then(modules=>Object.assign({},...modules)).catch(()=>null)):null;
   if(ticket!==revision)return;
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.1,100);
   scene.background=new T.Color(data.background);
   camera.position.set(...data.camera);
   camera.lookAt(0,0,0);
   renderer=new T.WebGLRenderer({antialias:true});
   renderer.transmissionResolutionScale=compact ? .5 : 1;
   renderer.toneMapping=T.ACESFilmicToneMapping;
   renderer.toneMappingExposure=data.look?.exposure??1;
   environment=environmentFor(T,renderer,scene,RoomEnvironment);
   lights.push(new T.HemisphereLight(0xffffff,0x444444,light.ambient));
   for(const [color,power,position] of [[light.keyColor,light.key,[5,8,6]],[light.fillColor,light.fill,[-5,2,4]],[light.rimColor,light.rim,[0,4,-6]]]){
    const lamp=new T.DirectionalLight(color,power);
    lamp.position.set(...position);
    lights.push(lamp);
   }
   scene.add(...lights);
   const group=new T.Group();
   scene.add(group);
   for(const o of data.objects){
    const material=new T.MeshPhysicalMaterial({color:o.color,roughness:o.roughness,metalness:o.metalness,...o.physical,transparent:(o.physical?.opacity??1)<1});
    const mesh=new T.Mesh(geometryFor(T,o,compact),material);
    meshes.push(mesh);
    mesh.position.set(...o.position);
    mesh.rotation.set(...o.rotation);
    mesh.scale.setScalar(o.scale);
    group.add(mesh);
   }
   shadowsFor(T,renderer,lights,meshes,compact?'economy':'balanced');
   if(effects)pipeline=postprocess({...effects,renderer,scene,camera,Vector2:T.Vector2,bloomStrength:bloom});
   const canvas=renderer.domElement;
   canvas.tabIndex=0;
   canvas.setAttribute('aria-label','Вращение сцены мышью, пальцем или клавишами со стрелками');
   canvas.style.cssText='display:block;width:100%;height:100%;touch-action:pan-y';
   const render=()=>{if(ticket!==revision)return;
    if(pipeline){
     try{pipeline.render();return;}catch{
      pipeline.dispose();pipeline=null;renderer.setRenderTarget(null);
     }
    }
    renderer.render(scene,camera);};
   function resize(){
    if(ticket!==revision)return;
    const w=Math.max(1,box.clientWidth),h=Math.max(1,box.clientHeight);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,w<650?1:1.5,1600/Math.max(w,h)));
    renderer.setSize(w,h,false);
    pipeline?.resize(w,h,renderer.getPixelRatio());
    render();
   }
   highlight=()=>{
    meshes.forEach((mesh,i)=>{
     const active=parts.get(data.objects[i].part)?.checked;
     mesh.material.emissive.setHex(active?0x008aff:0);
    });
    render();
   };
   highlight();
   function pick(e){
    const rect=canvas.getBoundingClientRect();
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
    const hit=ray.intersectObjects(meshes,false)[0];
    const part=hit&&data.objects[meshes.indexOf(hit.object)]?.part;
    if(part){
     const input=parts.get(part);
     input.click();
     status.textContent=part+(input.checked?' — выбрано':' — выбор снят');
    }
   }
   let drag;
   canvas.onpointerdown=e=>{
    if(!e.isPrimary){drag=null;return;}
    if(e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    drag={moved:false,id:e.pointerId,x:e.clientX,y:e.clientY};
   };
   canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
    drag.moved=true;
    group.rotation.y+=(e.clientX-drag.x)*.012;
    group.rotation.x+=(e.clientY-drag.y)*.012;
    drag.x=e.clientX;drag.y=e.clientY;render();
   };
   canvas.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    const tap=!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6;
    drag=null;
    if(tap&&parts.size)pick(e);
   };
   canvas.onpointercancel=()=>{drag=null;};
   canvas.onlostpointercapture=()=>{drag=null;};
   canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    group.rotation[/Left|Right/.test(e.key)?'y':'x']+=/Left|Up/.test(e.key)?-.15:.15;
    render();
   };
   canvas.addEventListener('webglcontextlost',()=>{if(ticket===revision)stop();},{once:true});
   box.append(canvas);
   fallback.style.display='none';
   resize();
   observer=new ResizeObserver(resize);
   observer.observe(box);
   toggle.textContent='Вернуть рисунок';
   toggle.disabled=false;
   status.textContent='Вращайте мышью, пальцем или стрелками.'+(parts.size?' Нажмите на деталь для выбора.':'');
   canvas.focus({preventScroll:true});
  }catch{
   if(ticket!==revision)return;
   stop();
   status.textContent='3D недоступно. Показан рисунок.';
  }
 }
 toggle.hidden=false;
 toggle.onclick=()=>release?stop():start();
 window.addEventListener('pagehide',stop);
}

export const sceneImportMap='<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/"}}</script>';

export function scenePlayerMarkup(input){
 const {valid,scene}=validateScene(input);
 if(!valid)throw new TypeError('Invalid scene');
 const data=JSON.stringify(scene).replaceAll('<','\\u003c');
 const geometry='(()=>{const surfacePoint='+surfacePoint.toString()+';const deformVertices='+deformVertices.toString()+';const baseSceneGeometry='+baseSceneGeometry.toString()+';return '+sceneGeometry.toString()+'})()';
 const light=JSON.stringify(sceneLightingProfile(scene.look?.lighting));
 const args=[data,geometry,mountSceneEnvironment.toString(),light,configureSceneShadows.toString(),mountScenePostprocessing.toString()];
 const code='('+scenePlayer.toString()+')('+args.join(',')+');';
 return '<section data-uds-player aria-label="Объёмная композиция" style="max-width:960px;margin:1.5rem auto;text-align:center">'+
  '<div style="width:100%;aspect-ratio:3/2">'+renderSceneFallback(scene,{thumbnail:true}).replace('<svg ','<svg style="width:100%;height:100%;display:block" ')+'</div>'+
  '<button type="button" hidden style="cursor:pointer;padding:12px 20px;margin:12px;border:0;border-radius:8px;background:#1a2740;color:white">Открыть в 3D</button>'+
  '<span role="status" style="font:14px system-ui"></span></section>'+
  sceneImportMap+
  '<script type="module">'+code+'</script>';
}
