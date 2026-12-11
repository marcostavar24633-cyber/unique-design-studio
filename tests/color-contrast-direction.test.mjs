import test from 'node:test';
import assert from 'node:assert/strict';
import { contrast, ensureContrast } from '../src/engine/color.js';

test('contrast correction reaches WCAG AA on midtone backgrounds', () => {
  for (const bg of ['#888888', '#999999', '#aaaaaa', '#777777', '#222222', '#eeeeee']) {
    const corrected = ensureContrast(bg, bg, 4.5);
    assert.ok(contrast(corrected, bg) >= 4.5, bg + ': ' + corrected);
  }
});
test('already readable foreground remains unchanged', () => {
  assert.equal(ensureContrast('#123456', '#ffffff', 4.5), '#123456');
});
