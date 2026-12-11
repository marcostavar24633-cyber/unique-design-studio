import test from 'node:test';
import assert from 'node:assert/strict';
import { gatewayStatus, runViaGateway } from '../worker/gateway.js';
const env = body => ({ GATEWAY_TOKEN: 'test', GATEWAY: { fetch: async () => new Response(body) } });
test('whitespace-only completion triggers fallback error', async () => {
  await assert.rejects(runViaGateway(env(JSON.stringify({choices:[{message:{content:'   '}}]})), 'model', {messages:[]}), /не вернул текстовый ответ/);
});
test('invalid status JSON is not reported healthy', async () => {
  for (const body of ['not json', 'null', '[]']) {
    assert.equal((await gatewayStatus(env(body))).ok, false);
  }
});
test('valid completion preserves text', async () => {
  const result = await runViaGateway(env(JSON.stringify({choices:[{message:{content:'hello'}}]})), 'model', {messages:[]});
  assert.equal(result.result.response, 'hello');
});
