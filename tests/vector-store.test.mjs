import test from 'node:test';
import assert from 'node:assert/strict';
import {generateVectorArt} from '../src/engine/procedural-vector.js';
import {vectorStore} from '../studio/vector-store.js';

function setup(){
 const values=new Map();
 const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
 return {store:vectorStore(storage),values,storage};
}
function snapshot(variant){
 const brief='Кристалл #326789';
 return {brief,variant,motion:true,scene:generateVectorArt(brief,{variant}).scene};
}

test('draft and saved geometry restore independently without regenerating',()=>{
 const {store,storage}=setup();
 const item=snapshot(1);
 assert.equal(store.save(item),'saved');
 store.autosave(snapshot(2));
 const restored=vectorStore(storage);
 assert.deepEqual(restored.draft(),snapshot(2));
 assert.deepEqual(restored.list(),[{id:0,item}]);
 assert.equal(restored.save(item),'duplicate');
 assert.equal(restored.remove(0,snapshot(2)),false);
 assert.equal(restored.remove(0,item),true);
 assert.equal(restored.list().length,0);
 assert.deepEqual(restored.draft(),snapshot(2));
});

test('full library and failed writes retain working versions',()=>{
 const {store,storage}=setup();
 for(let i=0;i<12;i++)assert.equal(store.save(snapshot(i)),'saved');
 assert.equal(store.save(snapshot(12)),'full');
 store.autosave(snapshot(3));
 storage.setItem=()=>{throw new Error('quota');};
 assert.throws(()=>store.autosave(snapshot(8)));
 assert.deepEqual(store.draft(),snapshot(3));
 assert.equal(store.list().length,12);
});

test('corrupt local data and unsafe graphics cannot enter the preview',()=>{
 const {store,values}=setup();
 for(const data of ['bad','x'.repeat(100000),JSON.stringify({...snapshot(2),variant:-1}),
  JSON.stringify({...snapshot(1),scene:{width:10,height:20,shapes:[{type:'script'}]}})]){
  values.set('uds:vector:v1:draft',data);
  values.set('uds:vector:v1:0',data);
  assert.equal(store.draft(),null);
  assert.deepEqual(store.list(),[]);
 }
});
