import test from 'node:test';
import assert from 'node:assert/strict';
import {mountInteractiveScene} from '../src/engine/ai-scene-interactive.js';
test('invalid input or missing renderer returns fallback signal',()=>{
 assert.equal(mountInteractiveScene({},{}),null);
 assert.equal(mountInteractiveScene({}, {background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]}),null);
});

test('valid scene falls back if WebGL construction fails',()=>{
 const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
 let attempted=false;
 const THREE={Scene:class{},Color:class{},Raycaster:class{},Vector2:class{},PerspectiveCamera:class{position={set(){}}},WebGLRenderer:class{constructor(){attempted=true;throw Error('WebGL unavailable')}}};
 assert.equal(mountInteractiveScene({},scene,{THREE,OrbitControls:class{}}),null);
 assert.equal(attempted,true);
});

test('replacing geometry disposes each resource exactly once',()=>{
 const resources=[];
 class Geometry{constructor(){this.count=0;resources.push(this)}dispose(){this.count++}}
 class Vector{set(x,y,z){Object.assign(this,{x,y,z})}setScalar(x){this.set(x,x,x)}}
 class Mesh{constructor(geometry,material){Object.assign(this,{geometry,material,position:new Vector(),rotation:new Vector(),scale:new Vector()})}}
 const element={style:{},addEventListener(){},removeEventListener(){},setAttribute(){},remove(){}};
 const THREE={Scene:class{add(){}},Color:class{},Raycaster:class{},Vector2:class{},PerspectiveCamera:class{position=new Vector();updateProjectionMatrix(){}},WebGLRenderer:class{domElement=element;setPixelRatio(){}setSize(){}render(){}setAnimationLoop(){}dispose(){}},BoxGeometry:Geometry,SphereGeometry:Geometry,TorusGeometry:Geometry,ConeGeometry:Geometry,Mesh,MeshStandardMaterial:class{color={set(){}};dispose(){}},HemisphereLight:class{},DirectionalLight:class{position=new Vector()}};
 const OrbitControls=class{update(){}addEventListener(){}dispose(){}};
 const previous=globalThis.ResizeObserver;
 globalThis.ResizeObserver=class{observe(){}disconnect(){}};
 try{
 const input={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:.5,metalness:.2}]};
 const mounted=mountInteractiveScene({clientWidth:100,clientHeight:100,appendChild(){}},input,{THREE,OrbitControls});
 assert.ok(mounted);
 for(const geometry of ['sphere','torus','cone','box'])assert.equal(mounted.updateObject(0,{geometry}),true);
 mounted.dispose();mounted.dispose();
 assert.equal(resources.length,5);assert.deepEqual(resources.map(g=>g.count),[1,1,1,1,1]);
 }finally{if(previous===undefined)delete globalThis.ResizeObserver;else globalThis.ResizeObserver=previous;}
});
