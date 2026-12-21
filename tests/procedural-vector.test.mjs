import test from 'node:test';
import assert from 'node:assert/strict';
import {generateVectorArt,exportVectorArt} from '../src/engine/procedural-vector.js';
import {renderEnrichment} from '../src/engine/ai-enrichment-render.js';

test('local ornaments are deterministic and editable in data form',()=>{
 for(const brief of ['кристалл','паттерн','grid angular','лепестки']){
  const art=generateVectorArt(brief);
  assert.deepEqual(art,generateVectorArt(brief));
  assert.notEqual(art.svg,generateVectorArt(brief,{variant:1}).svg);
  assert.equal(art.svg,exportVectorArt(JSON.parse(JSON.stringify(art.scene))));
  assert.ok(art.scene.shapes.length<=17);
 }
});
test('brief contributes colors and geometry without injecting text or CSS',()=>{
 const art=generateVectorArt('паттерн кристалл #112233 #778899 <script>bad</script>');
 assert.equal(art.scene.shapes.length,16);
 assert.match(art.svg,/<polygon/);
 assert.match(art.svg,/#112233/);
 assert.match(art.svg,/#778899/);
 assert.doesNotMatch(art.svg,/script|style|bad/);
 assert.match(exportVectorArt(art.scene,{motion:true}),/prefers-reduced-motion:no-preference/);
 const result=renderEnrichment({html:'<main></main>',css:''},{},{graphic:{...art,svg:'<script>bad</script>'}});
 assert.ok(result.html.includes(art.svg));
 assert.doesNotMatch(result.html,/script/);
});

test('wave ribbons and broken arcs export as editable closed 3D contours',async()=>{
 const {convertSvgSceneTo3d}=await import('../src/engine/ai-scene-svg-bridge.js');
 for(const brief of ['Волны','Дуги','ribbons','arcs']){
  for(let variant=0;variant<40;variant++){
   const input=brief+' #165b94 #fd904a <script>bad</script>';
   const art=generateVectorArt(input,{variant});
   assert.deepEqual(art,generateVectorArt(input,{variant}));
   assert.notEqual(art.svg,generateVectorArt(input,{variant:variant+1}).svg);
   assert.doesNotMatch(art.svg,/script|bad/);
   assert.match(art.svg,/#165b94/);
   assert.match(art.svg,/#fd904a/);
   const scene=JSON.parse(JSON.stringify(art.scene));
   assert.equal(exportVectorArt(scene),art.svg);
   assert.ok(scene.shapes.length>=6&&scene.shapes.length<=10);
   for(const shape of scene.shapes){
    assert.equal(shape.type,'polygon');
    assert.ok(shape.points.length<=64);
    assert.ok(shape.points.every(point=>point.every(v=>v>=0&&v<=512)));
   }
   const result=convertSvgSceneTo3d(scene,{extrude:true});
   assert.ok(result.valid,brief+' '+variant);
   assert.equal(result.scene.objects.length,scene.shapes.length);
   assert.ok(result.scene.objects.every(o=>o.geometry==='extrusion'));
  }
 }
 assert.equal(generateVectorArt('паттерн волны').scene.shapes.length,16);
 assert.equal(generateVectorArt('кольца и дуги').scene.shapes[0].fillRule,'evenodd');
 assert.equal(generateVectorArt('радуга').scene.shapes[0].type,'path');
});
