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
