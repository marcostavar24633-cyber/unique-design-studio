import {validateScene} from './ai-scene.js';
import {editSceneObject} from './ai-scene-editor.js';
export function selectSceneObject(input,index){
 const checked=validateScene(input);
 if(!checked.valid||!Number.isInteger(index)||index<0||index>=checked.scene.objects.length)return {scene:checked.valid?checked.scene:null,selectedIndex:null};
 return {scene:checked.scene,selectedIndex:index};
}
export function nudgeSelectedObject(input,index,{axis,amount}={}){
 if(!['x','y','z'].includes(axis)||typeof amount!=='number'||!Number.isFinite(amount)||Math.abs(amount)>2)return {valid:false,scene:null};
 const checked=validateScene(input);if(!checked.valid||!Number.isInteger(index)||index<0||index>=checked.scene.objects.length)return {valid:false,scene:null};
 const position=[...checked.scene.objects[index].position],slot={x:0,y:1,z:2}[axis];
 position[slot]=Math.max(-10,Math.min(10,position[slot]+amount));
 return editSceneObject(checked.scene,index,{position});
}
export function sceneEditorKeyAction(key,{selectedIndex,shiftKey=false}={}){
 const step=shiftKey?.5:.1;
 const actions={ArrowLeft:{axis:'x',amount:-step},ArrowRight:{axis:'x',amount:step},ArrowUp:{axis:'y',amount:step},ArrowDown:{axis:'y',amount:-step},PageUp:{axis:'z',amount:step},PageDown:{axis:'z',amount:-step}};
 const action=actions[key];return action&&Number.isInteger(selectedIndex)?{type:'nudge',...action,index:selectedIndex}:null;
}

export function createScenePointerController({pick,onSelect,onMove,threshold=5}={}){
 if(typeof pick!=='function'||typeof onSelect!=='function'||typeof onMove!=='function'||!Number.isFinite(threshold)||threshold<0||threshold>30)throw new Error('Invalid pointer controller');
 let active=null;
 return {
  pointerDown(event){if(active)return;active={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,moved:false};},
  pointerMove(event){if(!active||event.pointerId!==active.id)return;const dx=event.clientX-active.x,dy=event.clientY-active.y;if(Math.hypot(dx,dy)>threshold)active.moved=true;if(active.moved){onMove({dx:event.clientX-active.lastX,dy:event.clientY-active.lastY,pointerId:active.id});active.lastX=event.clientX;active.lastY=event.clientY;}},
  pointerUp(event){if(!active||event.pointerId!==active.id)return null;const done=active;active=null;if(!done.moved){const index=pick(event);onSelect(Number.isInteger(index)&&index>=0?index:null);return index;}return null;},
  cancel(){active=null;}
 };
}
