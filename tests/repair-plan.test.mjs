import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRepairPlan, classifyRecurrence, makeObservation, readObservation, reconcileObservation } from '../scripts/ops/repair-plan.mjs';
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

test('recurrence requires consecutive observations and deduplicates labels', () => {
  const current = [{label:'Studio Pages'},{label:'Studio Pages'},{label:'Workers AI binding'}];
  assert.deepEqual(classifyRecurrence(current,[{label:'Studio Pages'}]),[
    {label:'Studio Pages',status:'repeated',autoApplied:false},
    {label:'Workers AI binding',status:'first-observation',autoApplied:false},
  ]);
  assert.deepEqual(classifyRecurrence([],current),[]);
});

test('observation strips raw messages and rejects stale or invalid history', () => {
  const now = '2026-01-01T00:15:00Z';
  const raw = JSON.stringify(makeObservation([{label:'Studio Pages',message:'secret'},{label:'private data'}],now));
  assert.ok(!raw.includes('secret') && !raw.includes('private data'));
  assert.equal(readObservation(raw,now).failures.length,2);
  assert.equal(readObservation(raw,'2026-01-01T02:00:00Z'),null);
  assert.equal(readObservation(raw,'2026-01-01T00:00:00Z'),null);
  assert.equal(readObservation('broken',now),null);
});

test('skipped inference is retained but not reported as a repeated observation', () => {
  const now = '2026-01-01T00:15:00Z';
  const previous = makeObservation([{label:'Workers AI inference'}],now);
  const result = reconcileObservation([{label:'Workers AI binding'}],previous,now,{aiProbe:true});
  assert.ok(result.observation.failures.some(x=>x.label==='Workers AI inference'));
  assert.ok(!result.recurrence.some(x=>x.label==='Workers AI inference'));
});
test('successful actual inference clears previous failure', () => {
  const now = '2026-01-01T00:15:00Z';
  const previous = makeObservation([{label:'Workers AI inference'}],now);
  assert.equal(reconcileObservation([],previous,now,{aiProbe:true}).observation.failures.length,0);
  assert.equal(reconcileObservation([],previous,now).observation.failures.length,1);
});
