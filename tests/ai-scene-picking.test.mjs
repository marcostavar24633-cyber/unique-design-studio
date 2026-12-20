import test from 'node:test';
import assert from 'node:assert/strict';
import {attachScenePicking} from '../src/engine/ai-scene-picking.js';
test('pointer picking maps hit object to stable scene index',()=>{
 const listeners={};let selected='unset',raycast=0;
 const canvas={addEventListener:(n,fn)=>listeners[n]=fn,removeEventListener:n=>delete listeners[n],getBoundingClientRect:()=>({left:10,top:20,width:200,height:100})};
 const renderer={domElement:canvas},camera={},target={userData:{sceneObjectIndex:2}};
 class Vector2{} class Raycaster{setFromCamera(p){raycast++;assert.equal(p.x,0);assert.equal(p.y,0)}intersectObjects(){return [{object:target}]}}
 const picking=attachScenePicking({renderer,camera,scene:{children:[target]},THREE:{Vector2,Raycaster},onSelect:i=>selected=i});
 listeners.pointerup({clientX:110,clientY:70});
 assert.equal(selected,2);assert.equal(raycast,1);picking.dispose();assert.equal(listeners.pointerup,undefined);
});
test('invalid picking dependencies fail closed',()=>assert.equal(attachScenePicking({}),null));
