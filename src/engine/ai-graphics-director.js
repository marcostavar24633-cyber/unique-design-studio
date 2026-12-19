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
 return 'Graphics direction: '+d.mode+'. Use at most '+d.maxObjects+' objects. Lighting: '+d.lighting+'. Derive an original composition from the brief: identify a focal object, supporting forms and visual hierarchy. Prefer purpose-built combinations of primitives over generic decorative objects. Use a coherent material palette, preserve readable text and negative space. Avoid unrelated floating shapes and repeated template compositions. Choose a focal silhouette that reflects the subject rather than its industry stereotype. Establish a clear dominant-to-supporting scale relationship, use deliberate asymmetry where appropriate, and reserve quiet space around text and calls to action. Match surface finish and lighting to the intended mood; use reflections or transparency only when they clarify the form. Prefer fewer meaningful objects to filling the object budget. Keep decorative graphics subordinate to the content and avoid obscuring navigation. '+(d.motion?'Motion is optional and must support the content.':'Use a static composition without motion.');
}
