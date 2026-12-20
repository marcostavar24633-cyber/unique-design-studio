import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../studio/sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/preview/studio/';
function worker(match, fetch) {
  const handlers = {};
  const self = {
    registration: {scope}, location: new URL(scope),
    UDS_STATIC_ASSETS: ['./index.html', './studio.js', './offline.html'],
    UDS_BUILD_ID: 'test',
    addEventListener(name, handler) { handlers[name] = handler; }
  };
  runInNewContext(source, {self, importScripts() {}, URL, caches: {match}, fetch, Response});
  return (path = '', mode = 'navigate') => {
    let result;
    const request = {method: 'GET', headers: new Headers(), mode, url: scope + path};
    handlers.fetch({request, respondWith(promise) { result = promise; }});
    return result;
  };
}

test('storage denial does not block the network or intercept private URLs', async () => {
  const online = new Response('online');
  let calls = 0;
  const load = worker(async () => { throw Error('unavailable'); }, () => { calls++; return online; });
  assert.equal(await load(), online);
  assert.equal(load('index.html?private=1'), undefined);
  assert.equal(load('api/project'), undefined);
  assert.equal(calls, 1);
});

test('shell lookup stays scoped and offline document is only used for failed navigations', async () => {
  const fallback = new Response('offline');
  const keys = [];
  const match = (key, options) => {
    keys.push(options.cacheName);
    return key === scope + 'offline.html' ? fallback : undefined;
  };
  const failed = new Response(null, {status: 503});
  const denied = new Response(null, {status: 403});
  const load = worker(match, () => failed);
  assert.equal(await load(), fallback);
  assert.equal(await load('studio.js', 'cors'), failed);
  assert.equal(await worker(match, () => denied)(), denied);
  assert.deepEqual([...new Set(keys)], ['uds-shell-' + encodeURIComponent(scope) + ':test']);
});

test('network failure and unavailable storage produce an explicit network error', async () => {
  const fail = async () => { throw Error('unavailable'); };
  assert.equal((await worker(fail, fail)()).type, 'error');
});
