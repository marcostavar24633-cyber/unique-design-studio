import test from 'node:test';
import assert from 'node:assert/strict';
import {createProjectAutosave} from '../src/engine/ai-scene-project-autosave.js';
import {createSceneProjectStore} from '../src/engine/ai-scene-project-store.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
function memory(){const m=new Map();return {get length(){return m.size;},getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]??null};}
test('autosave writes a named project that can be loaded',()=>{const store=createSceneProjectStore(memory());const a=createProjectAutosave({store,id:'hero',name:'Hero',delay:0});assert.equal(a.schedule(scene),true);assert.equal(a.flush(),true);assert.equal(store.load('hero').name,'Hero');a.dispose();});
test('invalid store configuration is rejected',()=>assert.throws(()=>createProjectAutosave({store:null,id:'x'})));
