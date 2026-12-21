import {deformVertices} from './scene-deformation.js';
import {sceneFramingPlanes} from './ai-scene-framing.js';
import {validateScene} from './ai-scene.js';
import {renderSceneFallback} from './ai-scene-preview.js';
import {mountSceneEnvironment} from './ai-scene-environment.js';
import {sceneLightingProfile} from './ai-scene-lighting.js';
import {surfacePoint} from './scene-surface.js';
import {sceneGeometry,baseSceneGeometry} from './scene-geometry.js';

import {configureSceneShadows} from './ai-scene-shadows.js';
import {mountScenePostprocessing} from './ai-scene-postprocessing.js';

// A single user-requested revolution. Sample elapsed time, not frame count,
// so slower devices finish at the authored orientation without drifting.
export function sceneTurn(rotation,render,compact,done,clock=window){
 const origin=rotation.y,interval=1000/(compact?24:48);
 let start,last=-Infinity,frame,active=true;
 function tick(now){
  if(!active)return;
  start??=now;
  const t=Math.min(1,(now-start)/6000);
  if(t===1||now-last>=interval-.5){
   last=now;
   rotation.y=t===1?origin:origin+Math.PI*2*t*t*(3-2*t);
   render();
  }
  if(!active)return;
  if(t===1){active=false;done();}
  else frame=clock.requestAnimationFrame(tick);
 }
 frame=clock.requestAnimationFrame(tick);
 return ()=>{active=false;clock.cancelAnimationFrame(frame);};
}

// Export only this fixed player and validated scene data. No provider code is executed.
export function sceneMotionOffset(motion,elapsedMs){
 const active=Math.max(0,elapsedMs-(motion.delay??0)*1000);
 return Math.sin(active*Math.PI*2/(motion.period*1000))*motion.amplitude;
}

function scenePlayer(data,geometryFor,environmentFor,light,shadowsFor,postprocess,turn,motionOffset,framingPlanes,autoplay){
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
  let renderer,environment,observer,pipeline,releaseMotion;
  const compact=box.clientWidth<650||navigator.connection?.saveData||navigator.deviceMemory<=2;
  const lights=[];
  const meshes=[];
  release=()=>{
   highlight=()=>{};
   releaseMotion?.();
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
   group.updateMatrixWorld(true);
   const inverseView=camera.quaternion.clone().invert();
   const point=camera.position.clone();
   const framingPoints=meshes.flatMap((mesh,index)=>{
    const o=data.objects[index];
    mesh.geometry.computeBoundingBox();
    const {min,max}=mesh.geometry.boundingBox;
    const points=[];
    for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
     const motion=o.motion;
     // Changing one Euler angle by a bounds the vertex displacement by
     // the chord of a rotation through a, even with other authored angles.
     const padding=!motion?0:motion.type==='float'?motion.amplitude:
      2*Math.hypot(x,y,z)*o.scale*Math.sin(motion.amplitude/2);
     points.push([...point.set(x,y,z).applyMatrix4(mesh.matrixWorld).applyQuaternion(inverseView).toArray(),padding]);
    }
    return points;
   });
   const authoredDistance=Math.hypot(...data.camera);
   // A conservative rotation envelope around the authored look target, including motion.
   const orbitRadius=Math.max(...framingPoints.map(([x,y,z,padding])=>Math.hypot(x,y,z)+padding));
   let authoredView=true;
   function frameAuthoredView(){
    const {distance,farthest}=framingPlanes(framingPoints,camera);
    const halfAngle=Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect)*.90);
    const orbitDistance=autoplay?orbitRadius/Math.sin(halfAngle)+camera.near:0;
    const fitted=Math.max(authoredDistance,distance,orbitDistance);
    camera.position.set(...data.camera).multiplyScalar(fitted/authoredDistance);
    camera.far=Math.max(100,fitted+farthest+1,fitted+orbitRadius+1);
    camera.lookAt(0,0,0);
   }
   shadowsFor(T,renderer,lights,meshes,compact?'economy':'balanced');
   if(effects)pipeline=postprocess({...effects,renderer,scene,camera,Vector2:T.Vector2,bloomStrength:bloom});
   const canvas=renderer.domElement;
   canvas.tabIndex=0;
   canvas.setAttribute('aria-label',autoplay?'Автоматически вращающаяся 3D-сцена. Нажмите или пробел для паузы и возобновления. Стрелки — ракурс, Escape — остановка.':'Вращение сцены мышью, пальцем или клавишами со стрелками. Home — исходный ракурс, Escape — остановка');
   if(autoplay){canvas.setAttribute('role','button');canvas.setAttribute('aria-pressed','false');canvas.title='Нажмите для паузы или продолжения';}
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
    if(authoredView)frameAuthoredView();
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,compact||w<650?1:1.5,(compact?1000:1600)/Math.max(w,h)));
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
   const reduce=matchMedia('(prefers-reduced-motion: reduce)');
   const spin=document.createElement('button'),reset=document.createElement('button');
   const zoomIn=document.createElement('button'),zoomOut=document.createElement('button');
   zoomIn.textContent='Приблизить';zoomOut.textContent='Отдалить';
   let zoom=1;
   function setZoom(value){zoom=Math.max(.65,Math.min(1.8,value));camera.zoom=zoom;camera.updateProjectionMatrix();zoomIn.disabled=zoom>=1.8;zoomOut.disabled=zoom<=.65;render();}
   zoomIn.onclick=()=>setZoom(zoom*1.2);
   zoomOut.onclick=()=>setZoom(zoom/1.2);
   for(const button of [spin,reset,zoomIn,zoomOut]){
    button.type='button';
    button.style.cssText=toggle.style.cssText;
    button.style.minHeight='44px';
   }
   reset.textContent='Исходный ракурс';
   const fit=document.createElement('button');
   fit.type='button';fit.style.cssText=toggle.style.cssText;fit.style.minHeight='44px';
   fit.textContent='Вписать в экран';
   let cameraFrame=null;
   const cameraTarget=camera.position.clone().set(0,0,0);
   function cancelCamera(){if(cameraFrame!==null)cancelAnimationFrame(cameraFrame);cameraFrame=null;}
   fit.onclick=()=>{
    authoredView=false;
    stopObjects();
    setZoom(1);
    cancelCamera();
    pause();
    group.updateMatrixWorld(true);
    const min=cameraTarget.clone().set(Infinity,Infinity,Infinity),max=cameraTarget.clone().set(-Infinity,-Infinity,-Infinity);
    const point=cameraTarget.clone();
    for(const mesh of meshes){
     mesh.geometry.computeBoundingBox();
     const bounds=mesh.geometry.boundingBox;
     if(!bounds||bounds.isEmpty())continue;
     for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
      point.set(x,y,z).applyMatrix4(mesh.matrixWorld);min.min(point);max.max(point);
     }
    }
    if(!Number.isFinite(min.x)||!Number.isFinite(max.x))return;
    const sphere={center:min.clone().add(max).multiplyScalar(.5),radius:min.distanceTo(max)*.5};
    const halfVertical=camera.fov*Math.PI/360;
    const halfHorizontal=Math.atan(Math.tan(halfVertical)*camera.aspect);
    const distance=Math.max(2,sphere.radius/Math.sin(Math.min(halfVertical,halfHorizontal)))*1.12;
    camera.far=Math.max(100,distance+sphere.radius*2);camera.updateProjectionMatrix();
    const direction=cameraTarget.clone().set(...data.camera).normalize();
    const destination=sphere.center.clone().addScaledVector(direction,distance);
    if(reduce.matches){camera.position.copy(destination);cameraTarget.copy(sphere.center);camera.lookAt(cameraTarget);render();return;}
    const origin=camera.position.clone(),targetOrigin=cameraTarget.clone();
    let start,last=-Infinity;
    function step(now){
     start??=now;
     const t=Math.min(1,(now-start)/650),e=t*t*(3-2*t);
     if(t===1||now-last>=1000/(compact?24:48)-.5){
      last=now;
      camera.position.copy(origin).lerp(destination,e);
      cameraTarget.copy(targetOrigin).lerp(sphere.center,e);
      camera.lookAt(cameraTarget);render();
     }
     cameraFrame=t<1?requestAnimationFrame(step):null;
    }
    cameraFrame=requestAnimationFrame(step);
   };

   let cancelTurn=null;
   function idle(){
    cancelTurn=null;
    spin.textContent=reduce.matches?'Повернуть на 45°':'Обзор 360°';
   }
   function pause(){
    cancelCamera();
    cancelTurn?.();
    idle();
   }
   function resetView(){
    pause();
    group.rotation.set(0,0,0);
    authoredView=true;
    cameraTarget.set(0,0,0);
    frameAuthoredView();
    setZoom(1);
   }
   spin.onclick=()=>{
    if(cancelTurn){pause();return;}
    cancelCamera();
    stopObjects();
    if(reduce.matches){
     group.rotation.y+=Math.PI/4;
     render();
     return;
    }
    spin.textContent='Остановить обзор';
    cancelTurn=turn(group.rotation,render,compact||box.clientWidth<650,idle);
   };
   reset.onclick=()=>{stopObjects();resetView();};
   const animated=data.objects.map((o,i)=>({o,mesh:meshes[i]})).filter(({o})=>o.motion);
   const motionButton=document.createElement('button');
   motionButton.type='button';motionButton.style.cssText=toggle.style.cssText;
   motionButton.textContent='Запустить анимацию';
   let motionFrame=null,motionStart=null,motionLast=-Infinity,motionVisible=!autoplay,autoPaused=false,autoElapsed=0,autoLast=null;
   function suspendAuto(){
    if(motionFrame!==null)cancelAnimationFrame(motionFrame);
    motionFrame=null;autoLast=null;motionLast=-Infinity;
   }
   function syncAuto(){
    if(!autoplay)return;
    canvas.setAttribute('aria-pressed',String(autoPaused));
    if(autoPaused||reduce.matches||document.hidden||!motionVisible){suspendAuto();return;}
    if(motionFrame===null)motionFrame=requestAnimationFrame(animateObjects);
   }
   function stopObjects(){
    if(motionFrame!==null)cancelAnimationFrame(motionFrame);
    motionFrame=null;motionStart=null;motionLast=-Infinity;autoLast=null;autoElapsed=0;
    for(const {o,mesh} of animated){mesh.position.set(...o.position);mesh.rotation.set(...o.rotation);}
    motionButton.textContent='Запустить анимацию';
   }
   function animateObjects(now){
    motionStart??=now;
    if(autoplay){
     const dt=autoLast===null?0:Math.min(100,Math.max(0,now-autoLast));
     autoLast=now;autoElapsed+=dt;
     group.rotation.y=(group.rotation.y+dt*Math.PI*2/18000)%(Math.PI*2);
    }
    if(now-motionLast>=1000/(compact?24:48)-.5){
     motionLast=now;
     for(const {o,mesh} of animated){
      const m=o.motion,i=['x','y','z'].indexOf(m.axis);
      const offset=motionOffset(m,autoplay?autoElapsed:now-motionStart);
      if(m.type==='float')mesh.position[m.axis]=o.position[i]+offset;
      else mesh.rotation[m.axis]=o.rotation[i]+offset;
     }
     render();
    }
    motionFrame=requestAnimationFrame(animateObjects);
   }
   motionButton.disabled=reduce.matches;
   motionButton.onclick=()=>{
    if(motionFrame!==null){stopObjects();render();return;}
    if(reduce.matches||document.hidden||!motionVisible)return;
    pause();motionButton.textContent='Остановить анимацию';
    motionFrame=requestAnimationFrame(animateObjects);
   };
   if(!autoplay&&animated.length)toggle.after(motionButton);
   const stopObjectMotion=()=>{stopObjects();motionButton.disabled=reduce.matches||!motionVisible;render();};

   const visibility=()=>{if(autoplay){syncAuto();return;}if(document.hidden){pause();stopObjectMotion();}};
   const viewport=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    motionVisible=Boolean(entries.at(-1)?.isIntersecting);
    if(autoplay){syncAuto();return;}
    if(!motionVisible){pause();stopObjectMotion();}
    else motionButton.disabled=reduce.matches;
   }):null;
   releaseMotion=()=>{
    pause();stopObjects();motionButton.remove();
    reduce.removeEventListener('change',autoplay?syncAuto:stopObjectMotion);
    viewport?.disconnect();
    document.removeEventListener('visibilitychange',visibility);
    reduce.removeEventListener('change',pause);
    spin.remove();reset.remove();zoomIn.remove();zoomOut.remove();fit.remove();
   };
   idle();
   viewport?.observe(canvas);
   document.addEventListener('visibilitychange',visibility);
   reduce.addEventListener('change',pause);
   if(!autoplay)toggle.after(spin,reset,zoomIn,zoomOut,fit);
   reduce.addEventListener('change',autoplay?syncAuto:stopObjectMotion);
   // Handle two-finger zoom separately from single-pointer rotation.
   let pinch=null;
   const distance=touches=>Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY);
   canvas.addEventListener('touchstart',e=>{
    if(e.touches.length!==2){pinch=null;return;}
    const span=distance(e.touches);
    if(span<8)return;
    pause();if(autoplay){autoPaused=true;syncAuto();}drag=null;
    pinch={span,zoom};
    if(e.cancelable)e.preventDefault();
   },{passive:false});
   canvas.addEventListener('touchmove',e=>{
    if(!pinch||e.touches.length!==2)return;
    if(e.cancelable)e.preventDefault();
    setZoom(pinch.zoom*distance(e.touches)/pinch.span);
   },{passive:false});
   canvas.addEventListener('touchend',()=>{pinch=null;drag=null;});
   canvas.addEventListener('touchcancel',()=>{pinch=null;drag=null;});
   let drag;
   canvas.onpointerdown=e=>{
    if(!e.isPrimary){drag=null;return;}
    if(e.button!==0)return;
    pause();
    const wasPaused=autoPaused;
    if(autoplay){autoPaused=true;syncAuto();}
    canvas.setPointerCapture(e.pointerId);
    drag={moved:false,id:e.pointerId,x:e.clientX,y:e.clientY,wasPaused};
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
    const wasPaused=drag.wasPaused;
    drag=null;
    if(tap&&parts.size)pick(e);
    if(tap&&autoplay){autoPaused=!wasPaused;syncAuto();}
   };
   canvas.onpointercancel=()=>{drag=null;};
   canvas.onlostpointercapture=()=>{drag=null;};
   canvas.onkeydown=e=>{
    if(autoplay&&(e.key===' '||e.key==='Enter')){e.preventDefault();autoPaused=!autoPaused;syncAuto();return;}
    if(e.key==='Home'){e.preventDefault();if(autoplay)autoPaused=true;stopObjects();resetView();syncAuto();return;}
    if(e.key==='Escape'){pause();if(autoplay){autoPaused=true;syncAuto();}else stopObjects();render();return;}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    pause();if(autoplay){autoPaused=true;syncAuto();}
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
   status.textContent=autoplay?'':'Вращайте мышью, пальцем или стрелками.'+(parts.size?' Нажмите на деталь для выбора.':'');
   if(autoplay){if(!viewport)motionVisible=true;syncAuto();}
   else canvas.focus({preventScroll:true});
  }catch{
   if(ticket!==revision)return;
   stop();
   status.textContent='3D недоступно. Показан рисунок.';
  }
 }
 let initialObserver;
 if(autoplay){
  if(typeof IntersectionObserver==='function'){
   initialObserver=new IntersectionObserver(entries=>{
    if(!entries.some(entry=>entry.isIntersecting))return;
    initialObserver.disconnect();start();
   });
   initialObserver.observe(box);
  }else start();
 }else{
  toggle.hidden=false;
  toggle.onclick=()=>release?stop():start();
 }
 window.addEventListener('pagehide',()=>{initialObserver?.disconnect();stop();});
}

export const sceneImportMap='<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/"}}</script>';

export function scenePlayerMarkup(input,{autoplay=false}={}){
 const {valid,scene}=validateScene(input);
 if(!valid)throw new TypeError('Invalid scene');
 const data=JSON.stringify(scene).replaceAll('<','\\u003c');
 const geometry='(()=>{const surfacePoint='+surfacePoint.toString()+';const deformVertices='+deformVertices.toString()+';const baseSceneGeometry='+baseSceneGeometry.toString()+';return '+sceneGeometry.toString()+'})()';
 const light=JSON.stringify(sceneLightingProfile(scene.look?.lighting));
 const args=[data,geometry,mountSceneEnvironment.toString(),light,configureSceneShadows.toString(),mountScenePostprocessing.toString(),sceneTurn.toString(),sceneMotionOffset.toString(),sceneFramingPlanes.toString(),autoplay===true];
 const code='('+scenePlayer.toString()+')('+args.join(',')+');';
 return '<section data-uds-player'+(autoplay?' data-uds-autoplay':'')+' aria-label="Объёмная композиция" style="max-width:960px;margin:1.5rem auto;text-align:center">'+
  '<div style="width:100%;aspect-ratio:3/2">'+renderSceneFallback(scene,{thumbnail:true}).replace('<svg ','<svg style="width:100%;height:100%;display:block" ')+'</div>'+
  '<button type="button" hidden style="'+(autoplay?'display:none;':'')+'cursor:pointer;padding:12px 20px;margin:12px;border:0;border-radius:8px;background:#1a2740;color:white">Открыть в 3D</button>'+
  '<span role="status" style="font:14px system-ui"></span></section>'+
  sceneImportMap+
  '<script type="module">'+code+'</script>';
}
