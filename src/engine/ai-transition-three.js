import {transitionMesh} from './ai-transition-geometry.js';

// The caller supplies the existing Three.js runtime; no additional CDN dependency.
export function createTransitionGeometry(THREE,settings,options={}){
  const mesh=transitionMesh(settings,options);
  if(!mesh)return null;
  let geometry;
  try{
    geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(mesh.vertices,3));
    geometry.setIndex(mesh.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }catch{
    geometry?.dispose();
    return null;
  }
}
