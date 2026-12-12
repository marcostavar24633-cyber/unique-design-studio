import {readFileSync} from 'node:fs';
import {generate} from '../src/engine/index.js';

import test from 'node:test';
import assert from 'node:assert/strict';
import {demoFields} from '../studio/demo-fields.js';
import {draftFromNiche} from '../src/engine/autopilot.js';

test('autofill does not import apartment projects or a repair workshop into unrelated businesses',()=>{
  for (const niche of ['кофейня','ювелирный магазин','фотограф','магазин велосипедов','прокат электросамокатов','салон красоты','клининг','видеомонтаж','школа дизайна интерьера','неизвестная ниша']) {
    const sample=demoFields({niche,brand:'Сервисный центр',description:'После ремонта квартиры'});
    assert.doesNotMatch(JSON.stringify(sample),/Планировка|ремонт|смета|чистовая отделка|студия «Линия»|м² · пример/i,niche);
    for(const key of ['cases','pricing','calculator','beforeAfter','niche']) assert.ok(!(key in sample),niche);
  }
  assert.equal(demoFields({niche:'  '}),null);
});
test('industry-specific defaults respect an explicit niche',()=>{
  assert.equal(demoFields({niche:'кафе'}).servicesTitle,'Меню');
  assert.equal(demoFields({niche:'продажа велосипедов'}).servicesTitle,'Каталог');
  assert.equal(demoFields({niche:'уборка после ремонта'}).servicesTitle,'Виды уборки');
  assert.equal(demoFields({niche:'ремонт велосипедов'}).servicesTitle,'Что ремонтируем');
  assert.equal(demoFields({niche:'ремонт квартир'}).services[0][0],'Замер и смета');
  assert.equal(draftFromNiche({niche:'кофейня',details:'Сервисный центр, ремонт телефонов, ремонт смартфонов, автосервис'}).analysis.profileId,'cafe');
});

test('interior autofill adds no fake photos, rates, claims, contacts or optional widgets',()=>{
  for(const niche of ['Студия интерьера','Дизайн интерьера','Интерьерный дизайн']){
    const sample=demoFields({niche});
    for(const key of ['calculator','beforeAfter','comparisons','pricing','cases','metrics','stats','team','contacts','quiz']){
      assert.ok(!Object.hasOwn(sample,key),key);
    }
    assert.doesNotMatch(JSON.stringify(sample),/демонстрац|пример|замените|₽|data:image/i);
  }
});

test('legacy placeholders are omitted in HTML and JSON while custom rates and photos survive',()=>{
  const legacy=JSON.parse(readFileSync(new URL('./fixtures/legacy-interior.json',import.meta.url)));
  const input={...legacy,niche:'Дизайн интерьера',brand:'Архив',sectionOrder:['beforeAfter','calculator','contact']};
  const clean=generate(input);
  assert.doesNotMatch(clean.html,/id="(?:beforeAfter|calculator)"|Иллюстративная схема|демонстрационные ставки/);
  assert.deepEqual(clean.exported.beforeAfter,[]);
  assert.equal(clean.exported.calculator.perUnit,null);
  assert.equal(input.beforeAfter.length,1);
  const pair=['https://example.org/a.jpg','https://example.org/b.jpg','Кухня','Фотографии'];
  const mixed=generate({...input,beforeAfter:[...input.beforeAfter,pair],calculator:{...input.calculator,perUnit:3100,unitLabel:'м²'}});
  const restored=generate(mixed.exported);
  assert.deepEqual(restored.exported.beforeAfter.map(row=>row.slice(0,4)),[pair]);
  assert.equal(restored.exported.calculator.perUnit,3100);
  assert.match(restored.html,/id="beforeAfter"/);
  assert.match(restored.html,/id="calculator"/);
  assert.doesNotMatch(restored.html,/Иллюстративная схема|демонстрационные ставки/);
});
