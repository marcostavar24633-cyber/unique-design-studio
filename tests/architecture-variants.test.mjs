import test from 'node:test';
import assert from 'node:assert/strict';
import { rankDesignVariants } from '../src/engine/index.js';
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

test('diverse ranking preserves manual architecture and deterministic variant selection', () => {
  const input = {...project, architecture:'editorial', designVariant:999999};
  const options = {diverse:true,count:3,registry:[]};
  const first = rankDesignVariants(input,options);
  const second = rankDesignVariants(input,options);
  assert.equal(first.variants.length,3);
  assert.equal(new Set(first.variants.map(v=>v.variant)).size,3);
  assert.deepEqual(first.variants.map(v=>v.variant),second.variants.map(v=>v.variant));
  for(const v of first.variants){
    assert.equal(v.generated.concept.designDNA.primaryArchetype,'editorial');
    assert.ok(v.variant>=0 && v.variant<=1000000);
  }
  assert.equal(input.designVariant,999999);
});
