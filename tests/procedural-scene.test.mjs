import test from 'node:test';
import assert from 'node:assert/strict';
import {generateProceduralScene as generate,proceduralPreviewScene} from '../src/engine/procedural-scene.js';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';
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


test('explicit bilingual scene direction is validated and persisted',()=>{
 const ru=generate('Сфера, тёплый свет, экспозиция 1,4, свечение 50%, вид сверху');
 assert.deepEqual(ru.scene.look,{lighting:'warm',exposure:1.4,bloom:.5});
 assert.equal(ru.cameraAngle,'high');
 assert.deepEqual(ru.scene.camera,[0,6.8,3.2]);
 const en=generate('cube, dramatic lighting, exposure 2.2, bloom 0.6, three-quarter view');
 assert.deepEqual(en.scene.look,{lighting:'dramatic',exposure:2.2,bloom:.6});
 assert.equal(en.cameraAngle,'three-quarter');
 assert.deepEqual(importSceneProject(exportSceneProject(en.scene)).scene,en.scene);
 assert.deepEqual(generate('5 golden spheres').lookOverrides,{});
 assert.equal(generate('sphere, daylight, side view').scene.look.lighting,'daylight');
 assert.equal(generate('sphere, softbox, low angle').cameraAngle,'low');
 assert.equal(generate('sphere, studio lighting, front view').cameraAngle,'front');
 assert.equal(generate('sphere, cinematic lighting').scene.look.lighting,'cinematic');
});

test('exposure and new bloom requests honor device budgets',()=>{
 assert.equal(generate('sphere, exposure -5').scene.look.exposure,.25);
 assert.equal(generate('sphere, exposure 900').scene.look.exposure,3);
 assert.equal(generate('sphere, bloom .5').scene.look.bloom,.5);
 assert.equal(generate('sphere, bloom -5').scene.look.bloom,0);
 assert.equal(generate('sphere, bloom 900').scene.look.bloom,1);
 assert.equal(generate('sphere, bloom 90%',{mobile:true}).scene.look.bloom,.15);
 assert.equal(generate('sphere, bloom 90%',{mode:'minimal'}).scene.look.bloom,0);
 assert.equal(generate('sphere, bloom .5, no bloom',{mode:'cinematic'}).scene.look.bloom,0);
});

test('preview retains existing look and applies the same model with opt-in overrides',()=>{
 const initial=generate('cube').scene;
 initial.look={lighting:'softbox',exposure:1.75,bloom:.4};
 const base=generate('sphere');
 const preview=proceduralPreviewScene(base,initial.look);
 assert.deepEqual(preview.look,initial.look);
 const explicit=generate('sphere, warm light, top view, no bloom');
 const updated=proceduralPreviewScene(explicit,initial.look);
 assert.deepEqual(updated.look,{lighting:'warm',exposure:1.75,bloom:0});
 assert.deepEqual(initial.look,{lighting:'softbox',exposure:1.75,bloom:.4});
 assert.notEqual(renderSceneFallback({...updated,look:initial.look}),renderSceneFallback(updated));
 assert.notEqual(renderSceneFallback({...updated,camera:[0,0,7.5]}),renderSceneFallback(updated));
 const editor=createSceneEditorSession(initial);
 assert.ok(editor.applyComposition(updated));
 assert.deepEqual(editor.snapshot().scene,updated);
 editor.undo();
 assert.deepEqual(editor.snapshot().scene,initial);
});

test('automatic geometry follows the site subject, preserves explicit direction and stays exportable',()=>{
 const subjects=[['Мебель','steps','box'],['Кофейня','wave','spindle'],['Фотограф','arc','torus'],
  ['Клиника','wave','droplet'],['Ювелирные украшения','arc','octahedron'],['SaaS','steps','octahedron'],['Фитнес','wave','knot']];
 for(const [niche,layout,hero] of subjects){
  const options={niche,brand:'Private brand',mode:'minimal',mobile:true,reducedMotion:true};
  const text='Светлая композиция';
  const result=generate(text,options);
  assert.equal(result.layout,layout,niche);
  assert.equal(result.scene.objects[0].geometry,hero,niche);
  assert.equal(result.scene.objects.length,4);
  assert.equal(result.scene.look.bloom,0);
  assert.equal(result.direction.motion,false);
  assert.deepEqual(result,generate(text,options));
  assert.notDeepEqual(result.scene,generate(text,{...options,brand:'Другой бренд'}).scene);
  assert.notDeepEqual(result.scene,generate(text,{...options,variant:1}).scene);
  assert.deepEqual(importSceneProject(exportSceneProject(result.scene)).scene,result.scene);
  assert.doesNotMatch(renderSceneFallback(result.scene),/Private brand/);
  assert.deepEqual(generate(brief,options),generate(brief,{...options,niche:'',brand:''}));
  assert.equal(generate('по спирали',options).layout,'spiral');
 }
 const directional=generate('Кофейня, вид сверху, мягкий свет');
 assert.equal(directional.layout,'wave');
 assert.deepEqual(directional.scene.camera,[0,6.8,3.2]);
 assert.equal(directional.scene.look.lighting,'softbox');
 const look={lighting:'dramatic',exposure:.7,bloom:0};
 assert.deepEqual(proceduralPreviewScene(generate('Кофейня'),look).look,look);
});

test('generated niche arrangements have distinct centers, one focal form and bounded depth',()=>{
 for(const niche of ['Кофейня','Фотограф','Мебель']){
  for(let variant=0;variant<40;variant++){
   const {scene}=generate('Мастерская',{niche,variant});
   const [first,...rest]=scene.objects;
   assert.ok(rest.every(o=>o.scale<first.scale*.55));
   for(const [i,o] of scene.objects.entries()){
    assert.ok(Math.hypot(...o.position)+o.scale/2<2.8);
    for(const other of scene.objects.slice(i+1)){
     const distance=Math.hypot(...o.position.map((v,j)=>v-other.position[j]));
     assert.ok(distance>=(o.scale+other.scale)*.5,niche+' '+variant+' '+i);
    }
   }
  }
 }
});
