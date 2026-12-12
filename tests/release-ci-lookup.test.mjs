import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupReleaseCI } from '../scripts/ops/health-check.mjs';
test('release lookup requests exact main commit', async () => {
 const sha = 'a'.repeat(40);
 const status = await lookupReleaseCI(sha, async (url) => {
  assert.equal(url.searchParams.get('head_sha'), sha);
  assert.equal(url.searchParams.get('branch'), 'main');
  return new Response(JSON.stringify({workflow_runs:[{head_sha:sha,head_branch:'main',path:'.github/workflows/ci.yml',status:'completed',conclusion:'success'}]}));
 }, '');
 assert.equal(status, 'verified');
 assert.equal(await lookupReleaseCI(sha, async () => new Response('', {status:403}), ''), 'unverified');
 assert.equal(await lookupReleaseCI(sha, async () => {throw Error('offline')}, ''), 'unverified');
});

test('restricted token falls back to public read without forwarding credentials', async () => {
 const sha = 'b'.repeat(40);
 let calls = 0;
 const status = await lookupReleaseCI(sha, async (url, options) => {
  calls++;
  if (calls === 1) {
   assert.equal(options.headers.Authorization, 'Bearer fixture');
   return new Response('', {status:403});
  }
  assert.equal(options.headers.Authorization, undefined);
  return new Response(JSON.stringify({workflow_runs:[{head_sha:sha,head_branch:'main',path:'.github/workflows/ci.yml',status:'completed',conclusion:'success'}]}));
 }, 'fixture');
 assert.equal(calls, 2);
 assert.equal(status, 'verified');
});
