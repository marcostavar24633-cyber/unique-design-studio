import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSpatialStyle,spatialStyleAttributes} from '../src/engine/ai-spatial-ui.js';
import {validateAiComposition,buildAiCompositionPrompt,generateAiComposition} from '../src/engine/ai-composition.js';
import {renderAiComposition} from '../src/engine/ai-composition-render.js';
import {editAiComposition} from '../src/engine/ai-composition-edit.js';

const el=(role,contentKey,row,spatial)=>({role,contentKey,column:1,span:12,row,mobileOrder:row,...(spatial?{style:{spatial}}:{})});
const fixture=()=>({sections:[{id:'intro',purpose:'Explain the product',style:{background:'#112233',foreground:'#ffffff',spatial:{type:'surface',depth:6,lightAngle:45,gloss:75,radius:14}},elements:[
 el('heading','title',1,{type:'extrusion',depth:5,lightAngle:180,gloss:20}),
 el('text','body',2,{type:'surface',depth:3,radius:4}),
 el('action','cta',3,{type:'surface',depth:8,radius:26,tiltX:4,tiltY:-6}),
 el('metric','metric',4,{type:'extrusion',depth:2}),
 el('image','photo',5,null)
]}]});
const content={title:'Custom <form> & shape',body:'A readable description.',cta:{label:'Contact',href:'#contact'},metric:'42',photo:{src:'data:image/png;base64,AAAA',alt:'Product photo'}};

test('spatial styles are optional, bounded and role-aware',()=>{
 assert.deepEqual(validateSpatialStyle(null,'section'),{});
 const result=validateAiComposition(fixture());
 assert.equal(result.valid,true);
 assert.deepEqual(result.composition.sections[0].elements[2].style.spatial,{type:'surface',depth:8,lightAngle:135,gloss:35,radius:26,tiltX:4,tiltY:-6});
 assert.equal(result.composition.sections[0].elements[4].style.spatial,undefined);
 assert.equal(validateSpatialStyle({type:'extrusion',depth:1},'heading').depth,1);
 for(const role of ['section','text','action','list','image'])assert.equal(validateSpatialStyle({type:'extrusion',depth:2},role),null);
});

test('reject invalid, untrusted or irrelevant spatial fields before rendering',()=>{
 const bad=[
  [],'surface',{}, {type:'surface',depth:0},{type:'surface',depth:13},
  {type:'surface',depth:Infinity},{type:'surface',depth:1.5},
  {type:'surface',depth:'8'},{type:'surface',depth:2,lightAngle:360},
  {type:'surface',depth:2,gloss:-1},{type:'surface',depth:2,radius:33},
  {type:'surface',depth:2,tiltY:9},{type:'surface',depth:2,css:'url(https://example.test)'},
  {type:'surface',depth:2,html:'<script>bad</script>'},{type:'extrusion',depth:2,radius:4}
 ];
 for(const raw of bad){
  const input=fixture();input.sections[0].elements[2].style.spatial=raw;
  assert.equal(validateAiComposition(input).valid,false,JSON.stringify(raw));
  assert.throws(()=>renderAiComposition(input,content));
 }
 assert.equal(validateSpatialStyle({type:'surface',depth:2,tiltX:4},'section'),null);
 assert.deepEqual(spatialStyleAttributes({type:'surface',depth:'1; color:red'},'action'),{attribute:'',variables:''});
});

test('render produces distinct procedural CSS, accessible semantic HTML and unchanged content',()=>{
 const {html,css}=renderAiComposition(fixture(),content);
 assert.match(html,/data-ai-spatial-ui="surface"[^>]*class="ai-section" id="ai-intro"/);
 assert.match(html,/--sp-section-bg:#112233/);
 assert.match(html,/data-ai-spatial-ui="extrusion" data-ai-spatial-role="heading"/);
 assert.match(html,/<h1>Custom &lt;form&gt; &amp; shape<\/h1>/);
 assert.match(html,/<a href="#contact">Contact<\/a>/);
 assert.match(html,/<p>A readable description\.<\/p>/);
 assert.match(html,/--sp-tilt-x:4deg;--sp-tilt-y:-6deg/);
 assert.match(html,/--sp-radius:26px/);
 assert.match(css,/perspective\(600px\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/forced-colors:active/);
 assert.match(css,/focus-visible/);
 assert.doesNotMatch(html,/<script|<canvas|<iframe/);
 assert.doesNotMatch(css,/url\(/);
 assert.notEqual(spatialStyleAttributes({type:'surface',depth:8,lightAngle:0},'action').variables,spatialStyleAttributes({type:'surface',depth:8,lightAngle:90},'action').variables);
});

test('flat old projects have precisely the same contract without spatial CSS',()=>{
 const input=fixture();
 delete input.sections[0].style.spatial;
 for(const e of input.sections[0].elements)delete e.style;
 const {html,css}=renderAiComposition(input,content);
 assert.doesNotMatch(html,/data-ai-spatial-ui|--sp-/);
 assert.doesNotMatch(css,/data-ai-spatial-ui|--sp-/);
 assert.ok(validateAiComposition(input).valid);
});

test('existing AI generation prompt retains style through validation and serialization',async()=>{
 const brief={content,requiredKeys:Object.keys(content)};
 const prompt=buildAiCompositionPrompt(brief);
 assert.match(prompt,/Optional spatial UI/);
 assert.match(prompt,/Omit spatial styling when it would distract/);
 const result=await generateAiComposition(brief,{request:async()=>JSON.stringify(fixture())});
 assert.equal(result.source,'ai');
 const restored=validateAiComposition(JSON.parse(JSON.stringify(result.composition)));
 assert.deepEqual(restored.composition,result.composition);
 assert.deepEqual(renderAiComposition(restored.composition,content),renderAiComposition(result.composition,content));
});

test('existing composition editor can change or clear depth without modifying original',()=>{
 const source=fixture(),before=JSON.stringify(source);
 const edited=editAiComposition(source,{type:'element-style',sectionId:'intro',elementIndex:2,style:{spatial:{type:'surface',depth:4,radius:0}}});
 assert.equal(edited.valid,true);
 assert.equal(edited.composition.sections[0].elements[2].style.spatial.radius,0);
 const clear=editAiComposition(edited.composition,{type:'element-style',sectionId:'intro',elementIndex:2,style:{spatial:null}});
 assert.equal(clear.valid,true);
 assert.equal(clear.composition.sections[0].elements[2].style.spatial,undefined);
 assert.equal(JSON.stringify(source),before);
});

test('spatial effects cannot waive existing section contrast checks',()=>{
 const input=fixture();
 input.sections[0].style.foreground='#223344';
 assert.equal(validateAiComposition(input).valid,false);
});

test('spatial section radius overrides legacy radius while enabled and restores it when cleared',()=>{
 const input=fixture();
 input.sections[0].style.radius=40;
 input.sections[0].style.spatial.radius=14;
 const sectionTag=renderAiComposition(input,content).html.match(/<section[^>]*>/)[0];
 assert.match(sectionTag,/--sp-radius:14px/);
 assert.doesNotMatch(sectionTag,/border-radius:40px/);
 delete input.sections[0].style.spatial;
 assert.match(renderAiComposition(input,content).html.match(/<section[^>]*>/)[0],/border-radius:40px/);
});
