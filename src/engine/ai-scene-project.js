import {validateScene} from './ai-scene.js';
const FORMAT='unique-design-studio/3d-scene';
const VERSION=1;
const MAX_BYTES=128*1024;
export function exportSceneProject(input,{name='Untitled scene'}={}){
 const checked=validateScene(input);
 if(!checked.valid||typeof name!=='string'||!name.trim()||name.length>100)return null;
 return JSON.stringify({format:FORMAT,version:VERSION,name:name.trim(),scene:checked.scene},null,2);
}
export function importSceneProject(source){
 if(typeof source!=='string'||source.length===0||source.length>MAX_BYTES)return {valid:false,scene:null,error:'invalid-size'};
 let project;
 try{project=JSON.parse(source);}catch{return {valid:false,scene:null,error:'invalid-json'};}
 if(!project||project.format!==FORMAT||project.version!==VERSION||typeof project.name!=='string'||!project.name.trim()||project.name.length>100)return {valid:false,scene:null,error:'unsupported-format'};
 const checked=validateScene(project.scene);
 return checked.valid?{valid:true,name:project.name,scene:checked.scene,version:VERSION}:{valid:false,scene:null,error:'invalid-scene'};
}
