import test from 'node:test';
import assert from 'node:assert/strict';
import {planScenePlacement,scenePlacementCandidates} from '../src/engine/ai-scene-placement.js';
import {generateScene} from '../src/engine/ai-scene.js';
import {renderAiComposition} from '../src/engine/ai-composition-render.js';
import {renderEnrichment} from '../src/engine/ai-enrichment-render.js';

const el=(role,contentKey,column,span,row,mobileOrder)=>({role,contentKey,column,span,row,mobileOrder});
const section=(id,purpose,elements)=>({id,purpose,elements});
const layout={sections:[
 section('intro','Introduction',[el('heading','title',1,12,1,1)]),
 section('product','Product construction and materials',[el('heading','product',1,6,1,1),el('text','detail',1,6,2,2)]),
 section('contact','Contact details',[el('heading','contact',1,12,1,1),el('action','cta',1,12,2,2)])
]};
const content={title:'Title',product:'Product',detail:'Description',contact:'Contact',cta:{label:'Contact',href:'#contact'}};
const input={background:'#ffffff',camera:[0,0,8],assemblies:[{part:'Frame',children:[{geometry:'box'},{geometry:'torus',position:[1,0,0]}]}]};
const scene=await generateScene({}, {request:async()=>input});

test('semantic selection chooses explanatory section and a genuinely empty desktop grid slot',()=>{
 assert.deepEqual(scenePlacementCandidates(layout).map(s=>s.sectionId),['intro','product']);
 const plan=planScenePlacement(layout);
 assert.deepEqual(plan,{status:'section',sectionId:'product',row:1,column:7,span:6,mobileOrder:3});
 assert.equal(planScenePlacement(layout,'intro').sectionId,'intro');
 assert.equal(planScenePlacement(layout,'contact').sectionId,'product');
 assert.equal(planScenePlacement(layout,'unknown').sectionId,'product');
 const occupied=layout.sections[1].elements.filter(e=>e.row===plan.row).flatMap(e=>Array.from({length:e.span},(_,k)=>e.column+k));
 assert.ok(Array.from({length:plan.span},(_,k)=>plan.column+k).every(c=>!occupied.includes(c)));
});

test('fully occupied composition receives a separate grid row and mobile order, never overlaps',()=>{
 const full={sections:[section('structure','Structure',[el('heading','title',1,12,1,1),el('text','detail',1,12,16,16)])]};
 assert.deepEqual(planScenePlacement(full),{status:'section',sectionId:'structure',row:17,column:1,span:12,mobileOrder:17});
});

test('AI may suggest only a known section ID; untrusted coordinates are ignored',async()=>{
 const sectionCandidates=scenePlacementCandidates(layout);
 const valid=await generateScene({}, {sectionCandidates,request:async prompt=>{
  assert.match(prompt,/placement object/);assert.match(prompt,/"sectionId":"product"/);
  assert.doesNotMatch(prompt,/"sectionId":"contact"/);
  return {...input,placement:{sectionId:'intro',column:1,span:99,html:'<script>bad</script>'}};
 }});
 assert.deepEqual(valid.placement,{sectionId:'intro'});
 for(const sectionId of ['contact','unknown','"><script>','__proto__',null]){
  const rejected=await generateScene({}, {sectionCandidates,request:async()=>({...input,placement:{sectionId}})});
  assert.equal(rejected.valid,true);assert.equal(rejected.placement,undefined);
 }
});

test('preview and interactive export place one scene inside the same selected section',()=>{
 const base=renderAiComposition(layout,content);
 const preview=renderEnrichment(base,layout,{spatial:scene});
 assert.deepEqual(preview.warnings,[]);
 assert.match(preview.html,/id="ai-product"[^>]*>[\s\S]*?data-ai-spatial-section="product"/);
 assert.equal((preview.html.match(/data-ai-spatial-section=/g)||[]).length,1);
 assert.ok(preview.html.indexOf('data-ai-spatial-section=')<preview.html.indexOf('id="ai-contact"'));
 assert.match(preview.html,/--scene-col:7;--scene-span:6;--scene-row:1;--scene-mobile:3/);
 assert.match(preview.css,/grid-column:var\(--scene-col\)/);
 assert.match(preview.css,/order:var\(--scene-mobile\)/);
 assert.doesNotMatch(preview.html,/<script/);
 const exported=renderEnrichment(base,layout,{spatial:scene},{interactive:true});
 assert.deepEqual(exported.warnings,[]);
 assert.match(exported.html,/data-ai-spatial-section="product"[^>]*>[\s\S]*data-uds-player/);
});

test('AI preference survives in asset, stale section and invalid utility target use safe fallback',()=>{
 const base=renderAiComposition(layout,content);
 const preferred={...scene,placement:{sectionId:'intro'}};
 assert.match(renderEnrichment(base,layout,{spatial:preferred}).html,/data-ai-spatial-section="intro"/);
 const edited={sections:layout.sections.slice(1)};
 const updated=renderEnrichment(renderAiComposition(edited,content),edited,{spatial:preferred});
 assert.match(updated.html,/data-ai-spatial-section="product"/);
 const missing=renderEnrichment({html:'<main></main>',css:''},layout,{spatial:scene});
 assert.equal(missing.html,'<main></main>');assert.deepEqual(missing.warnings,['Invalid spatial scene']);
});

test('utility-only compositions omit decorative scenes; standalone export remains compatible',()=>{
 const utilityOnly={sections:[layout.sections[2]]};
 const base=renderAiComposition(utilityOnly,content);
 assert.deepEqual(planScenePlacement(utilityOnly),{status:'no-fit'});
 for(const interactive of [false,true]){
  const result=renderEnrichment(base,utilityOnly,{spatial:scene},{interactive});
  assert.equal(result.html,base.html);assert.equal(result.css,base.css);
  assert.deepEqual(result.warnings,['No suitable section for spatial scene']);
 }
 const standalone=renderEnrichment({html:'<main></main>',css:''},{sections:[]},{spatial:scene});
 assert.match(standalone.html,/ai-scene-fallback/);
 assert.deepEqual(standalone.warnings,[]);
});

test('non-AI sources share the same semantic placement and preserve original assets',()=>{
 const base=renderAiComposition(layout,content);
 for(const source of ['procedural','project','assembly']){
  const spatial={...scene,source};
  const before=JSON.stringify(spatial);
  const result=renderEnrichment(base,layout,{spatial});
  assert.match(result.html,/data-ai-spatial-section="product"/);
  assert.equal(JSON.stringify(spatial),before);
 }
});
test('custom grids reserve the entire height of spanning items',()=>{
 const grid={sections:[section('product','Product',[
  {...el('heading','title',1,4,1,1),style:{rowSpan:2}},el('text','detail',5,4,2,2)
 ])]};
 grid.sections[0].style={columns:8};
 assert.deepEqual(planScenePlacement(grid),{status:'section',sectionId:'product',row:1,column:5,span:4,mobileOrder:3});
 grid.sections[0].elements[0].span=5;
 grid.sections[0].elements.pop();
 assert.equal(planScenePlacement(grid).row,3);
 assert.equal(planScenePlacement(grid).span,8);
});

test('exported motion retains desktop effects and bounds narrow viewport effects',()=>{
 const base=renderAiComposition(layout,content);
 const animation={source:'ai',effects:[{sectionId:'intro',trigger:'enter',duration:1200,delay:500,translateY:-40,opacity:0,scale:1.05}]};
 const result=renderEnrichment(base,layout,{animation});
 assert.deepEqual(result.warnings,[]);
 assert.match(result.css,/@media\(prefers-reduced-motion:no-preference\)/);
 assert.match(result.css,/translateY\(-40px\) scale\(1.05\)/);
 assert.match(result.css,/@media\(max-width:700px\)\{@keyframes ai-motion-0\{from\{opacity:0.7;transform:translateY\(-12px\)/);
 assert.match(result.css,/animation-duration:450ms;animation-delay:100ms/);
});

test('procedural geometry has a responsive appendix when no semantic slot exists',()=>{
 const utilityOnly={sections:[layout.sections[2]]};
 const base=renderAiComposition(utilityOnly,content);
 for(const interactive of [false,true]){
  const result=renderEnrichment(base,utilityOnly,{spatial:{...scene,source:'procedural'}},{interactive});
  assert.deepEqual(result.warnings,[]);
  assert.equal((result.html.match(/class="ai-spatial-appendix"/g)||[]).length,1);
  assert.match(result.html,interactive?/data-uds-player/:/ai-scene-fallback/);
  assert.match(result.css,/max-width:640px/);
  assert.ok(result.html.includes(base.html.replace('</main>','')));
  if(!interactive)assert.doesNotMatch(result.html,/<script/);
 }
});

test('SVG occupies a semantic slot only when no 3D asset competes for it',()=>{
 const base=renderAiComposition(layout,content);
 const graphic={source:'ai',scene:{width:100,height:100,shapes:[{type:'circle',cx:50,cy:50,r:20}]}};
 const alone=renderEnrichment(base,layout,{graphic});
 assert.deepEqual(alone.warnings,[]);
 assert.match(alone.html,/data-ai-spatial-section="product"[^>]*><div class="ai-decoration"/);
 const combined=renderEnrichment(base,layout,{graphic,spatial:scene});
 assert.deepEqual(combined.warnings,[]);
 assert.equal((combined.html.match(/data-ai-spatial-section=/g)||[]).length,1);
 assert.equal((combined.html.match(/class="ai-decoration"/g)||[]).length,1);
});
