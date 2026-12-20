import {license,payload} from '../../studio/three-runtime.js';

// The ordinary HTML export runs without a server. Keep the original cover until
// four usable images are available, and retain an interactive CSS cube without WebGL.
function mountPhotos(bytes){
 const hero=document.querySelector('.hero--immersive');
 if(!hero)return;
 const images=[hero.querySelector('.hero__bg img'),...document.querySelectorAll('.gallery img')].filter(Boolean);
 const sources=[...new Set(images.map(i=>i.currentSrc||i.src))].slice(0,4);
 if(sources.length!==4)return;
 const en=document.documentElement.lang.startsWith('en');
 const stage=document.createElement('div');
 stage.className='photo-stage';
 stage.innerHTML='<div class="photo-view" tabindex="0" role="group"><div class="photo-cube"></div></div><div class="photo-tools"><button type="button">←</button><span></span><button type="button">→</button></div>';
 const view=stage.firstChild,cube=view.firstChild;
 const [prev,next]=stage.querySelectorAll('button');
 view.ariaLabel=en?'3D photographs. Drag or use arrow keys':'Фотографии в 3D. Перетащите или используйте стрелки';
 prev.ariaLabel=en?'Previous photograph':'Предыдущее фото';
 next.ariaLabel=en?'Next photograph':'Следующее фото';
 stage.querySelector('span').textContent=en?'3D  /  DRAG TO TURN':'3D  /  ПОТЯНИТЕ';
 const photos=sources.map((src,i)=>{
  const photo=new Image();
  photo.alt='';
  photo.src=src;
  photo.style.setProperty('--face',i);
  cube.append(photo);
  return photo;
 });
 const status=document.createElement('div');
 status.className='photo-caption';
 status.setAttribute('role','status');
 stage.append(status);
 const captions=sources.map(src=>images.find(i=>(i.currentSrc||i.src)===src)?.alt||'');
 let target=0;
 function announce(){
  const index=((target%4)+4)%4;
  status.textContent=(index+1)+' / 4  '+captions[index];
 }
 announce();
 let yaw=-.56,pitch=.17,draw,frame,drag;
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const paint=()=>{
  cube.style.transform='rotateX('+(-pitch)+'rad) rotateY('+yaw+'rad)';
  draw?.();
 };
 function turn(direction){
  cancelAnimationFrame(frame);
  target+=direction;
  const from=yaw,to=-target*Math.PI/2,start=performance.now();
  function step(now){
   const t=reduced.matches?1:Math.min(1,Math.max(0,(now-start)/580));
   yaw=from+(to-from)*t*t*(3-2*t);
   paint();
   if(t<1)frame=requestAnimationFrame(step);
   else announce();
  }
  step(start);
 }
 prev.onclick=()=>turn(-1);
 next.onclick=()=>turn(1);
 view.onkeydown=e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   e.preventDefault();turn(e.key==='ArrowRight'?1:-1);
  }
 };
 view.onpointerdown=e=>{
  if(e.button!==0||drag)return;
  cancelAnimationFrame(frame);
  view.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,yaw,pitch,id:e.pointerId};
 };
 view.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  yaw=drag.yaw+(e.clientX-drag.x)*.009;
  pitch=Math.max(-.48,Math.min(.48,drag.pitch+(e.clientY-drag.y)*.005));
  paint();
 };
 view.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return;
  drag=null;
  target=Math.round(-yaw/(Math.PI/2));
  announce();
 };
 Promise.all(photos.map(p=>p.decode())).then(async()=>{
  hero.append(stage);
  hero.classList.add('has-photo-stage');
  paint();
  if(!window.DecompressionStream||!window.WebGL2RenderingContext)return;
  // Cross-origin images without CORS are still usable by the CSS renderer.
  if(sources.some(s=>!s.startsWith('data:')&&new URL(s,location.href).origin!==location.origin))return;
  const stream=new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'));
  const url=URL.createObjectURL(new Blob([await new Response(stream).arrayBuffer()],{type:'text/javascript'}));
  let T;
  try{T=await import(url);}finally{URL.revokeObjectURL(url);}
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.1,30);
  camera.position.z=6.9;
  const group=new T.Group();
  scene.add(group,new T.HemisphereLight(0xfff5e1,0xa69985,2.7));
  const key=new T.DirectionalLight(0xfff1dc,2);
  key.position.set(1,5,5);
  scene.add(key);
  const brass=new T.MeshStandardMaterial({color:0xc19663,metalness:.45,roughness:.36});
  const dark=new T.MeshStandardMaterial({color:0x26221e,roughness:.5});
  group.add(new T.Mesh(new T.BoxGeometry(1.95,2.53,1.95),dark));
  for(const y of [-1.27,1.27]){
   const edge=new T.Mesh(new T.BoxGeometry(2.04,.034,2.04),brass);
   edge.position.y=y;group.add(edge);
  }
  photos.forEach((photo,i)=>{
   const face=new T.Group();
   face.rotation.y=i*Math.PI/2;
   const panel=new T.Mesh(new T.BoxGeometry(1.97,2.48,.06),brass);
   panel.position.z=1;
   const texture=new T.Texture(photo);
   texture.colorSpace=T.SRGBColorSpace;
   const scale=photo.naturalWidth/photo.naturalHeight/(1.9/2.41);
   texture.repeat.set(Math.min(1,1/scale),Math.min(1,scale));
   texture.offset.set((1-texture.repeat.x)/2,(1-texture.repeat.y)/2);
   texture.needsUpdate=true;
   const surface=new T.Mesh(new T.PlaneGeometry(1.9,2.41),new T.MeshStandardMaterial({map:texture,roughness:.86}));
   surface.position.z=1.032;
   face.add(panel,surface);group.add(face);
  });
  const canvas=renderer.domElement;
  draw=()=>{group.rotation.set(pitch,yaw,0,'XYZ');renderer.render(scene,camera);};
  function resize(){
   const w=view.clientWidth,h=view.clientHeight;
   if(!w||!h)return;
   renderer.setPixelRatio(Math.min(devicePixelRatio||1,2,1400/Math.max(w,h)));
   renderer.setSize(w,h,false);
   camera.aspect=w/h;
   camera.position.z=6.9/Math.min(1,camera.aspect);
   camera.updateProjectionMatrix();draw();
  }
  const observer=new ResizeObserver(resize);
  canvas.addEventListener('webglcontextlost',()=>{
   observer.disconnect();draw=null;canvas.remove();cube.hidden=false;renderer.dispose();
  },{once:true});
  resize();observer.observe(view);view.append(canvas);cube.hidden=true;
 }).catch(()=>{/* Original cover or CSS projection remains functional. */});
}

const style=`
body.nav-overlay:has(.has-photo-stage) .site-head .nav{background:#151411eb!important}
body.nav-overlay:has(.has-photo-stage) .site-head .nav a:not(.nav__cta){color:#fff8ee!important}
body.arch-immersive main#main .hero.hero--immersive.has-photo-stage{position:relative;display:grid!important;grid-template-columns:1fr 1fr;align-items:center;gap:1vw;padding:clamp(115px,12vh,165px) 5vw 58px!important;background:#151411;color:#fff9ed;isolation:isolate}
body.arch-immersive main#main .hero.hero--immersive.has-photo-stage .hero__bg{opacity:.23;filter:grayscale(1)}
body.arch-immersive main#main .hero.hero--immersive.has-photo-stage .hero__scrim{background:linear-gradient(90deg,#131210db,#15141180)!important;z-index:2}
body.arch-immersive main#main .hero.hero--immersive.has-photo-stage .hero__content{width:100%;align-self:center!important;margin:0!important;padding:0!important;min-width:0;text-align:left;align-items:flex-start;z-index:3}
body.arch-immersive main#main .hero.hero--immersive.has-photo-stage .hero__content h1{font-size:clamp(40px,5.55vw,95px)!important;width:auto!important;max-width:100%!important;line-height:1.04!important;white-space:normal!important;text-align:left;overflow-wrap:anywhere;letter-spacing:-.036em;color:inherit}
body.arch-immersive main#main .hero.hero--immersive.has-photo-stage .hero__content :is(.lede,.kicker,.actions){margin-inline:0;text-align:left;justify-content:flex-start;color:inherit}
body.arch-immersive main#main .hero.hero--immersive.has-photo-stage .hero__content .kicker{color:#e2bf8e;letter-spacing:.24em}
.photo-stage{position:relative;z-index:4;min-width:0;width:100%;align-self:center;color:#fff5e3}
.photo-view{display:grid;place-items:center;position:relative;perspective:950px;cursor:grab;touch-action:pan-y;user-select:none;aspect-ratio:1.06;max-height:68vh;min-height:250px;outline-offset:3px}
.photo-view:active{cursor:grabbing}
.photo-view:before{content:'';position:absolute;bottom:1%;width:73%;height:13%;background:radial-gradient(ellipse,#000a,transparent 70%);filter:blur(6px)}
.photo-view canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.photo-cube{--side:min(19vw,26vh);width:var(--side);height:calc(var(--side)*1.27);transform-style:preserve-3d;pointer-events:none}
.photo-cube[hidden]{display:none!important}
.photo-cube img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border:3px solid #c9a875;box-sizing:border-box;backface-visibility:hidden;transform:rotateY(calc(var(--face)*90deg)) translateZ(calc(var(--side)*.5))}
.photo-cube:before,.photo-cube:after{content:'';position:absolute;width:100%;height:var(--side);background:#372f23;border:2px solid #c9a875;transform:translateY(-50%) rotateX(90deg);box-sizing:border-box}
.photo-cube:after{top:100%}
.photo-caption{text-align:center;font:14px/1.5 system-ui;margin-top:10px;overflow-wrap:anywhere}
.photo-tools{display:flex;align-items:center;justify-content:center;gap:18px;font:11px/1.2 system-ui;letter-spacing:.17em}
.photo-tools button{cursor:pointer;min-width:46px;height:46px;font:22px/1 system-ui;background:#19181599;color:inherit;border:1px solid #dcc6a285;border-radius:50%}
.photo-tools button:hover,.photo-tools button:focus-visible{background:#e8c99e;color:#16140f}
@media(max-width:800px){body.arch-immersive main#main .hero.hero--immersive.has-photo-stage{grid-template-columns:minmax(0,1fr);padding:115px 6vw 42px!important;gap:22px}.photo-stage{grid-row:1}.photo-view{height:min(75vw,360px);width:100%;aspect-ratio:auto;min-height:220px}.photo-cube{--side:min(32vw,150px)}body.arch-immersive main#main .hero.hero--immersive.has-photo-stage .hero__content h1{font-size:clamp(34px,8.6vw,52px)!important}}
@media print{.photo-tools{display:none}}
`;
export function photoStageMarkup(){
 return '<style>'+style+'</style><!-- Three.js 0.180.0\n'+license+'-->\n<script>('+mountPhotos.toString()+')("'+payload+'")</script>';
}
