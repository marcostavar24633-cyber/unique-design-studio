import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAiComposition,validateAiComposition} from '../src/engine/ai-composition.js';
import {renderAiComposition} from '../src/engine/ai-composition-render.js';
const composition={sections:[{id:'intro',purpose:'Introduction',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]};
test('AI is preferred and content is escaped',async()=>{
 const brief={content:{title:'<script>alert(1)</script>'}};
 const result=await generateAiComposition(brief,{request:async()=>JSON.stringify(composition),fallback:()=>assert.fail('unexpected fallback')});
 assert.equal(result.source,'ai');
 const rendered=renderAiComposition(result.composition,brief.content);
 assert.ok(rendered.html.includes('&lt;script&gt;'));
 assert.ok(!rendered.html.includes('<script>'));
});
test('unknown content key triggers explicit fallback',async()=>{
 const result=await generateAiComposition({content:{}},{request:async()=>composition,fallback:()=>composition});
 assert.equal(result.source,'library');
 assert.match(result.fallbackReason,/Unknown content key/);
});
test('invalid placement is rejected',()=>{
 const bad=structuredClone(composition);bad.sections[0].elements[0].column=12;
 assert.equal(validateAiComposition(bad).valid,false);
});

test('generated image data URL survives rendering',()=>{
 const input=structuredClone(composition);
 input.sections[0].elements[0].role='image';
 const src='data:image/png;base64,AAAA';
 assert.ok(renderAiComposition(input,{title:{src,alt:'Example'}}).html.includes(src));
});
test('text role cannot accidentally render an image object',()=>{
 assert.throws(()=>renderAiComposition(composition,{title:{src:'https://example.com/image.png'}}),/Expected scalar content/);
});
test('unsafe image URL is rejected',()=>{
 const input=structuredClone(composition);
 input.sections[0].elements[0].role='image';
 assert.throws(()=>renderAiComposition(input,{title:{src:'javascript:alert(1)'}}),/Invalid image URL/);
});

test('AI section contrast rejects unreadable colors and accepts dark sections',()=>{
 const input=structuredClone(composition);
 input.sections[0].style={background:'#ffffff',foreground:'#eeeeee'};
 assert.equal(validateAiComposition(input).valid,false);
 input.sections[0].style={background:'#111111',foreground:'#ffffff'};
 assert.equal(validateAiComposition(input).valid,true);
});
test('AI layout rejects grid overlap and duplicate mobile order',()=>{
 const input=structuredClone(composition);
 const second={...input.sections[0].elements[0],mobileOrder:2};
 input.sections[0].elements.push(second);
 assert.equal(validateAiComposition(input).valid,false);
 second.row=2;
 second.mobileOrder=1;
 assert.equal(validateAiComposition(input).valid,false);
 second.mobileOrder=2;
 assert.equal(validateAiComposition(input).valid,true);
});

test('structural review penalizes missing required content and missing heading',async()=>{
 const {reviewAiComposition}=await import('../src/engine/ai-composition-review.js');
 const input=structuredClone(composition);
 input.sections[0].elements[0].role='text';
 const report=reviewAiComposition(input,{requiredKeys:['title','description']});
 assert.equal(report.score,65);
 assert.equal(report.method,'structural');
 assert.equal(report.issues.length,2);
});
test('structural review accepts valid basic composition',async()=>{
 const {reviewAiComposition}=await import('../src/engine/ai-composition-review.js');
 assert.equal(reviewAiComposition(composition,{requiredKeys:['title']}).score,100);
});
