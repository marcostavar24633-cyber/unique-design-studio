const presets=Object.freeze({
 matte:Object.freeze({roughness:.85,metalness:0}),
 ceramic:Object.freeze({roughness:.28,metalness:0}),
 chrome:Object.freeze({roughness:.12,metalness:1}),
 brushedMetal:Object.freeze({roughness:.42,metalness:.85}),
 plastic:Object.freeze({roughness:.38,metalness:0}),
 glass:Object.freeze({roughness:.08,metalness:0,physical:Object.freeze({transmission:.95,ior:1.5,thickness:.25})}),
 frostedGlass:Object.freeze({roughness:.55,metalness:0,physical:Object.freeze({transmission:.85,ior:1.5,thickness:.25})}),
 acrylic:Object.freeze({roughness:.16,metalness:0,physical:Object.freeze({transmission:.8,ior:1.49,thickness:.18})}),
 polishedMetal:Object.freeze({roughness:.08,metalness:1}),
 lacquer:Object.freeze({roughness:.32,metalness:0,physical:Object.freeze({clearcoat:1,clearcoatRoughness:.12})})
});
export const sceneMaterialNames=Object.freeze(Object.keys(presets));
export function sceneMaterialPreset(name){
 if(typeof name!=='string'||!Object.hasOwn(presets,name))return null;
 const preset=presets[name];
 return {...preset,...(preset.physical?{physical:{...preset.physical}}:{})};
}
export function applySceneMaterialPreset(object,name){
 const preset=sceneMaterialPreset(name);
 return object&&typeof object==='object'&&preset?{...object,...preset}:null;
}
