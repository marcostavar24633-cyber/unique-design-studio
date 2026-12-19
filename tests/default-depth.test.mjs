import test from 'node:test';
import assert from 'node:assert/strict';
import {generate,generateAiPreview,normalizeProject} from '../src/engine/index.js';
import {completeDepth} from '../src/engine/ai-spatial-depth.js';
import {examples} from './helpers.mjs';

const project={title:'Collection',description:'Original objects',brand:'Form',cta:'Catalog',ctaUrl:'#catalog',images:{hero:'https://example.com/image.jpg'}};
const composition={sections:[{id:'one',purpose:'Offer',elements:['title','description','cta','hero'].map((contentKey,i)=>({
 contentKey,role:['heading','text','action','image'][i],column:1,row:i+1,span:12,mobileOrder:i+1
}))}]};

test('site relief defaults on across examples, respects project-level opt-out and drops unused CSS',()=>{
 for(const example of examples){
  const site=generate(example);
  assert.match(site.html,/--uds-depth-mode:spatial/);
  assert.match(site.html,/--uds-edge:9px/);
  assert.match(site.html,/border-inline-end:var\(--uds-edge\)/);
  assert.match(site.html,/perspective:1200px/);
  const flat=generate({...example,surfaceDepth:'off'});
  assert.doesNotMatch(flat.html,/--uds-(?:depth-mode|edge|heading-depth|lift)/);
  assert.equal(flat.exported.surfaceDepth,'off');
  if(!site.html.includes('class="uds-quiz"')&&!site.concept.homepage.sectionOrder.some(id=>['team','testimonials','cases','pricing','stats','quiz'].includes(id)))assert.doesNotMatch(site.html,/\.uds-quiz\{/);
 }
});
test('AI preview creates editable relief locally for headings, actions and photos',async()=>{
 let calls=0;
 const request=async()=>{calls++;return composition};
 const preview=await generateAiPreview(project,{request});
 assert.equal(preview.source,'ai');
 assert.equal(calls,1);
 assert.equal(preview.spatialUi.surfaces,2);
 assert.equal(preview.spatialUi.extrusions,1);
 assert.match(preview.html,/data-ai-spatial-role="heading"/);
 assert.match(preview.html,/data-ai-spatial-role="image"/);
 assert.match(preview.html,/data-ai-spatial-role="action"/);
 assert.doesNotMatch(preview.html,/data-ai-spatial-role="text"|<script/);
 assert.equal(composition.sections[0].elements[2].style,undefined);
 const flat=await generateAiPreview(normalizeProject({...project,surfaceDepth:'off'}),{request});
 assert.doesNotMatch(flat.html,/data-ai-spatial-ui/);
});
test('individual surfaces survive completion and keep lighting from the section',()=>{
 const draft=structuredClone(composition),section=draft.sections[0];
 section.style={gap:8,spatial:{type:'surface',depth:4,lightAngle:210}};
 section.elements[2].style={spatial:{type:'surface',depth:10,radius:5}};
 const result=completeDepth({composition:draft});
 const elements=result.composition.sections[0].elements;
 assert.equal(elements[2].style.spatial.depth,10);
 assert.equal(elements[2].style.spatial.radius,5);
 assert.equal(elements[3].style.spatial.depth,4);
 assert.equal(elements[3].style.spatial.lightAngle,210);
 assert.equal(completeDepth(result),result);
});

test('automatic depth respects flat art direction and the page light including zero degrees',()=>{
 const draft=structuredClone(composition);
 draft.lighting={angle:0};
 const flat={composition:draft,direction:{spatialIntent:{mode:'flat',rationale:'Dense editorial copy'}}};
 assert.equal(completeDepth(flat,'cinematic'),flat);
 const relief=completeDepth({composition:draft},'cinematic');
 const section=relief.composition.sections[0];
 assert.equal(section.style.spatial.lightAngle,0);
 for(const index of [0,2,3])assert.equal(section.elements[index].style.spatial.lightAngle,0);
 assert.equal(draft.sections[0].style,undefined);
});
