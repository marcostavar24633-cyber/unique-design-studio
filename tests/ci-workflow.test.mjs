import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('CI запускается на PR в main и на push только в main без повторных прогонов', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(workflow, /^  push:\n    branches: \[main\]$/m);
  assert.match(workflow, /^  pull_request:\n    branches: \[main\]$/m);
  assert.match(workflow, /^  group: ci-\$\{\{ github\.event\.pull_request\.number \|\| github\.ref \}\}$/m);
  assert.match(workflow, /^  cancel-in-progress: true$/m);
});


 test('explicit post-merge CI retains the successful CI gate for Pages', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const pages = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
  assert.match(ci, /^  workflow_dispatch:\s*$/m);
  assert.match(pages, /workflows: \[CI\]/);
  assert.match(pages, /github\.event\.workflow_run\.conclusion == 'success'/);
  assert.match(pages, /ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(pages, /^  workflow_dispatch:/m);
});

test('only bot dispatch on main reuses Pages after all CI gates pass', () => {
  const read = name => readFileSync(new URL('../.github/workflows/'+name+'.yml', import.meta.url), 'utf8');
  const ci = read('ci');
  const job = ci.split('  publish-merge-engine:')[1];
  assert.ok(job);
  assert.match(job,/needs: \[test, workers-build, e2e\]/);
  for (const stage of ['test','workers-build','e2e']) {
    assert.ok(job.includes("needs."+stage+".result == 'success'"));
  }
  const pages = read('pages');
  for (const workflow of [job,pages]) {
    assert.ok(workflow.includes("github.event_name == 'workflow_dispatch'"));
    assert.ok(workflow.includes("github.actor == 'github-actions[bot]'"));
    assert.ok(workflow.includes("github.ref == 'refs/heads/main'"));
  }
  assert.ok(job.includes('uses: ./.github/workflows/pages.yml'));
  assert.ok(!ci.split('  publish-merge-engine:')[0].includes('pages: write'));
  assert.match(pages,/^  workflow_call:$/m);
  assert.ok(pages.includes("!(github.event.workflow_run.event == 'workflow_dispatch' &&"));
  assert.ok(pages.includes("github.event.workflow_run.actor.login == 'github-actions[bot]'"));
  assert.ok(pages.includes("github.workflow_ref == format('{0}/.github/workflows/ci.yml@refs/heads/main'"));
  assert.ok(pages.includes('ref: ${{ github.sha }}'));
  assert.match(pages,/environment:\s+name: github-pages/);
});
