import {createSceneAutosave} from './ai-scene-autosave.js';
export function createProjectAutosave({store,id,name='Untitled scene',delay=800,setTimer,clearTimer,onStatus}={}){
 if(!store||typeof store.save!=='function'||typeof id!=='string'||!id.trim())throw new Error('Project store and id required');
 const autosave=createSceneAutosave({
  delay,setTimer,clearTimer,onStatus,
  save:scene=>store.save(id,scene,{name})
 });
 return {
  schedule:scene=>autosave.schedule(scene,{id,name}),
  flush:()=>autosave.flush(),
  cancel:()=>autosave.cancel(),
  dispose:options=>autosave.dispose(options),
  getState:()=>autosave.getState()
 };
}
