import test from 'node:test';
import assert from 'node:assert/strict';
import {validateAiComposition,generateAiComposition,buildAiCompositionPrompt,planSectionRepair} from '../src/engine/ai-composition.js';
import {renderAiComposition} from '../src/engine/ai-composition-render.js';
import {editAiComposition} from '../src/engine/ai-composition-edit.js';
import {layoutSignature} from '../src/engine/ai-design-ranking.js';
import {reviewAiComposition} from '../src/engine/ai-composition-review.js';

const content={title:'Sculptural objects',description:'Made to order',about:'Materials',process:'Craft',details:'Finish',proof:'Samples'};
const e=(key,role='text',row=1)=>({role,contentKey:key,column:1,span:12,row,mobileOrder:row});
const first={id:'opening',purpose:'Offer',elements:[e('title','heading'),e('description','text',2)]};
const second={id:'material',purpose:'Materials',elements:[e('about','heading'),e('process','text',2)]};
const third={id:'proof',purpose:'Proof',elements:[e('details','heading'),e('proof','text',2)]};
const style={background:'#101c28',foreground:'#ffffff',displayFont:'editorial',bodyFont:'humanist',maxWidth:1600,gutter:20,mobileGutter:12,sectionGap:32,mobileGap:8,textMeasure:56,navAlign:'end',galleryColumns:4,galleryGap:24};
const original={pageStyle:style,sections:[{...first,style:{frameWidth:75,frameAlign:'end',minHeight:480,contentAlign:'center'}},second,third]};

test('page art direction and section framing generate real, distinct bounded CSS',()=>{
 const checked=validateAiComposition(original);assert.equal(checked.valid,true);
 assert.deepEqual(checked.composition.pageStyle,style);
 const {html,css}=renderAiComposition(checked.composition,content);
 assert.match(html,/data-ai-frame="true"/);assert.match(html,/--ai-frame-width:75%/);
 assert.match(html,/--ai-frame-left:auto;--ai-frame-right:0/);
 assert.match(css,/max-width:1600px/);assert.match(css,/font-family:Georgia/);
 assert.match(css,/margin-top:32px/);assert.match(css,/grid-template-columns:repeat\(4,minmax/);
 assert.match(css,/max-width:999px\)\{.ai-section\[data-ai-frame\]\{width:100%;margin-inline:0;min-height:0/);
 assert.notEqual(layoutSignature(checked.composition),layoutSignature(validateAiComposition({...original,sections:[first,second,third]}).composition));
 assert.deepEqual(editAiComposition(original,{type:'section-style',sectionId:'opening',style:{frameAlign:'start'}}).composition.pageStyle,style);
});
test('new page style rejects arbitrary CSS and invalid ranges, legacy documents remain unchanged',()=>{
 for(const pageStyle of [{bodyFont:'url(https://evil.test)'},{background:'#fff'},{background:'#000000',foreground:'#111111'},{gutter:100},{css:'evil'},{galleryColumns:0}]){
  assert.equal(validateAiComposition({...original,pageStyle}).valid,false);
 }
 for(const style of [{frameWidth:64},{frameAlign:'fixed'},{minHeight:1000}])assert.equal(validateAiComposition({sections:[{...first,style}]}).valid,false);
 const legacy=renderAiComposition({sections:[first]},content);
 assert.doesNotMatch(legacy.html,/data-ai-frame/);assert.doesNotMatch(legacy.css,/font-family:Georgia/);
});
test('optional invalid provider page style does not discard an otherwise valid layout; imports remain strict',async()=>{
 const candidate={...original,pageStyle:{bodyFont:'invalid'}};
 const result=await generateAiComposition({content,requiredKeys:['title']},{request:async()=>candidate,recoverLayout:true});
 assert.equal(result.source,'ai');assert.equal(result.composition.pageStyle,undefined);
 assert.ok(result.warnings.includes('invalid page style omitted'));
 assert.match(buildAiCompositionPrompt({content}),/frameWidth 65–100/);
});
test('repeated distinct content sections receive an advisory, but differentiated composition does not',()=>{
 const repeated={pageStyle:style,sections:[first,second,third]};
 assert.ok(reviewAiComposition(repeated,{content}).issues.some(i=>i.message.includes('repeat the same composition')));
 assert.ok(!reviewAiComposition(original,{content}).issues.some(i=>i.message.includes('repeat the same composition')));
});
test('local section repair preserves valid global visual decisions',()=>{
 const brief={content,uxArchitecture:{sections:[{id:'opening',contentKeys:['title','description']},{id:'material',contentKeys:['about','process']}]}};
 const plan=planSectionRepair({pageStyle:style,sections:[first,{...second,elements:[]}]},brief);
 assert.ok(plan);assert.deepEqual(plan.merge({sections:[second]}).pageStyle,style);
});

test('new artwork preserves model-owned spatial decisions and avoids identical raised copy cards',async()=>{
 const {completeDepth}=await import('../src/engine/ai-spatial-depth.js');
 const design={composition:original};
 const result=completeDepth(design,'cinematic');
 assert.equal(result.spatialUi.extrusions,1);
 assert.equal(result.spatialUi.surfaces,0);
 assert.equal(result.composition.sections[0].elements[1].style.spatial,undefined);
 assert.equal(completeDepth(result,'cinematic'),result);
});
