import {previewEnvironment} from './scene-hdri.js';
import {mountScenePostprocessing} from './ai-scene-postprocessing.js';
import {configureSceneShadows} from './ai-scene-shadows.js';
import {applySceneExposure} from './ai-scene-exposure.js';
import {scenePixelRatio} from './ai-scene-quality.js';
import {mountSceneEnvironment} from './ai-scene-environment.js';
import {createPhysicalSceneMaterial} from './ai-scene-physical-materials.js';
import {createSceneLights} from './ai-scene-lighting.js';
import {validateScene} from './ai-scene.js';
import {createPolygonExtrusion} from './ai-svg-extrusion.js';
import {editSceneObject} from './ai-scene-editor.js';
export function mountInteractiveScene(container,input,{THREE,OrbitControls,RoomEnvironment,postprocessing,lightingProfile='studio',quality='cinematic',onSelect=()=>{},onSceneChange=()=>{}}={}){
 const checked=validateScene(input);
 if(!checked.valid||!container||!THREE||!OrbitControls)return null;
 let render,renderer,controls,observer,environment,hdr,pipeline,lights=[],disposed=false,selectedIndex=null,drag=null;
 let onPointerDown,onPointerMove,onPointerUp,onPointerCancel;
 const geometries=[],materials=[],meshes=[];
 const dispose=()=>{if(disposed)return;disposed=true;observer?.disconnect();renderer?.setAnimationLoop(null);controls?.removeEventListener?.('change',render);controls?.dispose();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());lights.forEach(light=>light.shadow?.dispose?.());pipeline?.dispose();hdr?.reset();environment?.dispose();renderer?.dispose();renderer?.domElement.removeEventListener('webglcontextlost',onLost);if(onPointerDown)renderer?.domElement.removeEventListener('pointerdown',onPointerDown);if(onPointerMove)renderer?.domElement.removeEventListener('pointermove',onPointerMove);if(onPointerUp)renderer?.domElement.removeEventListener('pointerup',onPointerUp);if(onPointerCancel)renderer?.domElement.removeEventListener('pointercancel',onPointerCancel);renderer?.domElement.remove();};
 const onLost=event=>{event.preventDefault();dispose();};
 try{
 const data=checked.scene,scene=new THREE.Scene(),raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
 scene.background=new THREE.Color(data.background);
 const camera=new THREE.PerspectiveCamera(45,1,.1,100);
 camera.position.set(...data.camera);
 renderer=new THREE.WebGLRenderer({antialias:true});
 environment=mountSceneEnvironment(THREE,renderer,scene,RoomEnvironment);
 hdr=previewEnvironment(THREE,renderer,scene);
 renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,2));
 if(THREE.ACESFilmicToneMapping!==undefined)renderer.toneMapping=THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1;
 const factories={extrusion:o=>createPolygonExtrusion(THREE,o.profile,o.depth,o.holes),box:()=>new THREE.BoxGeometry(1,1,1),sphere:()=>new THREE.SphereGeometry(.5,32,24),torus:()=>new THREE.TorusGeometry(.4,.15,16,32),cone:()=>new THREE.ConeGeometry(.5,1,32),cylinder:()=>new THREE.CylinderGeometry(.5,.5,1,32),octahedron:()=>new THREE.OctahedronGeometry(.65),knot:()=>new THREE.TorusKnotGeometry(.36,.12,96,12,2,3)};
 for(const o of data.objects){
  const g=factories[o.geometry](o);geometries.push(g);
  const m=createPhysicalSceneMaterial(THREE,o);materials.push(m);
  const mesh=new THREE.Mesh(g,m);mesh.position.set(...o.position);mesh.rotation.set(...o.rotation);mesh.scale.setScalar(o.scale);scene.add(mesh);meshes.push(mesh);
 }
 lights=createSceneLights(THREE,lightingProfile);for(const light of lights)scene.add(light);configureSceneShadows(THREE,renderer,lights,meshes,quality);
 controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=false;controls.enablePan=false;controls.minDistance=2;controls.maxDistance=40;
 let bloomStrength=0;
 const rebuildPipeline=()=>{pipeline?.dispose();pipeline=bloomStrength>0?mountScenePostprocessing({...postprocessing,renderer,scene,camera,Vector2:THREE.Vector2,quality,bloomStrength}):null;};
 render=()=>{if(!disposed){if(pipeline)pipeline.render();else renderer.render(scene,camera);}};
 const updatePointer=event=>{const rect=renderer.domElement.getBoundingClientRect();if(!rect.width||!rect.height)return false;pointer.x=((event.clientX-rect.left)/rect.width)*2-1;pointer.y=-((event.clientY-rect.top)/rect.height)*2+1;raycaster.setFromCamera(pointer,camera);return true;};
 const highlight=()=>meshes.forEach((mesh,i)=>{if(mesh.material.emissive)mesh.material.emissive.setHex(i===selectedIndex?0x333333:0x000000);});
 onPointerDown=event=>{if(disposed||event.button!==0||!updatePointer(event))return;const hit=raycaster.intersectObjects(meshes,false)[0];selectedIndex=hit?meshes.indexOf(hit.object):null;highlight();onSelect(selectedIndex);if(selectedIndex!==null&&THREE.Plane&&THREE.Vector3){const normal=new THREE.Vector3();camera.getWorldDirection(normal);const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(normal,meshes[selectedIndex].position);const point=new THREE.Vector3();if(raycaster.ray.intersectPlane(plane,point)){drag={index:selectedIndex,plane,offset:meshes[selectedIndex].position.clone().sub(point),pointerId:event.pointerId};renderer.domElement.setPointerCapture?.(event.pointerId);controls.enabled=false;}}render();};
 onPointerMove=event=>{if(disposed||!drag||event.pointerId!==drag.pointerId||!updatePointer(event))return;const point=new THREE.Vector3();if(!raycaster.ray.intersectPlane(drag.plane,point))return;const position=point.add(drag.offset);const mesh=meshes[drag.index];mesh.position.set(Math.max(-10,Math.min(10,position.x)),Math.max(-10,Math.min(10,position.y)),Math.max(-10,Math.min(10,position.z)));render();};
 const finishDrag=event=>{if(!drag||event.pointerId!==drag.pointerId)return;const mesh=meshes[drag.index];onSceneChange({index:drag.index,position:[mesh.position.x,mesh.position.y,mesh.position.z]});drag=null;controls.enabled=true;};
 onPointerUp=event=>finishDrag(event);
 onPointerCancel=event=>finishDrag(event);
 const resize=()=>{if(disposed)return;const w=Math.max(1,container.clientWidth),h=Math.max(1,container.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setPixelRatio(scenePixelRatio(w,h,globalThis.devicePixelRatio,quality));renderer.setSize(w,h,false);pipeline?.resize(w,h,scenePixelRatio(w,h,globalThis.devicePixelRatio,quality));render();};
 controls.update();
 controls.addEventListener('change',render);
 renderer.domElement.addEventListener('webglcontextlost',onLost);renderer.domElement.addEventListener('pointerdown',onPointerDown);renderer.domElement.addEventListener('pointermove',onPointerMove);renderer.domElement.addEventListener('pointerup',onPointerUp);renderer.domElement.addEventListener('pointercancel',onPointerCancel);
 renderer.domElement.style.cssText='width:100%;height:100%;display:block;touch-action:none';
 renderer.domElement.setAttribute('aria-label','Interactive decorative 3D scene');
 container.appendChild(renderer.domElement);
 observer=new ResizeObserver(resize);observer.observe(container);resize();
 return {dispose,
  setEnvironment(buffer,compact=false){
   if(disposed||!hdr.set(buffer,compact))return false;
   render();
   return true;
  },
  resetEnvironment(){
   if(disposed)return false;
   hdr.reset();
   render();
   return true;
  },
  setBloom(value){if(disposed||!Number.isFinite(value)||value<0||value>1)return false;bloomStrength=value;if(pipeline&&value>0){pipeline.setBloom(value);render();return true;}rebuildPipeline();resize();return true;},setExposure(value){if(disposed||!applySceneExposure(renderer,value))return false;render();return true;},setQuality(name){if(disposed||!['economy','balanced','cinematic'].includes(name))return false;quality=name;rebuildPipeline();configureSceneShadows(THREE,renderer,lights,meshes,quality);resize();return true;},setLightingProfile(name){if(disposed)return false;let next;try{next=createSceneLights(THREE,name);}catch{return false;}lights.forEach(light=>{scene.remove(light);light.shadow?.dispose?.();});lights=next;lights.forEach(light=>scene.add(light));configureSceneShadows(THREE,renderer,lights,meshes,quality);render();return true;},getSelectedIndex:()=>selectedIndex,updateObject:(index,patch,{notify=true}={})=>{if(disposed)return false;const current={background:data.background,camera:data.camera,objects:meshes.map((mesh,i)=>({...data.objects[i],position:[mesh.position.x,mesh.position.y,mesh.position.z],rotation:[mesh.rotation.x,mesh.rotation.y,mesh.rotation.z],scale:mesh.scale.x}))};const result=editSceneObject(current,index,patch);if(!result.valid)return false;const o=result.scene.objects[index],mesh=meshes[index];if(o.geometry!==data.objects[index].geometry||o.depth!==data.objects[index].depth||JSON.stringify(o.holes)!==JSON.stringify(data.objects[index].holes)||JSON.stringify(o.profile)!==JSON.stringify(data.objects[index].profile)){const nextGeometry=factories[o.geometry](o);const previous=mesh.geometry,slot=geometries.indexOf(previous);previous.dispose();mesh.geometry=nextGeometry;if(slot>=0)geometries[slot]=nextGeometry;else geometries.push(nextGeometry);}mesh.position.set(...o.position);mesh.rotation.set(...o.rotation);mesh.scale.setScalar(o.scale);if(JSON.stringify(o.physical)!==JSON.stringify(data.objects[index].physical)){const nextMaterial=createPhysicalSceneMaterial(THREE,o),previous=mesh.material,slot=materials.indexOf(previous);mesh.material=nextMaterial;previous.dispose();if(slot>=0)materials[slot]=nextMaterial;else materials.push(nextMaterial);highlight();}mesh.material.color.set(o.color);mesh.material.roughness=o.roughness;mesh.material.metalness=o.metalness;data.objects[index]=o;if(notify)onSceneChange({index,object:{...o}});render();return true;},setScene(nextInput){if(disposed)return false;const next=validateScene(nextInput);if(!next.valid)return false;const objects=next.scene.objects;if(objects.length!==meshes.length){meshes.forEach(mesh=>{scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();});meshes.splice(0);geometries.splice(0);materials.splice(0);for(const o of objects){const g=factories[o.geometry](o);geometries.push(g);const m=createPhysicalSceneMaterial(THREE,o);materials.push(m);const mesh=new THREE.Mesh(g,m);mesh.position.set(...o.position);mesh.rotation.set(...o.rotation);mesh.scale.setScalar(o.scale);scene.add(mesh);meshes.push(mesh);}}else objects.forEach((o,i)=>this.updateObject(i,{...o,physical:o.physical},{notify:false}));data.background=next.scene.background;data.camera=next.scene.camera;data.objects=objects.map(o=>({...o,position:[...o.position],rotation:[...o.rotation]}));configureSceneShadows(THREE,renderer,lights,meshes,quality);scene.background=new THREE.Color(data.background);camera.position.set(...data.camera);controls.enabled=true;controls.update();selectedIndex=null;drag=null;highlight();onSelect(null);render();return true;},clearSelection:()=>{if(disposed)return;selectedIndex=null;highlight();onSelect(null);render();},getScene:()=>({background:data.background,camera:[camera.position.x,camera.position.y,camera.position.z],objects:meshes.map((mesh,i)=>({...data.objects[i],position:[mesh.position.x,mesh.position.y,mesh.position.z]}))})};
 }catch{dispose();return null;}
}
