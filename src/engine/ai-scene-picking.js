export function attachScenePicking({renderer,camera,scene,THREE,onSelect}={}){
 if(!renderer?.domElement||!camera||!scene||!THREE?.Raycaster||!THREE?.Vector2||typeof onSelect!=='function')return null;
 const canvas=renderer.domElement,raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
 let disposed=false;
 const handle=event=>{
  if(disposed)return;
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  pointer.x=((event.clientX-rect.left)/rect.width)*2-1;
  pointer.y=-((event.clientY-rect.top)/rect.height)*2+1;
  raycaster.setFromCamera(pointer,camera);
  const hits=raycaster.intersectObjects(scene.children,true);
  const hit=hits.find(item=>item.object?.userData?.sceneObjectIndex!==undefined);
  onSelect(hit?hit.object.userData.sceneObjectIndex:null,hit?.object??null);
 };
 canvas.addEventListener('pointerup',handle);
 return {dispose(){if(disposed)return;disposed=true;canvas.removeEventListener('pointerup',handle);}};
}
