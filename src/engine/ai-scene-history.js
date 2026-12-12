import {validateScene} from './ai-scene.js';
const clone=scene=>JSON.parse(JSON.stringify(scene));
export function createSceneHistory(initial,{limit=50}={}){
 const checked=validateScene(initial);
 if(!checked.valid||!Number.isInteger(limit)||limit<2||limit>200)throw new Error('Invalid scene history');
 let entries=[clone(checked.scene)],index=0;
 const snapshot=()=>({scene:clone(entries[index]),canUndo:index>0,canRedo:index<entries.length-1,index,length:entries.length});
 return {
  snapshot,
  commit(scene){
   const next=validateScene(scene);if(!next.valid)return false;
   if(JSON.stringify(next.scene)===JSON.stringify(entries[index]))return false;
   entries=entries.slice(0,index+1);entries.push(clone(next.scene));
   if(entries.length>limit)entries.shift();
   index=entries.length-1;return true;
  },
  undo(){if(index===0)return false;index--;return true;},
  redo(){if(index>=entries.length-1)return false;index++;return true;},
  reset(scene){const next=validateScene(scene);if(!next.valid)return false;entries=[clone(next.scene)];index=0;return true;}
 };
}
