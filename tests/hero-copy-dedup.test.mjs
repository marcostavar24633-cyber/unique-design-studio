import test from 'node:test';
import assert from 'node:assert/strict';
import {generate,autopilot} from '../src/engine/index.js';

const project=autopilot({niche:'Архитектурная студия и премиальные интерьеры',brand:'FORMA',tier:'luxury'}).project;
const hero=input=>generate(input).html.match(/<section class="hero hero--[\s\S]*?<\/section>/)[0];

test('the first screen does not repeat the project offer as a second paragraph',()=>{
 for(const architecture of ['editorial','asymmetric','cover-story']){
  const input={...project,architecture,advantages:[],gallery:[],description:'Работаем с деревом',mainOffer:'Работаем  с деревом'};
  const before=structuredClone(input);
  const html=hero(input);
  assert.ok(html.includes('hero--'+architecture));
  assert.equal(html.match(/Работаем\s+с деревом/g)?.length,1);
  assert.match(html,/data-cta="primary"/);
  assert.deepEqual(input,before);
  assert.match(hero({...input,mainOffer:'Доставка за 3 дня'}),/Доставка за 3 дня/);
 }
});

test('unique captions and benefits take precedence over a repeated offer',()=>{
 const input={...project,description:'Портфолио',mainOffer:'Портфолио'};
 assert.match(hero({...input,architecture:'asymmetric',advantages:[{title:'Пять лет гарантии'}]}),/Пять лет гарантии/);
 assert.match(hero({...input,architecture:'cover-story',gallery:[{src:'https://example.org/a.jpg',caption:'Дом у озера'}]}),/Дом у озера/);
});
