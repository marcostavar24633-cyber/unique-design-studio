// Both snapshots come from the scene validator. Preserve the live orbit camera
// during edits, including undo back to the first history entry.
export function syncSceneRenderer(renderer,{scene,length}){
 const current=renderer.getScene();
 if(length===1||current.objects.length!==scene.objects.length||current.background!==scene.background||JSON.stringify(current.look)!==JSON.stringify(scene.look)){
  return renderer.setScene(scene);
 }
 for(const [index,object] of scene.objects.entries()){
  if(JSON.stringify(current.objects[index])===JSON.stringify(object))continue;
  // Clearing a preset must also remove the previous physical material.
  if(JSON.stringify(current.objects[index].deformations)!==JSON.stringify(object.deformations))return renderer.setScene(scene);
  let updated;
  try{updated=renderer.updateObject(index,{...object,physical:object.physical,bevelRadius:object.bevelRadius,bevelSegments:object.bevelSegments},{notify:false});}catch{updated=false;}
  if(!updated){
   return renderer.setScene(scene);
  }
 }
 return true;
}
