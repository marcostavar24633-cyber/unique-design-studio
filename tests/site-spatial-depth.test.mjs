import test from 'node:test';
import assert from 'node:assert/strict';
import {generate,autopilot,fromAiLanding,normalizeProject,exportProject} from '../src/engine/index.js';
import {siteDepthCss,resolveSurfaceDepth,SURFACE_DEPTH_MODES} from '../src/engine/site-depth.js';

test('four bounded spatial modes including explicit off',()=>{
 assert.deepEqual(Object.keys(SURFACE_DEPTH_MODES),['off','soft','spatial','cinematic']);
 assert.equal(resolveSurfaceDepth(undefined),'spatial');
 assert.equal(resolveSurfaceDepth('untrusted;{}'),'spatial');
 assert.equal(siteDepthCss({surfaceDepth:'off'}),'');
 for(const mode of ['soft','spatial','cinematic']){
  const css=siteDepthCss({surfaceDepth:mode});
  assert.ok(css.includes('--uds-depth-mode:'+mode));
  assert.ok(css.includes('perspective:1200px'));
  assert.ok(css.includes('rotate:y -'));
  assert.ok(css.includes('border-inline-end:var(--uds-edge)'));
  assert.ok(css.includes('.hero h1,.ds-section h2'));
  assert.ok(css.includes('.gallery>li>figure'));
  assert.ok(css.includes('prefers-reduced-motion:reduce'));
 }
 assert.ok(SURFACE_DEPTH_MODES.cinematic.edge>SURFACE_DEPTH_MODES.spatial.edge);
});
test('standard/local and AI text generation retain spatial choice through export and render',()=>{
 for(const mode of ['off','soft','spatial','cinematic']){
  const input={niche:'Архитектурная студия',brand:'FORMA',tier:'luxury',surfaceDepth:mode};
  const local=autopilot(input).project;
  const remote=fromAiLanding({title:'Архитектура и интерьеры',description:'Проектирование пространств',cta:'Обсудить проект'},input).project;
  for(const raw of [local,remote]){
   assert.equal(raw.surfaceDepth,mode);
   const saved=exportProject(normalizeProject(raw));
   assert.equal(saved.surfaceDepth,mode);
   const result=generate(saved);
   assert.equal(result.html.includes('--uds-depth-mode:'+mode),mode!=='off');
   if(mode==='off')assert.ok(!result.html.includes('--uds-depth-mode:'));
  }
 }
});

test('AI composition uses selected depth without overwriting authored geometry',async()=>{
 const {completeDepth}=await import('../src/engine/ai-spatial-depth.js');
 const element=(role,contentKey,row,style)=>({role,contentKey,column:1,span:12,row,mobileOrder:row,...(style?{style}:{})});
 const design={composition:{sections:[{id:'intro',purpose:'Offer',style:{background:'#112233',foreground:'#ffffff',radius:48},elements:[
  element('heading','title',1),element('action','cta',2),
  element('image','photo',3,{spatial:{type:'surface',depth:2,radius:12}})
 ]}]}};
 const original=JSON.stringify(design);
 assert.equal(completeDepth(design,'off'),design);
 const soft=completeDepth(design,'soft').composition.sections[0];
 const deep=completeDepth(design,'cinematic').composition.sections[0];
 assert.equal(deep.style.spatial.type,'surface');
 assert.equal(deep.style.spatial.radius,32);
 assert.equal(deep.elements[0].style.spatial.type,'extrusion');
 assert.ok(deep.elements[0].style.spatial.depth>soft.elements[0].style.spatial.depth);
 assert.ok(deep.elements[1].style.spatial.depth>soft.elements[1].style.spatial.depth);
 assert.equal(deep.elements[2].style.spatial.depth,2);
 assert.equal(JSON.stringify(design),original);
});


test('default site depth extends to controls, navigation, text panels and vector motifs without altering flat or soft designs',()=>{
 const css=siteDepthCss({});
 for(const selector of ['.site-head','.foot','.ds-field','.gallery-carousel__button','.about__text','.feature-grid__item','.uds-team-card>img','.motif__geometry','.uds-metric__track'])assert.ok(css.includes(selector),selector);
 assert.match(css,/drop-shadow\(/);
 assert.match(css,/inset 0 2px 5px/);
 assert.doesNotMatch(siteDepthCss({surfaceDepth:'soft'}),/motif__geometry|--uds-rim/);
 assert.equal(siteDepthCss({surfaceDepth:'off'}),'');
 const site=generate({brand:'Vector',niche:'Архитектурная студия',title:'Проектирование',description:'Свет и объём'});
 assert.match(site.html,/--uds-depth-mode:spatial/);
 assert.match(site.html,/class="motif__geometry"/);
 assert.match(site.html,/class="motif__rim"/);
});
