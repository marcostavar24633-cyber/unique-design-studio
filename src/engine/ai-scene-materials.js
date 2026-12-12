const presets=Object.freeze({
 matte:Object.freeze({roughness:.85,metalness:0}),
 ceramic:Object.freeze({roughness:.28,metalness:0}),
 chrome:Object.freeze({roughness:.12,metalness:1}),
 brushedMetal:Object.freeze({roughness:.42,metalness:.85}),
 plastic:Object.freeze({roughness:.38,metalness:0})
});
export const sceneMaterialNames=Object.freeze(Object.keys(presets));
export function sceneMaterialPreset(name){
 return typeof name==='string'&&Object.hasOwn(presets,name)?{...presets[name]}:null;
}
export function applySceneMaterialPreset(object,name){
 const preset=sceneMaterialPreset(name);
 return object&&typeof object==='object'&&preset?{...object,...preset}:null;
}
