const profiles={
 studio:{ambient:1.6,key:3,fill:.8,rim:1.4,keyColor:'#ffffff',fillColor:'#dbeafe',rimColor:'#ffffff'},
 warm:{ambient:1.2,key:3,fill:.7,rim:1.8,keyColor:'#ffe0b5',fillColor:'#c7d2fe',rimColor:'#ffb86b'},
 cinematic:{ambient:.65,key:3.2,fill:.55,rim:2.4,keyColor:'#ffffff',fillColor:'#9dbaff',rimColor:'#ffd2a1'},
 daylight:{ambient:1.8,key:2.6,fill:1.1,rim:.8,keyColor:'#fff5e5',fillColor:'#dcecff',rimColor:'#ffffff'},
 softbox:{ambient:1.5,key:2.2,fill:1.5,rim:1,keyColor:'#ffffff',fillColor:'#f5f7ff',rimColor:'#ffffff'},
 dramatic:{ambient:.35,key:3.4,fill:.3,rim:2.8,keyColor:'#fff4e5',fillColor:'#a5b4fc',rimColor:'#ffffff'}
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
