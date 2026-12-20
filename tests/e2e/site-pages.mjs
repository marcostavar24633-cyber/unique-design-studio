import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

export async function checkPages(page) {
  await page.click('#ptab-editor');
  await page.click('.site-pages summary');
  const panel = page.locator('.site-pages');
  const select = panel.locator('select');
  const title = page.locator('#f-title');
  const homeTitle = await title.inputValue();
  await panel.getByLabel('Новый адрес страницы').fill('/team/');
  await panel.getByLabel('Название страницы').fill('Команда');
  await panel.getByText('Добавить страницу').click();
  await select.selectOption('/team/');
  assert.equal(await title.inputValue(),'Команда');
  await select.selectOption('/');
  assert.equal(await title.inputValue(),homeTitle);
  await select.selectOption('/team/');
  await page.click('#tab-publish');
  const [zip] = await Promise.all([page.waitForEvent('download'),page.click('#pm-download-zip')]);
  const data = readFileSync(await zip.path());
  assert.ok(data.includes(Buffer.from('team/index.html')));
  assert.ok(data.includes(Buffer.from('href="../index.html"')));
  // The studio writes uncompressed ZIP entries (STORE).
  const preview = await page.context().newPage();
  const errors = [];
  preview.on('pageerror',error=>errors.push(error.message));
  try {
    let count = 0;
    for (let offset=0; data.readUInt32LE(offset) === 0x04034b50;) {
      const size = data.readUInt32LE(offset+18);
      const end = offset+30+data.readUInt16LE(offset+26);
      const name = data.toString('utf8',offset+30,end);
      const start = end+data.readUInt16LE(offset+28);
      offset = start+size;
      if (!name.endsWith('.html')) continue;
      count++;
      await preview.goto('about:blank');
      await preview.setContent(data.toString('utf8',start,offset),{waitUntil:'domcontentloaded'});
      for (const width of [320,375,390,768,1024,1280,1440]) {
        await preview.setViewportSize({width,height:850});
        assert.ok(await preview.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),name+' overflow at '+width);
        assert.equal(await preview.locator('header.site-head a[aria-current="page"]').count(),1);
      }
    }
    assert.equal(count,2);
    assert.deepEqual(errors,[]);
  } finally { await preview.close(); }
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('uds:studio:v1'))?.raw?.sitePages?.activePath === '/team/');
  await page.reload();
  await page.locator('.site-pages').evaluate(panel=>panel.open=true);
  await page.waitForFunction(()=>document.querySelector('.site-pages select')?.value === '/team/');
  assert.equal(await title.inputValue(),'Команда');
}
