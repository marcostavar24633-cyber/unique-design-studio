import test from 'node:test';
import assert from 'node:assert/strict';
import { fontKind } from '../src/engine/site-analysis.js';
test('font classification normalizes quoted primary family', () => {
  assert.equal(fontKind(' "DIN", sans-serif'),'узкий гротеск');
  assert.equal(fontKind(" 'Georgia', sans-serif"),'антиква');
  assert.equal(fontKind(' "Courier New", monospace'),'моноширинный');
});
