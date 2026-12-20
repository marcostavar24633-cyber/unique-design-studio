import test from 'node:test';
import assert from 'node:assert/strict';
import {compileSceneAssembly} from '../src/engine/scene-assembly.js';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';
import {renderEnrichment} from '../src/engine/ai-enrichment-render.js';
import {scenePlayerMarkup} from '../src/engine/scene-player.js';
import {exportSceneProject,importSceneProject} from '../src/engine/ai-scene-project.js';

const input=()=>({background:'#ffffff',camera:[0,0,8],assemblies:[{
 part:'Корпус',color:'#123456',position:[1,0,0],rotation:[0,0,Math.PI/2],scale:2,
 children:[
  {geometry:'box',position:[1,0,0],scale:.5},
  {part:'Крышка',geometry:'sphere',position:[0,1,0],scale:.25,color:'#abcdef'}
 ]
}]});
test('parent transforms, material inheritance and named subparts are baked into scene',()=>{
 const compiled=compileSceneAssembly(input());
 assert.equal(compiled.valid,true);
 const [body,lid]=compiled.scene.objects;
 assert.equal(body.part,'Корпус');
 assert.equal(body.geometry,'box');
 assert.ok(Math.abs(body.position[0]-1)<1e-10);
 assert.ok(Math.abs(body.position[1]-2)<1e-10);
 assert.equal(body.scale,1);
 assert.equal(body.color,'#123456');
 assert.equal(lid.part,'Крышка');
 assert.equal(lid.color,'#abcdef');
 assert.equal(lid.scale,.5);
 assert.ok(renderSceneFallback(compiled.scene).includes('<svg'));
 assert.match(scenePlayerMarkup(compiled.scene),/Крышка/);
 assert.deepEqual(importSceneProject(exportSceneProject(compiled.scene)).scene,compiled.scene);
});
test('repeats are deterministic and normalized without extra schema fields',()=>{
 const first=compileSceneAssembly(input());
 assert.deepEqual(first,compileSceneAssembly(input()));
 assert.deepEqual(Object.keys(first.scene).sort(),['background','camera','objects']);
});
test('reject cycles, unsafe labels, excessive objects or depth, and invalid geometry',()=>{
 const cases=[];
 const cycle={children:[]};cycle.children.push(cycle);
 cases.push({assemblies:[cycle]});
 cases.push({assemblies:[{part:'<img>',geometry:'box'}]});
 cases.push({assemblies:[{children:Array.from({length:25},()=>({geometry:'box'}))}]});
 cases.push({assemblies:[{geometry:'constructor'}]});
 cases.push({assemblies:[{geometry:'box',scale:6}]});
 cases.push({assemblies:[{geometry:'sphere',position:[11,0,0]}]});
 let deep={geometry:'box'};for(let i=0;i<6;i++)deep={children:[deep]};
 cases.push({assemblies:[deep]});
 for(const c of cases)assert.equal(compileSceneAssembly({...input(),...c}).valid,false);
});
test('nested rotations and scaling stay within runtime bounds',()=>{
 for(let t=0;t<25;t++){
  const angle=t*.17;
  const result=compileSceneAssembly({background:'#ffffff',camera:[0,0,8],assemblies:[{
   rotation:[angle,angle/2,-angle/3],scale:1.5,children:[{geometry:'torus',rotation:[angle/3,0,angle/4],scale:.5}]
  }]});
  assert.ok(result.valid,'test angle '+angle);
  assert.ok(result.scene.objects[0].rotation.every(Number.isFinite));
 }
});

test('AI First explicitly renders compound scene in site preview and HTML export',()=>{
 const spatial=compileSceneAssembly(input());
 const preview=renderEnrichment({html:'<main></main>',css:''},{},{spatial});
 assert.deepEqual(preview.warnings,[]);
 assert.match(preview.html,/ai-scene-fallback/);
 const exported=renderEnrichment({html:'<main></main>',css:''},{},{spatial},{interactive:true});
 assert.match(exported.html,/data-uds-player/);
 assert.match(exported.html,/Крышка/);
});

test('shared part descriptors can be reused in independent groups without being treated as cycles',()=>{
 const shared={geometry:'box',position:[.5,0,0],scale:.5};
 const compiled=compileSceneAssembly({background:'#ffffff',camera:[0,0,8],assemblies:[
  {part:'Левая',position:[-2,0,0],children:[shared]},
  {part:'Правая',position:[2,0,0],children:[shared]}
 ]});
 assert.equal(compiled.valid,true);
 assert.equal(compiled.partCount,2);
 assert.deepEqual(compiled.scene.objects.map(o=>o.position),[[-1.5,0,0],[2.5,0,0]]);
 assert.deepEqual(compiled.scene.objects.map(o=>o.part),['Левая','Правая']);
 assert.deepEqual(compiled,compileSceneAssembly({background:'#ffffff',camera:[0,0,8],assemblies:[
  {part:'Левая',position:[-2,0,0],children:[shared]},
  {part:'Правая',position:[2,0,0],children:[shared]}
 ]}));
});

test('shared references still respect the maximum expanded object budget',()=>{
 const shared={geometry:'sphere'};
 const compiled=compileSceneAssembly({background:'#ffffff',camera:[0,0,8],assemblies:[
  {children:Array.from({length:24},()=>shared)},
  {children:[shared]}
 ]});
 assert.equal(compiled.valid,false);
});

test('assembly preserves local deformations without leaking to sibling meshes',()=>{
 const scene=input();
 const operations=[{type:'twist',amount:1},{type:'taper',amount:.3}];
 scene.assemblies[0].children[0].deformations=operations;
 const compiled=compileSceneAssembly(scene);
 assert.equal(compiled.valid,true);
 assert.deepEqual(compiled.scene.objects[0].deformations,operations);
 assert.equal(compiled.scene.objects[1].deformations,undefined);
 assert.deepEqual(importSceneProject(exportSceneProject(compiled.scene)).scene,compiled.scene);
 assert.match(scenePlayerMarkup(compiled.scene),/"deformations":/);
 scene.assemblies[0].children[0].deformations=[{type:'twist',amount:99}];
 assert.equal(compileSceneAssembly(scene).valid,false);
 scene.assemblies[0].children[0].deformations=operations;
 scene.assemblies[0].deformations=operations;
 assert.equal(compileSceneAssembly(scene).valid,false);
});

test('assembly rejects sparse position and rotation vectors',()=>{
 for(const key of ['position','rotation']){
  const scene=input();scene.assemblies[0][key]=[0,,0];
  assert.equal(compileSceneAssembly(scene).valid,false);
 }
 assert.equal(compileSceneAssembly(input()).valid,true);
});

test('assembly rejects malformed optional flat objects',()=>{
 for(const objects of [null,{},'invalid',42])assert.equal(compileSceneAssembly({...input(),objects}).valid,false);
 assert.equal(compileSceneAssembly({...input(),objects:[]}).valid,true);
 assert.equal(compileSceneAssembly(input()).valid,true);
});

test('assembly leaf material presets match flat scene semantics',()=>{
 const scene=input();scene.assemblies[0].children[0].materialPreset='chrome';
 const result=compileSceneAssembly(scene);assert.equal(result.valid,true);
 assert.equal(result.scene.objects[0].metalness,1);assert.equal(result.scene.objects[0].roughness,.12);
 assert.equal(result.scene.objects[1].metalness,.15);
 scene.assemblies[0].children[0].materialPreset='unknown';assert.equal(compileSceneAssembly(scene).valid,false);
});
