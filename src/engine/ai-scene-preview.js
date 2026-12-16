import {validateScene} from './ai-scene.js';
export function renderSceneFallback(input,{thumbnail=false}={}){
 const checked=validateScene(input);
 if(!checked.valid)throw new Error('Invalid scene');
 const {camera,background,objects}=checked.scene;
 const norm=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
 const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const forward=norm(camera.map(x=>-x));
 const right=norm(cross(forward,Math.abs(forward[1])>.99?[0,0,1]:[0,1,0]));
 const up=cross(right,forward);
 const projected=objects.map(o=>{
 const delta=o.position.map((x,i)=>x-camera[i]);
 const depth=dot(delta,forward);
 if(depth<.5)return null;
 // Match the 45 degree camera and unit-diameter primitives in the editor thumbnails.
 const k=(thumbnail?160/Math.tan(Math.PI/8):180)/depth;
 const radius=thumbnail&&o.geometry!=='extrusion' ? .5 : 1;
 return {...o,depth,x:240+dot(delta,right)*k,y:160-dot(delta,up)*k,r:Math.min(180,o.scale*k*radius)};
 }).filter(Boolean).sort((a,b)=>b.depth-a.depth);
 const body=projected.map(o=>{
 const {x,y,r,color}=o;
 if(o.geometry==='extrusion'){
  if(o.holes?.length){
   const path=[o.profile,...o.holes].map(ring=>'M '+ring.map(([px,py])=>[px*r,py*r].join(',')).join(' L ')+' Z').join(' ');
   return '<path fill-rule="evenodd" d="'+path+'" transform="translate('+x+' '+y+') rotate('+(-o.rotation[2]*180/Math.PI)+')" fill="'+color+'"/>';
  }
  const points=o.profile.map(([px,py])=>[px*r,py*r].join(',')).join(' ');
  return '<polygon points="'+points+'" transform="translate('+x+' '+y+') rotate('+(-o.rotation[2]*180/Math.PI)+')" fill="'+color+'"/>';
 }
 if(o.geometry==='sphere')return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"/>';
 if(o.geometry==='torus')return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="none" stroke="'+color+'" stroke-width="'+r*.45+'"/>';
 if(o.geometry==='knot')return '<path d="M '+(x-r)+' '+y+' C '+(x-r)+' '+(y-r*1.6)+' '+(x+r)+' '+(y+r*1.6)+' '+(x+r)+' '+y+' C '+(x+r)+' '+(y-r*1.6)+' '+(x-r)+' '+(y+r*1.6)+' '+(x-r)+' '+y+' Z" fill="none" stroke="'+color+'" stroke-width="'+r*.32+'" stroke-linecap="round"/>';
 if(o.geometry==='octahedron')return '<path d="M '+x+' '+(y-r)+' L '+(x+r)+' '+y+' L '+x+' '+(y+r)+' L '+(x-r)+' '+y+' Z" fill="'+color+'"/><path d="M '+x+' '+(y-r)+' L '+x+' '+(y+r)+' L '+(x+r)+' '+y+' Z" fill="#ffffff" opacity=".2"/>';
 if(o.geometry==='cylinder')return '<rect x="'+(x-r)+'" y="'+(y-r*.7)+'" width="'+2*r+'" height="'+1.4*r+'" fill="'+color+'"/><ellipse cx="'+x+'" cy="'+(y-r*.7)+'" rx="'+r+'" ry="'+r*.3+'" fill="'+color+'" stroke="#ffffff" stroke-opacity=".3"/><ellipse cx="'+x+'" cy="'+(y+r*.7)+'" rx="'+r+'" ry="'+r*.3+'" fill="'+color+'"/>';
 if(o.geometry==='cone')return '<path d="M '+x+' '+(y-r)+' L '+(x+r)+' '+(y+r)+' L '+(x-r)+' '+(y+r)+' Z" fill="'+color+'"/>';
 return '<rect x="'+(x-r)+'" y="'+(y-r)+'" width="'+2*r+'" height="'+2*r+'" fill="'+color+'"/>';
 }).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320" aria-hidden="true"><rect width="480" height="320" fill="'+background+'"/>'+body+'</svg>';
}
