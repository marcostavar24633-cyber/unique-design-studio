export function mountScenePostprocessing({renderer,scene,camera,EffectComposer,RenderPass,UnrealBloomPass,OutputPass,Vector2,quality='balanced',bloomStrength=.25}={}){
 if(quality==='economy'||!renderer||![EffectComposer,RenderPass,UnrealBloomPass,OutputPass,Vector2].every(x=>typeof x==='function'))return null;
 if(!Number.isFinite(bloomStrength)||bloomStrength<0||bloomStrength>1)return null;
 let composer;const passes=[];let disposed=false;
 const dispose=()=>{if(disposed)return;disposed=true;for(const pass of passes)pass.dispose?.();composer?.dispose();};
 try{
 composer=new EffectComposer(renderer);
 const base=new RenderPass(scene,camera);passes.push(base);composer.addPass(base);
 const bloom=new UnrealBloomPass(new Vector2(1,1),bloomStrength,.4,.85);bloom.enabled=bloomStrength>0;passes.push(bloom);composer.addPass(bloom);
 const output=new OutputPass();passes.push(output);composer.addPass(output);
 return {render(){if(!disposed)composer.render();},resize(w,h,ratio=1){if(disposed||![w,h,ratio].every(x=>Number.isFinite(x)&&x>0))return false;composer.setPixelRatio(Math.min(ratio,1,1600/Math.max(w,h),Math.sqrt(1800000/(w*h))));composer.setSize(w,h);return true;},setBloom(strength){if(disposed||!Number.isFinite(strength)||strength<0||strength>1)return false;bloom.strength=strength;bloom.enabled=strength>0;return true;},dispose};
 }catch{dispose();return null;}
}
