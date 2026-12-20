import test from 'node:test';
import assert from 'node:assert/strict';
import {convertSvgSceneTo3d} from '../src/engine/ai-scene-svg-bridge.js';
const svg={width:200,height:100,shapes:[{type:'circle',cx:50,cy:50,r:20,fill:'#123456'},{type:'rect',x:100,y:20,width:40,height:60,fill:'#abcdef'}]};
test('converts validated SVG primitives into bounded 3D objects',()=>{const r=convertSvgSceneTo3d(svg);assert.equal(r.valid,true);assert.equal(r.source,'svg-bridge');assert.deepEqual(r.scene.objects.map(o=>o.geometry),['sphere','box']);assert.ok(r.scene.objects.every(o=>o.scale>=.1&&o.scale<=5))});
test('rejects unsafe markup, paints and invalid geometry',()=>{for(const bad of [{...svg,shapes:[{type:'script'}]},{...svg,shapes:[{type:'circle',cx:1,cy:1,r:2,fill:'url(https://evil.test)'}]},{...svg,width:0}])assert.equal(convertSvgSceneTo3d(bad).valid,false)});
test('refuses lossy conversion above 24 objects',()=>{const shapes=Array.from({length:25},(_,i)=>({type:'circle',cx:i,cy:20,r:2,fill:'#123456'}));assert.deepEqual(convertSvgSceneTo3d({width:200,height:100,shapes}),{valid:false,scene:null,error:'too-many-shapes'})});

test('applies rotation around pivot before nonuniform scaling and translation',()=>{
 const shape={type:'rect',x:25,y:18,width:10,height:4,transform:{rotate:90,origin:[20,20],scale:[2,3],translate:[10,-40]}};
 const result=convertSvgSceneTo3d({...svg,shapes:[shape]});
 const object=result.scene.objects[0];
 assert.deepEqual(object.position,[-2.5,0,0]);
 assert.equal(object.rotation[2],-Math.PI/2);
 assert.equal(object.scale,1.2);
});

test('refuses to reveal clipped regions in a proxy without mask support',()=>{
 const input={...svg,masks:[svg.shapes[0]],shapes:[{...svg.shapes[1],mask:0}]};
 assert.equal(convertSvgSceneTo3d(input).error,'unsupported-mask');
});
