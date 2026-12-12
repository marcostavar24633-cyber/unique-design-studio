export function applySceneExposure(renderer,value){
 if(!renderer||typeof value!=='number'||!Number.isFinite(value)||value<.25||value>3)return false;
 renderer.toneMappingExposure=value;
 return true;
}
