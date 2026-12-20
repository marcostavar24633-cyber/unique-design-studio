import {deformVertices} from './scene-deformation.js';
import {surfacePoint} from './scene-surface.js';
// Shared by editor and HTML player. Input objects have passed validateScene.
export function baseSceneGeometry(THREE,o,compact=false){
 switch(o.geometry){
  case 'droplet':
  case 'spindle':
  case 'blob':{
   const ribbed=o.geometry==='spindle';
   const sides=ribbed?(compact?48:96):(compact?24:32),rows=compact?16:(ribbed?40:24);
   const points=surfacePoint(o,-Math.PI/2,0),indices=[];
   const at=(row,i)=>row===0?0:row===rows?1+(rows-1)*sides:1+(row-1)*sides+i%sides;
   for(let j=0;j<rows;j++){
    for(let i=0;i<sides;i++){
     if(j)points.push(...surfacePoint(o,Math.PI*(j/rows-.5),2*Math.PI*i/sides));
     const a=at(j,i),b=at(j+1,i),c=at(j+1,i+1),d=at(j,i+1);
     if(j<rows-1)indices.push(a,b,c);
     if(j>0)indices.push(a,c,d);
    }
   }
   points.push(...surfacePoint(o,Math.PI/2,0));
   const g=new THREE.BufferGeometry();
   g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
   g.setIndex(indices);
   g.computeVertexNormals();
   return g;
  }
  case 'box':{
   const radius=o.bevelRadius;
   if(!radius)return o.deformations?.length?new THREE.BoxGeometry(1,1,1,8,24,8):new THREE.BoxGeometry(1,1,1);
   // Each face has a flat center and two border strips per axis. Map the
   // strips onto the circumscribed cylinders and corner spheres of the core.
   const border=Math.min(o.bevelSegments??3,compact?3:8);
   const flat=o.deformations?.length?(compact?8:16):1;
   const count=flat+2*border,half=.5-radius;
   const g=new THREE.BoxGeometry(1,1,1,count,count,count);
   const p=g.getAttribute('position').array,n=g.getAttribute('normal').array;
   for(let i=0;i<p.length;i+=3){
    for(let k=i;k<i+3;k++){
     const step=Math.round((p[k]+.5)*count)-border;
     const inner=Math.max(0,Math.min(flat,step));
     p[k]=half*(2*inner/flat-1);
     n[k]=step-inner;
    }
    const length=Math.hypot(n[i],n[i+1],n[i+2]);
    for(let k=i;k<i+3;k++){
     n[k]/=length;
     p[k]+=radius*n[k];
    }
   }
   return g;
  }
  case 'sphere':return new THREE.SphereGeometry(.5,32,24);
  case 'torus':return new THREE.TorusGeometry(.4,.15,16,32);
  case 'cone':return new THREE.ConeGeometry(.5,1,32,o.deformations?.length?24:1);
  case 'cylinder':return new THREE.CylinderGeometry(.5,.5,1,32,o.deformations?.length?24:1);
  case 'octahedron':return new THREE.OctahedronGeometry(.65);
  case 'knot':return new THREE.TorusKnotGeometry(.36,.12,96,12,2,3);
  case 'extrusion':{
   const trace=(path,points)=>{
    path.moveTo(...points[0]);
    for(const point of points.slice(1))path.lineTo(...point);
    path.closePath();
    return path;
   };
   const signed=ring=>ring.reduce((sum,[x,y],i)=>{
    const [u,v]=ring[(i+1)%ring.length];
    return sum+x*v-y*u;
   },0);
   const shape=trace(new THREE.Shape(),o.profile);
   for(const ring of o.holes??[]){
    const points=signed(ring)*signed(o.profile)>0?[...ring].reverse():ring;
    shape.holes.push(trace(new THREE.Path(),points));
   }
   // Inset the caps so the wall follows the authored outline.
   const r=o.bevelRadius??0;
   const geometry=new THREE.ExtrudeGeometry(shape,{
    depth:o.depth-2*r,steps:o.deformations?.length?12:1,bevelEnabled:r>0,
    ...(r?{bevelOffset:-r,bevelSize:r,bevelThickness:r,bevelSegments:Math.min(o.bevelSegments??3,compact?3:8)}:{})
   });
   geometry.center();
   return geometry;
  }
  default:throw new Error('Unsupported scene geometry');
 }
}

export function sceneGeometry(THREE,o,compact=false){
 const g=baseSceneGeometry(THREE,o,compact);
 if(!o.deformations?.length)return g;
 try{
  const position=g.getAttribute('position');
  position.array.set(deformVertices(position.array,o.deformations));
  position.needsUpdate=true;
  g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  return g;
 }catch(error){g.dispose();throw error;}
}
