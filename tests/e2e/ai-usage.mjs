// AI Usage dashboard must handle unavailable browser storage and incomplete quota metrics.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { root } from '../helpers.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
catch { console.error('Playwright не найден. Установите его перед запуском E2E.'); process.exit(1); }

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const server = createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const relative = normalize(pathname).replace(/^[/\\\\]+/, '');
  const file = join(root, relative);
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
const captureStudioErrors = (page, errors) => page.on('pageerror', error => {
  const stack = String(error.stack || error.message);
  // Preview documents run in a deliberately sandboxed iframe; their isolated runtime errors
  // are outside this AI Usage test. Capture uncaught errors from the studio application itself.
  if (/\/studio\/(?:studio|ai-diagnostics)\.js|\/studio\/index\.html/.test(stack)) errors.push(stack);
});
try {
  // Browser privacy/security settings can make even getItem throw. This must not break studio startup.
  const blockedContext = await browser.newContext();
  await blockedContext.addInitScript(() => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = function(key) {
      if (key === 'uds:ai-endpoint') throw new DOMException('Blocked storage', 'SecurityError');
      return original.call(this, key);
    };
  });
  const blockedPage = await blockedContext.newPage();
  const blockedErrors = [];
  captureStudioErrors(blockedPage, blockedErrors);
  await blockedPage.goto(`${base}/studio/index.html`, { waitUntil: 'networkidle' });
  await blockedPage.waitForFunction(() => document.querySelector('#dash-ai-budget')?.textContent.includes('хранилище настроек недоступно'));
  check(blockedErrors.length === 0, 'недоступное localStorage вызвало ошибку страницы: ' + blockedErrors.join('; '));
  await blockedContext.close();

  // An absent metric is not zero usage: show the unavailable state, not a misleading 0/10,000 bar.
  const metricContext = await browser.newContext();
  await metricContext.addInitScript(() => localStorage.setItem('uds:ai-endpoint', 'https://example.test/api/generate-landing'));
  const metricPage = await metricContext.newPage();
  await metricPage.route('https://example.test/api/usage?range=*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ neurons: null, requests: 0 })
  }));
  const metricErrors = [];
  captureStudioErrors(metricPage, metricErrors);
  await metricPage.goto(`${base}/studio/index.html`, { waitUntil: 'networkidle' });
  await metricPage.waitForFunction(() => document.querySelector('#dash-ai-budget')?.textContent.includes('нет данных'));
  const budgetText = await metricPage.locator('#dash-ai-budget').innerText();
  check(!budgetText.includes('0 из ~10 000 Neurons'), 'отсутствующий показатель Neurons ошибочно показан как нулевой расход');
  check(await metricPage.locator('#ai-usage-count').innerText() === '—', 'верхний счётчик AI ошибочно показал null как нулевой расход');
  check((await metricPage.locator('#ai-usage-details').innerText()).includes('нет данных'), 'верхний счётчик не обозначил отсутствие Neurons');
  check(metricErrors.length === 0, 'ошибки JavaScript в AI Usage: ' + metricErrors.join('; '));
  await metricPage.route('https://example.test/api/usage?range=*', route => route.fulfill({
    json:{neurons:1234567.89,range:'30d',requests:15}
  }));
  await metricPage.evaluate(()=>document.body.classList.remove('dashboard-mode'));
  await metricPage.selectOption('#ai-usage-range','30d');
  await metricPage.waitForFunction(()=>document.querySelector('#ai-usage-count').textContent.endsWith(',89'));
  check((await metricPage.locator('#ai-usage').getAttribute('title')).includes('Вход: нет данных'), 'неизвестный расход токенов показан как известный');
  for (const width of [320,375,390,424,768,1024,1280,1440]) {
    await metricPage.setViewportSize({width,height:844});
    const layout = await metricPage.evaluate(()=>{
      const rect = selector=>document.querySelector(selector).getBoundingClientRect();
      const count = document.querySelector('#ai-usage-count');
      const brand = rect('.top__brand'), usage = rect('#ai-usage'), range = rect('#ai-usage-range');
      return {
        full:count.scrollWidth <= count.clientWidth+1 && count.getBoundingClientRect().right <= range.left+1,
        separate:brand.right <= usage.left+1 || brand.bottom <= usage.top+1,
        visible:usage.right <= innerWidth+1 && range.right <= usage.right+1,
        header:getComputedStyle(document.querySelector('.top')).position
      };
    });
    check(layout.full && layout.separate && layout.visible, 'счётчик при '+width+'px '+JSON.stringify(layout));
    if (width <= 900) check(layout.header === 'relative','шапка перекрывает поля при '+width);
  }
  await metricContext.close();
} finally {
  await browser.close();
  server.close();
}
if (failures.length) { console.error('AI Usage: ' + failures.join('\\n- ')); process.exit(1); }
console.log('AI Usage E2E пройден: storage SecurityError и отсутствующий Neurons metric обработаны корректно.');
