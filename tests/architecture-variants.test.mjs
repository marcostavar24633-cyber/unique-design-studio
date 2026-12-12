import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConcept } from '../src/engine/concept.js';

const project = { brand: 'Studio', niche: 'Дизайн интерьера', title: 'Дизайн интерьера' };
const primary = p => buildConcept(p).designDNA.primaryArchetype;

test('explicit variants are deterministic and offer different suitable architectures', () => {
  const variants = Array.from({ length: 8 }, (_, designVariant) => ({ ...project, designVariant }));
  const first = variants.map(primary);
  assert.deepEqual(variants.map(primary), first);
  assert.ok(new Set(first).size > 1);
  assert.equal(first[0], primary(project));
});

test('explicit architecture remains locked across variants', () => {
  for (let designVariant = 0; designVariant < 5; designVariant++) {
    assert.equal(primary({ ...project, architecture: 'editorial', designVariant }), 'editorial');
  }
});

test('nonfinite variant identifiers use the original design', () => {
  for (const designVariant of ['Infinity', '-Infinity', 'NaN']) {
    assert.deepEqual(buildConcept({ ...project, designVariant }).designDNA, buildConcept(project).designDNA);
  }
});
