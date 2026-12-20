// Быстрая браузерная проверка демонстрационного заполнения и необязательного квиза.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, isAbsolute, relative, resolve } from 'node:path';
import { generate } from '../../src/engine/index.js';
import { full, root } from '../helpers.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const servingRoot = realpathSync(root);
const outside = file => {
  const rel = relative(servingRoot, file);
  return rel === '..' || rel.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')) || isAbsolute(rel);
};
const server = createServer((req, res) => {
  let file;
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const candidate = resolve(servingRoot, '.' + pathname);
    if (outside(candidate)) throw new Error('outside root');
    file = realpathSync(candidate);
    if (outside(file) || !statSync(file).isFile()) throw new Error('not a served file');
  } catch {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  const origin = `http://127.0.0.1:${server.address().port}`;
  for (const pathname of ['/missing-fixture-uds', '/%ZZ', '/%2e%2e%2foutside-root', '/studio/']) {
    const response = await fetch(origin + pathname);
    assert.equal(response.status, 404, `fixture server rejects ${pathname}`);
    await response.text();
  }
  const fixture = await fetch(origin + '/studio/index.html');
  assert.equal(fixture.status, 200, 'fixture server serves studio HTML');
  await fixture.text();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/studio/index.html`, { waitUntil: 'domcontentloaded' });
  await page.fill('#qs-niche', 'Тестовая студия интерьера');
  await page.fill('#qs-brand', 'E2E');
  await page.locator('#quick-start').evaluate(form => form.requestSubmit());
  await page.waitForFunction(() => document.querySelector('#frame')?.srcdoc.includes('E2E'), null, { timeout: 20000 });
  const actions = page.locator('#preview-quick-actions');
  assert.equal(await page.locator('#form [data-demo-fill]').count(),0);
  assert.ok(await actions.evaluate(el=>el.nextElementSibling?.id==='view-preview'));
  for(const width of [320,390]){
    await page.setViewportSize({width,height:844});
    await page.locator('.ws-dock [data-jump="preview"]').click();
    const before = await page.locator('#frame').getAttribute('srcdoc');
    await actions.locator('[data-refresh-design]').click();
    assert.notEqual(await page.locator('#frame').getAttribute('srcdoc'),before);
    await page.waitForFunction(()=>{
      const view=document.querySelector('#view-preview').getBoundingClientRect();
      const dock=document.querySelector('.ws-dock').getBoundingClientRect();
      const toolbar=document.querySelector('#preview-quick-actions').getBoundingClientRect();
      return toolbar.bottom<=view.top&&dock.top-view.top>=128;
    });
    const effectsBefore = await page.evaluate(()=>JSON.parse(localStorage.getItem('uds:studio:v1'))?.raw?.effectsSeed || 0);
    await actions.locator('[data-refresh-effects]').click();
    await page.waitForFunction(previous=>
      JSON.parse(localStorage.getItem('uds:studio:v1'))?.raw?.effectsSeed===previous+1,effectsBefore);
  }
  await page.locator('.ws-dock [data-jump="audit"]').click();
  assert.ok(await actions.isHidden());
  await page.locator('.ws-dock [data-jump="preview"]').click();
  await actions.waitFor();
  await page.locator('[data-demo-fill]').click();
  await page.locator('[data-demo-ack]').waitFor();
  await page.waitForFunction(()=>document.querySelector('#frame')?.srcdoc.includes('E2E'));
  const unwanted=/id="(?:beforeAfter|calculator|pricing|cases|metrics|comparisons|team|stats)"|data-uds-quiz|15 000 ₽|демонстрационные ставки|Иллюстративная схема|demo@example.invalid/;
  assert.doesNotMatch(await page.locator('#frame').getAttribute('srcdoc'),unwanted);
  const compare = page.locator('[data-compare-design]');
  const choices = page.locator('.design-comparison');
  const original = await page.locator('#frame').getAttribute('srcdoc');
  await compare.click();
  await choices.waitFor();
  assert.equal(await choices.locator('iframe[sandbox=""]').count(),10);
  await choices.locator('.design-shot span').first().waitFor({state:'detached'});
  for(const frame of await choices.locator('iframe').all()) await frame.contentFrame().locator('h1').first().waitFor({state:'visible'});
  for (const width of [320,375,390,768,1024,1280,1440]) {
    await page.setViewportSize({width,height:844});
    assert.ok(await choices.evaluate(el=>el.scrollWidth <= el.clientWidth+1),'comparison overflow '+width);
  }
  await choices.locator('[data-size="390"]').click();
  await page.waitForFunction(()=>[...document.querySelectorAll('.design-shot iframe')].every(frame=>
    frame.contentWindow && frame.offsetWidth===390 && Math.abs(frame.getBoundingClientRect().width-frame.parentElement.clientWidth)<2));
  await choices.locator('[data-size="1280"]').click();
  assert.equal(await choices.locator('iframe').first().evaluate(frame=>frame.offsetWidth),1280);
  await page.keyboard.press('Escape');
  await choices.waitFor({state:'detached'});
  assert.equal(await page.locator('#frame').getAttribute('srcdoc'),original);
  await compare.click();
  const pick = choices.getByRole('button',{name:/^Применить вариант/}).first();
  const chosen = Number(await pick.getAttribute('data-variant'));
  await pick.click();
  await page.waitForFunction(id=>JSON.parse(localStorage.getItem('uds:studio:v1'))?.raw?.designVariant===id,chosen);
  const applied = await page.locator('#frame').getAttribute('srcdoc');
  assert.notEqual(applied,original);
  assert.match(applied,/E2E/);
  await page.locator('#canvas-undo').evaluate(el=>el.click());
  assert.equal(await page.locator('#frame').getAttribute('srcdoc'),original);
  await page.locator('#canvas-redo').evaluate(el=>el.click());
  assert.equal(await page.locator('#frame').getAttribute('srcdoc'),applied);
  await page.setViewportSize({width:1280,height:720});
  const legacy=JSON.parse(readFileSync(root+'tests/fixtures/legacy-interior.json','utf8'));
  await page.locator('#file').setInputFiles({name:'legacy.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({...legacy,id:'legacy',niche:'Дизайн интерьера',brand:'Архив',title:'Проект из архива'}))});
  await page.waitForFunction(()=>document.querySelector('#frame')?.srcdoc.includes('Проект из архива'));
  assert.doesNotMatch(await page.locator('#frame').getAttribute('srcdoc'),unwanted);
  await page.click('#ptab-editor');
  await page.locator('[data-demo-fill]').click();
  await page.waitForFunction(()=>document.querySelector('#frame')?.srcdoc.includes('Общий свет'));
  assert.doesNotMatch(await page.locator('#frame').getAttribute('srcdoc'),unwanted);

  // A second business in the same session must not inherit the interior demo.
  await page.locator('#file').setInputFiles({name:'cafe.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({id:'cafe-demo',niche:'кофейня',brand:'Маяк',title:'Кофе на набережной',
      contacts:{email:'cafe@example.org'},fieldStates:{process:'hidden'}}))});
  await page.waitForFunction(()=>document.querySelector('#form [data-path="brand"]')?.value==='Маяк');
  await page.click('#ptab-editor');
  await page.locator('[data-demo-fill]').click();
  await page.waitForFunction(()=>document.querySelector('#frame')?.srcdoc.includes('Кофе и напитки'));
  const cafe = await page.locator('#frame').getAttribute('srcdoc');
  assert.match(cafe,/Кофе на набережной/);
  assert.match(cafe,/cafe@example.org/);
  assert.doesNotMatch(cafe,/Планировка|ремонт квартир|Дизайн-проект|м² · пример|15 000 ₽|id="process"/i);

  const frame = page.frameLocator('#frame');
  const publishedPreview = await browser.newPage();
  const standalone = generate({ ...full, quiz: { enabled: true } }).html;
  await publishedPreview.setContent(standalone, { waitUntil: 'domcontentloaded' });
  const site = publishedPreview.locator('[data-uds-quiz]');
  await site.locator('[name="uds-quiz-service"]').first().check();
  await site.locator('[name="uds-quiz-priority"]').nth(1).check();
  await site.evaluate(form => form.requestSubmit());
  assert.equal(await site.locator('[data-uds-quiz-result]').isVisible(), true, 'квиз показывает результат без внешнего сервиса');
  assert.ok((await site.locator('[data-uds-quiz-result]').innerText()).length > 10);
  // Check standalone HTML, including the narrowest screens and a long description.
  const cards = Array.from({length:6},(_,i)=>['Позиция '+(i+1),'Подробное описание','250 ₽']);
  cards[4][1] = 'Подробное описание '.repeat(4);
  const generated = generate({geometryVersion:1,brand:'Маяк',niche:'кофейня',title:'Меню',
    cta:'Посмотреть меню',ctaUrl:'#items',services:cards});
  await publishedPreview.setContent(generated.html,{waitUntil:'domcontentloaded'});
  for (const width of [320,375,768,1280]) {
    await publishedPreview.setViewportSize({width,height:800});
    const result = await publishedPreview.evaluate(()=>{
      const list = document.querySelector('#items .items');
      const boxes = [...list.querySelectorAll('.item')].map(el=>el.getBoundingClientRect());
      return {overflow:document.documentElement.scrollWidth-innerWidth,
        fraction:boxes[4].width/list.clientWidth,first:boxes[0].width/list.clientWidth,
        button:document.querySelector('main [data-cta=primary]')?.getBoundingClientRect().height};
    });
    assert.ok(result.overflow<=1,'horizontal overflow at '+width);
    assert.ok(result.button>=44,'small primary action at '+width);
    if(width<=375) assert.ok(result.fraction>0.95,'long text needs a full row');
    if(width===375) assert.ok(result.first<0.6,'short entries should share a row in this design');
  }
  await publishedPreview.close();
  assert.deepEqual(errors, [], 'в редакторе не должно быть ошибок JavaScript');
  console.log('Generator sections and optional quiz E2E passed.');
} finally {
  try { await browser?.close(); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
