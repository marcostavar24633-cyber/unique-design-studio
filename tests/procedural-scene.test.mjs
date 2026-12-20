import test from 'node:test';
import assert from 'node:assert/strict';
import {generateProceduralScene as generate} from '../src/engine/procedural-scene.js';
import {createSceneEditorSession} from '../src/engine/ai-scene-session.js';
import {renderEnrichment} from '../src/engine/ai-enrichment-render.js';
import {importSceneProject,exportSceneProject} from '../src/engine/ai-scene-project.js';

const brief='Синий глянцевый узел, 5 золотых сфер на светлом фоне';
test('parses material and shape groups without sending text to the renderer',()=>{
 const {scene}=generate(brief);
 assert.equal(scene.objects.length,6);
 assert.equal(scene.objects[0].geometry,'knot');
 assert.equal(scene.objects[0].physical.clearcoat,1);
 assert.ok(scene.objects.slice(1).every(o=>o.geometry==='sphere'&&o.color==='#e3a650'&&o.metalness===1));
 assert.equal(generate('3 куба #213456 на тёмном фоне').scene.background,'#101525');
 const art=generate('2 glass crystals, 3 matte cones, 1 cylinder #123456, 2 rings');
 assert.equal(art.scene.objects[0].physical.transmission,.83);
 assert.equal(art.scene.objects[5].color,'#123456');
 assert.equal(art.scene.objects[7].geometry,'torus');
 assert.deepEqual(importSceneProject(exportSceneProject(scene)).scene,scene);
});

test('direction limits, stable variants and bounded input',()=>{
 for(const bad of ['',null,' '.repeat(3),'x'.repeat(1001)])assert.equal(generate(bad).valid,false);
 const text='24 золотых кристалла сетка';
 for(const [mode,limit] of [['minimal',4],['professional',8],['cinematic',16],['experimental',24]]){
  const result=generate(text,{mode});
  assert.equal(result.scene.objects.length,limit);
  assert.equal(result.limited,limit!==24);
  assert.deepEqual(generate(text,{mode}),result);
  assert.notDeepEqual(generate(text,{mode,variant:1}).scene,result.scene);
 }
 const mobile=generate(text,{mode:'experimental',mobile:true,reducedMotion:true});
 assert.equal(mobile.scene.objects.length,8);
 assert.equal(mobile.direction.motion,false);
 for(let variant=0;variant<100;variant++)assert.ok(generate('Абстракция',{variant}).valid);
});

test('apply once, undo, redo and reject an invalid scene without losing edits',()=>{
 const initial=generate('красный куб').scene;
 const saves=[];
 const editor=createSceneEditorSession(initial,{autosave:{schedule:s=>saves.push(s)}});
 const next=generate(brief).scene;
 assert.equal(editor.applyComposition({}),false);
 assert.ok(editor.applyComposition(next));
 assert.equal(editor.applyComposition(next),false);
 assert.equal(saves.length,1);
 editor.undo();
 assert.deepEqual(editor.snapshot().scene,initial);
 editor.redo();
 assert.deepEqual(editor.snapshot().scene,next);
});

test('procedural enrichment emits validated fallback only',()=>{
 const spatial=generate('Сфера <script>bad</script>');
 const output=renderEnrichment({html:'<main></main>',css:''},{},{spatial});
 assert.match(output.html,/ai-scene-fallback/);
 assert.doesNotMatch(output.html,/script|bad/);
});

test('layout words override the three comparison layouts',()=>{
 assert.deepEqual([0,1,2].map(variant=>generate(brief,{variant}).layout),['orbit','spiral','grid']);
 assert.equal(generate('3 куба по спирали').layout,'spiral');
 assert.equal(generate('3 куба по кругу',{variant:2}).layout,'orbit');
 assert.equal(generate('4 шара сетка').layout,'grid');
});

test('the brief assigns distinct physical finishes to each procedural shape',()=>{
 const {scene}=generate('frosted glass sphere, polished metal cone, brushed metal cylinder, glossy cube, acrylic ring');
 const byForm=Object.fromEntries(scene.objects.map(object=>[object.geometry,object]));
 assert.ok(byForm.sphere.physical.transmission>.8);
 assert.ok(byForm.sphere.roughness>.5);
 assert.ok(byForm.cone.roughness<byForm.cylinder.roughness);
 assert.equal(byForm.cone.metalness,1);
 assert.equal(byForm.box.physical.clearcoat,1);
 assert.equal(byForm.torus.physical.ior,1.49);
});
