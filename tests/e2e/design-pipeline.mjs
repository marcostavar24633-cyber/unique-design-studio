import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {renderAiComposition} from '../../src/engine/ai-composition-render.js';
import {importSceneProject} from '../../src/engine/ai-scene-project.js';

export async function testDesignPipeline(page) {
  // Verify geometry and type in the actual browser at desktop and phone widths.
  const artPage=await page.context().newPage();
  try{
    const art={pageStyle:{background:'#14212c',foreground:'#ffffff',displayFont:'editorial',bodyFont:'humanist',maxWidth:1600,gutter:20,mobileGutter:12,sectionGap:32,mobileGap:8},
      sections:[{id:'opening',purpose:'Opening',elements:[{contentKey:'title',role:'heading',column:1,span:12,row:1,mobileOrder:1}]},{id:'first',purpose:'Offer',style:{frameWidth:75,frameAlign:'end',minHeight:480,contentAlign:'center'},elements:[{contentKey:'material',role:'heading',column:1,span:12,row:1,mobileOrder:1}]},
       {id:'second',purpose:'Details',elements:[{contentKey:'description',role:'text',column:1,span:12,row:1,mobileOrder:1}]}]};
    const rendered=renderAiComposition(art,{title:'Original composition',material:'Material study',description:'Readable copy'});
    await artPage.setViewportSize({width:1280,height:800});
    await artPage.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}'+rendered.css+'</style>'+rendered.html);
    const measure=()=>artPage.evaluate(()=>{
      const a=document.querySelector('#ai-first'),b=document.querySelector('#ai-second'),hero=document.querySelector('#ai-opening').getBoundingClientRect();
      const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();
      return {heroWidth:hero.width,heroLeft:hero.left,heroHeight:hero.height,fraction:x.width/y.width,right:Math.abs(x.right-y.right),height:x.height,gap:y.top-x.bottom,font:getComputedStyle(document.querySelector('#ai-opening h1')).fontFamily,overflow:document.documentElement.scrollWidth-innerWidth,background:getComputedStyle(document.body).backgroundColor};
    });
    const desktop=await measure();
    assert.ok(desktop.heroWidth>=1279&&Math.abs(desktop.heroLeft)<2&&desktop.heroHeight>=800);
    assert.ok(Math.abs(desktop.fraction-.75)<.02 && desktop.right<2 && desktop.height>=480);
    assert.ok(Math.abs(desktop.gap-32)<2);assert.match(desktop.font,/Georgia/);
    assert.equal(desktop.background,'rgb(20, 33, 44)');
    await artPage.setViewportSize({width:390,height:844});
    const phone=await measure();
    assert.ok(phone.heroWidth>=389&&Math.abs(phone.heroLeft)<2&&phone.heroHeight>=844);
    assert.ok(Math.abs(phone.fraction-1)<.02 && phone.right<2 && phone.height<480 && phone.overflow<=1);
    assert.ok(Math.abs(phone.gap-8)<2);
  }finally{await artPage.close();}

  // The primary generation uses this same local two-pass audit on the rendered composition.
  const layoutQuality=await page.evaluate(async()=>{
    const {reviewPrimaryLayout}=await import('/studio/primary-layout-quality.js');
    const snapshot={content:{title:'Offer',description:'Original text'},composition:{sections:[{id:'intro',purpose:'Offer',elements:[
      {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1},
      {role:'text',contentKey:'description',column:1,span:12,row:2,mobileOrder:2,style:{fontSize:12,mobileFontSize:12,lineHeight:150}}
    ]}]}};
    const result=await reviewPrimaryLayout(snapshot,{html:'initial'},{validate:()=>({html:'corrected'})});
    return {quality:result.layoutQuality,original:snapshot.composition.sections[0].elements[1].style.fontSize,corrected:result.snapshot.composition.sections[0].elements[1].style.fontSize};
  });
  assert.equal(layoutQuality.quality.status,'corrected');
  assert.equal(layoutQuality.quality.widths.length,7);
  assert.ok(layoutQuality.quality.after<layoutQuality.quality.before);
  assert.equal(layoutQuality.original,12);assert.equal(layoutQuality.corrected,16);

  // The text gets easier to read, but the previously visible primary action
  // would drop below the fold. Measure both layouts in the real audit frame.
  const opening=await page.evaluate(async()=>{
    const {reviewPrimaryLayout}=await import('/studio/primary-layout-quality.js');
    const {inspectLayout}=await import('/studio/ai-layout-review.js');
    const snapshot={content:{title:'Offer',description:'form '.repeat(240),cta:{label:'Contact',href:'#contact'}},
      composition:{sections:[{id:'intro',purpose:'Offer',elements:[
        {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1},
        {role:'text',contentKey:'description',column:1,span:12,row:2,mobileOrder:2,style:{fontSize:12,mobileFontSize:12,lineHeight:150}},
        {role:'action',contentKey:'cta',column:1,span:12,row:3,mobileOrder:3,style:{fontSize:16,mobileFontSize:16}}
      ]}]}};
    const passes=[];
    const inspect=(draft,measure)=>{
      const views=[];
      passes.push(views);
      return inspectLayout(draft,(doc,width)=>{
        const link=doc.querySelector('.ai-element a');
        views.push({width,bottom:link.getBoundingClientRect().bottom,height:doc.documentElement.clientHeight});
        measure(doc,width);
      });
    };
    const result=await reviewPrimaryLayout(snapshot,{html:'initial'},{inspect,validate:()=>({html:'candidate'})});
    return {passes,retained:result.snapshot===snapshot,status:result.layoutQuality.status};
  });
  assert.equal(opening.passes.length,2);
  assert.ok(opening.passes[0].some((v,i)=>v.bottom<=v.height && opening.passes[1][i].bottom>v.height+1),JSON.stringify(opening));
  assert.equal(opening.status,'reviewed');
  assert.equal(opening.retained,true);

  const endpoint='https://example.test/api/generate-landing';
  const start=page.getByRole('button',{name:'ИИ: индивидуальная композиция (предпросмотр)'});
  const preview=page.locator('iframe[title="Экспериментальная ИИ-композиция"]');
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'};
  let calls=0;
  let release, releaseStale;
  const stale=new Promise(resolve=>{releaseStale=resolve;});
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
    if(calls===5)await stale;
    if(calls===3)return route.fulfill({status:502,headers,json:{stage:'ui',failureKind:'architecture-mismatch',budget:{limit:6,used:4,remaining:2,blocked:false}}});
    if(calls===4)return route.fulfill({status:502,headers,json:{stage:'ui',failureKind:'invalid-layout',failureDetails:['element-placement','element-role','<script>bad</script>'],budget:{limit:6,used:4,remaining:2,blocked:false}}});
    const elements=body.brief.requiredKeys.map((key,i)=>({role:key==='title'?'heading':key==='cta'?'action':'text',contentKey:key,column:1,span:12,row:i+1,mobileOrder:i+1}));
    const layout=(id,span)=>({sections:[{id,purpose:id,elements:elements.map((e,i)=>({...e,...(!i?{span}:{}),...(e.role==='heading'?{style:{spatial:{type:'extrusion',depth:4,lightAngle:45}}}:{})}))}]});
    const design={source:'ai',variant:1,warnings:['content role repaired','section order restored'],composition:layout('first',12),alternatives:[{variant:2,composition:layout('second',9)}]};
    await route.fulfill({headers,json:{design,budget:{limit:6,used:6,remaining:0,blocked:false},usage:[{stage:'creative',usage:{totalTokens:27}}]}}).catch(()=>{});
  });
  try {
    await page.getByLabel('Сравнить два ИИ-дизайна').check();
    await page.check('#ai-local-scene');
    await page.getByLabel('Описание локальной 3D-сцены').fill('6 стеклянных кубов');
    await page.getByLabel('Лимит обращений к ИИ за запуск').fill('6');
    await start.click();
    await page.getByText('Обращений к ИИ: 6 из 6. Учтено токенов: 27.').waitFor();
    await page.getByText(/Данные о токенах получены для 1 из 6 обращений/).waitFor();
    await page.getByText(/Восстановлен порядок секций по плану UX/).waitFor();
    await page.getByText(/Исправлены семантические роли элементов по исходному типу контента/).waitFor();
    assert.equal(await page.getByText(/Часть дополнительных эффектов недоступна/).count(),0);
    assert.match(await preview.getAttribute('srcdoc'),/data-uds-autoplay/);
    assert.match(await preview.getAttribute('srcdoc'),/data-ai-spatial-section="first"/);
    assert.match(await preview.getAttribute('srcdoc'),/data-ai-spatial-ui="extrusion"/);
    await page.getByRole('button',{name:'Применить · Макет ИИ №2'}).click();
    assert.match(await preview.getAttribute('srcdoc'),/id="ai-second"/);
    assert.match(await preview.getAttribute('srcdoc'),/data-uds-autoplay/);
    await page.getByRole('button',{name:'Отменить правку',exact:true}).click();
    assert.match(await preview.getAttribute('srcdoc'),/id="ai-first"/);
    // Selecting a generated alternative clears its comparison cards on manual edit.
    const sectionVolume=page.getByRole('group',{name:'Объём секции'});
    // Hidden vertex fields must never block the enclosing autopilot form.
    const coordinate=sectionVolume.getByLabel('X вершины');
    assert.equal(await coordinate.evaluate(el=>el.form),null);
    assert.equal(await coordinate.isEnabled(),false);
    await sectionVolume.getByLabel('Форма секции').selectOption('surface');
    await sectionVolume.getByLabel('Глубина (секции)').fill('7');
    await sectionVolume.getByRole('button',{name:'Применить объём секции'}).click();
    // Default Expressive mode may already have a surface. Wait for the
    // applied depth, not merely a selector that existed before this edit.
    await page.waitForFunction(()=>{
      const html=document.querySelector('iframe[title="Экспериментальная ИИ-композиция"]').srcdoc;
      const section=new DOMParser().parseFromString(html,'text/html').querySelector('section[data-ai-spatial-ui="surface"]');
      return section?.style.getPropertyValue('--sp-depth')==='7px' && !section.hasAttribute('data-ai-spatial-contour');
    });
    const meshButton=sectionVolume.getByRole('button',{name:'Скачать 3D-форму секции'});
    assert.equal(await meshButton.isVisible(),false);
    const geometry=[[0,18],[18,0],[86,0],[100,14],[100,80],[80,100],[10,100],[0,90]];
    const contourField=sectionVolume.getByLabel('Контур секции (JSON)');
    const flatPreview=await preview.getAttribute('srcdoc');
    await sectionVolume.getByRole('button',{name:'Создать контур',exact:true}).click();
    assert.equal(JSON.parse(await contourField.inputValue()).length,4);
    await sectionVolume.getByRole('button',{name:'Скосить угол'}).click();
    assert.equal(JSON.parse(await contourField.inputValue()).length,5);
    await sectionVolume.getByRole('button',{name:'Убрать контур'}).click();
    assert.equal(await contourField.inputValue(),'');
    assert.equal(await preview.getAttribute('srcdoc'),flatPreview);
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
    const visual=sectionVolume.getByRole('img',{name:'Визуальный контур секции'});
    await sectionVolume.getByLabel('Вершина',{exact:true}).selectOption('0');
    await sectionVolume.getByLabel('X вершины').fill('4');
    await sectionVolume.getByRole('button',{name:'Переместить вершину'}).click();
    assert.ok(JSON.parse(await contourField.inputValue()).some(([x,y])=>x===4&&y===18));
    const handle=visual.locator('circle[data-vertex="2"]');
    await handle.scrollIntoViewIfNeeded();
    const box=await handle.boundingBox(),svgBox=await visual.boundingBox();
    assert.ok(box&&svgBox);
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    await page.mouse.move(box.x+box.width/2-2*svgBox.width/116,box.y+box.height/2+2*svgBox.height/116);
    await page.mouse.up();
    assert.ok(JSON.parse(await contourField.inputValue()).some(([x,y])=>x===84&&y===2));
    assert.equal(await preview.getAttribute('srcdoc'),beforeExport,'Unapplied geometry must not change the draft');
    const contourCss=()=>preview.evaluate(frame=>new DOMParser().parseFromString(frame.srcdoc,'text/html').querySelector('section[data-ai-spatial-contour="true"]').style.getPropertyValue('--sp-contour-image'));
    const originalContourCss=await contourCss();
    await sectionVolume.getByRole('button',{name:'Применить объём секции'}).click();
    await page.waitForFunction(old=>new DOMParser().parseFromString(document.querySelector('iframe[title="Экспериментальная ИИ-композиция"]').srcdoc,'text/html').querySelector('section[data-ai-spatial-contour="true"]')?.style.getPropertyValue('--sp-contour-image')!==old,originalContourCss);
    assert.notEqual(await contourCss(),originalContourCss);
    await page.getByRole('button',{name:'Отменить правку',exact:true}).click();
    await page.waitForFunction(old=>new DOMParser().parseFromString(document.querySelector('iframe[title="Экспериментальная ИИ-композиция"]').srcdoc,'text/html').querySelector('section[data-ai-spatial-contour="true"]')?.style.getPropertyValue('--sp-contour-image')===old,originalContourCss);
    assert.deepEqual(JSON.parse(await contourField.inputValue()),geometry);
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
    release();
    await start.click();
    await page.getByText('ИИ-композиция недоступна. Шаблон не подставлен. Основной проект не изменён. Этап: UI-макет. Макет не соответствует утверждённой структуре.',{exact:true}).waitFor();
    assert.equal(await preview.getAttribute('srcdoc'),previous);
    assert.equal(await preview.isVisible(),true);
    assert.equal(calls,3);
    await start.click();
    await page.getByText('ИИ-композиция недоступна. Шаблон не подставлен. Основной проект не изменён. Этап: UI-макет. Некорректные параметры или сетка макета. Проверка: роль элемента.',{exact:true}).waitFor();
    assert.equal(await preview.getAttribute('srcdoc'),previous);
    assert.equal(await preview.isVisible(),true);
    assert.equal(calls,4);
    // A same-project edit can happen before the editor's debounced render.
    await Promise.all([page.waitForRequest(r=>r.method()==='POST'&&r.url()===endpoint),start.click()]);
    const brand=page.locator('#form [data-path="brand"]').first();
    const previousBrand=await brand.inputValue();
    // Wait for each debounced render before the next edit. A pending render
    // rebuilds the Publish Manager used by the next editor scenario.
    const waitForBrand=value=>page.waitForFunction(expected=>
      JSON.parse(localStorage.getItem('uds:studio:v1')||'null')?.raw?.brand===expected,value);
    await brand.evaluate(input=>{
      input.value+=' UPDATED';
      input.dispatchEvent(new Event('input',{bubbles:true}));
    });
    releaseStale();
    await page.getByText('Проект изменился во время генерации. Устаревший результат не применён.',{exact:true}).waitFor();
    await waitForBrand(previousBrand+' UPDATED');
    assert.equal(await brand.inputValue(),previousBrand+' UPDATED');
    assert.equal(await preview.getAttribute('srcdoc'),previous);
    assert.equal(await preview.isVisible(),true);
    assert.equal(await page.getByRole('button',{name:'Повторить правку',exact:true}).isEnabled(),true);
    assert.equal(await start.isEnabled(),true);
    assert.equal(calls,5);
    await brand.evaluate((input,value)=>{
      input.value=value;
      input.dispatchEvent(new Event('input',{bubbles:true}));
    },previousBrand);
    await waitForBrand(previousBrand);
    // Start editing within the same task as the restore click, before IndexedDB resolves.
    const restore=page.getByRole('button',{name:'Восстановить ИИ-композицию',exact:true});
    await restore.evaluate(button=>{
      button.click();
      const text=document.querySelector('.draft-copy textarea');
      text.value='Правка во время восстановления';
      text.dispatchEvent(new Event('input',{bubbles:true}));
    });
    await page.getByText('Восстановление отменено. Новые правки текста сохранены в редакторе.',{exact:true}).waitFor();
    assert.equal(await page.locator('.draft-copy textarea').inputValue(),'Правка во время восстановления');
    assert.equal(await preview.getAttribute('srcdoc'),previous);
    assert.equal(calls,5);
  } finally {
    releaseStale();
    release();
    await page.unroute(endpoint);
  }
}
