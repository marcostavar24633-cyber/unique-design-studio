import {validateScene} from './ai-scene.js';
export function mountInteractiveScene(container,input,{THREE,OrbitControls}={}){
 const checked=validateScene(input);
 if(!checked.valid||!container||!THREE||!OrbitControls)return null;
 let renderer,controls,observer,disposed=false;
 const geometries=[],materials=[];
 const dispose=()=>{if(disposed)return;disposed=true;observer?.disconnect();renderer?.setAnimationLoop(null);controls?.dispose();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());renderer?.dispose();renderer?.domElement.removeEventListener('webglcontextlost',onLost);renderer?.domElement.remove();};
 const onLost=event=>{event.preventDefault();dispose();};
 try{
 const data=checked.scene,scene=new THREE.Scene();
 scene.background=new THREE.Color(data.background);
 const camera=new THREE.PerspectiveCamera(45,1,.1,100);
 camera.position.set(...data.camera);
 renderer=new THREE.WebGLRenderer({antialias:true});
 renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,2));
 const factories={box:()=>new THREE.BoxGeometry(1,1,1),sphere:()=>new THREE.SphereGeometry(.5,32,24),torus:()=>new THREE.TorusGeometry(.4,.15,16,32),cone:()=>new THREE.ConeGeometry(.5,1,32)};
 for(const o of data.objects){
  const g=factories[o.geometry]();geometries.push(g);
  const m=new THREE.MeshStandardMaterial({color:o.color,roughness:o.roughness,metalness:o.metalness});materials.push(m);
  const mesh=new THREE.Mesh(g,m);mesh.position.set(...o.position);mesh.rotation.set(...o.rotation);mesh.scale.setScalar(o.scale);scene.add(mesh);
 }
 scene.add(new THREE.HemisphereLight(0xffffff,0x444444,2));
 const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(5,8,6);scene.add(light);
 controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=false;controls.enablePan=false;controls.minDistance=2;controls.maxDistance=40;
 const render=()=>{if(!disposed)renderer.render(scene,camera);};
 const resize=()=>{if(disposed)return;const w=Math.max(1,container.clientWidth),h=Math.max(1,container.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(Math.min(w,2048),Math.min(h,2048),false);render();};
 controls.update();
 controls.addEventListener('change',render);
 renderer.domElement.addEventListener('webglcontextlost',onLost);
 renderer.domElement.style.cssText='width:100%;height:100%;display:block;touch-action:none';
 renderer.domElement.setAttribute('aria-label','Interactive decorative 3D scene');
 container.appendChild(renderer.domElement);
 observer=new ResizeObserver(resize);observer.observe(container);resize();
 return {dispose};
 }catch{dispose();return null;}
}
