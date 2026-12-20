import test from 'node:test';
import assert from 'node:assert/strict';
import { compareProjectSnapshots, MAX_PROJECT_VERSIONS, summarizeVisualReview, summarizeAiDraft } from '../studio/project-history.js';

test('project history retains a bounded number of versions per project', () => {
  assert.equal(MAX_PROJECT_VERSIONS, 10);
});

test('project snapshot comparison reports changed copy, structure and asset counts', () => {
  const before = {
    brand: 'Lumen', niche: 'Освещение', title: 'Свет для дома',
    services: [{ title: 'Подбор' }], gallery: [{ src: 'one.webp' }],
    images: { hero: 'hero.webp' },
  };
  const after = {
    brand: 'Lumen', niche: 'Освещение', title: 'Свет, который меняет пространство',
    services: [{ title: 'Подбор' }, { title: 'Монтаж' }],
    gallery: [{ src: 'one.webp' }, { src: 'two.webp' }],
    images: { hero: 'hero.webp', heroMobile: 'mobile.webp' },
  };
  assert.deepEqual(compareProjectSnapshots(before, after), [
    { field: 'Заголовок', before: 'Свет для дома', after: 'Свет, который меняет пространство' },
    { field: 'Услуги / товары', before: '1', after: '2' },
    { field: 'Галерея', before: '1', after: '2' },
    { field: 'Изображения', before: '2', after: '4' },
  ]);
});

test('project snapshot comparison returns no differences for equivalent snapshots', () => {
  const snapshot = { brand: 'Studio', niche: 'Design', title: 'A', services: [], gallery: [], images: {} };
  assert.deepEqual(compareProjectSnapshots(snapshot, { ...snapshot }), []);
});

test('visual history keeps only bounded review fields',()=>{
  assert.equal(summarizeVisualReview({source:'unavailable',score:90}),null);
  assert.equal(summarizeVisualReview({source:'ai',score:101}),null);
  assert.deepEqual(summarizeVisualReview({source:'ai',score:92,passed:true,images:['private'],issues:[{severity:'low',message:'x'.repeat(600)}]}),{source:'ai',score:92,passed:true,motionQualityVerified:false,issues:[{severity:'low',message:'x'.repeat(500)}]});
});

test('AI draft snapshots are project scoped and retain bounded layout evidence', () => {
  const draft = {projectId:'a', composition:{sections:[]}, content:{title:'A'}, assets:{hero:'photo'}, secret:'discard', layoutReview:{method:'browser-layout',widths:[390,-1,1280],issueCount:1,issues:[{width:390,code:'overflow',message:'x'.repeat(600)}]}};
  assert.equal(summarizeAiDraft('b',draft),null);
  assert.equal(summarizeAiDraft('a',{...draft,composition:[]}),null);
  assert.deepEqual(summarizeAiDraft('a',draft),{projectId:'a',composition:draft.composition,content:draft.content,assets:draft.assets,layoutReview:{method:'browser-layout',widths:[390,1280],issueCount:1,issues:[{width:390,code:'overflow',message:'x'.repeat(500)}]}});
});
