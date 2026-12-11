import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRepairPlan } from '../scripts/ops/repair-plan.mjs';
test('upstream failure defers inference', () => {
  const plan = buildRepairPlan([{label:'Workers AI inference',message:'HTTP 429'}, {label:'Workers AI binding'}]);
  assert.equal(plan.autoApplied,false);
  assert.equal(plan.inferenceDeferred,true);
  assert.deepEqual(plan.steps,[{service:'binding',action:'inspect-binding-configuration'}]);
});
test('quota and unknown failures are diagnostic only', () => {
  const plan = buildRepairPlan([{label:'Workers AI inference',message:'HTTP 429'}, {label:'unknown',message:'secret'}]);
  assert.equal(plan.mode,'read-only');
  assert.deepEqual(plan.steps.map(x=>x.action),['inspect-quota','manual-triage']);
  assert.ok(!JSON.stringify(plan).includes('secret'));
});
test('healthy system has no repair steps',()=>assert.deepEqual(buildRepairPlan().steps,[]));
