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
