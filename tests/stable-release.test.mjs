import test from 'node:test';
import assert from 'node:assert/strict';
import { stableReleaseCandidates } from '../scripts/ops/stable-release.mjs';
test('only verified previous main deployments qualify', () => {
  const a='a'.repeat(40), b='b'.repeat(40), c='c'.repeat(40);
  const run=(sha,path,extra={})=>({head_sha:sha,path:'.github/workflows/'+path+'.yml',head_branch:'main',status:'completed',conclusion:'success',id:1,deployedSha:sha,...extra});
  assert.deepEqual(stableReleaseCandidates([run(a,'ci'),run(a,'pages'),run(b,'ci'),run(b,'pages',{conclusion:'failure'}),run(c,'ci'),run(c,'pages')],c),[{sha:a,deploymentRunId:1,requiresApproval:true}]);
  assert.deepEqual(stableReleaseCandidates([run(a,'ci'),run(a,'pages',{head_branch:'feature'})],c),[]);
  assert.deepEqual(stableReleaseCandidates([run(a,'ci'),run(a,'pages',{deployedSha:undefined})],c),[]);
  assert.deepEqual(stableReleaseCandidates([run(a,'ci'),run(a,'pages',{deployedSha:b})],c),[]);
});
