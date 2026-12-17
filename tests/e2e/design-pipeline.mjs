import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {importSceneProject} from '../../src/engine/ai-scene-project.js';

export async function testDesignPipeline(page) {
  const endpoint='https://example.test/api/generate-landing';
  const start=page.getByRole('button',{name:'ИИ: индивидуальная композиция (предпросмотр)'});
  const preview=page.locator('iframe[title="Экспериментальная ИИ-композиция"]');
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'};
  let calls=0;
  let release;
  const waiting=new Promise(resolve=>{release=resolve;});
  await page.route(endpoint,async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    const body=route.request().postDataJSON();
    assert.equal(body.task,'ai-design-pipeline');
    assert.equal(body.maxCalls,6);
    assert.equal(body.scene,false);
    assert.ok(!JSON.stringify(body).includes('6 стеклянных кубов'));
    calls++;
    if(calls===2)await waiting;
    const elements=body.brief.requiredKeys.map((key,i)=>({role:key==='title'?'heading':key==='cta'?'action':'text',contentKey:key,column:1,span:12,row:i+1,mobileOrder:i+1}));
    const layout=(id,span)=>({sections:[{id,purpose:id,elements:elements.map((e,i)=>({...e,...(!i?{span}:{}),...(e.role==='heading'?{style:{spatial:{type:'extrusion',depth:4,lightAngle:45}}}:{})}))}]});
    const design={source:'ai',variant:1,composition:layout('first',12),alternatives:[{variant:2,composition:layout('second',9)}]};
    await route.fulfill({headers,json:{design,budget:{limit:6,used:6,remaining:0,blocked:false},usage:[{stage:'creative',usage:{totalTokens:27}}]}}).catch(()=>{});
  });
  try {
    await page.getByLabel('Сравнить два ИИ-дизайна').check();
    await page.check('#ai-local-scene');
    await page.getByLabel('Описание локальной 3D-сцены').fill('6 стеклянных кубов');
    await page.getByLabel('Лимит обращений к ИИ за запуск').fill('6');
    await start.click();
    await page.getByText('Обращений к ИИ: 6 из 6. Учтено токенов: 27.').waitFor();
    assert.match(await preview.getAttribute('srcdoc'),/ai-scene-fallback/);
    assert.match(await preview.getAttribute('srcdoc'),/data-ai-spatial-section="first"/);
    assert.match(await preview.getAttribute('srcdoc'),/data-ai-spatial-ui="extrusion"/);
    await page.getByRole('button',{name:'Применить · Макет ИИ №2'}).click();
    assert.match(await preview.getAttribute('srcdoc'),/id="ai-second"/);
    await page.getByRole('button',{name:'Отменить правку',exact:true}).click();
    assert.match(await preview.getAttribute('srcdoc'),/id="ai-first"/);
    // Selecting a generated alternative clears its comparison cards on manual edit.
    const sectionVolume=page.getByRole('group',{name:'Объём секции'});
    await sectionVolume.getByLabel('Форма секции').selectOption('surface');
    await sectionVolume.getByLabel('Глубина (секции)').fill('7');
    await sectionVolume.getByRole('button',{name:'Применить объём секции'}).click();
    await page.waitForFunction(()=>document.querySelector('iframe[title="Экспериментальная ИИ-композиция"]').srcdoc.includes('<section data-ai-spatial-ui="surface"'));
    const meshButton=sectionVolume.getByRole('button',{name:'Скачать 3D-форму секции'});
    assert.equal(await meshButton.isVisible(),false);
    const geometry=[[0,18],[18,0],[86,0],[100,14],[100,80],[80,100],[10,100],[0,90]];
    const contourField=sectionVolume.getByLabel('Контур секции (JSON)');
    await contourField.fill(JSON.stringify(geometry));
    await sectionVolume.getByRole('button',{name:'Применить объём секции'}).click();
    // Match the section's rendered attributes, not the same selector in the stylesheet.
    const waitForContourDepth=depth=>page.waitForFunction(expected=>{
      const source=document.querySelector('iframe[title="Экспериментальная ИИ-композиция"]').srcdoc;
      const section=new DOMParser().parseFromString(source,'text/html').querySelector('section[data-ai-spatial-contour="true"]');
      return section?.style.getPropertyValue('--sp-depth')===expected;
    },depth+'px');
    await waitForContourDepth(7);
    assert.equal(JSON.parse(await contourField.inputValue()).length,geometry.length);
    await sectionVolume.getByLabel('Глубина (секции)').fill('9');
    await sectionVolume.getByRole('button',{name:'Применить объём секции'}).click();
    await waitForContourDepth(9);
    assert.equal(JSON.parse(await contourField.inputValue()).length,geometry.length);
    await sectionVolume.getByLabel('Пропорции 3D секции (ширина / высота)').fill('2');
    const beforeExport=await preview.getAttribute('srcdoc');
    const [download]=await Promise.all([page.waitForEvent('download'),meshButton.click()]);
    assert.equal(download.suggestedFilename(),'spatial-section.uds-scene.json');
    const restored=importSceneProject(await readFile(await download.path(),'utf8'));
    assert.equal(restored.valid,true);
    const mesh=restored.scene.objects[0];
    assert.equal(mesh.geometry,'extrusion');assert.equal(mesh.depth,.225);
    assert.equal(mesh.profile.length,geometry.length);
    assert.equal(Math.max(...mesh.profile.map(p=>p[0])),.5);
    assert.equal(Math.max(...mesh.profile.map(p=>p[1])),.25);
    assert.equal(await preview.getAttribute('srcdoc'),beforeExport,'3D export must not mutate the HTML draft');
    await page.getByLabel('Элемент ИИ-секции').selectOption({label:'Заголовок · title'});
    const elementVolume=page.getByRole('group',{name:'Объём элемента'});
    await elementVolume.getByLabel('Форма элемента').selectOption('');
    assert.equal(await elementVolume.getByLabel('Глубина (элемента)').isVisible(),false);
    await elementVolume.getByRole('button',{name:'Применить объём элемента'}).click();
    await page.waitForFunction(()=>!document.querySelector('iframe[title="Экспериментальная ИИ-композиция"]').srcdoc.includes('data-ai-spatial-ui="extrusion" data-ai-spatial-role="heading"'));
    await page.getByRole('button',{name:'Отменить правку',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('iframe[title="Экспериментальная ИИ-композиция"]').srcdoc.includes('data-ai-spatial-ui="extrusion" data-ai-spatial-role="heading"'));
    const previous=await preview.getAttribute('srcdoc');
    await Promise.all([page.waitForRequest(r=>r.method()==='POST'&&r.url()===endpoint),start.click()]);
    await page.getByRole('button',{name:'Остановить проектирование'}).click();
    await page.getByText('Проектирование остановлено.',{exact:true}).waitFor();
    assert.equal(await preview.getAttribute('srcdoc'),previous);
    assert.equal(calls,2);
  } finally {
    release();
    await page.unroute(endpoint);
  }
}
