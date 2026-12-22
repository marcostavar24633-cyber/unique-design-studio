// Проверка аварийного сохранения проекта в IndexedDB при недоступном localStorage.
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
  const relative = normalize(pathname).replace(/^[/\\]+/, '');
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
try {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    const original = Storage.prototype.setItem;
    // Seed a readable primary snapshot before simulating a full storage area.
    if (location.pathname === '/studio/index.html' && location.search === '?full') {
      const newer = JSON.parse(sessionStorage.getItem('fixture'));
      localStorage.setItem('uds:studio:v1', JSON.stringify(newer));
    }

    Storage.prototype.setItem = function() {
      if (this === sessionStorage) return original.apply(this, arguments);
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/studio/index.html`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('#form [data-path="brand"]') !== null);
  await page.fill('#qs-niche', 'Студия резервного сохранения');
  await page.fill('#qs-brand', 'BACKUP E2E');
  await page.click('#quick-start [type="submit"]');
  await page.waitForFunction(() => document.querySelector('#auto-status').textContent.includes('Готово'), null, { timeout: 20000 });
  // Await the actual read, not the truthiness of a pending Promise. Startup
  // and idle persistence can finish after the generation UI becomes ready.
  const committed = await page.evaluate(async () => {
    const {loadEmergencyBackup} = await import('/studio/project-storage.js');
    const deadline = performance.now() + 10000;
    do {
      const current = await loadEmergencyBackup();
      if (current?.state?.raw?.brand === 'BACKUP E2E') return current.savedAt;
      await new Promise(resolve => setTimeout(resolve, 50));
    } while (performance.now() < deadline);
    throw new Error('No committed BACKUP E2E revision within 10 seconds');
  });
  check(await page.locator('#frame').getAttribute('srcdoc').then(html => html.includes('BACKUP E2E')), 'проект не сформирован перед перезагрузкой');
  await page.waitForTimeout(600);
  const backupBeforeReload = await page.evaluate(async () => {
    const module = await import('/studio/project-storage.js');
    const backup = await module.loadEmergencyBackup();
    return backup?.state?.raw?.brand || '';
  });
  check(backupBeforeReload === 'BACKUP E2E', 'резервная копия была перезаписана до перезагрузки: ' + backupBeforeReload);

  // The first emergency read can abort during navigation. Preserve the same
  // revision through a successful retry and a completely unreadable startup.
  await page.addInitScript(() => {
    const original = IDBFactory.prototype.open;
    let failures = location.search === '?unreadable' ? 2 : 1;
    IDBFactory.prototype.open = function(name, ...args) {
      if (name === 'uds-emergency-project-backup' && failures-- > 0) {
        throw new DOMException('Interrupted read', 'AbortError');
      }
      return original.call(this, name, ...args);
    };
  });
  const revision = await page.evaluate(async () =>
    (await (await import('/studio/project-storage.js')).loadEmergencyBackup()).savedAt);
  check(revision >= committed, 'backup revision regressed before navigation');
  await page.goto(base + '/studio/index.html?unreadable', {waitUntil:'networkidle'});
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.goto(base + '/studio/index.html', {waitUntil:'networkidle'});
  const restored = await page.evaluate(async () =>
    (await (await import('/studio/project-storage.js')).loadEmergencyBackup()));
  check(restored.savedAt === revision && restored.state.raw.brand === 'BACKUP E2E',
    'startup replaced an unreadable backup or advanced its revision');
  await page.reload({ waitUntil: 'networkidle' });
  try {
    await page.waitForFunction(() => document.querySelector('#form [data-path="brand"]')?.value === 'BACKUP E2E', null, { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector('#frame')?.srcdoc?.includes('BACKUP E2E'), null, { timeout: 15000 });
  } catch (error) {
    const debug = await page.evaluate(async () => {
      const module = await import('/studio/project-storage.js');
      const backup = await module.loadEmergencyBackup().catch(err => ({ error: err.message }));
      return {
        inputBrand: document.querySelector('#form [data-path="brand"]')?.value,
        frameHasBrand: document.querySelector('#frame')?.srcdoc?.includes('BACKUP E2E'),
        backupBrand: backup?.state?.raw?.brand,
        backupError: backup?.error,
        localStorageBrand: (() => { try { return JSON.parse(localStorage.getItem('uds:studio:v1') || 'null')?.raw?.brand || ''; } catch { return 'unreadable'; } })(),
        localStorageTimestamp: (() => { try { return JSON.parse(localStorage.getItem('uds:studio:v1') || 'null')?._udsSavedAt || 0; } catch { return -1; } })(),
        storageProbe: (() => { try { localStorage.setItem('uds:probe-debug','1'); localStorage.removeItem('uds:probe-debug'); return true; } catch { return false; } })()
      };
    });
    throw new Error('Восстановление после перезагрузки не завершилось: ' + JSON.stringify(debug) + '; ' + error.message);
  }
  check(await page.locator('#form [data-path="brand"]').inputValue() === 'BACKUP E2E', 'после перезагрузки не восстановлен бренд из IndexedDB');
  await page.evaluate(async () => {
    const { loadEmergencyBackup } = await import('/studio/project-storage.js');
    const { state, savedAt } = await loadEmergencyBackup();
    state.raw.brand = 'NEWER LOCAL';
    sessionStorage.setItem('fixture', JSON.stringify({ ...state, _udsSavedAt: savedAt + 60000 }));
  });
  await page.goto(base + '/studio/index.html?full', { waitUntil: 'networkidle' });
  check(await page.locator('#form [data-path="brand"]').inputValue() === 'NEWER LOCAL',
    'при переполнении устаревшая копия IndexedDB заменила более свежий локальный проект');
  await page.locator('#form [data-path="brand"]').evaluate(input => {
    input.value = 'LAST EDIT';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.evaluate(async () => {
    const { loadEmergencyBackup } = await import('/studio/project-storage.js');
    for (let i = 0; i < 100; i++) {
      if ((await loadEmergencyBackup())?.state.raw.brand === 'LAST EDIT') return;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('Последняя правка не записана в IndexedDB');
  });
  const session = await context.newCDPSession(page);
  const crashed = page.waitForEvent("crash");
  session.send("Page.crash").catch(() => {});
  await crashed;
  await page.close();
  const reopened = await context.newPage();
  reopened.on('pageerror', error => errors.push(error.message));
  await reopened.goto(base + '/studio/index.html', { waitUntil: 'networkidle' });
  check(await reopened.locator('#form [data-path="brand"]').inputValue() === 'LAST EDIT',
    'в новой вкладке не восстановлена последняя подтверждённая правка из IndexedDB');
  // Corruption must neither restore an invalid project nor fence off future writes.
  await reopened.evaluate(async () => {
    const { loadEmergencyBackup, scheduleEmergencyBackup, flushPending } = await import('/studio/project-storage.js');
    const { state, savedAt } = await loadEmergencyBackup();
    await new Promise((resolve, reject) => {
      const open = indexedDB.open('uds-emergency-project-backup', 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('state', 'readwrite');
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
        tx.objectStore('state').put({ id: 'latest', savedAt: savedAt + 60000, state: {raw: []} });
        db.close();
      };
    });
    if (await loadEmergencyBackup()) throw Error('Повреждённая копия принята');
    state.raw.brand = 'RECOVERED';
    const write = scheduleEmergencyBackup(state, savedAt + 1);
    flushPending();
    await write;
  });
  await reopened.reload({ waitUntil: 'networkidle' });
  check(await reopened.locator('#form [data-path="brand"]').inputValue() === 'RECOVERED',
    'повреждённая копия помешала следующему сохранению');
  check(errors.length === 0, 'ошибки JavaScript: ' + errors.join('; '));
  await context.close();

  // An edit survives cancelled replacement even if neither storage can write.
  const failed = await browser.newContext();
  await failed.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { value: undefined });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(...args) {
      if (this === sessionStorage) return write.apply(this, args);
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    };
  });
  const guarded = await failed.newPage();
  guarded.on('pageerror', error => failures.push(error.message));
  await guarded.goto(`${base}/studio/index.html`, { waitUntil: 'networkidle' });
  await guarded.fill('#qs-niche', 'Студия');
  await guarded.fill('#qs-brand', 'UNSAVED');
  await guarded.click('#quick-start [type="submit"]');
  await guarded.waitForFunction(() => document.querySelector('#toast').textContent.includes('Скачайте JSON'));
  const dialogs = [];
  guarded.on('dialog', async dialog => {
    dialogs.push(dialog.type());
    await dialog.dismiss();
  });
  await guarded.evaluate(() => document.querySelector('#new').click());
  check(await guarded.inputValue('#form [data-path="brand"]') === 'UNSAVED', 'потерян проект при отмене замены');
  await guarded.reload({timeout:5000}).catch(() => {});
  check(dialogs.join(',') === 'confirm,beforeunload', 'нет предупреждения о несохранённом проекте');
  await failed.close();
} finally {
  await browser.close();
  server.close();
}
if (failures.length) { console.error('Аварийное резервное сохранение: ' + failures.join('\\n- ')); process.exit(1); }
console.log('Аварийное сохранение пройдено: quota error → IndexedDB backup → reload → восстановление проекта.');
