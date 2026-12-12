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
