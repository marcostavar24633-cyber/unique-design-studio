import {sceneImportMap} from '../src/engine/scene-player.js';
import {license,payload} from './three-runtime.js';

// Only embed the pinned local runtime. Never fetch code from a project URL.
export async function embedSceneRuntime(html){
 if(!html.includes(sceneImportMap))throw new Error('Missing 3D player');
 const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const module=new Blob([await new Response(stream).arrayBuffer()],{type:'text/javascript'});
 if(html.includes('data-uds-transition-player')){
  const probe=URL.createObjectURL(module);
  try{
   const runtime=await import(probe);
   for(const name of ['AmbientLight','OrthographicCamera','MeshStandardMaterial','DoubleSide']){
    if(runtime[name]===undefined)throw new Error('Offline transition runtime requires rebuild');
   }
  }finally{URL.revokeObjectURL(probe);}
 }
 const url=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(reader.error);
  reader.readAsDataURL(module);
 });
 const map='<script type="importmap">'+JSON.stringify({imports:{three:url}})+'</script>';
 return html.replace(sceneImportMap,()=>'<!-- Three.js 0.180.0\n'+license+'-->\n'+map);
}
