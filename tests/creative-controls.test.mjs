import test from 'node:test';
import assert from 'node:assert/strict';
import {CREATIVE_CONTROL_IDS,isCreativeControl,creativeControlCss,defaultCreativeControl} from '../src/engine/creative-controls.js';
import {ART_DIRECTION_PRESETS,validateArtDirectionPresets} from '../src/engine/art-direction-presets.js';
import {buildConcept,generate,ARCHETYPE_IDS,BUTTONS,exportProject} from '../src/engine/index.js';
import {renderPageStyle,validatePageStyle} from '../src/engine/ai-art-layout.js';
import {full} from './helpers.mjs';

test('creative controls have 17 distinct selectable CSS materials with rounded geometry and accessible motion',()=>{
 assert.equal(CREATIVE_CONTROL_IDS.length,17);
 assert.equal(new Set(CREATIVE_CONTROL_IDS.map(id=>creativeControlCss(id))).size,17);
 for(const id of CREATIVE_CONTROL_IDS){
  const css=creativeControlCss(id);
  assert.match(css,/border-radius:\d+px/);
  assert.match(css,/box-shadow:/);
  assert.match(css,/:active\{transform:/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/--uds-control:/);
  assert.ok(BUTTONS[id]);
  const result=generate({...full,buttonStyle:id});
  assert.equal(result.concept.visualSystem.button.id,id);
  assert.ok(result.html.includes('--uds-control:'+id));
  assert.deepEqual(result.audit.errors,[]);
  assert.equal(generate(exportProject(result.project)).concept.visualSystem.button.id,id);
 }
 assert.equal(creativeControlCss('constructor'),'');
});
test('all automatic architecture and recipe choices use creative-only controls, legacy manual style preserved',()=>{
 const selected=new Set();
 for(const architecture of ARCHETYPE_IDS)for(let i=0;i<20;i++){
  const result=buildConcept({...full,architecture,id:'creative-'+architecture+'-'+i,brand:'Brand '+i,niche:['студия йоги','ювелирная мастерская','кафе','ремонт','архитектурное бюро'][i%5],buttonStyle:''}).visualSystem;
  assert.ok(isCreativeControl(result.button.id),architecture);
  assert.equal(result.typography2.buttonAnimation,'none');
  selected.add(result.button.id);
 }
 assert.ok(selected.size>=12);
 assert.deepEqual(validateArtDirectionPresets(),[]);
 for(const artDirectionPreset of Object.keys(ART_DIRECTION_PRESETS)){
  assert.ok(isCreativeControl(buildConcept({...full,artDirectionPreset}).visualSystem.button.id));
  assert.equal(buildConcept({...full,artDirectionPreset,buttonStyle:'outline'}).visualSystem.button.id,'outline');
 }
});
test('AI pageStyle accepts only creative style IDs and selects one material even for legacy output',()=>{
 for(const id of CREATIVE_CONTROL_IDS){
  assert.deepEqual(validatePageStyle({controlStyle:id}),{controlStyle:id});
  const css=renderPageStyle({controlStyle:id});
  assert.match(css,new RegExp('--uds-control:'+id+';'));
  assert.equal((css.match(/--uds-control:/g)||[]).length,1);
 }
 for(const id of ['outline','solid','constructor','url(https://evil.test)',{id:'crystal'}])assert.equal(validatePageStyle({controlStyle:id}),null);
 const names=Array.from({length:20},(_,i)=>'Brand '+i);
 assert.ok(new Set(names.map(defaultCreativeControl)).size>=8);
 assert.match(renderPageStyle(undefined,'Brand 1'),/--uds-control:/);
 assert.ok(renderPageStyle({controlStyle:'crystal'},'',true).includes('.ai-element:not([data-ai-spatial-ui="surface"]) a'), 'preserve explicit AI spatial materials and contour');
});
