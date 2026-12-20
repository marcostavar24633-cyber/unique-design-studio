export function configureSceneShadows(THREE,renderer,lights,meshes,quality='balanced'){
 const enabled=quality!=='economy'&&!!renderer.shadowMap;
 if(renderer.shadowMap){renderer.shadowMap.enabled=enabled;if(THREE.PCFSoftShadowMap!==undefined)renderer.shadowMap.type=THREE.PCFSoftShadowMap;}
 for(const mesh of meshes){mesh.castShadow=enabled;mesh.receiveShadow=enabled;}
 for(const [index,light] of lights.entries()){
  if(!light.shadow)continue;
  light.castShadow=enabled&&index===1;
  if(!light.castShadow)continue;
  const size=quality==='cinematic'?2048:1024;
  if(light.shadow.mapSize.x!==size||light.shadow.mapSize.y!==size){light.shadow.map?.dispose();light.shadow.map=null;light.shadow.mapSize.set(size,size);}
  light.shadow.bias=-.0002;light.shadow.normalBias=.025;
  const camera=light.shadow.camera;
  if(camera){camera.left=-12;camera.right=12;camera.top=12;camera.bottom=-12;camera.near=.1;camera.far=40;camera.updateProjectionMatrix();}
 }
 return enabled;
}
