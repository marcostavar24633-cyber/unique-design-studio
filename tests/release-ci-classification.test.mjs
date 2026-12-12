import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPublishedRelease } from '../scripts/ops/stable-release.mjs';
test('release classification requires exact main CI', () => {
  const sha = 'a'.repeat(40);
  const run = { head_branch: 'main', path: '.github/workflows/ci.yml', head_sha: sha, status: 'completed', conclusion: 'success', id: 1 };
  assert.equal(classifyPublishedRelease(sha, [run]), 'verified');
  assert.equal(classifyPublishedRelease(sha, [{ ...run, head_branch: 'feature' }]), 'unverified');
  assert.equal(classifyPublishedRelease(sha, [run, { ...run, id: 2, status: 'in_progress' }]), 'pending');
  assert.equal(classifyPublishedRelease(sha, [run, { ...run, id: 2, conclusion: 'failure' }]), 'not-passed');
});
