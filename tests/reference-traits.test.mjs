import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeReferences } from '../src/engine/library.js';
test('reference traits normalize case and reject nonboolean form flags', () => {
  const [r] = normalizeReferences([{name:'Reference',traits:{mode:' DARK ',heroVisual:'IMAGE',heroForm:'false'}}]);
  assert.equal(r.traits.mode,'dark');
  assert.equal(r.traits.heroVisual,'image');
  assert.equal(r.traits.heroForm,false);
  assert.equal(normalizeReferences([{name:'Reference',traits:{heroForm:true}}])[0].traits.heroForm,true);
});
