import {validateScene} from './ai-scene.js';
import {editSceneObject} from './ai-scene-editor.js';
import {createSceneHistory} from './ai-scene-history.js';
import {applySceneGizmo} from './ai-scene-gizmos.js';
export function createSceneEditorSession(initial,{historyLimit=50,onChange=()=>{},autosave=null}={}){
 const checked=validateScene(initial);if(!checked.valid)throw new Error('Invalid scene');
 const history=createSceneHistory(checked.scene,{limit:historyLimit});
 let selectedIndex=null;
 const publish=()=>{const state=history.snapshot();onChange(state.scene);try{autosave?.schedule(state.scene);}catch{}return state;};
 return {
  snapshot:()=>({...history.snapshot(),selectedIndex}),
  select(index){selectedIndex=Number.isInteger(index)&&index>=0&&index<history.snapshot().scene.objects.length?index:null;return selectedIndex;},
  update(patch){if(selectedIndex===null)return false;const result=editSceneObject(history.snapshot().scene,selectedIndex,patch);if(!result.valid)return false;const saved=history.commit(result.scene);if(saved)publish();return saved;},
  transform(options){if(selectedIndex===null)return false;const result=applySceneGizmo(history.snapshot().scene,selectedIndex,options);if(!result.valid)return false;const saved=history.commit(result.scene);if(saved)publish();return saved;},
  undo(){const changed=history.undo();if(changed)publish();return changed;},
  redo(){const changed=history.redo();if(changed)publish();return changed;},
  reset(scene){const result=history.reset(scene);if(result){selectedIndex=null;publish();}return result;},
  flushAutosave(){return autosave?.flush?.()??false;},
  dispose({flushPending=true}={}){return autosave?.dispose?.({flushPending})??false;}
 };
}
