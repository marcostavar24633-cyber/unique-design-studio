const profiles={
 minimal:{lighting:'studio',quality:'economy',exposure:1,bloom:0,maxObjects:4},
 professional:{lighting:'studio',quality:'balanced',exposure:1,bloom:.1,maxObjects:8},
 premium:{lighting:'warm',quality:'balanced',exposure:1.05,bloom:.2,maxObjects:12},
 cinematic:{lighting:'cinematic',quality:'cinematic',exposure:1,bloom:.25,maxObjects:16},
 experimental:{lighting:'cinematic',quality:'cinematic',exposure:1.1,bloom:.35,maxObjects:24}
};
export function graphicsDirection(mode='professional',{mobile=false,reducedMotion=false}={}){
 const name=Object.hasOwn(profiles,mode)?mode:'professional';
 const result={mode:name,...profiles[name],motion:!reducedMotion};
 if(mobile){result.quality=result.quality==='economy'?'economy':'balanced';result.maxObjects=Math.min(result.maxObjects,8);result.bloom=Math.min(result.bloom,.15);}
 if(result.quality==='economy')result.bloom=0;
 return result;
}

export function graphicsDirectionPrompt(mode,options){
 const d=graphicsDirection(mode,options);
 return 'Graphics direction: '+d.mode+'. Use at most '+d.maxObjects+' objects. Lighting: '+d.lighting+'. Keep composition relevant to the brief, preserve readable text and negative space. '+(d.motion?'Motion is optional and must support the content.':'Use a static composition without motion.');
}
