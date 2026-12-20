import test from 'node:test';
import assert from 'node:assert/strict';
import {generate, rankDesignVariants} from '../src/engine/index.js';
import {full} from './helpers.mjs';

const key = generated => {
  const {archetype,placement} = generated.entry.fingerprint;
  return archetype + '/' + placement;
};

test('comparison preserves drafts and prioritizes different first screens before repeats',()=>{
  const project = {...full,designVariant:3,sitePages:{activePath:'/',pages:[{path:'/'},{path:'/a/',project:{title:'Другой черновик'}}]}};
  const registry = [generate({...full,id:'other',brand:'Another'}).entry];
  const before = structuredClone({project,registry});
  const options = {registry,diverse:true};
  const {variants,recommended,reason} = rankDesignVariants(project,options);
  assert.deepEqual({project,registry},before);
  assert.equal(variants.length,3);
  assert.equal(recommended,variants[0]);
  assert.ok(['critical','high','score','similarity','tie'].includes(reason));
  const available = Array.from({length:6},(_,i)=>key(generate({...project,designVariant:3+i},options)));
  assert.equal(new Set(variants.map(v=>key(v.generated))).size,Math.min(3,new Set(available).size));
  assert.equal(variants.find(v=>v.variant===3).generated.html,generate(project,options).html);
  for (const {generated,variant} of variants) {
    assert.equal(generated.html,generate({...project,designVariant:variant},options).html);
    assert.deepEqual(generated.exported.sitePages,project.sitePages);
  }
});

test('manual architecture stays locked and the last variant remains selectable',()=>{
  const raw={...full,architecture:'editorial',designVariant:1000000};
  const {variants}=rankDesignVariants(raw,{diverse:true,count:99});
  assert.equal(variants.length,10);
  assert.ok(variants.some(v=>v.variant===1000000));
  assert.ok(variants.every(v=>v.variant<=1000000 && v.generated.entry.fingerprint.archetype==='editorial'));
  assert.equal(rankDesignVariants(raw,{count:1}).reason,'single');
});
