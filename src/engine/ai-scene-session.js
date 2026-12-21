import {validateScene} from './ai-scene.js';
import {editSceneObject} from './ai-scene-editor.js';
import {createSceneHistory} from './ai-scene-history.js';
import {applySceneGizmo} from './ai-scene-gizmos.js';
export function createSceneEditorSession(initial,{historyLimit=50,onChange=()=>{},autosave=null}={}){
 const checked=validateScene(initial);if(!checked.valid)throw new Error('Invalid scene');
 const history=createSceneHistory(checked.scene,{limit:historyLimit});
 let selectedIndex=null;
 const publish=()=>{const state=history.snapshot();if(selectedIndex!==null)selectedIndex=Math.min(selectedIndex,state.scene.objects.length-1);onChange(state.scene);try{autosave?.schedule(state.scene);}catch{}return state;};
 return {
  snapshot:()=>({...history.snapshot(),selectedIndex}),
  select(index){selectedIndex=Number.isInteger(index)&&index>=0&&index<history.snapshot().scene.objects.length?index:null;return selectedIndex;},
  setCamera(camera){
   if(!history.commit({...history.snapshot().scene,camera}))return false;
   publish();
   return true;
  },
  setLook(look){
   if(!history.commit({...history.snapshot().scene,look}))return false;
   publish();
   return true;
  },
  applyComposition(scene){
   if(!history.commit(scene))return false;
   selectedIndex=0;
   publish();
   return true;
  },
  appendObjects(objects){
   const current=history.snapshot().scene;
   if(!Array.isArray(objects)||!objects.length||objects.length+current.objects.length>24)return false;
   const next=validateScene({...current,objects:[...current.objects,...objects]});
   if(!next.valid||!history.commit(next.scene))return false;
   selectedIndex=current.objects.length;
   publish();
   return true;
  },
  addObject(object={geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#7189ff',roughness:.45,metalness:.15}){
   const current=history.snapshot().scene;if(current.objects.length>=24)return false;
   const next={...current,objects:[...current.objects,object]};const checked=validateScene(next);if(!checked.valid)return false;
   if(!history.commit(checked.scene))return false;selectedIndex=checked.scene.objects.length-1;publish();return true;
  },
  removeSelectedObject(){
   const current=history.snapshot().scene;if(selectedIndex===null||current.objects.length<=1)return false;
   const objects=current.objects.filter((_,i)=>i!==selectedIndex),checked=validateScene({...current,objects});
   if(!checked.valid||!history.commit(checked.scene))return false;
   selectedIndex=Math.min(selectedIndex,objects.length-1);publish();return true;
  },
  update(patch){if(selectedIndex===null)return false;const result=editSceneObject(history.snapshot().scene,selectedIndex,patch);if(!result.valid)return false;const saved=history.commit(result.scene);if(saved)publish();return saved;},
  transform(options){if(selectedIndex===null)return false;const result=applySceneGizmo(history.snapshot().scene,selectedIndex,options);if(!result.valid)return false;const saved=history.commit(result.scene);if(saved)publish();return saved;},
  undo(){const changed=history.undo();if(changed)publish();return changed;},
  redo(){const changed=history.redo();if(changed)publish();return changed;},
  reset(scene){const result=history.reset(scene);if(result){selectedIndex=null;publish();}return result;},
  flushAutosave(){return autosave?.flush?.()??false;},
  dispose({flushPending=true}={}){return autosave?.dispose?.({flushPending})??false;}
 };
}
