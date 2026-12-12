import test from 'node:test';
import assert from 'node:assert/strict';
import { colorsIn } from '../src/engine/site-analysis.js';
test('HSL alpha percentages match fractional opacity', () => {
  assert.deepEqual(colorsIn('hsl(0 100% 50% / 10%)'),[]);
  assert.deepEqual(colorsIn('hsla(0,100%,50%,0.1)'),[]);
  assert.deepEqual(colorsIn('hsl(0 100% 50% / 80%)'),['#ff0000']);
});
