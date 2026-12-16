import {validateScene} from './ai-scene.js';
import {renderSceneFallback} from './ai-scene-preview.js';
import {mountSceneEnvironment} from './ai-scene-environment.js';
import {sceneLightingProfile} from './ai-scene-lighting.js';
import {sceneGeometry} from './scene-geometry.js';

// Export only this fixed player and validated scene data. No provider code is executed.
function scenePlayer(data,geometryFor,environmentFor,light){
 const root=document.querySelector('[data-uds-player]');
 const box=root.querySelector('div'),toggle=root.querySelector('button'),status=root.querySelector('span');
 const fallback=box.querySelector('svg');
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
  let renderer,environment,observer;
  const meshes=[];
  release=()=>{
   observer?.disconnect();
   for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose();}
   environment?.dispose();
   renderer?.dispose();
   renderer?.domElement.remove();
  };
  try{
   const [T,{RoomEnvironment}]=await Promise.all([import('three'),import('three/addons/environments/RoomEnvironment.js')]);
   if(ticket!==revision)return;
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.1,100);
   scene.background=new T.Color(data.background);
   camera.position.set(...data.camera);
   camera.lookAt(0,0,0);
   renderer=new T.WebGLRenderer({antialias:true});
   renderer.toneMapping=T.ACESFilmicToneMapping;
   environment=environmentFor(T,renderer,scene,RoomEnvironment);
   scene.add(new T.HemisphereLight(0xffffff,0x444444,light.ambient));
   for(const [color,power,position] of [[light.keyColor,light.key,[5,8,6]],[light.fillColor,light.fill,[-5,2,4]],[light.rimColor,light.rim,[0,4,-6]]]){
    const lamp=new T.DirectionalLight(color,power);
    lamp.position.set(...position);
    scene.add(lamp);
   }
   const group=new T.Group();
   scene.add(group);
   for(const o of data.objects){
    const material=new T.MeshPhysicalMaterial({color:o.color,roughness:o.roughness,metalness:o.metalness,...o.physical,transparent:(o.physical?.opacity??1)<1});
    const mesh=new T.Mesh(geometryFor(T,o),material);
    meshes.push(mesh);
    mesh.position.set(...o.position);
    mesh.rotation.set(...o.rotation);
    mesh.scale.setScalar(o.scale);
    group.add(mesh);
   }
   const canvas=renderer.domElement;
   canvas.tabIndex=0;
   canvas.setAttribute('aria-label','Вращение сцены мышью, пальцем или клавишами со стрелками');
   canvas.style.cssText='display:block;width:100%;height:100%;touch-action:pan-y';
   const render=()=>{if(ticket===revision)renderer.render(scene,camera);};
   function resize(){
    if(ticket!==revision)return;
    const w=Math.max(1,box.clientWidth),h=Math.max(1,box.clientHeight);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,w<650?1:1.5,1600/Math.max(w,h)));
    renderer.setSize(w,h,false);
    render();
   }
   let drag;
   canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
   };
   canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    group.rotation.y+=(e.clientX-drag.x)*.012;
    group.rotation.x+=(e.clientY-drag.y)*.012;
    drag.x=e.clientX;drag.y=e.clientY;render();
   };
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
   status.textContent='Вращайте мышью, пальцем или стрелками.';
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

export function scenePlayerMarkup(input){
 const {valid,scene}=validateScene(input);
 if(!valid)throw new TypeError('Invalid scene');
 const data=JSON.stringify(scene).replaceAll('<','\\u003c');
 const code='('+scenePlayer.toString()+')('+data+','+sceneGeometry.toString()+','+mountSceneEnvironment.toString()+','+JSON.stringify(sceneLightingProfile('studio'))+');';
 return '<section data-uds-player aria-label="Объёмная композиция" style="max-width:960px;margin:1.5rem auto;text-align:center">'+
  '<div style="width:100%;aspect-ratio:3/2">'+renderSceneFallback(scene,{thumbnail:true}).replace('<svg ','<svg style="width:100%;height:100%;display:block" ')+'</div>'+
  '<button type="button" hidden style="cursor:pointer;padding:12px 20px;margin:12px;border:0;border-radius:8px;background:#1a2740;color:white">Открыть в 3D</button>'+
  '<span role="status" style="font:14px system-ui"></span></section>'+
  '<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/"}}</script>'+
  '<script type="module">'+code+'</script>';
}
