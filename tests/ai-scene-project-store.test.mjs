import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneProjectStore} from '../src/engine/ai-scene-project-store.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
function memory(){const m=new Map();return {get length(){return m.size;},getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]??null};}
test('saves, lists, loads and removes named projects',()=>{const store=createSceneProjectStore(memory());assert.equal(store.save('hero-1',scene,{name:'Hero'}),true);assert.deepEqual(store.list(),[{id:'hero-1',name:'Hero',version:1}]);assert.deepEqual(store.load('hero-1').scene,scene);assert.equal(store.remove('hero-1'),true);assert.equal(store.load('hero-1').error,'not-found');});
test('rejects invalid identifiers and invalid scene data',()=>{const store=createSceneProjectStore(memory());assert.equal(store.save('../secret',scene),false);assert.equal(store.save('broken',{objects:[]}),false);assert.equal(store.load('../secret').error,'invalid-id');});
test('storage quota failures are reported without throwing',()=>{const storage=memory();storage.setItem=()=>{throw Error('quota')};const store=createSceneProjectStore(storage);assert.equal(store.save('hero',scene),false);});

test('duplicates and renames projects without overwriting existing files',()=>{
 const store=createSceneProjectStore(memory());store.save('original',scene,{name:'Original'});
 assert.equal(store.duplicate('original','copy'),true);assert.equal(store.load('copy').name,'Original copy');
 assert.equal(store.duplicate('original','copy'),false);assert.equal(store.rename('copy','renamed'),true);
 assert.equal(store.load('copy').error,'not-found');assert.equal(store.load('renamed').name,'Original copy');
 assert.equal(store.rename('original','renamed'),false);assert.equal(store.load('original').valid,true);
});
