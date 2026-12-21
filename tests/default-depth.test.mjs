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
test('AI preview creates editable depth for sections, headings, copy, actions and photos',async()=>{
 let calls=0;
 const request=async()=>{calls++;return composition};
 const preview=await generateAiPreview(project,{request});
 assert.equal(preview.source,'ai');
 assert.equal(calls,1);
 assert.equal(preview.spatialUi.surfaces,4);
 assert.equal(preview.spatialUi.extrusions,1);
 assert.match(preview.html,/data-ai-spatial-role="heading"/);
 assert.match(preview.html,/data-ai-spatial-role="image"/);
 assert.match(preview.html,/data-ai-spatial-role="action"/);
 assert.match(preview.html,/data-ai-spatial-role="text"/);
 assert.match(preview.html,/--sp-facet-image:url\(data:image\/svg\+xml,/);
 assert.doesNotMatch(preview.html,/<script/);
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


test('expanded default relief covers lists and metrics while retaining soft, off, authored edges and original content',()=>{
 const draft=structuredClone(composition),section=draft.sections[0];
 section.elements.push({role:'list',contentKey:'features',column:1,span:12,row:5,mobileOrder:5},{role:'metric',contentKey:'number',column:1,span:12,row:6,mobileOrder:6});
 const design={composition:draft};
 const before=JSON.stringify(design);
 const strong=completeDepth(design).composition.sections[0];
 const soft=completeDepth(design,'soft').composition.sections[0];
 assert.ok(strong.style.spatial.depth>=5);
 assert.equal(strong.elements[4].style.spatial.type,'surface');
 assert.ok(strong.elements[4].style.spatial.depth<=4);
 assert.equal(strong.elements[5].style.spatial.type,'extrusion');
 assert.equal(soft.style.spatial,undefined);
 assert.equal(soft.elements[1].style.spatial,undefined);
 assert.equal(soft.elements[4].style.spatial,undefined);
 assert.equal(completeDepth(design,'off'),design);
 assert.equal(JSON.stringify(design),before);
 const layered=completeDepth({composition:{sections:[{...section,style:{edge:[1,20,1]}}]}}).composition.sections[0];
 assert.deepEqual(layered.style.edge,[1,20,1]);
 assert.equal(layered.style.spatial,undefined);
 assert.equal(layered.elements[4].style.spatial.type,'surface');
});
