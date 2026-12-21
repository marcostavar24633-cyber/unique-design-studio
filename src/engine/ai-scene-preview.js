import {surfaceNames, surfacePoint} from './scene-surface.js';
import {validateScene} from './ai-scene.js';
import {sceneLightingProfile} from './ai-scene-lighting.js';
import {mix} from './color.js';
import {hash} from './util.js';
export function renderSceneFallback(input,{thumbnail=false}={}){
 const checked=validateScene(input);
 if(!checked.valid)throw new Error('Invalid scene');
 const {camera,background,objects,look}=checked.scene;
 const norm=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
 const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const forward=norm(camera.map(x=>-x));
 const right=norm(cross(forward,Math.abs(forward[1])>.99?[0,0,1]:[0,1,0]));
 const up=cross(right,forward);
 // Approximate the same key light in the projected image. These gradients
 // are bounded vector shading, not a PBR simulation or a new WebGL context.
 const profile=sceneLightingProfile(look?.lighting??'studio');
 const exposure=look?.exposure??1;
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 const light=norm([5,8,6]);
 const lx=Math.round(clamp(50+dot(light,right)*42,12,88));
 const ly=Math.round(clamp(50-dot(light,up)*42,12,88));
 const sceneId=hash(JSON.stringify(checked.scene)).toString(36);
 const defs=[];
 const shade=(o,index,points=null)=>{
  const gloss=(1-o.roughness)*(.65+.35*o.metalness);
  const glass=o.physical?.transmission??0;
  const opacity=o.physical?.opacity??1;
  const base=mix(o.color,background,glass*.3+(1-opacity)*.35);
  const key=mix(base,profile.keyColor,clamp(.17+gloss*.43+profile.key*.035+(exposure-1)*.12+(o.physical?.clearcoat??0)*.10,.08,.84));
  const dark=mix(mix(base,profile.fillColor,.08), '#000000',clamp(.28+o.metalness*.17-profile.ambient*.07-(exposure-1)*.1,.08,.68));
  const rim=mix(base,profile.rimColor,clamp(.10+profile.rim*.08+gloss*.13,.09,.55));
  const id='uds-svg-'+sceneId+'-'+index;
  const stop=(offset,color)=>'<stop offset="'+offset+'%" stop-color="'+color+'"/>';
  const radius=Math.round(13+o.roughness*27);
  let gradientSpace='', x1=lx+'%',y1=ly+'%',x2=(100-lx)+'%',y2=(100-ly)+'%',extent='85%';
  if(points){
   // These silhouettes rotate in local user space. Use an isotropic paint
   // coordinate system and counter-rotate it about the silhouette's center;
   // objectBoundingBox rotation would distort the light on non-square shapes.
   const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
   const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
   const cx=(minX+maxX)/2,cy=(minY+maxY)/2,span=Math.max(maxX-minX,maxY-minY,.001);
   const dx=(lx-50)*span/100,dy=(ly-50)*span/100;
   const fmt=n=>String(Number(n.toFixed(4)));
   x1=fmt(cx+dx);y1=fmt(cy+dy);x2=fmt(cx-dx);y2=fmt(cy-dy);extent=fmt(span*.85);
   gradientSpace=' gradientUnits="userSpaceOnUse" gradientTransform="rotate('+fmt(o.rotation[2]*180/Math.PI)+' '+fmt(cx)+' '+fmt(cy)+')"';
  }
  if(o.geometry==='sphere'||surfaceNames.includes(o.geometry))defs.push('<radialGradient id="'+id+'"'+gradientSpace+' cx="'+x1+'" cy="'+y1+'" r="'+extent+'">'+stop(0,key)+stop(radius,base)+stop(80,dark)+stop(100,rim)+'</radialGradient>');
  else defs.push('<linearGradient id="'+id+'"'+gradientSpace+' x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'">'+stop(0,key)+stop(radius,base)+stop(76,dark)+stop(100,rim)+'</linearGradient>');
  return {paint:'url(#'+id+')',key,dark};
 };
 // Fit the static fallback using its own drawn extents. The player
 // separately fits the deformed WebGL mesh and the full motion envelope.
 const projection=thumbnail?160/Math.tan(Math.PI/8):180;
 const distance=thumbnail?objects.reduce((current,o)=>{
  const radius=o.scale*(o.geometry==='extrusion'?1:.5);
  const x=Math.abs(dot(o.position,right)),y=Math.abs(dot(o.position,up));
  return Math.max(current,.5-dot(o.position,forward),
   projection*(x+radius*1.25)/224-dot(o.position,forward),
   projection*(y+radius*1.8)/144-dot(o.position,forward));
 },Math.hypot(...camera)):Math.hypot(...camera);
 const projected=objects.map(o=>{
 const delta=o.position.map((x,i)=>x+forward[i]*distance);
 const depth=dot(delta,forward);
 if(depth<.5)return null;
 // Match the 45 degree camera and unit-diameter primitives in the editor thumbnails.
 const k=projection/depth;
 const radius=thumbnail&&o.geometry!=='extrusion' ? .5 : 1;
 return {...o,depth,x:240+dot(delta,right)*k,y:160-dot(delta,up)*k,r:Math.min(180,o.scale*k*radius)};
 }).filter(Boolean).sort((a,b)=>b.depth-a.depth);
 const body=projected.map((o,index)=>{
 const {x,y,r}=o;
 if(surfaceNames.includes(o.geometry)){
  const left=[],right=[],scale=r*(thumbnail?2:1);
  for(let j=0;j<=24;j++){
   const t=Math.PI*(j/24-.5);
   let lo=Infinity,hi=-Infinity,height;
   for(let i=0;i<32;i++){
    const angle=Math.PI*i/16;
    const [u,v,w]=surfacePoint(o,t,angle+o.rotation[1]);
    const horizontal=u*Math.cos(o.rotation[1])+w*Math.sin(o.rotation[1]);
    lo=Math.min(lo,horizontal);hi=Math.max(hi,horizontal);height=-v*scale;
   }
   left.push([lo*scale,height]);
   right.push([hi*scale,height]);
  }
  const points=left.concat(right.reverse());
  const {paint:color}=shade(o,index,points);
  return '<polygon points="'+points.map(p=>p.map(v=>v.toFixed(2)).join(',')).join(' ')+'" transform="translate('+x+' '+y+') rotate('+(-o.rotation[2]*180/Math.PI)+')" fill="'+color+'"/>';
 }
 if(o.geometry==='extrusion'){
  const {paint:color}=shade(o,index,o.profile.map(([px,py])=>[px*r,py*r]));
  if(o.holes?.length){
   const path=[o.profile,...o.holes].map(ring=>'M '+ring.map(([px,py])=>[px*r,py*r].join(',')).join(' L ')+' Z').join(' ');
   return '<path fill-rule="evenodd" d="'+path+'" transform="translate('+x+' '+y+') rotate('+(-o.rotation[2]*180/Math.PI)+')" fill="'+color+'"/>';
  }
  const points=o.profile.map(([px,py])=>[px*r,py*r].join(',')).join(' ');
  return '<polygon points="'+points+'" transform="translate('+x+' '+y+') rotate('+(-o.rotation[2]*180/Math.PI)+')" fill="'+color+'"/>';
 }
 const {paint:color,key,dark}=shade(o,index);
 if(o.geometry==='sphere')return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"/>';
 if(o.geometry==='torus')return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="none" stroke="'+color+'" stroke-width="'+r*.45+'"/>';
 if(o.geometry==='knot')return '<path d="M '+(x-r)+' '+y+' C '+(x-r)+' '+(y-r*1.6)+' '+(x+r)+' '+(y+r*1.6)+' '+(x+r)+' '+y+' C '+(x+r)+' '+(y-r*1.6)+' '+(x-r)+' '+(y+r*1.6)+' '+(x-r)+' '+y+' Z" fill="none" stroke="'+color+'" stroke-width="'+r*.32+'" stroke-linecap="round"/>';
 if(o.geometry==='octahedron')return '<path d="M '+x+' '+(y-r)+' L '+(x+r)+' '+y+' L '+x+' '+(y+r)+' L '+(x-r)+' '+y+' Z" fill="'+color+'"/><path d="M '+x+' '+(y-r)+' L '+x+' '+(y+r)+' L '+(x+r)+' '+y+' Z" fill="'+key+'" opacity=".24"/>';
 if(o.geometry==='cylinder')return '<rect x="'+(x-r)+'" y="'+(y-r*.7)+'" width="'+2*r+'" height="'+1.4*r+'" fill="'+color+'"/><ellipse cx="'+x+'" cy="'+(y-r*.7)+'" rx="'+r+'" ry="'+r*.3+'" fill="'+key+'" stroke="#ffffff" stroke-opacity=".3"/><ellipse cx="'+x+'" cy="'+(y+r*.7)+'" rx="'+r+'" ry="'+r*.3+'" fill="'+dark+'"/>';
 if(o.geometry==='cone')return '<path d="M '+x+' '+(y-r)+' L '+(x+r)+' '+(y+r)+' L '+(x-r)+' '+(y+r)+' Z" fill="'+color+'"/>';
 return '<rect x="'+(x-r)+'" y="'+(y-r)+'" width="'+2*r+'" height="'+2*r+'"'+(o.bevelRadius?' rx="'+2*r*o.bevelRadius+'"':'')+' fill="'+color+'"/>';
 }).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320" aria-hidden="true"><rect width="480" height="320" fill="'+background+'"/><defs>'+defs.join('')+'</defs>'+body+'</svg>';
}
