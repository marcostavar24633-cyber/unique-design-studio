import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProject } from '../src/engine/project.js';

test('calculator rejects nonnumeric and blank imported values', () => {
  for (const value of [true, false, [], [12], {}, ' ', '\\t', null, undefined, -1, Infinity, 'invalid']) {
    const { calculator } = normalizeProject({ calculator: { base: value, perUnit: value, max: value } });
    assert.equal(calculator.base, null);
    assert.equal(calculator.perUnit, null);
    assert.equal(calculator.max, null);
  }
});
test('calculator preserves zero and numeric strings', () => {
  const { calculator } = normalizeProject({ calculator: { base: 0, perUnit: ' 12.5 ', max: '100' } });
  assert.equal(calculator.base, 0);
  assert.equal(calculator.perUnit, 12.5);
  assert.equal(calculator.max, 100);
});
