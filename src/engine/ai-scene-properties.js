import {surfaceNames} from './scene-surface.js';
import {validateScene} from './ai-scene.js';
import {editSceneObject} from './ai-scene-editor.js';
export function getSelectedObjectProperties(input,index){
 const checked=validateScene(input);
 if(!checked.valid||!Number.isInteger(index)||index<0||index>=checked.scene.objects.length)return null;
 const o=checked.scene.objects[index];
 return {index,...(o.relief===undefined?{}:{relief:o.relief}),geometry:o.geometry,position:[...o.position],rotation:[...o.rotation],scale:o.scale,color:o.color,roughness:o.roughness,metalness:o.metalness,...(o.physical?{physical:{...o.physical}}:{})};
}
export function updateSelectedObjectProperty(input,index,key,value){
 const allowed=new Set(['geometry','position','rotation','scale','color','roughness','metalness','physical','relief']);
 if(!allowed.has(key))return {valid:false,scene:null};
 return editSceneObject(input,index,{[key]:value});
}
export function createPropertyControlModel(input,index){
 const properties=getSelectedObjectProperties(input,index);
 if(!properties)return null;
 return {
  ...properties,
  controls:[
   ...(properties.relief===undefined?[]:[{key:'relief',label:'Relief',type:'number',min:0,max:1,step:.05}]),
   {key:'position',label:'Position',type:'vector3',min:-10,max:10,step:.1},
   {key:'rotation',label:'Rotation',type:'vector3',min:-7,max:7,step:.05},
   {key:'scale',label:'Scale',type:'number',min:.1,max:5,step:.1},
   {key:'color',label:'Color',type:'color'},
   {key:'roughness',label:'Roughness',type:'number',min:0,max:1,step:.05},
   {key:'metalness',label:'Metalness',type:'number',min:0,max:1,step:.05},
   {key:'geometry',label:'Geometry',type:'select',options:['box','sphere','torus','cone','cylinder','octahedron','knot',...surfaceNames]}
  ]
 };
}
