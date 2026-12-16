// Shared by editor and HTML player. Input objects have passed validateScene.
export function sceneGeometry(THREE,o){
 switch(o.geometry){
  case 'box':return new THREE.BoxGeometry(1,1,1);
  case 'sphere':return new THREE.SphereGeometry(.5,32,24);
  case 'torus':return new THREE.TorusGeometry(.4,.15,16,32);
  case 'cone':return new THREE.ConeGeometry(.5,1,32);
  case 'cylinder':return new THREE.CylinderGeometry(.5,.5,1,32);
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
   const geometry=new THREE.ExtrudeGeometry(shape,{depth:o.depth,bevelEnabled:false,steps:1});
   geometry.center();
   return geometry;
  }
  default:throw new Error('Unsupported scene geometry');
 }
}
