import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../studio/studio.js', import.meta.url), 'utf8');
const fn = source.slice(source.indexOf('async function generateProjectImages('), source.indexOf('async function handleImageUpload('));
test('switch during visual hints prevents image requests', async () => {
 const state = {raw:{id:'original'}};
 let calls = 0;
 const generate = vm.runInNewContext('('+fn+')', {
  state, result:{project:{niche:'coffee'},concept:{}}, URL, location:{href:'https://example.test/'},
  imageSlots:()=>({slots:[{id:'hero',role:'hero',filled:false}]}),
  MAX_SERVICE_PHOTOS:6,GALLERY_FRAMES:8,CASE_IMAGE_LIMIT:3,
  currentAnalysis:()=>({}),
  fetch:async()=>{calls++;state.raw={id:'different'};return {ok:true,json:async()=>({hints:{}})};}
 });
 await assert.rejects(generate('https://example.test/api/generate-landing','original'), /Проект изменён/);
 assert.equal(calls,1);
});
