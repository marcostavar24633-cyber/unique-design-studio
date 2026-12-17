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

/** Vertex colors follow the section gradient; the mesh is lit by the host scene. */
export function createTransitionSurface(THREE,settings,{mobile=false,from='#ffffff',to='#ffffff'}={}){
  if(!/^#[0-9a-f]{6}$/i.test(from)||!/^#[0-9a-f]{6}$/i.test(to))return null;
  const geometry=createTransitionGeometry(THREE,settings,{mobile});
  if(!geometry)return null;
  let material;
  try{
    const a=new THREE.Color(from),b=new THREE.Color(to);
    const positions=geometry.getAttribute('position'),colors=[];
    for(let i=0;i<positions.count;i++){
      const v=Math.max(0,Math.min(1,(positions.getY(i)+1)/2));
      const t=v*v*(3-2*v);
      const c=a.clone().lerp(b,t);
      colors.push(c.r,c.g,c.b);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.75,metalness:0,side:THREE.DoubleSide});
    return new THREE.Mesh(geometry,material);
  }catch{
    material?.dispose();
    geometry.dispose();
    return null;
  }
}
