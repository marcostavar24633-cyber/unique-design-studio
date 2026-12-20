import {validateScene} from './ai-scene.js';
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>a.map(v=>v/Math.hypot(...a));
// Conservative center-only diagnostic, not a rendered visibility or mesh bounds test.
export function reviewSceneFraming(input,{aspect=1}={}){
 const {valid,scene}=validateScene(input);
 if(!valid||!Number.isFinite(aspect)||aspect<=0)return {valid:false,issues:[]};
 const forward=unit(scene.camera.map(v=>-v));
 const up=Math.abs(forward[1])>.99?[0,0,1]:[0,1,0];
 const right=unit(cross(forward,up)),vertical=cross(right,forward);
 const tangent=Math.tan(Math.PI/8);
 const issues=[];
 scene.objects.forEach((o,index)=>{
  const relative=o.position.map((v,i)=>v-scene.camera[i]);
  const depth=dot(relative,forward);
  if(depth<=0){issues.push({index,kind:'behind-camera'});return;}
  const x=dot(relative,right)/(depth*tangent*aspect);
  const y=dot(relative,vertical)/(depth*tangent);
  if(Math.abs(x)>1||Math.abs(y)>1)issues.push({index,kind:'center-outside-frame'});
 });
 return {valid:true,issues};
}

// Points are relative to the look target in camera axes, with +z toward
// the camera. Padding bounds the displacement of each point during motion.
export function sceneFramingPlanes(points,{aspect,near=.1,fov=45,fill=.90}){
 const vertical=Math.tan(fov*Math.PI/360)*fill;
 const horizontal=vertical*Math.max(.01,aspect);
 let distance=0,farthest=0;
 for(const [x,y,z,padding=0] of points){
  distance=Math.max(distance,z+padding+near,
   z+padding+(Math.abs(x)+padding)/horizontal,
   z+padding+(Math.abs(y)+padding)/vertical);
  farthest=Math.max(farthest,padding-z);
 }
 return {distance,farthest};
}
