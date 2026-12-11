import test from 'node:test';
import assert from 'node:assert/strict';
import { recoveryDecision } from '../scripts/ops/recovery-policy.mjs';
test('public health rechecks are bounded', () => {
  assert.equal(recoveryDecision('Studio Pages',0).action,'recheck-health');
  assert.equal(recoveryDecision('AI Worker /health',1).delayMs,2000);
  assert.equal(recoveryDecision('Studio Pages',2).action,'manual-review');
});
test('unknown, inference and invalid attempts require manual review', () => {
  for (const label of ['Workers AI inference','Workers AI binding','deploy','unknown']) assert.equal(recoveryDecision(label).action,'manual-review');
  for (const attempts of [-1,NaN,0.5]) assert.equal(recoveryDecision('Studio Pages',attempts).action,'manual-review');
});
