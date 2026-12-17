import test from 'node:test';
import assert from 'node:assert/strict';
import {syncSceneRenderer} from '../src/engine/scene-render-sync.js';
import {createSceneEditorSession} from '../src/engine/ai-scene-session.js';

function setup(){
 const initial={background:'#112233',camera:[0,0,6],objects:Array.from({length:24},()=>({
  geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2
 }))};
 const calls=[];
 let current=structuredClone(initial);
 const renderer={
  getScene:()=>structuredClone(current),
  setScene(scene){calls.push('reset');current=structuredClone(scene);return true;},
  updateObject(index,object,options){
   assert.equal(options.notify,false);
   calls.push(index);
   current.objects[index]=structuredClone(object);
   return true;
  }
 };
 const session=createSceneEditorSession(initial,{onChange:()=>syncSceneRenderer(renderer,session.snapshot())});
 session.select(12);
 return {renderer,session,calls,initial};
}

test('editing one of 24 objects and undoing it updates one mesh per action',()=>{
 const {renderer,session,calls}=setup();
 session.update({physical:{clearcoat:.6}});
 session.undo();
 assert.equal(renderer.getScene().objects[12].physical,undefined);
 session.redo();
 syncSceneRenderer(renderer,session.snapshot());
 assert.deepEqual(calls,[12,12,12]);
});

test('project reset and object count changes replace the full scene',()=>{
 const {session,calls,initial}=setup();
 session.removeSelectedObject();
 session.undo();
 session.reset({...initial,camera:[0,1,7]});
 assert.deepEqual(calls,['reset','reset','reset']);
});

test('failed incremental edit restores validated snapshot',()=>{
 const {renderer,session,calls}=setup();
 renderer.updateObject=()=>false;
 session.update({color:'#abcdef'});
 assert.deepEqual(calls,['reset']);
 assert.equal(renderer.getScene().objects[12].color,'#abcdef');
});

test('lighting, exposure and bloom changes synchronize the entire scene',()=>{
 const {renderer,calls,initial}=setup();
 const look={lighting:'studio',exposure:1.4,bloom:.3};
 const scene={...initial,look};
 assert.equal(syncSceneRenderer(renderer,{scene,length:2}),true);
 assert.deepEqual(renderer.getScene().look,look);
 assert.equal(syncSceneRenderer(renderer,{scene,length:2}),true);
 assert.equal(syncSceneRenderer(renderer,{scene:initial,length:3}),true);
 assert.deepEqual(calls,['reset','reset']);
 assert.equal(renderer.getScene().look,undefined);
});

test('deformation editing, undo and redo rebuild geometry and reject invalid operations',()=>{
 const {renderer,session,calls}=setup();
 const deformations=[{type:'twist',amount:1}];
 assert.equal(session.update({deformations}),true);
 assert.deepEqual(renderer.getScene().objects[12].deformations,deformations);
 assert.equal(session.update({deformations:[{type:'twist',amount:99}]}),false);
 assert.equal(session.undo(),true);
 assert.equal(renderer.getScene().objects[12].deformations,undefined);
 assert.equal(session.redo(),true);
 assert.deepEqual(renderer.getScene().objects[12].deformations,deformations);
 assert.equal(session.update({deformations:[]}),true);
 assert.equal(renderer.getScene().objects[12].deformations,undefined);
 assert.deepEqual(calls,['reset','reset','reset','reset']);
});

test('incremental renderer exception restores validated snapshot',()=>{
 const {renderer,session,calls}=setup();
 renderer.updateObject=()=>{throw new Error('mesh failure');};
 session.update({color:'#abcdef'});
 assert.deepEqual(calls,['reset']);
 assert.equal(renderer.getScene().objects[12].color,'#abcdef');
});
