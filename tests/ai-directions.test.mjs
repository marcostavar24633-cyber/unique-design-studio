import test from 'node:test';
import assert from 'node:assert/strict';
import { directions, photoWarnings } from '../studio/ai-directions.js';
import { validateAiComposition } from '../src/engine/ai-composition.js';
import { renderDraft } from '../studio/ai-layout-review.js';

const roles = ['heading','image','text','action','list','metric'];
const content = {heading:'Проект',image:{src:'https://example.org/a.jpg',alt:'Кадр'},text:'Описание',
  action:{href:'https://example.org',label:'Заказать'},list:['Один'],metric:'42'};
const source = {sections:[{id:'intro',purpose:'Введение',elements:roles.map((role,i)=>({
  role, contentKey:role, column:1, span:12, row:i+1, mobileOrder:roles.length-i
}))}]};

for (const [niche,profile] of [['кофейня','Гастрономия'],['архитектура','Портфолио'],
  ['магазин','Каталог'],['стоматология','Медицина'],['транспорт','Услуги']]) {
  test('Director preserves content and validates exported layouts for '+profile, () => {
    const original = JSON.stringify(source);
    const variants = directions(source,niche);
    assert.equal(variants[0].profile,profile);
    const grids = new Set();
    for (const {composition} of variants) {
      assert.ok(validateAiComposition(composition).valid);
      const elements = composition.sections[0].elements;
      assert.deepEqual(elements.map(e=>e.contentKey),roles);
      assert.deepEqual(elements.map(e=>e.mobileOrder),[6,5,4,3,2,1]);
      grids.add(JSON.stringify(elements.map(e=>[e.row,e.column,e.span])));
      const {html} = renderDraft({composition,content});
      assert.match(html,/alt="Кадр"/);
      assert.match(html,/Заказать/);
    }
    assert.equal(grids.size,3);
    assert.equal(JSON.stringify(source),original);
  });
}

test('photo diagnostics account for cover, contain, resolution and broken files',()=>{
  assert.equal(photoWarnings(400,100,300,{imageRatio:'1/1'}).length,2);
  assert.deepEqual(photoWarnings(400,100,300,{imageRatio:'1/1',imageFit:'contain'}),[]);
  assert.deepEqual(photoWarnings(800,600,800,{}),[]);
  assert.equal(photoWarnings(0,0,100,{}).length,1);
});

test('a portfolio gives the photo more room than a clinic on desktop',()=>{
  const imageSpan = niche => directions(source,niche).find(v=>v.name==='Контрастный')
    .composition.sections[0].elements[1].span;
  assert.ok(imageSpan('Портфолио') > imageSpan('Клиника'));
});
