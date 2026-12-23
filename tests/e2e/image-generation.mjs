import {checkMobileFocus} from './mobile-photo-focus.mjs';
// Проверка реального клиентского потока генерации изображений через mock Worker.
// Текстовый endpoint имитируется. Ответ для фото — тестовый PNG или JSON,
// полученный отдельным живым staging probe и переданный через UDS_IMAGE_RESPONSE_FILE.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, isAbsolute, relative, resolve } from 'node:path';
import { root } from '../helpers.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
catch { console.error('Playwright не найден. Установите его перед запуском E2E.'); process.exit(1); }

const imageResponseFile = process.env.UDS_IMAGE_RESPONSE_FILE;
const imageResponse = imageResponseFile ? JSON.parse(readFileSync(imageResponseFile, 'utf8')) : {
  image: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pWQAAAAASUVORK5CYII=',
  mimeType: 'image/png',
  model: 'mock-flux',
  usage: { totalTokens: 7 },
  route: 'direct',
  provider: 'cloudflare'
};
const inferredCloudflare = String(imageResponse.model || '').startsWith('@cf/');
const expectedRoute = imageResponse.route || (inferredCloudflare ? 'direct' : '');
const expectedProvider = imageResponse.provider || (inferredCloudflare ? 'cloudflare' : '');
const matchesImageJournal = entry => entry.status === 'ok'
  && entry.model === imageResponse.model
  && entry.route === expectedRoute
  && entry.provider === expectedProvider
  && (entry.tokens ?? null) === (imageResponse.usage?.totalTokens ?? null);

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const servingRoot = realpathSync(root);
const server = createServer((req, res) => {
  let file;
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    // Resolve against the root, then check path boundaries (not a string prefix).
    const candidate = resolve(servingRoot, '.' + pathname);
    const relativePath = relative(servingRoot, candidate);
    if (relativePath === '..' || relativePath.split(/[\\\\/]/)[0] === '..' || isAbsolute(relativePath)) {
      res.writeHead(404); res.end('not found'); return;
    }
    // Also reject symlinks that escape the served tree.
    file = realpathSync(candidate);
    const realRelative = relative(servingRoot, file);
    if (realRelative === '..' || realRelative.split(/[\\\\/]/)[0] === '..' || isAbsolute(realRelative) || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404); res.end('not found'); return;
    }
  } catch {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();
const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
let textRequests = 0;
let designRequests=0;
let hintRequests = 0;
const imageRequests = [];
const transientFailures = ['server outage', 'rate limit', 'network timeout'];
const failedImageRequests = new Map();
const recoveredImageFailures = new Set();
const appErrors = [];
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', error => {
    const stack = String(error.stack || error.message);
    if (/\/studio\/(?:studio|ai-diagnostics)\.js|\/studio\/index\.html/.test(stack)) appErrors.push(stack);
  });
  const distinctImages = await page.evaluate(() => Array.from({ length: 20 }, (_, i) => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = `hsl(${i * 17}, 85%, 45%)`; ctx.fillRect(0, 0, 32, 32);
    return canvas.toDataURL('image/png').split(',')[1];
  }));
  await page.route('https://example.test/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type'
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname.endsWith('/api/generate-landing')) {
      const payload=JSON.parse(request.postData()||'{}');
      if(payload.task==='ai-design-pipeline'){
        designRequests++;
        check(payload.brief.tier==='luxury','основная AI-композиция не использует Максимум');
        check(payload.maxCalls===24 && payload.qualityProfile==='maximum' && ['svg','motion','scene','compare','refine'].every(key=>payload[key]===true),'не включён максимальный AI-пакет');
        const keys=payload.brief.requiredKeys;
        check(keys.some(k=>/^gallery\.\d+\.image$/.test(k)),'галерея не передана AI-архитектору');
        const sections=[];
        for(let i=0;i<keys.length;i+=8){
          sections.push({id:'group-'+i,purpose:'Content '+i,elements:keys.slice(i,i+8).map((key,j)=>({role:key==='title'?'heading':key==='cta'?'action':key==='hero'||key.endsWith('.image')?'image':'text',contentKey:key,column:1,span:12,row:j+1,mobileOrder:j+1}))});
        }
        return route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({design:{source:'ai',composition:{sections}},budget:{limit:24,used:6,remaining:18}})});
      }
      textRequests++;
      check(payload.tier==='luxury','текстовый запрос не использует Максимум');
      return route.fulfill({ status: 503, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: 'mock text AI unavailable' }) });
    }
    if (url.pathname.endsWith('/api/visual-hints')) {
      hintRequests++;
      return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '{}' });
    }
    if (url.pathname.endsWith('/api/generate-image')) {
      const payload = JSON.parse(request.postData() || '{}');
      // Fail one attempt for each of three different image requests.
      const key = JSON.stringify(payload);
      const previousFailure = failedImageRequests.get(key);
      if (!previousFailure && failedImageRequests.size < transientFailures.length) {
        const failure = transientFailures[failedImageRequests.size];
        failedImageRequests.set(key, failure);
        if (failure === 'network timeout') return route.abort('timedout');
        const headers = failure === 'rate limit'
          ? { ...cors, 'retry-after': '1', 'access-control-expose-headers': 'retry-after' }
          : cors;
        return route.fulfill({
          status: failure === 'rate limit' ? 429 : 503,
          headers,
          contentType: 'application/json',
          body: JSON.stringify({ error: failure })
        });
      }
      if (previousFailure) recoveredImageFailures.add(previousFailure);
      imageRequests.push(payload);
      return route.fulfill({
        status: 200,
        headers: cors,
        contentType: 'application/json',
        body: JSON.stringify(imageRequests.length <= 2 ? imageResponse : { ...imageResponse, mimeType: 'image/png', image: distinctImages[imageRequests.length - 3] })
      });
    }
    return route.fulfill({ status: 404, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: 'unexpected mock route' }) });
  });

  await page.goto(base + '/studio/index.html', { waitUntil: 'networkidle' });
  await checkMobileFocus(page,context,check);
  // Independent canonical fixture: actual mobile/desktop selection and photo audit,
  // not a paid image request or a CSS-only assertion.
  const responsivePhoto=await page.evaluate(async()=>{
    const {generate}=await import('/src/engine/index.js');
    const {normalizeProject}=await import('/src/engine/project.js');
    const {primarySourceKey,primaryDesignBrief}=await import('/src/engine/primary-ai-output.js');
    const {inspectLayout}=await import('/studio/ai-layout-review.js');
    const raster=(width,height,mode='gradient')=>{
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d');
      if(mode==='transparent')return canvas.toDataURL('image/png');
      if(mode==='uniform'){ctx.fillStyle='#153647';ctx.fillRect(0,0,width,height);return canvas.toDataURL('image/png');}
      const gradient=ctx.createLinearGradient(0,0,width,height);
      gradient.addColorStop(0,'#1a2834');gradient.addColorStop(1,'#e5c4a0');
      ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);return canvas.toDataURL('image/png');
    };
    const desktop=raster(1600,900),mobile=raster(750,1000);
    const raw={brand:'Responsive fixture',niche:'Sculpture',title:'Atelier',description:'Original work',cta:'Contact',ctaUrl:'https://example.test/contact',images:{hero:desktop,heroMobile:mobile,heroAlt:'Sculpture in studio'}};
    const project=normalizeProject(raw),brief=primaryDesignBrief(project,{complete:true,version:2});
    const composition={sections:[{id:'intro',purpose:'Offer',elements:brief.requiredKeys.map((key,i)=>({role:key==='title'?'heading':key==='cta'?'action':key==='hero'?'image':'text',contentKey:key,column:1,span:12,row:i+1,mobileOrder:i+1,...(key==='hero'?{style:{imageRatio:'16/9',mobileImageRatio:'3/4'}}:{})}))}]};
    const selected=[];
    const findings=await inspectLayout({composition,content:brief.content},(doc,width)=>{
      const img=doc.querySelector('.ai-element picture img');
      selected.push({width,correct:img.currentSrc===(width<=700?mobile:desktop),naturalWidth:img.naturalWidth});
    });
    const pixelChecks=await inspectLayout({composition,content:{...brief.content,hero:{...brief.content.hero,src:raster(1600,900,'uniform'),mobileSrc:raster(750,1000,'transparent')}}});
    const pixelFindings=pixelChecks.filter(i=>i.code==='photo-pixels').map(i=>({width:i.width,status:i.pixelEvidence.status}));
    const output=generate({...raw,aiPrimaryDraft:{version:2,projectId:project.id,sourceKey:primarySourceKey(project,2),composition}});
    return {html:output.html,ready:output.primary.status==='ready',desktop,mobile,selected,pixelFindings,cropWarnings:findings.filter(i=>i.code==='photo'&&i.message.includes('40%')).length};
  });
  check(responsivePhoto.ready,'responsive hero fixture did not use primary export');
  check(responsivePhoto.selected.length===7&&responsivePhoto.selected.every(s=>s.correct&&s.naturalWidth===(s.width<=700?750:1600)),'photo audit selected the wrong resource after resize: '+JSON.stringify(responsivePhoto.selected));
  check(responsivePhoto.cropWarnings===0,'photo audit ignored mobileImageRatio');
  check(JSON.stringify(responsivePhoto.pixelFindings)===JSON.stringify([{width:320,status:'transparent'},{width:768,status:'uniform'}]),'responsive pixel evidence reused the wrong source or duplicated findings: '+JSON.stringify(responsivePhoto.pixelFindings));
  const photoPage=await context.newPage();
  try{
    await photoPage.route('**/*',route=>route.abort());
    await photoPage.setViewportSize({width:390,height:844});
    await photoPage.setContent(responsivePhoto.html,{waitUntil:'load'});
    const img=photoPage.locator('.ai-element picture img');
    await img.scrollIntoViewIfNeeded();
    await photoPage.waitForFunction(src=>document.querySelector('.ai-element picture img')?.currentSrc===src,responsivePhoto.mobile);
    check(await img.getAttribute('alt')==='Sculpture in studio','responsive hero ALT lost');
    await photoPage.setViewportSize({width:1440,height:900});
    await photoPage.waitForFunction(src=>document.querySelector('.ai-element picture img')?.currentSrc===src,responsivePhoto.desktop);
  }finally{await photoPage.close();}

  // The studio starts on the dashboard; editor tabs are hidden until Create is opened.
  await page.click('[data-dash="create"]');
  await page.locator('#ptab-own').waitFor({ state: 'visible' });
  await page.click('#ptab-own');
  await page.locator('#auto-endpoint').waitFor({ state: 'visible' });
  await page.fill('#auto-endpoint', 'https://example.test/api/generate-landing');
  await page.click('#ptab-ai');
  await page.fill('#auto-niche', 'Кофейня у моря');
  await page.fill('#auto-brand', 'CAFE IMAGE E2E');
  await page.click('#auto-go');

  await page.waitForFunction(
    () => document.querySelector('#auto-status')?.textContent.includes('Автоматически созданы и вставлены изображения'),
    null,
    { timeout: 60000 }
  );
  await page.waitForFunction(() => document.querySelector('#auto-go')?.disabled === false, null, { timeout: 10000 });
  await page.waitForFunction(() => {
    const raw = JSON.parse(localStorage.getItem('uds:studio:v1') || 'null')?.raw || {};
    return raw.images?.hero?.startsWith('data:image/') && (raw.gallery || []).some(item => item?.src?.startsWith('data:image/'));
  }, null, { timeout: 8000 });

  await page.locator('#primary-design-edit').click();
  await page.locator('.ai-draft .draft-copy textarea').fill('Новый заголовок E2E');
  await page.getByRole('button',{name:'Применить текст',exact:true}).click();
  check((await page.locator('#frame').getAttribute('srcdoc')).includes('Новый заголовок E2E'),'правка AI-редактора не попала в основной HTML');
  await page.getByRole('button',{name:'Отменить правку',exact:true}).click();
  check(!(await page.locator('#frame').getAttribute('srcdoc')).includes('Новый заголовок E2E'),'undo не восстановил основной HTML');
  await page.getByRole('button',{name:'Повторить правку',exact:true}).click();
  check((await page.locator('#frame').getAttribute('srcdoc')).includes('Новый заголовок E2E'),'redo не восстановил правку');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('uds:studio:v1'))?.raw?.title==='Новый заголовок E2E',null,{timeout:8000});
  const [exported]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Скачать ИИ-сайт (HTML)',exact:true}).click()]);
  check(readFileSync(await exported.path(),'utf8')===await page.locator('#frame').getAttribute('srcdoc'),'AI-редактор экспортирует HTML, отличный от основного предпросмотра');
  const snapshot = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('uds:studio:v1') || 'null');
    const raw = saved?.raw || {};
    const services = Array.isArray(raw.services) ? raw.services : [];
    const journal = JSON.parse(localStorage.getItem('uds:ai-journal:v1') || '[]');
    return {
      hero: raw.images?.hero || '',
      gallery: (raw.gallery || []).filter(item => item?.src).length,
      galleryCaptions: (raw.gallery || []).map(item => item?.caption || '').filter(Boolean),
      gallerySources: (raw.gallery || []).map(item => item?.src).filter(Boolean),
      services: services.filter(item => Array.isArray(item) ? Boolean(item[3]) : Boolean(item?.image)).length,
      serviceSources: services.map(item => Array.isArray(item) ? item[3] : item?.image).filter(Boolean),
      imageJournal: journal.filter(entry => entry.kind === 'image')
    };
  });

  check(designRequests===1,'единый AI-пакет вызван '+designRequests+' раз');
  check((await page.locator('#frame').getAttribute('srcdoc')).includes('class="ai-composition"'),'основной предпросмотр не использует AI-композицию');
  check(await page.evaluate(()=>Boolean(JSON.parse(localStorage.getItem('uds:studio:v1'))?.raw?.aiPrimaryDraft?.sourceKey)),'AI-композиция не сохранена');
  check(textRequests >= 1, 'локальный fallback не подтвердился: не было неудачных запросов текста');
  check(hintRequests === 1, 'visual-hints вызван ' + hintRequests + ' раз вместо одного');
  for (const failure of transientFailures) {
    check(recoveredImageFailures.has(failure), 'не подтверждён успешный повтор запроса: ' + failure);
  }
  check(imageRequests.length > 0 && imageRequests.length <= 15, 'неверное число запросов изображений: ' + imageRequests.length);
  check(imageRequests.every(item => typeof item.prompt === 'string' && item.prompt.length > 0 && item.aspect), 'запрос изображения не содержит prompt или aspect');
  check(snapshot.hero.startsWith('data:image/'), 'сгенерированное главное фото не сохранено в images.hero');
  check(new Set([snapshot.hero, ...snapshot.gallerySources, ...snapshot.serviceSources]).size === 1 + snapshot.gallerySources.length + snapshot.serviceSources.length, 'повторяющиеся изображения сохранены');
  check(snapshot.gallery > 0, 'сгенерированные изображения не добавлены в галерею');
  const primaryHtml=await page.locator('#frame').getAttribute('srcdoc');
  check(snapshot.gallerySources.every(src=>primaryHtml.includes(src)), 'фотографии галереи отсутствуют в AI HTML');
  check(!primaryHtml.includes('<section class="uds-primary-gallery"'), 'новый AI-сайт дублирует галерею стандартной секцией');
  check(snapshot.galleryCaptions.length >= snapshot.gallery && snapshot.galleryCaptions.every(title => !/галерея|кадр\s*\d/i.test(title)),
    'сгенерированные фото галереи не получили осмысленные названия');
  check([...snapshot.gallerySources, ...snapshot.serviceSources].every(src => typeof src === 'string' && src.startsWith('data:image/')), 'галерея или услуги содержат не встроенный image data URI');
  check(snapshot.imageJournal.length === imageRequests.length, 'журнал AI содержит ' + snapshot.imageJournal.length + ' image-записей при ' + imageRequests.length + ' запросах');
  check(snapshot.imageJournal.every(matchesImageJournal), 'журнал не сохранил model/route/provider/usage из ответа Worker');
  const journalText = await page.locator('#dash-ai-journal').innerText();
  if (expectedProvider === 'cloudflare') check(journalText.includes('Cloudflare'), 'реальный ответ Cloudflare не отражён в AI-журнале');
  if (imageResponse.usage?.totalTokens == null) check(journalText.includes('токены: нет в ответе'), 'неизвестный расход показан неоднозначно вместо явной отметки');
  check(await page.locator('#form .media-preview img').count() > 0, 'главное изображение не отображается в редакторе');
  check(await page.locator('#form [data-gallery-item]').count() > 0, 'галерея не отрисовала сгенерированные изображения');
  check(snapshot.services > 0, 'сгенерированные изображения не сохранены в карточках услуг');

  // A successful in-memory render is not enough: verify that generated image
  // references and usage metadata survive a full studio reload.
  await page.reload({ waitUntil: 'networkidle' });
  const restored = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('uds:studio:v1') || 'null');
    const raw = saved?.raw || {};
    const journal = JSON.parse(localStorage.getItem('uds:ai-journal:v1') || '[]');
    return {
      hero: raw.images?.hero || '',
      gallery: (raw.gallery || []).filter(item => item?.src).length,
      gallerySources: (raw.gallery || []).map(item => item?.src).filter(Boolean),
      services: (raw.services || []).filter(item => Array.isArray(item) ? Boolean(item[3]) : Boolean(item?.image)).length,
      serviceSources: (raw.services || []).map(item => Array.isArray(item) ? item[3] : item?.image).filter(Boolean),
      imageJournal: journal.filter(entry => entry.kind === 'image')
    };
  });
  check((await page.locator('#frame').getAttribute('srcdoc')).includes('class="ai-composition"'),'AI-композиция не восстановлена после reload');
  check((await page.locator('#frame').getAttribute('srcdoc')).includes('Новый заголовок E2E'),'правка AI-редактора исчезла после reload');
  check(restored.hero === snapshot.hero, 'главное изображение потеряно после перезагрузки');
  check(restored.gallery === snapshot.gallery, 'изображения галереи потеряны после перезагрузки');
  check(JSON.stringify(restored.gallerySources) === JSON.stringify(snapshot.gallerySources), 'источники изображений галереи изменились после перезагрузки');
  check(restored.services === snapshot.services, 'изображения услуг потеряны после перезагрузки');
  check(JSON.stringify(restored.serviceSources) === JSON.stringify(snapshot.serviceSources), 'источники изображений услуг изменились после перезагрузки');
  check(imageRequests.length === snapshot.imageJournal.length, 'перезагрузка неожиданно вызвала повторную генерацию изображений');
  check(restored.imageJournal.length === snapshot.imageJournal.length, 'AI journal потерял записи после перезагрузки');
  check(restored.imageJournal.every(matchesImageJournal), 'AI journal потерял model/route/provider/usage после перезагрузки');
  // The dialog edits one slot without regenerating the project or requesting hints.
  await page.click('[data-dash="create"]', { timeout: 5000 });
  await page.click('#tab-audit', { timeout: 5000 });
  const heroButton = page.locator('[data-generate-slot="hero"]');
  await heroButton.locator('..').locator('summary').click({ timeout: 5000 });
  await heroButton.click();
  const dialog = page.locator('#image-prompt-dialog');
  check((await dialog.locator('textarea').inputValue()).length > 0, 'нет исходного промпта');
  const prompt = 'Warm morning in a quiet seaside cafe';
  await dialog.locator('textarea').fill(prompt);
  await dialog.locator('form').evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
  await dialog.waitFor({ state: 'detached', timeout: 5000 });
  await page.waitForFunction(old => JSON.parse(localStorage.getItem('uds:studio:v1')).raw.images.hero !== old, snapshot.hero, { timeout: 5000 });
  const updated = await page.evaluate(() => JSON.parse(localStorage.getItem('uds:studio:v1')).raw);
  check(imageRequests.length === snapshot.imageJournal.length + 1 && imageRequests.at(-1).prompt === prompt && hintRequests === 1,
    'повторный запрос или неверный промпт при замене фото');
  check(JSON.stringify(updated.gallery.map(item => item.src)) === JSON.stringify(snapshot.gallerySources),
    'при замене главного фото изменилась галерея');
  check(appErrors.length === 0, 'ошибки JavaScript студии: ' + appErrors.join('; '));

  await context.close();
} finally {
  await browser.close();
  server.close();
}
if (failures.length) { console.error('Image generation E2E: ' + failures.join('\n- ')); process.exit(1); }
console.log(imageResponseFile
  ? 'Staging image E2E пройден: вставка изображения Cloudflare, сохранение, перезагрузка и AI journal.'
  : 'Image generation E2E пройден: mock Worker, вставка, сохранение и AI journal.');
