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

test('switch during retry delay prevents a second image request', async () => {
 const state = {raw:{id:'original'}};
 let calls = 0;
 const generate = vm.runInNewContext('('+fn+')', {
  state, result:{project:{niche:'coffee'},concept:{visualSystem:{graphicDirection:'test'}}}, URL, location:{href:'https://example.test/'},
  imageSlots:()=>({slots:[{id:'hero',role:'hero',filled:false}]}),
  MAX_SERVICE_PHOTOS:6,GALLERY_FRAMES:8,CASE_IMAGE_LIMIT:3,IMAGE_CONCURRENCY:1,
  currentAnalysis:()=>({}),photoPrompt:()=> 'fixture',
  setTimeout:resolve=>{state.raw={id:'different'};resolve();},
  fetch:async()=>{calls++;return calls===1?{ok:true,json:async()=>({})}:{ok:false,status:503,headers:{get:()=>null},json:async()=>({})};}
 });
 await assert.rejects(generate('https://example.test/api/generate-landing','original'), /Проект изменён/);
 assert.equal(calls,2);
});

test('switch during a request skips the queue, rate-limit delay and writes', async () => {
  const state = { raw: { id: 'original' } };
  let requests = 0, waits = 0;
  const generate = vm.runInNewContext('(' + fn + ')', {
    state, result: { project: {}, concept: { visualSystem: {} } }, URL,
    location: { href: 'https://example.test/' },
    imageSlots: () => ({ slots: [{ id: 'hero' }, { id: 'gallery-0', role: 'gallery' }] }),
    MAX_SERVICE_PHOTOS: 6, GALLERY_FRAMES: 8, CASE_IMAGE_LIMIT: 3, IMAGE_CONCURRENCY: 1,
    currentAnalysis: () => ({}), photoPrompt: () => 'fixture',
    setTimeout: resolve => { waits++; resolve(); },
    fetch: async () => {
      if (++requests === 1) return { ok: true, json: async () => ({}) };
      state.raw = { id: 'different' };
      return { ok: false, status: 429, json: async () => ({}) };
    }
  });
  await assert.rejects(generate('https://example.test/api/generate-landing', 'original'), /Проект изменён/);
  assert.equal(requests, 2);
  assert.equal(waits, 0);
  assert.deepEqual(state.raw, { id: 'different' });
});

test('individual generation preserves a manual edit made during the request', async () => {
  const state = { raw: { id: 'a', images: { hero: 'original' } } };
  const single = { slotId: 'hero', prompt: 'custom', snapshot: JSON.stringify(state.raw), signal: new AbortController().signal };
  const requests = [];
  const generate = vm.runInNewContext('(' + fn + ')', {
    state, result: { project: {}, concept: {} }, URL, location: { href: 'https://example.test/' },
    imageSlots: () => ({ slots: [{ id: 'hero', filled: true, aspect: '3:2' }] }),
    MAX_SERVICE_PHOTOS: 6, GALLERY_FRAMES: 8, CASE_IMAGE_LIMIT: 3, IMAGE_CONCURRENCY: 1,
    fetch: async (url, init) => {
      requests.push([url, JSON.parse(init.body)]);
      state.raw.images.hero = 'manual';
      return { ok: true, json: async () => ({ image: 'late result' }) };
    }
  });
  await assert.rejects(generate('/api/generate-landing', 'a', undefined, single), /Проект изменился/);
  assert.deepEqual(requests, [['https://example.test/api/generate-image', { prompt: 'custom', aspect: '3:2' }]]);
  assert.equal(state.raw.images.hero, 'manual');
});

test('existing hints request receives project art direction and its result reaches the image request',async()=>{
 const {photoPrompt}=await import('../src/engine/photo-brief.js');
 const state={raw:{id:'original'}},requests=[];
 const project={niche:'автосервис',visualDirection:'Matte graphite and orange reflections',brandCharacter:'Precise',targetAudience:'Restoration specialists'};
 const generate=vm.runInNewContext('('+fn+')',{
  state,result:{project,concept:{visualSystem:{graphicDirection:'cinematic'}}},URL,location:{href:'https://example.test/'},
  imageSlots:()=>({slots:[{id:'hero',role:'hero',filled:false,aspect:'16:9'}]}),
  MAX_SERVICE_PHOTOS:6,GALLERY_FRAMES:8,CASE_IMAGE_LIMIT:3,IMAGE_CONCURRENCY:1,
  currentAnalysis:()=>({imagePrompts:['Suspension close up']}),photoPrompt,
  fetch:async(url,init)=>{
   requests.push([url.toString(),JSON.parse(init.body)]);
   if(requests.length===1)return {ok:true,json:async()=>({hints:{niche:'car service',hero:'mechanic inspecting a coil spring',photography:{light:'warm sidelight',heroFraming:'low diagonal angle',heroLens:50}}})};
   state.raw={id:'different'};
   return {ok:false,status:503,json:async()=>({})};
  }
 });
 await assert.rejects(generate('/api/generate-landing','original'),/Проект изменён/);
 assert.equal(requests.length,2);
 assert.match(requests[0][0],/visual-hints$/);
 assert.match(requests[0][1].artDirection,/Matte graphite.*Precise.*Restoration specialists/);
 assert.match(requests[1][0],/generate-image$/);
 assert.match(requests[1][1].prompt,/coil spring/);
 assert.match(requests[1][1].prompt,/50mm lens/);
 assert.match(requests[1][1].prompt,/warm sidelight/);
});
