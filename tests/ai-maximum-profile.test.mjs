import test from 'node:test';
import assert from 'node:assert/strict';
import {MAXIMUM_DESIGN_CALLS,maximumStagePrompt} from '../src/engine/ai-maximum-profile.js';
import {summarizePrimaryBudget} from '../studio/primary-ai-generation.js';
import {designBudget} from '../worker/design-budget.js';

test('maximum prompts add distinct requirements without changing the existing schema or injecting brief data',()=>{
 const original='Return JSON only. Schema: {"sections":[]}';
 const stages=['creative','ux','ui','svg','motion','scene','refine'];
 const outputs=stages.map(stage=>maximumStagePrompt(original,stage));
 assert.equal(new Set(outputs).size,stages.length);
 assert.ok(outputs.every(p=>p.endsWith(original)&&p.length<original.length+1000));
 assert.equal(maximumStagePrompt(original,'unknown'),original);
 assert.equal(maximumStagePrompt(original,'constructor'),original);
});
test('maximum budget allows the 24th dispatch and blocks the 25th',async()=>{
 const budget=designBudget(MAXIMUM_DESIGN_CALLS);
 let calls=0;
 const run=()=>{calls++;return {provider:'mock',model:'test',result:{}}};
 const stage=budget.forStage('svg');
 for(let i=0;i<24;i++)await stage.invoke('mock','test',run);
 await assert.rejects(stage.invoke('mock','test',run),/Insufficient/);
 assert.equal(calls,24);
 assert.deepEqual(budget.snapshot(),{limit:24,used:24,remaining:0,blocked:true});
});
test('primary accounting reports actual calls and partial token usage without guessing',()=>{
 assert.deepEqual(summarizePrimaryBudget({budget:{limit:24,used:2},stageUsage:[{usage:{totalTokens:6379}},{usage:null}]}),{used:2,limit:24,totalTokens:6379,complete:false});
 assert.deepEqual(summarizePrimaryBudget({budget:{limit:24,used:1},stageUsage:[{usage:{totalTokens:9}}]}),{used:1,limit:24,totalTokens:9,complete:true});
 assert.equal(summarizePrimaryBudget({budget:{limit:24,used:25}}),null);
 assert.equal(summarizePrimaryBudget({}),null);
});
