import test from 'node:test';
import assert from 'node:assert/strict';
import { planRows } from '../src/engine/computed-geometry.js';
import { draftFromNiche, fromAiLanding } from '../src/engine/autopilot.js';
import { generate } from '../src/engine/index.js';

const item = {title:'Кофе',text:'Зерно',price:'240 ₽'};
test('generated rows fit twelve tracks and keep long copy on its own on phones',()=>{
  const patterns = new Set();
  for (const width of [320,560,860]) for (let count=1;count<=12;count++) for (let seed=0;seed<20;seed++) {
    const items = Array(count).fill(item);
    const spans = planRows(items,width,seed);
    assert.deepEqual(spans,planRows(items,width,seed));
    assert.equal(spans.length,count);
    let used = 0;
    for (const span of spans) {
      assert.ok(span>=3 && span<=12);
      used+=span;
      assert.ok(used<=12);
      if (used===12) used=0;
    }
    assert.equal(used,0);
    if (count===6 && width===320) patterns.add(spans.join(','));
  }
  assert.ok(patterns.size>2);
  assert.deepEqual(planRows([item,{...item,text:'длинное описание '.repeat(8)}],320,1),[12,12]);
});

test('new projects retain their geometry on export without migrating old sites or library profiles',()=>{
  const input={niche:'кофейня',brand:'Маяк'};
  const raw=draftFromNiche(input).project;
  assert.equal(raw.geometryVersion,1);
  assert.equal(fromAiLanding({title:'Кофе',description:'Напитки'},input).project.geometryVersion,1);
  assert.equal(draftFromNiche({...input,designReferences:[{id:'ref'}]}).project.geometryVersion,undefined);
  const marker='@container (min-width:320px)';
  const initial=generate(raw);
  assert.ok(initial.html.includes(marker));
  assert.ok(generate(initial.exported).html.includes(marker));
  assert.ok(!generate({...raw,geometryVersion:undefined}).html.includes(marker));
  assert.ok(!generate({...raw,itemsMechanic:'rail'}).html.includes(marker));
  assert.ok(!generate({...raw,buttonStyle:'pill'}).html.includes('main .ds-button[data-cta="primary"]{border-radius:'));
});
