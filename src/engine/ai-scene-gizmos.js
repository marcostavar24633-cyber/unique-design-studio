import {validateScene} from './ai-scene.js';
import {editSceneObject} from './ai-scene-editor.js';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function applySceneGizmo(input,index,{mode='translate',axis='x',delta=0}={}){
 const checked=validateScene(input);
 if(!checked.valid||!Number.isInteger(index)||index<0||index>=checked.scene.objects.length||!['x','y','z'].includes(axis)||!Number.isFinite(delta)||Math.abs(delta)>10)return {valid:false,scene:null};
 const object=checked.scene.objects[index],slot={x:0,y:1,z:2}[axis];
 if(mode==='translate'){const position=[...object.position];position[slot]=clamp(position[slot]+delta,-10,10);return editSceneObject(checked.scene,index,{position});}
 if(mode==='rotate'){const rotation=[...object.rotation];rotation[slot]=clamp(rotation[slot]+delta,-7,7);return editSceneObject(checked.scene,index,{rotation});}
 if(mode==='scale'){const scale=clamp(object.scale+delta,.1,5);return editSceneObject(checked.scene,index,{scale});}
 return {valid:false,scene:null};
}
export function sceneGizmoModel(index){
 if(!Number.isInteger(index)||index<0)return null;
 return {selectedIndex:index,modes:['translate','rotate','scale'],axes:[{id:'x',label:'X'},{id:'y',label:'Y'},{id:'z',label:'Z'}],scale:{min:.1,max:5},translation:{min:-10,max:10},rotation:{min:-7,max:7}};
}
