import test from 'node:test';
import assert from 'node:assert/strict';
import { recoveryDecision, recheckHealth } from '../scripts/ops/recovery-policy.mjs';
test('public health rechecks are bounded', () => {
  assert.equal(recoveryDecision('Studio Pages',0).action,'recheck-health');
  assert.equal(recoveryDecision('AI Worker /health',1).delayMs,2000);
  assert.equal(recoveryDecision('Studio Pages',2).action,'manual-review');
});
test('unknown, inference and invalid attempts require manual review', () => {
  for (const label of ['Workers AI inference','Workers AI binding','deploy','unknown']) assert.equal(recoveryDecision(label).action,'manual-review');
  for (const attempts of [-1,NaN,0.5]) assert.equal(recoveryDecision('Studio Pages',attempts).action,'manual-review');
});

test('recheck recovers transient failure and stops after two retries', async () => {
  let calls = 0;
  const delays = [];
  const opts = { sleep: async ms => { delays.push(ms); } };
  assert.equal(await recheckHealth('Studio Pages', async () => { if (++calls < 3) throw Error('temporary'); return 'ok'; }, opts),'ok');
  assert.deepEqual(delays,[1000,2000]);
  calls = 0;
  await assert.rejects(recheckHealth('AI Worker /health', async () => { calls++; throw Error('failed'); }, opts), /failed/);
  assert.equal(calls,3);
  calls = 0;
  await assert.rejects(recheckHealth('Workers AI inference', async () => { calls++; throw Error('failed'); }, opts), /failed/);
  assert.equal(calls,1);
});
