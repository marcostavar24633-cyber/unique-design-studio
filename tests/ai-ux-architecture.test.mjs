import test from 'node:test';
import assert from 'node:assert/strict';
import {generateUxArchitecture,validateUxArchitecture} from '../src/engine/ai-ux-architecture.js';
const section={id:'intro',purpose:'Explain offer',journey:'Discover',mobilePriority:'Title first',contentKeys:['title']};
test('UX architecture preserves required content',async()=>{
 const result=await generateUxArchitecture({content:{title:'Offer'},requiredKeys:['title']},{concept:'Original'},{request:async()=>({sections:[section]})});
 assert.equal(result.source,'ai');
 assert.equal(validateUxArchitecture({sections:[section]},['description']).valid,false);
 assert.equal(validateUxArchitecture({sections:[section,section]}).valid,false);
});
test('UX rejects invented content',async()=>{
 const result=await generateUxArchitecture({content:{}},{},{request:async()=>({sections:[section]})});
 assert.equal(result.source,'unavailable');
});

test('UX rejects section plans incompatible with UI limits',()=>{
 for(const id of ['1intro','-intro'])assert.equal(validateUxArchitecture({sections:[{...section,id}]}).valid,false);
 assert.equal(validateUxArchitecture({sections:[{...section,contentKeys:Array.from({length:17},(_,i)=>'key'+i)}]}).valid,false);
});

test('UX prompt prioritizes visitor decisions and supplied evidence',async()=>{
 const result=await generateUxArchitecture({content:{title:'Offer'},requiredKeys:['title']},{concept:'Original'},{request:async prompt=>{
  assert.match(prompt,/primary visitor decision/);
  assert.match(prompt,/never invent testimonials, guarantees or urgency/);
  assert.match(prompt,/without hiding essential information/);
  assert.match(prompt,/distinct navigation or decision purpose/);
  return {sections:[section]};
 }});
 assert.equal(result.source,'ai');
});
