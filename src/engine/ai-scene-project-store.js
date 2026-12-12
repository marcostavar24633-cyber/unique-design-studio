import {exportSceneProject,importSceneProject} from './ai-scene-project.js';
const PREFIX='uds:3d-project:';
const keyFor=id=>PREFIX+id;
const validId=id=>typeof id==='string'&&/^[a-z0-9_-]{1,64}$/i.test(id);
export function createSceneProjectStore(storage){
 if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||typeof storage.removeItem!=='function'||typeof storage.key!=='function')throw new Error('Storage adapter required');
 return {
  save(id,scene,{name='Untitled scene'}={}){if(!validId(id))return false;const file=exportSceneProject(scene,{name});if(!file)return false;try{storage.setItem(keyFor(id),file);return true;}catch{return false;}},
  load(id){if(!validId(id))return {valid:false,error:'invalid-id'};try{const file=storage.getItem(keyFor(id));return file===null?{valid:false,error:'not-found'}:importSceneProject(file);}catch{return {valid:false,error:'storage-error'};}},
  duplicate(id,newId,{name}={}){if(!validId(id)||!validId(newId)||id===newId)return false;const source=this.load(id);if(!source.valid||this.load(newId).error!=='not-found')return false;return this.save(newId,source.scene,{name:typeof name==='string'?name:source.name+' copy'});},
  rename(id,newId){if(!validId(id)||!validId(newId)||id===newId)return false;const source=this.load(id);if(!source.valid||this.load(newId).error!=='not-found')return false;const file=exportSceneProject(source.scene,{name:source.name});if(!file)return false;try{storage.setItem(keyFor(newId),file);storage.removeItem(keyFor(id));return true;}catch{return false;}},
  remove(id){if(!validId(id))return false;try{storage.removeItem(keyFor(id));return true;}catch{return false;}},
  list(){const ids=[];try{for(let i=0;i<storage.length;i++){const key=storage.key(i);if(typeof key==='string'&&key.startsWith(PREFIX)){const id=key.slice(PREFIX.length);if(validId(id)){const item=this.load(id);if(item.valid)ids.push({id,name:item.name,version:item.version});}}}}catch{return [];}return ids.sort((a,b)=>a.name.localeCompare(b.name));}
 };
}

export function createBrowserSceneProjectStore(storage){
 let target=storage;
 if(!target){try{target=globalThis.localStorage;}catch{return null;}}
 try{return createSceneProjectStore(target);}catch{return null;}
}
