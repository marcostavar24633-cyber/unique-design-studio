import test from 'node:test';
import assert from 'node:assert/strict';
import {generateUxArchitecture,validateUxArchitecture} from '../src/engine/ai-ux-architecture.js';
const architecture={sections:[{id:'intro',purpose:'Explain offer',contentKeys:['title'],mobileIntent:'Heading first'}],navigation:['intro']};
test('generates original UX architecture',async()=>{const result=await generateUxArchitecture({content:{title:'Example'}},{concept:'Editorial'},{request:async prompt=>{assert.match(prompt,/Editorial/);return architecture;}});assert.equal(result.source,'ai');assert.deepEqual(result.architecture,architecture);});
test('rejects unknown navigation, missing content and duplicate IDs',()=>{assert.equal(validateUxArchitecture({...architecture,navigation:['missing']},['title']).valid,false);assert.equal(validateUxArchitecture(architecture,['title','cta']).valid,false);assert.equal(validateUxArchitecture({...architecture,sections:[...architecture.sections,...architecture.sections]},['title']).valid,false);});
