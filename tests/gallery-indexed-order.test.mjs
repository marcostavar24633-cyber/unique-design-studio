import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../studio/studio.js', import.meta.url), 'utf8');
const start = source.indexOf('function reorderIndexedEntries(');
const end = source.indexOf('\nfunction ', start + 1);
assert.ok(start >= 0 && end > start);
const reorder = runInNewContext(source.slice(start, end) + '\nreorderIndexedEntries');

test('moving first photo to a distant index preserves sparse mobile metadata', () => {
  const metadata = ['mobile-a'];
  reorder(metadata, 0, 4);
  assert.equal(metadata[4], 'mobile-a');
  assert.equal(metadata[0], undefined);
});

test('moving an unconfigured photo from beyond metadata shifts existing settings', () => {
  const metadata = ['mobile-a', 'mobile-b'];
  reorder(metadata, 4, 0);
  assert.equal(metadata[0], undefined);
  assert.equal(metadata[1], 'mobile-a');
  assert.equal(metadata[2], 'mobile-b');
});

test('object metadata follows gallery order and retains named settings', () => {
  const metadata = { 0: 'a', 3: 'd', mode: 'custom' };
  reorder(metadata, 0, 4);
  assert.deepEqual(metadata, { 2: 'd', 4: 'a', mode: 'custom' });
});
