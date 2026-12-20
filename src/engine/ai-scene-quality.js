const profiles={economy:{ratio:1,maxSide:1280,pixels:1000000},balanced:{ratio:1.5,maxSide:1600,pixels:1800000},cinematic:{ratio:2,maxSide:2048,pixels:3000000}};
export function scenePixelRatio(width,height,dpr=1,quality='cinematic'){
 const p=Object.hasOwn(profiles,quality)?profiles[quality]:profiles.balanced;
 const w=Number.isFinite(width)?Math.max(1,width):1,h=Number.isFinite(height)?Math.max(1,height):1;
 const density=Number.isFinite(dpr)&&dpr>0?dpr:1;
 return Math.min(density,p.ratio,p.maxSide/Math.max(w,h),Math.sqrt(p.pixels/(w*h)));
}
