import {createTransitionSurface} from './ai-transition-three.js';

// Explicit mounting by the host; CSS gradients remain visible on failure.
export function mountTransition(THREE,element){
  let renderer,surface,observer,scene,light,disposed=false;
  const canvasCleanup=()=>{
    if(disposed)return;
    disposed=true;
    observer?.disconnect();
    surface?.geometry.dispose();
    surface?.material.dispose();
    renderer?.domElement.remove();
    renderer?.dispose();
    renderer?.forceContextLoss?.();
  };
  try{
    if(!element||element.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches)return null;
    const settings=JSON.parse(element.dataset.aiTransitionGeometry);
    const from=element.dataset.aiTransitionFrom,to=element.dataset.aiTransitionTo;
    const angle=Number(element.dataset.aiTransitionLight)*Math.PI/180;
    scene=new THREE.Scene();
    const camera=new THREE.OrthographicCamera(-1,1,1,-1,0.1,20);
    camera.position.set(0,0,5);
    scene.add(new THREE.AmbientLight(0xffffff,1.5));
    light=new THREE.DirectionalLight(0xffffff,1.2);
    light.position.set(Math.sin(angle)*3,Math.cos(angle)*3,4);
    scene.add(light);
    renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
    renderer.setPixelRatio(Math.min(element.ownerDocument.defaultView.devicePixelRatio||1,1.5));
    const canvas=renderer.domElement;
    canvas.style.cssText='display:block;width:100%;height:100%;pointer-events:none;mask-image:linear-gradient(to bottom,transparent,#000 24%,#000 76%,transparent)';
    canvas.setAttribute('aria-hidden','true');
    let mobile;
    const draw=()=>{
      if(disposed)return;
      try{
        const w=element.clientWidth,h=element.clientHeight;
        if(!w||!h)return;
        const next=w<=700;
        if(!surface||mobile!==next){
          const replacement=createTransitionSurface(THREE,settings,{mobile:next,from,to});
          if(!replacement){canvasCleanup();return;}
          if(surface){scene.remove(surface);surface.geometry.dispose();surface.material.dispose();}
          surface=replacement;mobile=next;scene.add(surface);
        }
        renderer.setSize(w,h,false);
        renderer.render(scene,camera);
      }catch{canvasCleanup();}
    };
    canvas.addEventListener('webglcontextlost',canvasCleanup,{once:true});
    element.append(canvas);
    observer=new element.ownerDocument.defaultView.ResizeObserver(draw);
    observer.observe(element);
    draw();
    return disposed?null:canvasCleanup;
  }catch{canvasCleanup();return null;}
}

/** Mount only visible transitions, release GPU resources when they leave the viewport. */
export function mountPageTransitions(THREE,root=document){
  const nodes=Array.from(root.querySelectorAll('[data-ai-transition-geometry]'));
  const active=new Map(),visible=new Set();
  const limit=2;
  const start=node=>{
    if(active.has(node)||active.size>=limit)return;
    const cleanup=mountTransition(THREE,node);
    if(cleanup)active.set(node,cleanup);
  };
  const stop=node=>{active.get(node)?.();active.delete(node);};
  const Observer=root.ownerDocument?.defaultView?.IntersectionObserver??root.defaultView?.IntersectionObserver;
  let observer;
  if(Observer){
    observer=new Observer(entries=>{
      for(const entry of entries){
        if(entry.isIntersecting)visible.add(entry.target);
        else{visible.delete(entry.target);stop(entry.target);}
      }
      for(const node of visible)start(node);
    },{rootMargin:'150px'});
    nodes.forEach(node=>observer.observe(node));
  }else nodes.slice(0,2).forEach(start);
  return ()=>{observer?.disconnect();visible.clear();for(const node of active.keys())stop(node);};
}
