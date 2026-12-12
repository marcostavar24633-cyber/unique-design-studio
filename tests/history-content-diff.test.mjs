import test from 'node:test';
import assert from 'node:assert/strict';
import { compareProjectSnapshots } from '../studio/project-history.js';
test('same-length service edits are visible in history', () => {
  const before = { services: [{ title: 'A' }] };
  const after = { services: [{ title: 'B' }] };
  assert.equal(compareProjectSnapshots(before, after).length, 1);
  assert.equal(compareProjectSnapshots(before, before).length, 0);
});
