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
