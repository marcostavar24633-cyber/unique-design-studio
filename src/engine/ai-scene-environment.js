// Procedural environment, no external HDRI downloads.
export function mountSceneEnvironment(THREE,renderer,scene,RoomEnvironment){
 if(!THREE.PMREMGenerator||!RoomEnvironment)return null;
 let generator,room,target,disposed=false;
 const previous=scene.environment;
 try{
  generator=new THREE.PMREMGenerator(renderer);
  room=new RoomEnvironment();
  target=generator.fromScene(room,.04);
  scene.environment=target.texture;
 }catch{
  target?.dispose();return null;
 }finally{room?.dispose();generator?.dispose();}
 return {dispose(){if(disposed)return;disposed=true;if(scene.environment===target.texture)scene.environment=previous;target.dispose();}};
}
