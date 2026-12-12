const profiles={
 studio:{ambient:1.6,key:3,fill:.8,rim:1.4,keyColor:'#ffffff',fillColor:'#dbeafe',rimColor:'#ffffff'},
 warm:{ambient:1.2,key:3,fill:.7,rim:1.8,keyColor:'#ffe0b5',fillColor:'#c7d2fe',rimColor:'#ffb86b'},
 cinematic:{ambient:.65,key:3.2,fill:.55,rim:2.4,keyColor:'#ffffff',fillColor:'#9dbaff',rimColor:'#ffd2a1'}
};
export const sceneLightingNames=Object.freeze(Object.keys(profiles));
export function sceneLightingProfile(name='studio'){
 return typeof name==='string'&&Object.hasOwn(profiles,name)?{...profiles[name]}:null;
}
export function createSceneLights(THREE,name='studio'){
 const p=sceneLightingProfile(name);
 if(!p)throw new Error('Invalid lighting profile');
 const ambient=new THREE.HemisphereLight(0xffffff,0x444444,p.ambient);
 const directional=(color,intensity,position)=>{const light=new THREE.DirectionalLight(color,intensity);light.position.set(...position);return light;};
 return [ambient,directional(p.keyColor,p.key,[5,8,6]),directional(p.fillColor,p.fill,[-5,2,4]),directional(p.rimColor,p.rim,[0,4,-6])];
}
