import test from 'node:test';
import assert from 'node:assert/strict';
import { isReleaseManifest } from '../scripts/ops/health-check.mjs';
test('only verified-format release identifiers are accepted', () => {
  assert.equal(isReleaseManifest({ schema: 1, commit: 'a'.repeat(40) }), true);
  for (const value of [null, {}, { schema: 1, commit: null }, { schema: 1, commit: 'main' }, { schema: 2, commit: 'a'.repeat(40) }]) assert.equal(isReleaseManifest(value), false);
});
