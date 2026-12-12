import test from 'node:test';
import assert from 'node:assert/strict';
import { selectProjects } from '../studio/project-library.js';

const library = [
  {raw:{brand:'Москва 10',niche:'Кофейня',title:'Свежий кофе',city:'Орёл'},favorite:true},
  {raw:{brand:'Москва 2',niche:'Дизайн'}},
  {raw:{brand:'Москва 30',niche:'Кофейня'},favorite:true}
];
test('library ordering preserves original registry positions and project data',()=>{
  const original=structuredClone(library);
  for (const [order, indices] of [['name',[1,0,2]],['recent',[2,1,0]],['oldest',[0,1,2]]]) {
    assert.deepEqual(selectProjects(library,'',false,order).map(x=>x.index),indices);
  }
  assert.deepEqual(library,original);
});
test('favorite filter combines words across brand, niche, title and city',()=>{
  assert.deepEqual(selectProjects(library,'  ОРЕЛ москва КОФЕ  свежий ',true,'recent').map(x=>x.index),[0]);
  assert.deepEqual(selectProjects(library,'Дизайн',true,'recent'),[]);
  assert.deepEqual(selectProjects(library,'',true,'recent').map(x=>x.index),[2,0]);
});
